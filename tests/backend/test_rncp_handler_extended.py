# SPDX-License-Identifier: 0BSD

import asyncio
import os
from unittest.mock import MagicMock, patch

import pytest
import RNS
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from meshchatx.src.backend.rncp_handler import (
    _FORBIDDEN_RECEIVED_NAMES,
    _RESERVED_RNCP_TOP,
    RNCPHandler,
)


@pytest.fixture
def mock_reticulum():
    return MagicMock()


@pytest.fixture
def mock_identity():
    return MagicMock()


@pytest.fixture
def rncp_handler(mock_reticulum, mock_identity, tmp_path):
    storage_dir = tmp_path / "storage"
    storage_dir.mkdir()
    return RNCPHandler(mock_reticulum, mock_identity, str(storage_dir))


def test_rncp_handler_init(rncp_handler, mock_reticulum, mock_identity):
    assert rncp_handler.reticulum == mock_reticulum
    assert rncp_handler.identity == mock_identity
    assert rncp_handler.active_transfers == {}


@patch("meshchatx.src.backend.rncp_handler.RNS.Identity")
@patch("meshchatx.src.backend.rncp_handler.RNS.Destination")
@patch("meshchatx.src.backend.rncp_handler.RNS.Reticulum")
def test_setup_receive_destination(
    mock_rns_reticulum,
    mock_dest,
    mock_identity_class,
    rncp_handler,
):
    mock_rns_reticulum.identitypath = "/tmp/rns/identities"
    mock_id_obj = MagicMock()
    mock_identity_class.from_file.return_value = mock_id_obj
    mock_dest_obj = MagicMock()
    mock_dest_obj.hash = b"dest_hash"
    mock_dest.return_value = mock_dest_obj

    with patch("os.path.isfile", return_value=True):
        hash_hex = rncp_handler.setup_receive_destination(allowed_hashes=["abcd"])
        assert hash_hex == b"dest_hash".hex()
        assert bytes.fromhex("abcd") in rncp_handler.allowed_identity_hashes


def test_receive_sender_identified_allowed(rncp_handler):
    mock_link = MagicMock()
    mock_identity = MagicMock()
    mock_identity.hash = b"allowed"
    rncp_handler.allowed_identity_hashes = [b"allowed"]

    rncp_handler._receive_sender_identified(mock_link, mock_identity)
    mock_link.teardown.assert_not_called()


def test_receive_sender_identified_denied(rncp_handler):
    mock_link = MagicMock()
    mock_identity = MagicMock()
    mock_identity.hash = b"denied"
    rncp_handler.allowed_identity_hashes = [b"allowed"]

    rncp_handler._receive_sender_identified(mock_link, mock_identity)
    mock_link.teardown.assert_called_once()


def test_receive_resource_callback(rncp_handler):
    mock_resource = MagicMock()
    mock_resource.link.get_remote_identity.return_value.hash = b"allowed"
    rncp_handler.allowed_identity_hashes = [b"allowed"]

    assert rncp_handler._receive_resource_callback(mock_resource) is True

    mock_resource.link.get_remote_identity.return_value.hash = b"denied"
    assert rncp_handler._receive_resource_callback(mock_resource) is False


def test_receive_resource_started(rncp_handler):
    mock_resource = MagicMock()
    mock_resource.hash = b"res_hash"

    rncp_handler._receive_resource_started(mock_resource)
    assert b"res_hash".hex() in rncp_handler.active_transfers
    assert rncp_handler.active_transfers[b"res_hash".hex()]["status"] == "receiving"


def test_get_listener_status_not_listening(rncp_handler):
    s = rncp_handler.get_listener_status()
    assert s["listening"] is False
    assert s["destination_hash"] is None
    assert s["allowed_hashes"] == []


