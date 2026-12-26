# SPDX-License-Identifier: 0BSD

from __future__ import annotations

import base64
import binascii
import threading
import time

from meshchatx.src.backend.lxmf_message_fields import (
    LxmfAudioField,
    LxmfFileAttachment,
    LxmfFileAttachmentsField,
    LxmfImageField,
)
from meshchatx.src.backend.sticker_utils import detect_image_format_from_magic
from meshchatx.src.backend.telemetry_utils import Telemeter

_HEX_HASH_MIN_LEN = 32
_HEX_HASH_MAX_LEN = 64


def parse_hex_hash(value, *, lengths=None):
    """Return a lowercase hex hash, or None when the value is unusable.

    Rejects non-strings, NUL bytes, odd lengths, and values outside the
    allowed length set. Default lengths cover RNS destination hashes (32)
    and LXMF message hashes (64).
    """
    if not isinstance(value, str):
        return None
    text = value.strip().lower()
    if not text or "\x00" in text:
        return None
    allowed = (32, 64) if lengths is None else tuple(lengths)
    if len(text) not in allowed:
        return None
    if len(text) < _HEX_HASH_MIN_LEN or len(text) > _HEX_HASH_MAX_LEN:
        return None
    try:
        bytes.fromhex(text)
    except ValueError:
        return None
    return text


# Attachment bytes are content-addressed by message hash and never change, so
# clients may keep them forever. "private" because they sit behind auth.
LXMF_ATTACHMENT_CACHE_HEADERS = {
    "Cache-Control": "private, max-age=31536000, immutable",
}

# A manual propagation sync can force path discovery and a fresh link to the
# same node. Keep repeat clicks bounded even when the operator or a client
# retries aggressively; automatic sync policy has its own interval.
MANUAL_PROPAGATION_SYNC_COOLDOWN_SECONDS = 300.0
_MANUAL_PROPAGATION_SYNC_MAX_ENTRIES = 512
_manual_propagation_sync_lock = threading.Lock()
_manual_propagation_sync_last_at: dict[bytes, float] = {}


def reset_manual_propagation_sync_cooldown_for_tests() -> None:
    with _manual_propagation_sync_lock:
        _manual_propagation_sync_last_at.clear()


def _claim_manual_propagation_sync_slot(destination_hash: bytes) -> float:
    """Claim a manual sync attempt or return seconds remaining in cooldown."""
    now = time.monotonic()
    with _manual_propagation_sync_lock:
        last = _manual_propagation_sync_last_at.get(destination_hash)
        if last is not None:
            remaining = MANUAL_PROPAGATION_SYNC_COOLDOWN_SECONDS - (now - last)
            if remaining > 0:
                return remaining

        if (
            destination_hash not in _manual_propagation_sync_last_at
            and len(_manual_propagation_sync_last_at)
            >= _MANUAL_PROPAGATION_SYNC_MAX_ENTRIES
        ):
            oldest = min(
                _manual_propagation_sync_last_at.items(),
                key=lambda item: item[1],
            )[0]
            _manual_propagation_sync_last_at.pop(oldest, None)
        _manual_propagation_sync_last_at[destination_hash] = now
        return 0.0


def _lxmf_fields_to_send_parts(fields):
    """Build LXMF attachment parts from a fields dict.

    Returns (image_field, audio_field, file_attachments_field,
    telemetry_data, commands). Raises ValueError on malformed input.
    """
    image_field = None
    audio_field = None
    file_attachments_field = None
    telemetry_data = None
    commands = None

    try:
        if "image" in fields and isinstance(fields.get("image"), dict):
            if "image_bytes" not in fields["image"]:
                raise ValueError(
                    "Invalid lxmf_message.fields: image.image_bytes is missing"
                )
            try:
                image_bytes = base64.b64decode(fields["image"]["image_bytes"])
            except (TypeError, binascii.Error) as decode_error:
                raise ValueError(
                    "Invalid lxmf_message.fields: image.image_bytes is not valid base64"
                ) from decode_error
            detected = detect_image_format_from_magic(image_bytes)
            if detected is None or detected in {"webm", "tgs"}:
                raise ValueError("Invalid image attachment")
            image_type = "jpg" if detected == "jpeg" else detected
            image_field = LxmfImageField(image_type, image_bytes)

        if "audio" in fields and isinstance(fields.get("audio"), dict):
            if "audio_bytes" not in fields["audio"]:
                raise ValueError(
                    "Invalid lxmf_message.fields: audio.audio_bytes is missing"
                )
            audio_mode = fields["audio"]["audio_mode"]
            audio_bytes = base64.b64decode(fields["audio"]["audio_bytes"])
            audio_field = LxmfAudioField(audio_mode, audio_bytes)

        if "file_attachments" in fields and isinstance(
            fields.get("file_attachments"),
            list,
        ):
            file_attachments = []
            for file_attachment in fields["file_attachments"]:
                if not isinstance(file_attachment, dict):
                    continue
                file_name = file_attachment["file_name"]
                if "file_bytes" not in file_attachment:
                    raise ValueError(
                        "Invalid lxmf_message.fields: file_attachments.file_bytes is missing"
                    )
                file_bytes = base64.b64decode(file_attachment["file_bytes"])
                file_attachments.append(
                    LxmfFileAttachment(file_name, file_bytes),
                )

            file_attachments_field = LxmfFileAttachmentsField(file_attachments)

        if "telemetry" in fields:
            telemetry_val = fields["telemetry"]
            if isinstance(telemetry_val, dict):
                # Stored shape is Telemeter.from_packed output. Decompose it
                # back into pack kwargs or every sensor lands in location.
                tele_time = telemetry_val.get("time") or {}
                telemetry_data = Telemeter.pack(
                    time_utc=tele_time.get("utc"),
                    location=telemetry_val.get("location"),
                    battery=telemetry_val.get("battery"),
                    physical_link=telemetry_val.get("physical_link"),
                )
            elif isinstance(telemetry_val, str):
                telemetry_data = base64.b64decode(telemetry_val)

        if "commands" in fields and isinstance(fields.get("commands"), list):
            commands = []
            for cmd in fields["commands"]:
                new_cmd = {}
                if not isinstance(cmd, dict):
                    continue
                for k, v in cmd.items():
                    try:
                        if k.startswith("0x"):
                            new_cmd[int(k, 16)] = v
                        else:
                            new_cmd[int(k)] = v
                    except (ValueError, TypeError):
                        new_cmd[k] = v
                commands.append(new_cmd)
    except ValueError as e:
        if str(e).startswith("Invalid lxmf_message.fields"):
            raise
        raise ValueError("Invalid lxmf_message.fields") from e
    except (KeyError, TypeError, binascii.Error) as e:
        raise ValueError("Invalid lxmf_message.fields") from e

    return (
        image_field,
        audio_field,
        file_attachments_field,
        telemetry_data,
        commands,
    )
