# SPDX-License-Identifier: 0BSD
"""CI apt prepare pins Ubuntu archive mirrors to Azure."""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

_SCRIPT = Path("scripts/ci/github-apt-prepare.sh")
_RELEASE = Path(".github/workflows/build-release.yml")
_LINUX_PACKAGES = Path(".github/workflows/build-linux-packages.yml")
_FLATPAK_PAGES = Path(".github/workflows/flatpak-pages.yml")
_INSTALL_DEPS = Path("scripts/ci/github-install-deps.sh")
_LINUX_APT = Path("scripts/ci/github-apt-linux-packaging.sh")


def test_apt_prepare_rewrites_regional_archive_mirrors(tmp_path: Path) -> None:
    sources = tmp_path / "sources.list.d"
    sources.mkdir()
    ubuntu = sources / "ubuntu.sources"
    ubuntu.write_text(
        "Types: deb\n"
        "URIs: http://us-east-1.ec2.archive.ubuntu.com/ubuntu/\n"
        "Suites: noble noble-updates\n"
        "Components: main universe\n"
        "\n"
        "Types: deb\n"
        "URIs: http://security.ubuntu.com/ubuntu/\n"
        "Suites: noble-security\n"
        "Components: main universe\n",
        encoding="utf-8",
    )
    legacy = tmp_path / "sources.list"
    legacy.write_text(
        "deb https://archive.ubuntu.com/ubuntu noble main\n",
        encoding="utf-8",
    )

    env = os.environ.copy()
    env["MESHCHATX_APT_ROOT"] = str(tmp_path)
    result = subprocess.run(  # nosec: BAN-B607
        ["bash", str(_SCRIPT)],
        check=False,
        capture_output=True,
        text=True,
        env=env,
    )
    assert result.returncode == 0, result.stderr
    rewritten = ubuntu.read_text(encoding="utf-8")
    assert "http://azure.archive.ubuntu.com/ubuntu/" in rewritten
    assert "ec2.archive.ubuntu.com" not in rewritten
    assert "http://security.ubuntu.com/ubuntu/" in rewritten
    assert "http://azure.archive.ubuntu.com/ubuntu noble main" in legacy.read_text(
        encoding="utf-8",
    )
    conf = (tmp_path / "apt.conf.d" / "99-meshchatx-ci-timeout").read_text(
        encoding="utf-8",
    )
    assert 'Acquire::http::Timeout "20"' in conf
    assert 'DPkg::Lock::Timeout "120"' in conf


def test_flatpak_and_shared_apt_paths_prepare_ubuntu_mirrors() -> None:
    release = _RELEASE.read_text(encoding="utf-8")
    linux_packages = _LINUX_PACKAGES.read_text(encoding="utf-8")
    pages = _FLATPAK_PAGES.read_text(encoding="utf-8")
    install_deps = _INSTALL_DEPS.read_text(encoding="utf-8")
    linux_apt = _LINUX_APT.read_text(encoding="utf-8")

    assert "bash scripts/ci/github-apt-prepare.sh" in release
    assert release.count("bash scripts/ci/github-apt-prepare.sh") >= 3
    assert "bash scripts/ci/github-apt-prepare.sh" in linux_packages
    assert "bash scripts/ci/github-apt-prepare.sh" in pages
    assert "github-apt-prepare.sh" in install_deps
    assert "github-apt-prepare.sh" in linux_apt
    assert "security.ubuntu.com:80" in release
    assert "azure.archive.ubuntu.com" in _SCRIPT.read_text(encoding="utf-8")
