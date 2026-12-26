# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import contextlib
import json
import os
import re
import shutil
import sqlite3
import threading
import time
from typing import Any, cast

from meshchatx.src.backend.plugin_guard import (
    PLUGIN_ERROR_BUDGET,
    PLUGIN_ERROR_WINDOW_SECONDS,
    PluginSecurityError,
    normalize_asset_path,
    validate_invoke_payload,
    validate_wasm_file,
)
from meshchatx.src.backend.plugin_integrity import (
    INTEGRITY_TAMPER_MESSAGE,
    compute_dir_integrity_hash,
    verify_dir_integrity,
)
from meshchatx.src.backend.plugin_manager_capabilities import (
    PluginManagerCapabilitiesMixin,
)
from meshchatx.src.backend.plugin_manager_install import PluginManagerInstallMixin
from meshchatx.src.backend.plugin_manager_storage import PluginManagerStorageMixin
from meshchatx.src.backend.plugin_permissions import (
    collect_network_endpoints,
    declared_permission_ids,
    deserialize_granted,
    granted_allows_hook,
    granted_allows_manager,
    granted_allows_network_fetch,
    granted_allows_python_backend,
    granted_allows_storage,
    normalize_granted_permissions,
    normalize_network_mode,
    requires_network_fetch,
    serialize_granted,
    validate_declared_permissions,
)
from meshchatx.src.backend.plugin_python_runtime import (
    PluginPythonHost,
    PluginPythonRuntime,
)
from meshchatx.src.backend.plugin_record import PluginRecord
from meshchatx.src.backend.plugin_security_scan import assess_plugin
from meshchatx.src.backend.plugin_signature import (
    enrich_signature_with_trust,
    verify_dir_signature,
)
from meshchatx.src.backend.plugin_trusted_publishers import (
    add_user_trusted_publisher,
    init_trusted_publishers_integrity,
    list_trusted_publishers,
    lookup_trusted_publisher_in_storage,
    remove_user_trusted_publisher,
    user_trusted_publishers_tampered,
)
from meshchatx.src.backend.results import ok_result
from meshchatx.src.json_store import load_json
from meshchatx.src.path_utils import (
    is_direct_child,
    is_under_root,
)

SUPPORTED_API_VERSION = 1
PLUGIN_ID_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$")

MINIMAL_PLUGIN_WAT = """
(module
  (import "host" "log" (func (param i32 i32)))
  (memory (export "memory") 1)
  (func (export "alloc") (param i32) (result i32)
    i32.const 1024
  )
  (func (export "on_hook") (param i32 i32) (result i32)
    i32.const 0
  )
  (func (export "invoke") (param i32 i32 i32) (result i32)
    i32.const 0
  )
)
""".strip()


