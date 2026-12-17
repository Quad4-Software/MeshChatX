# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import json
import os
import shutil
from typing import Any

from meshchatx.src.backend.plugin_guard import (
    PluginSecurityError,
    reject_symlinks_in_tree,
    safe_extract_zip,
    validate_zip_bytes,
)
from meshchatx.src.backend.plugin_integrity import (
    INTEGRITY_TAMPER_MESSAGE,
    compute_dir_integrity_hash,
)
from meshchatx.src.backend.plugin_permissions import (
    collect_network_endpoints,
    declared_permission_ids,
    granted_allows_python_backend,
    normalize_granted_permissions,
    normalize_network_mode,
    requires_network_fetch,
)
from meshchatx.src.backend.plugin_record import PluginRecord
from meshchatx.src.backend.plugin_security_scan import assess_plugin
from meshchatx.src.backend.plugin_signature import (
    enrich_signature_with_trust,
    require_valid_signature,
    verify_dir_signature,
    verify_wasm_signature,
    verify_zip_signature,
)
from meshchatx.src.backend.plugin_wasm_bundle import (
    is_wasm_bytes,
    parse_wasm_bundle,
    validate_embedded_bundle,
    write_wasm_bundle,
)
from meshchatx.src.json_store import load_json_required


class PluginManagerInstallMixin:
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
