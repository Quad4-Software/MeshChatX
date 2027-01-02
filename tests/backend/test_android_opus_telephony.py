# SPDX-License-Identifier: 0BSD
"""Tests for Opus native preload, filterlib discovery, and telephony hardening."""

from __future__ import annotations

import importlib.util as _importlib_util
import sys
import types
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

from meshchatx import android_codec2
from meshchatx.src.backend import lxst_pyogg_ctypes_compat as compat
from meshchatx.src.backend import self_check_media
from meshchatx.src.backend.telephone_manager import TelephoneManager


@pytest.fixture(autouse=True)
def _reset_preload_state():
    android_codec2.reset_codec2_preload_state_for_tests()
    android_codec2.reset_opus_preload_state_for_tests()
    yield
    android_codec2.reset_codec2_preload_state_for_tests()
    android_codec2.reset_opus_preload_state_for_tests()


# ensure_opus_native_libraries


def test_ensure_opus_skips_non_android():
    with patch.object(android_codec2, "_is_chaquopy_android", return_value=False):
        assert android_codec2.ensure_opus_native_libraries() is True
        assert android_codec2.opus_preload_error() is None


def test_ensure_opus_loads_in_dependency_order(tmp_path):
    libs = {}
    for name in ("ogg", "opus", "opusfile"):
        lib = tmp_path / f"lib{name}.so"
        lib.write_bytes(b"\x7fELF")
        libs[name] = lib

    load_order: list[str] = []

    def fake_cdll(path_or_name, *args, **kwargs):
        load_order.append(str(path_or_name))
        return object()

    def candidates_for(name):
        return [libs[name]]

    with (
        patch.object(android_codec2, "_is_chaquopy_android", return_value=True),
        patch.object(android_codec2, "_java_system_load_library", return_value=False),
        patch.object(android_codec2, "_java_system_load_absolute", return_value=False),
        patch.object(android_codec2, "_cdll_load", side_effect=fake_cdll),
        patch.object(
            android_codec2,
            "_opus_lib_candidates",
            side_effect=candidates_for,
        ),
    ):
        assert android_codec2.ensure_opus_native_libraries() is True

    ogg_first = next(
        i for i, p in enumerate(load_order) if "ogg" in p and "opusfile" not in p
    )
    opus_first = next(i for i, p in enumerate(load_order) if "libopus" in p)
    opusfile_first = next(i for i, p in enumerate(load_order) if "opusfile" in p)
    assert ogg_first < opus_first < opusfile_first


def test_ensure_opus_fails_when_libopus_missing(tmp_path):
    libogg = tmp_path / "libogg.so"
    libogg.write_bytes(b"\x7fELF")

    def candidates_for(name):
        return [libogg] if name == "ogg" else []

    with (
        patch.object(android_codec2, "_is_chaquopy_android", return_value=True),
        patch.object(android_codec2, "_java_system_load_library", return_value=False),
        patch.object(android_codec2, "_java_system_load_absolute", return_value=False),
        patch.object(android_codec2, "_cdll_load", side_effect=OSError),
        patch.object(
            android_codec2,
            "_opus_lib_candidates",
            side_effect=candidates_for,
        ),
    ):
        assert android_codec2.ensure_opus_native_libraries(force=True) is False
        assert "opus" in (android_codec2.opus_preload_error() or "")


def test_opus_lib_candidates_use_native_dir_env(tmp_path, monkeypatch):
    native = tmp_path / "native"
    native.mkdir()
    lib = native / "libopus.so"
    lib.write_bytes(b"\x7fELF")
    monkeypatch.setenv("MESHCHAT_NATIVE_LIB_DIR", str(native))
    candidates = android_codec2._opus_lib_candidates("opus")
    assert lib in candidates


# library_loader fallback


def test_fallback_load_other_prefers_native_lib_dir(tmp_path, monkeypatch):
    native = tmp_path / "native"
    native.mkdir()
    lib = native / "libopus.so"
    lib.write_bytes(b"\x7fELF")
    monkeypatch.setenv("MESHCHAT_NATIVE_LIB_DIR", str(native))

    loaded: list[str] = []

    class FakeCDLL:
        def __init__(self, path, mode=None):
            loaded.append(str(path))
            if str(path) != str(lib):
                raise OSError("not found")

    monkeypatch.setattr(compat.ctypes, "CDLL", FakeCDLL)
    result = compat._fallback_load_other("opus")
    assert result is not None
    assert loaded[0] == str(lib)


