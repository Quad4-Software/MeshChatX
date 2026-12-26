# SPDX-License-Identifier: 0BSD

import threading
from datetime import UTC, datetime

from .provider import DatabaseProvider

_MISSING = object()
_ABSENT = object()
_CACHE_MAX_KEYS = 1024


class ConfigDAO:
    def __init__(self, provider: DatabaseProvider):
        self.provider = provider

    def _cache_state(self):
        state = getattr(self.provider, "_config_dao_cache", None)
        if not isinstance(state, dict):
            state = {"lock": threading.Lock(), "values": {}, "generation": 0}
            self.provider._config_dao_cache = state
        state.setdefault("generation", 0)
        return state

    def get(self, key, default=None):
        state = self._cache_state()
        with state["lock"]:
            value = state["values"].get(key, _MISSING)
            if value is not _MISSING:
                return default if value is _ABSENT else value
            generation = state["generation"]
        row = self.provider.fetchone("SELECT value FROM config WHERE key = ?", (key,))
        fetched = row["value"] if row else _ABSENT
        with state["lock"]:
            current = state["values"].get(key, _MISSING)
            if current is not _MISSING:
                return default if current is _ABSENT else current
            stale = state["generation"] != generation
        if stale:
            row = self.provider.fetchone(
                "SELECT value FROM config WHERE key = ?", (key,)
            )
            fetched = row["value"] if row else _ABSENT
            with state["lock"]:
                current = state["values"].get(key, _MISSING)
                if current is not _MISSING:
                    return default if current is _ABSENT else current
        with state["lock"]:
            current = state["values"].get(key, _MISSING)
            if current is not _MISSING:
                return default if current is _ABSENT else current
            if len(state["values"]) >= _CACHE_MAX_KEYS:
                state["values"].clear()
                state["generation"] += 1
            state["values"][key] = fetched
            return default if fetched is _ABSENT else fetched

    def set(self, key, value):
        state = self._cache_state()
        if value is None:
            self.provider.execute("DELETE FROM config WHERE key = ?", (key,))
            cached = _ABSENT
        else:
            now = datetime.now(UTC)

            # handle booleans specifically to ensure they are stored as "true"/"false"
            if isinstance(value, bool):
                value_str = "true" if value else "false"
            else:
                value_str = str(value)

            self.provider.execute(
                """
                INSERT INTO config (key, value, created_at, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    value = EXCLUDED.value,
                    updated_at = EXCLUDED.updated_at
                """,
                (key, value_str, now, now),
            )
            cached = value_str
        with state["lock"]:
            state["generation"] += 1
            if len(state["values"]) >= _CACHE_MAX_KEYS and key not in state["values"]:
                state["values"].clear()
            state["values"][key] = cached

    def delete(self, key):
        state = self._cache_state()
        self.provider.execute("DELETE FROM config WHERE key = ?", (key,))
        with state["lock"]:
            state["generation"] += 1
            state["values"][key] = _ABSENT
