# SPDX-License-Identifier: 0BSD
"""First-party source files stay at or under the 1500 line limit."""

from __future__ import annotations

from pathlib import Path

MAX_SOURCE_LINES = 1500
REPO_ROOT = Path(__file__).resolve().parents[2]
SOURCE_SUFFIXES = {".py", ".vue", ".js", ".ts", ".java", ".go"}
SKIP_DIR_NAMES = {
    ".git",
    ".local",
    ".venv",
    "__pycache__",
    "bin",
    "build",
    "codec2-emscripten",
    "libs",
    "node_modules",
    "public",
    "vendor",
}
SCAN_ROOTS = (
    REPO_ROOT / "meshchatx",
    REPO_ROOT / "scripts",
    REPO_ROOT / "android" / "app" / "src" / "main" / "java",
    REPO_ROOT / "desktop",
)


def _iter_source_files() -> list[Path]:
    files: list[Path] = []
    for root in SCAN_ROOTS:
        if not root.exists():
            continue
        for path in root.rglob("*"):
            if not path.is_file() or path.suffix not in SOURCE_SUFFIXES:
                continue
            if any(part in SKIP_DIR_NAMES for part in path.parts):
                continue
            files.append(path)
    return files


def _line_count(path: Path) -> int:
    with path.open(encoding="utf-8", errors="replace") as handle:
        return sum(1 for _ in handle)


def test_first_party_source_files_stay_under_line_limit() -> None:
    oversized = []
    for path in _iter_source_files():
        lines = _line_count(path)
        if lines > MAX_SOURCE_LINES:
            oversized.append(f"{path.relative_to(REPO_ROOT)}: {lines}")
    assert oversized == [], "source files over 1500 lines:\n" + "\n".join(oversized)