def test_fallback_load_other_returns_none_when_missing(monkeypatch):
    monkeypatch.delenv("MESHCHAT_NATIVE_LIB_DIR", raising=False)
    monkeypatch.delenv("ANDROID_NATIVE_LIBRARY_DIR", raising=False)

    class FailCDLL:
        def __init__(self, path, mode=None):
            raise OSError("nope")

    monkeypatch.setattr(compat.ctypes, "CDLL", FailCDLL)
    assert compat._fallback_load_other("definitelymissinglib") is None


def test_fallback_load_other_validates_with_tests(tmp_path, monkeypatch):
    native = tmp_path / "native"
    native.mkdir()
    lib = native / "libopus.so"
    lib.write_bytes(b"\x7fELF")
    monkeypatch.setenv("MESHCHAT_NATIVE_LIB_DIR", str(native))

    monkeypatch.setattr(compat.ctypes, "CDLL", lambda path, mode=None: object())

    def failing_test(_lib):
        return False

    assert compat._fallback_load_other("opus", tests=[failing_test]) is None
    assert compat._fallback_load_other("opus", tests=[lambda _lib: True]) is not None


def test_patch_pyogg_library_loader_wraps_and_falls_back(monkeypatch):
    module = types.ModuleType("fake_library_loader")

    class ExternalLibrary:
        @staticmethod
        def load_other(name, paths=None, tests=None):
            return None  # simulate find_library resolving nothing

    module.ExternalLibrary = ExternalLibrary
    monkeypatch.setattr(
        compat,
        "_fallback_load_other",
        lambda name, paths=None, tests=(): f"fallback-{name}",
    )
    assert compat.patch_pyogg_library_loader(module) is True
    assert module.ExternalLibrary.load_other("opus") == "fallback-opus"
    # Idempotent: second patch keeps the same wrapper.
    wrapper = module.ExternalLibrary.load_other
    assert compat.patch_pyogg_library_loader(module) is True
    assert module.ExternalLibrary.load_other is wrapper


def test_patch_pyogg_library_loader_preserves_upstream_result():
    module = types.ModuleType("fake_library_loader")

    class ExternalLibrary:
        @staticmethod
        def load_other(name, paths=None, tests=None):
            return f"upstream-{name}"

    module.ExternalLibrary = ExternalLibrary
    assert compat.patch_pyogg_library_loader(module) is True
    assert module.ExternalLibrary.load_other("opus") == "upstream-opus"


def test_loader_finder_patches_on_import(tmp_path, monkeypatch):
    pytest.importorskip("LXST")
    import importlib

    compat.install_library_loader_hook()
    # Drop the real module so the finder path is exercised fresh. The parent
    # packages stay imported, so the import machinery invokes meta path
    # finders for the leaf with the correct parent path.
    monkeypatch.delitem(sys.modules, compat._LOADER_MODULE, raising=False)
    module = importlib.import_module(compat._LOADER_MODULE)
    assert getattr(
        module.ExternalLibrary.load_other,
        "_meshchatx_fallback",
        False,
    )


# _lxst_filterlib_path


def _patch_lxst_root(monkeypatch, root: Path):
    spec = types.SimpleNamespace(submodule_search_locations=[str(root)])
    monkeypatch.setattr(
        _importlib_util,
        "find_spec",
        lambda name, _spec=spec: _spec if name == "LXST" else None,
    )


def test_filterlib_path_native_lib_dir(tmp_path, monkeypatch):
    root = tmp_path / "LXST"
    root.mkdir()
    native = tmp_path / "native"
    native.mkdir()
    lib = native / "liblxst_filterlib.so"
    lib.write_bytes(b"\x7fELF")
    monkeypatch.setenv("MESHCHAT_NATIVE_LIB_DIR", str(native))
    monkeypatch.delitem(sys.modules, "LXST", raising=False)
    _patch_lxst_root(monkeypatch, root)
    assert self_check_media._lxst_filterlib_path() == lib


