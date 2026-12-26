# SPDX-License-Identifier: 0BSD

"""Plugin permission catalog, grant normalization, and network endpoint scanning."""

from __future__ import annotations

import ipaddress
import json
import os
import re
import socket
from typing import Any
from urllib.parse import urlparse

from aiohttp.abc import AbstractResolver

KNOWN_HOOKS = frozenset(
    {
        "announce.received",
        "rns.link.event",
        "lxmf.message.created",
        "lxmf.message.deleted",
        "lxmf.message.state",
        "lxmf.delivery",
        "lxmf.telemetry",
        "file.transfer.progress",
        "file.download.started",
        "file.download.cancelled",
        "shell.session",
        "shell.output",
        "rrc.message",
    },
)

KNOWN_MANAGERS = frozenset(
    {
        "destinationPath.read",
        "debugLog.read",
        "status.read",
        "contacts.read",
        "nodes.read",
        "conversations.list",
        "messages.read",
        "message.send",
        "telemetry.read",
        "rnsLink.open",
        "rnsLink.identify",
        "rnsLink.request",
        "rnsLink.send",
        "rnsLink.close",
    },
)

KNOWN_STORAGE = frozenset({"isolated", "none"})
KNOWN_NETWORK = frozenset({"none", "fetch"})
KNOWN_CLIPBOARD = frozenset({"none", "read", "write", "read-write"})
KNOWN_UI = frozenset({"none", "sandboxed-html"})
KNOWN_MAP = frozenset({"none", "read", "write", "read-write"})
MAP_PERMISSION_MODES = ("read", "write")
CLIPBOARD_PERMISSION_MODES = ("read", "write")
PYTHON_BACKEND_PERMISSION = "backend:python"

_URL_IN_TEXT_RE = re.compile(r"""https?://[^\s"'<>\\)]+""")
_SCAN_EXTENSIONS = frozenset(
    {".js", ".mjs", ".json", ".wasm", ".ts", ".go", ".wat", ".html", ".htm", ".py"}
)
_LOOPBACK_OR_UNSPECIFIED_HOSTS = frozenset(
    {
        "localhost",
        "127.0.0.1",
        "::1",
        "0.0.0.0",  # noqa: S104
    },
)
_NAT64_WELL_KNOWN_PREFIX = ipaddress.ip_network("64:ff9b::/96")


def permission_id_for_hook(hook: str) -> str:
    return f"hooks:{hook}"


def permission_id_for_manager(manager: str) -> str:
    return f"managers:{manager}"


def permission_id_for_storage(storage: str) -> str:
    return f"storage:{storage}"


def permission_id_for_network(network: str) -> str:
    return f"network:{network}"


def permission_id_for_clipboard(clipboard: str) -> str:
    return f"clipboard:{clipboard}"


def permission_id_for_ui(ui: str) -> str:
    return f"ui:{ui}"


def permission_id_for_map(mode: str) -> str:
    return f"map:{mode}"


def normalize_map_modes(value: Any) -> list[str]:
    if value is None or value == "" or value == "none":
        return []
    if value == "read":
        return ["read"]
    if value == "write":
        return ["write"]
    if value == "read-write":
        return ["read", "write"]
    # Unknown modes must not silently grant map access.
    raise ValueError(f"unknown map permission: {value!r}")


def normalize_network_mode(value: Any) -> str:
    if value is None or value == "" or value == "none":
        return "none"
    if isinstance(value, str) and value in ("fetch", "http", "https", "outbound"):
        return "fetch"
    # Unknown modes must not silently grant fetch access.
    raise ValueError(f"unknown network permission: {value!r}")


def normalize_clipboard_mode(value: Any) -> str:
    modes = normalize_clipboard_modes(value)
    if not modes:
        return "none"
    if len(modes) == 1:
        return modes[0]
    return "read-write"


def normalize_clipboard_modes(value: Any) -> list[str]:
    if value is None or value == "" or value == "none":
        return []
    if value == "read":
        return ["read"]
    if value == "write":
        return ["write"]
    if value == "read-write":
        return ["read", "write"]
    # Unknown modes must not silently grant clipboard access.
    raise ValueError(f"unknown clipboard permission: {value!r}")


def normalize_ui_modes(value: Any) -> list[str]:
    if value is None or value == "" or value == "none":
        return []
    if value == "sandboxed-html":
        return ["sandboxed-html"]
    if isinstance(value, list):
        return ["sandboxed-html" for item in value if item == "sandboxed-html"]
    return []