@patch("meshchatx.src.backend.rncp_handler.RNS.Transport")
@patch("meshchatx.src.backend.rncp_handler.RNS.Identity")
@patch("meshchatx.src.backend.rncp_handler.RNS.Destination")
@patch("meshchatx.src.backend.rncp_handler.RNS.Reticulum")
def test_teardown_receive_destination_deregisters(
    mock_rns_reticulum,
    mock_dest_class,
    mock_identity_class,
    mock_transport,
    rncp_handler,
):
    mock_rns_reticulum.identitypath = "/tmp/rns/identities"
    mock_id_obj = MagicMock()
    mock_identity_class.from_file.return_value = mock_id_obj
    mock_dest_obj = MagicMock()
    mock_dest_obj.hash = b"\x01" * 16
    mock_dest_class.return_value = mock_dest_obj

    with patch("os.path.isfile", return_value=True):
        rncp_handler.setup_receive_destination(allowed_hashes=["ab" * 16])

    rncp_handler.teardown_receive_destination()

    mock_transport.deregister_destination.assert_called_once_with(mock_dest_obj)
    assert rncp_handler.receive_destination is None


@patch("meshchatx.src.backend.rncp_handler.RNS.Transport")
@patch("meshchatx.src.backend.rncp_handler.RNS.Identity")
@patch("meshchatx.src.backend.rncp_handler.RNS.Destination")
@patch("meshchatx.src.backend.rncp_handler.RNS.Reticulum")
def test_setup_receive_destination_idempotent_restarts_listener(
    mock_rns_reticulum,
    mock_dest_class,
    mock_identity_class,
    mock_transport,
    rncp_handler,
):
    mock_rns_reticulum.identitypath = "/tmp/rns/identities"
    mock_id_obj = MagicMock()
    mock_identity_class.from_file.return_value = mock_id_obj
    first_dest = MagicMock()
    first_dest.hash = b"\x02" * 16
    second_dest = MagicMock()
    second_dest.hash = b"\x03" * 16
    mock_dest_class.side_effect = [first_dest, second_dest]

    with patch("os.path.isfile", return_value=True):
        rncp_handler.setup_receive_destination(allowed_hashes=["cd" * 16])
        rncp_handler.setup_receive_destination(allowed_hashes=["ef" * 16])

    assert mock_transport.deregister_destination.call_count == 1
    assert mock_transport.deregister_destination.call_args[0][0] is first_dest
    assert rncp_handler.receive_destination is second_dest


@patch("meshchatx.src.backend.rncp_handler.RNS.Transport")
@patch("meshchatx.src.backend.rncp_handler.RNS.Identity")
@patch("meshchatx.src.backend.rncp_handler.RNS.Destination")
@patch("meshchatx.src.backend.rncp_handler.RNS.Reticulum")
def test_setup_receive_destination_empty_allowlist_clears_previous(
    mock_rns_reticulum,
    mock_dest_class,
    mock_identity_class,
    mock_transport,
    rncp_handler,
):
    mock_rns_reticulum.identitypath = "/tmp/rns/identities"
    mock_id_obj = MagicMock()
    mock_identity_class.from_file.return_value = mock_id_obj
    mock_dest_obj = MagicMock()
    mock_dest_obj.hash = b"\x04" * 16
    mock_dest_class.return_value = mock_dest_obj

    with patch("os.path.isfile", return_value=True):
        rncp_handler.setup_receive_destination(allowed_hashes=["cd" * 16])
        assert len(rncp_handler.allowed_identity_hashes) == 1
        rncp_handler.setup_receive_destination(allowed_hashes=[])
        assert rncp_handler.allowed_identity_hashes == []


class _CapturingResource:
    served_path = None

    def __init__(self, file_obj, link, metadata=None, auto_compress=True, **kwargs):
        _CapturingResource.served_path = getattr(file_obj, "name", None)
        file_obj.close()


class _FakeLink:
    def __init__(self, link_id):
        self.link_id = link_id

    def get_remote_identity(self):
        return None


def test_fetch_request_without_jail_is_denied(rncp_handler, tmp_path):
    """A fetch listener with no jail must never serve arbitrary host files."""
    secret = tmp_path / "host_secret.key"
    secret.write_text("PRIVATE")
    rncp_handler.fetch_jail = None
    _CapturingResource.served_path = None

    link = _FakeLink(link_id=b"link-id")
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch(
            "meshchatx.src.backend.rncp_handler.RNS.Resource",
            _CapturingResource,
        ),
    ):
        transport.active_links = [link]
        result = rncp_handler._fetch_request(
            path="fetch_file",
            data=str(secret),
            request_id=None,
            link_id=link.link_id,
            remote_identity=None,
            requested_at=0,
        )

    assert result == RNCPHandler.REQ_FETCH_NOT_ALLOWED
    assert _CapturingResource.served_path is None


