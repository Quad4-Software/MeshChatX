# SPDX-License-Identifier: 0BSD

"""Request the destination types MeshChatX receives, and default the RNS filter.

`required_only` drops announces before signature checks. That is safe on a
non-transport instance once every type this process uses is registered.
Transport instances stay unfiltered unless the operator set the option,
because they forward announces for other applications.
"""

import logging
from typing import Any

_log = logging.getLogger("meshchatx.announce")

# Types listened for even when no outbound link is open. Path responses for
# these types are announces, so they have to be registered or the filter
# drops them.
LISTENED_DESTINATION_TYPES = (
    "lxmf.delivery",
    "lxmf.propagation",
    "lxst.telephony",
    "nomadnetwork.node",
    "map-data-v1",
    "meshchatx.update",
    "rncp.receive",
    "rnstransport.remote.management",
)


def _config_section(value: Any) -> dict | None:
    """Return a ConfigObj section when the value is one.

    ConfigObj's own annotations type every value as ``str``, so the
    section has to be narrowed here before a key is written.
    """
    if isinstance(value, dict):
        return value
    return None


def _config_bool(value, default=False) -> bool:
    if value is None:
        return bool(default)
    if isinstance(value, bool):
        return value
    text = str(value).strip().lower()
    if text in ("yes", "true", "1", "on"):
        return True
    if text in ("no", "false", "0", "off", ""):
        return False
    return bool(default)


def want_destination_type(full_name: str) -> bool:
    """Ask Reticulum to deliver announces for one destination type."""
    name = (full_name or "").strip()
    if not name:
        return False
    try:
        import RNS

        reticulum = RNS.Reticulum.get_instance()
        if reticulum is None:
            return False
        return bool(reticulum.wants_destination_type(name))
    except Exception:
        _log.debug("Could not request destination type %s", name, exc_info=True)
        return False


def want_listened_destination_types() -> None:
    """Register the standing MeshChatX destination types."""
    for name in LISTENED_DESTINATION_TYPES:
        want_destination_type(name)


def ensure_required_announces_default(config_path: str) -> bool:
    """Set `[filter] required_only = Yes` when unset and transport is off.

    An explicit Yes or No is left alone. A transport node is left alone so
    it can still forward announces this process did not request. Returns
    True when the file changed.
    """
    from RNS.vendor.configobj import ConfigObj

    cfg = ConfigObj(config_path)
    reticulum = cfg.get("reticulum")
    if not isinstance(reticulum, dict):
        return False
    if _config_bool(reticulum.get("enable_transport"), default=False):
        return False
    section = _config_section(cfg.get("filter"))
    if section is not None and "required_only" in section:
        return False
    if section is None:
        # Pass the key inside the new section. Assigning an empty dict and
        # then mutating that dict does not stick, because ConfigObj copies it.
        cfg["filter"] = {"required_only": "Yes"}
    else:
        section["required_only"] = "Yes"
    cfg.write()
    return True
