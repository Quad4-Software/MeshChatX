# SPDX-License-Identifier: 0BSD

"""Regression tests for docs upload, search, and announce list HTTP limits."""

import json
from unittest.mock import MagicMock

import pytest

from meshchatx.src.backend.docs_manager import MAX_DOCS_SEARCH_QUERY_LEN
from meshchatx.src.backend.http.routes.favourites import ANNOUNCE_HTTP_MAX_LIMIT
from meshchatx.src.backend.message_handler import MessageHandler
from tests.backend.http_request_stubs import JsonContent, RawContent


def _route_handler(app, path: str, method: str):
    for route in app.get_routes():
        if route.path == path and route.method == method:
            return route.handler
    return None


def _empty_body_request():
    request = MagicMock()
    request.content = RawContent([b""])
    request.query = {}

    async def _multipart_fail():
        raise ValueError("multipart required")

    request.multipart = _multipart_fail
    return request


@pytest.mark.asyncio
async def test_docs_upload_empty_body_returns_400(mock_app):
    handler = _route_handler(mock_app, "/api/v1/docs/upload", "POST")
    assert handler is not None
    response = await handler(_empty_body_request())
    assert response.status == 400


@pytest.mark.asyncio
async def test_docs_upload_json_body_returns_400(mock_app):
    handler = _route_handler(mock_app, "/api/v1/docs/upload", "POST")
    request = MagicMock()
    request.content = JsonContent({"not": "multipart"})
    request.query = {}

    async def _multipart_fail():
        raise ValueError("multipart required")

    request.multipart = _multipart_fail
    response = await handler(request)
    assert response.status == 400


@pytest.mark.asyncio
async def test_docs_search_rejects_long_query(mock_app):
    handler = _route_handler(mock_app, "/api/v1/docs/search", "GET")
    request = MagicMock()
    request.query = {"q": "x" * (MAX_DOCS_SEARCH_QUERY_LEN + 1)}
    response = await handler(request)
    assert response.status == 400


@pytest.mark.asyncio
async def test_announces_list_clamps_http_limit(mock_app):
    handler = _route_handler(mock_app, "/api/v1/announces", "GET")
    assert handler is not None

    mock_app._default_announce_fetch_limit = MagicMock(return_value=100)
    seen_limits = []

    def _capture_limit(**kwargs):
        seen_limits.append(kwargs.get("limit"))
        return []

    mock_app.announce_manager.get_filtered_announces = _capture_limit
    mock_app.announce_manager.get_filtered_announces_count = MagicMock(return_value=0)
    mock_app._batch_convert_announces_to_api_dicts = MagicMock(return_value=[])
    mock_app.database.misc.get_blocked_destinations = MagicMock(return_value=[])

    request = MagicMock()
    request.query = {"limit": str(ANNOUNCE_HTTP_MAX_LIMIT + 1_000_000)}
    response = await handler(request)
    assert response.status == 200
    assert seen_limits
    assert seen_limits[0] == ANNOUNCE_HTTP_MAX_LIMIT


@pytest.mark.asyncio
async def test_propagation_nodes_list_caps_huge_limit(mock_app):
    handler = _route_handler(mock_app, "/api/v1/lxmf/propagation-nodes", "GET")
    assert handler is not None

    captured = {}

    def _get_announces(**kwargs):
        captured.update(kwargs)
        return []

    mock_app.current_context = MagicMock(running=True)
    mock_app.current_context.database = mock_app.database
    mock_app.database.announces.get_announces = _get_announces
    mock_app.database.announces.index_announces_by_identity_aspect = MagicMock(
        return_value={},
    )
    mock_app.database.announces.get_announces_for_identity_hashes = MagicMock(
        return_value=[],
    )
    mock_app.get_local_propagation_node_stats = MagicMock(return_value={})

    request = MagicMock()
    request.query = {"limit": "999999"}
    response = await handler(request)
    assert response.status == 200
    assert captured["limit"] == MessageHandler.MAX_CONVERSATIONS_LIMIT


@pytest.mark.asyncio
async def test_propagation_nodes_missing_limit_uses_default(mock_app):
    handler = _route_handler(mock_app, "/api/v1/lxmf/propagation-nodes", "GET")
    captured = {}

    def _get_announces(**kwargs):
        captured.update(kwargs)
        return []

    mock_app.current_context = MagicMock(running=True)
    mock_app.current_context.database = mock_app.database
    mock_app.database.announces.get_announces = _get_announces
    mock_app.database.announces.index_announces_by_identity_aspect = MagicMock(
        return_value={},
    )
    mock_app.database.announces.get_announces_for_identity_hashes = MagicMock(
        return_value=[],
    )
    mock_app.get_local_propagation_node_stats = MagicMock(return_value={})

    request = MagicMock()
    request.query = {}
    response = await handler(request)
    assert response.status == 200
    assert captured["limit"] == MessageHandler.DEFAULT_CONVERSATIONS_LIMIT


@pytest.mark.asyncio
async def test_filesync_upload_error_response_hides_path(mock_app):
    handler = _route_handler(mock_app, "/api/v1/filesync/upload", "POST")

    async def _multipart():
        raise OSError("/secret/path/upload.tmp: permission denied")

    request = MagicMock()
    request.multipart = _multipart
    request.query = {}
    response = await handler(request)
    assert response.status == 400
    body = json.loads(response.body)
    assert "/secret/path" not in body.get("error", body.get("message", ""))


@pytest.mark.asyncio
async def test_page_nodes_upload_error_response_hides_path(mock_app):
    handler = _route_handler(mock_app, "/api/v1/page-nodes/{node_id}/files", "POST")
    mock_app.page_node_manager.get_node = MagicMock(return_value=MagicMock())

    async def _multipart():
        raise OSError("/secret/path/upload.tmp: permission denied")

    request = MagicMock()
    request.match_info = {"node_id": "n1"}
    request.multipart = _multipart
    response = await handler(request)
    assert response.status == 400
    body = (
        json.loads(response.text)
        if hasattr(response, "text")
        else json.loads(
            response.body,
        )
    )
    message = str(body.get("error") or body.get("message") or body)
    assert "/secret/path" not in message
