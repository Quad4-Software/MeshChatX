# SPDX-License-Identifier: 0BSD

import os

from RNS.vendor.configobj import ConfigObj

from meshchatx.src.backend.announce_ingress import (
    LISTENED_DESTINATION_TYPES,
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
    assert requested == list(LISTENED_DESTINATION_TYPES)


def test_missing_reticulum_section_is_left_alone(tmp_path):
    path = tmp_path / "config"
    _write(path, "[interfaces]\n")

    assert ensure_required_announces_default(str(path)) is False
    cfg = ConfigObj(str(path))
    assert "filter" not in cfg


def test_existing_filter_section_gains_required_only(tmp_path):
    path = tmp_path / "config"
    _write(
        path,
        "[reticulum]\nenable_transport = No\n[filter]\nignored = Yes\n",
    )

    assert ensure_required_announces_default(str(path)) is True
    cfg = ConfigObj(str(path))
    assert cfg["filter"]["required_only"] == "Yes"
    assert cfg["filter"]["ignored"] == "Yes"


def test_transport_yes_keeps_an_existing_filter(tmp_path):
    path = tmp_path / "config"
    _write(
        path,
        "[reticulum]\nenable_transport = Yes\n[filter]\nrequired_only = No\n",
    )

    assert ensure_required_announces_default(str(path)) is False
    cfg = ConfigObj(str(path))
    assert cfg["filter"]["required_only"] == "No"


def test_standing_set_is_exactly_the_types_this_process_speaks():
    from meshchatx.src.backend.announce_ingress import LISTENED_DESTINATION_TYPES
    from meshchatx.src.backend.announce_manager import _ASPECT_STORE_ENABLE_KEYS
    from meshchatx.src.backend.map_data_manager import MAP_ASPECT
    from meshchatx.src.backend.page_node import APP_NAME as PAGE_APP
    from meshchatx.src.backend.page_node import ASPECT as PAGE_ASPECT
    from meshchatx.src.backend.rncp_handler import RNCPHandler
    from meshchatx.src.backend.rrc.protocol import DEFAULT_DEST_NAME
    from meshchatx.src.backend.update_types import RNS_UPDATE_ASPECT

    stored = set(_ASPECT_STORE_ENABLE_KEYS)
    path_only = {
        RNS_UPDATE_ASPECT,
        f"{RNCPHandler.APP_NAME}.receive",
        "rnstransport.remote.management",
    }
    gated = {DEFAULT_DEST_NAME, "meshchatx.plugin"}
    spoken = stored | path_only | {f"{PAGE_APP}.{PAGE_ASPECT}", MAP_ASPECT}

    assert set(LISTENED_DESTINATION_TYPES) == spoken
    assert not (set(LISTENED_DESTINATION_TYPES) & gated)
    assert len(LISTENED_DESTINATION_TYPES) == len(set(LISTENED_DESTINATION_TYPES))


def _stack_filter_keeps(full_name):
    import RNS

    transport = RNS.Transport
    name_hash = RNS.Destination.name_hash(full_name)
    if transport.blocked_destination_types and name_hash in (
        transport.blocked_destination_types
    ):
        return False
    if not transport.required_destinations_only:
        return True
    if name_hash in transport.allowed_destination_types:
        return True
    if name_hash in transport.client_destination_types:
        return True
    return False


class _StackFilter:
    def __enter__(self):
        import RNS

        transport = RNS.Transport
        self.transport = transport
        self.required = transport.required_destinations_only
        self.client = dict(transport.client_destination_types)
        self.allowed = dict(transport.allowed_destination_types)
        self.blocked = dict(transport.blocked_destination_types)
        self.names = dict(transport.destination_type_map)
        self.flagged = dict(transport.flagged_type_map)
        self.handlers = {
            key: list(value) for key, value in transport.announce_handlers.items()
        }
        transport.required_destinations_only = True
        transport.client_destination_types.clear()
        transport.allowed_destination_types.clear()
        transport.blocked_destination_types.clear()
        return self

    def __exit__(self, *_exc):
        transport = self.transport
        transport.required_destinations_only = self.required
        transport.client_destination_types.clear()
        transport.client_destination_types.update(self.client)
        transport.allowed_destination_types.clear()
        transport.allowed_destination_types.update(self.allowed)
        transport.blocked_destination_types.clear()
        transport.blocked_destination_types.update(self.blocked)
        transport.destination_type_map.clear()
        transport.destination_type_map.update(self.names)
        transport.flagged_type_map.clear()
        transport.flagged_type_map.update(self.flagged)
        transport.announce_handlers.clear()
        transport.announce_handlers.update(self.handlers)
        return False


def test_required_only_keeps_used_types_and_drops_the_rest():
    import threading

    import RNS

    from meshchatx.src.backend.announce_handler import AnnounceHandler

    unused = (
        "sideband.lxmf",
        "nomadnetwork.browser",
        "lxmf.propagation.node",
        "rrc.hub",
        "rrc.room",
        "meshchatx.plugin",
        "rnsh.io",
        "LXMF.delivery",
        "lxmf.delivery ",
        " lxmf.delivery",
    )
    requester = os.urandom(16)
    errors = []

    def want_all(index):
        who = bytes([index]) + requester[1:]
        errors.extend(
            name
            for name in LISTENED_DESTINATION_TYPES
            if not transport._wants_destination_type(name, who, None)
        )

    with _StackFilter():
        transport = RNS.Transport
        for name in LISTENED_DESTINATION_TYPES:
            assert transport._wants_destination_type(name, requester, None) is True

        hashes = [
            RNS.Destination.name_hash(name) for name in LISTENED_DESTINATION_TYPES
        ]
        assert len(set(hashes)) == len(LISTENED_DESTINATION_TYPES)
        for name in LISTENED_DESTINATION_TYPES:
            assert _stack_filter_keeps(name) is True
        for name in unused:
            assert _stack_filter_keeps(name) is False

        stranger = AnnounceHandler("sideband.lxmf", lambda *_args: None)
        transport.register_announce_handler(stranger)
        assert _stack_filter_keeps("sideband.lxmf") is False
        transport.deregister_announce_handler(stranger)

        assert transport._wants_destination_type("rrc.hub", requester, None) is True
        assert _stack_filter_keeps("rrc.hub") is True
        assert transport._unwants_destination_type("rrc.hub", requester, None) is True
        assert _stack_filter_keeps("rrc.hub") is False
        for name in LISTENED_DESTINATION_TYPES:
            assert _stack_filter_keeps(name) is True

        transport.required_destinations_only = False
        assert _stack_filter_keeps("sideband.lxmf") is True
        transport.required_destinations_only = True
        assert _stack_filter_keeps("sideband.lxmf") is False

        threads = [
            threading.Thread(target=want_all, args=(index,)) for index in range(4)
        ]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        assert errors == []
        for name in LISTENED_DESTINATION_TYPES:
            assert _stack_filter_keeps(name) is True
        assert _stack_filter_keeps("rrc.hub") is False

        assert transport.block_destination_type("lxmf.delivery") is True
        assert _stack_filter_keeps("lxmf.delivery") is False
        assert (
            transport._wants_destination_type("lxmf.delivery", requester, None) is False
        )


def test_handlers_request_only_aspects_this_process_uses(monkeypatch):
    import RNS

    from meshchatx.src.backend.announce_ingress import LISTENED_DESTINATION_TYPES
    from meshchatx.src.backend.identity_context import IdentityContext

    def run(rrc_enabled):
        wanted = []
        registered = []

        def remember(name):
            wanted.append(name)
            return True

        monkeypatch.setattr(
            "meshchatx.src.backend.identity_context.want_destination_type",
            remember,
        )
        monkeypatch.setattr(
            RNS.Transport,
            "register_announce_handler",
            lambda handler: registered.append(handler.aspect_filter),
        )

        class Flag:
            def get(self):
                return rrc_enabled

        context = IdentityContext.__new__(IdentityContext)
        context.config = type("Config", (), {"rrc_enabled": Flag()})()
        context.app = object()
        context.announce_handlers = []
        IdentityContext.register_announce_handlers(context)
        return wanted, registered

    stored = [
        "lxst.telephony",
        "lxmf.delivery",
        "lxmf.propagation",
        "nomadnetwork.node",
        "map-data-v1",
    ]
    wanted, registered = run(False)
    assert wanted == registered == stored
    assert set(stored) <= set(LISTENED_DESTINATION_TYPES)

    wanted, registered = run(True)
    assert wanted == registered == [*stored, "rrc.hub"]
