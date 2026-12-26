# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import contextlib
import threading
import time

from meshchatx.src.backend.constants import ANNOUNCE_SEND_MIN_INTERVAL_SECONDS
from meshchatx.src.backend.lxmf_sieve import (
    first_matching_lxmf_sieve_rule,
    parse_lxmf_sieve_filters_json,
)
from meshchatx.src.backend.memory_pressure import prune_lxmf_incoming_timestamps
from meshchatx.src.backend.message_blocklist import (
    first_matching_blocklist_entry,
    parse_message_blocklist_json,
)


class ReticulumMeshChatLxmfSieveMixin:
    def _config_change_announce_state(self):
        lock = getattr(self, "_config_change_announce_lock", None)
        if lock is None:
            # Tests often instantiate with __new__ rather than the full app
            # constructor; keep the helper safe on those partial objects.
            lock = threading.RLock()
            self._config_change_announce_lock = lock
            self._config_change_announce_last = {}
            self._config_change_announce_pending = {}
            self._config_change_announce_timers = {}
        return (
            lock,
            self._config_change_announce_last,
            self._config_change_announce_pending,
            self._config_change_announce_timers,
        )

    def _emit_lxmf_delivery_config_announce(self, ctx) -> None:
        if not ctx or not getattr(ctx, "running", True):
            return
        if not getattr(ctx, "message_router", None):
            return
        destination = getattr(ctx, "local_lxmf_destination", None)
        if destination is None:
            return
        destination.display_name = ctx.config.display_name.get()
        ctx.message_router.announce(destination_hash=destination.hash)

    def _emit_propagation_config_announce(self, ctx) -> None:
        if not ctx or not getattr(ctx, "running", True):
            return
        if not getattr(ctx, "message_router", None):
            return
        if ctx.config.lxmf_local_propagation_node_enabled.get():
            ctx.message_router.announce_propagation_node()

    def _cancel_config_change_announce_timers(self) -> None:
        """Cancel pending debounced config-change announce timers."""
        lock, _last, pending, timers = self._config_change_announce_state()
        with lock:
            active_timers = list(timers.values())
            timers.clear()
            pending.clear()
        for timer in active_timers:
            with contextlib.suppress(Exception):
                timer.cancel()

    def _flush_config_change_announce(self, key) -> None:
        lock, last, pending, timers = self._config_change_announce_state()
        with lock:
            emit = pending.pop(key, None)
            timers.pop(key, None)
            if emit is None:
                return
            last[key] = time.monotonic()
        with contextlib.suppress(Exception):
            emit()

    def _queue_config_change_announce(self, ctx, kind: str) -> None:
        """Emit or trailing-edge debounce a config-change announce.

        Stamp-cost saves are legitimate one-offs, but a settings form can save
        several controls in quick succession. The first announce goes out
        immediately; repeats inside the floor collapse into one trailing
        announce that reads the then-current router/config state instead of
        dropping the final value. A recent full app announce also counts as
        the leading edge because it already put the same destination on air.
        """
        if not ctx:
            return
        if kind == "propagation":
            emit = lambda: self._emit_propagation_config_announce(ctx)  # noqa: E731
        else:
            emit = lambda: self._emit_lxmf_delivery_config_announce(ctx)  # noqa: E731

        identity_key = str(getattr(ctx, "identity_hash", None) or "current")
        key = (identity_key, kind)
        now = time.monotonic()
        floor = float(ANNOUNCE_SEND_MIN_INTERVAL_SECONDS)
        lock, last, pending, timers = self._config_change_announce_state()

        with lock:
            last_at = last.get(key, float("-inf"))
            try:
                full_last = ctx.config.last_announced_at.get()
                if full_last is not None:
                    full_age = time.time() - float(full_last)
                    if 0 <= full_age < floor:
                        last_at = max(last_at, now - full_age)
            except (TypeError, ValueError):
                pass

            elapsed = now - last_at
            if elapsed >= floor:
                last[key] = now
                send_now = True
            else:
                pending[key] = emit
                send_now = False
                if key not in timers:
                    delay = max(0.1, floor - elapsed)
                    timer = threading.Timer(
                        delay,
                        self._flush_config_change_announce,
                        args=(key,),
                    )
                    timer.daemon = True
                    timers[key] = timer
                    timer.start()

        if send_now:
            with contextlib.suppress(Exception):
                emit()

    def _apply_lxmf_flood_stamp_cost(self, cost: int, context=None) -> None:
        """Apply the given inbound stamp cost for flood protection and re-announce."""
        ctx = context or self.current_context
        if not ctx or not ctx.message_router or not ctx.local_lxmf_destination:
            return
        cost = max(0, min(254, cost))
        if cost < 1:
            cost = 0
        ctx.config.lxmf_inbound_stamp_cost.set(cost)
        ctx.message_router.set_inbound_stamp_cost(
            ctx.local_lxmf_destination.hash,
            cost,
        )
        if cost > 0:
            ctx.message_router.enforce_stamps()
        elif hasattr(ctx.message_router, "ignore_stamps"):
            ctx.message_router.ignore_stamps()
        self._queue_config_change_announce(ctx, "lxmf_delivery")

    def _lxmf_flood_state_owner(self, ctx):
        """Object holding flood-protection state for ctx.

        Real IdentityContext objects carry their own copy so an identity
        hotswap or reload cannot inherit another identity's flood
        bookkeeping. Test doubles and legacy contexts without a real
        timestamp list share the application-level fields; the isinstance
        check keeps MagicMock contexts (which auto-vivify any attribute)
        on the app-level path.
        """
        if ctx is not None and isinstance(
            getattr(ctx, "_lxmf_incoming_timestamps", None),
            list,
        ):
            return ctx
        return self

    _LXMF_REDELIVERY_DEDUP_TTL = 3600.0
    _LXMF_REDELIVERY_DEDUP_MAX = 8192

    def _lxmf_delivery_already_seen(self, ctx, hash_hex: str) -> bool:
        """Record an inbound LXMF message hash; True on redelivery.

        LXMF can deliver the same message more than once (allow_duplicate
        retries, multi-path arrival). The DB upsert is idempotent, but
        forwarding and client broadcasts must not repeat, so callers gate
        those on this check. State lives on the same per-context owner as
        the flood timestamps and shares its lock.
        """
        if not hash_hex:
            return False
        owner = self._lxmf_flood_state_owner(ctx)
        now = time.time()
        with self._lxmf_flood_lock:
            seen = getattr(owner, "_lxmf_delivery_seen", None)
            if not isinstance(seen, dict):
                seen = {}
                owner._lxmf_delivery_seen = seen
            if hash_hex in seen:
                seen[hash_hex] = now
                return True
            if len(seen) >= self._LXMF_REDELIVERY_DEDUP_MAX:
                cutoff = now - self._LXMF_REDELIVERY_DEDUP_TTL
                for key in [k for k, ts in seen.items() if ts < cutoff]:
                    del seen[key]
                # Still full of fresh entries: evict the oldest quarter.
                # dict preserves insertion order, so the head is oldest.
                if len(seen) >= self._LXMF_REDELIVERY_DEDUP_MAX:
                    for key in list(seen)[: self._LXMF_REDELIVERY_DEDUP_MAX // 4]:
                        del seen[key]
            seen[hash_hex] = now
            return False

    def _check_lxmf_flood_protection(self, context=None) -> None:
        """Check incoming LXMF message rate and auto-adjust stamp cost if flooding."""
        ctx = context or self.current_context
        if not ctx or not ctx.config:
            return
        if not ctx.config.lxmf_flood_protection_enabled.get():
            return
        # Do not interfere when block strangers is active (it uses max stamp)
        if ctx.config.block_all_from_strangers.get():
            return

        owner = self._lxmf_flood_state_owner(ctx)
        with self._lxmf_flood_lock:
            now = time.time()
            owner._lxmf_incoming_timestamps = prune_lxmf_incoming_timestamps(
                owner._lxmf_incoming_timestamps,
                now=now,
            )
            msgs_per_minute = len(
                [t for t in owner._lxmf_incoming_timestamps if now - t <= 60.0],
            )

            threshold = ctx.config.lxmf_flood_threshold_per_minute.get()
            max_cost = ctx.config.lxmf_flood_max_stamp_cost.get()
            current_cost = ctx.config.lxmf_inbound_stamp_cost.get()
            current_cost = max(current_cost, 0)

            # Determine base cost (the normal non-flood cost)
            if owner._flood_protection_current_cost is not None:
                base_cost = owner._flood_protection_current_cost
            else:
                base_cost = current_cost

            if msgs_per_minute > threshold:
                # Flood detected: bump stamp cost
                new_cost = min(current_cost + 2, max_cost)
                if new_cost != current_cost:
                    print(
                        f"LXMF flood detected: {msgs_per_minute} msg/min "
                        f"(threshold {threshold}). Raising stamp cost from "
                        f"{current_cost} to {new_cost}.",
                    )
                    if owner._flood_protection_current_cost is None:
                        owner._flood_protection_current_cost = base_cost
                    owner._flood_protection_last_bump_time = now
                    self._apply_lxmf_flood_stamp_cost(new_cost, context=ctx)
            elif current_cost > base_cost:
                cooldown = ctx.config.lxmf_flood_cooldown_seconds.get()
                if now - owner._flood_protection_last_bump_time > cooldown:
                    # Step down by 1 toward base cost
                    new_cost = max(current_cost - 1, base_cost)
                    if new_cost != current_cost:
                        print(
                            f"LXMF flood subsided: {msgs_per_minute} msg/min. "
                            f"Lowering stamp cost from {current_cost} to {new_cost}.",
                        )
                        self._apply_lxmf_flood_stamp_cost(new_cost, context=ctx)
                    if new_cost == base_cost:
                        owner._flood_protection_current_cost = None
                        owner._flood_protection_last_bump_time = 0

    async def lxmf_flood_protection_cooldown_loop(self, session_id, context=None):
        """Background loop to step down flood protection stamp cost during quiet periods."""
        ctx = context or self.current_context
        if not ctx:
            return
        await asyncio.sleep(60)
        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                self._check_lxmf_flood_protection(context=ctx)
            except Exception as e:
                print(f"lxmf_flood_protection_cooldown_loop error: {e}")
            await asyncio.sleep(30)

    def _collect_lxmf_sieve_peer_haystack(
        self,
        peer_hash: str,
        context=None,
        contact=None,
    ) -> str:
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return ""
        parts: list[str] = []
        nm = self.get_lxmf_conversation_name(peer_hash, default_name="")
        if nm:
            parts.append(str(nm))
        custom = self.get_custom_destination_display_name(peer_hash)
        if custom:
            parts.append(str(custom))
        if contact is None:
            contact = ctx.database.contacts.get_contact_by_identity_hash(peer_hash)
        if contact:
            if contact.get("name"):
                parts.append(str(contact["name"]))
            if contact.get("lxmf_address"):
                parts.append(str(contact["lxmf_address"]))
        return " ".join(parts)

    def _lxmf_sieve_message_haystack(
        self,
        message_title: str | bytes | None,
        message_content: str | bytes | None,
    ) -> str | None:
        if message_title is None and message_content is None:
            return None

        def norm(x):
            if x is None:
                return ""
            if isinstance(x, bytes):
                return x.decode("utf-8", errors="replace")
            return str(x)

        t = norm(message_title).strip()
        c = norm(message_content).strip()
        if not t and not c:
            return ""
        return f"{t} {c}".strip()

    def _evaluate_lxmf_sieve_for_peer(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ):
        ctx = context or self.current_context
        if not ctx or not ctx.config:
            return None
        raw = ctx.config.lxmf_sieve_filters_json.get()
        rules = parse_lxmf_sieve_filters_json(raw)
        contact = ctx.database.contacts.get_contact_by_identity_hash(peer_hash)
        is_contact = bool(contact)
        haystack = self._collect_lxmf_sieve_peer_haystack(
            peer_hash,
            context=ctx,
            contact=contact,
        )
        msg_hs = self._lxmf_sieve_message_haystack(message_title, message_content)
        return first_matching_lxmf_sieve_rule(
            rules,
            haystack,
            is_contact=is_contact,
            message_haystack=msg_hs,
        )

    def _lxmf_sieve_suppresses_notifications(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ) -> bool:
        m = self._evaluate_lxmf_sieve_for_peer(
            peer_hash,
            context=context,
            message_title=message_title,
            message_content=message_content,
        )
        if not m:
            return False
        return m.get("action") in ("hide", "ignore", "banish")

    def _lxmf_sieve_hides_peer(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ) -> bool:
        m = self._evaluate_lxmf_sieve_for_peer(
            peer_hash,
            context=context,
            message_title=message_title,
            message_content=message_content,
        )
        return bool(m and m.get("action") == "hide")

    def _apply_lxmf_sieve_folder_rule(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ):
        m = self._evaluate_lxmf_sieve_for_peer(
            peer_hash,
            context=context,
            message_title=message_title,
            message_content=message_content,
        )
        if not m or m.get("action") != "folder":
            return
        fid = m.get("folder_id")
        if fid is None:
            return
        try:
            fid_int = int(fid)
        except (TypeError, ValueError):
            return
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return
        try:
            ctx.database.messages.move_conversation_to_folder(peer_hash, fid_int)
        except Exception as e:
            print(f"lxmf sieve folder rule failed: {e}")

    def _apply_lxmf_sieve_banish_rule(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ):
        m = self._evaluate_lxmf_sieve_for_peer(
            peer_hash,
            context=context,
            message_title=message_title,
            message_content=message_content,
        )
        if not m or m.get("action") != "banish":
            return
        self.banish_lxmf_peer(peer_hash, context=context)

    def _apply_message_blocklist_banish_rule(
        self,
        peer_hash: str,
        context=None,
        *,
        message_title=None,
        message_content=None,
    ):
        ctx = context or self.current_context
        if not ctx or not ctx.config:
            return
        if not ctx.config.message_blocklist_enabled.get():
            return
        raw = ctx.config.message_blocklist_json.get()
        blocklist = parse_message_blocklist_json(raw)
        contact = None
        is_contact = False
        if ctx.database:
            contact = ctx.database.contacts.get_contact_by_identity_hash(peer_hash)
            is_contact = bool(contact)
        haystack = self._collect_lxmf_sieve_peer_haystack(
            peer_hash,
            context=ctx,
            contact=contact,
        )
        msg_hs = self._lxmf_sieve_message_haystack(message_title, message_content)
        match = first_matching_blocklist_entry(
            blocklist,
            haystack,
            is_contact=is_contact,
            message_haystack=msg_hs,
        )
        if not match:
            return
        print(
            f"Message blocklist matched entry {match.get('entry_id')} for {peer_hash}; banishing",
        )
        self.banish_lxmf_peer(peer_hash, context=ctx)

    # get hash of current icon appearance configuration
