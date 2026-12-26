# SPDX-License-Identifier: 0BSD AND MIT

import contextlib
import re
import secrets
import time

from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.page_node_manager import snapshot_page_nodes


class ReticulumMeshChatPageServeMixin:
    def _has_running_local_page_node(self, destination_hash) -> bool:
        """Return whether the hash belongs to a running local page node."""
        for node in snapshot_page_nodes(self.page_node_manager):
            if not node.running or not node.destination:
                continue
            if node.destination.hash == destination_hash:
                return True
        return False

    def _try_serve_local_page_node(
        self,
        destination_hash,
        page_path,
        request_data=None,
        link_id=None,
        remote_identity=None,
    ):
        """Serve a page from disk when the hash matches a local page node.

        Returns the page content string, or None.
        """
        for node in snapshot_page_nodes(self.page_node_manager):
            if not node.running or not node.destination:
                continue
            if node.destination.hash == destination_hash:
                # Match remote dispatch: only "/page/<name>" resolves.
                # Any other prefix or nested path must fall through and
                # fail the same way an unregistered request path would.
                path = page_path
                hash_prefix = f"{destination_hash.hex()}:"
                if path.startswith(hash_prefix):
                    path = path[len(hash_prefix) :]
                page_name = path.lstrip("/")
                if not page_name.startswith("page/"):
                    return None
                page_name = page_name[len("page/") :]
                if not page_name or "/" in page_name or "\\" in page_name:
                    return None
                raw = node.serve_page_content(
                    page_name,
                    data=request_data,
                    link_id=link_id,
                    remote_identity=remote_identity,
                )
                if raw is None:
                    return None
                return raw.decode("utf-8", errors="replace")
        return None

    def _extract_page_file_links(self, page_content: str) -> set[str]:
        """Return file paths referenced by a Nomad page for image grants."""
        if not isinstance(page_content, str):
            return set()
        links = set()
        # Match "hash:/media/..." and "hash:/file/..." image links.
        pattern = re.compile(
            r"(?:[a-f0-9]{32})?:/(?:media|file)/([^\s)`\"'\\]+\.(?:webp|png|jpe?g|bmp|gif|tiff))",
            re.IGNORECASE,
        )
        for m in pattern.finditer(page_content):
            path = m.group(1)
            if not path or ".." in path:
                continue
            links.add(path)
        return links

    @staticmethod
    def _page_file_grant_key(client, *, create: bool = True):
        # CPython recycles id() once a WebSocketResponse is collected, so a
        # new socket could inherit stale grants within the TTL. Grants are
        # keyed by the random token init_client_runtime stamps at upgrade.
        # the lazy fallback covers clients that bypassed it.
        token = getattr(client, "_meshchatx_page_grant_token", None)
        if not token:
            if not create:
                return id(client)
            token = secrets.token_hex(16)
            try:
                client._meshchatx_page_grant_token = token
            except (AttributeError, TypeError):
                return id(client)
        return token

    def _register_page_file_grant(
        self,
        client,
        destination_hash: bytes,
        page_path: str,
        page_content: str,
        ttl: float = 300,
    ) -> None:
        """Remember the files a client is allowed to fetch from a page."""
        key = self._page_file_grant_key(client)
        now = time.time()
        # Prune expired entries and old clients.
        self._page_file_grants = {
            k: v for k, v in self._page_file_grants.items() if v.get("expires", 0) > now
        }
        grant = self._page_file_grants.setdefault(
            key,
            {"expires": now + ttl, "destinations": {}},
        )
        grant["expires"] = now + ttl
        destinations = grant.setdefault("destinations", {})
        # Bound per-client grant state: a crawler-scripted client must not
        # grow this dict forever within the TTL.
        while len(destinations) >= 64 and destination_hash.hex() not in destinations:
            destinations.pop(next(iter(destinations)))
        dest_pages = destinations.setdefault(destination_hash.hex(), {})
        norm_path = self._normalize_grant_page_path(destination_hash, page_path)
        while len(dest_pages) >= 64 and norm_path not in dest_pages:
            dest_pages.pop(next(iter(dest_pages)))
        dest_pages[norm_path] = self._extract_page_file_links(page_content)

    def _clear_active_downloads_for_client(self, client) -> None:
        """Cancel nomad downloads whose callbacks would hit a dead client."""
        for download_id, downloader in list(self.active_downloads.items()):
            if getattr(downloader, "_meshchatx_client", None) is not client:
                continue
            self.active_downloads.pop(download_id, None)
            cancel = getattr(downloader, "cancel", None)
            if callable(cancel):
                with contextlib.suppress(Exception):
                    cancel()

    def _clear_page_file_grants_for_client(self, client) -> None:
        """Drop all page-file grants held by a disconnected client."""
        self._page_file_grants.pop(
            self._page_file_grant_key(client, create=False),
            None,
        )

    @staticmethod
    def _normalize_grant_page_path(destination_hash: bytes, page_path: str) -> str:
        """Strip the "hash:" prefix the frontend sends inside page_path."""
        prefix = f"{destination_hash.hex()}:"
        if page_path.startswith(prefix):
            return page_path[len(prefix) :]
        return page_path

    def _check_page_file_grant(
        self,
        client,
        destination_hash: bytes,
        page_path: str,
        file_path: str,
    ) -> bool:
        """Check whether a client may fetch a file from a recently loaded page."""
        key = self._page_file_grant_key(client, create=False)
        grant = self._page_file_grants.get(key)
        if not grant or grant.get("expires", 0) <= time.time():
            return False
        by_dest = grant.get("destinations", {})
        by_page = by_dest.get(destination_hash.hex(), {}).get(
            self._normalize_grant_page_path(destination_hash, page_path)
        )
        if not by_page:
            return False
        name = file_path.lstrip("/")
        if name.startswith("media/"):
            name = name.removeprefix("media/")
        elif name.startswith("file/"):
            name = name.removeprefix("file/")
        return name in by_page

    def _try_serve_local_page_node_file(
        self,
        destination_hash,
        file_path,
        *,
        client=None,
        page_path=None,
        request_data=None,
    ):
        """Serve a file from disk when the hash matches a local page node.

        Returns (file_name, file_bytes), or None.
        """
        # Image downloads must be tied to a recently loaded page grant.
        if isinstance(request_data, dict) and request_data.get("image_id") is not None:
            if client is None or page_path is None:
                return None
            if not self._check_page_file_grant(
                client, destination_hash, page_path, file_path
            ):
                return None

        for node in snapshot_page_nodes(self.page_node_manager):
            if not node.running or not node.destination:
                continue
            if node.destination.hash == destination_hash:
                # Match remote dispatch: only "/media/<name>" and
                # "/file/<name>" resolve. Any other prefix or nested path
                # must fail the same way it would on a remote node.
                path = file_path
                hash_prefix = f"{destination_hash.hex()}:"
                if path.startswith(hash_prefix):
                    path = path[len(hash_prefix) :]
                if path.startswith("/media/"):
                    return node.serve_media(path)
                file_name = path.lstrip("/")
                if not file_name.startswith("file/"):
                    return None
                file_name = file_name[len("file/") :]
                if not file_name or "/" in file_name or "\\" in file_name:
                    return None
                return node.read_hosted_file(file_name)
        return None

    def _register_local_page_node_announce(self, node):
        """Insert a synthetic announce for a local page node into the database.

        Ensures the node appears in the NomadNet announce list without RNS loopback.
        """
        ctx = self.current_context
        if not ctx or not ctx.running or not ctx.announce_manager or not ctx.database:
            return
        if not node.destination or not node.identity:
            return
        destination_hash = node.destination.hash
        aspect = "nomadnetwork.node"
        app_data = node.name.encode("utf-8")
        ctx.announce_manager.upsert_announce(
            getattr(self, "reticulum", None),
            node.identity,
            destination_hash,
            aspect,
            app_data,
            None,
            force_store=True,
        )
        announce = ctx.database.announces.get_announce_by_hash(destination_hash.hex())
        if announce:
            AsyncUtils.run_async(
                self.websocket_broadcast(
                    {
                        "type": "announce",
                        "announce": self.convert_db_announce_to_dict(announce),
                    },
                ),
            )

    # queues a crawler task for the provided destination and path
