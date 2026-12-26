# SPDX-License-Identifier: 0BSD

import json
import os
import shutil
import tempfile
from unittest.mock import MagicMock, patch

import pytest


@pytest.fixture
def storage_dir():
    d = tempfile.mkdtemp()
    yield d
    shutil.rmtree(d, ignore_errors=True)


@pytest.fixture
def mock_rns():
    with patch("meshchatx.src.backend.page_node.RNS") as mock:
        mock_identity = MagicMock()
        mock_identity.hash = b"\x01" * 16
        mock_identity.get_public_key.return_value = b"\x02" * 64

        mock_destination = MagicMock()
        mock_destination.hash = b"\x03" * 16

        mock.Identity.return_value = mock_identity
        mock.Identity.from_file.return_value = mock_identity
        mock.Destination.return_value = mock_destination
        mock.Destination.IN = 1
        mock.Destination.SINGLE = 0
        mock.Destination.ALLOW_ALL = 0xFF
        mock.Transport = MagicMock()
        mock.vendor = MagicMock()
        mock.vendor.platformutils = MagicMock()
        mock.vendor.platformutils.is_windows.return_value = False

        yield mock, mock_identity, mock_destination


def _make_manager(storage_dir):
    from meshchatx.src.backend.page_node_manager import PageNodeManager

    return PageNodeManager(storage_dir)


