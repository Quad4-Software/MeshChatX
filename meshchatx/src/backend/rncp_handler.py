# SPDX-License-Identifier: 0BSD

import asyncio
import contextlib
import os
import shutil
import time
from collections.abc import Callable

import RNS

from meshchatx.src.backend import reticulum_pathfinding, traffic_stats
from meshchatx.src.backend.constants import FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS
from meshchatx.src.path_utils import (
    PathJailError,
    first_component_under,
    is_under_root,
    resolve_under_root,
    resolve_user_path,
    safe_basename,
)

from .path_utils import link_establishment_window, path_response_window

# Identity-storage tops that must not be RNCP-sent or used as fetch save dirs.
# rncp_received / rncp_shared stay allowed so a received file can be re-sent.
_RESERVED_RNCP_TOP = frozenset(
    {
        "identity",
        "identity.bak",
        "identities",
        "session_secret",
        "app_security.json",
        "ssl",
        "database.db",
        "lxmf",
        "lxmf_router",
        "plugins",
        "database-backups",
        "snapshots",
        "bots",
        "telephone",
        "rrc_history",
        "rrc_server",
        "page_nodes",
        "map_overlays",
        "reticulum-docs",
        "meshchatx-docs",
        "repository-server",
    },
)

_FORBIDDEN_RECEIVED_NAMES = frozenset(
    {
        "identity",
        "identity.bak",
        "session_secret",
        "app_security.json",
        "database.db",
    },
)

TERMINAL_TRANSFER_STATUSES = frozenset({"completed", "failed", "error", "cancelled"})
MAX_RETAINED_TRANSFERS = 32
MAX_CANCELLED_TRANSFER_IDS = 128
FETCH_REQUEST_TIMEOUT_S = 120.0