def test_fetch_request_jail_blocks_traversal(rncp_handler, tmp_path):
    """Path traversal outside the jail is rejected."""
    jail = tmp_path / "share"
    jail.mkdir()
    secret = tmp_path / "host_secret.key"
    secret.write_text("PRIVATE")
    rncp_handler.fetch_jail = str(jail)
    _CapturingResource.served_path = None

    link = _FakeLink(link_id=b"link-id")
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch(
            "meshchatx.src.backend.rncp_handler.RNS.Resource",
            _CapturingResource,
        ),
    ):
        transport.active_links = [link]
        result = rncp_handler._fetch_request(
            path="fetch_file",
            data="../host_secret.key",
            request_id=None,
            link_id=link.link_id,
            remote_identity=None,
            requested_at=0,
        )

    assert result == RNCPHandler.REQ_FETCH_NOT_ALLOWED
    assert _CapturingResource.served_path is None


def test_fetch_request_jail_serves_file_inside_jail(rncp_handler, tmp_path):
    """A file inside the jail is served normally."""
    jail = tmp_path / "share"
    jail.mkdir()
    shared = jail / "public.txt"
    shared.write_text("ok")
    rncp_handler.fetch_jail = str(jail)
    _CapturingResource.served_path = None

    link = _FakeLink(link_id=b"link-id")
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch(
            "meshchatx.src.backend.rncp_handler.RNS.Resource",
            _CapturingResource,
        ),
    ):
        transport.active_links = [link]
        result = rncp_handler._fetch_request(
            path="fetch_file",
            data="public.txt",
            request_id=None,
            link_id=link.link_id,
            remote_identity=None,
            requested_at=0,
        )

    assert result is True
    assert _CapturingResource.served_path == str(shared)


def test_fetch_request_jail_blocks_null_byte(rncp_handler, tmp_path):
    """Null bytes in fetch paths are denied, not raised."""
    jail = tmp_path / "share"
    jail.mkdir()
    rncp_handler.fetch_jail = str(jail)
    _CapturingResource.served_path = None
    link = _FakeLink(link_id=b"link-null")
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch(
            "meshchatx.src.backend.rncp_handler.RNS.Resource",
            _CapturingResource,
        ),
    ):
        transport.active_links = [link]
        result = rncp_handler._fetch_request(
            path="fetch_file",
            data="\0../x",
            request_id=None,
            link_id=link.link_id,
            remote_identity=None,
            requested_at=0,
        )
    assert result == RNCPHandler.REQ_FETCH_NOT_ALLOWED
    assert _CapturingResource.served_path is None


@patch("meshchatx.src.backend.rncp_handler.RNS.Identity")
@patch("meshchatx.src.backend.rncp_handler.RNS.Destination")
@patch("meshchatx.src.backend.rncp_handler.RNS.Reticulum")
def test_setup_defaults_jail_when_fetch_enabled(
    mock_rns_reticulum,
    mock_dest_class,
    mock_identity_class,
    rncp_handler,
):
    """Enabling fetch without a jail confines reads to a shared subdirectory."""
    mock_rns_reticulum.identitypath = "/tmp/rns/identities"
    mock_identity_class.from_file.return_value = MagicMock()
    mock_dest_obj = MagicMock()
    mock_dest_obj.hash = b"\x05" * 16
    mock_dest_class.return_value = mock_dest_obj

    with patch("os.path.isfile", return_value=True):
        rncp_handler.setup_receive_destination(
            allowed_hashes=["ab" * 16],
            fetch_allowed=True,
            fetch_jail=None,
        )

    assert rncp_handler.fetch_jail
    assert rncp_handler.fetch_jail.endswith("rncp_shared")


