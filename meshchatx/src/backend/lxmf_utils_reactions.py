# SPDX-License-Identifier: 0BSD

import LXMF

FIELD_REACTION = getattr(LXMF, "FIELD_REACTION", 0x40)
REACTION_TO = getattr(LXMF, "REACTION_TO", 0x00)
REACTION_CONTENT = getattr(LXMF, "REACTION_CONTENT", 0x01)

LXMF_FILE_ATTACHMENTS_FIELD = LXMF.FIELD_FILE_ATTACHMENTS
LXMF_IMAGE_FIELD = LXMF.FIELD_IMAGE
LXMF_AUDIO_FIELD = LXMF.FIELD_AUDIO


def _lxmf_dict_key(d: dict, *keys):
    for key in keys:
        if key in d:
            return d[key]
    return None


def _bytes_to_message_hash_hex(value) -> str | None:
    if isinstance(value, bytes):
        # LXMF message hashes are 32 bytes. Destination-style 16-byte ids also appear.
        if len(value) not in (16, 32):
            return None
        return value.hex()
    if isinstance(value, str):
        h = value.strip().lower()
        if len(h) not in (32, 64):
            return None
        if any(c not in "0123456789abcdef" for c in h):
            return None
        return h
    return None


_REACTION_EMOJI_MAX_LEN = 16


def _reaction_content_to_emoji(value) -> str:
    if isinstance(value, bytes):
        text = value.decode("utf-8", errors="replace").strip()
    elif value is None:
        text = ""
    else:
        text = str(value).strip()
    text = "".join(ch for ch in text if ch.isprintable())
    if not text:
        return ""
    return text[:_REACTION_EMOJI_MAX_LEN]


def parse_lxmf_reaction_field_dict(
    reaction_dict: dict,
    source_hash_hex: str = "",
) -> dict | None:
    """Parse FIELD_REACTION (0x40) dict into normalized reaction metadata."""
    if not isinstance(reaction_dict, dict):
        return None
    target_raw = _lxmf_dict_key(
        reaction_dict,
        REACTION_TO,
        0,
        "0x00",
        "reaction_to",
    )
    content_raw = _lxmf_dict_key(
        reaction_dict,
        REACTION_CONTENT,
        1,
        "0x01",
        "reaction_content",
        "emoji",
    )
    reaction_to = _bytes_to_message_hash_hex(target_raw)
    if not reaction_to:
        return None
    return {
        "reaction_to": reaction_to,
        "reaction_emoji": _reaction_content_to_emoji(content_raw),
        "reaction_sender": source_hash_hex or "",
    }


def extract_reaction_from_lxmf_fields(
    message_fields: dict,
    *,
    source_hash_hex: str = "",
    parsed_fields: dict | None = None,
) -> dict | None:
    """Read LXMF FIELD_REACTION (0x40) from raw or parsed message fields."""
    if isinstance(message_fields, dict):
        raw_reaction = _lxmf_dict_key(
            message_fields,
            FIELD_REACTION,
            "reaction",
            0x40,
        )
        if isinstance(raw_reaction, dict):
            parsed = parse_lxmf_reaction_field_dict(raw_reaction, source_hash_hex)
            if parsed:
                return parsed

    if isinstance(parsed_fields, dict):
        reaction = parsed_fields.get("reaction")
        if isinstance(reaction, dict):
            if reaction.get("reaction_to"):
                reaction_to = _bytes_to_message_hash_hex(reaction.get("reaction_to"))
                if not reaction_to:
                    return None
                return {
                    "reaction_to": reaction_to,
                    "reaction_emoji": _reaction_content_to_emoji(
                        reaction.get("reaction_content"),
                    ),
                    "reaction_sender": reaction.get("sender") or source_hash_hex,
                }
            parsed = parse_lxmf_reaction_field_dict(reaction, source_hash_hex)
            if parsed:
                return parsed

    return None


def looks_like_sideband_command_entry(entry) -> bool:
    """True for Sideband command shapes, false for packed embedded LXMF bytes."""
    if isinstance(entry, (bytes, bytearray)):
        return False
    if isinstance(entry, dict):
        return True
    if isinstance(entry, (list, tuple)):
        return True
    if isinstance(entry, bool):
        return False
    if isinstance(entry, int):
        return True
    return False


def extract_sideband_command_entries(value) -> list:
    """Pull Sideband-shaped command entries from FIELD_COMMANDS or field 0x01."""
    if isinstance(value, dict):
        return [value]
    if not isinstance(value, list):
        return []
    return [entry for entry in value if looks_like_sideband_command_entry(entry)]


def lxmf_is_reaction_only_delivery(lxmf_fields, title="", content="") -> bool:
    """True when the payload is a reaction with no spam-relevant body or attachments."""
    if not lxmf_fields_are_reaction(lxmf_fields):
        return False

    def _has_text(value):
        if value is None:
            return False
        if isinstance(value, bytes):
            value = value.decode("utf-8", errors="replace")
        return bool(str(value).strip())

    if _has_text(title) or _has_text(content):
        return False
    if not isinstance(lxmf_fields, dict):
        return True
    files = lxmf_fields.get(LXMF_FILE_ATTACHMENTS_FIELD)
    if isinstance(files, list) and len(files) > 0:
        return False
    if lxmf_fields.get(LXMF_IMAGE_FIELD) is not None:
        return False
    if lxmf_fields.get(LXMF_AUDIO_FIELD) is not None:
        return False
    return True


