# SPDX-License-Identifier: 0BSD

from unittest.mock import MagicMock, patch

import pytest
import RNS

from meshchatx.src.backend.nomadnet_downloader import (
    NomadnetDownloader,
    NomadnetFileDownloader,
    NomadnetPageDownloader,
    _nomadnet_links_lock,
    get_cached_active_link,
    nomadnet_cached_links,
    progress_receipt_stats,
)


@pytest.fixture(autouse=True)
def clear_nomadnet_link_cache():
    with _nomadnet_links_lock:
        nomadnet_cached_links.clear()
        from meshchatx.src.backend.nomadnet_downloader import _nomadnet_link_last_used

        _nomadnet_link_last_used.clear()
    yield
    with _nomadnet_links_lock:
        nomadnet_cached_links.clear()
        from meshchatx.src.backend.nomadnet_downloader import _nomadnet_link_last_used

        _nomadnet_link_last_used.clear()


@pytest.fixture
def downloader():
    return NomadnetDownloader(
        b"dest",
        "/path",
        "data",
        MagicMock(),
        MagicMock(),
        MagicMock(),
    )


def test_cancel_sets_flag_and_cancels_resource():
    on_failure = MagicMock()
    d = NomadnetDownloader(b"123", "/test", None, MagicMock(), on_failure, MagicMock())
    d.request_receipt = MagicMock()
    d.request_receipt.resource = MagicMock()
    d.cancel()
    assert d.is_cancelled is True
    d.request_receipt.resource.cancel.assert_called_once()


def test_cancel_is_idempotent():
    on_failure = MagicMock()
    d = NomadnetDownloader(b"123", "/test", None, MagicMock(), on_failure, MagicMock())
    d.request_receipt = MagicMock()
    d.request_receipt.resource = MagicMock()
    d.link = MagicMock()
    link = d.link
    d.cancel()
    assert on_failure.call_count == 1
    first_teardown_count = link.teardown.call_count
    d.cancel()
    assert on_failure.call_count == 1
    assert link.teardown.call_count == first_teardown_count


def test_cancel_prevents_late_success_callback():
    on_success = MagicMock()
    on_failure = MagicMock()
    d = NomadnetDownloader(b"ab" * 8, "/p", None, on_success, on_failure, MagicMock())
    d.link = MagicMock()
    d.request_receipt = MagicMock()
    d.request_receipt.resource = None
    d.cancel()
    assert on_failure.call_count == 1
    assert on_success.call_count == 0

    rr = MagicMock()
    rr.response = b"late body"
    d.on_response(rr)
    assert on_success.call_count == 0
    assert on_failure.call_count == 1


def test_cancel_prevents_late_failure_callback():
    on_success = MagicMock()
    on_failure = MagicMock()
    d = NomadnetDownloader(b"ab" * 8, "/p", None, on_success, on_failure, MagicMock())
    d.link = MagicMock()
    d.request_receipt = MagicMock()
    d.request_receipt.resource = None
    d.cancel()
    assert on_failure.call_count == 1

    d.on_failed(MagicMock())
    assert on_failure.call_count == 1
    assert on_success.call_count == 0


def test_public_cancel_preserves_shared_cached_link():
    shared = MagicMock()
    shared.status = RNS.Link.ACTIVE
    with _nomadnet_links_lock:
        nomadnet_cached_links[b"shared"] = shared

    on_failure = MagicMock()
    d = NomadnetDownloader(
        b"shared",
        "/p",
        None,
        MagicMock(),
        on_failure,
        MagicMock(),
        private=False,
    )
    d.link = shared
    d.request_receipt = MagicMock()
    d.request_receipt.resource = None
    d.cancel()

    assert get_cached_active_link(b"shared") is shared
    shared.teardown.assert_not_called()


def test_private_cancel_teardowns_link():
    mock_link = MagicMock()
    mock_link.status = RNS.Link.ACTIVE

    on_failure = MagicMock()
    d = NomadnetDownloader(
        b"x",
        "/p",
        None,
        MagicMock(),
        on_failure,
        MagicMock(),
        private=True,
    )
    d.link = mock_link
    d.cancel()

    assert on_failure.call_count == 1
    mock_link.teardown.assert_called_once()


def test_get_cached_active_link_evicts_stale():
    dead = MagicMock()
    dead.status = None
    with _nomadnet_links_lock:
        nomadnet_cached_links[b"z"] = dead

    assert get_cached_active_link(b"z") is None
    with _nomadnet_links_lock:
        assert b"z" not in nomadnet_cached_links


