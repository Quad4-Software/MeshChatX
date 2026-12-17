# SPDX-License-Identifier: 0BSD

"""Reticulum Relay Chat session management.

Contains RRCHub, which owns the Reticulum link and protocol state for a
single hub, and RRCManager, which tracks the set of configured hubs,
persists them, and relays change and message notifications to the application.
"""

import contextlib
import hashlib
import os
import random  # noqa: F401
import threading
import time

import RNS

import meshchatx.src.backend.rrc.hub as _rrc_hub
from meshchatx.src.backend.path_utils import (
    path_response_window as path_response_window,
)
from meshchatx.src.backend.path_utils import (
    slowest_online_bitrate as slowest_online_bitrate,
)
from meshchatx.src.backend.rrc import protocol as proto
from meshchatx.src.backend.rrc.hub import (
    AUTO_CONNECT_STAGGER_S,
    BAD_KEY_MARKERS,
    DEFAULT_DEST_NAME,
    FORCED_LEAVE_MARKERS,
    HISTORY_DIR_NAME,
    HISTORY_FILENAME_SANITIZE_RE,
    JOIN_FATAL_MARKERS,
    MAX_HUB_ENTRIES,
    MAX_ROOM_KEYS,
    MAX_WIRE_ROOM_BYTES,
    RRCHub,
)
from meshchatx.src.backend.rrc.hub import (
    CONNECT_LINK_WATCHDOG_S as CONNECT_LINK_WATCHDOG_S,
)
from meshchatx.src.backend.rrc.hub import (
    CONNECT_PATH_RETRY_S as CONNECT_PATH_RETRY_S,
)
from meshchatx.src.backend.rrc.hub import (
    DELIVERY_TIMEOUT_S as DELIVERY_TIMEOUT_S,
)
from meshchatx.src.backend.rrc.hub import (
    DUP_WARN_COUNTS as DUP_WARN_COUNTS,
)
from meshchatx.src.backend.rrc.hub import (
    MANUAL_CONNECT_MIN_INTERVAL_S as MANUAL_CONNECT_MIN_INTERVAL_S,
)
from meshchatx.src.backend.rrc.hub import (
    MAX_PACKET_BYTES as MAX_PACKET_BYTES,
)
from meshchatx.src.backend.rrc.hub import (
    PATH_REQUEST_REFILL_S as PATH_REQUEST_REFILL_S,
)
from meshchatx.src.backend.rrc.hub import (
    RECONNECT_BACKOFF_MAX_S as RECONNECT_BACKOFF_MAX_S,
)
from meshchatx.src.backend.rrc.hub import (
    RateLimitedError as RateLimitedError,
)
from meshchatx.src.backend.rrc.room_key_crypto import decrypt_room_key, encrypt_room_key
from meshchatx.src.path_utils import atomic_write_bytes


class _ManagerNameRef:
    """Reads a module global from manager when used as a number."""

    __slots__ = ("_name",)

    def __init__(self, name):
        self._name = name

    def _value(self):
        import meshchatx.src.backend.rrc.manager as mgr

        return getattr(mgr, self._name)

    def __float__(self):
        return float(self._value())

    def __int__(self):
        return int(self._value())

    def __index__(self):
        return int(self._value())

    def __repr__(self):
        return repr(self._value())

    def __eq__(self, other):
        return self._value() == other

    def __ne__(self, other):
        return self._value() != other

    def __lt__(self, other):
        return self._value() < other

    def __le__(self, other):
        return self._value() <= other

    def __gt__(self, other):
        return self._value() > other

    def __ge__(self, other):
        return self._value() >= other

    def __add__(self, other):
        return self._value() + other

    def __radd__(self, other):
        return other + self._value()

    def __sub__(self, other):
        return self._value() - other

    def __rsub__(self, other):
        return other - self._value()

    def __mul__(self, other):
        return self._value() * other

    def __rmul__(self, other):
        return other * self._value()

    def __truediv__(self, other):
        return self._value() / other

    def __rtruediv__(self, other):
        return other / self._value()


def _hub_slowest_online_bitrate(*args, **kwargs):
    import meshchatx.src.backend.rrc.manager as mgr

    return mgr.slowest_online_bitrate(*args, **kwargs)


def _hub_path_response_window(*args, **kwargs):
    import meshchatx.src.backend.rrc.manager as mgr

    return mgr.path_response_window(*args, **kwargs)


