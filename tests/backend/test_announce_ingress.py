# SPDX-License-Identifier: 0BSD

import os

from RNS.vendor.configobj import ConfigObj

from meshchatx.src.backend.announce_ingress import (
    ensure_required_announces_default,
    want_destination_type,
    want_listened_destination_types,
)


def _write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(text)


def test_defaults_required_only_when_unset_and_transport_off(tmp_path):
    path = tmp_path / "config"
    _write(path, "[reticulum]\nenable_transport = No\n")

    assert ensure_required_announces_default(str(path)) is True

    cfg = ConfigObj(str(path))
    assert cfg["filter"]["required_only"] == "Yes"
    assert ensure_required_announces_default(str(path)) is False


def test_keeps_explicit_required_only_no(tmp_path):
    path = tmp_path / "config"
    _write(
        path,
        "[reticulum]\nenable_transport = False\n[filter]\nrequired_only = No\n",
    )

    assert ensure_required_announces_default(str(path)) is False
    cfg = ConfigObj(str(path))
    assert cfg["filter"]["required_only"] == "No"


def test_leaves_transport_nodes_unfiltered(tmp_path):
    path = tmp_path / "config"
    _write(path, "[reticulum]\nenable_transport = Yes\n")

    assert ensure_required_announces_default(str(path)) is False
    cfg = ConfigObj(str(path))
    assert "filter" not in cfg


def test_want_destination_type_registers_with_the_running_instance(monkeypatch):
    requested = []

    class Instance:
        def wants_destination_type(self, full_name):
            requested.append(full_name)
            return True

    monkeypatch.setattr("RNS.Reticulum.get_instance", lambda: Instance())

    assert want_destination_type(" nomadnetwork.node ") is True
    assert requested == ["nomadnetwork.node"]
    assert want_destination_type("  ") is False


def test_want_listened_types_covers_the_standing_set(monkeypatch):
    requested = []

    class Instance:
        def wants_destination_type(self, full_name):
            requested.append(full_name)
            return True

    monkeypatch.setattr("RNS.Reticulum.get_instance", lambda: Instance())

    want_listened_destination_types()
    assert "lxmf.delivery" in requested
    assert "lxmf.propagation" in requested
    assert "lxst.telephony" in requested
    assert "nomadnetwork.node" in requested
    assert "map-data-v1" in requested
    assert "meshchatx.update" in requested
    assert "rncp.receive" in requested
    assert "rnstransport.remote.management" in requested
