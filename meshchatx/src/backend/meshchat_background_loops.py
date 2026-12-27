# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import contextlib
import gc
import sys
import time
from datetime import UTC, datetime, timedelta

import RNS

from meshchatx.src.backend import traffic_stats
from meshchatx.src.backend.async_utils import call_soon_threadsafe_or_none
from meshchatx.src.backend.limited_bandwidth import (
    clamp_periodic_mesh_interval,
    crawler_runtime_enabled,
    limited_bandwidth_enabled,
)
from meshchatx.src.backend.meshchat_utils import (
    interval_action_due,
    propagation_sync_is_terminal,
)
from meshchatx.src.backend.nomadnet_downloader import (
    NomadnetPageDownloader,
    nomad_link_identity_kwargs,
)

# Bound each crawler announce sweep so a large announce table cannot
# stall the shared identity loop with unbounded SQLite work.
CRAWLER_ANNOUNCE_SWEEP_LIMIT = 256
ANNOUNCE_LOOP_SLEEP_SECONDS = 5
ANNOUNCE_IFACE_SAMPLE_TICKS = 4
ANNOUNCE_GC_TICKS = 60
CRAWLER_IDLE_SLEEP_SECONDS = 5
PROPAGATION_IDLE_SLEEP_SECONDS = 15
PROPAGATION_ACTIVE_SLEEP_SECONDS = 1