class PluginManager(
    PluginManagerInstallMixin,
    PluginManagerStorageMixin,
    PluginManagerCapabilitiesMixin,
):
    """Discover, install, and execute MeshChatX plugins."""

    def __init__(self, storage_dir: str, app: Any | None = None):
        self.storage_dir = os.path.join(storage_dir, "plugins")
        self.installed_dir = os.path.join(self.storage_dir, "installed")
        self.state_db_path = os.path.join(self.storage_dir, "plugin_state.db")
        self.app = app
        self._lock = threading.RLock()
        self._plugins: dict[str, PluginRecord] = {}
        self._wasmtime = None
        self._python_runtime = PluginPythonRuntime()
        os.makedirs(self.installed_dir, exist_ok=True)
        self._init_state_db()
        init_trusted_publishers_integrity(self.state_db_path, self.storage_dir)
        self._load_installed_plugins()

    def _init_state_db(self) -> None:
        with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
            with conn:
                conn.execute(
                    """
        CREATE TABLE IF NOT EXISTS plugin_storage (
          plugin_id TEXT NOT NULL,
          storage_key TEXT NOT NULL,
          storage_value TEXT NOT NULL,
          PRIMARY KEY (plugin_id, storage_key)
        )
        """,
                )
                conn.execute(
                    """
        CREATE TABLE IF NOT EXISTS plugin_state (
          plugin_id TEXT PRIMARY KEY,
          enabled INTEGER NOT NULL DEFAULT 0,
          auto_disabled_reason TEXT,
          granted_permissions TEXT,
          integrity_hash TEXT,
          tampered INTEGER NOT NULL DEFAULT 0
        )
        """,
                )
                columns = {
                    row[1]
                    for row in conn.execute(
                        "PRAGMA table_info(plugin_state)"
                    ).fetchall()
                }
                if "granted_permissions" not in columns:
                    conn.execute(
                        "ALTER TABLE plugin_state ADD COLUMN granted_permissions TEXT",
                    )
                if "integrity_hash" not in columns:
                    conn.execute(
                        "ALTER TABLE plugin_state ADD COLUMN integrity_hash TEXT"
                    )
                if "tampered" not in columns:
                    conn.execute(
                        "ALTER TABLE plugin_state ADD COLUMN tampered INTEGER NOT NULL DEFAULT 0",
                    )
                conn.execute(
                    """
                CREATE TABLE IF NOT EXISTS plugin_settings (
                  setting_key TEXT PRIMARY KEY,
                  setting_value TEXT NOT NULL
                )
                """,
                )

    def set_app(self, app: Any) -> None:
        self.app = app

    def _plugins_runtime_enabled(self) -> bool:
        if self.app is None:
            return True
        return bool(getattr(self.app, "plugins_enabled", True))

    def _require_runtime_enabled(self) -> None:
        if not self._plugins_runtime_enabled():
            raise PermissionError("plugins are disabled")

    def _load_wasmtime(self):
        if self._wasmtime is not None:
            return self._wasmtime
        try:
            import wasmtime
        except ImportError as exc:
            raise RuntimeError("wasmtime is required for backend plugins") from exc
        self._wasmtime = wasmtime
        return wasmtime

    def _load_installed_plugins(self) -> None:
        if not os.path.isdir(self.installed_dir):
            return
        for entry in sorted(os.listdir(self.installed_dir)):
            plugin_dir = os.path.join(self.installed_dir, entry)
            manifest_path = os.path.join(plugin_dir, "plugin.json")
            if not os.path.isfile(manifest_path):
                continue
            try:
                manifest = self._validate_manifest(load_json(manifest_path))
                (
                    enabled,
                    auto_disabled_reason,
                    granted,
                    integrity_hash,
                    tampered,
                ) = self._read_plugin_state(manifest["id"])
                declared = declared_permission_ids(manifest)
                granted = normalize_granted_permissions(declared, granted)
                backend = manifest.get("backend") or {}
                if (
                    enabled
                    and isinstance(backend, dict)
                    and (backend.get("type") or "wasm") == "python"
                    and not granted_allows_python_backend(granted)
                ):
                    enabled = False
                    auto_disabled_reason = (
                        "Python backend execution permission not granted"
                    )
                    self._write_plugin_state(
                        manifest["id"],
                        enabled,
                        auto_disabled_reason,
                        granted_permissions=granted,
                        integrity_hash=integrity_hash,
                        tampered=tampered,
                    )
                signature = enrich_signature_with_trust(
                    verify_dir_signature(plugin_dir),
                    self._lookup_trusted,
                )
                record = PluginRecord(
                    id=manifest["id"],
                    version=manifest["version"],
                    manifest=manifest,
                    enabled=enabled,
                    install_path=plugin_dir,
                    auto_disabled_reason=auto_disabled_reason,
                    granted_permissions=granted,
                    integrity_hash=integrity_hash,
                    tampered=tampered,
                    signature=signature.to_dict(),
                )
                if enabled and not self._verify_integrity_on_load(record):
                    continue
                self._plugins[manifest["id"]] = record
            except Exception as exc:
                print(f"Failed to load plugin from {plugin_dir}: {exc}")

    def _read_plugin_state(
        self,
        plugin_id: str,
    ) -> tuple[bool, str | None, list[str] | None, str | None, bool]:
        with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
            row = conn.execute(
                """
        SELECT enabled, auto_disabled_reason, granted_permissions,
               integrity_hash, tampered
        FROM plugin_state WHERE plugin_id = ?
        """,
                (plugin_id,),
            ).fetchone()
        if not row:
            return False, None, None, None, False
        return (
            bool(row[0]),
            row[1],
            deserialize_granted(row[2]),
            row[3],
            bool(row[4]),
        )

    def _write_plugin_state(
        self,
        plugin_id: str,
        enabled: bool,
        auto_disabled_reason: str | None = None,
        granted_permissions: list[str] | None = None,
        integrity_hash: str | None = None,
        tampered: bool | None = None,
    ) -> None:
        with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
            with conn:
                conn.execute(
                    """
        INSERT INTO plugin_state (
          plugin_id, enabled, auto_disabled_reason, granted_permissions,
          integrity_hash, tampered
        )
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(plugin_id) DO UPDATE SET
          enabled = excluded.enabled,
          auto_disabled_reason = excluded.auto_disabled_reason,
          granted_permissions = COALESCE(
            excluded.granted_permissions,
            plugin_state.granted_permissions
          ),
          integrity_hash = COALESCE(
            excluded.integrity_hash,
            plugin_state.integrity_hash
          ),
          tampered = COALESCE(excluded.tampered, plugin_state.tampered)
        """,
                    (
                        plugin_id,
                        1 if enabled else 0,
                        auto_disabled_reason,
                        None
                        if granted_permissions is None
                        else serialize_granted(granted_permissions),
                        integrity_hash,
                        None if tampered is None else (1 if tampered else 0),
                    ),
                )

    def _validate_manifest(self, manifest: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(manifest, dict):
            raise ValueError("plugin manifest must be an object")
        plugin_id = manifest.get("id")
        if not isinstance(plugin_id, str) or not PLUGIN_ID_RE.match(plugin_id):
            raise ValueError("plugin id is invalid")
        version = manifest.get("version")
        if not isinstance(version, str) or not version.strip():
            raise ValueError("plugin version is required")
        api_version = manifest.get("apiVersion")
        if api_version is None:
            raise ValueError("plugin apiVersion is required")
        try:
            parsed_api_version = int(api_version)
        except (TypeError, ValueError) as exc:
            raise ValueError("plugin apiVersion is invalid") from exc
        if parsed_api_version != SUPPORTED_API_VERSION:
            raise ValueError(
                f"unsupported apiVersion (expected {SUPPORTED_API_VERSION})",
            )
        backend = manifest.get("backend")
        if backend is not None:
            if not isinstance(backend, dict):
                raise ValueError("plugin backend must be an object")
            entry = backend.get("entry")
            if not isinstance(entry, str) or not entry.strip():
                raise ValueError("plugin backend.entry is required")
            try:
                normalize_asset_path(entry.strip())
            except PluginSecurityError as exc:
                raise ValueError(f"plugin backend.entry is invalid: {exc}") from exc
            backend_type = backend.get("type") or "wasm"
            if backend_type not in ("wasm", "python"):
                raise ValueError("plugin backend.type must be wasm or python")
            if not str(entry).lower().endswith(".py") and backend_type == "python":
                raise ValueError("python backend entry must be a .py file")
        validate_declared_permissions(manifest)
        return manifest

    def list_plugins(self) -> list[dict[str, Any]]:
        if not self._plugins_runtime_enabled():
            return []
        with self._lock:
            rows = [
                self._public_plugin_view(record) for record in self._plugins.values()
            ]
            rows.sort(key=lambda item: item["id"])
            return rows

    def get_plugin(self, plugin_id: str) -> dict[str, Any] | None:
        with self._lock:
            record = self._plugins.get(plugin_id)
            if not record:
                return None
            return self._public_plugin_view(record)

    def _public_plugin_view(self, record: PluginRecord) -> dict[str, Any]:
        manifest = record.manifest
        permissions = manifest.get("permissions") or {}
        declared = declared_permission_ids(manifest)
        granted = record.granted_permissions
        if granted is None:
            granted = normalize_granted_permissions(declared, None)
        endpoints = collect_network_endpoints(manifest, record.install_path)
        backend = manifest.get("backend") or {}
        backend_type = None
        if isinstance(backend, dict) and backend:
            backend_type = backend.get("type") or "wasm"
        signature = (
            record.signature
            or enrich_signature_with_trust(
                verify_dir_signature(record.install_path),
                self._lookup_trusted,
            ).to_dict()
        )
        assessment = assess_plugin(
            manifest,
            record.install_path,
            signature=enrich_signature_with_trust(
                verify_dir_signature(record.install_path),
                self._lookup_trusted,
            ),
        )
        return {
            "id": record.id,
            "version": record.version,
            "name": manifest.get("name") or record.id,
            "description": manifest.get("description") or "",
            "enabled": record.enabled,
            "auto_disabled_reason": record.auto_disabled_reason,
            "manifest": manifest,
            "permissions": permissions,
            "declared_permissions": declared,
            "granted_permissions": granted,
            "network_endpoints": endpoints,
            "requires_network_fetch": requires_network_fetch(manifest, endpoints),
            "contributes": manifest.get("contributes") or {},
            "has_frontend": bool(manifest.get("frontend")),
            "has_backend": bool(manifest.get("backend")),
            "backend_type": backend_type,
            "signature": signature,
            "tampered": bool(record.tampered),
            "security_findings": [item.to_dict() for item in assessment.findings],
            "risk_level": assessment.risk_level,
        }

    def _lookup_trusted(self, signer_hex: str) -> tuple[str, bool]:
        return lookup_trusted_publisher_in_storage(
            signer_hex,
            self.storage_dir,
            self.state_db_path,
        )

    def list_trusted_publishers(self) -> list[dict[str, str]]:
        return list_trusted_publishers(self.storage_dir, self.state_db_path)

    def add_trusted_publisher(
        self,
        identity: str,
        name: str = "",
    ) -> list[dict[str, str]]:
        add_user_trusted_publisher(self.storage_dir, self.state_db_path, identity, name)
        return self.list_trusted_publishers()

    def remove_trusted_publisher(self, identity: str) -> list[dict[str, str]]:
        remove_user_trusted_publisher(self.storage_dir, self.state_db_path, identity)
        return self.list_trusted_publishers()

    def trusted_publishers_tampered(self) -> tuple[bool, str]:
        return user_trusted_publishers_tampered()

    def disable(self, plugin_id: str, reason: str | None = None) -> dict[str, Any]:
        with self._lock:
            record = self._require_plugin(plugin_id)
            record.enabled = False
            if reason:
                record.auto_disabled_reason = reason
            self._write_plugin_state(
                plugin_id,
                False,
                record.auto_disabled_reason,
                tampered=record.tampered,
            )
            self._python_runtime.unload(plugin_id)
            self._unregister_plugin_hooks(record)
            if reason:
                self._broadcast_plugin_event(
                    plugin_id,
                    "plugin.disabled",
                    {"reason": reason},
                )
            return self._public_plugin_view(record)

    def remove(self, plugin_id: str) -> None:
        with self._lock:
            record = self._plugins.pop(plugin_id, None)
            if record:
                self._unregister_plugin_hooks(record)
            self._python_runtime.unload(plugin_id)
            # plugin_id arrives from the URL. Never rmtree an unjailed join.
            root = os.path.realpath(self.installed_dir)
            target_dir = os.path.realpath(os.path.join(root, plugin_id))
            target_ok = is_direct_child(target_dir, root) and os.path.isdir(target_dir)
            if record is None and not target_ok:
                raise KeyError(plugin_id)
            if target_ok:
                shutil.rmtree(target_dir)
            with contextlib.closing(sqlite3.connect(self.state_db_path)) as conn:
                with conn:
                    conn.execute(
                        "DELETE FROM plugin_state WHERE plugin_id = ?",
                        (plugin_id,),
                    )
                    conn.execute(
                        "DELETE FROM plugin_storage WHERE plugin_id = ?",
                        (plugin_id,),
                    )

    def _require_untampered_backend(self, record: PluginRecord) -> None:
        with self._lock:
            if record.tampered:
                raise PluginSecurityError(
                    "plugin tree was tampered. Reinstall the plugin to enable it",
                )
            current_hash = compute_dir_integrity_hash(record.install_path)
            if not record.integrity_hash:
                record.integrity_hash = current_hash
                self._write_plugin_state(
                    record.id,
                    record.enabled,
                    record.auto_disabled_reason,
                    integrity_hash=record.integrity_hash,
                    tampered=False,
                )
                return
            if current_hash == record.integrity_hash:
                return
            record.enabled = False
            record.tampered = True
            record.auto_disabled_reason = INTEGRITY_TAMPER_MESSAGE
            self._write_plugin_state(
                record.id,
                False,
                INTEGRITY_TAMPER_MESSAGE,
                integrity_hash=record.integrity_hash,
                tampered=True,
            )
            self._python_runtime.unload(record.id)
            self._unregister_plugin_hooks(record)
            raise PluginSecurityError(
                "plugin tree was tampered. Reinstall the plugin to enable it",
            )

    def _verify_integrity_on_load(self, record: PluginRecord) -> bool:
        if not record.integrity_hash:
            try:
                record.integrity_hash = compute_dir_integrity_hash(record.install_path)
                self._write_plugin_state(
                    record.id,
                    record.enabled,
                    record.auto_disabled_reason,
                    integrity_hash=record.integrity_hash,
                    tampered=False,
                )
            except Exception:
                record.enabled = False
                record.tampered = True
                record.auto_disabled_reason = INTEGRITY_TAMPER_MESSAGE
                self._write_plugin_state(
                    record.id,
                    False,
                    INTEGRITY_TAMPER_MESSAGE,
                    integrity_hash=record.integrity_hash,
                    tampered=True,
                )
                return False
            return True
        ok, _current = verify_dir_integrity(record.install_path, record.integrity_hash)
        if ok:
            return True
        record.enabled = False
        record.tampered = True
        record.auto_disabled_reason = INTEGRITY_TAMPER_MESSAGE
        self._write_plugin_state(
            record.id,
            False,
            INTEGRITY_TAMPER_MESSAGE,
            integrity_hash=record.integrity_hash,
            tampered=True,
        )
        return True

    @staticmethod
    def _backend_type(record: PluginRecord) -> str | None:
        backend = record.manifest.get("backend")
        if not isinstance(backend, dict) or not backend:
            return None
        return str(backend.get("type") or "wasm")

    def _python_entry_path(self, record: PluginRecord) -> str:
        backend = record.manifest.get("backend") or {}
        entry = backend.get("entry")
        if not isinstance(entry, str) or not entry.strip():
            raise ValueError("python backend entry is missing")
        normalized = normalize_asset_path(entry.strip())
        root = os.path.realpath(record.install_path)
        path = os.path.realpath(os.path.join(root, normalized))
        if not is_under_root(path, root):
            raise PluginSecurityError("python backend entry escapes install tree")
        if not os.path.isfile(path):
            raise ValueError("python backend entry not found")
        return path

    def _python_host(self, record: PluginRecord) -> PluginPythonHost:
        return PluginPythonHost(
            record.id,
            log=lambda message: print(f"[plugin:{record.id}] {message}"),
            call_manager=lambda capability, args: self.call_manager(
                record.id,
                capability,
                args,
            ),
            storage_get=lambda key: self.storage_get(record.id, key),
            storage_set=lambda key, value: self.storage_set(record.id, key, value),
            storage_delete=lambda key: self.storage_delete(record.id, key),
            storage_list=lambda: self.storage_list(record.id),
            storage_clear=lambda: self.storage_clear(record.id),
            network_fetch_allowed=lambda: self.network_fetch_allowed(record.id),
        )

    def asset_path(
        self,
        plugin_id: str,
        asset_name: str,
        *,
        allow_disabled: bool = False,
    ) -> str:
        self._require_runtime_enabled()
        record = self._require_plugin(plugin_id)
        if not record.enabled and not allow_disabled:
            raise PluginSecurityError("plugin is disabled")
        normalized = normalize_asset_path(asset_name)
        root = os.path.realpath(record.install_path)
        path = os.path.realpath(os.path.join(root, normalized))
        if not is_under_root(path, root):
            raise PluginSecurityError("invalid asset path")
        if not os.path.isfile(path):
            raise FileNotFoundError(asset_name)
        return path

    def locale_path(self, plugin_id: str, locale: str) -> str | None:
        record = self._require_plugin(plugin_id)
        i18n = record.manifest.get("i18n") or {}
        directory = i18n.get("directory") or "locales"
        if not isinstance(directory, str):
            return None
        default_locale = i18n.get("defaultLocale") or "en"
        root = os.path.realpath(record.install_path)
        candidates = []
        for code in (locale, default_locale, "en"):
            if isinstance(code, str) and code and code not in candidates:
                candidates.append(code)
        for code in candidates:
            if "/" in code or "\\" in code or ".." in code or "\x00" in code:
                continue
            joined = f"{directory}/{code}.json".replace("\\", "/")
            try:
                normalized = normalize_asset_path(joined)
            except PluginSecurityError:
                continue
            path = os.path.realpath(os.path.join(root, normalized))
            if not is_under_root(path, root):
                continue
            if os.path.isfile(path):
                return path
        return None

    def report_failure(
        self,
        plugin_id: str,
        reason: str,
        source: str = "frontend",
    ) -> dict[str, Any] | None:
        with self._lock:
            record = self._plugins.get(plugin_id)
            if not record:
                return None
            return self._record_plugin_failure(
                record,
                f"{source}: {reason}",
                auto_disable=True,
            )

    def _require_plugin(self, plugin_id: str) -> PluginRecord:
        with self._lock:
            record = self._plugins.get(plugin_id)
        if not record:
            raise KeyError(f"plugin not found: {plugin_id}")
        return record

    def _permission_allowed(self, record: PluginRecord, capability: str) -> bool:
        permissions = record.manifest.get("permissions") or {}
        managers = permissions.get("managers") or []
        if capability not in managers:
            return False
        return granted_allows_manager(record.granted_permissions, capability)

    def _hook_allowed(self, record: PluginRecord, hook: str) -> bool:
        permissions = record.manifest.get("permissions") or {}
        hooks = permissions.get("hooks") or []
        if hook not in hooks:
            return False
        return granted_allows_hook(record.granted_permissions, hook)

    def _network_fetch_allowed(self, record: PluginRecord) -> bool:
        permissions = record.manifest.get("permissions") or {}
        network = normalize_network_mode(permissions.get("network"))
        if network != "fetch":
            return False
        return granted_allows_network_fetch(record.granted_permissions)

    def _storage_allowed(self, record: PluginRecord) -> bool:
        permissions = record.manifest.get("permissions") or {}
        storage = permissions.get("storage") or "none"
        if storage != "isolated":
            return False
        return granted_allows_storage(record.granted_permissions)

    _CONTACT_READ_FIELDS = (
        "id",
        "name",
        "remote_identity_hash",
        "lxmf_address",
        "lxst_address",
        "created_at",
        "updated_at",
    )

    _ANNOUNCE_READ_FIELDS = (
        "destination_hash",
        "identity_hash",
        "aspect",
        "app_data",
        "timestamp",
        "updated_at",
        "propagation_node_count",
    )

    _MESSAGE_SEND_MAX_CONTENT = 128 * 1024
    _HEX_HASH_RE = re.compile(r"^[0-9a-fA-F]{64}$")

    def invoke(
        self,
        plugin_id: str,
        method: str,
        args: dict[str, Any] | None = None,
    ) -> Any:
        self._require_runtime_enabled()
        record = self._require_plugin(plugin_id)
        if not record.enabled:
            raise PermissionError("plugin is disabled")
        self._require_untampered_backend(record)
        args = args or {}
        if method == "callManager":
            capability = args.get("capability")
            if not isinstance(capability, str) or not capability:
                raise ValueError("capability is required")
            return self.call_manager(plugin_id, capability, args.get("args") or {})
        if method == "readPaths":
            return self.call_manager(plugin_id, "destinationPath.read", args)
        backend = record.manifest.get("backend")
        if not backend:
            raise ValueError(f"unknown method: {method}")
        backend_type = self._backend_type(record)
        try:
            if backend_type == "python":
                if not granted_allows_python_backend(record.granted_permissions):
                    raise PermissionError(
                        "Python backend execution permission not granted"
                    )
                return self._python_runtime.invoke(
                    record.id,
                    self._python_entry_path(record),
                    method,
                    args or {},
                    self._python_host(record),
                )
            return self._invoke_wasm(record, method, args or {})
        except Exception as exc:
            self._record_plugin_failure(record, exc, auto_disable=True)
            raise

    def _resolve_backend_wasm_path(self, record: PluginRecord) -> str | None:
        """Return the declared wasm path, or None to use the in-memory stub.

        Never writes to the install tree. Replacing a missing declared file
        used to make enable() compute a hash mismatch and mark the plugin
        tampered for an otherwise intact install.
        """
        backend = record.manifest["backend"]
        entry = backend["entry"]
        if not isinstance(entry, str) or not entry.strip():
            raise PluginSecurityError("backend wasm entry missing")
        normalized = normalize_asset_path(entry.strip())
        root = os.path.realpath(record.install_path)
        wasm_path = os.path.realpath(os.path.join(root, normalized))
        if not is_under_root(wasm_path, root):
            raise PluginSecurityError("backend wasm entry escapes install tree")
        if not os.path.isfile(wasm_path):
            return None
        try:
            validate_wasm_file(wasm_path)
            with open(wasm_path, "rb") as handle:
                if handle.read(4) != b"\x00asm":
                    raise PluginSecurityError("invalid wasm module")
        except (PluginSecurityError, OSError, ValueError):
            return None
        return wasm_path

    def _invoke_wasm(
        self,
        record: PluginRecord,
        method: str,
        args: dict[str, Any],
    ) -> Any:
        wasmtime = self._load_wasmtime()
        wasm_path = self._resolve_backend_wasm_path(record)
        # consume_fuel must be enabled on the engine config or set_fuel is a
        # no-op and a wasm infinite loop hangs the calling thread forever.
        config = wasmtime.Config()
        config.consume_fuel = True
        engine = wasmtime.Engine(config)
        if wasm_path is None:
            module = wasmtime.Module(engine, MINIMAL_PLUGIN_WAT)
        else:
            module = wasmtime.Module.from_file(engine, wasm_path)
        store = wasmtime.Store(engine)
        store.set_fuel(1_000_000)
        linker = wasmtime.Linker(engine)
        logs: list[str] = []

        def host_log(caller, ptr, length) -> None:
            memory = caller.get("memory")
            if memory is None:
                return
            data = memory.read(store, ptr, ptr + length)
            logs.append(data.decode("utf-8", errors="replace"))

        linker.define_func(
            "host",
            "log",
            wasmtime.FuncType([wasmtime.ValType.i32(), wasmtime.ValType.i32()], []),
            host_log,
        )
        instance = linker.instantiate(store, module)
        payload = json.dumps({"method": method, "args": args}).encode("utf-8")
        validate_invoke_payload(payload)
        exports = cast("Any", instance.exports(store))
        memory = exports["memory"]
        alloc = exports.get("alloc")
        if not alloc:
            # Writing the payload at address 0 would clobber the module's
            # globals/stack. Without an alloc export there is no safe
            # buffer, so refuse instead of corrupting guest memory.
            raise PluginSecurityError("wasm module does not export alloc")
        ptr = alloc(store, len(payload))
        if not isinstance(ptr, int) or ptr < 0:
            raise PluginSecurityError("wasm alloc returned an invalid pointer")
        needed = ptr + len(payload)
        if memory.data_len(store) < needed:
            memory.grow(store, (needed - memory.data_len(store) + 65535) // 65536)
        memory.write(store, payload, ptr)
        invoke = exports["invoke"]
        invoke(store, ptr, len(payload), 0)
        return ok_result(logs=logs)

    def dispatch_hook(self, plugin_id: str, hook: str, payload: dict[str, Any]) -> None:
        if not self._plugins_runtime_enabled():
            return
        with self._lock:
            record = self._plugins.get(plugin_id)
        if not record or not record.enabled:
            return
        try:
            self._require_untampered_backend(record)
        except PluginSecurityError:
            return
        if not self._hook_allowed(record, hook):
            return
        try:
            if record.manifest.get("backend"):
                backend_type = self._backend_type(record)
                if backend_type == "python":
                    if not granted_allows_python_backend(record.granted_permissions):
                        return
                    self._python_runtime.on_hook(
                        record.id,
                        self._python_entry_path(record),
                        hook,
                        payload,
                        self._python_host(record),
                    )
                else:
                    self._invoke_wasm(
                        record,
                        "on_hook",
                        {"hook": hook, "payload": payload},
                    )
            self._broadcast_plugin_event(plugin_id, hook, payload)
        except Exception as exc:
            self._record_plugin_failure(record, exc, auto_disable=True)

    def _validate_plugin_runtime(self, record: PluginRecord) -> None:
        manifest = record.manifest
        frontend = manifest.get("frontend")
        if frontend:
            entry = frontend.get("entry")
            if not isinstance(entry, str) or not entry.strip():
                raise ValueError("plugin frontend entry is missing")
            # enable() validates before the record is enabled, so internal
            # checks bypass the request-facing disabled gate.
            frontend_path = self.asset_path(record.id, entry, allow_disabled=True)
            if os.path.getsize(frontend_path) <= 0:
                raise ValueError("plugin frontend entry is empty")
        backend = manifest.get("backend")
        if not backend:
            return
        entry = backend.get("entry")
        if not isinstance(entry, str) or not entry.strip():
            raise ValueError("plugin backend entry is missing")
        backend_type = self._backend_type(record)
        if backend_type == "python":
            if not granted_allows_python_backend(record.granted_permissions):
                raise PermissionError("Python backend execution permission not granted")
            path = self._python_entry_path(record)
            size = os.path.getsize(path)
            if size <= 0 or size > 1_000_000:
                raise ValueError("python backend entry size rejected")
            return
        wasm_path = self._resolve_backend_wasm_path(record)
        wasmtime = self._load_wasmtime()
        engine = wasmtime.Engine()
        try:
            if wasm_path is None:
                wasmtime.Module(engine, MINIMAL_PLUGIN_WAT)
            else:
                wasmtime.Module.from_file(engine, wasm_path)
        except Exception as exc:
            raise ValueError(f"invalid backend wasm module: {exc}") from exc

    def _record_plugin_failure(
        self,
        record: PluginRecord,
        exc: Exception | str,
        *,
        auto_disable: bool,
    ) -> dict[str, Any] | None:
        should_disable = False
        disable_reason = str(exc)
        with self._lock:
            now = time.time()
            if now - record.last_error_at > PLUGIN_ERROR_WINDOW_SECONDS:
                record.error_count = 0
            record.error_count += 1
            record.last_error_at = now
            if auto_disable and record.error_count >= PLUGIN_ERROR_BUDGET:
                should_disable = True
                disable_reason = (
                    f"Auto-disabled after {record.error_count} errors: {disable_reason}"
                )
        if should_disable:
            return self.disable(record.id, reason=disable_reason)
        return None

    def on_announce_received(
        self,
        aspect: str,
        destination_hash: bytes,
        announced_identity: Any,
        app_data: bytes,
        announce_packet_hash: bytes,
    ) -> None:
        if not self._plugins_runtime_enabled():
            return
        payload = {
            "aspect": aspect,
            "destination_hash": destination_hash.hex()
            if isinstance(destination_hash, bytes)
            else str(destination_hash),
            "app_data": app_data.decode("utf-8", errors="replace")
            if isinstance(app_data, bytes)
            else str(app_data),
            "announce_packet_hash": announce_packet_hash.hex()
            if isinstance(announce_packet_hash, bytes)
            else str(announce_packet_hash),
        }
        with self._lock:
            records = list(self._plugins.values())
        for record in records:
            if record.enabled and self._hook_allowed(record, "announce.received"):
                self.dispatch_hook(record.id, "announce.received", payload)

    def restore_enabled_hooks(self) -> None:
        """Re-register shared hooks for plugins enabled across restarts.

        _load_installed_plugins restores enabled state from disk but does
        not run the enable() path, so announce handlers must be attached
        again once the app and RNS.Transport are up.
        """
        with self._lock:
            records = list(self._plugins.values())
        for record in records:
            if record.enabled:
                try:
                    self._register_plugin_hooks(record)
                except Exception as exc:
                    print(f"Failed to restore hooks for plugin {record.id}: {exc}")

    def _register_plugin_hooks(self, record: PluginRecord) -> None:
        if not self.app:
            return
        hooks = (record.manifest.get("permissions") or {}).get("hooks") or []
        if "announce.received" in hooks and not getattr(
            self.app,
            "_plugin_announce_handler_registered",
            False,
        ):
            import RNS

            from meshchatx.src.backend.announce_handler import AnnounceHandler

            plugin_aspect = "meshchatx.plugin"
            handler = AnnounceHandler(
                plugin_aspect,
                lambda aspect, dh, ai, ad, aph: self.on_announce_received(
                    aspect,
                    dh,
                    ai,
                    ad,
                    aph,
                ),
            )
            from meshchatx.src.backend.announce_ingress import want_destination_type

            want_destination_type(plugin_aspect)
            RNS.Transport.register_announce_handler(handler)
            self.app._plugin_announce_handler_registered = True
            self.app._plugin_announce_handler = handler

    def _unregister_plugin_hooks(self, record: PluginRecord) -> None:
        if not self.app:
            return
        any_enabled_hooks = any(
            p.enabled
            and "announce.received"
            in ((p.manifest.get("permissions") or {}).get("hooks") or [])
            for p in self._plugins.values()
        )
        if any_enabled_hooks:
            return
        handler = getattr(self.app, "_plugin_announce_handler", None)
        if not handler:
            return
        try:
            import RNS

            # announce_handlers is a dict of name_hash -> [handlers]; use the
            # proper deregistration API (a bare .remove() never ran).
            RNS.Transport.deregister_announce_handler(handler)
            self.app._plugin_announce_handler_registered = False
            self.app._plugin_announce_handler = None
        except Exception:
            pass

    def _broadcast_plugin_event(
        self,
        plugin_id: str,
        event: str,
        payload: dict[str, Any],
    ) -> None:
        if not self.app:
            return
        import json as json_module

        from meshchatx.src.backend.async_utils import AsyncUtils
        from meshchatx.src.backend.websocket_runtime import truncate_plugin_payload

        safe_payload = truncate_plugin_payload(payload)
        message = json_module.dumps(
            {
                "type": "plugin.event",
                "plugin_id": plugin_id,
                "event": event,
                "payload": safe_payload,
            },
        )
        AsyncUtils.run_async(self.app.websocket_broadcast(message))
