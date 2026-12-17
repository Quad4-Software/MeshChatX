# SPDX-License-Identifier: 0BSD

import contextlib
import os
import shlex
import shutil
import sys

import RNS

from meshchatx.src.backend import constants
from meshchatx.src.env_utils import env_str
from meshchatx.src.path_utils import safe_basename

ALLOWED_PAGE_EXTENSIONS = frozenset({".mu", ".md", ".txt", ".html"})


def _media_quantize(value, lattice):
    return min(lattice, key=lambda v: abs(v - int(value)))


DEFAULT_ANNOUNCE_INTERVAL_SECONDS = constants.DEFAULT_ANNOUNCE_INTERVAL_SECONDS
LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS = (
    constants.LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS
)
MIN_ANNOUNCE_INTERVAL_SECONDS = constants.MIN_ANNOUNCE_INTERVAL_SECONDS
MAX_ANNOUNCE_INTERVAL_SECONDS = constants.MAX_ANNOUNCE_INTERVAL_SECONDS
NODE_CONFIG_VERSION = 3

# Announce interval that was the default when each config version was
# written. Anything older than v1 (no config_version key) predates
# versioning and shipped the 900 default.
_ANNOUNCE_DEFAULT_BY_CONFIG_VERSION = {
    2: 3600,
}

PAGE_GENERATION_FAILED_MICRON = (
    ">Page Generation Failed\n\nThe page could not be generated.\n"
)

# Host env copied into executable page scripts. Request field_* / var_* cannot
# overwrite these names. Windows Python needs SYSTEMROOT to start.
_EXECUTABLE_PAGE_HOST_ENV_KEYS = (
    "PATH",
    "SYSTEMROOT",
    "WINDIR",
    "SYSTEMDRIVE",
    "PATHEXT",
    "COMSPEC",
    "TEMP",
    "TMP",
)

_SHEBANG_INTERPRETER_ALIASES = {
    "python": ("python", "python3", "py"),
    "python3": ("python3", "python", "py"),
    "py": ("py", "python", "python3"),
    "node": ("node", "nodejs"),
    "nodejs": ("node", "nodejs"),
    "sh": ("bash", "sh"),
    "bash": ("bash", "sh"),
}


def normalize_announce_interval_seconds(
    value,
    default=DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
):
    """Clamp an announce interval to the supported range, or 0 to disable periodic announces."""
    if value is None:
        return int(default)
    try:
        seconds = int(value)
    except (TypeError, ValueError):
        return int(default)
    if seconds <= 0:
        return 0
    return max(
        MIN_ANNOUNCE_INTERVAL_SECONDS,
        min(MAX_ANNOUNCE_INTERVAL_SECONDS, seconds),
    )


def resolve_persisted_announce_interval(config):
    """Return the announce interval stored in a node config dict.

    A stored value equal to the default that was in effect when the
    config was written migrates to the current default, so existing
    nodes inherit the slower cadence. Any other value is an explicit
    choice and is kept as-is.
    """
    value = config.get("announce_interval_seconds")
    try:
        version = int(config.get("config_version") or 0)
    except (TypeError, ValueError):
        version = 0
    if version >= NODE_CONFIG_VERSION:
        return value
    default_at_write = _ANNOUNCE_DEFAULT_BY_CONFIG_VERSION.get(
        version,
        LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    )
    if value == default_at_write:
        return DEFAULT_ANNOUNCE_INTERVAL_SECONDS
    return value


def normalize_page_filename(name: str) -> str:
    """Return a safe basename with an allowed extension. Unknown extensions raise ValueError."""
    name = os.path.basename((name or "").strip())
    if not name or name in (".", ".."):
        raise ValueError("page name is required")
    if "/" in name or "\\" in name:
        raise ValueError("invalid page name")
    lower = name.lower()
    for ext in ALLOWED_PAGE_EXTENSIONS:
        if lower.endswith(ext):
            return name
    if "." in name:
        raise ValueError("unsupported page extension")
    return f"{name}.mu"


def is_allowed_page_filename(name: str) -> bool:
    lower = os.path.basename(name or "").lower()
    return any(lower.endswith(ext) for ext in ALLOWED_PAGE_EXTENSIONS)


def _safe_mesh_file_basename(name: str) -> str:
    """Reject empty, dot, or parent-segment names after basename (path traversal)."""
    base = safe_basename(name)
    if base is None:
        raise ValueError("invalid file name")
    return base