def declared_permission_ids(manifest: dict[str, Any]) -> list[str]:
    permissions = manifest.get("permissions") or {}
    if not isinstance(permissions, dict):
        return []
    ids: list[str] = []
    ids.extend(
        permission_id_for_hook(hook.strip())
        for hook in permissions.get("hooks") or []
        if isinstance(hook, str) and hook.strip()
    )
    ids.extend(
        permission_id_for_manager(manager.strip())
        for manager in permissions.get("managers") or []
        if isinstance(manager, str) and manager.strip()
    )
    storage = permissions.get("storage") or "none"
    if isinstance(storage, str) and storage not in ("", "none"):
        ids.append(permission_id_for_storage(storage.strip()))
    network = normalize_network_mode(permissions.get("network"))
    if network != "none":
        ids.append(permission_id_for_network(network))
    ids.extend(
        permission_id_for_clipboard(mode)
        for mode in normalize_clipboard_modes(permissions.get("clipboard"))
    )
    ids.extend(
        permission_id_for_ui(ui_mode)
        for ui_mode in normalize_ui_modes(permissions.get("ui"))
    )
    ids.extend(
        permission_id_for_map(mode)
        for mode in normalize_map_modes(permissions.get("map"))
    )
    backend = manifest.get("backend")
    if isinstance(backend, dict) and backend.get("type") == "python":
        ids.append(PYTHON_BACKEND_PERMISSION)
    # Deduplicate while preserving order.
    seen: set[str] = set()
    ordered: list[str] = []
    for item in ids:
        if item in seen:
            continue
        seen.add(item)
        ordered.append(item)
    return ordered


def validate_declared_permissions(manifest: dict[str, Any]) -> None:
    permissions = manifest.get("permissions") or {}
    if permissions and not isinstance(permissions, dict):
        raise ValueError("permissions must be an object")
    if not isinstance(permissions, dict):
        return
    for hook in permissions.get("hooks") or []:
        if not isinstance(hook, str) or hook not in KNOWN_HOOKS:
            raise ValueError(f"unknown hook permission: {hook!r}")
    for manager in permissions.get("managers") or []:
        if not isinstance(manager, str) or manager not in KNOWN_MANAGERS:
            raise ValueError(f"unknown manager permission: {manager!r}")
    storage = permissions.get("storage", "none")
    if storage is not None and storage not in KNOWN_STORAGE:
        raise ValueError(f"unknown storage permission: {storage!r}")
    network = permissions.get("network", "none")
    if network is not None and normalize_network_mode(network) not in KNOWN_NETWORK:
        raise ValueError(f"unknown network permission: {network!r}")
    clipboard = permissions.get("clipboard", "none")
    if (
        clipboard is not None
        and normalize_clipboard_mode(clipboard) not in KNOWN_CLIPBOARD
    ):
        raise ValueError(f"unknown clipboard permission: {clipboard!r}")
    ui = permissions.get("ui", "none")
    if ui is not None and ui != "none":
        modes = normalize_ui_modes(ui)
        if not modes and ui not in KNOWN_UI:
            raise ValueError(f"unknown ui permission: {ui!r}")
        for mode in modes:
            if mode not in KNOWN_UI:
                raise ValueError(f"unknown ui permission: {mode!r}")
    map_perm = permissions.get("map", "none")
    if map_perm is not None and map_perm != "none":
        if not isinstance(map_perm, str) or map_perm not in KNOWN_MAP:
            raise ValueError(f"unknown map permission: {map_perm!r}")
    network_block = manifest.get("network")
    if network_block is not None:
        if not isinstance(network_block, dict):
            raise ValueError("network must be an object")
        endpoints = network_block.get("endpoints")
        if endpoints is not None and not isinstance(endpoints, list):
            raise ValueError("network.endpoints must be an array")


def normalize_granted_permissions(
    declared: list[str],
    granted: list[str] | None,
) -> list[str]:
    declared_set = set(declared)
    if granted is None:
        return [item for item in declared if item != PYTHON_BACKEND_PERMISSION]
    selected: list[str] = []
    seen: set[str] = set()
    for item in granted:
        if not isinstance(item, str):
            continue
        if item not in declared_set or item in seen:
            continue
        seen.add(item)
        selected.append(item)
    return selected


def granted_allows_hook(granted: list[str] | None, hook: str) -> bool:
    if granted is None:
        return True
    return permission_id_for_hook(hook) in granted


