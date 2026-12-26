# SPDX-License-Identifier: 0BSD

_LXMF_UPSERT_FIELDS = (
    "hash",
    "source_hash",
    "destination_hash",
    "peer_hash",
    "state",
    "progress",
    "is_incoming",
    "method",
    "delivery_attempts",
    "next_delivery_attempt_at",
    "title",
    "content",
    "fields",
    "fields_meta",
    "has_image",
    "has_audio",
    "has_files",
    "has_reaction",
    "has_telemetry",
    "timestamp",
    "rssi",
    "snr",
    "quality",
    "is_spam",
    "reply_to_hash",
    "attachments_stripped",
    "path_hops_at_send",
    "path_interface_at_send",
    "path_finding_measure",
    "path_row_hash_hex",
)
_LXMF_OPTIONAL_UPSERT_FIELDS = frozenset(
    {
        "attachments_stripped",
        "fields_meta",
        "has_image",
        "has_audio",
        "has_files",
        "has_reaction",
        "has_telemetry",
    },
)
_LXMF_EXPORT_ONLY_KEYS = frozenset({"id", "lxmf_icon"})
_LXMF_KEEP_IF_INCOMING_BLANK = frozenset(
    {
        "content",
        "title",
        "fields",
        "fields_meta",
    },
)
_LXMF_ATTACHMENT_FLAG_KEYS = (
    "has_image",
    "has_audio",
    "has_files",
    "has_reaction",
    "has_telemetry",
)

_LXMF_RETENTION_CHUNK = 500
