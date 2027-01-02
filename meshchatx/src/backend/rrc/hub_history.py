# SPDX-License-Identifier: 0BSD

import contextlib
import os
import time

import RNS

from meshchatx.src.backend.rrc import protocol as proto

H_KIND = "k"
H_SRC = "s"
H_NICK = "n"
H_TEXT = "t"
H_TS = "ts"
H_MENTION = "m"
H_EVENT = "e"
H_DELIVERY = "d"
H_MID = "id"
H_DUP = "c"

MAX_WIRE_NICK_BYTES = 1024
MAX_WIRE_BODY_BYTES = 256 * 1024

DUP_WARN_COUNTS = (5, 10, 25, 50, 100, 250, 500)


class RRCHubHistoryMixin:
    def _persist_delivery(self, msg):
        """Append the current delivery state as a history update record.

        Own rows are first written while still "sending", and a sending
        row reloads as failed. Without this record every confirmed send
        would render as "not delivered to hub" after a restart.
        """
        self._append_history(getattr(msg, "room", None), msg)
        self._clean_history()

    def _restore_failed_delivery(self, mid, room=None):
        """A late echo or T_SEEN proves hub delivery: restore a failed row.

        Returns the restored row, or None when no matching failed row
        exists. An already confirmed row stays untouched so genuinely
        extra copies still count as repeats.
        """
        if not isinstance(mid, (bytes, bytearray)):
            return None
        mid_b = bytes(mid)
        room_n = room.strip().lower() if isinstance(room, str) else None
        found = None
        with self._lock:
            if room_n is None:
                hint = self._seen_envelope_ids.get(mid_b)
                if isinstance(hint, str) and hint.strip():
                    room_n = hint.strip().lower()
            candidates = [room_n] if room_n else list(self.messages.keys())
            scanned = 0
            for r in candidates:
                if not r:
                    continue
                for m in reversed(self.messages.get(r, [])):
                    scanned += 1
                    if scanned > self._DUP_SCAN_MAX_MESSAGES:
                        return None
                    m_mid = getattr(m, "mid", None)
                    if isinstance(m_mid, (bytes, bytearray)) and bytes(m_mid) == mid_b:
                        if m.delivery == "failed":
                            m.delivery = "sent"
                            found = m
                        break
                if found is not None:
                    break
        if found is None:
            return None
        self.manager._notify_messages(self, found)
        self._persist_delivery(found)
        return found

    def retry_message(self, room, seq):
        """Resend an own message that failed delivery. Returns the mid.

        The original envelope id and timestamp are reused: a retry is the
        same logical message, and a hub that relays it after the original
        already landed lets dedup-aware receivers collapse the pair.
        """
        room = proto.normalize_room(room)
        msg = None
        with self._lock:
            for m in self.messages.get(room, []):
                if m.seq == seq:
                    msg = m
                    break
        if msg is None:
            raise ValueError(f"no message with seq {seq}")
        if msg.delivery != "failed":
            raise ValueError("only failed messages can be retried")
        resend_mid = msg.mid if isinstance(msg.mid, (bytes, bytearray)) else None
        resend_ts = msg.ts if isinstance(msg.ts, int) and msg.ts > 0 else None
        if msg.kind == "action":
            env = proto.make_envelope(
                proto.T_ACTION,
                src=self.manager.identity.hash,
                room=room,
                body=msg.text,
                mid=resend_mid,
                ts=resend_ts,
            )
        else:
            env = proto.make_envelope(
                proto.T_MSG,
                src=self.manager.identity.hash,
                room=room,
                body=msg.text,
                mid=resend_mid,
                ts=resend_ts,
            )
        nick = msg.nick or self.get_effective_nick()
        if nick:
            env[proto.K_NICK] = nick
        mid = env[proto.K_ID]
        # A rate-limited retry must not flip the row back to sending.
        self._take_send_budget()
        with self._lock:
            if isinstance(msg.mid, (bytes, bytearray)):
                self._pending_delivery.pop(bytes(msg.mid), None)
        mid_b = None
        if isinstance(mid, (bytes, bytearray)):
            mid_b = bytes(mid)
            with self._lock:
                msg.mid = mid_b
                msg.delivery = "sending"
                self._sent_ids.append(mid_b)
                self._pending_delivery[mid_b] = (msg, time.monotonic())
        try:
            self._send_env(env)
        except Exception:
            if mid_b is not None:
                with self._lock:
                    self._pending_delivery.pop(mid_b, None)
            msg.delivery = "failed"
            msg._auto_retryable = True
            self._refund_send_budget()
            raise
        self.manager._notify_messages(self, msg)
        return mid

    def _per_room_cap(self):
        v = self.manager.history_per_room_cap
        try:
            v = int(v)
        except Exception:
            return None
        return v if v > 0 else None

    @staticmethod
    def _msg_buf_size(msg):
        size = 192
        text = getattr(msg, "text", None)
        if isinstance(text, str):
            size += len(text.encode("utf-8", "ignore"))
        nick = getattr(msg, "nick", None)
        if isinstance(nick, str):
            size += len(nick.encode("utf-8", "ignore"))
        return size

    def _room_buf_bytes(self, room, buf):
        if room in self._room_bytes_dirty:
            total = 0
            for m in buf:
                total += self._msg_buf_size(m)
            self._room_bytes[room] = total
            self._room_bytes_dirty.discard(room)
        return self._room_bytes.get(room, 0)

    def _append_room_msg(self, room, buf, msg):
        """Append under both the count and byte caps, dropping oldest first.

        Caller must hold self._lock.
        """
        total = self._room_buf_bytes(room, buf) + self._msg_buf_size(msg)
        self._room_bytes[room] = total
        buf.append(msg)
        self._trim_room_buf(room, buf)

    def _trim_room_buf(self, room, buf, enforce_count=True):
        """Drop oldest messages until the count and byte caps hold.

        The newest message always survives the byte cap so one oversized
        record cannot empty the room. Caller must hold self._lock.
        """
        total = self._room_buf_bytes(room, buf)
        limit = self.HISTORY_FILE_MAX_BYTES
        cap = self._per_room_cap() if enforce_count else None
        need = max(0, len(buf) - cap) if cap is not None else 0
        drop = 0
        while drop < len(buf):
            byte_over = total > limit and drop < len(buf) - 1
            if need <= 0 and not byte_over:
                break
            total -= self._msg_buf_size(buf[drop])
            drop += 1
            if need > 0:
                need -= 1
        if drop:
            del buf[:drop]
            self._room_bytes[room] = max(0, total)

    def _invalidate_room_buf(self, room):
        self._room_bytes_dirty.add(room)

    def _filter_history(self):
        return bool(self.manager.filter_loaded_history)

    def _ephemeral_notices_history(self):
        return self.manager.ephemeral_notices

    def _entry_for(self, msg):
        entry = {
            H_KIND: msg.kind,
            H_SRC: bytes(msg.src) if isinstance(msg.src, (bytes, bytearray)) else None,
            H_NICK: msg.nick if isinstance(msg.nick, str) else None,
            H_TEXT: msg.text if isinstance(msg.text, str) else "",
            H_TS: int(msg.ts) if isinstance(msg.ts, int) else proto.now_ms(),
            H_MENTION: bool(getattr(msg, "mention", False)),
            H_EVENT: getattr(msg, "event", None),
            H_DELIVERY: getattr(msg, "delivery", None),
            H_MID: bytes(msg.mid)
            if isinstance(getattr(msg, "mid", None), (bytes, bytearray))
            else None,
        }
        dup_count = int(getattr(msg, "dup_count", 1) or 1)
        if dup_count > 1:
            entry[H_DUP] = dup_count
        return entry

    def _msg_from_entry(self, room, entry):
        if not isinstance(entry, dict):
            return None
        # History files are our own writes, but a corrupt or hand-edited
        # file must not re-inflate the same unbounded fields the wire caps
        # guard against.
        kind = entry.get(H_KIND)
        kind = self._wire_text(kind, 32) if isinstance(kind, str) else None
        nick = entry.get(H_NICK)
        nick = self._wire_text(nick, MAX_WIRE_NICK_BYTES)
        text = entry.get(H_TEXT)
        text = self._wire_text(text, MAX_WIRE_BODY_BYTES)
        m = proto.RRCMessage(
            kind if kind else "msg",
            room,
            self._wire_bytes(entry.get(H_SRC)),
            nick,
            text if text is not None else "",
            entry.get(H_TS) if isinstance(entry.get(H_TS), int) else 0,
        )
        m.mention = bool(entry.get(H_MENTION, False))
        event = entry.get(H_EVENT)
        event = self._wire_text(event, 64) if isinstance(event, str) else None
        m.event = event if event else None
        mid = self._wire_bytes(entry.get(H_MID))
        if mid is not None:
            m.mid = mid
        delivery = entry.get(H_DELIVERY)
        if delivery in ("sent", "failed"):
            m.delivery = delivery
        elif delivery == "sending":
            # History only survives across sessions. anything still pending at
            # load can never be confirmed by this connection.
            m.delivery = "failed"
        try:
            m.dup_count = max(1, int(entry.get(H_DUP, 1) or 1))
        except (TypeError, ValueError):
            m.dup_count = 1
        return m

    def _persistable_room(self, room):
        return isinstance(room, str) and room and room != "*"

    def _append_history(self, room, msg):
        if not self._persistable_room(room):
            return
        with self._lock:
            if room in self._ephemeral_rooms:
                # Wire-minted rooms that were never joined get no history
                # file: this is what bounds on-disk growth under hostile
                # room names.
                return
            try:
                self.manager._ensure_history_dir(self)
                path = self.manager._history_path(self, room)
                with open(path, "ab") as f:
                    f.write(proto.encode(self._entry_for(msg)))
                self._history_write_failed = False
            except Exception as e:
                if not self._history_write_failed:
                    self._history_write_failed = True
                    self._log(
                        "history persistence failed, suppressing further warnings "
                        "until recovery: " + str(e),
                        RNS.LOG_ERROR,
                    )

    def _delete_history(self, room):
        if not self._persistable_room(room):
            return
        path = self.manager._history_path(self, room)
        with contextlib.suppress(Exception):
            if os.path.isfile(path):
                os.unlink(path)

    def _load_history(self):
        with self._lock:
            rooms = list(self.messages.keys())
        for room in rooms:
            if not self._persistable_room(room):
                continue
            path = self.manager._history_path(self, room)
            if not os.path.isfile(path):
                continue
            records = []
            decode_error = None
            window = self.HISTORY_FILE_MAX_BYTES + 1024 * 1024
            try:
                try:
                    file_size = os.path.getsize(path)
                except OSError:
                    file_size = 0
                with open(path, "rb") as f:
                    # Compaction keeps files under HISTORY_FILE_MAX_BYTES;
                    # read a bounded window so a corrupt oversized file
                    # cannot balloon memory on load. For oversized legacy
                    # files seek to the tail: the newest records live at
                    # the end, and the resync loop below skips the partial
                    # first record to find a real boundary.
                    if file_size > window:
                        f.seek(file_size - window)
                    data = f.read(window)
                pos = 0
                size = len(data)
                while pos < size:
                    start = pos
                    try:
                        entry, pos = proto.decode_item(data, pos)
                    except Exception as ex:
                        decode_error = ex
                        pos = start + 1
                    else:
                        records.append(entry)
            except OSError as ex:
                self._log(
                    "history load failed for #" + room + ": " + str(ex),
                    RNS.LOG_ERROR,
                )
                continue
            if decode_error is not None:
                self._log(
                    "history file for #"
                    + room
                    + " has a corrupt record, kept "
                    + str(len(records))
                    + " valid messages: "
                    + str(decode_error),
                    RNS.LOG_ERROR,
                )
            pairs = []
            filter_msgs = self._filter_history()
            for e in records:
                m = self._msg_from_entry(room, e)
                if m is None:
                    continue
                if filter_msgs and m.kind in ("system", "notice"):
                    continue
                pairs.append((e, m))
            cap = self._per_room_cap()
            if cap is not None and len(pairs) > cap:
                pairs = pairs[len(pairs) - cap :]
            # Files written before redelivery dedup exist may already hold
            # duplicate rows. Collapse them on load, but only within the
            # retained window: _find_duplicate is a linear scan, so running
            # it over the whole file was quadratic on large histories, and
            # records older than the cap are discarded anyway. The next
            # compaction then writes back a clean file.
            deduped = []
            for e, m in pairs:
                existing = self._find_duplicate(deduped, m)
                if existing is not None:
                    # Later records for the same mid are updates: delivery
                    # confirmations rewrite the state of the first record.
                    if m.delivery is not None:
                        existing.delivery = m.delivery
                    # Update records append the running repeat total and win
                    # by max. Plain repeat rows from files written before
                    # counts existed each stand for one more delivery.
                    if H_DUP in e:
                        existing.dup_count = max(
                            int(getattr(existing, "dup_count", 1) or 1),
                            int(getattr(m, "dup_count", 1) or 1),
                        )
                    elif e.get(H_DELIVERY) is None:
                        # Rows without a repeat count are either genuine
                        # repeats from files written before counts existed
                        # (no delivery state) or delivery-state updates
                        # (sending -> sent). Only the former mean another
                        # delivery; counting the latter marked every
                        # reloaded own message x2.
                        existing.dup_count = (
                            int(getattr(existing, "dup_count", 1) or 1) + 1
                        )
                    continue
                deduped.append(m)
            msgs = deduped
            for m in msgs:
                m.seq = self._next_seq()
            with self._lock:
                self.messages[room] = msgs
                self._invalidate_room_buf(room)
                self._trim_room_buf(room, msgs, enforce_count=False)

    def _clean_history(self):
        now = time.time()
        remove_after = self._ephemeral_notices_history()
        if now > self._last_history_clean + self.CLEAN_HISTORY_INTERVAL:
            with self._lock:
                try:
                    for r in self.messages:
                        old = set()
                        for m in self.messages[r]:
                            age = now - m.ts / 1000.0
                            if m.kind in ("system", "notice") and age > remove_after:
                                old.add(m)
                        for m in old:
                            self.messages[r].remove(m)
                        if old:
                            self._invalidate_room_buf(r)
                except Exception as e:
                    RNS.trace_exception(e)
            # Compaction must run on file size on the sweep cadence, not
            # only when aged rows were removed: a room of plain chat
            # messages can push the file past HISTORY_FILE_MAX_BYTES
            # indefinitely otherwise. Per-room it is a getsize check.
            self._compact_history_files()
        self._last_history_clean = time.time()

    def _compact_history_files(self):
        with self._lock:
            rooms = list(self.messages.keys())
        for room in rooms:
            if not self._persistable_room(room):
                continue
            path = self.manager._history_path(self, room)
            try:
                if os.path.getsize(path) <= self.HISTORY_FILE_MAX_BYTES:
                    continue
            except OSError:
                continue
            try:
                with self._lock:
                    msgs = list(self.messages.get(room, []))
                    entries = [
                        self._entry_for(m)
                        for m in msgs
                        if isinstance(m, proto.RRCMessage)
                    ]
                    from meshchatx.src.path_utils import atomic_write_bytes

                    atomic_write_bytes(
                        path,
                        b"".join(proto.encode(e) for e in entries),
                    )
                self._log(
                    "compacted history for #" + room,
                    RNS.LOG_DEBUG,
                )
            except Exception as e:
                self._log(
                    "history compaction failed for #" + room + ": " + str(e),
                    RNS.LOG_ERROR,
                )

    def _find_duplicate(self, buf, msg):
        """Return the row in buf that this envelope repeats, or None.

        Matches on the envelope id when both sides have one, otherwise on
        identical kind, source, nick, and text. Timestamps are ignored:
        transports that re-stamp on retry would defeat a ts-aware check, and
        a verbatim repeat from the same peer is indistinguishable from a
        replay either way. The check only covers the bounded room buffer, so
        the repeat window closes once the original scrolls out.
        Locally sent rows carry no mid and are recorded through local=True,
        which skips this check entirely.
        """
        mid = (
            msg.mid
            if isinstance(getattr(msg, "mid", None), (bytes, bytearray))
            else None
        )
        for m in buf:
            m_mid = getattr(m, "mid", None)
            if (
                mid is not None
                and isinstance(m_mid, (bytes, bytearray))
                and bytes(m_mid) == mid
            ):
                return m
            src_same = (m.src == msg.src) or (
                isinstance(m.src, (bytes, bytearray))
                and isinstance(msg.src, (bytes, bytearray))
                and bytes(m.src) == bytes(msg.src)
            )
            if (
                m.kind == msg.kind
                and m.nick == msg.nick
                and m.text == msg.text
                and src_same
            ):
                return m
        return None

    def _room_has_duplicate(self, buf, msg):
        """True when buf already holds this envelope."""
        return self._find_duplicate(buf, msg) is not None

    def _bump_duplicate_by_mid(self, mid, room=None):
        """Increment the repeat count on the recorded row with this mid.

        Returns True when a row was found. A replay whose original already
        scrolled out of the bounded buffer has nothing to bump and stays
        silently dropped.
        """
        if not isinstance(mid, (bytes, bytearray)):
            return False
        mid_b = bytes(mid)
        room_n = None
        if isinstance(room, str) and room.strip():
            room_n = room.strip().lower()
        found = None
        with self._lock:
            if room_n is None:
                # No room on the replay: fall back to the room recorded
                # when the envelope id was first seen so the scan stays
                # scoped to one buffer.
                hint = self._seen_envelope_ids.get(mid_b)
                if isinstance(hint, str) and hint.strip():
                    room_n = hint.strip().lower()
            candidates = [room_n] if room_n else list(self.messages.keys())
            scanned = 0
            for r in candidates:
                if not r:
                    continue
                # Newest rows sit at the end; scan backwards so a live
                # redelivery resolves without walking the whole buffer.
                for m in reversed(self.messages.get(r, [])):
                    scanned += 1
                    if scanned > self._DUP_SCAN_MAX_MESSAGES:
                        return False
                    m_mid = getattr(m, "mid", None)
                    if isinstance(m_mid, (bytes, bytearray)) and bytes(m_mid) == mid_b:
                        m.dup_count = int(getattr(m, "dup_count", 1) or 1) + 1
                        self.manager._notify_messages(self, m)
                        found = m
                        break
                if found is not None:
                    break
        if found is None:
            return False
        count = int(getattr(found, "dup_count", 1) or 1)
        if count in DUP_WARN_COUNTS:
            # A row that keeps growing means a peer is redelivering the
            # same envelope over and over, which is the wire spam pattern
            # the repeat badge exists to expose.
            self._log(
                "message redelivered "
                + str(count)
                + " times in #"
                + str(found.room)
                + " from "
                + self._short_hash(found.src),
                RNS.LOG_WARNING,
            )
        self._append_history(found.room, found)
        self._clean_history()
        return True

    @staticmethod
    def _short_hash(value):
        if isinstance(value, (bytes, bytearray)) and value:
            return bytes(value).hex()[:12]
        return "unknown"