def granted_allows_manager(granted: list[str] | None, manager: str) -> bool:
    if granted is None:
        return True
    return permission_id_for_manager(manager) in granted


def granted_allows_network_fetch(granted: list[str] | None) -> bool:
    if granted is None:
        return True
    return permission_id_for_network("fetch") in granted


def granted_allows_storage(granted: list[str] | None) -> bool:
    if granted is None:
        return True
    return permission_id_for_storage("isolated") in granted


def granted_allows_python_backend(granted: list[str] | None) -> bool:
    return bool(granted and PYTHON_BACKEND_PERMISSION in granted)


def _normalize_endpoint(value: str) -> str:
    return value.strip().rstrip(".,;)]}\"'")


def _is_http_url(value: str) -> bool:
    lower = value.lower()
    return lower.startswith("http://") or lower.startswith("https://")


def _hostname_is_loopback_or_unspecified(hostname: str | None) -> bool:
    if not hostname:
        return False
    host = hostname.strip().lower().strip("[]")
    return host in _LOOPBACK_OR_UNSPECIFIED_HOSTS


def _is_external_http_url(value: str) -> bool:
    if not _is_http_url(value):
        return False
    try:
        parsed = urlparse(value)
        hostname = parsed.hostname
    except (ValueError, UnicodeError):
        return True
    scheme = (parsed.scheme or "").lower()
    if scheme not in ("http", "https"):
        return True
    if _hostname_is_loopback_or_unspecified(hostname):
        return False
    return True


def _ip_is_public(ip) -> bool:
    """Return True only for globally-routable addresses.

    ip.is_global already rejects loopback, private, link-local, multicast,
    reserved, and documentation ranges. It still reports the NAT64
    well-known prefix 64:ff9b::/96 as global even when the embedded IPv4
    destination is not, so the low 32 bits are checked separately. IPv4
    mapped, 6to4, and Teredo forms are covered by is_global on current
    Python versions; the mapped check is kept as a guard.
    """
    if not ip.is_global:
        return False
    if isinstance(ip, ipaddress.IPv6Address):
        mapped = ip.ipv4_mapped
        if mapped is not None:
            return mapped.is_global
        if ip in _NAT64_WELL_KNOWN_PREFIX:
            embedded = ipaddress.IPv4Address(int(ip) & 0xFFFFFFFF)
            return embedded.is_global
    return True


def is_allowed_plugin_fetch_url(value: str) -> bool:
    """Validate a plugin fetch URL.

    Requires http(s), no userinfo, and no loopback, private, link-local,
    multicast, or otherwise non-globally-routable IP literals.
    """
    if not isinstance(value, str) or not value or len(value) > 2048:
        return False
    if not _is_http_url(value):
        return False
    try:
        parsed = urlparse(value)
    except (ValueError, UnicodeError):
        return False
    if (parsed.scheme or "").lower() not in ("http", "https"):
        return False
    if parsed.username is not None or parsed.password is not None:
        return False
    hostname = parsed.hostname
    if not hostname:
        return False
    host = hostname.strip().lower().strip("[]").rstrip(".")
    if not host or host in _LOOPBACK_OR_UNSPECIFIED_HOSTS:
        return False
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        return True
    return _ip_is_public(ip)


async def plugin_fetch_public_addresses(url: str) -> list[str] | None:
    """Resolve a fetch URL and return only public addresses.

    Blocks DNS names pointing at loopback, LAN, link-local, or otherwise
    non-public space, including non-dotted IP forms (decimal, hex, octal)
    that urlparse does not normalize. Callers must connect to these
    addresses so a later DNS answer cannot rebind the request.
    """
    import asyncio
    import socket

    try:
        parsed = urlparse(url)
        port = parsed.port or (443 if parsed.scheme == "https" else 80)
        infos = await asyncio.get_running_loop().getaddrinfo(
            parsed.hostname,
            port,
            type=socket.SOCK_STREAM,
        )
    except (OSError, ValueError):
        return None
    addresses = {info[4][0].split("%")[0] for info in infos if info and info[4]}
    if not addresses:
        return None
    public: list[str] = []
    for address in addresses:
        try:
            if not _ip_is_public(ipaddress.ip_address(address)):
                return None
        except ValueError:
            return None
        public.append(address)
    return public


async def plugin_fetch_host_resolves_public(url: str) -> bool:
    """Return True when every resolved address for the URL is public."""
    return await plugin_fetch_public_addresses(url) is not None


