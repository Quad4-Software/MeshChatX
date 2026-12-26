# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import contextlib
import logging
import time

from meshchatx.src.backend.constants import (
    ANNOUNCE_SEND_MIN_INTERVAL_SECONDS,
    MANUAL_ANNOUNCE_MIN_INTERVAL_SECONDS,
)
from meshchatx.src.backend.limited_bandwidth import telemetry_request_minimum_interval
from meshchatx.src.backend.meshchat_utils import (
    interval_action_due,
    propagation_sync_idle_like,
)
from meshchatx.src.backend.telemetry_request_policy import (
    effective_request_interval,
    is_request_paused,
)

logger = logging.getLogger("meshchatx")


class ReticulumMeshChatMaintenanceLoopsMixin:
    # auto backup loop
    async def auto_backup_loop(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        # wait 5 minutes before first backup
        await asyncio.sleep(300)

        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                if not self.emergency:
                    logger.info(
                        "Performing scheduled auto-backup for %s...",
                        ctx.identity_hash,
                    )
                    max_count = ctx.config.backup_max_count.get()
                    await asyncio.to_thread(
                        ctx.database.backup_database,
                        ctx.storage_path,
                        max_count=max_count,
                    )
            except Exception:
                logger.exception("Auto-backup failed")

            # Sleep for 12 hours
            await asyncio.sleep(12 * 3600)

    async def local_message_retention_loop(self, session_id, context=None):
        from meshchatx.src.backend import local_message_retention as lmr

        ctx = context or self.current_context
        if not ctx:
            return
        await asyncio.sleep(lmr.LOCAL_RETENTION_STARTUP_GRACE_SECONDS)
        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                if not ctx.config.local_message_auto_delete_enabled.get():
                    await asyncio.sleep(300)
                    continue
                now = time.time()
                if not interval_action_due(
                    True,
                    ctx.config.local_message_auto_delete_last_run_at.get(),
                    lmr.RETENTION_CHECK_INTERVAL_SECONDS,
                    now,
                ):
                    await asyncio.sleep(60)
                    continue
                v = ctx.config.local_message_auto_delete_value.get() or 30
                u = ctx.config.local_message_auto_delete_unit.get() or "days"

                def _cancel_outbound(h):
                    try:
                        ctx.message_router.cancel_outbound(h)
                    except Exception:
                        pass

                _cancel = _cancel_outbound if ctx.message_router is not None else None
                await asyncio.to_thread(
                    lmr.apply_local_message_retention,
                    ctx.database.messages,
                    _cancel,
                    value=int(v),
                    unit=str(u),
                    now=now,
                )
                ctx.config.local_message_auto_delete_last_run_at.set(int(now))
            except Exception as e:
                print(f"local_message_retention_loop failed: {e}")
            await asyncio.sleep(60)

    async def telemetry_tracking_loop(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                # Only run if telemetry is enabled globally
                if not ctx.config.telemetry_enabled.get():
                    await asyncio.sleep(60)
                    continue

                # Get all tracked peers
                tracked_peers = await asyncio.to_thread(
                    ctx.database.telemetry.get_tracked_peers,
                )
                now = time.time()

                for peer in tracked_peers:
                    dest_hash = peer["destination_hash"]
                    unanswered = peer.get("unanswered_count") or 0
                    # Peers that never answer are backed off to a daily
                    # request and then paused; a telemetry response resets
                    # the counter and re-arms them automatically.
                    if is_request_paused(unanswered):
                        continue
                    interval = effective_request_interval(
                        peer.get("interval_seconds", 60),
                        unanswered,
                        minimum_interval_seconds=telemetry_request_minimum_interval(
                            ctx.config,
                        ),
                    )
                    last_req = peer.get("last_request_at")

                    if last_req is None or now - last_req >= interval:
                        print(f"Sending telemetry request to tracked peer: {dest_hash}")
                        # Count the attempt before the network send. send_message
                        # can raise after a long path-discovery timeout for an
                        # offline peer; that is still an unanswered request and
                        # must advance the backoff/pause ladder. Sending then
                        # runs as its own task so one slow unreachable peer does
                        # not serialize the whole tracking loop behind it.
                        await asyncio.to_thread(
                            ctx.database.telemetry.mark_request_sent,
                            dest_hash,
                            now,
                        )
                        task = asyncio.create_task(
                            self._send_telemetry_tracking_request(dest_hash, ctx),
                        )
                        tasks = getattr(self, "_telemetry_request_tasks", None)
                        if not isinstance(tasks, set):
                            tasks = self._telemetry_request_tasks = set()
                        tasks.add(task)
                        task.add_done_callback(tasks.discard)

            except Exception as e:
                print(f"Telemetry tracking loop error: {e}")

            # Check every 10 seconds. If the context was stopped while peer
            # work was being scheduled, exit promptly instead of parking in
            # one final sleep for a dead identity session.
            if self.running and ctx.running and ctx.session_id == session_id:
                await asyncio.sleep(10)

    # handle announcing
    async def announce(self, context=None, force=False):
        if self.demo_mode:
            return False
        ctx = context or self.current_context
        if not ctx:
            return False

        # The periodic loop has a fifteen-minute scheduler floor, but API and
        # internal callers can invoke this method directly. Keep a send-edge
        # floor here as well. Manual user triggers may use a shorter floor via
        # force=True; automatic callers get the longer anti-burst floor.
        now = time.time()
        floor = (
            MANUAL_ANNOUNCE_MIN_INTERVAL_SECONDS
            if force
            else ANNOUNCE_SEND_MIN_INTERVAL_SECONDS
        )
        try:
            last_announced_at = ctx.config.last_announced_at.get()
            last_announced_at = (
                float(last_announced_at) if last_announced_at is not None else None
            )
        except (TypeError, ValueError):
            last_announced_at = None
        if (
            last_announced_at is not None
            and last_announced_at <= now
            and now - last_announced_at < floor
        ):
            logger.debug(
                "Skipping announce for %s: last announce %.1fs ago (floor %ss)",
                getattr(ctx, "identity_hash", "<unknown>"),
                now - last_announced_at,
                floor,
            )
            return False

        # Reserve the slot before emitting so concurrent callers cannot both
        # pass the floor check. The websocket notification below is async, but
        # the Reticulum announces themselves are synchronous.
        ctx.config.last_announced_at.set(int(now))

        # send announce for lxmf (ensuring name is updated before announcing)
        def _emit_rns_announces():
            ctx.local_lxmf_destination.display_name = ctx.config.display_name.get()
            ctx.message_router.announce(
                destination_hash=ctx.local_lxmf_destination.hash,
            )

            # send announce for local propagation node (if enabled)
            if ctx.config.lxmf_local_propagation_node_enabled.get():
                ctx.message_router.announce_propagation_node()

            # send announce for telephone (can be disabled to reduce unsolicited
            # incoming telephony link attempts from public lxst.telephony announces)
            if ctx.config.telephone_announce_enabled.get():
                ctx.telephone_manager.announce(
                    display_name=ctx.config.display_name.get(),
                )

        await asyncio.to_thread(_emit_rns_announces)

        # tell websocket clients we just announced
        await self.send_announced_to_websocket_clients(context=ctx)
        return True

    # handle syncing propagation nodes
    async def sync_propagation_nodes(self, context=None, force=False):
        ctx = context or self.current_context
        if not ctx:
            return False

        router = ctx.message_router
        if not router:
            return False

        outbound_node = router.get_outbound_propagation_node()
        if outbound_node is None:
            return False

        state = router.propagation_transfer_state
        if propagation_sync_idle_like(state):
            if state == router.PR_COMPLETE:
                with contextlib.suppress(Exception):
                    router.propagation_transfer_state = router.PR_IDLE
                    router.propagation_transfer_progress = 0.0
        elif not force:
            return False
        else:
            self.stop_propagation_node_sync(context=ctx)
            settle_deadline = time.monotonic() + 5.0
            while time.monotonic() < settle_deadline:
                if router.propagation_transfer_state == router.PR_IDLE:
                    break
                await asyncio.sleep(0.2)
            else:
                with contextlib.suppress(Exception):
                    router.propagation_transfer_state = router.PR_IDLE

        self._begin_propagation_sync_metrics(context=ctx)

        ctx.config.lxmf_preferred_propagation_node_last_synced_at.set(int(time.time()))
        local_propagation_destination = getattr(
            router,
            "propagation_destination",
            None,
        )
        local_propagation_hash = getattr(local_propagation_destination, "hash", None)
        if (
            isinstance(outbound_node, (bytes, bytearray))
            and isinstance(local_propagation_hash, (bytes, bytearray))
            and bytes(outbound_node) == bytes(local_propagation_hash)
        ):
            # Local node selected as preferred: no transport path lookup is needed.
            # Mark sync as complete immediately to avoid getting stuck in PR_PATH_REQUESTED.
            with contextlib.suppress(Exception):
                router.propagation_transfer_state = router.PR_COMPLETE
                router.propagation_transfer_progress = 1.0
                router.propagation_transfer_last_result = 0
            await self.send_config_to_websocket_clients(context=ctx)
            return True

        # Kick off the LXMF request on a worker thread. Identity.recall and link
        # setup can block on multiprocessing pipes. Running inline would stall the
        # HTTP handler and race with cancel_propagation_node_requests (EOFError).
        propagation_task = asyncio.create_task(
            self._request_propagation_node_messages(context=ctx)
        )
        tasks = getattr(self, "_propagation_node_request_tasks", None)
        if tasks is None:
            tasks = self._propagation_node_request_tasks = set()
        tasks.add(propagation_task)
        propagation_task.add_done_callback(tasks.discard)

        await self.send_config_to_websocket_clients(context=ctx)
        return True