@patch("meshchatx.src.backend.rncp_handler.RNS.Identity")
@patch("meshchatx.src.backend.rncp_handler.RNS.Destination")
@patch("meshchatx.src.backend.rncp_handler.RNS.Reticulum")
def test_setup_receive_destination_rejects_fetch_jail_outside_share(
    mock_rns_reticulum,
    mock_dest_class,
    mock_identity_class,
    rncp_handler,
):
    mock_rns_reticulum.identitypath = "/tmp/rns/identities"
    mock_identity_class.from_file.return_value = MagicMock()
    mock_dest_obj = MagicMock()
    mock_dest_obj.hash = b"\x05" * 16
    mock_dest_class.return_value = mock_dest_obj

    with patch("os.path.isfile", return_value=True):
        with pytest.raises(PermissionError, match="RNCP share"):
            rncp_handler.setup_receive_destination(
                allowed_hashes=["ab" * 16],
                fetch_allowed=True,
                fetch_jail="/",
            )
        with pytest.raises(PermissionError, match="RNCP share"):
            rncp_handler.setup_receive_destination(
                allowed_hashes=["ab" * 16],
                fetch_allowed=True,
                fetch_jail=rncp_handler.storage_dir,
            )


def test_default_fetch_save_dir_under_storage(rncp_handler, tmp_path):
    path = rncp_handler._default_fetch_save_dir()
    assert path.endswith(os.path.join("rncp", "downloads"))
    assert os.path.isdir(path)


def test_cancel_transfer_marks_active(rncp_handler):
    rncp_handler.active_transfers["abc"] = {"status": "sending"}
    out = rncp_handler.cancel_transfer("abc")
    assert out["cancelled"] == ["abc"]
    assert rncp_handler.active_transfers["abc"]["status"] == "cancelled"
    assert rncp_handler._is_cancelled("abc")


@pytest.mark.asyncio
async def test_fetch_file_save_error_resolves_and_raises(rncp_handler, tmp_path):
    """Save failures must resolve the waiter instead of hanging forever."""
    dest = b"\x44" * 16
    link = MagicMock()
    link.status = 1
    concluded = {}
    save_dir = os.path.join(rncp_handler.storage_dir, "rncp", "downloads")

    def capture_concluded(callback):
        concluded["cb"] = callback

    def request(_path, data=None, response_callback=None, failed_callback=None):
        receipt = MagicMock()
        receipt.response = b"ok"
        response_callback(receipt)
        resource = MagicMock()
        resource.status = RNS.Resource.COMPLETE
        resource.metadata = {"name": b"file.txt"}
        resource.data.name = str(tmp_path / "missing-fetch-payload")
        concluded["cb"](resource)

    link.set_resource_concluded_callback.side_effect = capture_concluded
    link.request.side_effect = request

    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rncp_handler.RNS.Identity") as identity,
        patch("meshchatx.src.backend.rncp_handler.RNS.Destination"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link", return_value=link),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link.ACTIVE", 1),
        patch(
            "meshchatx.src.backend.rncp_handler.link_establishment_window",
            return_value=1.0,
        ),
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = MagicMock()
        with pytest.raises(Exception, match="Transfer failed: error:"):
            await rncp_handler.fetch_file(
                dest,
                "file.txt",
                timeout=0.1,
                save_path=save_dir,
            )

    link.teardown.assert_called()
    assert not os.path.exists(os.path.join(save_dir, "file.txt"))


_TRAVERSAL_PATHS = (
    "../etc/passwd",
    "../../host_secret.key",
    "/etc/passwd",
    "....//....//evil",
    "share/../../outside.txt",
    "\0../x",
)


