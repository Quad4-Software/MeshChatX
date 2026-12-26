# SPDX-License-Identifier: 0BSD

from .provider import DatabaseProvider, clamp_limit_offset


def _normalize_contact_hash(value):
    if not isinstance(value, str):
        return value
    stripped = value.strip()
    return stripped.lower() if stripped else stripped


class ContactsDAO:
    def __init__(self, provider: DatabaseProvider):
        self.provider = provider

    def add_contact(
        self,
        name,
        remote_identity_hash,
        lxmf_address=None,
        lxst_address=None,
        preferred_ringtone_id=None,
        custom_image=None,
        is_telemetry_trusted=0,
    ):
        from meshchatx.src.backend.meshchat_utils import (
            is_placeholder_lxmf_display_name,
        )

        if is_placeholder_lxmf_display_name(name):
            existing = self.get_contact_by_identity_hash(
                remote_identity_hash,
                related_hashes=[h for h in (lxmf_address, lxst_address) if h],
            )
            if existing:
                kept = existing["name"]
                if isinstance(kept, str) and not is_placeholder_lxmf_display_name(kept):
                    name = kept
        remote_identity_hash = _normalize_contact_hash(remote_identity_hash)
        lxmf_address = _normalize_contact_hash(lxmf_address)
        lxst_address = _normalize_contact_hash(lxst_address)
        self.provider.execute(
            """
            INSERT INTO contacts (name, remote_identity_hash, lxmf_address, lxst_address, preferred_ringtone_id, custom_image, is_telemetry_trusted)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(remote_identity_hash) DO UPDATE SET
                name = EXCLUDED.name,
                lxmf_address = COALESCE(EXCLUDED.lxmf_address, contacts.lxmf_address),
                lxst_address = COALESCE(EXCLUDED.lxst_address, contacts.lxst_address),
                preferred_ringtone_id = EXCLUDED.preferred_ringtone_id,
                custom_image = EXCLUDED.custom_image,
                is_telemetry_trusted = EXCLUDED.is_telemetry_trusted,
                updated_at = CURRENT_TIMESTAMP
            """,
            (
                name,
                remote_identity_hash,
                lxmf_address,
                lxst_address,
                preferred_ringtone_id,
                custom_image,
                is_telemetry_trusted,
            ),
        )

    def get_contacts(self, search=None, limit=100, offset=0):
        safe_limit, safe_offset = clamp_limit_offset(
            limit,
            offset,
            default_limit=100,
            max_limit=500,
        )
        if search:
            return self.provider.fetchall(
                """
                SELECT * FROM contacts
                WHERE name LIKE ? OR remote_identity_hash LIKE ? OR lxmf_address LIKE ? OR lxst_address LIKE ?
                ORDER BY name ASC LIMIT ? OFFSET ?
                """,
                (
                    f"%{search}%",
                    f"%{search}%",
                    f"%{search}%",
                    f"%{search}%",
                    safe_limit,
                    safe_offset,
                ),
            )
        return self.provider.fetchall(
            "SELECT * FROM contacts ORDER BY name ASC LIMIT ? OFFSET ?",
            (safe_limit, safe_offset),
        )

    def get_all_contacts(self):
        """Return every contact, paging past the list-route cap of 500."""
        rows = []
        offset = 0
        page_size = 500
        while True:
            batch = self.get_contacts(limit=page_size, offset=offset)
            rows.extend(batch)
            if len(batch) < page_size:
                return rows
            offset += page_size

    def get_contacts_count(self, search=None):
        if search:
            row = self.provider.fetchone(
                """
                SELECT COUNT(*) as n FROM contacts
                WHERE name LIKE ? OR remote_identity_hash LIKE ? OR lxmf_address LIKE ? OR lxst_address LIKE ?
                """,
                (f"%{search}%", f"%{search}%", f"%{search}%", f"%{search}%"),
            )
        else:
            row = self.provider.fetchone("SELECT COUNT(*) as n FROM contacts")
        return row["n"] if row else 0

    def get_contact(self, contact_id):
        return self.provider.fetchone(
            "SELECT * FROM contacts WHERE id = ?",
            (contact_id,),
        )

    def update_contact(
        self,
        contact_id,
        name=None,
        remote_identity_hash=None,
        lxmf_address=None,
        lxst_address=None,
        preferred_ringtone_id=None,
        custom_image=None,
        clear_image=False,
        is_telemetry_trusted=None,
    ):
        updates = []
        params = []

        if name is not None:
            updates.append("name = ?")
            params.append(name)
        if remote_identity_hash is not None:
            updates.append("remote_identity_hash = ?")
            params.append(_normalize_contact_hash(remote_identity_hash))
        if lxmf_address is not None:
            updates.append("lxmf_address = ?")
            params.append(_normalize_contact_hash(lxmf_address))
        if lxst_address is not None:
            updates.append("lxst_address = ?")
            params.append(_normalize_contact_hash(lxst_address))
        if preferred_ringtone_id is not None:
            updates.append("preferred_ringtone_id = ?")
            params.append(preferred_ringtone_id)
        if is_telemetry_trusted is not None:
            updates.append("is_telemetry_trusted = ?")
            params.append(1 if is_telemetry_trusted else 0)
        if clear_image:
            updates.append("custom_image = NULL")
        elif custom_image is not None:
            updates.append("custom_image = ?")
            params.append(custom_image)

        if not updates:
            return

        updates.append("updated_at = CURRENT_TIMESTAMP")
        query = f"UPDATE contacts SET {', '.join(updates)} WHERE id = ?"  # nosec: BAN-B608
        params.append(contact_id)
        self.provider.execute(query, tuple(params))

    def delete_contact(self, contact_id):
        self.provider.execute("DELETE FROM contacts WHERE id = ?", (contact_id,))

    def get_contact_by_identity_hash(self, remote_identity_hash, related_hashes=None):
        """Match a contact by identity, LXMF, or LXST hash.

        related_hashes may include derived destination hashes for the same
        peer so callers that only know an identity hash still match contacts
        that were saved with an LXMF or LXST destination hash as the primary key.
        Matching is case-insensitive. Hex-only forms are also tried so UUID-style
        separators still match stored RNS hashes.
        """
        if not remote_identity_hash and not related_hashes:
            return None

        candidates = []
        for value in (remote_identity_hash, *(related_hashes or ())):
            if not value or not isinstance(value, str):
                continue
            lowered = value.strip().lower()
            if lowered and lowered not in candidates:
                candidates.append(lowered)
            hex_only = "".join(c for c in lowered if c in "0123456789abcdef")
            if hex_only and hex_only not in candidates:
                candidates.append(hex_only)
        if not candidates:
            return None

        placeholders = ", ".join("?" for _ in candidates)
        params = tuple(candidates)
        row = self.provider.fetchone(
            f"""
            SELECT * FROM contacts
            WHERE remote_identity_hash IN ({placeholders})
            LIMIT 1
            """,
            params,
        )
        if row:
            return row
        # Legacy mixed-case identity rows still match until a later write normalizes them.
        row = self.provider.fetchone(
            f"""
            SELECT * FROM contacts
            WHERE lower(remote_identity_hash) IN ({placeholders})
            LIMIT 1
            """,
            params,
        )
        if row:
            return row
        row = self.provider.fetchone(
            f"""
            SELECT * FROM contacts WHERE lxmf_address IN ({placeholders})
            UNION
            SELECT * FROM contacts WHERE lxst_address IN ({placeholders})
            LIMIT 1
            """,
            params * 2,
        )
        if row:
            return row
        return self.provider.fetchone(
            f"""
            SELECT * FROM contacts
            WHERE lower(lxmf_address) IN ({placeholders})
               OR lower(lxst_address) IN ({placeholders})
            LIMIT 1
            """,
            params * 2,
        )
