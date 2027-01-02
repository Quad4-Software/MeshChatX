# SPDX-License-Identifier: 0BSD

"""Opt-in LAN access for the web UI (Android primary use case).

Settings live in <storage_dir>/lan_access.json because the per-identity
config database is not readable before identity setup, and the bind
decision must be made when the HTTP server starts.
"""

from __future__ import annotations

import hashlib
import ipaddress
import os
import threading
from typing import Any

from meshchatx.src.json_store import load_json
from meshchatx.src.path_utils import atomic_write_text

_FILENAME = "lan_access.json"
_LOCK = threading.RLock()

PRIVATE_RANGE_CIDRS = (
    "127.0.0.0/8",
    "10.0.0.0/8",
    "172.16.0.0/12",
    "192.168.0.0/16",
    "169.254.0.0/16",
    "fe80::/10",
    "fc00::/7",
    "::1/128",
)

_PRIVATE_NETWORKS = [ipaddress.ip_network(c, strict=False) for c in PRIVATE_RANGE_CIDRS]


def lan_access_path(storage_dir: str) -> str:
    return os.path.join(storage_dir, _FILENAME)


def default_lan_access() -> dict[str, Any]:
    return {"enabled": False, "bind": "all"}


def load_lan_access(storage_dir: str) -> dict[str, Any]:
    data = load_json(lan_access_path(storage_dir), expect=dict)
    if data is None:
        return default_lan_access()
    merged = default_lan_access()
    if isinstance(data.get("enabled"), bool):
        merged["enabled"] = data["enabled"]
    bind = data.get("bind")
    if isinstance(bind, str) and bind.strip():
        merged["bind"] = bind.strip()
    return merged


def save_lan_access(storage_dir: str, *, enabled: bool, bind: str) -> dict[str, Any]:
    payload = {"enabled": bool(enabled), "bind": str(bind).strip() or "all"}
    import json as _json

    path = lan_access_path(storage_dir)
    with _LOCK:
        atomic_write_text(path, _json.dumps(payload, indent=2))
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
    return payload


def is_valid_bind_value(bind: str) -> bool:
    if bind == "all":
        return True
    try:
        ipaddress.ip_address(bind)
    except ValueError:
        return False
    return True


def bind_is_device_address(bind: str, candidate_addresses: list[str]) -> bool:
    if bind == "all":
        return True
    return bind in set(candidate_addresses or [])


def extra_hosts_for_bind(bind: str) -> list[str]:
    """Hosts to listen on beyond loopback.

    Wildcard already covers loopback, so callers must not also pass 127.0.0.1
    for the wildcard case.
    """
    if bind == "all":
        return ["0.0.0.0"]  # noqa: S104
    return [bind]


def client_ip_in_private_ranges(client_ip: str) -> bool:
    try:
        addr = ipaddress.ip_address((client_ip or "").strip())
    except ValueError:
        return False
    return any(addr in network for network in _PRIVATE_NETWORKS)


def client_ip_is_loopback(client_ip: str) -> bool:
    try:
        return ipaddress.ip_address((client_ip or "").strip()).is_loopback
    except ValueError:
        return False


def lan_private_default_active(storage_dir: str, user_allowlist: str) -> bool:
    """Return True when the private-range default applies.

    That is only when LAN access is enabled and the user has not configured
    their own allowlist.
    """
    return (
        load_lan_access(storage_dir).get("enabled") is True
        and not (user_allowlist or "").strip()
    )


def auth_gate_ok(app) -> bool:
    """True when authentication is on and a local password hash exists."""
    try:
        if not getattr(app, "auth_enabled", False):
            return False
        config = getattr(app, "config", None)
        if config is None:
            # Config not loaded yet (deferred identity setup): fail closed
            # until the database confirms a password hash exists.
            return False
        return config.auth_password_hash.get() is not None
    except Exception:
        return False


def cert_fingerprint_sha256(storage_dir: str) -> str | None:
    cert_path = os.path.join(storage_dir, "ssl", "cert.pem")
    try:
        import ssl as _ssl

        with open(cert_path, "rb") as handle:
            pem = handle.read()
        der = _ssl.PEM_cert_to_DER_cert(pem.decode("ascii"))
    except Exception:
        return None
    digest = hashlib.sha256(der).hexdigest()
    return ":".join(digest[i : i + 2] for i in range(0, len(digest), 2))


def candidate_lan_addresses() -> list[dict[str, Any]]:
    """Non-loopback interface addresses, labelled by interface type."""
    from meshchatx.src.backend.host_interfaces import list_host_network_interfaces

    interfaces, err = list_host_network_interfaces()
    if err or not interfaces:
        return []
    out: list[dict[str, Any]] = []
    for iface in interfaces:
        name = str(iface.get("name") or "")
        lname = name.lower()
        if lname in ("lo", "lo0") or lname.startswith("lo"):
            continue
        if lname.startswith(("wlan", "wifi", "wl")):
            kind = "wifi"
        elif lname.startswith(("rmnet", "ccmni", "pdp", "wwan")):
            kind = "cellular"
        else:
            kind = "other"
        addresses = iface.get("addresses")
        if not isinstance(addresses, (list, tuple)):
            continue
        for address in addresses:
            try:
                parsed = ipaddress.ip_address(str(address).split("%")[0])
            except ValueError:
                continue
            if parsed.is_loopback or parsed.is_link_local:
                continue
            out.append(
                {
                    "address": str(address).split("%")[0],
                    "interface": name,
                    "kind": kind,
                }
            )
    return out


def plan_listen_hosts(
    host: str,
    requested_extras: list[str] | None,
    *,
    https_active: bool,
    config,
    auth_enabled: bool,
) -> tuple[list[str] | str, list[str], str | None]:
    """Decide the final host or host list passed to aiohttp.

    Returns (listen_hosts, granted_extras, blocked_reason). HTTPS and, when
    the per-identity config is already loaded, auth+password are required.
    When config is not yet loaded at bind time the extra listener is opened
    and enforcement happens per request in the middleware, which fails
    closed for non-loopback clients until auth with a password is active.
    """
    requested = [str(h).strip() for h in (requested_extras or []) if str(h).strip()]
    granted: list[str] = []
    blocked_reason = None
    if requested:
        if not https_active:
            blocked_reason = "https_required"
        elif config is not None and not (
            auth_enabled and config.auth_password_hash.get() is not None
        ):
            blocked_reason = "auth_required"
        else:
            granted = requested
    if not granted:
        return host, [], blocked_reason
    wildcard = any(h in ("0.0.0.0", "::") for h in granted)  # noqa: S104
    if wildcard:
        hosts: list[str] = list(dict.fromkeys(granted))
    else:
        hosts = list(dict.fromkeys([host, *granted]))
    return hosts, granted, None