def test_filterlib_path_chaquopy_lazy_extract(tmp_path, monkeypatch):
    root = tmp_path / "LXST"
    root.mkdir()
    origin = root / "filterlib.so"
    monkeypatch.delenv("MESHCHAT_NATIVE_LIB_DIR", raising=False)
    monkeypatch.delenv("ANDROID_NATIVE_LIBRARY_DIR", raising=False)

    created = {"called": False}

    class Loader:
        @staticmethod
        def create_module(spec):
            created["called"] = True
            origin.write_bytes(b"\x7fELF")

    filterlib_spec = types.SimpleNamespace(origin=str(origin), loader=Loader())

    lxst_spec = types.SimpleNamespace(submodule_search_locations=[str(root)])

    def fake_find_spec(name):
        if name == "LXST":
            return lxst_spec
        if name == "LXST.filterlib":
            return filterlib_spec
        return None

    monkeypatch.setattr(_importlib_util, "find_spec", fake_find_spec)
    result = self_check_media._lxst_filterlib_path()
    assert created["called"] is True
    assert result == origin


def test_filterlib_path_rejects_origin_outside_root(tmp_path, monkeypatch):
    root = tmp_path / "LXST"
    root.mkdir()
    elsewhere = tmp_path / "other" / "filterlib.so"
    elsewhere.parent.mkdir()
    elsewhere.write_bytes(b"\x7fELF")
    monkeypatch.delenv("MESHCHAT_NATIVE_LIB_DIR", raising=False)
    monkeypatch.delenv("ANDROID_NATIVE_LIBRARY_DIR", raising=False)

    lxst_spec = types.SimpleNamespace(submodule_search_locations=[str(root)])
    filterlib_spec = types.SimpleNamespace(origin=str(elsewhere), loader=None)

    def fake_find_spec(name):
        if name == "LXST":
            return lxst_spec
        if name == "LXST.filterlib":
            return filterlib_spec
        return None

    monkeypatch.setattr(_importlib_util, "find_spec", fake_find_spec)
    assert self_check_media._lxst_filterlib_path() is None


def test_filterlib_path_plain_filterlib_so(tmp_path, monkeypatch):
    root = tmp_path / "LXST"
    root.mkdir()
    plain = root / "filterlib.so"
    plain.write_bytes(b"\x7fELF")
    monkeypatch.delenv("MESHCHAT_NATIVE_LIB_DIR", raising=False)
    monkeypatch.delenv("ANDROID_NATIVE_LIBRARY_DIR", raising=False)
    _patch_lxst_root(monkeypatch, root)
    monkeypatch.setattr(
        _importlib_util,
        "find_spec",
        lambda name: (
            types.SimpleNamespace(submodule_search_locations=[str(root)])
            if name == "LXST"
            else None
        ),
    )
    assert self_check_media._lxst_filterlib_path() == plain


def test_filterlib_path_ext_suffix_match(tmp_path, monkeypatch):
    import sysconfig

    root = tmp_path / "LXST"
    root.mkdir()
    ext = sysconfig.get_config_var("EXT_SUFFIX") or ""
    if not ext:
        pytest.skip("no EXT_SUFFIX on this interpreter")
    artifact = root / f"filterlib{ext}"
    artifact.write_bytes(b"\x7fELF")
    monkeypatch.delenv("MESHCHAT_NATIVE_LIB_DIR", raising=False)
    monkeypatch.delenv("ANDROID_NATIVE_LIBRARY_DIR", raising=False)
    monkeypatch.setattr(
        _importlib_util,
        "find_spec",
        lambda name: (
            types.SimpleNamespace(submodule_search_locations=[str(root)])
            if name == "LXST"
            else None
        ),
    )
    assert self_check_media._lxst_filterlib_path() == artifact


def test_filterlib_path_abi_mismatch_rejected(tmp_path, monkeypatch):
    root = tmp_path / "LXST"
    root.mkdir()
    # A foreign-ABI artifact (e.g. cpython-311 on a 3.15 host) must not match.
    foreign = root / "filterlib.cpython-311-x86_64-linux-gnu.so"
    foreign.write_bytes(b"\x7fELF")
    monkeypatch.delenv("MESHCHAT_NATIVE_LIB_DIR", raising=False)
    monkeypatch.delenv("ANDROID_NATIVE_LIBRARY_DIR", raising=False)
    monkeypatch.setattr(
        _importlib_util,
        "find_spec",
        lambda name: (
            types.SimpleNamespace(submodule_search_locations=[str(root)])
            if name == "LXST"
            else None
        ),
    )
    result = self_check_media._lxst_filterlib_path()
    if result is not None:
        # EXT_SUFFIX equal to the foreign name only if the host really is 3.11.
        import sysconfig

        assert result.name == f"filterlib{sysconfig.get_config_var('EXT_SUFFIX')}"


