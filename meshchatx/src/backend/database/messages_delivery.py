# SPDX-License-Identifier: 0BSD

from datetime import UTC, datetime


class MessageDeliveryMixin:
    def try_claim_failed_message_for_auto_resend(
        self,
        message_hash: str,
        *,
        cooldown_until: float,
        now: float,
    ) -> bool:
        """Atomically claim a failed row for one auto-resend attempt.

        Sets next_delivery_attempt_at into the future so overlapping announce,
        ping, and path handlers cannot claim the same row again until cooldown.
        """
        now_iso = datetime.now(UTC).isoformat()
        cursor = self.provider.execute(
            """
            UPDATE lxmf_messages
            SET next_delivery_attempt_at = ?, updated_at = ?
            WHERE hash = ?
              AND state = 'failed'
              AND (
                next_delivery_attempt_at IS NULL
                OR next_delivery_attempt_at <= ?
              )
            """,
            (float(cooldown_until), now_iso, message_hash, float(now)),
        )
        return bool(cursor and cursor.rowcount and cursor.rowcount > 0)

    def set_message_fields_json(self, message_hash: str, fields_json: str) -> None:
        now_iso = datetime.now(UTC).isoformat()
        self.provider.execute(
            "UPDATE lxmf_messages SET fields = ?, updated_at = ? WHERE hash = ?",
            (fields_json, now_iso, message_hash),
        )

    def set_auto_resend_count_on_message(self, message_hash: str, count: int) -> None:
        from meshchatx.src.backend.auto_resend_guard import (
            fields_with_auto_resend_count,
        )

        row = self.provider.fetchone(
            "SELECT fields FROM lxmf_messages WHERE hash = ?",
            (message_hash,),
        )
        if not row:
            return
        self.set_message_fields_json(
            message_hash,
            fields_with_auto_resend_count(row.get("fields"), count),
        )

    def has_recent_outbound_with_content(
        self,
        peer_hash: str,
        content: str | None,
        *,
        within_seconds: float,
        now: float | None = None,
    ) -> bool:
        """True when a recent non-failed outbound already carries the same body."""
        import time as _time

        now_ts = float(now if now is not None else _time.time())
        cutoff = now_ts - float(within_seconds)
        row = self.provider.fetchone(
            """
            SELECT 1 AS ok FROM lxmf_messages
            WHERE peer_hash = ?
              AND is_incoming = 0
              AND state != 'failed'
              AND content = ?
              AND timestamp IS NOT NULL
              AND timestamp >= ?
            LIMIT 1
            """,
            (peer_hash, content if content is not None else "", cutoff),
        )
        return bool(row)

    def has_incoming_feature_message(self, peer_hash: str) -> bool:
        """True when the peer has ever sent a feature-field message.

        Commands, reaction, and telemetry fields are the observed
        evidence that the peer can parse feature-only payloads.
        """
        flagged = self.provider.fetchone(
            """
            SELECT 1 AS ok FROM lxmf_messages
            WHERE peer_hash = ?
              AND is_incoming = 1
              AND (
                  COALESCE(has_reaction, 0) = 1
                  OR COALESCE(has_telemetry, 0) = 1
              )
            LIMIT 1
            """,
            (peer_hash,),
        )
        if flagged:
            return True
        row = self.provider.fetchone(
            """
            SELECT 1 AS ok FROM lxmf_messages
            WHERE peer_hash = ?
              AND is_incoming = 1
              AND (
                  (
                      fields_meta IS NOT NULL AND fields_meta != ''
                      AND (
                          instr(fields_meta, '"reaction"') > 0
                          OR instr(fields_meta, '"0x40"') > 0
                          OR instr(fields_meta, '"commands"') > 0
                          OR instr(fields_meta, '"0x09"') > 0
                          OR instr(fields_meta, '"telemetry"') > 0
                          OR instr(fields_meta, '"0x02"') > 0
                          OR instr(fields_meta, '"0x03"') > 0
                      )
                  )
                  OR (
                      (fields_meta IS NULL OR fields_meta = ''
                       OR has_reaction IS NULL OR has_telemetry IS NULL)
                      AND fields IS NOT NULL
                      AND (
                          instr(fields, '"reaction"') > 0
                          OR instr(fields, '"0x40"') > 0
                          OR instr(fields, '"commands"') > 0
                          OR instr(fields, '"0x09"') > 0
                          OR instr(fields, '"telemetry"') > 0
                          OR instr(fields, '"0x02"') > 0
                          OR instr(fields, '"0x03"') > 0
                      )
                  )
              )
            LIMIT 1
            """,
            (peer_hash,),
        )
        return bool(row)