class PinnedPluginFetchResolver(AbstractResolver):
    """aiohttp resolver that returns a previously checked address set."""

    def __init__(self, addresses: list[str]):
        self._addresses = list(addresses)

    async def resolve(self, host, port=0, family=0):
        results = []
        for address in self._addresses:
            addr_family = socket.AF_INET6 if ":" in address else socket.AF_INET
            if family not in (0, socket.AF_UNSPEC, addr_family):
                continue
            results.append(
                {
                    "hostname": host,
                    "host": address,
                    "port": port,
                    "family": addr_family,
                    "proto": socket.IPPROTO_TCP,
                    "flags": socket.AI_NUMERICHOST,
                }
            )
        if not results:
            raise OSError("no pinned public address")
        return results

    async def close(self):
        return None


def _should_scan_network_file(path: str) -> bool:
    _, ext = os.path.splitext(path.lower())
    return ext in _SCAN_EXTENSIONS


def extract_urls_from_text(text: str) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for match in _URL_IN_TEXT_RE.findall(text):
        endpoint = _normalize_endpoint(match)
        if not endpoint or not _is_external_http_url(endpoint):
            continue
        if endpoint in seen:
            continue
        seen.add(endpoint)
        out.append(endpoint)
    return out


def _host_root(endpoint: str) -> str | None:
    """Derive scheme://host/ for an endpoint using a real URL parse.

    A regex search would read 127.0.0.1 out of
    http://127.0.0.1:8000@example.com/x even though the actual host is
    example.com. urlparse resolves userinfo correctly, so the emitted root
    always names the host a request would really reach.
    """
    try:
        parsed = urlparse(endpoint)
        hostname = parsed.hostname
    except (ValueError, UnicodeError):
        return None
    if parsed.scheme.lower() not in ("http", "https"):
        return None
    if not hostname or "." not in hostname:
        return None
    return f"https://{hostname.lower()}/"


def collect_network_endpoints(manifest: dict[str, Any], plugin_dir: str) -> list[str]:
    seen: set[str] = set()
    manifest_endpoints: list[str] = []
    scanned: list[str] = []

    def add(value: str, *, require_http: bool, declared: bool) -> None:
        value = _normalize_endpoint(value)
        if not value:
            return
        if require_http and not _is_http_url(value):
            return
        if require_http and not _is_external_http_url(value):
            return
        if value in seen:
            return
        seen.add(value)
        if declared:
            manifest_endpoints.append(value)
        else:
            scanned.append(value)

    network = manifest.get("network") or {}
    if isinstance(network, dict):
        for endpoint in network.get("endpoints") or []:
            if not isinstance(endpoint, str):
                continue
            urls = extract_urls_from_text(endpoint)
            if not urls:
                add(endpoint, require_http=False, declared=True)
                continue
            for url in urls:
                add(url, require_http=False, declared=True)

    if plugin_dir and os.path.isdir(plugin_dir):
        for root, _dirs, files in os.walk(plugin_dir):
            for name in files:
                path = os.path.join(root, name)
                if not _should_scan_network_file(path):
                    continue
                try:
                    with open(path, "rb") as handle:
                        data = handle.read(2_000_000)
                except OSError:
                    continue
                try:
                    text = data.decode("utf-8", errors="ignore")
                except Exception:
                    continue
                for url in extract_urls_from_text(text):
                    add(url, require_http=True, declared=False)

    for endpoint in list(manifest_endpoints) + list(scanned):
        root = _host_root(endpoint)
        if root:
            add(root, require_http=True, declared=False)

    scanned.sort()
    return manifest_endpoints + scanned


def requires_network_fetch(manifest: dict[str, Any], endpoints: list[str]) -> bool:
    permissions = manifest.get("permissions") or {}
    try:
        network = normalize_network_mode(
            permissions.get("network") if isinstance(permissions, dict) else None,
        )
    except ValueError:
        return True
    if network == "fetch":
        return True
    return bool(endpoints)


def serialize_granted(granted: list[str] | None) -> str:
    return json.dumps(list(granted or []), separators=(",", ":"))


def deserialize_granted(raw: str | None) -> list[str] | None:
    if raw is None or raw == "":
        return None
    try:
        data = json.loads(raw)
    except Exception:
        return None
    if not isinstance(data, list):
        return None
    return [item for item in data if isinstance(item, str)]
