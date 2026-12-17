# SPDX-License-Identifier: 0BSD

import contextlib

from meshchatx.src.backend.rrc import protocol as proto


class RRCHubRoomsMixin:
    def add_room(self, room):
        room_n = proto.normalize_room(room)
        with self._lock:
            self.rooms.add(room_n)
            self._ephemeral_rooms.pop(room_n, None)
            self._messages_buf(room_n)
        self.manager.save()
        self.manager._notify_change(self)
        return room_n

    def remove_room(self, room):
        r = proto.normalize_room(room)
        with self._lock:
            self.rooms.discard(r)
            self.messages.pop(r, None)
            self._room_bytes.pop(r, None)
            self._room_bytes_dirty.discard(r)
            self.unread_rooms.discard(r)
            self.unread_counts.pop(r, None)
            self.mention_rooms.discard(r)
            self.members.pop(r, None)
        self._delete_history(r)
        self.manager.save()
        self.manager._notify_change(self)

    def clear_messages(self, room):
        r = proto.normalize_room(room)
        with self._lock:
            if r in self.messages:
                self.messages[r] = []
                self._room_bytes.pop(r, None)
                self._room_bytes_dirty.discard(r)
            self.unread_rooms.discard(r)
            self.unread_counts.pop(r, None)
            self.mention_rooms.discard(r)
        self._delete_history(r)
        self.manager._notify_change(self)

    def get_members(self, room):
        with self._lock:
            return list(self.members.get(room, set()))

    def display_name_for(self, peer):
        if not isinstance(peer, (bytes, bytearray)):
            return "<unknown>"
        ph = bytes(peer)
        with self._lock:
            nick = self.nicks.get(ph)
        if nick:
            return nick
        resolver = self.manager.get_name_for_identity_hash
        if resolver is not None:
            with contextlib.suppress(Exception):
                resolved = resolver(ph)
                if isinstance(resolved, str) and resolved:
                    return resolved
        return ph.hex()[:12]

    def mark_read(self, room):
        r = proto.normalize_room(room)
        with self._lock:
            self.unread_rooms.discard(r)
            self.unread_counts.pop(r, None)
            self.mention_rooms.discard(r)
        self.manager._notify_change(self)

    def get_display_name(self):
        with self._lock:
            if isinstance(self.custom_name, str) and self.custom_name.strip():
                return self.custom_name.strip()
            if isinstance(self.hub_name, str) and self.hub_name.strip():
                return self.hub_name.strip()
            return self.name

    def set_custom_name(self, name, save=True):
        with self._lock:
            if name is None or (isinstance(name, str) and not name.strip()):
                self.custom_name = None
            else:
                self.custom_name = str(name).strip()
        if save:
            self.manager.save()
        self.manager._notify_change(self)

    def get_hub_icon(self):
        with self._lock:
            if isinstance(self.hub_icon, str) and self.hub_icon.strip():
                return self.hub_icon.strip()
            return None

    def ordered_known_rooms(self):
        with self._lock:
            known = set(self.messages.keys()) | self.rooms
            ordered = []
            seen = set()
            for room in self.room_order:
                if not isinstance(room, str):
                    continue
                rn = room.strip().lower()
                if rn and rn in known and rn not in seen:
                    ordered.append(rn)
                    seen.add(rn)
            ordered.extend(sorted(known - seen))
            return ordered

    def reorder_rooms(self, room_names):
        if not isinstance(room_names, list):
            return False
        known = set(self.ordered_known_rooms())
        order = []
        for name in room_names:
            if not isinstance(name, str):
                continue
            try:
                rn = proto.normalize_room(name)
            except ValueError:
                continue
            if rn in known and rn not in order:
                order.append(rn)
        with self._lock:
            remaining = [r for r in known if r not in order]
            self.room_order = order + sorted(remaining)
        self.manager.save()
        self.manager._notify_change(self)
        return True

    def set_hub_icon(self, icon_name, save=True):
        from meshchatx.src.backend.mdi_icon_util import normalize_mdi_icon_name

        normalized = normalize_mdi_icon_name(icon_name)
        with self._lock:
            self.hub_icon = normalized
        if save:
            self.manager.save()
        self.manager._notify_change(self)
