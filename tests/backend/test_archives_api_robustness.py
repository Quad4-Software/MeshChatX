# SPDX-License-Identifier: 0BSD

"""Robustness tests for REST handlers (archives, bundled docs, lxmf send) and related WS paths."""

import asyncio
import json
from unittest.mock import AsyncMock, MagicMock

import pytest
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

import meshchatx.meshchat as meshchat_module
from tests.backend.http_request_stubs import json_request


def _handler(app, method: str, path: str):
    for route in app.get_routes():
        if route.method == method and route.path == path:
            return route.handler
    return None


@pytest.mark.asyncio
async def test_get_archives_returns_json_for_edge_case_queries(mock_app):
    handler = _handler(mock_app, "GET", "/api/v1/nomadnet/archives")
    assert handler is not None

    edge_queries = [
        ({}, 1, 25),
        ({"q": "", "page": "1", "limit": "100"}, 1, 100),
        (
            {"q": "%00%3Cscript%3E", "page": "not-a-number", "limit": "not-a-number"},
            1,
            25,
        ),
        ({"page": "-5", "limit": "0"}, 1, 1),
        ({"limit": "99999"}, 1, 100),
        ({"page": "1", "limit": "-1"}, 1, 1),
    ]
    for query, expected_page, expected_limit in edge_queries:
        request = MagicMock()
        request.query = query
        response = await handler(request)
        assert response.status == 200
        payload = json.loads(response.body)
        assert isinstance(payload.get("archives"), list)
        pagination = payload.get("pagination") or {}
        assert pagination.get("page") == expected_page
        assert pagination.get("limit") == expected_limit


@settings(
    max_examples=60,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
    deadline=None,
)
@given(
    q=st.text(max_size=800),
    page=st.one_of(
        st.integers(min_value=-1000, max_value=10**9),
        st.text(max_size=40),
    ),
    limit=st.one_of(
        st.integers(min_value=-1000, max_value=10**9),
        st.text(max_size=40),
    ),
)
@pytest.mark.asyncio
async def test_get_archives_query_fuzz(mock_app, q, page, limit):
    handler = _handler(mock_app, "GET", "/api/v1/nomadnet/archives")
    assert handler is not None

    request = MagicMock()
    request.query = {
        "q": q,
        "page": str(page),
        "limit": str(limit),
    }
    response = await handler(request)
    assert response.status == 200
    payload = json.loads(response.body)
    assert isinstance(payload.get("archives"), list)
    assert "pagination" in payload


@pytest.mark.asyncio
async def test_delete_archives_requires_nonempty_ids(mock_app):
    handler = _handler(mock_app, "DELETE", "/api/v1/nomadnet/archives")
    assert handler is not None

    request = json_request({"ids": []})
    response = await handler(request)
    assert response.status == 400


@pytest.mark.asyncio
async def test_meshchatx_docs_content_requires_path(mock_app):
    handler = _handler(mock_app, "GET", "/api/v1/meshchatx-docs/content")
    assert handler is not None
    request = MagicMock()
    request.query = {}
    response = await handler(request)
    assert response.status == 400


@pytest.mark.asyncio
async def test_meshchatx_docs_content_rejects_invalid_path(mock_app):
    handler = _handler(mock_app, "GET", "/api/v1/meshchatx-docs/content")
    assert handler is not None
    request = MagicMock()
    request.query = {"path": "../secret.md"}
    response = await handler(request)
    assert response.status == 400
    body = json.loads(response.body)
    assert body["error"] == "Invalid path"


@pytest.mark.asyncio
async def test_meshchatx_docs_list_accepts_lang_query(mock_app):
    handler = _handler(mock_app, "GET", "/api/v1/meshchatx-docs/list")
    assert handler is not None
    request = MagicMock()
    request.query = {"lang": "de"}
    response = await handler(request)
    assert response.status == 200
    body = json.loads(response.body)
    assert "docs" in body
    assert "sections" in body


@settings(
    max_examples=40,
    suppress_health_check=[HealthCheck.function_scoped_fixture],
    deadline=None,
)
@given(path=st.text(min_size=1, max_size=600))
@pytest.mark.asyncio
async def test_meshchatx_docs_content_path_fuzz(mock_app, path):
    handler = _handler(mock_app, "GET", "/api/v1/meshchatx-docs/content")
    assert handler is not None
    request = MagicMock()
    request.query = {"path": path}
    response = await handler(request)
    assert response.status in (200, 400, 404)
    payload = json.loads(response.body)
    traversal = (
        ".." in path
        or path.startswith("/")
        or path.startswith("\\")
        or (len(path) >= 2 and path[1] == ":")
    )
    if traversal:
        assert response.status in (400, 404)
        dumped = json.dumps(payload)
        assert "root:" not in dumped
        html = payload.get("html") if isinstance(payload, dict) else None
        content = payload.get("content") if isinstance(payload, dict) else None
        assert not html
        assert not content