@settings(
    max_examples=80,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    data=st.one_of(
        st.sampled_from(_TRAVERSAL_PATHS),
        st.text(min_size=0, max_size=200),
    ),
)
def test_fetch_request_path(rncp_handler, tmp_path, data):
    """Fetch never serves outside the jail. Success only for files inside it."""
    jail = tmp_path / "share"
    jail.mkdir(exist_ok=True)
    inside = jail / "ok.txt"
    if not inside.exists():
        inside.write_text("ok")
    outside = tmp_path / "host_secret.key"
    if not outside.exists():
        outside.write_text("PRIVATE")
    rncp_handler.fetch_jail = str(jail)
    _CapturingResource.served_path = None

    link = _FakeLink(link_id=b"link-ref")
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch(
            "meshchatx.src.backend.rncp_handler.RNS.Resource",
            _CapturingResource,
        ),
    ):
        transport.active_links = [link]
        result = rncp_handler._fetch_request(
            path="fetch_file",
            data=data,
            request_id=None,
            link_id=link.link_id,
            remote_identity=None,
            requested_at=0,
        )

    assert result in (
        True,
        False,
        None,
        RNCPHandler.REQ_FETCH_NOT_ALLOWED,
    )
    jail_real = os.path.realpath(str(jail))
    outside_real = os.path.realpath(str(outside))
    if result is True:
        served = _CapturingResource.served_path
        assert served is not None
        served_real = os.path.realpath(served)
        assert served_real == jail_real or served_real.startswith(jail_real + os.sep)
        assert served_real != outside_real
    else:
        assert _CapturingResource.served_path is None


@settings(
    max_examples=80,
    deadline=None,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
)
@given(
    file_path=st.one_of(
        st.sampled_from((*_TRAVERSAL_PATHS, "identity", "identity.bak", "")),
        st.text(min_size=0, max_size=200),
    ),
)
def test_resolve_send_path(rncp_handler, file_path):
    """Resolved send paths stay under storage or home and never expose identity keys."""
    storage = os.path.realpath(rncp_handler.storage_dir)
    home = os.path.expanduser("~")
    home_real = os.path.realpath(home) if home and home != "~" else None
    try:
        real = rncp_handler._resolve_send_path(file_path)
    except (ValueError, PermissionError, FileNotFoundError, OSError, TypeError):
        return
    assert isinstance(real, str)
    real = os.path.realpath(real)
    under_storage = real == storage or real.startswith(storage + os.sep)
    under_home = home_real is not None and (
        real == home_real or real.startswith(home_real + os.sep)
    )
    assert under_storage or under_home
    assert os.path.basename(real) not in _FORBIDDEN_RECEIVED_NAMES
    if under_storage and real != storage:
        first = os.path.relpath(real, storage).split(os.sep, 1)[0]
        assert first not in _RESERVED_RNCP_TOP
        assert not first.endswith(".db")
    parts = {part for part in real.split(os.sep) if part}
    assert not (parts & {".ssh", ".gnupg"})
    assert os.path.isfile(real)


# --- Regression tests: terminal status retention, fetch tracking, send/HTTP validation ---


def test_get_transfer_status_survives_terminal_resource_pop(rncp_handler):
    resource = MagicMock()
    resource.get_progress.return_value = 0.4
    rncp_handler.active_transfers["tid1"] = {
        "resource": resource,
        "status": "failed",
        "error": "boom",
        "saved_path": None,
        "file_path": "/tmp/x.bin",
        "progress": 0.4,
    }
    rncp_handler._on_transfer_terminal("tid1")
    entry = rncp_handler.active_transfers["tid1"]
    assert "resource" not in entry

    status = rncp_handler.get_transfer_status("tid1")
    assert status is not None
    assert status["status"] == "failed"
    assert status["error"] == "boom"
    assert status["progress"] == pytest.approx(0.4)
    assert "saved_path" in status


def test_get_transfer_status_completed_progress_is_one(rncp_handler):
    resource = MagicMock()
    resource.get_progress.return_value = 0.9
    rncp_handler.active_transfers["tid2"] = {
        "resource": resource,
        "status": "completed",
        "saved_path": "/tmp/done.bin",
        "file_path": "/tmp/x.bin",
        "progress": 0.0,
    }
    rncp_handler._on_transfer_terminal("tid2")
    status = rncp_handler.get_transfer_status("tid2")
    assert status["progress"] == pytest.approx(1.0)
    assert status["saved_path"] == "/tmp/done.bin"


