# SPDX-License-Identifier: 0BSD AND MIT

import contextlib

from meshchatx.src.backend.meshchat_app_collaborator import (
    AppBoundCollaborator,
    get_collaborator,
)
from meshchatx.src.backend.meshchat_utils import normalize_identity_storage_hash


class IdentityAdmin(AppBoundCollaborator):
    def backup_identity(self):
        return self.identity_manager.backup_identity(self.identity)

    def backup_identity_base32(self) -> str:
        return self.identity_manager.backup_identity_base32(self.identity)

    def list_identities(self):
        return self.identity_manager.list_identities(
            self.identity.hash.hex()
            if hasattr(self, "identity") and self.identity
            else None,
        )

    def create_identity(self, display_name=None):
        stamp_value = 0.0
        try:
            ctx = self.current_context
            if ctx is not None and getattr(ctx, "config", None) is not None:
                stamp_value = ctx.config.rns_identity_stamp_value.get() or 0.0
        except Exception:
            stamp_value = 0.0
        return self.identity_manager.create_identity(
            display_name,
            stamp_value=stamp_value,
        )

    def _evict_cached_identity_context(self, identity_hash: str) -> None:
        canonical = normalize_identity_storage_hash(identity_hash)
        if not canonical:
            return
        ctx = self.contexts.pop(canonical, None)
        if ctx is not None:
            with contextlib.suppress(Exception):
                ctx.teardown()
        self._propagation_sync_metrics.pop(canonical, None)
        self._drop_auto_resend_locks(canonical)

    def delete_identity(self, identity_hash):
        current_hash = (
            self.identity.hash.hex()
            if hasattr(self, "identity") and self.identity
            else None
        )
        # Tear down the live context before removing its storage so
        # background threads and the LXMF router stop touching on-disk
        # state first. Skip eviction when the delete will be refused
        # (invalid hash or the active identity) so a rejected request
        # cannot kill a live context.
        canonical = normalize_identity_storage_hash(identity_hash)
        current_canonical = normalize_identity_storage_hash(current_hash or "")
        if canonical and canonical != current_canonical:
            # A cached (non-active) context gets evicted and torn down before
            # its storage is removed.
            ctx = self.contexts.get(canonical)
            if ctx is not None:
                self._evict_cached_identity_context(identity_hash)
                # Eviction pops and tears down the context; if teardown
                # failed to stop it, refuse to delete storage it may still
                # be writing to.
                if getattr(ctx, "running", False):
                    msg = f"Identity {identity_hash} context still running"
                    raise ValueError(msg)
        return self.identity_manager.delete_identity(identity_hash, current_hash)

    def restore_identity_from_bytes(
        self,
        identity_bytes: bytes,
        display_name: str | None = None,
    ):
        return self.identity_manager.restore_identity_from_bytes(
            identity_bytes,
            display_name=display_name,
        )

    def restore_identity_from_base32(
        self,
        base32_value: str,
        display_name: str | None = None,
    ):
        return self.identity_manager.restore_identity_from_base32(
            base32_value,
            display_name=display_name,
        )

    def update_identity_metadata_cache(self):
        if not hasattr(self, "identity") or not self.identity:
            return

        identity_hash = self.identity.hash.hex()
        metadata = {
            "display_name": self.config.display_name.get(),
            "icon_name": self.config.lxmf_user_icon_name.get(),
            "icon_foreground_colour": self.config.lxmf_user_icon_foreground_colour.get(),
            "icon_background_colour": self.config.lxmf_user_icon_background_colour.get(),
            "lxmf_address": self.config.lxmf_address_hash.get(),
            "lxst_address": self.config.lxst_address_hash.get(),
        }
        self.identity_manager.update_metadata_cache(identity_hash, metadata)

    def _run_startup_auto_recovery(self):
        try:
            self.database.initialize()
            print("Attempting SQLite auto recovery on startup...")
            actions = []
            actions.append(
                {
                    "step": "wal_checkpoint",
                    "result": self.database.provider.checkpoint(),
                },
            )
            actions.append(
                {
                    "step": "integrity_check",
                    "result": self.database.provider.integrity_check(),
                },
            )
            self.database.provider.vacuum()
            self.database._tune_sqlite_pragmas()
            actions.append(
                {
                    "step": "quick_check_after",
                    "result": self.database.provider.quick_check(),
                },
            )
            print(f"Auto recovery completed: {actions}")
        finally:
            try:
                self.database.close_all()
            except Exception as e:
                print(f"Failed to close database during recovery: {e}")


class ReticulumMeshChatIdentityAdminMixin:
    def backup_identity(self):
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin.backup_identity(collab)

    def backup_identity_base32(self) -> str:
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin.backup_identity_base32(collab)

    def list_identities(self):
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin.list_identities(collab)

    def create_identity(self, display_name=None):
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin.create_identity(collab, display_name)

    def _evict_cached_identity_context(self, identity_hash: str) -> None:
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin._evict_cached_identity_context(collab, identity_hash)

    def delete_identity(self, identity_hash):
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin.delete_identity(collab, identity_hash)

    def restore_identity_from_bytes(
        self, identity_bytes: bytes, display_name: str | None = None
    ):
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin.restore_identity_from_bytes(
            collab, identity_bytes, display_name
        )

    def restore_identity_from_base32(
        self, base32_value: str, display_name: str | None = None
    ):
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin.restore_identity_from_base32(
            collab, base32_value, display_name
        )

    def update_identity_metadata_cache(self):
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin.update_identity_metadata_cache(collab)

    def _run_startup_auto_recovery(self):
        collab = get_collaborator(self, "identity_admin", IdentityAdmin)
        return IdentityAdmin._run_startup_auto_recovery(collab)
