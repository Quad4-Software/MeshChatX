# SPDX-License-Identifier: 0BSD

import os
import runpy
import sys
import types

import pytest

from meshchatx.src.backend.interface_module_store import (
    delete_interface_module,
    install_interface_module,
    list_interface_modules,
    sanitize_interface_module_stem,
    validate_interface_module_source,
)

_VALID_SRC = b"""# example
class ExampleInterface:
    pass

interface_class = ExampleInterface
"""


def test_sanitize_interface_module_stem():
    assert sanitize_interface_module_stem("WeaveInterface.py") == "WeaveInterface"
    assert sanitize_interface_module_stem("WeaveInterface") == "WeaveInterface"
    assert sanitize_interface_module_stem("../evil.py") is None
    assert sanitize_interface_module_stem("bad-name.py") is None
    assert sanitize_interface_module_stem("") is None


def test_validate_interface_module_source_requires_interface_class():
    assert validate_interface_module_source(b"class Foo: pass") is not None
    assert validate_interface_module_source(_VALID_SRC) is None
    assert validate_interface_module_source(b"") is not None
    assert validate_interface_module_source(b"\x00interface_class") is not None


def test_install_list_delete_interface_module(tmp_path):
    config_dir = tmp_path / "reticulum"
    config_dir.mkdir()
    result = install_interface_module(
        str(config_dir),
        filename="ExampleInterface.py",
        data=_VALID_SRC,
    )
    assert result["type"] == "ExampleInterface"
    assert os.path.isfile(result["path"])
    listed = list_interface_modules(str(config_dir))
    assert listed["interfacepath"].endswith("interfaces")
    assert any(m["type"] == "ExampleInterface" for m in listed["modules"])
    with pytest.raises(ValueError, match="already exists"):
        install_interface_module(
            str(config_dir),
            filename="ExampleInterface.py",
            data=_VALID_SRC,
            overwrite=False,
        )
    install_interface_module(
        str(config_dir),
        filename="ExampleInterface.py",
        data=_VALID_SRC + b"\n# updated\n",
        overwrite=True,
    )
    deleted = delete_interface_module(str(config_dir), "ExampleInterface")
    assert deleted["filename"] == "ExampleInterface.py"
    assert not os.path.exists(
        os.path.join(str(config_dir), "interfaces", "ExampleInterface.py"),
    )


def test_ensure_bundled_interface_modules_installs_http_interface(tmp_path):
    from meshchatx.src.backend.interface_module_store import (
        ensure_bundled_interface_modules,
        resolve_bundled_interface_module_path,
    )

    source = resolve_bundled_interface_module_path("HTTPInterface.py")
    assert source is not None
    assert os.path.isfile(source)

    config_dir = tmp_path / "reticulum"
    config_dir.mkdir()
    written = ensure_bundled_interface_modules(str(config_dir))
    assert written
    assert written[0]["type"] == "HTTPInterface"
    target = config_dir / "interfaces" / "HTTPInterface.py"
    assert target.is_file()
    with open(source, "rb") as handle:
        expected = handle.read()
    assert target.read_bytes() == expected

    again = ensure_bundled_interface_modules(str(config_dir))
    assert again == []


def test_ensure_bundled_interface_modules_installs_from_android_data_copy(
    tmp_path,
    monkeypatch,
):
    """Chaquopy never extracts .py files, so only the .py.src copy exists on disk."""
    from meshchatx.src.backend import interface_module_store as store

    bundled = tmp_path / "bundled"
    bundled.mkdir()
    (bundled / "FakeInterface.py.src").write_bytes(_VALID_SRC)
    monkeypatch.setattr(store, "bundled_interface_modules_dir", lambda: str(bundled))
    monkeypatch.setattr(store, "_BUNDLED_INTERFACE_MODULES", ("FakeInterface.py",))

    config_dir = tmp_path / "reticulum"
    config_dir.mkdir()
    written = store.ensure_bundled_interface_modules(str(config_dir))

    assert [w["filename"] for w in written] == ["FakeInterface.py"]
    assert (config_dir / "interfaces" / "FakeInterface.py").read_bytes() == _VALID_SRC


def test_ensure_bundled_interface_modules_warns_when_source_missing(
    tmp_path,
    monkeypatch,
    caplog,
):
    from meshchatx.src.backend import interface_module_store as store

    empty = tmp_path / "empty"
    empty.mkdir()
    monkeypatch.setattr(store, "bundled_interface_modules_dir", lambda: str(empty))
    monkeypatch.setattr(store, "_BUNDLED_INTERFACE_MODULES", ("FakeInterface.py",))

    with caplog.at_level("WARNING"):
        written = store.ensure_bundled_interface_modules(str(tmp_path))

    assert written == []
    assert "FakeInterface.py was not found" in caplog.text


def test_cx_freeze_stages_bundled_interface_sources(monkeypatch, tmp_path):
    from meshchatx.src.backend.interface_module_store import _BUNDLED_INTERFACE_MODULES

    captured = {}

    def fake_setup(**kwargs):
        captured.update(kwargs)

    fake_cx = types.ModuleType("cx_Freeze")
    fake_cx.Executable = lambda **kwargs: kwargs
    fake_cx.setup = fake_setup
    monkeypatch.setitem(sys.modules, "cx_Freeze", fake_cx)
    monkeypatch.setattr(sys, "path", list(sys.path))
    monkeypatch.setenv("CX_FREEZE_BUILD_EXE", str(tmp_path / "exe"))

    runpy.run_path("cx_setup.py", run_name="__meshchatx_cx_test__")

    include_files = captured["options"]["build_exe"]["include_files"]
    staged = {str(dst): str(src) for src, dst in include_files}
    for filename in _BUNDLED_INTERFACE_MODULES:
        destination = f"lib/meshchatx/src/backend/data/interfaces/{filename}"
        assert destination in staged
        assert staged[destination].endswith(f"data/interfaces/{filename}")
    license_destination = (
        "lib/meshchatx/src/backend/data/interfaces/HTTPInterface.LICENSE"
    )
    assert license_destination in staged
    assert staged[license_destination].endswith("data/interfaces/HTTPInterface.LICENSE")