# opus_available / profile resolution


def test_opus_available_true_on_host():
    pytest.importorskip("LXST")
    tm = TelephoneManager(identity=MagicMock())
    try:
        from LXST.Codecs.libs.pyogg import opus as pyogg_opus
    except Exception:
        pytest.skip("pyogg not importable")
    if getattr(pyogg_opus, "libopus", None) is None:
        pytest.skip("libopus not available on this host")
    assert tm.opus_available() is True


def test_resolve_opus_profile_falls_back_to_codec2():
    pytest.importorskip("LXST")
    from LXST.Primitives.Telephony import Profiles

    tm = TelephoneManager(identity=MagicMock())
    with (
        patch.object(TelephoneManager, "opus_available", return_value=False),
        patch.object(TelephoneManager, "codec2_available", return_value=True),
    ):
        assert (
            tm.resolve_audio_profile_id(Profiles.QUALITY_MEDIUM)
            == Profiles.BANDWIDTH_LOW
        )


def test_resolve_opus_profile_kept_when_available():
    pytest.importorskip("LXST")
    from LXST.Primitives.Telephony import Profiles

    tm = TelephoneManager(identity=MagicMock())
    with (
        patch.object(TelephoneManager, "opus_available", return_value=True),
        patch.object(TelephoneManager, "codec2_available", return_value=False),
    ):
        assert (
            tm.resolve_audio_profile_id(Profiles.QUALITY_MEDIUM)
            == Profiles.QUALITY_MEDIUM
        )


def test_resolve_keeps_profile_when_neither_codec_available():
    pytest.importorskip("LXST")
    from LXST.Primitives.Telephony import Profiles

    tm = TelephoneManager(identity=MagicMock())
    with (
        patch.object(TelephoneManager, "opus_available", return_value=False),
        patch.object(TelephoneManager, "codec2_available", return_value=False),
    ):
        # Nothing serviceable: keep the requested profile rather than wedging.
        assert (
            tm.resolve_audio_profile_id(Profiles.QUALITY_MEDIUM)
            == Profiles.QUALITY_MEDIUM
        )


# caller_identified guard


def test_caller_identified_guard_clears_wedged_active_call():
    tm = TelephoneManager(identity=MagicMock())
    phone = MagicMock()
    tm.telephone = phone

    def raising_previous(link, identity):
        phone.active_call = link
        raise RuntimeError("The Opus library wasn't found or couldn't be loaded")

    phone._Telephone__caller_identified = raising_previous
    tm._install_caller_identified_guard()

    link = MagicMock()
    link.link_id = b"linkid"
    phone.active_call = link
    # The guard must swallow the codec failure after cleaning up so the phone
    # does not wedge in "available but busy" state.
    phone._Telephone__caller_identified(link, MagicMock())
    assert phone.active_call is None
    link.teardown.assert_called_once()


def test_caller_identified_guard_passes_through_on_success():
    tm = TelephoneManager(identity=MagicMock())
    phone = MagicMock()
    tm.telephone = phone

    calls = []

    def ok_previous(link, identity):
        calls.append((link, identity))

    phone._Telephone__caller_identified = ok_previous
    tm._install_caller_identified_guard()
    link = MagicMock()
    identity = MagicMock()
    phone._Telephone__caller_identified(link, identity)
    assert calls == [(link, identity)]
    link.teardown.assert_not_called()


def test_caller_identified_guard_idempotent():
    tm = TelephoneManager(identity=MagicMock())
    phone = MagicMock()
    tm.telephone = phone
    phone._Telephone__caller_identified = lambda link, identity: None
    tm._install_caller_identified_guard()
    wrapped = phone._Telephone__caller_identified
    tm._install_caller_identified_guard()
    assert phone._Telephone__caller_identified is wrapped


