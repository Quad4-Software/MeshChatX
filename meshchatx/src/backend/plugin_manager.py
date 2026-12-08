# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import json
import os
import re
import shutil
import sqlite3
import threading
import time
from dataclasses import dataclass, field
from typing import Any, cast

from meshchatx.src.backend.plugin_guard import (
    PLUGIN_ERROR_BUDGET,
    PLUGIN_ERROR_WINDOW_SECONDS,
    PluginSecurityError,
    normalize_asset_path,
    reject_symlinks_in_tree,
    safe_extract_zip,
    validate_invoke_payload,
    validate_wasm_file,
    validate_zip_bytes,
)
from meshchatx.src.backend.plugin_integrity import (
    INTEGRITY_TAMPER_MESSAGE,
    compute_dir_integrity_hash,
    verify_dir_integrity,
)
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
from meshchatx.src.backend.plugin_security_scan import assess_plugin
from meshchatx.src.backend.plugin_signature import (
    enrich_signature_with_trust,
    require_valid_signature,
    verify_dir_signature,
    verify_wasm_signature,
    verify_zip_signature,
)
from meshchatx.src.backend.plugin_trusted_publishers import (
    add_user_trusted_publisher,
    init_trusted_publishers_integrity,
    list_trusted_publishers,
    lookup_trusted_publisher_in_storage,
    remove_user_trusted_publisher,
    user_trusted_publishers_tampered,
)
from meshchatx.src.backend.plugin_wasm_bundle import (
    is_wasm_bytes,
    parse_wasm_bundle,
    validate_embedded_bundle,
    write_wasm_bundle,
)
from meshchatx.src.backend.results import ok_result
from meshchatx.src.json_store import load_json, load_json_required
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


@dataclass
class PluginRecord:
    id: str
    version: str
    manifest: dict[str, Any]
    enabled: bool
    install_path: str
    auto_disabled_reason: str | None = None
    granted_permissions: list[str] | None = None
    announce_handlers: list[Any] = field(default_factory=list)
    error_count: int = 0
    last_error_at: float = 0.0
    integrity_hash: str | None = None
    tampered: bool = False
    signature: dict[str, Any] | None = None


