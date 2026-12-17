# SPDX-License-Identifier: 0BSD AND MIT

import asyncio
import logging
import math
import time

logger = logging.getLogger("meshchatx")

_INTERFACE_STATS_RPC_TIMEOUT_S = 5.0
_INTERFACE_STATS_CACHE_S = 2.0


class ReticulumMeshChatDiscoveryMixin:
    @staticmethod
    def parse_discovery_patterns(value):
        if value is None:
            return []
        if isinstance(value, str):
            value = value.replace("\n", ",")
            return [part.strip() for part in value.split(",") if part.strip()]
        if isinstance(value, (list, tuple)):
            return [str(part).strip() for part in value if str(part).strip()]
        text_value = str(value).strip()
        return [text_value] if text_value else []

    @staticmethod
    def _reticulum_yes_no_preference(value, *, default):
        if value is None or value == "":
            return default
        if isinstance(value, bool):
            return value
        s = str(value).strip().lower()
        if s in ("false", "no", "0", "n", "off"):
            return False
        if s in ("true", "yes", "1", "y", "on"):
            return True
        return default

    @staticmethod
    def _bootstrap_only_request_yes_no(value):
        if value is None or value == "":
            return None
        if isinstance(value, bool):
            return "yes" if value else "no"
        s = str(value).strip().lower()
        if s in ("true", "yes", "1", "y", "on"):
            return "yes"
        if s in ("false", "no", "0", "n", "off"):
            return "no"
        return None

    async def _reticulum_rpc(self, method, *args):
        # Shared-instance RNS methods block on an RPC socket. On the aiohttp
        # loop that freezes the whole server for the RPC deadline, so offload
        # those calls to a thread. Local Reticulum reads in-memory tables and
        # is cheap enough to call inline.
        reticulum = getattr(self, "reticulum", None)
        if not reticulum:
            return None
        fn = getattr(reticulum, method)
        if getattr(reticulum, "is_connected_to_shared_instance", False):
            return await asyncio.to_thread(fn, *args)
        return fn(*args)

    async def _aget_interface_stats_payload(self) -> dict:
        # get_interface_stats does a blocking socket RPC when connected to a
        # shared instance, and recv_bytes has no timeout. Calling it on the
        # aiohttp loop wedges the whole server when rnsd stalls, so run it in
        # a thread with a deadline and serve the last payload while dead.
        cache = getattr(self, "_interface_stats_cache", None)
        now = time.monotonic()
        if cache and now - cache[0] < _INTERFACE_STATS_CACHE_S:
            return cache[1]
        try:
            payload = await asyncio.wait_for(
                asyncio.to_thread(self._get_interface_stats_payload),
                timeout=_INTERFACE_STATS_RPC_TIMEOUT_S,
            )
        except Exception:
            # Timeout or RPC error: serve the last payload (or empty) and
            # extend the cache so polls do not pile threads on a dead RPC.
            # The stamp must be recomputed after the failed await or the
            # entry is born expired and every poll spawns a new thread.
            payload = cache[1] if cache else {"interfaces": []}
            self._interface_stats_cache = (time.monotonic(), payload)
            return payload
        self._interface_stats_cache = (time.monotonic(), payload)
        return payload

    def _get_interface_stats_payload(self) -> dict:
        empty: dict = {"interfaces": []}
        reticulum = getattr(self, "reticulum", None)
        if not reticulum:
            return empty
        try:
            raw = reticulum.get_interface_stats()
        except Exception as exc:
            logger.warning("Failed to get interface stats: %s", exc)
            return empty
        if not isinstance(raw, dict):
            return empty
        payload = self._to_jsonable(raw)
        for interface in payload.get("interfaces") or []:
            if isinstance(interface, dict) and "short_name" in interface:
                interface["interface_name"] = interface["short_name"]
        return payload

    @staticmethod
    def discovery_filter_candidates(interface):
        if not isinstance(interface, dict):
            return [str(interface)]
        candidates = []
        for key in (
            "name",
            "type",
            "reachable_on",
            "target_host",
            "remote",
            "listen_ip",
            "port",
            "target_port",
            "listen_port",
            "discovery_hash",
            "transport_id",
            "network_id",
            "network_name",
            "ifac_netname",
        ):
            value = interface.get(key)
            if value is not None and value != "":
                candidates.append(str(value))

        host = (
            interface.get("reachable_on")
            or interface.get("target_host")
            or interface.get("remote")
            or interface.get("listen_ip")
        )
        port = (
            interface.get("port")
            or interface.get("target_port")
            or interface.get("listen_port")
        )
        if host and port:
            candidates.append(f"{host}:{port}")
        return candidates

    @staticmethod
    def normalize_discovered_ifac_fields(interfaces):
        """Surface IFAC fields from discovery announces in a frontend-friendly shape.

        RNS publishes IFAC values in discovered interface dicts as
        ifac_netname and ifac_netkey (when the publishing interface
        sets publish_ifac = yes). The Reticulum config file uses
        network_name / passphrase instead. This helper keeps the raw
        RNS keys for backwards compatibility but also exposes the canonical
        config-style aliases (network_name and passphrase) and ensures
        the optional config_entry blob is always a string when present.

        Returns the list with new keys added. Missing values become None
        so the frontend can render placeholders consistently.
        """
        if not isinstance(interfaces, list):
            return interfaces
        normalized = []
        for entry in interfaces:
            if not isinstance(entry, dict):
                normalized.append(entry)
                continue
            updated = dict(entry)

            netname = updated.get("ifac_netname")
            netkey = updated.get("ifac_netkey")
            config_entry = updated.get("config_entry")

            if isinstance(netname, bytes):
                try:
                    netname = netname.decode("utf-8")
                except Exception:
                    netname = netname.hex()
            if isinstance(netkey, bytes):
                try:
                    netkey = netkey.decode("utf-8")
                except Exception:
                    netkey = netkey.hex()
            if isinstance(config_entry, bytes):
                try:
                    config_entry = config_entry.decode("utf-8")
                except Exception:
                    config_entry = None

            updated["ifac_netname"] = netname or None
            updated["ifac_netkey"] = netkey or None
            updated["config_entry"] = config_entry or None
            updated["network_name"] = updated["ifac_netname"]
            updated["passphrase"] = updated["ifac_netkey"]
            updated["publish_ifac"] = bool(
                updated["ifac_netname"] or updated["ifac_netkey"],
            )

            # Discovery announces are untrusted mesh data. Reject non-finite
            # or out-of-range coordinates before they reach map clients.
            lat = updated.get("latitude")
            lon = updated.get("longitude")
            if lat is not None or lon is not None:
                valid = (
                    isinstance(lat, (int, float))
                    and isinstance(lon, (int, float))
                    and not isinstance(lat, bool)
                    and not isinstance(lon, bool)
                    and math.isfinite(lat)
                    and math.isfinite(lon)
                    and -90.0 <= lat <= 90.0
                    and -180.0 <= lon <= 180.0
                )
                if not valid:
                    updated["latitude"] = None
                    updated["longitude"] = None
            normalized.append(updated)
        return normalized

    def _default_announce_fetch_limit(self, aspect):
        ctx = self.current_context
        if not ctx or not ctx.config:
            return 2500
        keys = {
            "lxmf.delivery": ctx.config.announce_fetch_limit_lxmf_delivery,
            "nomadnetwork.node": ctx.config.announce_fetch_limit_nomadnetwork_node,
            "lxmf.propagation": ctx.config.announce_fetch_limit_lxmf_propagation,
            "lxst.telephony": ctx.config.announce_fetch_limit_lxmf_delivery,
        }
        cfg = keys.get(aspect)
        if cfg is None:
            return 2500
        v = cfg.get()
        if v is None or v < 1:
            return 2500
        return min(int(v), 100_000)