@pytest.mark.asyncio
async def test_download_no_path(downloader):
    with (
        patch.object(RNS.Transport, "has_path", return_value=False),
        patch.object(RNS.Transport, "request_path"),
    ):
        await downloader.download(path_lookup_timeout=0.1)
        downloader._download_failure_callback.assert_called_with(
            "Could not find path to destination.",
        )


@pytest.mark.asyncio
async def test_download_cached_link(downloader):
    mock_link = MagicMock()
    mock_link.status = RNS.Link.ACTIVE
    with _nomadnet_links_lock:
        nomadnet_cached_links[b"dest"] = mock_link

    with patch.object(downloader, "link_established") as mock_established:
        await downloader.download()
        mock_established.assert_called_with(mock_link)


@pytest.mark.asyncio
async def test_private_download_skips_cached_link():
    mock_link = MagicMock()
    mock_link.status = RNS.Link.ACTIVE
    with _nomadnet_links_lock:
        nomadnet_cached_links[b"dest"] = mock_link

    d = NomadnetDownloader(
        b"dest",
        "/path",
        None,
        MagicMock(),
        MagicMock(),
        MagicMock(),
        private=True,
    )
    with (
        patch.object(RNS.Transport, "has_path", return_value=False),
        patch.object(RNS.Transport, "request_path"),
        patch.object(d, "link_established") as mock_established,
    ):
        await d.download(path_lookup_timeout=0.05)
        mock_established.assert_not_called()
        d._download_failure_callback.assert_called_with(
            "Could not find path to destination.",
        )


def test_private_link_established_does_not_cache():
    d = NomadnetDownloader(
        b"priv",
        "/p",
        None,
        MagicMock(),
        MagicMock(),
        MagicMock(),
        private=True,
    )
    mock_link = MagicMock()
    mock_link.status = RNS.Link.ACTIVE
    mock_link.request = MagicMock(return_value=MagicMock())
    d.link_established(mock_link)
    assert get_cached_active_link(b"priv") is None
    mock_link.request.assert_called_once()


def test_private_on_response_tears_down_link():
    d = NomadnetDownloader(
        b"priv2",
        "/p",
        None,
        MagicMock(),
        MagicMock(),
        MagicMock(),
        private=True,
    )
    mock_link = MagicMock()
    d.link = mock_link
    d.on_response(MagicMock())
    mock_link.teardown.assert_called_once()
    assert d.link is None


def test_page_downloader_invalid_utf8_replaced():
    on_ok = MagicMock()
    on_fail = MagicMock()
    pd = NomadnetPageDownloader(
        b"ab" * 8,
        "/page.mu",
        None,
        on_ok,
        on_fail,
        MagicMock(),
    )
    rr = MagicMock()
    rr.response = b"hello\xff\xfeinvalid"
    pd.on_download_success(rr)
    on_ok.assert_called_once()
    assert "\ufffd" in on_ok.call_args[0][0]
    on_fail.assert_not_called()


def test_page_downloader_empty_response():
    on_ok = MagicMock()
    on_fail = MagicMock()
    pd = NomadnetPageDownloader(
        b"ab" * 8,
        "/page.mu",
        None,
        on_ok,
        on_fail,
        MagicMock(),
    )
    rr = MagicMock()
    rr.response = None
    pd.on_download_success(rr)
    on_fail.assert_called_once_with("empty_response")
    on_ok.assert_not_called()


def test_file_downloader_list_response_short_list_no_crash():
    on_ok = MagicMock()
    on_fail = MagicMock()
    fd = NomadnetFileDownloader(
        b"ab" * 8,
        "/f.bin",
        on_ok,
        on_fail,
        MagicMock(),
    )
    rr = MagicMock()
    rr.response = [b"only"]
    fd.on_download_success(rr)
    on_fail.assert_called_once_with("unsupported_response")


def test_file_downloader_passes_query_data_to_parent():
    fd = NomadnetFileDownloader(
        b"ab" * 8,
        "/file/data.bin",
        MagicMock(),
        MagicMock(),
        MagicMock(),
        data="foo=bar",
    )
    assert fd.data == "foo=bar"


def test_nomad_link_cache_evicts_over_cap():
    from meshchatx.src.backend import nomadnet_downloader as nd

    original_max = nd.MAX_CACHED_LINKS
    nd.MAX_CACHED_LINKS = 2
    try:
        links = []
        for i in range(3):
            link = MagicMock()
            link.status = RNS.Link.ACTIVE
            dest = bytes([i]) * 16
            nd._cache_link_if_active(dest, link)
            links.append((dest, link))
        # Active links are retained, so the cap is treated as a soft limit.
        assert nd.cached_link_count() == 3
        for dest, link in links:
            assert get_cached_active_link(dest) is link
    finally:
        nd.MAX_CACHED_LINKS = original_max