class ReticulumMeshChatBackgroundLoopsMixin:
    async def announce_loop(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        gc_counter = 0
        iface_tick = 0

        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                now = time.time()
                should_announce = interval_action_due(
                    ctx.config.auto_announce_enabled.get(),
                    ctx.config.last_announced_at.get(),
                    clamp_periodic_mesh_interval(
                        ctx.config,
                        ctx.config.auto_announce_interval_seconds.get(),
                    ),
                    now,
                )

                # announce
                if should_announce:
                    await self.announce(context=ctx)

                    # also announce forwarding aliases if any
                    if ctx.forwarding_manager:
                        await asyncio.to_thread(
                            ctx.forwarding_manager.announce_aliases,
                        )

                # Feed the traffic flood guard a wire sample through the bounded
                # interface stats path. Catches residual floods (announces, path
                # requests, forwarding) that component attribution cannot see.
                iface_tick += 1
                if iface_tick >= ANNOUNCE_IFACE_SAMPLE_TICKS:
                    iface_tick = 0
                    with contextlib.suppress(Exception):
                        stats_payload = await self._aget_interface_stats_payload()
                        traffic_stats.get_meter().sample_interfaces(
                            stats_payload.get("interfaces") or [],
                        )

                gc_counter += 1
                if gc_counter >= ANNOUNCE_GC_TICKS:
                    gc_counter = 0
                    try:
                        await asyncio.to_thread(
                            self.memory_pressure.run_periodic_cleanup,
                        )
                    except Exception as exc:
                        print(f"[memory_pressure] periodic cleanup error: {exc}")
                    # Python 3.14+ incremental GC: with threshold[2]==0 full gen2
                    # collections are never scheduled automatically, so force one.
                    if sys.version_info >= (3, 14) and gc.get_threshold()[2] == 0:
                        await asyncio.to_thread(gc.collect, 2)
                    else:
                        await asyncio.to_thread(gc.collect)
            except Exception as exc:
                print(f"Error in announce loop for {ctx.identity_hash}: {exc}")

            await asyncio.sleep(ANNOUNCE_LOOP_SLEEP_SECONDS)

    async def _memory_diag_snapshot_loop(self):
        if not self._mem_diag:
            return
        while self.running and self._mem_diag.enabled:
            try:
                await asyncio.to_thread(self._mem_diag.snapshot)
                n = self._mem_diag.total_snapshots
                if n % 12 == 0:
                    report = await asyncio.to_thread(
                        self._mem_diag.diff_snapshots,
                        top_n=10,
                    )
                    if report:
                        growth = sum(r["size_mib"] for r in report)
                        print(
                            f"[mem_diag] Snapshot #{n}: +{growth:.2f} MiB "
                            f"growth in top {len(report)} sites",
                        )
            except Exception as exc:
                print(f"[mem_diag] Snapshot error: {exc}")
            await asyncio.sleep(300)  # every 5 minutes

    async def announce_sync_propagation_nodes(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        router = ctx.message_router
        sync_start_time = None
        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                auto_sync_interval_seconds = clamp_periodic_mesh_interval(
                    ctx.config,
                    ctx.config.lxmf_preferred_propagation_node_auto_sync_interval_seconds.get(),
                )
                last_synced_at = (
                    ctx.config.lxmf_preferred_propagation_node_last_synced_at.get()
                )
                outbound_node = (
                    router.get_outbound_propagation_node() if router else None
                )
                should_sync = outbound_node is not None and interval_action_due(
                    auto_sync_interval_seconds is not None
                    and auto_sync_interval_seconds > 0,
                    last_synced_at,
                    auto_sync_interval_seconds,
                    time.time(),
                )

                if should_sync and sync_start_time is None:
                    started = await self.sync_propagation_nodes(context=ctx)
                    if started:
                        sync_start_time = time.monotonic()

                if sync_start_time is not None and router:
                    state = router.propagation_transfer_state
                    elapsed = time.monotonic() - sync_start_time
                    path_stuck = (
                        state == router.PR_PATH_REQUESTED
                        and outbound_node is not None
                        and not RNS.Transport.has_path(outbound_node)
                        and elapsed > 45.0
                    )
                    if propagation_sync_is_terminal(state):
                        if state != router.PR_IDLE:
                            self.stop_propagation_node_sync(context=ctx)
                            with contextlib.suppress(Exception):
                                router.propagation_transfer_state = router.PR_IDLE
                                router.propagation_transfer_progress = 0.0
                        ctx.config.lxmf_preferred_propagation_node_last_synced_at.set(
                            int(time.time()),
                        )
                        await self.send_config_to_websocket_clients(context=ctx)
                        sync_start_time = None
                    elif path_stuck or elapsed > 120:
                        self.stop_propagation_node_sync(context=ctx)
                        with contextlib.suppress(Exception):
                            router.propagation_transfer_state = router.PR_IDLE
                        ctx.config.lxmf_preferred_propagation_node_last_synced_at.set(
                            int(time.time()),
                        )
                        await self.send_config_to_websocket_clients(context=ctx)
                        sync_start_time = None
            except Exception as exc:
                print(
                    f"Error in propagation sync loop for {ctx.identity_hash}: {exc}",
                )

            # Watch an active transfer every second. Idle autosync only needs
            # to notice a due interval, and the stored interval is minutes.
            if sync_start_time is not None:
                await asyncio.sleep(PROPAGATION_ACTIVE_SLEEP_SECONDS)
            else:
                await asyncio.sleep(PROPAGATION_IDLE_SLEEP_SECONDS)

    async def crawler_loop(self, session_id, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        while self.running and ctx.running and ctx.session_id == session_id:
            try:
                if crawler_runtime_enabled(ctx.config):
                    crawler = getattr(ctx, "crawler_manager", None)
                    homepage = (
                        ctx.config.nomad_default_page_path.get() or "/page/index.mu"
                    )
                    max_retries = ctx.config.crawler_max_retries.get()
                    max_concurrent = max(
                        1,
                        min(2, int(ctx.config.crawler_max_concurrent.get() or 1)),
                    )

                    def _sweep_crawler_db(
                        crawler=crawler,
                        homepage=homepage,
                        max_retries=max_retries,
                        max_concurrent=max_concurrent,
                    ):
                        # Sweep announced nodes. Policy decides whether to queue.
                        known_nodes = ctx.database.announces.get_announces(
                            aspect="nomadnetwork.node",
                            limit=CRAWLER_ANNOUNCE_SWEEP_LIMIT,
                        )
                        for node in known_nodes:
                            if (
                                not self.running
                                or not ctx.running
                                or ctx.session_id != session_id
                            ):
                                break
                            dest = node["destination_hash"]
                            if crawler:
                                crawler.queue_if_allowed(
                                    dest,
                                    homepage,
                                    depth=0,
                                    announced_recently=True,
                                )
                            else:
                                self.queue_crawler_task(dest, homepage, context=ctx)

                        ctx.database.misc.reset_stale_crawl_tasks(180)
                        if crawler:
                            return crawler.select_next_tasks(
                                max_retries=max_retries,
                                max_concurrent=max_concurrent,
                            )
                        return ctx.database.misc.get_pending_or_failed_crawl_tasks(
                            max_retries=max_retries,
                            max_concurrent=max_concurrent,
                        )

                    tasks = await asyncio.to_thread(_sweep_crawler_db)

                    if tasks and self.running and ctx.running:
                        await asyncio.gather(
                            *[
                                self.process_crawler_task(task, context=ctx)
                                for task in tasks
                            ],
                        )

            except Exception as e:
                print(f"Error in crawler loop for {ctx.identity_hash}: {e}")

            # Wait 60s between policy sweeps (was 30s). Less mesh load.
            waited = 0
            while waited < 60:
                if not self.running or not ctx.running or ctx.session_id != session_id:
                    return
                await asyncio.sleep(CRAWLER_IDLE_SLEEP_SECONDS)
                waited += CRAWLER_IDLE_SLEEP_SECONDS

    async def process_crawler_task(self, task, context=None):
        ctx = context or self.current_context
        try:
            await self._process_crawler_task(task, context=ctx)
        except BaseException:
            if ctx and isinstance(task, dict) and task.get("id") is not None:
                with contextlib.suppress(Exception):
                    await asyncio.to_thread(
                        ctx.database.misc.fail_crawl_task_if_crawling,
                        task["id"],
                    )
            raise

    async def _process_crawler_task(self, task, context=None):
        ctx = context or self.current_context
        if not ctx:
            return

        if limited_bandwidth_enabled(ctx.config):
            return
        crawler = getattr(ctx, "crawler_manager", None)
        if crawler is not None:
            crawler.own_destination_hashes = self._own_nomad_destination_hashes()
        task_id = task["id"]
        destination_hash = task["destination_hash"]
        page_path = task["page_path"]
        depth = int(task.get("depth") or 0)

        if crawler and destination_hash in crawler.own_destination_hashes:
            await asyncio.to_thread(
                ctx.database.misc.update_crawl_task,
                task_id,
                status="cancelled",
                updated_at=datetime.now(UTC),
            )
            return

        if crawler and await asyncio.to_thread(crawler.is_opted_out, destination_hash):
            await asyncio.to_thread(
                ctx.database.misc.update_crawl_task,
                task_id,
                status="cancelled",
                updated_at=datetime.now(UTC),
            )
            return

        if crawler and not await asyncio.to_thread(
            crawler.node_may_request_today,
            destination_hash,
        ):
            # Defer until the daily slot opens.
            await asyncio.to_thread(
                ctx.database.misc.update_crawl_task,
                task_id,
                status="pending",
                next_retry_at=datetime.now(UTC) + timedelta(hours=6),
                updated_at=datetime.now(UTC),
            )
            return

        if crawler:
            ok, reason, hops = crawler.path_ready_for_crawl(destination_hash)
            if not ok:
                if reason == "no_path":
                    await asyncio.to_thread(
                        ctx.database.misc.update_crawl_task,
                        task_id,
                        status="pending",
                        next_retry_at=datetime.now(UTC) + timedelta(minutes=15),
                        updated_at=datetime.now(UTC),
                    )
                    return
                await asyncio.to_thread(
                    crawler.mark_node_requested,
                    destination_hash,
                    hops=hops if hops < 64 else None,
                    skipped_reason=reason,
                )
                await asyncio.to_thread(
                    ctx.database.misc.update_crawl_task,
                    task_id,
                    status="skipped",
                    updated_at=datetime.now(UTC),
                )
                return
        else:
            hops = 0

        await asyncio.to_thread(
            ctx.database.misc.update_crawl_task,
            task_id,
            status="crawling",
            last_retry_at=datetime.now(UTC),
        )

        print(
            f"Crawler: Archiving {destination_hash}:{page_path} "
            f"(Attempt {task['retry_count'] + 1}, depth={depth})",
        )

        done_event = asyncio.Event()
        loop = asyncio.get_running_loop()
        success = [False]
        content_received = [None]
        failure_reason = ["timeout"]
        started = time.monotonic()

        def on_success(content):
            success[0] = True
            content_received[0] = content
            # RNS request callbacks fire on the transport thread, so the
            # asyncio.Event must be set through the owning loop.
            call_soon_threadsafe_or_none(loop, done_event.set)

        def on_failure(reason):
            failure_reason[0] = reason
            call_soon_threadsafe_or_none(loop, done_event.set)

        def on_progress(progress):
            pass

        downloader = NomadnetPageDownloader(
            destination_hash=bytes.fromhex(destination_hash),
            page_path=page_path,
            data=None,
            on_page_download_success=on_success,
            on_page_download_failure=on_failure,
            on_progress_update=on_progress,
            timeout=120,
            max_bytes=2 * 1024 * 1024,
            reticulum=getattr(self, "reticulum", None),
            traffic_component=traffic_stats.COMPONENT_CRAWLER,
            **nomad_link_identity_kwargs(
                self,
                bytes.fromhex(destination_hash),
                private=False,
            ),
        )

        download_task = None
        try:
            download_task = asyncio.create_task(downloader.download())
            try:
                await asyncio.wait_for(done_event.wait(), timeout=180)
            except TimeoutError:
                failure_reason[0] = "timeout"
                downloader.cancel()
            await download_task
        except asyncio.CancelledError:
            with contextlib.suppress(Exception):
                downloader.cancel()
            if download_task is not None and not download_task.done():
                download_task.cancel()
                with contextlib.suppress(asyncio.CancelledError, Exception):
                    await download_task
            raise
        except Exception as e:
            print(
                f"Crawler: Error during download for {destination_hash}:{page_path}: {e}",
            )
            failure_reason[0] = str(e)
            done_event.set()
            with contextlib.suppress(Exception):
                downloader.cancel()
            if download_task is not None and not download_task.done():
                download_task.cancel()
                with contextlib.suppress(asyncio.CancelledError, Exception):
                    await download_task

        elapsed_ms = (time.monotonic() - started) * 1000.0
        rtt_ms = None
        try:
            from meshchatx.src.backend.crawler_manager import link_rtt_ms
            from meshchatx.src.backend.nomadnet_downloader import get_cached_active_link

            link = get_cached_active_link(bytes.fromhex(destination_hash))
            rtt_ms = link_rtt_ms(link)
        except Exception:
            rtt_ms = None
        if rtt_ms is None:
            # Wall time for a single page request is a coarse stand-in.
            rtt_ms = elapsed_ms

        if crawler:
            await asyncio.to_thread(
                crawler.mark_node_requested,
                destination_hash,
                rtt_ms=rtt_ms,
                hops=hops if isinstance(hops, int) else None,
            )

        if crawler and crawler.rtt_exceeds_limit(rtt_ms):
            print(
                f"Crawler: Skipping {destination_hash} (RTT {rtt_ms:.0f}ms above limit)",
            )
            await asyncio.to_thread(
                crawler.mark_node_requested,
                destination_hash,
                rtt_ms=rtt_ms,
                hops=hops if isinstance(hops, int) else None,
                skipped_reason="rtt",
            )
            await asyncio.to_thread(
                ctx.database.misc.update_crawl_task,
                task_id,
                status="skipped",
                updated_at=datetime.now(UTC),
            )
            return

        if success[0]:
            content = content_received[0] or ""
            from meshchatx.src.backend.crawler_manager import content_signals_nocrawl

            if content_signals_nocrawl(content):
                print(f"Crawler: Node {destination_hash} signalled nocrawl")
                if crawler:
                    await asyncio.to_thread(
                        crawler.record_opt_out,
                        destination_hash,
                        reason="page_signal",
                        source="signal",
                    )
                await asyncio.to_thread(
                    ctx.database.misc.update_crawl_task,
                    task_id,
                    status="cancelled",
                    updated_at=datetime.now(UTC),
                )
                return

            print(f"Crawler: Successfully archived {destination_hash}:{page_path}")
            await asyncio.to_thread(
                self.archive_page,
                destination_hash,
                page_path,
                content,
                is_manual=False,
                context=ctx,
            )
            await asyncio.to_thread(
                ctx.database.misc.update_crawl_task,
                task_id,
                status="completed",
                updated_at=datetime.now(UTC),
            )
            if crawler:
                # A successful crawl clears the previous skipped_reason so the
                # node is not reported as skipped after it worked.
                def _record_success_and_queue_children():
                    crawler.database.misc.upsert_crawl_node_stats(
                        destination_hash,
                        pages_indexed=crawler.pages_indexed_for_node(destination_hash),
                        clear_skipped_reason=True,
                    )
                    for child in crawler.discover_child_paths(
                        destination_hash,
                        content,
                        parent_depth=depth,
                        parent_path=page_path,
                    ):
                        crawler.queue_if_allowed(
                            destination_hash,
                            child,
                            depth=depth + 1,
                            announced_recently=True,
                        )

                await asyncio.to_thread(_record_success_and_queue_children)
        else:
            print(
                f"Crawler: Failed to archive {destination_hash}:{page_path} - {failure_reason[0]}",
            )
            retry_count = task["retry_count"] + 1
            retry_delay = ctx.config.crawler_retry_delay_seconds.get()
            backoff_delay = retry_delay * (2 ** (retry_count - 1))
            next_retry_at = datetime.now(UTC) + timedelta(seconds=backoff_delay)
            await asyncio.to_thread(
                ctx.database.misc.update_crawl_task,
                task_id,
                status="failed",
                retry_count=retry_count,
                next_retry_at=next_retry_at,
                updated_at=datetime.now(UTC),
            )
