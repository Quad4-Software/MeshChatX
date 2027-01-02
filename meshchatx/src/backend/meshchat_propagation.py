# SPDX-License-Identifier: 0BSD AND MIT


import contextlib
import logging
from datetime import UTC, datetime

import RNS

from meshchatx.src.backend import reticulum_pathfinding
from meshchatx.src.backend.meshchat_utils import list_inbound_deliveries

logger = logging.getLogger("meshchatx")


def _deregister_propagation_control_destination(router):
    """Drop a stale LXMF propagation control destination before re-registering.

    LXMRouter.enable_propagation() unconditionally registers its control
    destination with RNS.Transport and never deregisters it on disable, so
    any re-enable crashes with KeyError unless the stale entry is removed.
    """
    ctrl = getattr(router, "control_destination", None)
    if ctrl is None:
        return
    with contextlib.suppress(Exception):
        RNS.Transport.deregister_destination(ctrl)
    with contextlib.suppress(Exception):
        router.control_destination = None


class ReticulumMeshChatPropagationMixin:
    # uses the provided destination hash as the active propagation node
    def set_active_propagation_node(self, destination_hash: str | None, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.message_router:
            return

        # Always cancel an in-flight sync before switching nodes so we don't
        # orphan a transfer or leave the router in a stuck state.
        self.stop_propagation_node_sync(context=ctx)

        # set outbound propagation node
        if destination_hash is not None and destination_hash != "":
            try:
                destination_hash_bytes = bytes.fromhex(destination_hash)
                ctx.message_router.set_outbound_propagation_node(
                    destination_hash_bytes,
                )
                try:
                    have_path = RNS.Transport.has_path(destination_hash_bytes)
                except Exception:
                    have_path = False
                if not have_path:
                    with contextlib.suppress(Exception):
                        reticulum_pathfinding.prepare_fresh_path_request(
                            getattr(self, "reticulum", None),
                            destination_hash_bytes,
                        )
            except Exception:
                # failed to set propagation node, clear it to ensure we don't use an old one by mistake
                self.remove_active_propagation_node(context=ctx)

        # stop using propagation node
        else:
            self.remove_active_propagation_node(context=ctx)

    # stops the in progress propagation node sync
    def stop_propagation_node_sync(self, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.message_router:
            return
        router = ctx.message_router
        from meshchatx.src.backend.auto_propagation_manager import (
            non_propagation_outbound_active,
        )

        if non_propagation_outbound_active(router):
            return
        with contextlib.suppress(Exception):
            router.cancel_propagation_node_requests()
        # cancel_propagation_node_requests resets via acknowledge_sync_completion,
        # but a blocked RNS.Identity.recall can leave the router in an active state.
        with contextlib.suppress(Exception):
            active_states = {
                router.PR_PATH_REQUESTED,
                router.PR_LINK_ESTABLISHING,
                router.PR_LINK_ESTABLISHED,
                router.PR_REQUEST_SENT,
                router.PR_RECEIVING,
                router.PR_RESPONSE_RECEIVED,
            }
            if router.propagation_transfer_state in active_states:
                router.propagation_transfer_state = router.PR_IDLE
                router.propagation_transfer_progress = 0.0

    def _get_propagation_sync_metrics(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return None

        key = ctx.identity_hash
        if key not in self._propagation_sync_metrics:
            self._propagation_sync_metrics[key] = {
                "started_at": None,
                "baseline_total_messages": 0,
                "baseline_delivered_messages": 0,
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }

        return self._propagation_sync_metrics[key]

    def _begin_propagation_sync_metrics(self, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return

        metrics = self._get_propagation_sync_metrics(context=ctx)
        if metrics is None:
            return

        metrics["started_at"] = datetime.now(UTC).isoformat()
        metrics["baseline_total_messages"] = ctx.database.messages.count_lxmf_messages()
        metrics["baseline_delivered_messages"] = (
            ctx.database.messages.count_lxmf_messages_by_state("delivered")
        )
        metrics["messages_stored"] = 0
        metrics["delivery_confirmations"] = 0
        metrics["messages_hidden"] = 0

    def _collect_propagation_sync_metrics(self, context=None):
        ctx = context or self.current_context
        if not ctx or not ctx.database:
            return {
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }

        metrics = self._get_propagation_sync_metrics(context=ctx)
        if metrics is None:
            return {
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }
        if metrics["started_at"] is None:
            return {
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }

        if not ctx.message_router:
            return {
                "messages_stored": 0,
                "delivery_confirmations": 0,
                "messages_hidden": 0,
            }

        messages_received = ctx.message_router.propagation_transfer_last_result or 0
        current_total_messages = ctx.database.messages.count_lxmf_messages()
        current_delivered_messages = ctx.database.messages.count_lxmf_messages_by_state(
            "delivered",
        )

        messages_stored = max(
            current_total_messages - metrics["baseline_total_messages"],
            0,
        )
        delivery_confirmations = max(
            current_delivered_messages - metrics["baseline_delivered_messages"],
            0,
        )
        messages_hidden = max(
            messages_received - messages_stored - delivery_confirmations,
            0,
        )

        metrics["messages_stored"] = messages_stored
        metrics["delivery_confirmations"] = delivery_confirmations
        metrics["messages_hidden"] = messages_hidden

        return {
            "messages_stored": messages_stored,
            "delivery_confirmations": delivery_confirmations,
            "messages_hidden": messages_hidden,
        }

    # stops and removes the active propagation node
    def remove_active_propagation_node(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return
        self.stop_propagation_node_sync(context=ctx)
        if ctx.message_router:
            ctx.message_router.outbound_propagation_node = None
            # Force the transfer state back to idle so nothing remains stuck
            # after the outbound node is removed.
            with contextlib.suppress(Exception):
                ctx.message_router.propagation_transfer_state = (
                    ctx.message_router.PR_IDLE
                )

    # enables or disables the local lxmf propagation node
    def enable_local_propagation_node(
        self,
        enabled: bool = True,
        context=None,
        force: bool = False,
    ) -> bool:
        ctx = context or self.current_context
        if not ctx or not ctx.message_router:
            return False
        router = ctx.message_router
        try:
            if enabled:
                already_running = (
                    bool(getattr(router, "propagation_node", False))
                    and getattr(router, "propagation_destination", None) is not None
                    and getattr(router, "control_destination", None) is not None
                )
                if not force and already_running:
                    return True
                _deregister_propagation_control_destination(router)
                router.enable_propagation()
            else:
                if getattr(router, "propagation_destination", None) is not None:
                    router.disable_propagation()
                else:
                    # LXMF's disable path announces through
                    # propagation_destination even when it is None.
                    router.propagation_node = False
                _deregister_propagation_control_destination(router)
            return True
        except Exception:
            logger.exception(
                "Failed to %s local propagation node for %s",
                "enable" if enabled else "disable",
                ctx.identity_hash,
            )
            return False

    def stop_local_propagation_node(self, context=None) -> bool:
        ctx = context or self.current_context
        if not ctx:
            return False
        return self.enable_local_propagation_node(False, context=ctx)

    def restart_local_propagation_node(self, context=None) -> bool:
        ctx = context or self.current_context
        if not ctx:
            return False
        self.stop_local_propagation_node(context=ctx)
        return self.enable_local_propagation_node(True, context=ctx, force=True)

    def get_local_propagation_node_stats(self, context=None):
        ctx = context or self.current_context
        if not ctx:
            return None

        router = ctx.message_router
        if not router:
            return None

        is_running = bool(getattr(router, "propagation_node", False))
        stats = None
        if is_running:
            with contextlib.suppress(Exception):
                stats = router.compile_stats()

        def _numeric(value, default=0):
            return value if isinstance(value, (int, float)) else default

        destination_hash_raw = getattr(
            router.propagation_destination,
            "hexhash",
            None,
        )
        if destination_hash_raw is None:
            destination_hash_raw = getattr(
                router.propagation_destination,
                "hash",
                None,
            )
        if isinstance(destination_hash_raw, bytes):
            destination_hash = destination_hash_raw.hex()
        elif isinstance(destination_hash_raw, str):
            destination_hash = destination_hash_raw
        else:
            destination_hash = None

        message_store = stats.get("messagestore", {}) if isinstance(stats, dict) else {}
        clients = stats.get("clients", {}) if isinstance(stats, dict) else {}
        peers = stats.get("peers", {}) if isinstance(stats, dict) else {}
        uptime = _numeric(stats.get("uptime", 0)) if isinstance(stats, dict) else 0
        peer_rx_bytes = 0
        peer_tx_bytes = 0
        if isinstance(peers, dict):
            for peer_stats in peers.values():
                if not isinstance(peer_stats, dict):
                    continue
                peer_rx_bytes += int(_numeric(peer_stats.get("rx_bytes", 0)))
                peer_tx_bytes += int(_numeric(peer_stats.get("tx_bytes", 0)))
        unpeered_rx_bytes = (
            int(_numeric(stats.get("unpeered_propagation_rx_bytes", 0)))
            if isinstance(stats, dict)
            else 0
        )
        delivery_limit = (
            _numeric(stats.get("delivery_limit", 0))
            if isinstance(stats, dict)
            else _numeric(getattr(router, "delivery_per_transfer_limit", 0))
        )
        propagation_limit = (
            _numeric(stats.get("propagation_limit", 0))
            if isinstance(stats, dict)
            else _numeric(getattr(router, "propagation_per_transfer_limit", 0))
        )
        sync_limit = (
            _numeric(stats.get("sync_limit", 0))
            if isinstance(stats, dict)
            else _numeric(getattr(router, "propagation_per_sync_limit", 0))
        )
        result = {
            "is_running": is_running,
            "identity_hash": ctx.identity.hash.hex(),
            "destination_hash": destination_hash,
            "uptime_seconds": int(uptime) if uptime else 0,
            "messagestore_count": message_store.get("count", 0),
            "messagestore_bytes": message_store.get("bytes", 0),
            "messagestore_limit_bytes": message_store.get("limit"),
            "client_messages_received": clients.get(
                "client_propagation_messages_received",
                0,
            ),
            "client_messages_served": clients.get(
                "client_propagation_messages_served",
                0,
            ),
            "rx_bytes": peer_rx_bytes + unpeered_rx_bytes,
            "tx_bytes": peer_tx_bytes,
            "unpeered_rx_bytes": unpeered_rx_bytes,
            "static_peers": stats.get("static_peers", 0)
            if isinstance(stats, dict)
            else 0,
            "discovered_peers": (
                stats.get("discovered_peers", 0) if isinstance(stats, dict) else 0
            ),
            "total_peers": stats.get("total_peers", 0)
            if isinstance(stats, dict)
            else 0,
            "max_peers": stats.get("max_peers") if isinstance(stats, dict) else None,
            "delivery_limit_bytes": int(delivery_limit * 1000),
            "propagation_limit_bytes": int(propagation_limit * 1000),
            "sync_limit_bytes": int(sync_limit * 1000),
            "target_stamp_cost": _numeric(
                (
                    stats.get("target_stamp_cost", 0)
                    if isinstance(stats, dict)
                    else getattr(router, "propagation_stamp_cost", 0)
                ),
            ),
            "inbound_delivery_count": 0,
            "inbound_deliveries": [],
            "max_inbound_syncs": int(
                getattr(router, "propagation_max_inbound_syncs", 0) or 0,
            ),
            "sequential_validation": bool(
                getattr(router, "propagation_sequential_validation", True),
            ),
            "static_peers_bypass_sequential": not bool(
                getattr(router, "propagation_static_peer_sequential", False),
            ),
        }
        inbound_deliveries = list_inbound_deliveries(router)
        result["inbound_deliveries"] = inbound_deliveries
        result["inbound_delivery_count"] = len(inbound_deliveries)
        return result