def _is_windows_platform() -> bool:
    if os.name == "nt":
        return True
    try:
        return bool(RNS.vendor.platformutils.is_windows())
    except Exception:
        return False


def _page_generation_error_bytes(reason: str) -> bytes:
    text = PAGE_GENERATION_FAILED_MICRON
    if reason:
        text += f"\n{reason}\n"
    return text.encode("utf-8")


def _normalize_executable_page_names(names) -> list[str]:
    """Return unique allowed page filenames from a config list."""
    if not isinstance(names, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in names:
        if not isinstance(item, str):
            continue
        try:
            safe = normalize_page_filename(item)
        except ValueError:
            continue
        if safe in seen:
            continue
        seen.add(safe)
        out.append(safe)
    return out


def _parse_page_shebang(page_path: str) -> tuple[str, list[str]] | None:
    """Return (program, extra_args) from a page shebang, or None."""
    try:
        with open(page_path, "rb") as handle:  # nosec: PTC-W6004
            first = handle.readline()
    except OSError:
        return None
    if not first.startswith(b"#!"):
        return None
    line = first[2:].decode("utf-8", errors="replace").strip()
    if not line:
        return None
    windows_path = len(line) >= 3 and line[0].isalpha() and line[1] == ":"
    try:
        tokens = shlex.split(line, posix=not windows_path)
    except ValueError:
        return None
    if not tokens:
        return None
    program = tokens[0]
    rest = tokens[1:]
    base = os.path.basename(program.replace("\\", "/"))
    if base.lower() in ("env", "env.exe") and rest:
        if rest[0] == "-S":
            rest = rest[1:]
        if not rest:
            return None
        return rest[0], rest[1:]
    return program, rest


def _shebang_lookup_names(name: str) -> tuple[str, ...]:
    stem = name
    if stem.lower().endswith(".exe"):
        stem = stem[:-4]
    aliases = _SHEBANG_INTERPRETER_ALIASES.get(stem.lower())
    if aliases:
        return aliases
    if stem != name:
        return (name, stem)
    return (name,)


def _resolve_shebang_interpreter(program: str) -> str | None:
    """Resolve a shebang program to an executable path on this host."""
    if os.path.isabs(program) and os.path.isfile(program):
        return program
    name = os.path.basename(program.replace("\\", "/"))
    if not name or name in (".", ".."):
        return None
    frozen = bool(getattr(sys, "frozen", False))
    for candidate in _shebang_lookup_names(name):
        found = shutil.which(candidate)
        if found:
            return found
    stem = name.lower()
    stem = stem.removesuffix(".exe")
    if not frozen and stem in ("python", "python3", "py"):
        executable = sys.executable
        if executable and os.path.isfile(executable):
            return executable
    return None


def _windows_page_command(page_path: str) -> list[str] | None:
    """Build argv to run a page script on Windows via its shebang."""
    parsed = _parse_page_shebang(page_path)
    if parsed is None:
        return None
    program, extra = parsed
    interpreter = _resolve_shebang_interpreter(program)
    if interpreter is None:
        return None
    return [interpreter, *extra, page_path]


def _build_executable_page_env(
    data,
    link_id=None,
    remote_identity=None,
) -> dict[str, str]:
    env_map: dict[str, str] = {}
    for key in _EXECUTABLE_PAGE_HOST_ENV_KEYS:
        value = env_str(key)
        if value is not None:
            env_map[key] = value
    if link_id is not None:
        with contextlib.suppress(Exception):
            env_map["link_id"] = RNS.hexrep(link_id, delimit=False)
    if remote_identity is not None:
        with contextlib.suppress(Exception):
            remote_hash = getattr(remote_identity, "hash", None)
            if remote_hash is not None:
                env_map["remote_identity"] = RNS.hexrep(remote_hash, delimit=False)
    if data is not None and isinstance(data, dict):
        for key, value in data.items():
            if isinstance(key, str) and (
                key.startswith("field_") or key.startswith("var_")
            ):
                env_map[key] = str(value)
    return env_map


def _reject_name_component_too_long(parent_dir: str, component: str) -> None:
    """Raise ValueError if basename exceeds this directory's filename length limit."""
    max_bytes = 255
    pathconf = getattr(os, "pathconf", None)
    if pathconf is not None and parent_dir and os.path.isdir(parent_dir):
        try:
            max_bytes = int(pathconf(parent_dir, "PC_NAME_MAX"))
        except (OSError, ValueError, TypeError, OverflowError):
            pass
    if len(os.fsencode(component)) > max_bytes:
        raise ValueError("name too long")
