# SPDX-License-Identifier: 0BSD

import LXMF

from meshchatx.src.backend.lxmf_message_fields import (
    LxmfAudioField,
    LxmfFileAttachmentsField,
    LxmfImageField,
)
from meshchatx.src.backend.meshchat_app_collaborator import get_lxmf_delivery
from meshchatx.src.backend.meshchat_lxmf_send_collaborator import LxmfSend

TELEMETRY_STREAM_ENTRY_CAP = 64
MAX_INBOUND_LXMF_CONTENT_CHARS = 1 * 1024 * 1024


class ReticulumMeshChatLxmfSendMixin:
    async def send_message(
        self,
        destination_hash: str,
        content: str,
        image_field: LxmfImageField | None = None,
        audio_field: LxmfAudioField | None = None,
        file_attachments_field: LxmfFileAttachmentsField | None = None,
        telemetry_data: bytes | None = None,
        commands: list | None = None,
        delivery_method: str | None = None,
        title: str = "",
        sender_identity_hash: str | None = None,
        reply_to_hash: str | None = None,
        reply_quoted_content: str | None = None,
        reaction_to_hash: str | None = None,
        reaction_emoji: str | None = None,
        app_extensions: dict | None = None,
        no_display: bool = False,
        timestamp: float | None = None,
        context=None,
    ) -> LXMF.LXMessage:
        collab = get_lxmf_delivery(self)
        return await LxmfSend.send_message(
            collab,
            destination_hash,
            content,
            image_field,
            audio_field,
            file_attachments_field,
            telemetry_data,
            commands,
            delivery_method,
            title,
            sender_identity_hash,
            reply_to_hash,
            reply_quoted_content,
            reaction_to_hash,
            reaction_emoji,
            app_extensions,
            no_display,
            timestamp,
            context,
        )

    def on_lxmf_delivery(self, lxmf_message: LXMF.LXMessage, context=None):
        collab = get_lxmf_delivery(self)
        return LxmfSend.on_lxmf_delivery(collab, lxmf_message, context)