_rrc_hub.slowest_online_bitrate = _hub_slowest_online_bitrate
_rrc_hub.path_response_window = _hub_path_response_window
for _patch_name in ("CONNECT_LINK_WATCHDOG_S", "CONNECT_PATH_RETRY_S"):
    setattr(_rrc_hub, _patch_name, _ManagerNameRef(_patch_name))


class RRCManager:
    """Owns the set of configured RRC hubs and relays their events."""

    def __init__(
        self,
        identity,
        storage_dir,
        get_nickname=None,
        get_name_for_identity_hash=None,
        history_per_room_cap=5000,
        filter_loaded_history=True,
        ephemeral_notices=RRCHub.SYS_NOTICE_TIMEOUT,
        database=None,
    ):
        self.identity = identity
        self.storage_dir = storage_dir
        self._get_nickname = get_nickname
        self.get_name_for_identity_hash = get_name_for_identity_hash
        self.history_per_room_cap = history_per_room_cap
        self.filter_loaded_history = filter_loaded_history
        self.ephemeral_notices = ephemeral_notices
        self.database = database

        self.hubs = []
        self._server_manager = None
        self._lock = threading.RLock()
        self._change_callback = None
        self._message_callback = None
        self._active_hub = None
        self._active_room = None
        self._loaded = False
        self._loading = False
        self._interface_wait_done = False
        self._save_lock = threading.Lock()

    def set_database(self, database):
        self.database = database

    def _private_key_bytes(self):
        identity = self.identity
        if identity is None:
            return None
        with contextlib.suppress(Exception):
            key = identity.get_private_key()
            if isinstance(key, (bytes, bytearray)) and key:
                return bytes(key)
        return None

    def _room_key_dao(self):
        db = self.database
        if db is None:
            return None
        return getattr(db, "rrc_room_keys", None)

    @staticmethod
    def _hub_hash_hex(hub_or_hash):
        if isinstance(hub_or_hash, RRCHub):
            return hub_or_hash.hub_hash.hex()
        if isinstance(hub_or_hash, (bytes, bytearray)):
            return bytes(hub_or_hash).hex()
        if isinstance(hub_or_hash, str):
            return hub_or_hash.strip().lower()
        msg = "invalid hub hash"
        raise TypeError(msg)

    @staticmethod
    def _dest_name_for(hub_or_dest):
        if isinstance(hub_or_dest, RRCHub):
            return hub_or_dest.dest_name or DEFAULT_DEST_NAME
        if isinstance(hub_or_dest, str) and hub_or_dest.strip():
            return hub_or_dest.strip()
        return DEFAULT_DEST_NAME

    def remember_room_key(self, hub, room, key):
        """Encrypt and persist a room key for later joins."""
        dao = self._room_key_dao()
        private_key = self._private_key_bytes()
        if dao is None or private_key is None:
            msg = "room key storage is unavailable"
            raise RuntimeError(msg)
        room_n = proto.normalize_room(room)
        nonce, ciphertext = encrypt_room_key(private_key, key)
        dao.upsert(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
            room_n,
            nonce,
            ciphertext,
        )

    def forget_room_key(self, hub, room):
        dao = self._room_key_dao()
        if dao is None:
            return 0
        room_n = proto.normalize_room(room)
        return dao.delete(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
            room_n,
        )

    def get_room_key(self, hub, room):
        """Return the decrypted room key, or None when missing or undecryptable."""
        dao = self._room_key_dao()
        private_key = self._private_key_bytes()
        if dao is None or private_key is None:
            return None
        room_n = proto.normalize_room(room)
        row = dao.get(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
            room_n,
        )
        if not row:
            return None
        try:
            return decrypt_room_key(private_key, row["nonce"], row["ciphertext"])
        except Exception:
            return None

    def has_stored_room_key(self, hub, room):
        dao = self._room_key_dao()
        if dao is None:
            return False
        room_n = proto.normalize_room(room)
        row = dao.get(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
            room_n,
        )
        return row is not None

    def list_stored_room_keys(self, hub):
        dao = self._room_key_dao()
        if dao is None:
            return []
        rows = dao.list_for_hub(
            self._hub_hash_hex(hub),
            self._dest_name_for(hub),
        )
        return [
            {
                "hub_hash": row["hub_hash"],
                "dest_name": row["dest_name"],
                "room": row["room"],
                "updated_at": row.get("updated_at"),
            }
            for row in rows or []
        ]

    @staticmethod
    def is_bad_key_error(text):
        if not isinstance(text, str):
            return False
        lowered = text.strip().lower()
        # Require the words "bad key" so mode hints like "enable +k" do not wipe storage.
        return any(marker in lowered for marker in BAD_KEY_MARKERS)

    @staticmethod
    def is_forced_leave_error(text):
        if not isinstance(text, str):
            return False
        lowered = text.strip().lower()
        return any(marker in lowered for marker in FORCED_LEAVE_MARKERS)

    @staticmethod
    def is_fatal_join_error(text):
        """Whether a JOIN error means the room can never be joined.

        Transient failures like rate limiting must keep room membership
        and history so saved rooms can retry on the next connect.
        """
        if not isinstance(text, str):
            return False
        lowered = text.strip().lower()
        return any(marker in lowered for marker in JOIN_FATAL_MARKERS)

    def get_nickname(self):
        if self._get_nickname is None:
            return None
        try:
            n = self._get_nickname()
        except Exception:
            return None
        return n if isinstance(n, str) and n else None

    def set_server_manager(self, server_manager):
        self._server_manager = server_manager

    def find_local_server(self, hub_hash):
        """Return a running locally hosted hub matching hub_hash, if any."""
        sm = self._server_manager
        if sm is None:
            return None
        with contextlib.suppress(Exception):
            for hub in list(sm.hubs):
                if hub.running and hub.dest_hash == hub_hash:
                    return hub
        return None

    def set_change_callback(self, cb):
        self._change_callback = cb

    def set_message_callback(self, cb):
        self._message_callback = cb

    def _notify_change(self, hub=None):
        with contextlib.suppress(Exception):
            if self._change_callback is not None:
                self._change_callback(hub)

    def _notify_messages(self, hub, msg):
        with contextlib.suppress(Exception):
            if self._message_callback is not None:
                self._message_callback(hub, msg)

    def _on_welcome(self, hub):
        with hub._lock:
            rooms_to_rejoin = list(hub.rooms)

        def join(room):
            with contextlib.suppress(Exception):
                key = self.get_room_key(hub, room)
                hub.join_room(room, key=key, silent=True)

        for index, room in enumerate(rooms_to_rejoin):
            delay = index * AUTO_CONNECT_STAGGER_S
            if delay <= 0:
                join(room)
                continue
            timer = threading.Timer(delay, join, args=(room,))
            timer.daemon = True
            timer.start()

    def set_active(self, hub, room):
        with contextlib.suppress(ValueError):
            room = proto.normalize_room(room)
        self._active_hub = hub
        self._active_room = room
        if hub is not None and room is not None:
            hub.mark_read(room)

    def active_room_for(self, hub):
        if self._active_hub is hub:
            return self._active_room
        return None

    def add_hub(self, hub_hash, dest_name=None, name=None):
        with self._lock:
            for h in self.hubs:
                if h.hub_hash == hub_hash and h.dest_name == (
                    dest_name or proto.DEFAULT_DEST_NAME
                ):
                    return h
            hub = RRCHub(self, hub_hash, dest_name=dest_name, name=name)
            self.hubs.append(hub)
        self.save()
        self._notify_change()
        return hub

    def remove_hub(self, hub):
        with self._lock:
            if hub in self.hubs:
                self.hubs.remove(hub)
        with contextlib.suppress(Exception):
            hub.disconnect()
        dao = self._room_key_dao()
        if dao is not None:
            with contextlib.suppress(Exception):
                dao.delete_for_hub(
                    self._hub_hash_hex(hub),
                    self._dest_name_for(hub),
                )
        self.save()
        self._notify_change()

    def find_hub(self, hub_hash, dest_name=None):
        dn = dest_name or proto.DEFAULT_DEST_NAME
        with self._lock:
            for h in self.hubs:
                if h.hub_hash == hub_hash and h.dest_name == dn:
                    return h
        return None

    def find_hub_by_hex(self, hub_hash_hex, dest_name=None):
        try:
            hub_hash = bytes.fromhex(hub_hash_hex)
        except (ValueError, TypeError):
            return None
        if dest_name is not None:
            return self.find_hub(hub_hash, dest_name=dest_name)
        with self._lock:
            for h in self.hubs:
                if h.hub_hash == hub_hash:
                    return h
        return None

    def _store_path(self):
        return os.path.join(self.storage_dir, "rrc_hubs")

    def _history_root(self):
        return os.path.join(self.storage_dir, HISTORY_DIR_NAME)

    def _history_dir(self, hub):
        hub_key = hub.hub_hash.hex()
        if hub.dest_name and hub.dest_name != proto.DEFAULT_DEST_NAME:
            suffix = hashlib.sha256(hub.dest_name.encode("utf-8")).hexdigest()[:8]
            hub_key = hub_key + "__" + suffix
        return os.path.join(self._history_root(), hub_key)

    def _history_path(self, hub, room):
        sanitized = HISTORY_FILENAME_SANITIZE_RE.sub("_", room or "")[:64]
        room_hash = hashlib.sha256((room or "").encode("utf-8")).hexdigest()[:8]
        if sanitized:
            filename = sanitized + "_" + room_hash + ".log"
        else:
            filename = room_hash + ".log"
        return os.path.join(self._history_dir(hub), filename)

    def _ensure_history_dir(self, hub):
        d = self._history_dir(hub)
        os.makedirs(d, exist_ok=True)
        return d

    def load(self):
        if self._loaded:
            return
        self._loaded = True
        path = self._store_path()
        if not os.path.isfile(path):
            return
        self._loading = True
        try:
            with open(path, "rb") as f:
                data = f.read()
            obj = proto.decode(data)
            if not isinstance(obj, dict):
                return
            entries = obj.get("hubs")
            if not isinstance(entries, list):
                return
            for e in entries[:MAX_HUB_ENTRIES]:
                self._load_hub_entry(e)
        except Exception as e:
            RNS.log("Failed to load RRC hubs: " + str(e), RNS.LOG_ERROR)
        finally:
            self._loading = False

    def _wait_for_first_interface(self, timeout_s=15.0):
        """Block until some interface is online so path requests reach the mesh.

        Startup fires connect attempts as soon as Reticulum exists, but TCP
        client interfaces and shared-instance links take a beat to come up.
        A path request sent in that gap is dropped and costs a whole response
        window before the hub fails over to reconnect backoff. Wait briefly
        for any online interface instead. Interfaces absent entirely (pure
        loopback setups) bail after a short grace so nothing stalls forever.
        """
        deadline = time.monotonic() + timeout_s
        empty_grace = time.monotonic() + 3.0
        while time.monotonic() < deadline:
            try:
                reticulum = RNS.Reticulum.get_instance()
            except Exception:
                # No Reticulum at all (degraded mode): nothing to wait for.
                return False
            try:
                stats = reticulum.get_interface_stats()
                interfaces = stats.get("interfaces", [])
                if not isinstance(interfaces, (list, tuple)):
                    interfaces = []
                for iface in interfaces:
                    if iface.get("status"):
                        return True
                if not interfaces and time.monotonic() > empty_grace:
                    return False
            except Exception:
                pass
            time.sleep(0.25)
        return False

    def connect_auto_reconnect_hubs(self):
        """Connect hubs that have auto-reconnect enabled (e.g. after startup load)."""
        with self._lock:
            hubs = [h for h in self.hubs if h.auto_reconnect]
        if not hubs:
            return
        if not self._interface_wait_done:
            self._interface_wait_done = True
            self._wait_for_first_interface()
        started = 0
        for hub in hubs:
            with hub._lock:
                if hub.status in (
                    RRCHub.STATUS_CONNECTING,
                    RRCHub.STATUS_CONNECTED,
                ):
                    continue
            hub.connect()
            started += 1
            if started < len(hubs):
                time.sleep(AUTO_CONNECT_STAGGER_S)

    def _load_hub_entry(self, e):
        if not isinstance(e, dict):
            return
        hh = e.get("hash")
        if not isinstance(hh, (bytes, bytearray)):
            return
        dn = e.get("dest_name")
        nm = e.get("name")
        hub = self.add_hub(
            bytes(hh),
            dest_name=dn if isinstance(dn, str) else None,
            name=nm if isinstance(nm, str) else None,
        )
        rooms = e.get("rooms")
        if isinstance(rooms, list):
            for r in rooms[:MAX_ROOM_KEYS]:
                if (
                    isinstance(r, str)
                    and len(r.encode("utf-8", errors="replace")) <= MAX_WIRE_ROOM_BYTES
                ):
                    with contextlib.suppress(Exception):
                        hub.add_room(r)
        parted = e.get("parted_rooms")
        if isinstance(parted, list):
            for r in parted[:MAX_ROOM_KEYS]:
                if (
                    isinstance(r, str)
                    and len(r.encode("utf-8", errors="replace")) <= MAX_WIRE_ROOM_BYTES
                ):
                    with contextlib.suppress(Exception):
                        rn = proto.normalize_room(r)
                        with hub._lock:
                            if (
                                rn not in hub.messages
                                and len(hub.messages) < MAX_ROOM_KEYS
                            ):
                                hub.messages[rn] = []
                                hub._room_bytes.pop(rn, None)
                                hub._room_bytes_dirty.discard(rn)
        cn = e.get("custom_name")
        if isinstance(cn, str) and cn.strip():
            hub.custom_name = cn.strip()
        hi = e.get("hub_icon")
        if isinstance(hi, str) and hi.strip():
            with contextlib.suppress(ValueError):
                hub.set_hub_icon(hi.strip(), save=False)
        ro = e.get("room_order")
        if isinstance(ro, list):
            cleaned = []
            for r in ro[:MAX_ROOM_KEYS]:
                if isinstance(r, str) and r.strip():
                    with contextlib.suppress(ValueError):
                        cleaned.append(proto.normalize_room(r))
            hub.room_order = cleaned
        ar = e.get("auto_reconnect")
        if isinstance(ar, bool):
            hub.auto_reconnect = ar
        elif ar is None:
            hub.auto_reconnect = True
        al = e.get("auto_list")
        if isinstance(al, bool):
            hub.auto_list = al
        aw = e.get("auto_who")
        if isinstance(aw, bool):
            hub.auto_who = aw
        no = e.get("nick")
        if isinstance(no, str) and no:
            hub.nick_override = no
        try:
            hub._load_history()
        except Exception as ex:
            RNS.log(
                "Failed to load RRC history for " + hub.name + ": " + str(ex),
                RNS.LOG_ERROR,
            )

    def save(self):
        if self._loading:
            return
        path = self._store_path()
        tmp_path = path + ".tmp"
        with self._save_lock:
            try:
                with self._lock:
                    entries = [self._hub_entry(h) for h in self.hubs]
                data = proto.encode({"hubs": entries})
                atomic_write_bytes(path, data)
            except Exception:
                with contextlib.suppress(Exception):
                    os.unlink(tmp_path)

    def _hub_entry(self, h):
        with h._lock:
            joined = set(h.rooms)
            parted = set(h.messages.keys()) - joined
        entry = {
            "hash": h.hub_hash,
            "dest_name": h.dest_name,
            "name": h.name,
            "rooms": sorted(joined),
            "parted_rooms": sorted(parted),
            "auto_reconnect": bool(h.auto_reconnect),
            "auto_list": bool(h.auto_list),
            "auto_who": bool(h.auto_who),
        }
        if isinstance(h.nick_override, str) and h.nick_override:
            entry["nick"] = h.nick_override
        if isinstance(h.custom_name, str) and h.custom_name:
            entry["custom_name"] = h.custom_name
        icon = h.get_hub_icon()
        if icon:
            entry["hub_icon"] = icon
        if h.room_order:
            entry["room_order"] = list(h.room_order)
        return entry

    def reorder_hubs(self, hub_hashes):
        if not isinstance(hub_hashes, list):
            return False
        order = []
        for hh in hub_hashes:
            if not isinstance(hh, str):
                continue
            hub = self.find_hub_by_hex(hh.strip())
            if hub is not None:
                order.append(hub)
        with self._lock:
            remaining = [h for h in self.hubs if h not in order]
            self.hubs = order + remaining
        self.save()
        self._notify_change()
        return True

    def to_dict(self):
        """Return a JSON-serializable summary of all configured hubs."""
        with self._lock:
            hubs = list(self.hubs)
        return {"hubs": [h.to_dict() for h in hubs]}

    def shutdown(self):
        for h in list(self.hubs):
            with contextlib.suppress(Exception):
                h.disconnect()
