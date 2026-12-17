# SPDX-License-Identifier: 0BSD

from __future__ import annotations

_CRITICAL_IMPORTS = (
    "email.header",
    "RNS",
    "RNS.vendor.umsgpack",
    "LXMF",
    "LXST",
    "lxmfy",
    "rns_filesync",
    "aiohttp",
    "bcrypt",
    "cborx",
    "bleak",
    "websockets",
    "miniaudio",
    "psutil",
)

_SELF_CHECK_PROBE_MODULE = "meshchatx.src.backend.self_check_probe"
_MESHCHATX_RUN_MODULE_FLAG = "--meshchatx-run-module"
# The AppContainer probe child is a trivial snippet that should exit in
# seconds. Bound the wait so a wedged sandboxed child reports FAILED with
# diagnostics instead of hanging the whole self-check until the CI job is
# canceled.
_APPCONTAINER_PROBE_WAIT_S = 120.0

SELF_CHECK_LABELS = {
    "stack_up": "Network Stack          ",
    "config_good": "Configuration Integrity",
    "db_good": "Database Connection    ",
    "read_write_good": "Storage Read/Write     ",
    "identity_good": "Identity Loaded        ",
    "imports_good": "Critical Imports       ",
    "umsgpack_roundtrip": "Umsgpack Roundtrip     ",
    "cbor_roundtrip": "CBOR Roundtrip         ",
    "storage_lock_good": "Storage Lock           ",
    "temp_fs_good": "Temp Filesystem        ",
    "fs_sandbox_good": "FS Sandbox Modules     ",
    "appcontainer_launch": "AppContainer Launch    ",
    "public_assets_good": "Public Assets          ",
    "lxmf_router_good": "LXMF Router            ",
    "lxst_telephony": "LXST Telephony         ",
    "subprocess_good": "Subprocess Spawn       ",
    "run_module_good": "MeshChatX Run-Module   ",
    "audio_codec_roundtrip": "Audio Codec Roundtrip  ",
    "miniaudio_decode": "Miniaudio Decode       ",
    "translation_pack_import": "Translation Pack Import",
    "sqlite_roundtrip": "SQLite Roundtrip       ",
    "identity_roundtrip": "Identity File Roundtrip",
    "loopback_tcp": "Loopback TCP Bind      ",
    "unicode_path_good": "Unicode Path I/O       ",
    "rnode_support_good": "RNode Support Module   ",
    "bot_launcher_good": "Bot Launcher Argv      ",
    "backbone_patch_good": "RNS Backbone Fallback  ",
    "http_status_good": "HTTP /api/v1/status    ",
    "http_app_info_good": "HTTP /api/v1/app/info  ",
    "http_config_good": "HTTP /api/v1/config    ",
    "http_db_health_good": "HTTP Database Health   ",
    "http_auth_csrf_good": "HTTP Auth CSRF         ",
    "http_bots_status_good": "HTTP Bots Status       ",
    "http_security_good": "HTTP Server Security   ",
    "http_interfaces_good": "HTTP RNS Interfaces    ",
    "http_reticulum_instance_good": "HTTP RNS Instance      ",
    "http_identities_good": "HTTP Identities        ",
    "http_favourites_good": "HTTP Favourites        ",
    "http_telephone_good": "HTTP Telephone Status  ",
    "http_plugins_good": "HTTP Plugins API       ",
    "http_plugins_trust_good": "HTTP Plugin Trust List ",
    "http_sideband_plugins_good": "HTTP Sideband Plugins  ",
    "http_sideband_config_good": "HTTP Sideband Config   ",
    "http_rrc_hubs_good": "HTTP RRC Hubs          ",
    "http_rrc_servers_good": "HTTP RRC Servers       ",
    "plugins_runtime_good": "Plugin Manager Runtime ",
    "websocket_good": "WebSocket /ws          ",
    "websocket_rns_link_good": "WebSocket RNS Link API ",
    "bots_lifecycle": "Bot Create/Start/Stop  ",
}


def _status(ok: bool, reason: str = "") -> dict[str, str]:
    return {"status": "ok" if ok else "failed", "reason": reason or ""}