def test_receive_resource_concluded_missing_metadata_marks_error(rncp_handler):
    rncp_handler._emit_receive_event = MagicMock()
    resource = MagicMock()
    resource.status = RNS.Resource.COMPLETE
    resource.metadata = None
    resource.hash = b"\x01" * 16
    transfer_id = resource.hash.hex()
    rncp_handler.active_transfers[transfer_id] = {
        "resource": resource,
        "status": "receiving",
    }

    rncp_handler._receive_resource_concluded(resource)

    entry = rncp_handler.active_transfers[transfer_id]
    assert entry["status"] == "error"
    assert entry["error"] == "missing resource metadata"
    event = rncp_handler._emit_receive_event.call_args[0][0]
    assert event["status"] == "error"
    assert event["error"] == "missing resource metadata"


def _fetch_patches(link):
    return (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Identity"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Destination"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link", return_value=link),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link.ACTIVE", 1),
        patch(
            "meshchatx.src.backend.rncp_handler.link_establishment_window",
            return_value=1.0,
        ),
    )


def _make_fetch_link(response_value, resource_factory=None):
    link = MagicMock()
    link.status = 1
    concluded = {}

    def capture_concluded(callback):
        concluded["cb"] = callback

    def capture_started(callback):
        concluded["started_cb"] = callback

    def request(_path, data=None, response_callback=None, failed_callback=None):
        receipt = MagicMock()
        receipt.response = response_value
        response_callback(receipt)
        if resource_factory is not None:
            resource = resource_factory()
            concluded["started_cb"](resource)
            concluded["cb"](resource)

    link.set_resource_concluded_callback.side_effect = capture_concluded
    link.set_resource_started_callback.side_effect = capture_started
    link.request.side_effect = request
    return link


async def _run_fetch(rncp_handler, link, dest, **kwargs):
    patches = _fetch_patches(link)
    with (
        patches[0] as transport,
        patches[1] as identity,
        patches[2],
        patches[3],
        patches[4],
        patches[5],
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = MagicMock()
        return await rncp_handler.fetch_file(dest, "file.txt", timeout=0.1, **kwargs)


@pytest.mark.asyncio
async def test_fetch_file_response_none_is_remote_error(rncp_handler):
    dest = b"\x44" * 16
    link = _make_fetch_link(None)
    with pytest.raises(Exception, match="Remote error during fetch request"):
        await _run_fetch(rncp_handler, link, dest)
    link.teardown.assert_called()


@pytest.mark.asyncio
async def test_fetch_file_response_false_is_not_found(rncp_handler):
    dest = b"\x44" * 16
    link = _make_fetch_link(False)
    with pytest.raises(FileNotFoundError, match="File not found on remote"):
        await _run_fetch(rncp_handler, link, dest)
    link.teardown.assert_called()


@pytest.mark.asyncio
async def test_fetch_file_not_allowed_is_permission_error(rncp_handler):
    dest = b"\x44" * 16
    link = _make_fetch_link(rncp_handler.REQ_FETCH_NOT_ALLOWED)
    with pytest.raises(PermissionError, match="not allowed"):
        await _run_fetch(rncp_handler, link, dest)


@pytest.mark.asyncio
async def test_fetch_file_tracks_transfer_and_returns_id(rncp_handler, tmp_path):
    dest = b"\x44" * 16
    payload = tmp_path / "payload-src"
    payload.write_bytes(b"hello")

    def make_resource():
        resource = MagicMock()
        resource.status = RNS.Resource.COMPLETE
        resource.metadata = {"name": b"file.txt"}
        resource.data.name = str(payload)
        resource.hash = b"\x99" * 16
        resource.get_progress.return_value = 1.0
        resource.total_size = 5
        return resource

    link = _make_fetch_link(b"ok", resource_factory=make_resource)
    result = await _run_fetch(rncp_handler, link, dest)

    expected_tid = (b"\x99" * 16).hex()
    assert result["transfer_id"] == expected_tid
    assert result["status"] == "completed"
    assert os.path.isfile(result["file_path"])

    status = rncp_handler.get_transfer_status(expected_tid)
    assert status is not None
    assert status["status"] == "completed"
    assert status["progress"] == pytest.approx(1.0)
    assert status["saved_path"] == result["file_path"]
    assert "resource" not in rncp_handler.active_transfers[expected_tid]


@pytest.mark.asyncio
async def test_fetch_file_recall_none_raises_timeout(rncp_handler):
    dest = b"\x44" * 16
    link = MagicMock()
    link.status = 1
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rncp_handler.RNS.Identity") as identity,
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = None
        with pytest.raises(TimeoutError, match="Could not recall identity"):
            await rncp_handler.fetch_file(dest, "file.txt", timeout=0.1)


def _send_patches(link):
    return (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Identity"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Destination"),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link", return_value=link),
        patch("meshchatx.src.backend.rncp_handler.RNS.Link.ACTIVE", 1),
        patch(
            "meshchatx.src.backend.rncp_handler.link_establishment_window",
            return_value=1.0,
        ),
    )