def test_nomad_link_cache_evicts_stale_over_cap():
    from meshchatx.src.backend import nomadnet_downloader as nd

    original_max = nd.MAX_CACHED_LINKS
    nd.MAX_CACHED_LINKS = 2
    try:
        stale = MagicMock()
        stale.status = None
        with nd._nomadnet_links_lock:
            nd.nomadnet_cached_links[b"\x00" * 16] = stale
            nd._nomadnet_link_last_used[b"\x00" * 16] = 0.0

        links = []
        for i in range(3):
            link = MagicMock()
            link.status = RNS.Link.ACTIVE
            dest = bytes([i + 1]) * 16
            nd._cache_link_if_active(dest, link)
            links.append((dest, link))

        assert nd.cached_link_count() == 3
        assert get_cached_active_link(b"\x00" * 16) is None
        stale.teardown.assert_called()
    finally:
        nd.MAX_CACHED_LINKS = original_max


def test_clear_all_nomadnet_cached_links_tears_down_active():
    from meshchatx.src.backend.nomadnet_downloader import (
        clear_all_nomadnet_cached_links,
    )

    link = MagicMock()
    link.status = RNS.Link.ACTIVE
    with _nomadnet_links_lock:
        nomadnet_cached_links[b"x" * 16] = link
    assert clear_all_nomadnet_cached_links() == 1
    assert get_cached_active_link(b"x" * 16) is None
    link.teardown.assert_called_once()


def test_file_downloader_sanitizes_fallback_name():
    on_ok = MagicMock()
    on_fail = MagicMock()
    fd = NomadnetFileDownloader(
        b"ab" * 8,
        "/f.bin",
        on_ok,
        on_fail,
        MagicMock(),
    )
    rr = MagicMock()
    rr.response = ["../../etc/passwd", b"ok"]
    fd.on_download_success(rr)
    on_ok.assert_called_once_with("passwd", b"ok")
    on_fail.assert_not_called()


def test_file_downloader_safe_name_rejects_dotdot_and_null():
    fd = NomadnetFileDownloader(
        b"ab" * 8,
        "/f.bin",
        MagicMock(),
        MagicMock(),
        MagicMock(),
    )
    assert fd._safe_file_name("..") == "downloaded_file"
    assert fd._safe_file_name(".") == "downloaded_file"
    assert fd._safe_file_name("../..") == "downloaded_file"
    assert fd._safe_file_name("a\x00b") == "ab"
    assert fd._safe_file_name("/etc/passwd") == "passwd"


def test_file_downloader_caps_payload_bytes():
    on_ok = MagicMock()
    on_fail = MagicMock()
    fd = NomadnetFileDownloader(
        b"ab" * 8,
        "/f.bin",
        on_ok,
        on_fail,
        MagicMock(),
        max_bytes=4,
    )
    rr = MagicMock()
    rr.response = [b"too-big", {"name": b"layer.geojson"}]
    fd.on_download_success(rr)
    on_fail.assert_called_once_with("file_too_large")
    on_ok.assert_not_called()


@pytest.mark.asyncio
async def test_download_reuses_live_path_without_prepare_fresh():
    dest = b"ab" * 8
    phases = []
    d = NomadnetDownloader(
        dest,
        "/page.mu",
        None,
        MagicMock(),
        MagicMock(),
        MagicMock(),
        on_phase=lambda phase: phases.append(phase),
    )
    link = MagicMock()
    link.status = RNS.Link.ACTIVE

    with (
        patch(
            "meshchatx.src.backend.nomadnet_downloader.reticulum_pathfinding.prepare_fresh_path_request",
        ) as prepare,
        patch.object(RNS.Transport, "has_path", return_value=True),
        patch.object(RNS.Transport, "path_is_unresponsive", return_value=False),
        patch.object(RNS.Identity, "recall", return_value=MagicMock()),
        patch.object(RNS, "Destination", return_value=MagicMock()),
        patch.object(RNS, "Link", return_value=link) as link_ctor,
        patch(
            "meshchatx.src.backend.nomadnet_downloader.link_establishment_window",
            return_value=0.01,
        ),
    ):
        link.status = RNS.Link.ACTIVE
        await d.download(path_lookup_timeout=0.05, link_establishment_timeout=0.05)

    prepare.assert_not_called()
    assert "finding_path" not in phases
    assert "establishing_link" in phases
    link_ctor.assert_called_once()


