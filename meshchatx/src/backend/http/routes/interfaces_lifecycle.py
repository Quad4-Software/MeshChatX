# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import asyncio
import logging

import RNS
from aiohttp import web

from meshchatx.src.backend.http.errors import (
    http_conflict,
    http_error,
    http_not_found,
    http_payload_too_large,
    http_unexpected,
)
from meshchatx.src.backend.http.uploads import (
    PayloadTooLargeError,
    read_json_limited,
)

logger = logging.getLogger(__name__)

# RNS AutoInterface defaults (RNS.Interfaces.AutoInterface). The data
# port bind has no SO_REUSEPORT, so a second AutoInterface with the same
# effective ports crashes Reticulum at startup. That previously bricked
# Android installs, which cannot edit the config by hand.
_AUTO_DEFAULT_DISCOVERY_PORT = 29716
_AUTO_DEFAULT_DATA_PORT = 42671


def _auto_effective_port(primary, fallback, default):
    for value in (primary, fallback):
        if value not in (None, ""):
            try:
                return int(value)
            except (TypeError, ValueError):
                return default
    return default


def _interface_section_enabled(details) -> bool:
    for key in ("interface_enabled", "enabled"):
        if key in details:
            value = details[key]
            if isinstance(value, bool):
                return value
            return str(value).strip().lower() in {"true", "yes", "on", "1"}
    return True


def _autointerface_port_conflict(
    interfaces,
    interface_name,
    interface_details,
    data,
) -> str | None:
    """Return a conflict message for a duplicate AutoInterface port bind.

    A second enabled AutoInterface needs distinct discovery and data
    ports because the RNS data-port bind uses no SO_REUSEPORT.
    """
    new_discovery_port = _auto_effective_port(
        data.get("discovery_port"),
        interface_details.get("discovery_port"),
        _AUTO_DEFAULT_DISCOVERY_PORT,
    )
    new_data_port = _auto_effective_port(
        data.get("data_port"),
        interface_details.get("data_port"),
        _AUTO_DEFAULT_DATA_PORT,
    )
    for existing_name, existing in interfaces.items():
        if existing_name == interface_name or not isinstance(existing, dict):
            continue
        if str(existing.get("type")) != "AutoInterface":
            continue
        if not _interface_section_enabled(existing):
            continue
        existing_discovery = _auto_effective_port(
            None,
            existing.get("discovery_port"),
            _AUTO_DEFAULT_DISCOVERY_PORT,
        )
        existing_data = _auto_effective_port(
            None,
            existing.get("data_port"),
            _AUTO_DEFAULT_DATA_PORT,
        )
        if new_data_port == existing_data or new_discovery_port == existing_discovery:
            return (
                f"Another AutoInterface ({existing_name}) already uses "
                f"discovery port {existing_discovery} or data port "
                f"{existing_data}. Set distinct discovery and data "
                "ports, or remove the existing interface first."
            )
    return None


# Per-interface attach/detach/reload can block for seconds on socket and
# serial IO, and on a shared instance it RPCs to rnsd where recv_bytes has
# no timeout. Both paths run in a thread behind this deadline so a stalled
# stack cannot park the aiohttp loop.
_INTERFACE_MANAGE_TIMEOUT_S = 15.0

_INTERFACE_MANAGE_PAST = {
    "attach": "attached",
    "detach": "detached",
    "reload": "reloaded",
}


def _running_interface_names(reticulum):
    """Names of interfaces attached to the embedded instance.

    Returns None when the running set cannot be observed locally, which is
    the case for shared instances where interfaces live inside rnsd.
    """
    if reticulum is None or getattr(
        reticulum, "is_connected_to_shared_instance", False
    ):
        return None
    try:
        return {getattr(iface, "name", None) for iface in RNS.Transport.interfaces}
    except Exception:
        return None


async def _run_interface_lifecycle(app, interface_name, action):
    """Run an RNS interface lifecycle call (attach/detach/reload).

    Returns a status string: applied, unavailable, unsupported, timeout,
    rejected, unknown, or error. RNS returns True for success, False when
    the operation was refused (management disabled or a non-detachable
    interface type), and None when the interface is not in a state the
    operation applies to.
    """
    reticulum = getattr(app, "reticulum", None)
    if reticulum is None:
        return "unavailable"
    operation = getattr(reticulum, f"{action}_interface", None)
    if operation is None:
        return "unsupported"

    lock = getattr(app, "_reticulum_reload_lock", None)

    async def _call():
        # Serialize against a full stack reload so the Reticulum instance
        # is not swapped mid-operation.
        if lock is None:
            return await asyncio.to_thread(operation, interface_name)
        async with lock:
            return await asyncio.to_thread(operation, interface_name)

    try:
        # Tests patch this constant on the interfaces route module.
        import meshchatx.src.backend.http.routes.interfaces as interfaces_mod

        result = await asyncio.wait_for(
            _call(),
            timeout=interfaces_mod._INTERFACE_MANAGE_TIMEOUT_S,
        )
    except TimeoutError:
        return "timeout"
    except Exception as exc:
        logger.warning("Interface %s on %r failed: %s", action, interface_name, exc)
        return "error"
    if result is True:
        return "applied"
    if result is None:
        return "unknown"
    return "rejected"


async def _live_apply_attach(app, interface_name):
    """Attach a configured interface when it is not already running."""
    running = _running_interface_names(getattr(app, "reticulum", None))
    if running is not None and interface_name in running:
        return True
    status = await _run_interface_lifecycle(app, interface_name, "attach")
    return status in ("applied", "unknown")


async def _live_apply_detach(app, interface_name):
    """Detach a running interface, treating already-down as done."""
    running = _running_interface_names(getattr(app, "reticulum", None))
    if running is not None and interface_name not in running:
        return True
    status = await _run_interface_lifecycle(app, interface_name, "detach")
    return status in ("applied", "unknown")


async def _interface_lifecycle_endpoint(request, app, action):
    try:
        data = await read_json_limited(request)
    except PayloadTooLargeError:
        return http_payload_too_large()
    interface_name = data.get("name")
    if not isinstance(interface_name, str) or interface_name.strip() == "":
        return http_error(422, "Interface name is required")
    interface_name = interface_name.strip()

    if action == "attach":
        app._sync_interfaces_from_disk()
        if interface_name not in app._get_interfaces_section():
            return http_not_found("Interface not found")

    status = await _run_interface_lifecycle(app, interface_name, action)
    if status == "applied":
        return web.json_response(
            {
                "message": f"Interface {interface_name} was {_INTERFACE_MANAGE_PAST[action]}",
                "applied_live": True,
            },
        )
    if status == "unavailable":
        return http_conflict("Reticulum is not running")
    if status == "unsupported":
        return http_conflict(
            "The installed RNS version does not support interface "
            "management (requires RNS >= 1.5.5)"
        )
    if status == "timeout":
        return http_error(
            504,
            "Interface operation timed out; the Reticulum instance may be unresponsive",
        )
    if status == "unknown":
        detail = (
            "no configuration entry exists"
            if action == "attach"
            else "the interface is not currently attached"
        )
        return http_error(422, f"Could not {action} interface: {detail}")
    if status == "rejected":
        return http_error(
            422,
            f"Could not {action} interface: the operation was refused "
            "(the interface type may not be detachable, or interface "
            "management is disabled in the Reticulum configuration)",
        )
    return http_unexpected(f"Could not {action} interface")
