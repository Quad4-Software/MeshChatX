# SPDX-License-Identifier: 0BSD
"""HTTP routes: interfaces."""

from __future__ import annotations

import asyncio
import base64
import binascii
import copy
import logging

import RNS
from aiohttp import web

from meshchatx.android_push_bridge import _is_chaquopy_android
from meshchatx.src.backend import i2p_support, traffic_stats
from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.host_interfaces import list_host_network_interfaces
from meshchatx.src.backend.http.errors import (
    http_bad_request,
    http_conflict,
    http_error,
    http_not_found,
    http_payload_too_large,
    http_unexpected,
)
from meshchatx.src.backend.http.routes.interfaces_routes_add import (
    register_interfaces_add_routes,
)
from meshchatx.src.backend.http.uploads import (
    PayloadTooLargeError,
    read_field_limited,
    read_field_text_limited,
    read_json_limited,
)
from meshchatx.src.backend.interface_config_parser import InterfaceConfigParser
from meshchatx.src.backend.interface_editor import InterfaceEditor
from meshchatx.src.backend.interface_enabled_flag import apply_interface_enabled_flag
from meshchatx.src.backend.meshchat_utils import json_bool
from meshchatx.src.backend.serial_comports import (
    list_serial_comports,
    request_android_usb_permission,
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
        result = await asyncio.wait_for(_call(), timeout=_INTERFACE_MANAGE_TIMEOUT_S)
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


def register_interfaces_routes(routes, app):
    # fetch com ports
    @routes.get(API_V1_PREFIX + "/comports")
    async def comports(request):
        return web.json_response(
            {
                "comports": list_serial_comports(),
            },
        )

    @routes.post(API_V1_PREFIX + "/comports/usb-permission")
    async def comports_usb_permission(request):
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception:
            return http_bad_request("Invalid JSON")
        if not isinstance(data, dict):
            return http_bad_request("Invalid JSON object")
        device = data.get("device")
        if not isinstance(device, str) or not device.strip():
            return http_error(422, "device is required")
        result = request_android_usb_permission(device.strip())
        if result.get("ok"):
            return web.json_response(result)
        error = result.get("error")
        if error == "not_android":
            return http_error(
                400,
                "USB permission requests are only available on Android",
            )
        if error == "usb_unavailable":
            return http_error(503, "USB host support is not available")
        if error == "device_not_found":
            return http_not_found("USB device not found", device=device.strip())
        return http_unexpected("Failed to request USB permission")

    @routes.get(API_V1_PREFIX + "/system/network-interfaces")
    async def system_network_interfaces(request):
        interfaces, unavailable_reason = list_host_network_interfaces()
        payload = {
            "interfaces": interfaces,
            "unavailable_reason": unavailable_reason,
        }
        return web.json_response(payload)

    # fetch reticulum interfaces

    # fetch reticulum interfaces
    @routes.get(API_V1_PREFIX + "/reticulum/interfaces")
    async def reticulum_interfaces(request):
        app._sync_interfaces_from_disk()
        interfaces = app._get_interfaces_snapshot()

        processed_interfaces = {}
        for interface_name, interface in interfaces.items():
            if not isinstance(interface, dict):
                continue
            try:
                interface_data = copy.deepcopy(interface)
            except Exception:
                interface_data = dict(interface)

            # handle sub-interfaces for RNodeMultiInterface
            if interface_data.get("type") == "RNodeMultiInterface":
                sub_interfaces = []
                for sub_name, sub_config in interface_data.items():
                    if sub_name not in {
                        "type",
                        "port",
                        "interface_enabled",
                        "selected_interface_mode",
                        "configured_bitrate",
                    }:
                        if isinstance(sub_config, dict):
                            sub_config["name"] = sub_name
                            sub_interfaces.append(sub_config)

                # add sub-interfaces to the main interface data
                interface_data["sub_interfaces"] = sub_interfaces

                for sub in sub_interfaces:
                    del interface_data[sub["name"]]

            processed_interfaces[interface_name] = interface_data

        return web.json_response(
            {
                "interfaces": processed_interfaces,
            },
        )

    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/bitrates")
    async def reticulum_interfaces_bitrates(request):
        """Set forced bitrate (bps) on named interfaces and optionally reload RNS."""
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception:
            return http_bad_request("Invalid JSON")
        if not isinstance(data, dict):
            return http_bad_request("Invalid JSON object")

        bitrates = data.get("bitrates")
        if not isinstance(bitrates, dict) or not bitrates:
            return http_error(422, "bitrates object is required")

        reload_stack = json_bool(data.get("reload"), False)
        interfaces = app._get_interfaces_section()
        interfaces_before_write = app._get_interfaces_snapshot()
        updated = []
        missing = []
        for raw_name, raw_bps in bitrates.items():
            name = InterfaceEditor.sanitize_interface_section_name(str(raw_name))
            if not name or name not in interfaces:
                missing.append(str(raw_name))
                continue
            details = interfaces[name]
            if raw_bps is None or raw_bps == "":
                details.pop("bitrate", None)
            else:
                try:
                    bps = int(raw_bps)
                except (TypeError, ValueError):
                    return http_error(422, f"Invalid bitrate for {name}")
                if bps < 0:
                    return http_error(422, f"Bitrate must be >= 0 for {name}")
                details["bitrate"] = str(bps)
            updated.append(name)

        if not updated and missing:
            return http_not_found("No matching interfaces", missing=missing)

        if updated and not app._write_reticulum_config(
            rollback_interfaces=interfaces_before_write,
        ):
            return http_unexpected("Failed to write Reticulum config")

        reloaded = False
        reloaded_live = False
        if reload_stack and updated:
            # RNS 1.5.5: per-interface reload avoids a full stack teardown.
            try:
                results = [
                    await _run_interface_lifecycle(app, name, "reload")
                    for name in updated
                ]
                # "unknown" means the interface is not attached, so the new
                # bitrate applies whenever it next comes up. No reload needed.
                reloaded_live = all(
                    status in ("applied", "unknown") for status in results
                )
            except Exception:
                reloaded_live = False
            if not reloaded_live:
                try:
                    reloaded = await app.reload_reticulum() is True
                except Exception:
                    reloaded = False
                if not reloaded:
                    return http_unexpected(
                        "Bitrates saved but RNS reload failed",
                        updated=updated,
                        missing=missing,
                        reloaded=False,
                    )

        return web.json_response(
            {
                "message": "Interface bitrates updated",
                "updated": updated,
                "missing": missing,
                "reloaded": reloaded,
                "reloaded_live": reloaded_live,
            },
        )

    # fetch community interfaces

    # enable reticulum interface
    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/enable")
    async def reticulum_interfaces_enable(request):
        # get request data
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        interface_name = data.get("name")

        if not isinstance(interface_name, str) or interface_name == "":
            return http_error(422, "Interface name is required")

        # enable interface
        app._sync_interfaces_from_disk()
        interfaces_before_write = app._get_interfaces_snapshot()
        interfaces = app._get_interfaces_section()
        if interface_name not in interfaces:
            return http_not_found("Interface not found")
        interface = interfaces[interface_name]
        i2p_error = i2p_support.validate_i2p_enable(
            interfaces,
            app._get_reticulum_section(),
            interface_name=interface_name,
        )
        if i2p_error is not None:
            return http_error(422, i2p_error)

        apply_interface_enabled_flag(interface, enabled=True)

        keys_to_remove = []
        for key, value in interface.items():
            if value is None:
                keys_to_remove.append(key)
        for key in keys_to_remove:
            del interface[key]

        # save config
        if not app._write_reticulum_config(
            rollback_interfaces=interfaces_before_write,
        ):
            return http_unexpected("Failed to write Reticulum config")

        # RNS 1.5.5: bring the interface up without a full stack restart.
        applied_live = await _live_apply_attach(app, interface_name)

        return web.json_response(
            {
                "message": "Interface is now enabled",
                "applied_live": applied_live,
            },
        )

    # disable reticulum interface

    # disable reticulum interface
    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/disable")
    async def reticulum_interfaces_disable(request):
        # get request data
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        interface_name = data.get("name")

        if not isinstance(interface_name, str) or interface_name == "":
            return http_error(422, "Interface name is required")

        # disable interface
        app._sync_interfaces_from_disk()
        interfaces_before_write = app._get_interfaces_snapshot()
        interfaces = app._get_interfaces_section()
        if interface_name not in interfaces:
            return http_not_found("Interface not found")
        interface = interfaces[interface_name]
        apply_interface_enabled_flag(interface, enabled=False)

        keys_to_remove = []
        for key, value in interface.items():
            if value is None:
                keys_to_remove.append(key)
        for key in keys_to_remove:
            del interface[key]

        # save config
        if not app._write_reticulum_config(
            rollback_interfaces=interfaces_before_write,
        ):
            return http_unexpected("Failed to write Reticulum config")

        # RNS 1.5.5: take the interface down without a full stack restart.
        applied_live = await _live_apply_detach(app, interface_name)

        return web.json_response(
            {
                "message": "Interface is now disabled",
                "applied_live": applied_live,
            },
        )

    # delete reticulum interface

    # delete reticulum interface
    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/delete")
    async def reticulum_interfaces_delete(request):
        # get request data
        try:
            data = await read_json_limited(request)
        except PayloadTooLargeError:
            return http_payload_too_large()
        interface_name = data.get("name")

        if not isinstance(interface_name, str) or interface_name == "":
            return http_error(422, "Interface name is required")

        app._sync_interfaces_from_disk()
        interfaces_before_write = app._get_interfaces_snapshot()
        interfaces = app._get_interfaces_section()
        if interface_name not in interfaces:
            return http_not_found("Interface not found")

        # delete interface
        del interfaces[interface_name]

        # save config
        if not app._write_reticulum_config(
            rollback_interfaces=interfaces_before_write,
        ):
            return http_unexpected("Failed to write Reticulum config")

        # RNS 1.5.5: detach the removed interface when it is still running.
        applied_live = await _live_apply_detach(app, interface_name)

        return web.json_response(
            {
                "message": "Interface has been deleted",
                "applied_live": applied_live,
            },
        )

    # RNS 1.5.5 runtime interface lifecycle

    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/attach")
    async def reticulum_interfaces_attach(request):
        return await _interface_lifecycle_endpoint(request, app, "attach")

    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/detach")
    async def reticulum_interfaces_detach(request):
        return await _interface_lifecycle_endpoint(request, app, "detach")

    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/reload")
    async def reticulum_interfaces_reload(request):
        return await _interface_lifecycle_endpoint(request, app, "reload")

    @routes.get(API_V1_PREFIX + "/reticulum/interface-modules")
    async def reticulum_interface_modules_list(_request):
        from meshchatx.src.backend.interface_module_store import (
            list_interface_modules,
        )

        try:
            payload = list_interface_modules(app.reticulum_config_dir)
        except ValueError as e:
            return http_bad_request(str(e))
        except Exception:
            return http_unexpected("Failed to list interface modules")
        return web.json_response(payload)

    @routes.post(API_V1_PREFIX + "/reticulum/interface-modules")
    async def reticulum_interface_modules_install(request):
        from meshchatx.src.backend.interface_module_store import (
            _MAX_MODULE_BYTES,
            install_interface_module,
        )

        try:
            content_type = request.headers.get("Content-Type", "")
            filename = None
            data = b""
            overwrite = False
            if "multipart/form-data" in content_type:
                reader = await request.multipart()
                field = await reader.next()
                while field is not None:
                    if field.name == "file":
                        filename = field.filename or filename
                        data = await read_field_limited(field, _MAX_MODULE_BYTES)
                    elif field.name == "overwrite":
                        overwrite = (
                            await read_field_text_limited(field)
                        ).strip().lower() in (
                            "1",
                            "true",
                            "yes",
                            "on",
                        )
                    elif field.name == "filename":
                        filename = (
                            await read_field_text_limited(field)
                        ).strip() or filename
                    field = await reader.next()
            else:
                body = await read_json_limited(request, _MAX_MODULE_BYTES * 2)
                filename = body.get("filename") or body.get("type")
                raw = body.get("content") or body.get("data") or ""
                if isinstance(raw, str):
                    try:
                        data = base64.b64decode(raw, validate=False)
                    except (binascii.Error, ValueError):
                        data = raw.encode("utf-8")
                elif isinstance(raw, (bytes, bytearray)):
                    data = bytes(raw)
                overwrite = json_bool(body.get("overwrite"), False)
            if not data:
                return http_bad_request("Interface module file is required")
            result = install_interface_module(
                app.reticulum_config_dir,
                filename=filename,
                data=data,
                overwrite=overwrite,
            )
            return web.json_response(
                {
                    "message": (
                        f"Installed {result['filename']}. "
                        "Reload Reticulum or restart MeshChatX to load it."
                    ),
                    **result,
                },
            )
        except PayloadTooLargeError:
            return http_payload_too_large()
        except ValueError as e:
            return http_error(422, str(e))
        except Exception:
            return http_unexpected("Failed to install interface module")

    @routes.delete(API_V1_PREFIX + "/reticulum/interface-modules/{type_name}")
    async def reticulum_interface_modules_delete(request):
        from meshchatx.src.backend.interface_module_store import (
            delete_interface_module,
        )

        type_name = request.match_info.get("type_name")
        try:
            result = delete_interface_module(app.reticulum_config_dir, type_name)
        except FileNotFoundError as e:
            return http_not_found(str(e))
        except ValueError as e:
            return http_error(422, str(e))
        except Exception:
            return http_unexpected("Failed to delete interface module")
        return web.json_response(
            {
                "message": f"Deleted {result['filename']}",
                **result,
            },
        )

    register_interfaces_add_routes(routes, app)

    # export interfaces

    # export interfaces
    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/export")
    async def export_interfaces(request):
        try:
            # get request data
            selected_interface_names = None
            try:
                data = await read_json_limited(request)
                selected_interface_names = data.get("selected_interface_names")
            except PayloadTooLargeError:
                return http_payload_too_large()
            except Exception as e:
                # request data was not json, but we don't care
                print(f"Request data was not JSON: {e}")

            # format interfaces for export
            output = []
            interfaces = app._get_interfaces_snapshot()
            for interface_name, interface in interfaces.items():
                # skip interface if not selected
                if (
                    selected_interface_names is not None
                    and selected_interface_names != ""
                ):
                    if interface_name not in selected_interface_names:
                        continue

                # add interface to output
                output.append(f"[[{interface_name}]]")
                for key, value in interface.items():
                    if not isinstance(value, dict):
                        output.append(f"    {key} = {value}")
                output.append("")

                # Handle sub-interfaces for RNodeMultiInterface
                if interface.get("type") == "RNodeMultiInterface":
                    for sub_name, sub_config in interface.items():
                        if sub_name in {"type", "port", "interface_enabled"}:
                            continue
                        if isinstance(sub_config, dict):
                            output.append(f"  [[[{sub_name}]]]")
                            for sub_key, sub_value in sub_config.items():
                                output.append(f"      {sub_key} = {sub_value}")
                            output.append("")

            return web.Response(
                text="\n".join(output),
                content_type="text/plain",
                headers={
                    "Content-Disposition": "attachment; filename=meshchat_interfaces",
                },
            )

        except Exception:
            return http_unexpected("Failed to export interfaces")

    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/import-preview")
    async def import_interfaces_preview(request):
        try:
            # get request data
            data = await read_json_limited(request)
            config = data.get("config")
            if not isinstance(config, str) or not config.strip():
                return http_bad_request("config must be a non-empty string")

            # parse interfaces from config
            interfaces = InterfaceConfigParser.parse(config)
            # I2P must not be imported from files, so hide it from the picker.
            interfaces = [
                iface
                for iface in interfaces
                if str(iface.get("type") or "").strip() != "I2PInterface"
            ]

            return web.json_response(
                {
                    "interfaces": interfaces,
                },
            )

        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception as e:
            return http_unexpected(f"Failed to parse config file: {e!s}")

    # import interfaces from config

    # import interfaces from config
    @routes.post(API_V1_PREFIX + "/reticulum/interfaces/import")
    async def import_interfaces(request):
        try:
            # get request data
            data = await read_json_limited(request)
            config = data.get("config")
            if not isinstance(config, str) or not config.strip():
                return http_bad_request("config must be a non-empty string")
            selected_interface_names = data.get("selected_interface_names")
            if selected_interface_names is not None and not isinstance(
                selected_interface_names, list
            ):
                return http_bad_request("selected_interface_names must be a list")

            # parse interfaces from config
            interfaces = InterfaceConfigParser.parse(config)

            # find selected interfaces
            selected_interfaces = [
                interface
                for interface in interfaces
                if interface["name"] in selected_interface_names
            ]

            # convert interfaces to object
            interface_config = {}
            for interface in selected_interfaces:
                # add interface and keys/values
                interface_name = InterfaceEditor.sanitize_interface_section_name(
                    interface.get("name"),
                )
                if not interface_name:
                    return http_error(422, "Imported interface is missing a valid name")
                interface_config[interface_name] = {}
                for key, value in interface.items():
                    interface_config[interface_name][key] = value

                # unset name which isn't part of the config
                del interface_config[interface_name]["name"]

                # force imported interface to be enabled by default
                interface_config[interface_name]["interface_enabled"] = "true"

                # remove enabled config value in favour of interface_enabled
                if "enabled" in interface_config[interface_name]:
                    del interface_config[interface_name]["enabled"]

                iface_body = interface_config[interface_name]
                iface_type = iface_body.get("type")
                if iface_type == "I2PInterface" or i2p_support.is_i2p_interface(
                    iface_body,
                ):
                    return http_error(422, i2p_support.MSG_IMPORT_FORBIDDEN)
                import_option_error = InterfaceEditor.sanitize_imported_rns_options(
                    iface_body,
                )
                if import_option_error is not None:
                    return http_error(422, import_option_error)
                InterfaceEditor.strip_ui_metadata(iface_body)
                if iface_type in ("RNodeInterface", "RNodeIPInterface"):
                    freq = iface_body.get("frequency")
                    if freq is not None and freq != "":
                        iface_body["frequency"] = (
                            InterfaceEditor.coerce_rnode_frequency_hz(freq)
                        )
                    txpower = iface_body.get("txpower")
                    if txpower is not None and txpower != "":
                        txpower_error = InterfaceEditor.validate_rnode_txpower(
                            txpower,
                        )
                        if txpower_error is not None:
                            return http_error(
                                422, f'Interface "{interface_name}": {txpower_error}'
                            )
                        iface_body["txpower"] = InterfaceEditor.normalize_rnode_txpower(
                            txpower,
                        )
                    # See the add route: Android needs ble:// and bt:// ports
                    # rewritten as native keys before the live attach below.
                    if _is_chaquopy_android():
                        from meshchatx.src.backend.rnode_support import (
                            translate_rnode_bluetooth_port_for_android,
                        )

                        translate_rnode_bluetooth_port_for_android(iface_body)
                elif iface_type == "RNodeMultiInterface":
                    for sub_key, sub in list(iface_body.items()):
                        if isinstance(sub, dict):
                            freq = sub.get("frequency")
                            if freq is not None and freq != "":
                                sub["frequency"] = (
                                    InterfaceEditor.coerce_rnode_frequency_hz(freq)
                                )
                            txpower = sub.get("txpower")
                            if txpower is not None and txpower != "":
                                txpower_error = InterfaceEditor.validate_rnode_txpower(
                                    txpower,
                                )
                                if txpower_error is not None:
                                    return http_error(
                                        422,
                                        f'Interface "{interface_name}" '
                                        f'sub-interface "{sub_key}": '
                                        f"{txpower_error}",
                                    )
                                sub["txpower"] = (
                                    InterfaceEditor.normalize_rnode_txpower(
                                        txpower,
                                    )
                                )

            # update reticulum config with new interfaces
            app._sync_interfaces_from_disk()
            interfaces_before_write = app._get_interfaces_snapshot()
            interfaces = app._get_interfaces_section()
            interfaces.update(interface_config)
            if not app._write_reticulum_config(
                rollback_interfaces=interfaces_before_write,
            ):
                return http_unexpected(
                    "Failed to write Reticulum config. "
                    "Interface names must not contain '[' or ']' "
                    "(ConfigObj section syntax)."
                )

            # RNS 1.5.5: attach each imported interface so the import applies
            # without a stack restart. applied_live is only true when every
            # enabled import came up. The UI asks for a restart otherwise.
            applied_live = True
            for name, details in interface_config.items():
                if not _interface_section_enabled(details):
                    continue
                if not await _live_apply_attach(app, name):
                    applied_live = False

            return web.json_response(
                {
                    "message": "Interfaces imported successfully",
                    "applied_live": applied_live,
                },
            )

        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception:
            return http_unexpected("Failed to import interfaces")

    # handle websocket clients

    # get interface stats
    @routes.get(API_V1_PREFIX + "/interface-stats")
    async def interface_stats(request):
        return web.json_response(
            {
                "interface_stats": await app._aget_interface_stats_payload(),
            },
        )

    @routes.get(API_V1_PREFIX + "/reticulum/traffic")
    async def reticulum_traffic(request):
        stats = await app._aget_interface_stats_payload()
        payload = traffic_stats.get_meter().snapshot(stats.get("interfaces") or [])
        payload["hints"] = traffic_stats.compute_hints(payload, app)
        return web.json_response(payload)

    # get path table