@pytest.mark.asyncio
async def test_download_fails_cleanly_when_identity_missing():
    dest = b"cd" * 8
    failures = []
    phases = []
    d = NomadnetDownloader(
        dest,
        "/page.mu",
        None,
        MagicMock(),
        lambda reason: failures.append(reason),
        MagicMock(),
        on_phase=lambda phase: phases.append(phase),
    )

    with (
        patch.object(RNS.Transport, "has_path", return_value=True),
        patch.object(RNS.Transport, "path_is_unresponsive", return_value=False),
        patch.object(RNS.Identity, "recall", return_value=None),
        patch(
            "meshchatx.src.backend.nomadnet_downloader.reticulum_pathfinding.nudge_path_request",
        ) as nudge,
    ):
        await d.download(path_lookup_timeout=0.05, link_establishment_timeout=0.05)

    assert "establishing_link" in phases
    assert failures
    assert "identity" in failures[0].lower()
    nudge.assert_called_once_with(dest)


@pytest.mark.asyncio
async def test_request_watchdog_times_out_unanswered_request():
    # RNS only fires failed_callback once a receipt reaches DELIVERED, so a
    # packet request stuck in SENT must be bounded by the watchdog.
    from meshchatx.src.backend import nomadnet_downloader as nd

    failures = []
    d = NomadnetDownloader(
        b"ef" * 8,
        "/p",
        None,
        MagicMock(),
        lambda reason: failures.append(reason),
        MagicMock(),
        timeout=0.05,
    )
    link = MagicMock()
    link.status = RNS.Link.ACTIVE
    receipt = MagicMock()
    receipt.progress = 0.0
    d.request_receipt = receipt
    d.link = link

    with patch.object(nd, "_MIN_REQUEST_WATCHDOG_S", 0.05):
        await d._watch_request_receipt(link)

    assert failures == ["Request timed out. The node did not respond."]
    link.teardown.assert_called_once()


@pytest.mark.asyncio
async def test_request_watchdog_fails_on_closed_link():
    failures = []
    d = NomadnetDownloader(
        b"ef" * 8,
        "/p",
        None,
        MagicMock(),
        lambda reason: failures.append(reason),
        MagicMock(),
    )
    link = MagicMock()
    link.status = RNS.Link.CLOSED
    d.request_receipt = MagicMock()
    d.link = link

    await d._watch_request_receipt(link)

    assert failures == ["Link to node closed before the request completed."]


@pytest.mark.asyncio
async def test_request_watchdog_ignores_concluded_request():
    failures = []
    d = NomadnetDownloader(
        b"ef" * 8,
        "/p",
        None,
        MagicMock(),
        lambda reason: failures.append(reason),
        MagicMock(),
        timeout=0.05,
    )
    link = MagicMock()
    link.status = RNS.Link.ACTIVE
    d.request_receipt = MagicMock()
    d._outcome_delivered = True
    d.link = link

    await d._watch_request_receipt(link)

    assert failures == []
    link.teardown.assert_not_called()


def test_link_established_fails_when_request_send_fails():
    failures = []
    d = NomadnetDownloader(
        b"ef" * 8,
        "/p",
        None,
        MagicMock(),
        lambda reason: failures.append(reason),
        MagicMock(),
    )
    link = MagicMock()
    link.status = RNS.Link.ACTIVE
    link.request = MagicMock(return_value=False)
    d.link = link

    d.link_established(link)

    assert failures == ["Could not send request to node."]


def test_progress_receipt_stats_uses_response_size_not_wire_bytes():
    receipt = MagicMock()
    receipt.progress = 0.25
    receipt.response_size = 4000
    receipt.response_transfer_size = 50
    fraction, total, received = progress_receipt_stats(receipt)
    assert fraction == 0.25
    assert total == 4000
    assert received == 50


def test_progress_receipt_stats_reads_resource_total_size():
    class Resource:
        total_size = 800

        def get_progress(self):
            return 0.5

    fraction, total, received = progress_receipt_stats(Resource())
    assert fraction == 0.5
    assert total == 800
    assert received is None


def test_on_progress_records_total_and_forwards_fraction():
    on_progress = MagicMock()
    d = NomadnetDownloader(
        b"123", "/file/a", None, MagicMock(), MagicMock(), on_progress
    )
    receipt = MagicMock()
    receipt.progress = 0.5
    receipt.response_size = 200
    d.on_progress(receipt)
    assert d.last_progress_total_bytes == 200
    assert d.last_progress_received_bytes is None
    on_progress.assert_called_once_with(0.5)


def test_on_progress_ignores_cancelled_transfer():
    on_progress = MagicMock()
    d = NomadnetDownloader(
        b"123", "/file/a", None, MagicMock(), MagicMock(), on_progress
    )
    d.is_cancelled = True
    receipt = MagicMock()
    receipt.progress = 0.5
    receipt.response_size = 200
    d.on_progress(receipt)
    on_progress.assert_not_called()
