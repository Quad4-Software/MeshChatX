"""Regression pin for f73e3802a: version sync must not date Flatpak releases.

The Flatpak metainfo release entry is written by hand at release time, the
same rule as the changelog. sync_version.js used to insert a dated release
element during every version bump, which pre-dated unreleased versions in the
published store metadata.
"""

from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def test_version_sync_does_not_write_flatpak_release_entries() -> None:
    source = (ROOT / "scripts" / "sync_version.js").read_text(encoding="utf-8")
    assert "metainfo.xml" not in source, (
        "sync_version.js must not patch the Flatpak metainfo. "
        "Release entries are written by hand at release time."
    )
