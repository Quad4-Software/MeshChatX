# SPDX-License-Identifier: 0BSD AND MIT

import sys

from meshchatx.src.backend.demo_mode import (
    auth_bypass_from_env,
)
from meshchatx.src.env_utils import env_bool


class ReticulumMeshChatContextPropertiesMixin:
    def web_audio_required(self) -> bool:
        """True when LXST host audio is unusable and the browser bridge is mandatory.

        Chaquopy Android has no usable LXST LineSource path. Docker/Alpine images
        typically lack PulseAudio. Do not key this off --headless alone: frozen
        desktop shell also uses headless (no auto browser) while still having host audio.

        MESHCHAT_FORCE_WEB_AUDIO=1 forces the bridge for debugging or custom hosts.
        """
        # Tests patch this name on meshchatx.meshchat.
        import meshchatx.meshchat as meshchat_mod

        if meshchat_mod._is_chaquopy_android():
            return True
        if env_bool("MESHCHAT_FORCE_WEB_AUDIO"):
            return True
        cached = getattr(self, "_host_audio_unavailable_cached", None)
        if cached is not None:
            return cached
        unavailable = self._probe_host_audio_unavailable()
        self._host_audio_unavailable_cached = unavailable
        return unavailable

    @staticmethod
    def _probe_host_audio_unavailable() -> bool:
        """Return True when LXST cannot open a host capture device."""
        # Tests patch this name on meshchatx.meshchat.
        import meshchatx.meshchat as meshchat_mod

        if sys.platform == "linux" and not meshchat_mod._linux_pulse_server_present():
            return True
        try:
            from LXST.Sources import Backend

            if Backend is None:
                return True
            Backend()
            return False
        except Exception:
            return True

    # Proxy properties for backward compatibility
    @property
    def identity(self):
        return self.current_context.identity if self.current_context else None

    @identity.setter
    def identity(self, value):
        if self.current_context:
            self.current_context.identity = value

    @property
    def database(self):
        return self.current_context.database if self.current_context else None

    @database.setter
    def database(self, value):
        if self.current_context:
            self.current_context.database = value

    @property
    def db(self):
        return self.database

    @db.setter
    def db(self, value):
        self.database = value

    @property
    def config(self):
        return self.current_context.config if self.current_context else None

    @config.setter
    def config(self, value):
        if self.current_context:
            self.current_context.config = value

    @property
    def message_handler(self):
        return self.current_context.message_handler if self.current_context else None

    @message_handler.setter
    def message_handler(self, value):
        if self.current_context:
            self.current_context.message_handler = value

    @property
    def announce_manager(self):
        return self.current_context.announce_manager if self.current_context else None

    @announce_manager.setter
    def announce_manager(self, value):
        if self.current_context:
            self.current_context.announce_manager = value

    @property
    def archiver_manager(self):
        return self.current_context.archiver_manager if self.current_context else None

    @archiver_manager.setter
    def archiver_manager(self, value):
        if self.current_context:
            self.current_context.archiver_manager = value

    @property
    def map_manager(self):
        return self.current_context.map_manager if self.current_context else None

    @map_manager.setter
    def map_manager(self, value):
        if self.current_context:
            self.current_context.map_manager = value

    @property
    def map_overlay_manager(self):
        return (
            self.current_context.map_overlay_manager if self.current_context else None
        )

    @map_overlay_manager.setter
    def map_overlay_manager(self, value):
        if self.current_context:
            self.current_context.map_overlay_manager = value

    @property
    def map_data_manager(self):
        return self.current_context.map_data_manager if self.current_context else None

    @map_data_manager.setter
    def map_data_manager(self, value):
        if self.current_context:
            self.current_context.map_data_manager = value

    @property
    def docs_manager(self):
        return self.current_context.docs_manager if self.current_context else None

    @docs_manager.setter
    def docs_manager(self, value):
        if self.current_context:
            self.current_context.docs_manager = value

    @property
    def repository_server_manager(self):
        return (
            self.current_context.repository_server_manager
            if self.current_context
            else None
        )

    @repository_server_manager.setter
    def repository_server_manager(self, value):
        if self.current_context:
            self.current_context.repository_server_manager = value

    @property
    def nomadnet_manager(self):
        return self.current_context.nomadnet_manager if self.current_context else None

    @nomadnet_manager.setter
    def nomadnet_manager(self, value):
        if self.current_context:
            self.current_context.nomadnet_manager = value

    @property
    def message_router(self):
        return self.current_context.message_router if self.current_context else None

    @message_router.setter
    def message_router(self, value):
        if self.current_context:
            self.current_context.message_router = value

    @property
    def telephone_manager(self):
        return self.current_context.telephone_manager if self.current_context else None

    @telephone_manager.setter
    def telephone_manager(self, value):
        if self.current_context:
            self.current_context.telephone_manager = value

    @property
    def voicemail_manager(self):
        return self.current_context.voicemail_manager if self.current_context else None

    @voicemail_manager.setter
    def voicemail_manager(self, value):
        if self.current_context:
            self.current_context.voicemail_manager = value

    @property
    def ringtone_manager(self):
        return self.current_context.ringtone_manager if self.current_context else None

    @ringtone_manager.setter
    def ringtone_manager(self, value):
        if self.current_context:
            self.current_context.ringtone_manager = value

    @property
    def notification_sound_manager(self):
        return (
            self.current_context.notification_sound_manager
            if self.current_context
            else None
        )

    @notification_sound_manager.setter
    def notification_sound_manager(self, value):
        if self.current_context:
            self.current_context.notification_sound_manager = value

    @property
    def rncp_handler(self):
        return self.current_context.rncp_handler if self.current_context else None

    @rncp_handler.setter
    def rncp_handler(self, value):
        if self.current_context:
            self.current_context.rncp_handler = value

    @property
    def rns_filesync_handler(self):
        return (
            self.current_context.rns_filesync_handler if self.current_context else None
        )

    @rns_filesync_handler.setter
    def rns_filesync_handler(self, value):
        if self.current_context:
            self.current_context.rns_filesync_handler = value

    @property
    def rnsh_manager(self):
        return self.current_context.rnsh_manager if self.current_context else None

    @rnsh_manager.setter
    def rnsh_manager(self, value):
        if self.current_context:
            self.current_context.rnsh_manager = value

    @property
    def rnx_manager(self):
        return self.current_context.rnx_manager if self.current_context else None

    @rnx_manager.setter
    def rnx_manager(self, value):
        if self.current_context:
            self.current_context.rnx_manager = value

    @property
    def rnstatus_handler(self):
        return self.current_context.rnstatus_handler if self.current_context else None

    @rnstatus_handler.setter
    def rnstatus_handler(self, value):
        if self.current_context:
            self.current_context.rnstatus_handler = value

    @property
    def rnpath_handler(self):
        return self.current_context.rnpath_handler if self.current_context else None

    @rnpath_handler.setter
    def rnpath_handler(self, value):
        if self.current_context:
            self.current_context.rnpath_handler = value

    @property
    def rnpath_trace_handler(self):
        return (
            self.current_context.rnpath_trace_handler if self.current_context else None
        )

    @rnpath_trace_handler.setter
    def rnpath_trace_handler(self, value):
        if self.current_context:
            self.current_context.rnpath_trace_handler = value

    @property
    def rnprobe_handler(self):
        return self.current_context.rnprobe_handler if self.current_context else None

    @rnprobe_handler.setter
    def rnprobe_handler(self, value):
        if self.current_context:
            self.current_context.rnprobe_handler = value

    @property
    def bot_handler(self):
        return self.current_context.bot_handler if self.current_context else None

    @bot_handler.setter
    def bot_handler(self, value):
        if self.current_context:
            self.current_context.bot_handler = value

    @property
    def forwarding_manager(self):
        return self.current_context.forwarding_manager if self.current_context else None

    @forwarding_manager.setter
    def forwarding_manager(self, value):
        if self.current_context:
            self.current_context.forwarding_manager = value

    @property
    def rrc_manager(self):
        return self.current_context.rrc_manager if self.current_context else None

    @rrc_manager.setter
    def rrc_manager(self, value):
        if self.current_context:
            self.current_context.rrc_manager = value

    @property
    def rrc_server_manager(self):
        return self.current_context.rrc_server_manager if self.current_context else None

    @rrc_server_manager.setter
    def rrc_server_manager(self, value):
        if self.current_context:
            self.current_context.rrc_server_manager = value

    @property
    def community_interfaces_manager(self):
        return (
            self.current_context.community_interfaces_manager
            if self.current_context
            else None
        )

    @community_interfaces_manager.setter
    def community_interfaces_manager(self, value):
        if self.current_context:
            self.current_context.community_interfaces_manager = value

    @property
    def local_lxmf_destination(self):
        return (
            self.current_context.local_lxmf_destination
            if self.current_context
            else None
        )

    @local_lxmf_destination.setter
    def local_lxmf_destination(self, value):
        if self.current_context:
            self.current_context.local_lxmf_destination = value

    @property
    def auth_enabled(self):
        if auth_bypass_from_env():
            return False
        # --auth / MESHCHAT_AUTH=true is a startup decision and must survive
        # the config database defaulting auth_enabled to False once deferred
        # setup finishes loading it.
        if bool(getattr(self, "auth_enabled_initial", False)):
            return True
        if self.config:
            return self.config.auth_enabled.get() or self._oidc_ready()
        return self._oidc_ready()

    def _oidc_settings(self):
        from meshchatx.src.backend.oidc import load_oidc_settings

        return load_oidc_settings(self.config)

    def _oidc_ready(self) -> bool:
        from meshchatx.src.backend.oidc import oidc_ready

        return oidc_ready(self._oidc_settings())

    @property
    def storage_path(self):
        return (
            self.current_context.storage_path
            if self.current_context
            else self.storage_dir
        )

    @storage_path.setter
    def storage_path(self, value):
        if self.current_context:
            self.current_context.storage_path = value