class TestPageNodeManagerCreate:
    def test_create_node(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("My Server")
        assert node.name == "My Server"
        assert node.node_id in mgr.nodes
        assert os.path.isdir(node.base_dir)

    def test_add_page_without_starting(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Publish Target")
        saved_name = node.add_page("index", "hello mesh")
        assert saved_name == "index.mu"
        assert node.list_pages() == [{"name": "index.mu", "executable": False}]
        assert node.running is False

    def test_create_node_with_custom_id(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Custom", node_id="custom-123")
        assert node.node_id == "custom-123"

    def test_create_node_saves_config(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Saved")
        config_path = os.path.join(node.base_dir, "config.json")
        assert os.path.isfile(config_path)


class TestPageNodeManagerDelete:
    def test_delete_node(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("ToDelete")
        node_id = node.node_id
        base_dir = node.base_dir
        assert mgr.delete_node(node_id) is True
        assert node_id not in mgr.nodes
        assert not os.path.exists(base_dir)

    def test_delete_running_node_stops_first(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Running")
        mgr.start_node(node.node_id)
        assert node.running is True
        mgr.delete_node(node.node_id)
        assert node.running is False

    def test_delete_nonexistent_returns_false(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        assert mgr.delete_node("nonexistent") is False


class TestPageNodeManagerStartStop:
    def test_start_node(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("StartMe")
        dest_hash = mgr.start_node(node.node_id)
        assert node.running is True
        assert dest_hash is not None

    def test_start_already_running(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("AlreadyRunning")
        mgr.start_node(node.node_id)
        result = mgr.start_node(node.node_id)
        assert result is not None

    def test_start_nonexistent_raises(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        with pytest.raises(KeyError):
            mgr.start_node("nope")

    def test_stop_node(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("StopMe")
        mgr.start_node(node.node_id)
        mgr.stop_node(node.node_id)
        assert node.running is False

    def test_stop_nonexistent_raises(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        with pytest.raises(KeyError):
            mgr.stop_node("nope")

    def test_start_all(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        mgr.create_node("A", node_id="a")
        mgr.create_node("B", node_id="b")
        mgr.start_all()
        for node in mgr.nodes.values():
            assert node.running is True

    def test_stop_all(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        mgr.create_node("A", node_id="a")
        mgr.create_node("B", node_id="b")
        mgr.start_all()
        mgr.stop_all()
        for node in mgr.nodes.values():
            assert node.running is False


class TestPageNodeManagerAnnounce:
    def test_announce_node(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Announcer")
        mgr.start_node(node.node_id)
        _, _, mock_dest = mock_rns
        mgr.announce_node(node.node_id)
        mock_dest.announce.assert_called()

    def test_announce_nonexistent_raises(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        with pytest.raises(KeyError):
            mgr.announce_node("nope")

    def test_announce_all(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        mgr.create_node("A", node_id="a")
        mgr.create_node("B", node_id="b")
        mgr.start_all()
        _, _, mock_dest = mock_rns
        mgr.announce_all()
        assert mock_dest.announce.call_count >= 2


class TestPageNodeManagerAnnounceSettings:
    def test_create_node_with_custom_announce_settings(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node(
            "Custom",
            announce_enabled=False,
            announce_interval_seconds=3600,
        )
        assert node.announce_enabled is False
        assert node.announce_interval_seconds == 3600

    def test_create_node_defaults_announce_enabled(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Defaults")
        assert node.announce_enabled is True

    def test_create_node_with_executable_pages_enabled(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Dynamic", executable_pages_enabled=True)
        assert node.executable_pages_enabled is True

    def test_set_executable_pages_enabled_persists(self, storage_dir, mock_rns):
        from meshchatx.src.backend.page_node import PageNode

        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Dynamic")
        mgr.set_executable_pages_enabled(node.node_id, True)
        config = PageNode.load_config(node.base_dir)
        assert config["executable_pages_enabled"] is True

    def test_set_announce_settings_updates_node(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Settable")
        mgr.set_announce_settings(
            node.node_id,
            announce_enabled=False,
            announce_interval_seconds=3600,
        )
        assert node.announce_enabled is False
        assert node.announce_interval_seconds == 3600

    def test_set_announce_settings_persists_to_disk(self, storage_dir, mock_rns):
        from meshchatx.src.backend.page_node import PageNode

        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Persisted", node_id="persist-announce")
        mgr.set_announce_settings(node.node_id, announce_enabled=False)

        config = PageNode.load_config(node.base_dir)
        assert config["announce_enabled"] is False

    def test_set_announce_settings_nonexistent_raises(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        with pytest.raises(KeyError):
            mgr.set_announce_settings("nope", announce_enabled=False)

    def test_load_nodes_restores_announce_settings(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Reloaded", node_id="reload-1")
        mgr.set_announce_settings(
            node.node_id,
            announce_enabled=False,
            announce_interval_seconds=3600,
        )

        mgr2 = _make_manager(storage_dir)
        mgr2.load_nodes()
        reloaded = mgr2.nodes["reload-1"]
        assert reloaded.announce_enabled is False
        assert reloaded.announce_interval_seconds == 3600

    def test_load_nodes_restores_executable_page_names(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Scripts", node_id="reload-exec")
        node.add_page("dyn.mu", "#!/usr/bin/env python3\nprint(1)\n", executable=True)

        mgr2 = _make_manager(storage_dir)
        mgr2.load_nodes()
        reloaded = mgr2.nodes["reload-exec"]
        assert reloaded.is_page_executable("dyn.mu") is True

    def test_on_announce_callback_wired_through_manager(self, storage_dir, mock_rns):
        calls = []
        mgr = _make_manager(storage_dir)
        mgr.on_announce = calls.append
        node = mgr.create_node("Callback")
        mgr.start_node(node.node_id)
        assert calls == [node]

    def test_on_announce_callback_wired_for_loaded_nodes(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("ToReload", node_id="reload-cb")
        node.save_config()

        calls = []
        mgr2 = _make_manager(storage_dir)
        mgr2.on_announce = calls.append
        mgr2.load_nodes()
        mgr2.start_node("reload-cb")
        assert calls == [mgr2.nodes["reload-cb"]]


class TestPageNodeManagerAnnounceMigration:
    def _write_config(self, mgr, node_id, interval, config_version=None):
        node_dir = os.path.join(mgr.storage_dir, node_id)
        os.makedirs(node_dir, exist_ok=True)
        config = {
            "node_id": node_id,
            "name": "Stored Node",
            "announce_enabled": True,
            "announce_interval_seconds": interval,
        }
        if config_version is not None:
            config["config_version"] = config_version
        with open(os.path.join(node_dir, "config.json"), "w") as f:
            json.dump(config, f)

    def test_load_migrates_legacy_default_interval(self, storage_dir, mock_rns):
        from meshchatx.src.backend.page_node import (
            DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
            LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
            PageNode,
        )

        mgr = _make_manager(storage_dir)
        self._write_config(
            mgr,
            "legacy-default",
            LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
        )
        mgr.load_nodes()

        node = mgr.nodes["legacy-default"]
        assert node.announce_interval_seconds == DEFAULT_ANNOUNCE_INTERVAL_SECONDS
        config = PageNode.load_config(node.base_dir)
        assert config["announce_interval_seconds"] == DEFAULT_ANNOUNCE_INTERVAL_SECONDS

    def test_load_keeps_versioned_explicit_legacy_value(
        self,
        storage_dir,
        mock_rns,
    ):
        from meshchatx.src.backend.page_node import (
            LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
            NODE_CONFIG_VERSION,
        )

        mgr = _make_manager(storage_dir)
        self._write_config(
            mgr,
            "explicit-interval",
            LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
            config_version=NODE_CONFIG_VERSION,
        )
        mgr.load_nodes()
        assert (
            mgr.nodes["explicit-interval"].announce_interval_seconds
            == LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS
        )

    def test_load_keeps_custom_interval(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        self._write_config(mgr, "custom-interval", 3600)
        mgr.load_nodes()
        assert mgr.nodes["custom-interval"].announce_interval_seconds == 3600

    def test_load_clamps_sub_floor_interval(self, storage_dir, mock_rns):
        from meshchatx.src.backend.page_node import MIN_ANNOUNCE_INTERVAL_SECONDS

        mgr = _make_manager(storage_dir)
        self._write_config(mgr, "sub-floor", 300)
        mgr.load_nodes()
        assert (
            mgr.nodes["sub-floor"].announce_interval_seconds
            == MIN_ANNOUNCE_INTERVAL_SECONDS
        )

    def test_load_migrates_v2_default_interval(self, storage_dir, mock_rns):
        from meshchatx.src.backend.page_node import (
            DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
        )

        mgr = _make_manager(storage_dir)
        self._write_config(mgr, "v2-default", 3600, config_version=2)
        mgr.load_nodes()
        assert (
            mgr.nodes["v2-default"].announce_interval_seconds
            == DEFAULT_ANNOUNCE_INTERVAL_SECONDS
        )

    def test_load_keeps_explicit_interval_under_v2(self, storage_dir, mock_rns):
        from meshchatx.src.backend.page_node import (
            LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
        )

        mgr = _make_manager(storage_dir)
        self._write_config(
            mgr,
            "v2-explicit",
            LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
            config_version=2,
        )
        mgr.load_nodes()
        assert (
            mgr.nodes["v2-explicit"].announce_interval_seconds
            == LEGACY_DEFAULT_ANNOUNCE_INTERVAL_SECONDS
        )


class TestPageNodeManagerRename:
    def test_rename_node(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("OldName")
        mgr.rename_node(node.node_id, "NewName")
        assert node.name == "NewName"

    def test_rename_nonexistent_raises(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        with pytest.raises(KeyError):
            mgr.rename_node("nope", "Ignored")


class TestPageNodeManagerGetAndList:
    def test_get_node(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("FindMe")
        assert mgr.get_node(node.node_id) is node

    def test_get_node_missing(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        assert mgr.get_node("nope") is None

    def test_list_nodes(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        mgr.create_node("A", node_id="a")
        mgr.create_node("B", node_id="b")
        result = mgr.list_nodes()
        assert len(result) == 2
        ids = {n["node_id"] for n in result}
        assert ids == {"a", "b"}


class TestPageNodeManagerLoad:
    def test_load_nodes_from_disk(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Persisted", node_id="persist-1")
        node.save_config()

        mgr2 = _make_manager(storage_dir)
        mgr2.load_nodes()
        assert "persist-1" in mgr2.nodes
        assert mgr2.nodes["persist-1"].name == "Persisted"

    def test_load_nodes_skips_bad_dirs(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        bad_dir = os.path.join(mgr.storage_dir, "bad-node")
        os.makedirs(bad_dir, exist_ok=True)
        mgr.load_nodes()
        assert "bad-node" not in mgr.nodes

    def test_load_nodes_skips_already_loaded(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Already", node_id="already-1")
        node.save_config()
        mgr.load_nodes()
        assert len(mgr.nodes) == 1


class TestPageNodeNameLength:
    def test_add_page_without_pathconf(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Windows Path")
        with patch.object(os, "pathconf", None):
            saved_name = node.add_page("index", "hello mesh")
        assert saved_name == "index.mu"
        assert node.list_pages() == [{"name": "index.mu", "executable": False}]

    def test_add_page_and_file_on_windows_like_os(self, storage_dir, mock_rns):
        """Windows has no os.pathconf. Both pages and files must still save (issue 78)."""
        mgr = _make_manager(storage_dir)
        node = mgr.create_node("Windows Fallback")

        original = getattr(os, "pathconf", None)
        try:
            if hasattr(os, "pathconf"):
                del os.pathconf
            page_name = node.add_page("index", "hello mesh")
            file_name = node.add_file("notes.txt", "plain text")
        finally:
            if original is not None:
                os.pathconf = original

        assert page_name == "index.mu"
        assert file_name == "notes.txt"
        assert node.list_pages() == [{"name": "index.mu", "executable": False}]


class TestPageNodeManagerTeardown:
    def test_teardown_stops_and_clears(self, storage_dir, mock_rns):
        mgr = _make_manager(storage_dir)
        mgr.create_node("A", node_id="a")
        mgr.create_node("B", node_id="b")
        mgr.start_all()
        mgr.teardown()
        assert len(mgr.nodes) == 0


class TestPageNodeManagerLock:
    def test_concurrent_create_list_delete_does_not_corrupt_map(
        self,
        storage_dir,
        mock_rns,
    ):
        import threading

        mgr = _make_manager(storage_dir)
        errors = []

        def worker(prefix):
            try:
                for index in range(12):
                    node = mgr.create_node(
                        f"{prefix}-{index}",
                        node_id=f"{prefix}-{index}",
                    )
                    mgr.list_nodes()
                    mgr.snapshot_nodes()
                    mgr.get_node(node.node_id)
                    mgr.delete_node(node.node_id)
            except Exception as exc:
                errors.append(exc)

        threads = [threading.Thread(target=worker, args=(f"t{n}",)) for n in range(4)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=10)
            assert not thread.is_alive()
        assert errors == []
        assert mgr.nodes == {}