@pytest.mark.asyncio
async def test_send_file_recall_none_raises_timeout(rncp_handler, tmp_path):
    dest = b"\x44" * 16
    src = tmp_path / "src.bin"
    src.write_bytes(b"data")
    with (
        patch("meshchatx.src.backend.rncp_handler.RNS.Transport") as transport,
        patch("meshchatx.src.backend.rncp_handler.RNS.Identity") as identity,
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = None
        rncp_handler._resolve_send_path = lambda p: p
        with pytest.raises(TimeoutError, match="Could not recall identity"):
            await rncp_handler.send_file(dest, str(src), timeout=0.1)


@pytest.mark.asyncio
async def test_send_file_closed_link_raises_not_accepted(rncp_handler, tmp_path):
    dest = b"\x44" * 16
    src = tmp_path / "src.bin"
    src.write_bytes(b"data")

    link = MagicMock()
    link.status = 1

    resource_holder = {}

    real_resource_cls = RNS.Resource

    class FakeResource:
        COMPLETE = real_resource_cls.COMPLETE

        def __init__(self, data, link_arg, **kwargs):
            self.status = 0  # neither COMPLETE nor terminal
            self.hash = b"\x07" * 16
            resource_holder["r"] = self

        def cancel(self):
            pass

    def set_link_closed():
        link.status = RNS.Link.CLOSED

    patches = _send_patches(link)
    rncp_handler._resolve_send_path = lambda p: p
    with (
        patches[0] as transport,
        patches[1] as identity,
        patches[2],
        patches[3],
        patches[4],
        patches[5],
        patch("meshchatx.src.backend.rncp_handler.RNS.Resource", FakeResource),
    ):
        transport.has_path.return_value = True
        identity.recall.return_value = MagicMock()

        original_send = rncp_handler.send_file

        async def run():
            task = asyncio.create_task(original_send(dest, str(src), timeout=5.0))
            # Let the sender enter its wait loop, then close the link.
            await asyncio.sleep(0.3)
            set_link_closed()
            return await task

        with pytest.raises(Exception, match="not accepted"):
            await run()


def _rncp_route(path, method):
    from aiohttp import web as aio_web

    from meshchatx.src.backend.http.routes.rn_tools import register_rn_tools_routes

    routes = aio_web.RouteTableDef()
    app = MagicMock()
    register_rn_tools_routes(routes, app)
    for route in routes:
        if route.path == path and route.method == method:
            return route.handler, app
    raise AssertionError(f"route not found: {method} {path}")


@pytest.mark.asyncio
async def test_rncp_send_rejects_short_destination_hash():
    from tests.backend.http_request_stubs import json_request

    handler, _app = _rncp_route("/api/v1/rncp/send", "POST")
    request = json_request({"destination_hash": "abcd", "file_path": "/tmp/x"})
    response = await handler(request)
    assert response.status == 400
    assert "32 hex characters" in response.text


@pytest.mark.asyncio
async def test_rncp_send_rejects_empty_destination_hash():
    from tests.backend.http_request_stubs import json_request

    handler, _app = _rncp_route("/api/v1/rncp/send", "POST")
    request = json_request({"destination_hash": "", "file_path": "/tmp/x"})
    response = await handler(request)
    assert response.status == 400


@pytest.mark.asyncio
async def test_rncp_fetch_rejects_short_destination_hash():
    from tests.backend.http_request_stubs import json_request

    handler, _app = _rncp_route("/api/v1/rncp/fetch", "POST")
    request = json_request({"destination_hash": "aabb", "file_path": "x"})
    response = await handler(request)
    assert response.status == 400
    assert "32 hex characters" in response.text
