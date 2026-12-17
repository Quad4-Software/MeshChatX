# SPDX-License-Identifier: 0BSD

# Largest room name accepted from the wire, in UTF-8 bytes. Legitimate
# hubs advertise far smaller limits (rrcd defaults to 64).
MAX_WIRE_ROOM_BYTES = 1024
# Identity hashes and envelope ids are ~16 bytes; 64 leaves slack.
MAX_WIRE_ID_BYTES = 64
# Member hash entries in JOINED/PARTED bodies (real hashes are 16 bytes).
MAX_WIRE_HASH_BYTES = 32
# Members listed in one JOINED body; real rooms are far smaller.
MAX_ROOM_MEMBERS = 2048


class RRCHubWireMixin:
    def _sanitize_wire_room(self, room):
        """Canonicalize a room name received from the wire.

        Returns the normalized name, or None when the value is missing,
        empty, or too large to be a legitimate room. Wire rooms are
        untrusted: without a bound a hostile hub could mint megabyte-long
        room keys.
        """
        if not isinstance(room, str):
            return None
        r = room.strip().lower()
        if not r:
            # Preserve legacy semantics: a blank room field normalized to
            # "" (distinct from a missing room, which stays None).
            return ""
        if len(r.encode("utf-8", errors="replace")) > MAX_WIRE_ROOM_BYTES:
            return None
        return r

    @staticmethod
    def _wire_bytes(value, limit=MAX_WIRE_ID_BYTES):
        """bytes-like wire field → bytes, or None when oversized/invalid.

        Identity hashes and envelope ids are tiny; without a bound a
        hostile hub could attach megabyte blobs to every envelope.
        """
        if not isinstance(value, (bytes, bytearray)):
            return None
        if len(value) > limit:
            return None
        return bytes(value)

    @staticmethod
    def _wire_text(value, limit):
        """Str wire field → str capped at limit UTF-8 bytes.

        Returns None for non-str input. Oversized text is truncated rather
        than dropped so a slightly-over message still renders; the stored
        copy is what the cap protects.
        """
        if not isinstance(value, str):
            return None
        try:
            encoded = value.encode("utf-8")
        except UnicodeEncodeError:
            encoded = value.encode("utf-8", errors="replace")
        if len(encoded) <= limit:
            return value
        return encoded[:limit].decode("utf-8", errors="ignore")

    def _wire_member_hashes(self, body):
        """Bounded list of member hash bytes from a JOINED/PARTED body."""
        if not isinstance(body, list):
            return []
        out = []
        for e in body[:MAX_ROOM_MEMBERS]:
            if not isinstance(e, (bytes, bytearray)) or len(e) > MAX_WIRE_HASH_BYTES:
                continue
            out.append(bytes(e))
        return out

    @staticmethod
    def _redact_command_for_history(text):
        """Omit +k secrets from locally recorded command history."""
        parts = text.split()
        if len(parts) >= 4 and parts[0].lower() == "/mode" and parts[2].lower() == "+k":
            return " ".join([*parts[:3], "***"])
        return text