@pytest.mark.asyncio
async def test_lxmf_messages_send_requires_lxmf_message(mock_app):
    handler = _handler(mock_app, "POST", "/api/v1/lxmf-messages/send")
    assert handler is not None
    request = json_request({})
    response = await handler(request)
    assert response.status == 400


@pytest.mark.asyncio
async def test_lxmf_messages_send_requires_destination_and_content(mock_app):
    handler = _handler(mock_app, "POST", "/api/v1/lxmf-messages/send")
    assert handler is not None
    request = json_request({"lxmf_message": {"fields": {}}})
    response = await handler(request)
    assert response.status == 400


@pytest.mark.asyncio
async def test_lxmf_messages_send_rejects_bad_image_field(mock_app):
    handler = _handler(mock_app, "POST", "/api/v1/lxmf-messages/send")
    assert handler is not None
    request = json_request(
        {
            "lxmf_message": {
                "destination_hash": "aa",
                "content": "x",
                "fields": {
                    "image": {"image_type": "png", "image_bytes": "@@@not-base64@@@"},
                },
            },
        },
    )
    response = await handler(request)
    assert response.status == 400


@pytest.mark.asyncio
async def test_nomadnet_file_download_invalid_hex_is_ignored(mock_app):
    client = MagicMock()
    await mock_app.on_websocket_data_received(
        client,
        {
            "type": "nomadnet.file.download",
            "nomadnet_file_download": {
                "destination_hash": "gg",
                "file_path": "/file/x.txt",
            },
        },
    )
    client.send_str.assert_not_called()


@pytest.mark.asyncio
async def test_nomadnet_page_download_invalid_hex_reports_failure(
    mock_app, monkeypatch
):
    client = MagicMock()
    client.send_str = AsyncMock()
    scheduled = []

    def schedule_now(coro):
        scheduled.append(asyncio.create_task(coro))

    monkeypatch.setattr(meshchat_module.AsyncUtils, "run_async", schedule_now)
    await mock_app.on_websocket_data_received(
        client,
        {
            "type": "nomadnet.page.download",
            "nomadnet_page_download": {
                "destination_hash": "not-hex",
                "page_path": "/page/index.mu",
            },
        },
    )
    if scheduled:
        await asyncio.gather(*scheduled)
    client.send_str.assert_awaited_once()
    payload = json.loads(client.send_str.await_args.args[0])
    failure = payload["nomadnet_page_download"]
    assert failure["status"] == "failure"
    assert failure["failure_reason"] == "invalid_destination_hash"
    assert failure["destination_hash"] == "not-hex"
    assert failure["page_path"] == "/page/index.mu"


@pytest.mark.asyncio
async def test_export_archives_returns_zip_with_manifest(mock_app):
    import io
    import zipfile

    handler = _handler(mock_app, "GET", "/api/v1/nomadnet/archives/export")
    assert handler is not None

    misc = mock_app.database.misc
    misc.archive_page("aa" * 16, "/page/index.mu", "# Hello", "a" * 64)
    misc.archive_page("aa" * 16, "/page/index.mu", "# Hello v2", "b" * 64)
    misc.archive_page("bb" * 16, "/notes.txt", "note body", "c" * 64)

    request = MagicMock()
    request.query = {}
    response = await handler(request)
    assert response.status == 200
    assert response.content_type == "application/zip"
    assert "attachment" in response.headers["Content-Disposition"]

    zf = zipfile.ZipFile(io.BytesIO(response.body))
    names = set(zf.namelist())
    assert "manifest.json" in names
    manifest = json.loads(zf.read("manifest.json"))
    assert manifest["format"] == "meshchatx-archives"
    assert len(manifest["archives"]) == 3
    files = [m["file"] for m in manifest["archives"]]
    assert len(files) == len(set(files))
    bodies = {
        m["file"]: zf.read(m["file"]).decode("utf-8") for m in manifest["archives"]
    }
    assert "# Hello" in bodies.values()
    assert "note body" in bodies.values()


@pytest.mark.asyncio
async def test_export_archives_respects_filters(mock_app):
    import io
    import zipfile

    handler = _handler(mock_app, "GET", "/api/v1/nomadnet/archives/export")
    misc = mock_app.database.misc
    misc.archive_page("aa" * 16, "/page/index.mu", "# Hello", "a" * 64)
    misc.archive_page("bb" * 16, "/notes.txt", "note body", "c" * 64)

    request = MagicMock()
    request.query = {"destination_hash": "bb" * 16}
    response = await handler(request)
    assert response.status == 200
    zf = zipfile.ZipFile(io.BytesIO(response.body))
    manifest = json.loads(zf.read("manifest.json"))
    assert len(manifest["archives"]) == 1
    assert manifest["archives"][0]["destination_hash"] == "bb" * 16

    request = MagicMock()
    request.query = {"q": "note body"}
    response = await handler(request)
    zf = zipfile.ZipFile(io.BytesIO(response.body))
    manifest = json.loads(zf.read("manifest.json"))
    assert len(manifest["archives"]) == 1
    assert manifest["archives"][0]["page_path"] == "/notes.txt"