class PluginManager:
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
        with sqlite3.connect(self.state_db_path) as conn:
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
                for row in conn.execute("PRAGMA table_info(plugin_state)").fetchall()
            }
            if "granted_permissions" not in columns:
                conn.execute(
                    "ALTER TABLE plugin_state ADD COLUMN granted_permissions TEXT",
                )
            if "integrity_hash" not in columns:
                conn.execute("ALTER TABLE plugin_state ADD COLUMN integrity_hash TEXT")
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
            conn.commit()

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
        with sqlite3.connect(self.state_db_path) as conn:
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
        with sqlite3.connect(self.state_db_path) as conn:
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
            conn.commit()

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

    def _build_preview_from_directory(
        self,
        source_dir: str,
        *,
        signature_override=None,
        embedded: dict[str, bytes] | None = None,
    ) -> dict[str, Any]:
        manifest_path = os.path.join(source_dir, "plugin.json")
        if not os.path.isfile(manifest_path):
            raise ValueError("plugin.json not found")
        manifest = self._validate_manifest(
            load_json_required(manifest_path, expect=dict),
        )
        declared = declared_permission_ids(manifest)
        endpoints = collect_network_endpoints(manifest, source_dir)
        network_mode = normalize_network_mode(
            (manifest.get("permissions") or {}).get("network"),
        )
        signature = signature_override or verify_dir_signature(source_dir)
        signature = enrich_signature_with_trust(signature, self._lookup_trusted)
        assessment = assess_plugin(
            manifest,
            source_dir,
            embedded=embedded,
            signature=signature,
        )
        backend = manifest.get("backend") or {}
        backend_type = None
        if isinstance(backend, dict) and backend:
            backend_type = backend.get("type") or "wasm"
        return {
            "id": manifest["id"],
            "name": manifest.get("name") or manifest["id"],
            "version": manifest["version"],
            "description": manifest.get("description") or "",
            "permissions": declared,
            "network_endpoints": endpoints,
            "requires_network_fetch": requires_network_fetch(manifest, endpoints),
            "network_mode": network_mode,
            "has_frontend": bool(manifest.get("frontend")),
            "has_backend": bool(manifest.get("backend")),
            "backend_type": backend_type,
            "manifest": manifest,
            "signature": signature.to_dict(),
            "security_findings": [item.to_dict() for item in assessment.findings],
            "risk_level": assessment.risk_level,
        }

    def preview_from_zip_bytes(self, payload: bytes) -> dict[str, Any]:
        import tempfile

        self._require_runtime_enabled()
        if is_wasm_bytes(payload):
            return self.preview_from_wasm_bytes(payload)
        validate_zip_bytes(payload)
        signature = enrich_signature_with_trust(
            verify_zip_signature(payload),
            self._lookup_trusted,
        )
        with tempfile.TemporaryDirectory() as tmp:
            zip_path = os.path.join(tmp, "plugin.zip")
            with open(zip_path, "wb") as handle:
                handle.write(payload)
            extract_dir = os.path.join(tmp, "extract")
            os.makedirs(extract_dir, exist_ok=True)
            plugin_root = safe_extract_zip(zip_path, extract_dir)
            return self._build_preview_from_directory(
                plugin_root,
                signature_override=signature,
            )

    def preview_from_wasm_bytes(self, payload: bytes) -> dict[str, Any]:
        import tempfile

        self._require_runtime_enabled()
        if len(payload) > 32 * 1024 * 1024:
            raise PluginSecurityError("wasm bundle is too large")
        bundle = parse_wasm_bundle(payload)
        validate_embedded_bundle(bundle)
        if not bundle.manifest:
            raise ValueError("wasm bundle missing embedded plugin manifest")
        signature = enrich_signature_with_trust(
            verify_wasm_signature(payload),
            self._lookup_trusted,
        )
        embedded = {
            path: content.encode("utf-8") for path, content in bundle.files.items()
        }
        with tempfile.TemporaryDirectory() as tmp:
            write_wasm_bundle(tmp, bundle)
            return self._build_preview_from_directory(
                tmp,
                signature_override=signature,
                embedded=embedded,
            )

    def install_from_directory(
        self,
        source_dir: str,
        granted_permissions: list[str] | None = None,
        *,
        signature_override=None,
    ) -> dict[str, Any]:
        self._require_runtime_enabled()
        manifest_path = os.path.join(source_dir, "plugin.json")
        if not os.path.isfile(manifest_path):
            raise ValueError("plugin.json not found")
        manifest = self._validate_manifest(
            load_json_required(manifest_path, expect=dict),
        )
        signature = signature_override or verify_dir_signature(source_dir)
        signature = enrich_signature_with_trust(signature, self._lookup_trusted)
        require_valid_signature(signature)
        plugin_id = manifest["id"]
        declared = declared_permission_ids(manifest)
        granted = normalize_granted_permissions(declared, granted_permissions)
        backend = manifest.get("backend") or {}
        reject_symlinks_in_tree(source_dir)
        target_dir = os.path.join(self.installed_dir, plugin_id)
        if os.path.exists(target_dir):
            self._remove_install_tree(target_dir)
        shutil.copytree(source_dir, target_dir)
        reject_symlinks_in_tree(target_dir)
        self._strip_install_tree_bytecode(target_dir)
        self._normalize_install_tree_permissions(target_dir)
        integrity_hash = compute_dir_integrity_hash(target_dir)
        with self._lock:
            (
                enabled,
                auto_disabled_reason,
                _existing_granted,
                _old_hash,
                _old_tampered,
            ) = self._read_plugin_state(plugin_id)
            if (
                isinstance(backend, dict)
                and (backend.get("type") or "wasm") == "python"
                and not granted_allows_python_backend(granted)
            ):
                auto_disabled_reason = "Python backend execution permission not granted"
                enabled = False
            elif (
                isinstance(backend, dict)
                and (backend.get("type") or "wasm") == "python"
                and granted_allows_python_backend(granted)
                and auto_disabled_reason
                == "Python backend execution permission not granted"
            ):
                enabled = True
                auto_disabled_reason = None
            self._write_plugin_state(
                plugin_id,
                enabled,
                auto_disabled_reason,
                granted_permissions=granted,
                integrity_hash=integrity_hash,
                tampered=False,
            )
            self._python_runtime.unload(plugin_id)
            self._plugins[plugin_id] = PluginRecord(
                id=plugin_id,
                version=manifest["version"],
                manifest=manifest,
                enabled=enabled,
                install_path=target_dir,
                auto_disabled_reason=auto_disabled_reason,
                granted_permissions=granted,
                integrity_hash=integrity_hash,
                tampered=False,
                signature=signature.to_dict(),
            )
            if enabled:
                return self.enable(plugin_id)
            return self._public_plugin_view(self._plugins[plugin_id])

    def install_from_zip_bytes(
        self,
        payload: bytes,
        granted_permissions: list[str] | None = None,
    ) -> dict[str, Any]:
        import tempfile

        if is_wasm_bytes(payload):
            return self.install_from_wasm_bytes(
                payload,
                granted_permissions=granted_permissions,
            )
        validate_zip_bytes(payload)
        signature = enrich_signature_with_trust(
            verify_zip_signature(payload),
            self._lookup_trusted,
        )
        require_valid_signature(signature)
        with tempfile.TemporaryDirectory() as tmp:
            zip_path = os.path.join(tmp, "plugin.zip")
            with open(zip_path, "wb") as handle:
                handle.write(payload)
            extract_dir = os.path.join(tmp, "extract")
            os.makedirs(extract_dir, exist_ok=True)
            plugin_root = safe_extract_zip(zip_path, extract_dir)
            return self.install_from_directory(
                plugin_root,
                granted_permissions=granted_permissions,
                signature_override=signature,
            )

    def install_from_wasm_bytes(
        self,
        payload: bytes,
        granted_permissions: list[str] | None = None,
    ) -> dict[str, Any]:
        import tempfile

        self._require_runtime_enabled()
        if len(payload) > 32 * 1024 * 1024:
            raise PluginSecurityError("wasm bundle is too large")
        signature = enrich_signature_with_trust(
            verify_wasm_signature(payload),
            self._lookup_trusted,
        )
        require_valid_signature(signature)
        bundle = parse_wasm_bundle(payload)
        validate_embedded_bundle(bundle)
        if not bundle.manifest:
            raise ValueError("wasm bundle missing embedded plugin manifest")
        with tempfile.TemporaryDirectory() as tmp:
            write_wasm_bundle(tmp, bundle)
            return self.install_from_directory(
                tmp,
                granted_permissions=granted_permissions,
                signature_override=signature,
            )

    def enable(self, plugin_id: str) -> dict[str, Any]:
        self._require_runtime_enabled()
        with self._lock:
            record = self._require_plugin(plugin_id)
            self._validate_plugin_runtime(record)
            # Never re-bless a tampered tree. Reinstall is required to refresh
            # the integrity hash after on-disk changes.
            if record.tampered:
                raise PluginSecurityError(
                    "plugin tree was tampered. Reinstall the plugin to enable it",
                )
            current_hash = compute_dir_integrity_hash(record.install_path)
            if record.integrity_hash and current_hash != record.integrity_hash:
                record.enabled = False
                record.tampered = True
                record.auto_disabled_reason = INTEGRITY_TAMPER_MESSAGE
                self._write_plugin_state(
                    plugin_id,
                    False,
                    INTEGRITY_TAMPER_MESSAGE,
                    integrity_hash=record.integrity_hash,
                    tampered=True,
                )
                raise PluginSecurityError(
                    "plugin tree was tampered. Reinstall the plugin to enable it",
                )
            if not record.integrity_hash:
                record.integrity_hash = current_hash
            record.tampered = False
            record.enabled = True
            record.auto_disabled_reason = None
            record.error_count = 0
            record.last_error_at = 0.0
            self._write_plugin_state(
                plugin_id,
                True,
                None,
                integrity_hash=record.integrity_hash,
                tampered=False,
            )
            if self._backend_type(record) == "python":
                try:
                    self._python_runtime.activate(
                        record.id,
                        self._python_entry_path(record),
                        self._python_host(record),
                    )
                except Exception:
                    # Committing enabled=True before activate() would leave a
                    # phantom enabled plugin with no hooks registered.
                    record.enabled = False
                    self._write_plugin_state(
                        plugin_id,
                        False,
                        None,
                        integrity_hash=record.integrity_hash,
                        tampered=False,
                    )
                    raise
            self._register_plugin_hooks(record)
            return self._public_plugin_view(record)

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
            with sqlite3.connect(self.state_db_path) as conn:
                conn.execute(
                    "DELETE FROM plugin_state WHERE plugin_id = ?",
                    (plugin_id,),
                )
                conn.execute(
                    "DELETE FROM plugin_storage WHERE plugin_id = ?",
                    (plugin_id,),
                )
                conn.commit()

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
                return True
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

    def storage_get(self, plugin_id: str, key: str) -> str | None:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        if not isinstance(key, str) or not key or len(key) > 256:
            raise ValueError("storage key must be 1-256 chars")
        with sqlite3.connect(self.state_db_path) as conn:
            row = conn.execute(
                "SELECT storage_value FROM plugin_storage WHERE plugin_id = ? AND storage_key = ?",
                (plugin_id, key),
            ).fetchone()
        return row[0] if row else None

    def storage_set(self, plugin_id: str, key: str, value: str) -> None:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        if not isinstance(key, str) or len(key) > 256 or not key:
            raise ValueError("storage key must be 1-256 chars")
        if (
            not isinstance(value, str)
            or len(value.encode("utf-8", errors="replace")) > 256 * 1024
        ):
            raise ValueError("storage value exceeds 256 KiB")
        with sqlite3.connect(self.state_db_path) as conn:
            conn.execute(
                """
        INSERT INTO plugin_storage (plugin_id, storage_key, storage_value)
        VALUES (?, ?, ?)
        ON CONFLICT(plugin_id, storage_key) DO UPDATE SET storage_value = excluded.storage_value
        """,
                (plugin_id, key, value),
            )
            conn.commit()

    def storage_delete(self, plugin_id: str, key: str) -> bool:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        if not isinstance(key, str) or not key or len(key) > 256:
            raise ValueError("storage key must be 1-256 chars")
        with sqlite3.connect(self.state_db_path) as conn:
            cursor = conn.execute(
                "DELETE FROM plugin_storage WHERE plugin_id = ? AND storage_key = ?",
                (plugin_id, key),
            )
            conn.commit()
        return cursor.rowcount > 0

    def storage_list(self, plugin_id: str, limit: int = 500) -> list[str]:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        limit = max(1, min(int(limit or 500), 1000))
        with sqlite3.connect(self.state_db_path) as conn:
            rows = conn.execute(
                "SELECT storage_key FROM plugin_storage WHERE plugin_id = ? ORDER BY storage_key LIMIT ?",
                (plugin_id, limit),
            ).fetchall()
        return [row[0] for row in rows]

    def storage_clear(self, plugin_id: str) -> int:
        record = self._require_plugin(plugin_id)
        if not self._storage_allowed(record):
            raise PermissionError("storage permission not granted")
        with sqlite3.connect(self.state_db_path) as conn:
            cursor = conn.execute(
                "DELETE FROM plugin_storage WHERE plugin_id = ?",
                (plugin_id,),
            )
            conn.commit()
        return cursor.rowcount

    def network_fetch_allowed(self, plugin_id: str) -> bool:
        record = self._require_plugin(plugin_id)
        if not record.enabled:
            return False
        return self._network_fetch_allowed(record)

    def call_manager(
        self,
        plugin_id: str,
        capability: str,
        args: dict[str, Any],
    ) -> Any:
        record = self._require_plugin(plugin_id)
        if not record.enabled:
            raise PermissionError("plugin is disabled")
        if not self._permission_allowed(record, capability):
            raise PermissionError(f"capability not granted: {capability}")
        if capability == "destinationPath.read":
            return self._destination_path_read(args)
        if capability == "debugLog.read":
            return self._debug_log_read(args)
        if capability == "rnsLink.open":
            return self._rns_link_open(args)
        if capability == "rnsLink.identify":
            return self._rns_link_identify(args)
        if capability == "rnsLink.request":
            return self._rns_link_request(args)
        if capability == "rnsLink.send":
            return self._rns_link_send(args)
        if capability == "rnsLink.close":
            return self._rns_link_close(args)
        if capability == "status.read":
            return self._status_read(args)
        if capability == "contacts.read":
            return self._contacts_read(args)
        if capability == "nodes.read":
            return self._nodes_read(args)
        if capability == "conversations.list":
            return self._conversations_list(args)
        if capability == "messages.read":
            return self._messages_read(args)
        if capability == "message.send":
            return self._message_send(args)
        if capability == "telemetry.read":
            return self._telemetry_read(args)
        raise ValueError(f"unknown capability: {capability}")

    def _debug_log_read(self, args: dict[str, Any]) -> dict[str, Any]:
        """Read application debug logs with diagnostic redaction.

        Prefers the process-global in-memory handler, then the app's bound
        handler, then the on-disk debug_logs table.
        """
        from meshchatx.src.backend import persistent_log_handler as plh
        from meshchatx.src.backend.log_redaction import redact_diagnostic_text

        limit = max(1, min(int(args.get("limit") or 200), 500))
        search = args.get("search")
        level = args.get("level")
        module = args.get("module")

        handler = getattr(plh, "memory_log_handler", None)
        if handler is None and self.app is not None:
            handler = getattr(self.app, "memory_log_handler", None)

        if handler is not None:
            logs = handler.get_logs(
                limit=limit,
                search=search,
                level=level,
                module=module,
            )
            total = handler.get_total_count(
                search=search,
                level=level,
                module=module,
            )
        else:
            database = getattr(self.app, "database", None)
            if database is None or not hasattr(database, "debug_logs"):
                return {"logs": [], "total": 0, "limit": limit}
            logs = database.debug_logs.get_logs(
                limit=limit,
                search=search,
                level=level,
                module=module,
            )
            total = database.debug_logs.get_total_count(
                search=search,
                level=level,
                module=module,
            )

        redacted = []
        for entry in logs or []:
            if not isinstance(entry, dict):
                redacted.append(entry)
                continue
            copy = dict(entry)
            message = copy.get("message")
            if isinstance(message, str):
                copy["message"] = redact_diagnostic_text(message)
            redacted.append(copy)
        return {"logs": redacted, "total": total, "limit": limit}

    def _status_read(self, args: dict[str, Any]) -> dict[str, Any]:
        """Return a narrow, secret-free snapshot of application status."""
        from meshchatx.src.backend.privacy_mode import privacy_mode_enabled

        app = self.app
        counts: dict[str, int] = {}
        database = getattr(app, "database", None) if app is not None else None
        provider = getattr(database, "provider", None) if database is not None else None
        if provider is not None:
            for table in (
                "contacts",
                "announces",
                "lxmf_messages",
                "lxmf_telemetry",
            ):
                try:
                    row = provider.fetchone(f"SELECT COUNT(*) AS n FROM {table}")
                    counts[table] = int((row or {}).get("n") or 0)
                except Exception:
                    counts[table] = -1
        version = ""
        for attr in ("version", "app_version", "VERSION"):
            candidate = getattr(app, attr, None) if app is not None else None
            if candidate:
                version = str(candidate)
                break
        return ok_result(
            version=version,
            privacy_mode=privacy_mode_enabled(getattr(app, "config", None)),
            plugins_enabled=bool(getattr(app, "plugins_enabled", True)),
            counts=counts,
        )

    _CONTACT_READ_FIELDS = (
        "id",
        "name",
        "remote_identity_hash",
        "lxmf_address",
        "lxst_address",
        "created_at",
        "updated_at",
    )

    def _contacts_read(self, args: dict[str, Any]) -> dict[str, Any]:
        database = getattr(self.app, "database", None) if self.app else None
        contacts_dao = getattr(database, "contacts", None) if database else None
        if contacts_dao is None:
            raise RuntimeError("contacts store is not available")
        limit = max(1, min(int(args.get("limit") or 100), 500))
        try:
            offset = max(0, int(args.get("offset") or 0))
        except (TypeError, ValueError):
            offset = 0
        search = args.get("search")
        if search is not None and not isinstance(search, str):
            raise ValueError("search must be a string")
        rows = contacts_dao.get_contacts(
            search=search or None,
            limit=limit,
            offset=offset,
        )
        total = contacts_dao.get_contacts_count(search=search or None)
        contacts = [
            {key: row[key] for key in self._CONTACT_READ_FIELDS if key in row}
            for row in rows or []
            if isinstance(row, dict)
        ]
        return ok_result(
            contacts=contacts, total=int(total or 0), limit=limit, offset=offset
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

    def _nodes_read(self, args: dict[str, Any]) -> dict[str, Any]:
        database = getattr(self.app, "database", None) if self.app else None
        announces_dao = getattr(database, "announces", None) if database else None
        if announces_dao is None:
            raise RuntimeError("announces store is not available")
        limit = max(1, min(int(args.get("limit") or 200), 500))
        try:
            offset = max(0, int(args.get("offset") or 0))
        except (TypeError, ValueError):
            offset = 0
        aspect = args.get("aspect")
        if aspect is not None and not isinstance(aspect, str):
            raise ValueError("aspect must be a string")
        rows = announces_dao.get_announces(
            aspect=aspect or None,
            limit=limit,
            offset=offset,
        )
        nodes = [
            {key: row[key] for key in self._ANNOUNCE_READ_FIELDS if key in row}
            for row in rows or []
            if isinstance(row, dict)
        ]
        return ok_result(nodes=nodes, limit=limit, offset=offset)

    def _conversations_list(self, args: dict[str, Any]) -> dict[str, Any]:
        handler = getattr(self.app, "message_handler", None) if self.app else None
        if handler is None:
            raise RuntimeError("message handler is not available")
        limit = max(1, min(int(args.get("limit") or 100), 500))
        try:
            offset = max(0, int(args.get("offset") or 0))
        except (TypeError, ValueError):
            offset = 0
        search = args.get("search")
        if search is not None and not isinstance(search, str):
            raise ValueError("search must be a string")
        local_hash = self._local_lxmf_hash()
        rows = handler.get_conversations(
            local_hash,
            search=search or None,
            limit=limit,
            offset=offset,
        )
        conversations = [self._sanitize_conversation_row(row) for row in rows or []]
        return ok_result(
            conversations=conversations,
            limit=limit,
            offset=offset,
        )

    _CONVERSATION_READ_FIELDS = (
        "id",
        "hash",
        "peer_hash",
        "state",
        "progress",
        "is_incoming",
        "title",
        "timestamp",
        "is_spam",
        "reply_to_hash",
        "has_image",
        "has_audio",
        "has_files",
        "has_reaction",
        "has_telemetry",
        "has_attachments",
        "contact_name",
        "custom_display_name",
        "peer_app_data",
        "is_contact",
        "failed_count",
        "folder_id",
        "folder_name",
        "created_at",
        "updated_at",
    )

    @staticmethod
    def _sanitize_conversation_row(row: Any) -> dict[str, Any]:
        if not isinstance(row, dict):
            return {}
        return {
            key: row[key]
            for key in PluginManager._CONVERSATION_READ_FIELDS
            if key in row
        }

    def _messages_read(self, args: dict[str, Any]) -> dict[str, Any]:
        from meshchatx.src.backend.lxmf_utils import (
            convert_db_lxmf_message_to_dict,
        )

        handler = getattr(self.app, "message_handler", None) if self.app else None
        if handler is None:
            raise RuntimeError("message handler is not available")
        peer_hash = args.get("peer_hash") or args.get("destination_hash")
        if not isinstance(peer_hash, str) or not peer_hash:
            raise ValueError("peer_hash is required")
        limit = max(1, min(int(args.get("limit") or 50), 200))
        try:
            offset = max(0, int(args.get("offset") or 0))
        except (TypeError, ValueError):
            offset = 0
        local_hash = self._local_lxmf_hash()
        rows = handler.get_conversation_messages(
            local_hash,
            peer_hash,
            limit=limit,
            offset=offset,
        )
        messages = [
            convert_db_lxmf_message_to_dict(row, include_attachments=False)
            for row in rows or []
            if isinstance(row, dict)
        ]
        return ok_result(
            messages=messages,
            peer_hash=peer_hash,
            limit=limit,
            offset=offset,
        )

    _MESSAGE_SEND_MAX_CONTENT = 128 * 1024
    _HEX_HASH_RE = re.compile(r"^[0-9a-fA-F]{64}$")

    def _local_lxmf_hash(self) -> str:
        destination = getattr(self.app, "local_lxmf_destination", None)
        digest = getattr(destination, "hash", None)
        if digest is None:
            return ""
        return digest.hex() if isinstance(digest, (bytes, bytearray)) else str(digest)

    def _message_send(self, args: dict[str, Any]) -> dict[str, Any]:
        from meshchatx.src.backend.demo_mode import demo_mode_active

        if self.app is None:
            raise RuntimeError("app is not available")
        if demo_mode_active(self.app):
            raise PermissionError("message sending is disabled in demo mode")
        send_message = getattr(self.app, "send_message", None)
        if send_message is None:
            raise RuntimeError("send_message is not available")
        destination_hash = args.get("destination_hash")
        if not isinstance(destination_hash, str) or not self._HEX_HASH_RE.match(
            destination_hash
        ):
            raise ValueError("destination_hash must be a 32-byte hex string")
        content = args.get("content")
        if isinstance(content, bytes):
            content = content.decode("utf-8", errors="replace")
        if not isinstance(content, str):
            raise ValueError("content must be a string")
        if (
            len(content.encode("utf-8", errors="replace"))
            > self._MESSAGE_SEND_MAX_CONTENT
        ):
            raise ValueError("content exceeds 128 KiB limit")
        title = args.get("title") or ""
        if not isinstance(title, str):
            raise ValueError("title must be a string")
        if len(title) > 500:
            raise ValueError("title exceeds 500 characters")
        reply_to_hash = args.get("reply_to_hash")
        if reply_to_hash is not None and (
            not isinstance(reply_to_hash, str)
            or not self._HEX_HASH_RE.match(reply_to_hash)
        ):
            raise ValueError("reply_to_hash must be a 32-byte hex string")
        self._await_rns_link_coro(
            send_message(
                destination_hash=destination_hash,
                content=content,
                title=title,
                reply_to_hash=reply_to_hash,
            ),
        )
        return ok_result(destination_hash=destination_hash)

    _TELEMETRY_READ_FIELDS = (
        "destination_hash",
        "timestamp",
        "telemetry",
        "physical_link",
        "updated_at",
    )

    @staticmethod
    def _shape_telemetry_row(row: Any) -> dict[str, Any]:
        """Shape a raw lxmf_telemetry row like the telemetry HTTP routes.

        The stored ``data`` column is a packed BLOB; returning it raw would
        both leak the encoding and break JSON serialization, so it is
        unpacked through Telemeter and only whitelisted fields survive.
        """
        from meshchatx.src.backend.telemetry_utils import Telemeter

        if not isinstance(row, dict):
            return {}
        telemetry = None
        try:
            telemetry = Telemeter.from_packed(row.get("data"))
        except Exception:
            telemetry = None
        physical_link = row.get("physical_link")
        if isinstance(physical_link, str):
            try:
                physical_link = json.loads(physical_link)
            except (TypeError, ValueError):
                physical_link = None
        shaped = {
            "destination_hash": row.get("destination_hash"),
            "timestamp": row.get("timestamp"),
            "telemetry": telemetry,
            "physical_link": physical_link,
            "updated_at": row.get("updated_at"),
        }
        return {key: shaped[key] for key in PluginManager._TELEMETRY_READ_FIELDS}

    def _telemetry_read(self, args: dict[str, Any]) -> dict[str, Any]:
        database = getattr(self.app, "database", None) if self.app else None
        telemetry_dao = getattr(database, "telemetry", None) if database else None
        if telemetry_dao is None:
            raise RuntimeError("telemetry store is not available")
        destination_hash = args.get("destination_hash") or args.get("peer_hash")
        if destination_hash is not None and (
            not isinstance(destination_hash, str) or not destination_hash
        ):
            raise ValueError("destination_hash must be a string")
        if destination_hash:
            limit = max(1, min(int(args.get("limit") or 50), 200))
            try:
                offset = max(0, int(args.get("offset") or 0))
            except (TypeError, ValueError):
                offset = 0
            rows = telemetry_dao.get_telemetry_history(
                destination_hash,
                limit=limit,
                offset=offset,
            )
            return ok_result(
                telemetry=[self._shape_telemetry_row(row) for row in rows or []],
                destination_hash=destination_hash,
                limit=limit,
                offset=offset,
            )
        limit = max(1, min(int(args.get("limit") or 200), 500))
        rows = telemetry_dao.get_all_latest_telemetry()
        telemetry = [self._shape_telemetry_row(row) for row in rows or []]
        return ok_result(
            telemetry=telemetry[:limit],
            total=len(telemetry),
            limit=limit,
        )

    def _require_rns_link_manager(self):
        if not self.app:
            raise RuntimeError("app is not available")
        manager = getattr(self.app, "rns_link_manager", None)
        if manager is None:
            raise RuntimeError("rns_link_manager is not available")
        return manager

    @staticmethod
    def _parse_rns_link_args(args: dict[str, Any]) -> tuple[bytes, str]:
        dest_hex = args.get("destination_hash")
        aspect = args.get("aspect")
        if not isinstance(dest_hex, str) or not dest_hex:
            raise ValueError("destination_hash is required")
        if not isinstance(aspect, str) or not aspect:
            raise ValueError("aspect is required")
        try:
            return bytes.fromhex(dest_hex), aspect
        except ValueError as exc:
            raise ValueError("invalid destination_hash") from exc

    def _await_rns_link_coro(self, coro, *, timeout: float = 45.0):
        import asyncio

        from meshchatx.src.backend.async_utils import AsyncUtils

        loop = AsyncUtils.main_loop
        if loop is not None and loop.is_running():
            return asyncio.run_coroutine_threadsafe(coro, loop).result(timeout=timeout)
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            return asyncio.run(coro)
        raise RuntimeError("event loop is not available")

    def _rns_link_open(self, args: dict[str, Any]) -> dict[str, Any]:
        dest_hash, aspect = self._parse_rns_link_args(args)
        manager = self._require_rns_link_manager()
        auto_identify = bool(args.get("auto_identify", False))
        link, identified, failure_reason = self._await_rns_link_coro(
            manager.open_link(
                dest_hash,
                aspect,
                auto_identify=auto_identify,
            ),
        )
        if link is None:
            return {
                "ok": False,
                "failure_reason": failure_reason or "unknown",
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            }
        return ok_result(
            identified=identified,
            destination_hash=dest_hash.hex(),
            aspect=aspect,
        )

    def _rns_link_identify(self, args: dict[str, Any]) -> dict[str, Any]:
        dest_hash, aspect = self._parse_rns_link_args(args)
        manager = self._require_rns_link_manager()
        ok, failure_reason = manager.identify(dest_hash, aspect)
        return {
            "ok": ok,
            "failure_reason": failure_reason,
            "destination_hash": dest_hash.hex(),
            "aspect": aspect,
        }

    def _rns_link_request(self, args: dict[str, Any]) -> dict[str, Any]:
        import base64

        dest_hash, aspect = self._parse_rns_link_args(args)
        path = args.get("path")
        if not isinstance(path, str) or not path:
            raise ValueError("path is required")
        manager = self._require_rns_link_manager()
        link, _identified, failure_reason = self._await_rns_link_coro(
            manager.open_link(dest_hash, aspect, auto_identify=False),
        )
        if link is None:
            return {
                "ok": False,
                "failure_reason": failure_reason or "unknown",
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            }

        data_b64 = args.get("data_b64")
        try:
            body_bytes = base64.b64decode(data_b64, validate=True) if data_b64 else None
        except Exception as exc:
            raise ValueError("invalid data_b64") from exc
        if body_bytes is None or len(body_bytes) == 0:
            link_request_data = None
        else:
            from RNS.vendor import umsgpack

            try:
                link_request_data = umsgpack.unpackb(body_bytes)
            except Exception as exc:
                raise ValueError(f"data_msgpack_decode_failed: {exc}") from exc

        timeout = args.get("timeout")
        if timeout is not None:
            try:
                timeout = float(timeout)
            except (TypeError, ValueError):
                timeout = None
            else:
                timeout = max(1.0, min(timeout, 120.0))
        done = threading.Event()
        result: dict[str, Any] = {
            "ok": False,
            "destination_hash": dest_hash.hex(),
            "aspect": aspect,
        }

        def on_response(request_receipt):
            raw = request_receipt.response
            from RNS.vendor import umsgpack

            try:
                if hasattr(raw, "read") and not isinstance(raw, (bytes, bytearray)):
                    raw_to_pack = raw.read()
                else:
                    raw_to_pack = raw
                result["body_b64"] = base64.b64encode(
                    umsgpack.packb(raw_to_pack),
                ).decode("ascii")
                result["ok"] = True
            except Exception as exc:
                result["failure_reason"] = f"response_encode_failed: {exc}"
            done.set()

        def on_failed(_receipt=None):
            result["failure_reason"] = "request_failed"
            done.set()

        def on_progress(_receipt):
            return

        try:
            manager.request(
                dest_hash,
                aspect,
                path,
                link_request_data,
                response_callback=on_response,
                failed_callback=on_failed,
                progress_callback=on_progress,
                timeout=timeout,
            )
        except Exception as exc:
            return {
                "ok": False,
                "failure_reason": f"request_dispatch_failed: {exc}",
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            }

        wait_timeout = float(timeout) if timeout is not None else 30.0
        if not done.wait(timeout=max(wait_timeout, 1.0) + 5.0):
            result["failure_reason"] = "request_timeout"
        return result

    def _rns_link_send(self, args: dict[str, Any]) -> dict[str, Any]:
        import base64

        dest_hash, aspect = self._parse_rns_link_args(args)
        manager = self._require_rns_link_manager()
        payload_b64 = args.get("payload_b64", "")
        try:
            payload = (
                base64.b64decode(payload_b64, validate=True) if payload_b64 else b""
            )
        except Exception as exc:
            raise ValueError("invalid payload_b64") from exc
        ok, failure_reason = manager.send_packet(dest_hash, aspect, payload)
        return {
            "ok": ok,
            "failure_reason": failure_reason,
            "destination_hash": dest_hash.hex(),
            "aspect": aspect,
        }

    def _rns_link_close(self, args: dict[str, Any]) -> dict[str, Any]:
        dest_hash, aspect = self._parse_rns_link_args(args)
        manager = self._require_rns_link_manager()
        ok = manager.close(dest_hash, aspect)
        return {
            "ok": ok,
            "failure_reason": None if ok else "no_active_link",
            "destination_hash": dest_hash.hex(),
            "aspect": aspect,
        }

    def on_rns_link_event(self, payload: dict[str, Any]) -> None:
        if not self._plugins_runtime_enabled():
            return
        event_payload = {
            "event": payload.get("event"),
            "destination_hash": payload.get("destination_hash"),
            "aspect": payload.get("aspect"),
            "payload_b64": payload.get("payload_b64"),
        }
        for record in list(self._plugins.values()):
            if record.enabled and self._hook_allowed(record, "rns.link.event"):
                self.dispatch_hook(record.id, "rns.link.event", event_payload)

    def _destination_path_read(self, args: dict[str, Any]) -> dict[str, Any]:
        if not self.app or not getattr(self.app, "reticulum", None):
            return {"paths": [], "total": 0, "responsive": 0, "unresponsive": 0}
        search = args.get("search")
        try:
            limit = int(args.get("limit") or 200)
        except (TypeError, ValueError):
            limit = 200
        limit = max(1, min(limit, 1000))
        handler = getattr(self.app, "rnpath_handler", None)
        if handler:
            result = handler.get_path_table(
                search=str(search).strip() if search else None,
                limit=limit,
            )
            paths = [
                {
                    "destination_hash": entry["hash"],
                    "hops": entry["hops"],
                    "via": entry.get("via"),
                    "interface": entry.get("interface"),
                    "state": entry.get("state"),
                    "timestamp": entry.get("timestamp"),
                }
                for entry in result.get("table", [])
            ]
            return {
                "paths": paths,
                "total": result.get("total", len(paths)),
                "responsive": result.get("responsive", 0),
                "unresponsive": result.get("unresponsive", 0),
            }
        destination_hash = args.get("destination_hash")
        paths: list[dict[str, Any]] = []
        reticulum = self.app.reticulum
        if destination_hash:
            hashes = [destination_hash]
        else:
            hashes = []
            try:
                table = reticulum.get_path_table()
                hashes = [
                    entry.get("destination_hash")
                    for entry in table
                    if entry.get("destination_hash")
                ]
            except Exception:
                hashes = []
        hops_to = None
        try:
            import RNS

            hops_to = getattr(RNS.Transport, "hops_to", None)
        except Exception:
            hops_to = None
        for item in hashes:
            if not item:
                continue
            try:
                raw = bytes.fromhex(item) if isinstance(item, str) else item
                hops = hops_to(raw) if hops_to is not None else None
                paths.append({"destination_hash": item, "hops": hops})
            except Exception:
                paths.append({"destination_hash": item, "hops": None})
        return {
            "paths": paths,
            "total": len(paths),
            "responsive": 0,
            "unresponsive": 0,
        }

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
        for record in list(self._plugins.values()):
            if record.enabled and self._hook_allowed(record, "announce.received"):
                self.dispatch_hook(record.id, "announce.received", payload)

    def restore_enabled_hooks(self) -> None:
        """Re-register shared hooks for plugins enabled across restarts.

        _load_installed_plugins restores enabled state from disk but does
        not run the enable() path, so announce handlers must be attached
        again once the app and RNS.Transport are up.
        """
        for record in list(self._plugins.values()):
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

    @staticmethod
    def _chmod_path(path: str, mode: int) -> None:
        try:
            os.chmod(path, mode)
        except OSError:
            pass

    @staticmethod
    def _strip_install_tree_bytecode(tree_root: str) -> None:
        """Remove shipped bytecode from an install tree.

        .pyc/.pyo/__pycache__ cannot be hidden behind the integrity hash
        (the dir hash skips those names), so none may ship in the tree.
        """
        for dirpath, dirnames, filenames in os.walk(tree_root):
            for name in list(dirnames):
                if name == "__pycache__":
                    shutil.rmtree(os.path.join(dirpath, name), ignore_errors=True)
                    dirnames.remove(name)
            for name in filenames:
                if name.endswith((".pyc", ".pyo")):
                    try:
                        os.remove(os.path.join(dirpath, name))
                    except OSError:
                        pass

    def _normalize_install_tree_permissions(self, root: str) -> None:
        """Make installed trees deletable on Android/AssetFinder upgrades."""
        for dirpath, dirnames, filenames in os.walk(root):
            self._chmod_path(dirpath, 0o750)
            for name in dirnames:
                self._chmod_path(os.path.join(dirpath, name), 0o750)
            for name in filenames:
                self._chmod_path(os.path.join(dirpath, name), 0o644)

    def _remove_install_tree(self, target_dir: str) -> None:
        """Remove an install tree, fixing read-only modes copied from APK assets."""

        def _onerror(func, path, _exc_info):
            self._chmod_path(path, 0o700 if os.path.isdir(path) else 0o600)
            parent = os.path.dirname(path)
            if parent:
                self._chmod_path(parent, 0o700)
            func(path)

        if not os.path.exists(target_dir):
            return
        self._normalize_install_tree_permissions(target_dir)
        shutil.rmtree(target_dir, onerror=_onerror)

    def _bundled_needs_reinstall(
        self,
        source_dir: str,
        manifest: dict[str, Any],
    ) -> bool:
        plugin_id = manifest.get("id")
        if not isinstance(plugin_id, str) or not plugin_id:
            return False
        existing = self._plugins.get(plugin_id)
        if existing is None:
            return True
        if self._backend_type(
            existing
        ) == "python" and not granted_allows_python_backend(
            existing.granted_permissions
        ):
            return True
        if existing.tampered:
            return True
        if existing.version != manifest.get("version"):
            return True
        target_dir = os.path.join(self.installed_dir, plugin_id)
        if not os.path.isdir(target_dir):
            return True
        try:
            bundled_hash = compute_dir_integrity_hash(source_dir)
        except Exception:
            return True
        if existing.integrity_hash and existing.integrity_hash != bundled_hash:
            return True
        if not existing.integrity_hash:
            try:
                installed_hash = compute_dir_integrity_hash(target_dir)
            except Exception:
                return True
            return installed_hash != bundled_hash
        return False

    def install_bundled_examples(self) -> None:
        if not self._plugins_runtime_enabled():
            return
        obsolete = "com.meshchatx.mesh-observatory"
        if obsolete in self._plugins:
            try:
                self.remove(obsolete)
            except Exception:
                pass
        bundled_root = os.path.join(os.path.dirname(__file__), "data", "plugins")
        if not os.path.isdir(bundled_root):
            return
        for name in sorted(os.listdir(bundled_root)):
            source = os.path.join(bundled_root, name)
            if not os.path.isdir(source):
                continue
            manifest_path = os.path.join(source, "plugin.json")
            if not os.path.isfile(manifest_path):
                continue
            try:
                with open(manifest_path, encoding="utf-8") as handle:
                    manifest = json.load(handle)
            except Exception as exc:
                print(
                    f"Bundled plugin manifest read failed for {name}: {exc}",
                    flush=True,
                )
                continue
            if not isinstance(manifest, dict):
                continue
            if not self._bundled_needs_reinstall(source, manifest):
                continue
            try:
                self.install_from_directory(
                    source,
                    granted_permissions=declared_permission_ids(manifest),
                )
            except Exception as exc:
                print(
                    f"Bundled plugin sync failed for {manifest.get('id', name)}: {exc}",
                    flush=True,
                )
