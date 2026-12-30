# SPDX-License-Identifier: 0BSD

import importlib.util
import os
import shutil
import sys
import sysconfig
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
_vendor_lxmfy = ROOT / "vendor" / "lxmfy"
if _vendor_lxmfy.is_dir() and (_vendor_lxmfy / "lxmfy").is_dir():
    sys.path.insert(0, str(_vendor_lxmfy))
_vendor_rns_filesync = ROOT / "vendor" / "rns_filesync"
if _vendor_rns_filesync.is_dir() and (_vendor_rns_filesync / "rns_filesync").is_dir():
    sys.path.insert(0, str(_vendor_rns_filesync))

from cx_Freeze import Executable, setup

from meshchatx.src.version import __version__

PUBLIC_DIR = ROOT / "meshchatx" / "public"

target_name = os.environ.get("CX_FREEZE_TARGET_NAME", "ReticulumMeshChatX")
build_exe_dir = os.environ.get("CX_FREEZE_BUILD_EXE", "build/exe")

include_files = []

changelog_path = ROOT / "CHANGELOG.md"
if changelog_path.exists():
    include_files.append((str(changelog_path), "CHANGELOG.md"))

frontend_licenses_path = (
    ROOT / "meshchatx" / "src" / "backend" / "data" / "licenses_frontend.json"
)
if frontend_licenses_path.exists():
    include_files.append((str(frontend_licenses_path), "licenses_frontend.json"))

backend_licenses_path = (
    ROOT / "meshchatx" / "src" / "backend" / "data" / "licenses_backend.json"
)
if backend_licenses_path.exists():
    include_files.append((str(backend_licenses_path), "licenses_backend.json"))

third_party_notices_path = (
    ROOT / "meshchatx" / "src" / "backend" / "data" / "THIRD_PARTY_NOTICES.txt"
)
if third_party_notices_path.exists():
    include_files.append((str(third_party_notices_path), "THIRD_PARTY_NOTICES.txt"))

if PUBLIC_DIR.exists() and PUBLIC_DIR.is_dir():
    include_files.append((str(PUBLIC_DIR), "public"))

logo_dir = ROOT / "logo"
if logo_dir.exists() and logo_dir.is_dir():
    include_files.append(("logo", "logo"))

bin_dir = ROOT / "bin"
if bin_dir.exists() and bin_dir.is_dir():
    include_files.append(("bin", "bin"))

interfaces_dir = ROOT / "meshchatx" / "src" / "backend" / "data" / "interfaces"
if interfaces_dir.is_dir():
    include_files.extend(
        (
            str(interface_file),
            f"lib/meshchatx/src/backend/data/interfaces/{interface_file.name}",
        )
        for interface_file in sorted(interfaces_dir.iterdir())
        if interface_file.suffix == ".py" or interface_file.name.endswith(".LICENSE")
    )

# aiohttp pulls stdlib email at runtime. Ship the full tree in lib/ because
# freeze tracing drops stdlib packages that only live in library.zip. Stage a
# copy without __pycache__ dirs so the packaged tree has sources only.
stdlib_email = Path(sysconfig.get_path("stdlib")) / "email"
if stdlib_email.is_dir():
    email_stage = Path(tempfile.mkdtemp(prefix="cx-email-")) / "email"
    shutil.copytree(
        stdlib_email, email_stage, ignore=shutil.ignore_patterns("__pycache__")
    )
    include_files.append((str(email_stage), "lib/email"))

# macOS slices skip the pycodec2 extension and ship libcodec2 at the
# site-packages root for meshchatx/pycodec2_ctypes.py to dlopen. When the
# extension is installed (Linux, Windows) the package is traced normally;
# when only the dylib exists it is bundled into lib/ instead.
pycodec2_installed = importlib.util.find_spec("pycodec2") is not None
if not pycodec2_installed:
    for _codec2_name in ("libcodec2.dylib", "libcodec2.so"):
        _codec2_lib = Path(sysconfig.get_paths()["purelib"]) / _codec2_name
        if _codec2_lib.is_file():
            include_files.append((str(_codec2_lib), f"lib/{_codec2_name}"))
            break

# Windows CI skips bleak (no winrt wheels for the newest CPython). It is a
# lazy import at runtime, so only trace it when the build env has it.
bleak_installed = importlib.util.find_spec("bleak") is not None

packages = (
    [
        "RNS",
        "RNS.Interfaces",
        # Vendored u-msgpack is used by RNS Identity ratchet persist and LXMF.
        # Name it explicitly so cx_Freeze cannot drop it from desktop freezes.
        "RNS.vendor",
        "LXMF",
        "LXST",
    ]
    + (["pycodec2"] if pycodec2_installed else [])
    + (["bleak"] if bleak_installed else [])
    + [
        "lxmfy",
        "rns_filesync",
        "websockets",
        "pycparser",
        "cffi",
        "landlockpy",
        "seccompy",
        # aiohttp pulls stdlib email at runtime. Keep the full tree out of library.zip
        # so relative imports like email._policybase -> email.header work on Windows.
        "email",
    ]
)

# Keep FS sandbox helpers even when import tracing is incomplete (Windows
# launcher is entered via --meshchatx-run-module and must stay in the freeze).
includes = [
    "meshchatx.src.backend.landlock_sandbox",
    "meshchatx.src.backend.appcontainer_sandbox",
    "meshchatx.src.backend.appcontainer_launcher",
    "meshchatx.src.backend.seccomp_sandbox",
    "meshchatx.src.backend.frozen_freeze_probe",
    "RNS.vendor.umsgpack",
    "RNS.vendor.configobj",
]

if sys.version_info >= (3, 13):
    packages.append("audioop")

setup(
    name="ReticulumMeshChatX",
    version=__version__,
    description="A simple mesh network communications app powered by the Reticulum Network Stack",
    executables=[
        Executable(
            script="meshchatx/meshchat.py",
            base=None,
            target_name=target_name,
            shortcut_name="ReticulumMeshChatX",
            shortcut_dir="ProgramMenuFolder",
            icon="logo/icon.ico",
        ),
    ],
    options={
        "build_exe": {
            "packages": packages,
            "includes": includes,
            "include_files": include_files,
            "excludes": [
                "PIL",
                "tkinter",
                "pydoc",
                "pydoc_data",
                "setuptools",
                "distutils",
                "pkg_resources",
            ],
            "zip_exclude_packages": ["email"],
            "optimize": 2,
            "build_exe": build_exe_dir,
            "replace_paths": [
                ("*", ""),
            ],
        },
    },
)