def build_lxmf_reaction_field(target_message_hash: str, emoji: str) -> dict:
    return {
        REACTION_TO: bytes.fromhex(target_message_hash),
        REACTION_CONTENT: (emoji or "").encode("utf-8"),
    }


def lxmf_fields_are_reaction(lxmf_fields: dict) -> bool:
    if not isinstance(lxmf_fields, dict):
        return False
    raw_reaction = _lxmf_dict_key(lxmf_fields, FIELD_REACTION, "reaction", 0x40)
    return isinstance(raw_reaction, dict) and bool(
        parse_lxmf_reaction_field_dict(raw_reaction),
    )


def is_user_facing_lxmf_payload(fields, content, title) -> bool:
    """Determine whether an LXMF message represents a user-visible item.

    Messages that should NOT raise the notification bell:
      - reaction-only payloads (FIELD_REACTION with no body or attachments)
      - bare telemetry updates with no coordinates, no stream, and no
        Sideband location-request command (FIELD_TELEMETRY body-only noise)
      - icon-only / appearance-only updates (no body, no attachment)
      - empty pings (no content, no title, no attachment)

    Location shares (telemetry including location), telemetry streams,
    Sideband commands entries with key 0x01 (location request), and
    reaction hybrids that also carry body or attachments ARE treated as
    user-facing so the bell and previews stay informative.

    The helper is intentionally tolerant: fields may be the rich dict
    produced by convert_lxmf_message_to_dict (string keys), the raw
    LXMF integer-keyed dict, or a JSON-string from the database.
    """
    import json as _json

    if isinstance(fields, str):
        try:
            fields = _json.loads(fields) if fields else {}
        except (ValueError, TypeError):
            fields = {}
    if not isinstance(fields, dict):
        fields = {}

    def _has_text(value):
        if value is None:
            return False
        if isinstance(value, bytes):
            try:
                value = value.decode("utf-8", errors="replace")
            except Exception:
                return False
        return bool(str(value).strip())

    # Reaction-only payloads stay silent. Reaction plus body/attachments notify.
    has_reaction = False
    if isinstance(fields.get("reaction"), dict) and fields["reaction"].get(
        "reaction_to",
    ):
        has_reaction = True
    else:
        raw_reaction = (
            fields.get(FIELD_REACTION) or fields.get("reaction") or fields.get(0x40)
        )
        if isinstance(raw_reaction, dict) and parse_lxmf_reaction_field_dict(
            raw_reaction,
        ):
            has_reaction = True

    if has_reaction:
        if not _has_text(content) and not _has_text(title):
            # Still allow attachment-bearing reaction hybrids to notify below.
            image = fields.get("image")
            audio = fields.get("audio")
            files = fields.get("file_attachments")
            raw_file_attachments = fields.get(LXMF_FILE_ATTACHMENTS_FIELD)
            has_att = bool(
                (
                    isinstance(image, dict)
                    and (image.get("image_size") or image.get("image_bytes"))
                )
                or (image is None and fields.get(LXMF_IMAGE_FIELD) is not None)
                or (
                    isinstance(audio, dict)
                    and (audio.get("audio_size") or audio.get("audio_bytes"))
                )
                or (audio is None and fields.get(LXMF_AUDIO_FIELD) is not None)
                or (isinstance(files, list) and len(files) > 0)
                or (
                    isinstance(raw_file_attachments, list)
                    and len(raw_file_attachments) > 0
                )
            )
            if not has_att:
                return False

    if _has_text(content):
        return True
    if _has_text(title):
        return True

    image = fields.get("image")
    if isinstance(image, dict) and (
        image.get("image_size") or image.get("image_bytes")
    ):
        return True
    if image is None and fields.get(LXMF_IMAGE_FIELD) is not None:
        return True

    audio = fields.get("audio")
    if isinstance(audio, dict) and (
        audio.get("audio_size") or audio.get("audio_bytes")
    ):
        return True
    if audio is None and fields.get(LXMF_AUDIO_FIELD) is not None:
        return True

    file_attachments = fields.get("file_attachments")
    if isinstance(file_attachments, list) and len(file_attachments) > 0:
        return True
    raw_files = fields.get(LXMF_FILE_ATTACHMENTS_FIELD)
    if isinstance(raw_files, list) and len(raw_files) > 0:
        return True

    telemetry = fields.get("telemetry")
    if isinstance(telemetry, dict):
        loc = telemetry.get("location")
        if isinstance(loc, dict) and loc:
            return True

    ts = fields.get("telemetry_stream")
    if isinstance(ts, list) and len(ts) > 0:
        return True

    commands = fields.get("commands")
    if isinstance(commands, list):
        for cmd in commands:
            if isinstance(cmd, dict) and "0x01" in cmd:
                return True

    return False


def _reaction_emoji_from_parsed_lxmf_fields(fields: dict) -> str | None:
    if not isinstance(fields, dict):
        return None
    reaction = fields.get("reaction")
    if isinstance(reaction, dict) and reaction.get("reaction_to"):
        emoji = _reaction_content_to_emoji(reaction.get("reaction_content"))
        return emoji or None
    raw_reaction = fields.get(FIELD_REACTION) or fields.get(0x40)
    if isinstance(raw_reaction, dict):
        parsed = parse_lxmf_reaction_field_dict(raw_reaction)
        if parsed:
            return parsed.get("reaction_emoji") or None
    return None