class RNCPHandler:
    APP_NAME = "rncp"
    REQ_FETCH_NOT_ALLOWED = 0xF0

    def __init__(self, reticulum_instance, identity, storage_dir):
        self.reticulum = reticulum_instance
        self.identity = identity
        self.storage_dir = storage_dir
        self.active_transfers: dict[str, dict] = {}
        self.receive_destination = None
        self.fetch_jail = None
        self.fetch_auto_compress = True
        self.allow_overwrite_on_receive = False
        self.allowed_identity_hashes = []
        self._listener_fetch_registered = False
        self._listener_fetch_allowed = False
        self.on_receive_completed = None
        self._cancelled_transfers: set[str] = set()
        self._last_announce_sent_at: float | None = None

    def announce_receive_destination(self) -> bool:
        """Announce the receive destination, throttled to the send floor."""
        if self.receive_destination is None:
            return False
        now = time.monotonic()
        if (
            self._last_announce_sent_at is not None
            and now - self._last_announce_sent_at < FORCED_ANNOUNCE_MIN_INTERVAL_SECONDS
        ):
            return False
        self._last_announce_sent_at = now
        self.receive_destination.announce()
        return True

    def _emit_receive_event(self, payload):
        if self.on_receive_completed:
            try:
                self.on_receive_completed(payload)
            except Exception:
                pass

    def _path_wait_seconds(
        self,
        destination_hash: bytes,
        timeout: float | None,
    ) -> float:
        window = path_response_window(destination_hash, self.reticulum)
        if timeout is None:
            return window
        return max(float(timeout), window)

    def _default_fetch_save_dir(self) -> str:
        path = os.path.join(self.storage_dir, "rncp", "downloads")
        os.makedirs(path, exist_ok=True)
        return path

    @staticmethod
    def _safe_received_filename(name) -> str:
        """Basename-only filename that cannot escape the receive directory."""
        try:
            if isinstance(name, (bytes, bytearray)):
                name = name.decode("utf-8", errors="replace")
            raw = str(name)
        except (AttributeError, TypeError, ValueError):
            return "downloaded_file"
        base = safe_basename(
            raw.replace("\x00", ""),
            forbidden=lambda n: n in _FORBIDDEN_RECEIVED_NAMES,
        )
        return base if base is not None else "downloaded_file"

    def _path_under_dir(self, directory: str, filename: str) -> str:
        """Join and require the final real path stays under directory."""
        try:
            return resolve_under_root(directory, filename)
        except PathJailError:
            msg = "Refusing path escape outside receive directory"
            raise PermissionError(msg) from None

    def cancel_transfer(self, transfer_id: str | None = None) -> dict:
        """Mark one or all active transfers as cancelled."""
        if transfer_id:
            self._cancelled_transfers.add(transfer_id)
            transfer = self.active_transfers.get(transfer_id)
            if transfer is not None:
                transfer["status"] = "cancelled"
                self._on_transfer_terminal(transfer_id)
            return {"cancelled": [transfer_id]}
        ids = list(self.active_transfers.keys())
        for tid in ids:
            self._cancelled_transfers.add(tid)
            self.active_transfers[tid]["status"] = "cancelled"
            self._on_transfer_terminal(tid)
        return {"cancelled": ids}

    def _on_transfer_terminal(self, transfer_id: str | None) -> None:
        if not transfer_id:
            return
        entry = self.active_transfers.get(transfer_id)
        if entry is not None:
            resource = entry.get("resource")
            if entry.get("status") == "completed":
                entry["progress"] = 1.0
            elif resource is not None:
                try:
                    entry["progress"] = float(resource.get_progress())
                except Exception:
                    entry["progress"] = float(entry.get("progress") or 0.0)
            entry.pop("resource", None)
        self.prune_terminal_transfers()

    def prune_terminal_transfers(self) -> int:
        """Drop Resource objects and cap finished transfer records."""
        dropped = 0
        terminal_ids = [
            tid
            for tid, entry in self.active_transfers.items()
            if entry.get("status") in TERMINAL_TRANSFER_STATUSES
        ]
        for tid in terminal_ids:
            entry = self.active_transfers.get(tid)
            if entry is not None and "resource" in entry:
                entry.pop("resource", None)
        overflow = len(terminal_ids) - MAX_RETAINED_TRANSFERS
        if overflow > 0:
            ranked = sorted(
                terminal_ids,
                key=lambda tid: float(
                    self.active_transfers.get(tid, {}).get("started_at") or 0.0,
                ),
            )
            for tid in ranked[:overflow]:
                if self.active_transfers.pop(tid, None) is not None:
                    dropped += 1
                self._cancelled_transfers.discard(tid)
        if len(self._cancelled_transfers) > MAX_CANCELLED_TRANSFER_IDS:
            live = set(self.active_transfers)
            stale = [tid for tid in list(self._cancelled_transfers) if tid not in live]
            for tid in stale:
                self._cancelled_transfers.discard(tid)
                if len(self._cancelled_transfers) <= MAX_CANCELLED_TRANSFER_IDS:
                    break
            if len(self._cancelled_transfers) > MAX_CANCELLED_TRANSFER_IDS:
                extra = list(self._cancelled_transfers)[MAX_CANCELLED_TRANSFER_IDS:]
                for tid in extra:
                    self._cancelled_transfers.discard(tid)
        return dropped

    def _is_cancelled(self, transfer_id: str | None) -> bool:
        if transfer_id and transfer_id in self._cancelled_transfers:
            return True
        return False

    def teardown_receive_destination(self):
        if self.receive_destination is None:
            self.allowed_identity_hashes = []
            return
        dest = self.receive_destination
        self.receive_destination = None
        if self._listener_fetch_registered:
            with contextlib.suppress(Exception):
                dest.deregister_request_handler("fetch_file")
            self._listener_fetch_registered = False
        self._listener_fetch_allowed = False
        self.allowed_identity_hashes = []
        with contextlib.suppress(Exception):
            RNS.Transport.deregister_destination(dest)

    def get_listener_status(self):
        receive_dir = os.path.join(self.storage_dir, "rncp_received")
        if self.receive_destination is None:
            return {
                "listening": False,
                "destination_hash": None,
                "allowed_hashes": [],
                "fetch_allowed": False,
                "fetch_jail": None,
                "allow_overwrite": False,
                "receive_directory": receive_dir,
            }
        return {
            "listening": True,
            "destination_hash": self.receive_destination.hash.hex(),
            "allowed_hashes": [h.hex() for h in self.allowed_identity_hashes],
            "fetch_allowed": self._listener_fetch_allowed,
            "fetch_jail": self.fetch_jail,
            "allow_overwrite": self.allow_overwrite_on_receive,
            "receive_directory": receive_dir,
        }

    def setup_receive_destination(
        self,
        allowed_hashes=None,
        fetch_allowed=False,
        fetch_jail=None,
        allow_overwrite=False,
        announce=True,
    ):
        self.teardown_receive_destination()

        self.allowed_identity_hashes = []
        if allowed_hashes:
            validated_hashes = []
            for entry in allowed_hashes:
                if isinstance(entry, str):
                    cleaned = entry.strip()
                    if not cleaned:
                        raise ValueError("Invalid allowed identity hash")
                    try:
                        validated_hashes.append(bytes.fromhex(cleaned))
                    except ValueError:
                        raise ValueError("Invalid allowed identity hash") from None
                elif isinstance(entry, (bytes, bytearray)):
                    raw = bytes(entry)
                    if not raw:
                        raise ValueError("Invalid allowed identity hash")
                    validated_hashes.append(raw)
                else:
                    raise ValueError("Invalid allowed identity hash")
            self.allowed_identity_hashes = validated_hashes

        self.allow_overwrite_on_receive = allow_overwrite
        self._listener_fetch_allowed = bool(fetch_allowed)

        # Fetch reads stay inside the RNCP share directory. An explicit jail
        # may name a subdirectory of that share, never the host filesystem.
        if self._listener_fetch_allowed:
            self.fetch_jail = self._resolve_fetch_jail(fetch_jail)
        else:
            self.fetch_jail = None

        identity_path = os.path.join(RNS.Reticulum.identitypath, self.APP_NAME)
        if os.path.isfile(identity_path):
            receive_identity = RNS.Identity.from_file(identity_path)
        else:
            receive_identity = RNS.Identity()
            receive_identity.to_file(identity_path)

        self.receive_destination = RNS.Destination(
            receive_identity,
            RNS.Destination.IN,
            RNS.Destination.SINGLE,
            self.APP_NAME,
            "receive",
        )

        self.receive_destination.set_link_established_callback(
            self._client_link_established,
        )

        if fetch_allowed:
            self.receive_destination.register_request_handler(
                "fetch_file",
                response_generator=self._fetch_request,
                allow=RNS.Destination.ALLOW_LIST,
                allowed_list=self.allowed_identity_hashes,
            )
            self._listener_fetch_registered = True

        if announce:
            with contextlib.suppress(Exception):
                self.announce_receive_destination()

        return self.receive_destination.hash.hex()

    def _client_link_established(self, link):
        link.set_remote_identified_callback(self._receive_sender_identified)
        link.set_resource_strategy(RNS.Link.ACCEPT_APP)
        link.set_resource_callback(self._receive_resource_callback)
        link.set_resource_started_callback(self._receive_resource_started)
        link.set_resource_concluded_callback(self._receive_resource_concluded)

    def _receive_sender_identified(self, link, identity):
        if identity.hash not in self.allowed_identity_hashes:
            link.teardown()

    def _receive_resource_callback(self, resource):
        sender_identity = resource.link.get_remote_identity()
        if sender_identity and sender_identity.hash in self.allowed_identity_hashes:
            return True
        return False

    def _receive_resource_started(self, resource):
        transfer_id = resource.hash.hex()
        self.active_transfers[transfer_id] = {
            "resource": resource,
            "status": "receiving",
            "started_at": time.time(),
        }
        meter = traffic_stats.get_meter()

        def progress(res, _tid=transfer_id):
            total = getattr(res, "total_size", None)
            done = int(res.get_progress() * total) if total else None
            meter.transfer_progress(
                _tid,
                kind=traffic_stats.COMPONENT_RNCP,
                direction="rx",
                done=done,
                total=total,
                label=self._receive_label(res),
            )

        with contextlib.suppress(Exception):
            resource.progress_callback(progress)

    @staticmethod
    def _receive_label(resource):
        try:
            metadata = resource.metadata
            if isinstance(metadata, dict) and metadata.get("name"):
                name = metadata["name"]
                if isinstance(name, (bytes, bytearray)):
                    return bytes(name).decode("utf-8", errors="replace")
                return str(name)
        except Exception:
            pass
        return None

    def _receive_resource_concluded(self, resource):
        transfer_id = resource.hash.hex()
        if resource.status == RNS.Resource.COMPLETE:
            if resource.metadata:
                try:
                    filename = self._safe_received_filename(
                        resource.metadata["name"],
                    )
                    save_dir = os.path.join(self.storage_dir, "rncp_received")
                    os.makedirs(save_dir, exist_ok=True)

                    saved_filename = self._path_under_dir(save_dir, filename)
                    counter = 0

                    if self.allow_overwrite_on_receive:
                        if os.path.isfile(saved_filename):
                            try:
                                os.unlink(saved_filename)
                            except OSError:
                                # Failed to delete existing file, which is fine,
                                # we'll just fall through to the naming loop
                                pass

                    while os.path.isfile(saved_filename):
                        counter += 1
                        base, ext = os.path.splitext(filename)
                        saved_filename = self._path_under_dir(
                            save_dir,
                            f"{base}.{counter}{ext}",
                        )

                    shutil.move(resource.data.name, saved_filename)

                    if transfer_id in self.active_transfers:
                        self.active_transfers[transfer_id]["status"] = "completed"
                        self.active_transfers[transfer_id]["saved_path"] = (
                            saved_filename
                        )
                        self.active_transfers[transfer_id]["filename"] = filename
                    self._emit_receive_event(
                        {
                            "transfer_id": transfer_id,
                            "status": "completed",
                            "saved_path": saved_filename,
                            "filename": filename,
                            "error": None,
                        },
                    )
                except Exception as e:
                    if transfer_id in self.active_transfers:
                        self.active_transfers[transfer_id]["status"] = "error"
                        self.active_transfers[transfer_id]["error"] = str(e)
                    self._emit_receive_event(
                        {
                            "transfer_id": transfer_id,
                            "status": "error",
                            "saved_path": None,
                            "filename": None,
                            "error": str(e),
                        },
                    )
            else:
                # A complete resource without metadata cannot be saved under
                # any filename. Mark it as an error instead of leaving the
                # transfer stuck in receiving forever.
                if transfer_id in self.active_transfers:
                    self.active_transfers[transfer_id]["status"] = "error"
                    self.active_transfers[transfer_id]["error"] = (
                        "missing resource metadata"
                    )
                self._emit_receive_event(
                    {
                        "transfer_id": transfer_id,
                        "status": "error",
                        "saved_path": None,
                        "filename": None,
                        "error": "missing resource metadata",
                    },
                )
        elif transfer_id in self.active_transfers:
            self.active_transfers[transfer_id]["status"] = "failed"
            self._emit_receive_event(
                {
                    "transfer_id": transfer_id,
                    "status": "failed",
                    "saved_path": None,
                    "filename": None,
                    "error": None,
                },
            )
        if resource.status == RNS.Resource.COMPLETE:
            meter = traffic_stats.get_meter()
            total = getattr(resource, "total_size", None)
            if total:
                meter.transfer_progress(
                    transfer_id,
                    kind=traffic_stats.COMPONENT_RNCP,
                    direction="rx",
                    done=total,
                    total=total,
                    label=self._receive_label(resource),
                )
        traffic_stats.get_meter().transfer_finished(transfer_id)
        self._on_transfer_terminal(transfer_id)

    def _fetch_request(
        self,
        path,
        data,
        request_id,
        link_id,
        remote_identity,
        requested_at,
    ):
        if not self.fetch_jail:
            return self.REQ_FETCH_NOT_ALLOWED

        if not isinstance(data, str) or "\x00" in data:
            return self.REQ_FETCH_NOT_ALLOWED

        if data.startswith(self.fetch_jail + "/"):
            data = data.replace(self.fetch_jail + "/", "")
        try:
            file_path = os.path.realpath(
                os.path.join(self.fetch_jail, data.lstrip("/")),
            )
        except (OSError, ValueError):
            return self.REQ_FETCH_NOT_ALLOWED
        jail_real = os.path.realpath(self.fetch_jail)
        if not is_under_root(file_path, jail_real):
            return self.REQ_FETCH_NOT_ALLOWED

        target_link = None
        for link in RNS.Transport.active_links:
            if link.link_id == link_id:
                target_link = link
                break

        if not os.path.isfile(file_path):
            return False

        if target_link:
            handle = None
            try:
                metadata = {"name": os.path.basename(file_path).encode("utf-8")}
                handle = open(file_path, "rb")
                RNS.Resource(
                    handle,
                    target_link,
                    metadata=metadata,
                    auto_compress=self.fetch_auto_compress,
                    app_flag=True,
                )
                handle = None
                return True
            except Exception:
                if handle is not None:
                    with contextlib.suppress(OSError):
                        handle.close()
                return False

        return None

    def _is_reserved_storage_path(self, real: str) -> bool:
        root = os.path.realpath(self.storage_dir)
        if real == root:
            return True
        first = first_component_under(real, root)
        if first is None:
            return False
        return first in _RESERVED_RNCP_TOP or first.endswith(".db")

    def _default_fetch_jail(self) -> str:
        return os.path.join(self.storage_dir, "rncp_shared")

    def _resolve_fetch_jail(self, fetch_jail) -> str:
        """Confine listener fetch reads to the RNCP share directory."""
        root = self._default_fetch_jail()
        os.makedirs(root, exist_ok=True)
        if fetch_jail is None or (
            isinstance(fetch_jail, str) and not fetch_jail.strip()
        ):
            return root
        if not isinstance(fetch_jail, str):
            msg = "Invalid fetch jail"
            raise ValueError(msg)
        try:
            real = resolve_user_path(
                fetch_jail,
                default_root=root,
                allowed_roots=(root,),
                expanduser=True,
            )
        except PathJailError as exc:
            if exc.reason == "invalid":
                msg = "Invalid fetch jail"
                raise ValueError(msg) from exc
            msg = "Fetch jail must stay under the RNCP share directory"
            raise PermissionError(msg) from exc
        if self._is_reserved_storage_path(real):
            msg = "Fetch jail is a reserved identity-storage top"
            raise PermissionError(msg)
        os.makedirs(real, exist_ok=True)
        return real

    def _resolve_fetch_save_dir(self, save_path: str) -> str:
        """Jail fetch downloads under identity storage (or default downloads dir)."""
        try:
            real = resolve_user_path(
                save_path,
                default_root=self.storage_dir,
                allowed_roots=(self.storage_dir,),
                expanduser=True,
                forbidden_names=frozenset({".ssh", ".gnupg"}),
            )
        except PathJailError as exc:
            if exc.reason == "invalid":
                msg = "Invalid save path"
                raise ValueError(msg) from exc
            if exc.reason == "forbidden":
                msg = "Refusing to save into credential directories"
                raise PermissionError(msg) from exc
            msg = "Save path is outside the RNCP download jail"
            raise PermissionError(msg) from exc
        if self._is_reserved_storage_path(real):
            msg = "Save path is a reserved identity-storage top"
            raise PermissionError(msg)
        os.makedirs(real, exist_ok=True)
        return real

    def _resolve_send_path(self, file_path: str) -> str:
        """Resolve a local send path under storage or home, never identity keys."""
        home = os.path.expanduser("~")
        home = home if home and home != "~" else None
        try:
            real = resolve_user_path(
                file_path,
                default_root=self.storage_dir,
                allowed_roots=(self.storage_dir, home),
                expanduser=True,
            )
        except PathJailError as exc:
            if exc.reason == "invalid":
                msg = "Invalid file path"
                raise ValueError(msg) from exc
            msg = "File path is outside the RNCP send jail"
            raise PermissionError(msg) from exc
        base = os.path.basename(real)
        if base in _FORBIDDEN_RECEIVED_NAMES:
            msg = "Refusing to send identity private key material"
            raise PermissionError(msg)
        parts = {part for part in real.split(os.sep) if part}
        if parts & {".ssh", ".gnupg"}:
            msg = "Refusing to send credential material"
            raise PermissionError(msg)
        if self._is_reserved_storage_path(real):
            msg = "Refusing to send reserved identity-storage material"
            raise PermissionError(msg)
        if not os.path.isfile(real):
            msg = f"File not found: {file_path}"
            raise FileNotFoundError(msg)
        return real

    async def send_file(
        self,
        destination_hash: bytes,
        file_path: str,
        timeout: float | None = None,
        on_progress: Callable[[float], None] | None = None,
        no_compress: bool = False,
        on_transfer_started: Callable[[str], None] | None = None,
    ):
        file_path = self._resolve_send_path(file_path)

        if not RNS.Transport.has_path(destination_hash):
            reticulum_pathfinding.prepare_fresh_path_request(
                self.reticulum,
                destination_hash,
            )

        path_wait = self._path_wait_seconds(destination_hash, timeout)
        timeout_after = time.time() + path_wait
        while (
            not RNS.Transport.has_path(destination_hash) and time.time() < timeout_after
        ):
            await asyncio.sleep(0.1)

        if not RNS.Transport.has_path(destination_hash):
            msg = "Path not found to destination"
            raise TimeoutError(msg)

        receiver_identity = RNS.Identity.recall(destination_hash)
        if receiver_identity is None:
            msg = "Could not recall identity for destination"
            raise TimeoutError(msg)
        receiver_destination = RNS.Destination(
            receiver_identity,
            RNS.Destination.OUT,
            RNS.Destination.SINGLE,
            self.APP_NAME,
            "receive",
        )

        link = RNS.Link(receiver_destination)
        transfer_id: str | None = None
        handle = None
        try:
            timeout_after = time.time() + link_establishment_window(
                link,
                destination_hash,
                self.reticulum,
            )
            while link.status != RNS.Link.ACTIVE and time.time() < timeout_after:
                await asyncio.sleep(0.1)

            if link.status != RNS.Link.ACTIVE:
                msg = "Could not establish link to destination"
                raise TimeoutError(msg)

            link.identify(self.identity)

            auto_compress = not no_compress
            metadata = {"name": os.path.basename(file_path).encode("utf-8")}

            transfer_ref: dict[str, str | None] = {"id": None}
            send_label = os.path.basename(file_path)

            def progress_callback(resource):
                progress = resource.get_progress()
                if on_progress:
                    on_progress(progress)
                tid = transfer_ref["id"]
                if tid:
                    total = getattr(resource, "total_size", None)
                    done = int(progress * total) if total else None
                    traffic_stats.get_meter().transfer_progress(
                        tid,
                        kind=traffic_stats.COMPONENT_RNCP,
                        direction="tx",
                        peer=destination_hash.hex(),
                        done=done,
                        total=total,
                        label=send_label,
                    )

            handle = await asyncio.to_thread(open, file_path, "rb")
            resource = RNS.Resource(
                handle,
                link,
                metadata=metadata,
                callback=progress_callback,
                progress_callback=progress_callback,
                auto_compress=auto_compress,
                app_flag=True,
            )
            handle = None

            transfer_id = resource.hash.hex()
            transfer_ref["id"] = transfer_id
            self.active_transfers[transfer_id] = {
                "resource": resource,
                "status": "sending",
                "started_at": time.time(),
                "file_path": file_path,
            }
            if on_transfer_started:
                try:
                    on_transfer_started(transfer_id)
                except Exception:
                    pass

            while resource.status < RNS.Resource.COMPLETE:
                if self._is_cancelled(transfer_id):
                    with contextlib.suppress(Exception):
                        resource.cancel()
                    if transfer_id in self.active_transfers:
                        self.active_transfers[transfer_id]["status"] = "cancelled"
                        self._on_transfer_terminal(transfer_id)
                    traffic_stats.get_meter().transfer_finished(transfer_id)
                    msg = "Transfer cancelled"
                    raise InterruptedError(msg)
                if (
                    link.status == RNS.Link.CLOSED
                    and resource.status < RNS.Resource.COMPLETE
                ):
                    if transfer_id in self.active_transfers:
                        self.active_transfers[transfer_id]["status"] = "failed"
                        self._on_transfer_terminal(transfer_id)
                    traffic_stats.get_meter().transfer_finished(transfer_id)
                    msg = "File was not accepted by destination"
                    raise Exception(msg)
                await asyncio.sleep(0.1)
                if resource.status > RNS.Resource.COMPLETE:
                    msg = "File was not accepted by destination"
                    raise Exception(msg)

            if resource.status == RNS.Resource.COMPLETE:
                if transfer_id in self.active_transfers:
                    self.active_transfers[transfer_id]["status"] = "completed"
                    self._on_transfer_terminal(transfer_id)
                meter = traffic_stats.get_meter()
                total = getattr(resource, "total_size", None)
                if total:
                    meter.transfer_progress(
                        transfer_id,
                        kind=traffic_stats.COMPONENT_RNCP,
                        direction="tx",
                        peer=destination_hash.hex(),
                        done=total,
                        total=total,
                        label=send_label,
                    )
                meter.transfer_finished(transfer_id)
                return {
                    "transfer_id": transfer_id,
                    "status": "completed",
                    "file_path": file_path,
                }
            if transfer_id in self.active_transfers:
                self.active_transfers[transfer_id]["status"] = "failed"
                self._on_transfer_terminal(transfer_id)
            traffic_stats.get_meter().transfer_finished(transfer_id)
            msg = "Transfer failed"
            raise Exception(msg)
        except BaseException as exc:
            if handle is not None:
                with contextlib.suppress(OSError):
                    handle.close()
            if transfer_id is not None:
                entry = self.active_transfers.get(transfer_id)
                if entry is not None and entry.get("status") == "sending":
                    entry["status"] = (
                        "cancelled"
                        if isinstance(exc, (InterruptedError, asyncio.CancelledError))
                        else "failed"
                    )
                    self._on_transfer_terminal(transfer_id)
                traffic_stats.get_meter().transfer_finished(transfer_id)
            raise
        finally:
            with contextlib.suppress(Exception):
                link.teardown()

    async def fetch_file(
        self,
        destination_hash: bytes,
        file_path: str,
        timeout: float | None = None,
        on_progress: Callable[[float], None] | None = None,
        save_path: str | None = None,
        allow_overwrite: bool = False,
        on_transfer_started: Callable[[str], None] | None = None,
    ):
        if not RNS.Transport.has_path(destination_hash):
            reticulum_pathfinding.prepare_fresh_path_request(
                self.reticulum,
                destination_hash,
            )

        path_wait = self._path_wait_seconds(destination_hash, timeout)
        timeout_after = time.time() + path_wait
        while (
            not RNS.Transport.has_path(destination_hash) and time.time() < timeout_after
        ):
            await asyncio.sleep(0.1)

        if not RNS.Transport.has_path(destination_hash):
            msg = "Path not found to destination"
            raise TimeoutError(msg)

        listener_identity = RNS.Identity.recall(destination_hash)
        if listener_identity is None:
            msg = "Could not recall identity for destination"
            raise TimeoutError(msg)
        listener_destination = RNS.Destination(
            listener_identity,
            RNS.Destination.OUT,
            RNS.Destination.SINGLE,
            self.APP_NAME,
            "receive",
        )

        link = RNS.Link(listener_destination)
        transfer_id: str | None = None
        try:
            timeout_after = time.time() + link_establishment_window(
                link,
                destination_hash,
                self.reticulum,
            )
            while link.status != RNS.Link.ACTIVE and time.time() < timeout_after:
                await asyncio.sleep(0.1)

            if link.status != RNS.Link.ACTIVE:
                msg = "Could not establish link to destination"
                raise TimeoutError(msg)

            link.identify(self.identity)

            request_resolved = False
            request_status = "unknown"
            resource_resolved = False
            resource_status = "unrequested"
            current_resource = None
            meter = traffic_stats.get_meter()
            fetch_label = os.path.basename(file_path)

            def request_response(request_receipt):
                nonlocal request_resolved, request_status
                if request_receipt.response is None:
                    request_status = "remote_error"
                elif request_receipt.response == self.REQ_FETCH_NOT_ALLOWED:
                    request_status = "fetch_not_allowed"
                elif not request_receipt.response:
                    request_status = "not_found"
                else:
                    request_status = "found"
                request_resolved = True

            def request_failed(request_receipt):
                nonlocal request_resolved, request_status
                request_status = "unknown"
                request_resolved = True

            def fetch_resource_started(resource):
                nonlocal resource_status, current_resource, transfer_id
                current_resource = resource
                tid = None
                if hasattr(resource, "hash") and resource.hash:
                    tid = resource.hash.hex()
                if tid:
                    transfer_id = tid
                    self.active_transfers[tid] = {
                        "resource": resource,
                        "status": "fetching",
                        "started_at": time.time(),
                        "file_path": file_path,
                        "progress": 0.0,
                    }
                    if on_transfer_started:
                        try:
                            on_transfer_started(tid)
                        except Exception:
                            pass

                def progress_callback(resource):
                    progress = resource.get_progress()
                    if on_progress:
                        on_progress(progress)
                    if tid and tid in self.active_transfers:
                        self.active_transfers[tid]["progress"] = float(progress)
                        total = getattr(resource, "total_size", None)
                        done = int(progress * total) if total else None
                        meter.transfer_progress(
                            tid,
                            kind=traffic_stats.COMPONENT_RNCP,
                            direction="rx",
                            peer=destination_hash.hex(),
                            done=done,
                            total=total,
                            label=fetch_label,
                        )

                current_resource.progress_callback(progress_callback)
                resource_status = "started"

            saved_filename = None
            save_error = None
            if isinstance(save_path, str) and save_path.strip():
                try:
                    effective_save_path = self._resolve_fetch_save_dir(save_path)
                except (OSError, PermissionError, ValueError) as exc:
                    raise PermissionError(str(exc)) from exc
            else:
                effective_save_path = self._default_fetch_save_dir()

            def fetch_resource_concluded(resource):
                nonlocal resource_resolved, resource_status, saved_filename, save_error
                tid = transfer_id or (
                    resource.hash.hex() if getattr(resource, "hash", None) else None
                )
                try:
                    if resource.status == RNS.Resource.COMPLETE:
                        if resource.metadata:
                            try:
                                filename = self._safe_received_filename(
                                    resource.metadata["name"],
                                )
                                save_dir = effective_save_path
                                os.makedirs(save_dir, exist_ok=True)
                                saved_filename = self._path_under_dir(
                                    save_dir, filename
                                )

                                counter = 0
                                if allow_overwrite:
                                    if os.path.isfile(saved_filename):
                                        try:
                                            os.unlink(saved_filename)
                                        except OSError:
                                            pass

                                while os.path.isfile(saved_filename):
                                    counter += 1
                                    base, ext = os.path.splitext(filename)
                                    saved_filename = self._path_under_dir(
                                        save_dir,
                                        f"{base}.{counter}{ext}",
                                    )

                                shutil.move(resource.data.name, saved_filename)
                                resource_status = "completed"
                            except Exception as e:
                                resource_status = "error"
                                save_error = str(e)
                        else:
                            resource_status = "error"
                            save_error = "missing resource metadata"
                    else:
                        resource_status = "failed"
                finally:
                    resource_resolved = True
                    if tid and tid in self.active_transfers:
                        entry = self.active_transfers[tid]
                        if resource_status == "completed":
                            entry["status"] = "completed"
                            entry["saved_path"] = saved_filename
                            entry["filename"] = (
                                os.path.basename(saved_filename)
                                if saved_filename
                                else None
                            )
                            total = getattr(resource, "total_size", None)
                            if total:
                                meter.transfer_progress(
                                    tid,
                                    kind=traffic_stats.COMPONENT_RNCP,
                                    direction="rx",
                                    peer=destination_hash.hex(),
                                    done=total,
                                    total=total,
                                    label=fetch_label,
                                )
                        elif resource_status == "error":
                            entry["status"] = "error"
                            entry["error"] = save_error
                        else:
                            entry["status"] = "failed"
                            entry["error"] = save_error
                        meter.transfer_finished(tid)
                        self._on_transfer_terminal(tid)

            link.set_resource_strategy(RNS.Link.ACCEPT_ALL)
            link.set_resource_started_callback(fetch_resource_started)
            link.set_resource_concluded_callback(fetch_resource_concluded)
            link.request(
                "fetch_file",
                data=file_path,
                response_callback=request_response,
                failed_callback=request_failed,
            )

            request_deadline = (
                asyncio.get_running_loop().time() + FETCH_REQUEST_TIMEOUT_S
            )
            while not request_resolved:
                if asyncio.get_running_loop().time() > request_deadline:
                    msg = "Timed out waiting for fetch request"
                    raise TimeoutError(msg)
                await asyncio.sleep(0.1)

            if request_status == "fetch_not_allowed":
                msg = "Fetch request not allowed by remote"
                raise PermissionError(msg)
            if request_status == "not_found":
                msg = f"File not found on remote: {file_path}"
                raise FileNotFoundError(msg)
            if request_status == "remote_error":
                msg = "Remote error during fetch request"
                raise Exception(msg)
            if request_status == "unknown":
                msg = "Unknown error during fetch request"
                raise Exception(msg)

            resolve_deadline = asyncio.get_running_loop().time() + 120.0
            while not resource_resolved:
                if asyncio.get_running_loop().time() > resolve_deadline:
                    msg = "Timed out waiting for remote resource"
                    raise TimeoutError(msg)
                if current_resource is not None and hasattr(current_resource, "hash"):
                    tid = getattr(current_resource, "hash", None)
                    if tid is not None and self._is_cancelled(tid.hex()):
                        with contextlib.suppress(Exception):
                            current_resource.cancel()
                        tid_hex = tid.hex()
                        if tid_hex in self.active_transfers:
                            self.active_transfers[tid_hex]["status"] = "cancelled"
                            self._on_transfer_terminal(tid_hex)
                        meter.transfer_finished(tid_hex)
                        msg = "Transfer cancelled"
                        raise InterruptedError(msg)
                await asyncio.sleep(0.1)

            if resource_status == "completed":
                return {
                    "transfer_id": transfer_id,
                    "status": "completed",
                    "file_path": saved_filename,
                }
            if save_error:
                msg = f"Transfer failed: {resource_status}: {save_error}"
            else:
                msg = f"Transfer failed: {resource_status}"
            raise Exception(msg)
        except BaseException as exc:
            if transfer_id is not None:
                entry = self.active_transfers.get(transfer_id)
                if entry is not None and entry.get("status") == "fetching":
                    entry["status"] = (
                        "cancelled"
                        if isinstance(exc, (InterruptedError, asyncio.CancelledError))
                        else "failed"
                    )
                    self._on_transfer_terminal(transfer_id)
                    meter.transfer_finished(transfer_id)
            raise
        finally:
            with contextlib.suppress(Exception):
                link.teardown()

    def get_transfer_status(self, transfer_id: str):
        if transfer_id in self.active_transfers:
            transfer = self.active_transfers[transfer_id]
            resource = transfer.get("resource")
            if resource is not None:
                try:
                    progress = float(resource.get_progress())
                except Exception:
                    progress = float(transfer.get("progress") or 0.0)
            else:
                progress = float(transfer.get("progress") or 0.0)
            return {
                "transfer_id": transfer_id,
                "status": transfer["status"],
                "progress": progress,
                "file_path": transfer.get("file_path"),
                "saved_path": transfer.get("saved_path"),
                "filename": transfer.get("filename"),
                "error": transfer.get("error"),
            }
        return None
