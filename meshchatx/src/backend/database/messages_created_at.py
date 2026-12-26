# SPDX-License-Identifier: 0BSD

import math
from datetime import UTC, datetime

_LXMF_CANONICAL_CREATED_AT_FMT = "%Y-%m-%dT%H:%M:%S.%f+00:00"


def _lxmf_created_at_epoch(raw) -> float | None:
    """Epoch seconds for a created_at value, or None when unparseable."""
    if raw is None or raw == "" or isinstance(raw, bool):
        return None
    if isinstance(raw, (int, float)):
        val = float(raw)
        return val if math.isfinite(val) else None
    if isinstance(raw, datetime):
        dt = raw
    else:
        try:
            dt = datetime.fromisoformat(str(raw))
        except (TypeError, ValueError):
            return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    try:
        epoch = dt.timestamp()
    except (OverflowError, OSError, ValueError):
        return None
    return epoch if math.isfinite(epoch) else None


def _lxmf_canonical_created_at(raw=None, *, fallback=None) -> str:
    """Return created_at as UTC ISO-8601 with microseconds and +00:00."""
    epoch = _lxmf_created_at_epoch(raw) if raw not in (None, "") else None
    if epoch is not None:
        try:
            return datetime.fromtimestamp(epoch, UTC).strftime(
                _LXMF_CANONICAL_CREATED_AT_FMT,
            )
        except (OverflowError, OSError, ValueError):
            pass
    dt = fallback if isinstance(fallback, datetime) else datetime.now(UTC)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    else:
        dt = dt.astimezone(UTC)
    return dt.strftime(_LXMF_CANONICAL_CREATED_AT_FMT)


def _lxmf_created_at_cutoff_iso(cutoff_ts: float) -> str:
    try:
        return datetime.fromtimestamp(float(cutoff_ts), UTC).strftime(
            _LXMF_CANONICAL_CREATED_AT_FMT,
        )
    except (OverflowError, OSError, ValueError, TypeError):
        if isinstance(cutoff_ts, (int, float)) and cutoff_ts > 0:
            return "9999-12-31T23:59:59.999999+00:00"
        return ""
