# SPDX-License-Identifier: 0BSD AND MIT


class ReticulumMeshChatAuthSessionMixin:
    def _current_auth_session_epoch(self) -> int:
        try:
            return int(self.config.auth_session_epoch.get() or 0)
        except Exception:
            return 0

    def _bump_auth_session_epoch(self) -> None:
        """Invalidate every outstanding authenticated session cookie."""
        try:
            self.config.auth_session_epoch.set(self._current_auth_session_epoch() + 1)
        except Exception:
            pass

    def _auth_session_epoch_valid(self, session) -> bool:
        return session.get("session_epoch") == self._current_auth_session_epoch()