# /api/v1/telephone/audio-profiles opus reporting


@pytest.mark.asyncio
async def test_audio_profiles_api_reports_opus_availability(tmp_path):
    pytest.importorskip("LXST")
    from LXST.Primitives.Telephony import Profiles

    from meshchatx.meshchat import ReticulumMeshChat

    with (
        patch("RNS.Reticulum") as mock_rns,
        patch("RNS.Transport"),
        patch("LXMF.LXMRouter"),
        patch("meshchatx.meshchat.get_file_path", return_value="/tmp/mock_path"),
        patch("meshchatx.meshchat.generate_ssl_certificate"),
        patch_nonstarting_thread_safe(),
    ):
        import RNS

        mock_rns_instance = mock_rns.return_value
        mock_rns_instance.configpath = "/tmp/mock_config"
        mock_rns_instance.is_connected_to_shared_instance = False
        mock_rns_instance.transport_enabled.return_value = True

        mock_id = MagicMock(spec=RNS.Identity)
        mock_id.hash = b"test_hash_32_bytes_long_01234567"
        mock_id.hexhash = mock_id.hash.hex()
        mock_id.get_private_key.return_value = b"test_private_key"

        app = ReticulumMeshChat(
            identity=mock_id,
            storage_dir=str(tmp_path),
            reticulum_config_dir=str(tmp_path),
        )
        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/audio-profiles"
                and route.method == "GET"
            ):
                handler = route.handler
                break
        assert handler is not None

        codec2_ids = {
            Profiles.BANDWIDTH_ULTRA_LOW,
            Profiles.BANDWIDTH_VERY_LOW,
            Profiles.BANDWIDTH_LOW,
        }

        request = MagicMock()
        with (
            patch.object(TelephoneManager, "opus_available", return_value=False),
            patch.object(TelephoneManager, "codec2_available", return_value=True),
            patch(
                "meshchatx.android_codec2.probe_pycodec2",
                return_value=(True, None),
            ),
        ):
            response = await handler(request)
        import json as _json

        payload = _json.loads(response.body)
        assert payload["opus_available"] is False
        assert payload["codec2_available"] is True
        for entry in payload["audio_profiles"]:
            if entry["id"] in codec2_ids:
                assert entry["available"] is True
            else:
                assert entry["available"] is False
                assert entry["unavailable_reason"] == "opus"

        with (
            patch.object(TelephoneManager, "opus_available", return_value=True),
            patch.object(TelephoneManager, "codec2_available", return_value=False),
            patch(
                "meshchatx.android_codec2.probe_pycodec2",
                return_value=(False, "missing"),
            ),
        ):
            response = await handler(request)
        payload = _json.loads(response.body)
        assert payload["opus_available"] is True
        for entry in payload["audio_profiles"]:
            if entry["id"] in codec2_ids:
                assert entry["available"] is False
                assert entry["unavailable_reason"] == "codec2"
            else:
                assert entry["available"] is True


def patch_nonstarting_thread_safe():
    from tests.backend.support.thread_control import patch_nonstarting_thread

    return patch_nonstarting_thread()


def test_compat_module_loads_standalone_without_meshchatx_package():
    """Docker builder loads this file before the meshchatx package exists.

    docker/Dockerfile copies only lxst_pyogg_ctypes_compat.py and runs the
    patch script in a stage where `import meshchatx` fails. The module must
    not import meshchatx at top level.
    """
    import builtins

    path = (
        Path(__file__).resolve().parents[2]
        / "meshchatx"
        / "src"
        / "backend"
        / "lxst_pyogg_ctypes_compat.py"
    )
    real_import = builtins.__import__

    def blocking_import(name, *args, **kwargs):
        if name == "meshchatx" or name.startswith("meshchatx."):
            raise ModuleNotFoundError(f"No module named {name!r}")
        return real_import(name, *args, **kwargs)

    spec = _importlib_util.spec_from_file_location(
        "lxst_pyogg_ctypes_compat_standalone",
        path,
    )
    module = _importlib_util.module_from_spec(spec)
    with patch.object(builtins, "__import__", side_effect=blocking_import):
        spec.loader.exec_module(module)
    assert hasattr(module, "patch_cli")
