# SPDX-License-Identifier: 0BSD

import json
import shutil
import tempfile
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
import RNS

from meshchatx.meshchat import ReticulumMeshChat
from tests.backend.http_request_stubs import JsonContent


@pytest.fixture
def temp_dir():
    dir_path = tempfile.mkdtemp()
    yield dir_path
    shutil.rmtree(dir_path)


@pytest.fixture
def mock_rns_minimal():
    with (
        patch("RNS.Reticulum") as mock_rns,
        patch("RNS.Transport"),
        patch("LXMF.LXMRouter"),
        patch("meshchatx.meshchat.get_file_path", return_value="/tmp/mock_path"),
    ):
        mock_rns_instance = mock_rns.return_value
        mock_rns_instance.configpath = "/tmp/mock_config"
        mock_rns_instance.is_connected_to_shared_instance = False
        mock_rns_instance.transport_enabled.return_value = True

        mock_id = MagicMock(spec=RNS.Identity)
        mock_id.hash = b"test_hash_32_bytes_long_01234567"
        mock_id.hexhash = mock_id.hash.hex()
        mock_id.get_private_key.return_value = b"test_private_key"
        yield mock_id


@pytest.mark.asyncio
async def test_contacts_export_empty(mock_rns_minimal, temp_dir):
    with patch("meshchatx.meshchat.generate_ssl_certificate"):
        app = ReticulumMeshChat(
            identity=mock_rns_minimal,
            storage_dir=temp_dir,
            reticulum_config_dir=temp_dir,
        )
        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/contacts/export"
                and route.method == "GET"
            ):
                handler = route.handler
                break
        assert handler is not None

        request = MagicMock()
        response = await handler(request)
        data = json.loads(response.body)
        assert "contacts" in data
        assert data["contacts"] == []


@pytest.mark.asyncio
async def test_contacts_export_with_data(mock_rns_minimal, temp_dir):
    with patch("meshchatx.meshchat.generate_ssl_certificate"):
        app = ReticulumMeshChat(
            identity=mock_rns_minimal,
            storage_dir=temp_dir,
            reticulum_config_dir=temp_dir,
        )
        app.database.contacts.add_contact("Alice", "a" * 32, lxmf_address="b" * 32)
        app.database.contacts.add_contact("Bob", "c" * 32)
        app.database.misc.update_lxmf_user_icon(
            "a" * 32,
            "account",
            "#FFFFFF",
            "#000000",
        )

        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/contacts/export"
                and route.method == "GET"
            ):
                handler = route.handler
                break
        assert handler is not None

        request = MagicMock()
        response = await handler(request)
        data = json.loads(response.body)
        assert "contacts" in data
        assert len(data["contacts"]) == 2
        names = {c["name"] for c in data["contacts"]}
        assert names == {"Alice", "Bob"}
        for c in data["contacts"]:
            assert "id" not in c
            assert "created_at" in c
            assert "updated_at" in c
        alice = next(c for c in data["contacts"] if c["name"] == "Alice")
        assert "lxmf_icon" in alice
        assert alice["lxmf_icon"]["icon_name"] == "account"
        bob = next(c for c in data["contacts"] if c["name"] == "Bob")
        assert "lxmf_icon" not in bob


@pytest.mark.asyncio
async def test_contacts_export_pages_past_list_cap(mock_rns_minimal, temp_dir):
    with patch("meshchatx.meshchat.generate_ssl_certificate"):
        app = ReticulumMeshChat(
            identity=mock_rns_minimal,
            storage_dir=temp_dir,
            reticulum_config_dir=temp_dir,
        )
        for index in range(501):
            app.database.contacts.add_contact(
                f"Peer {index:03d}",
                f"{index:032x}",
            )

        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/contacts/export"
                and route.method == "GET"
            ):
                handler = route.handler
                break
        assert handler is not None

        request = MagicMock()
        response = await handler(request)
        data = json.loads(response.body)
        assert response.status == 200
        assert len(data["contacts"]) == 501
        names = {row["name"] for row in data["contacts"]}
        assert "Peer 000" in names
        assert "Peer 500" in names


@pytest.mark.asyncio
async def test_contacts_import_valid(mock_rns_minimal, temp_dir):
    with patch("meshchatx.meshchat.generate_ssl_certificate"):
        app = ReticulumMeshChat(
            identity=mock_rns_minimal,
            storage_dir=temp_dir,
            reticulum_config_dir=temp_dir,
        )
        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/contacts/import"
                and route.method == "POST"
            ):
                handler = route.handler
                break
        assert handler is not None

        payload = {
            "contacts": [
                {"name": "Imported1", "remote_identity_hash": "d" * 32},
                {
                    "name": "Imported2",
                    "remote_identity_hash": "e" * 32,
                    "lxmf_address": "f" * 32,
                },
            ],
        }
        request = MagicMock()
        request.json = AsyncMock(return_value=payload)
        request.content = JsonContent(payload)
        response = await handler(request)
        data = json.loads(response.body)
        assert data["added"] == 2
        assert data["skipped"] == 0

        rows = app.database.contacts.get_contacts(limit=10)
        assert len(rows) == 2


@pytest.mark.asyncio
async def test_contacts_import_skips_invalid(mock_rns_minimal, temp_dir):
    with patch("meshchatx.meshchat.generate_ssl_certificate"):
        app = ReticulumMeshChat(
            identity=mock_rns_minimal,
            storage_dir=temp_dir,
            reticulum_config_dir=temp_dir,
        )
        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/contacts/import"
                and route.method == "POST"
            ):
                handler = route.handler
                break
        assert handler is not None

        payload = {
            "contacts": [
                {"name": "Valid", "remote_identity_hash": "a" * 32},
                {"name": ""},
                {"remote_identity_hash": "b" * 32},
            ],
        }
        request = MagicMock()
        request.json = AsyncMock(return_value=payload)
        request.content = JsonContent(payload)
        response = await handler(request)
        data = json.loads(response.body)
        assert data["added"] == 1
        assert data["skipped"] == 2


@pytest.mark.asyncio
async def test_contacts_import_rejects_non_array(mock_rns_minimal, temp_dir):
    with patch("meshchatx.meshchat.generate_ssl_certificate"):
        app = ReticulumMeshChat(
            identity=mock_rns_minimal,
            storage_dir=temp_dir,
            reticulum_config_dir=temp_dir,
        )
        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/contacts/import"
                and route.method == "POST"
            ):
                handler = route.handler
                break
        assert handler is not None

        payload = {"contacts": "not an array"}
        request = MagicMock()
        request.json = AsyncMock(return_value=payload)
        request.content = JsonContent(payload)
        response = await handler(request)
        assert response.status == 400


@pytest.mark.asyncio
async def test_contacts_import_deduplicates(mock_rns_minimal, temp_dir):
    with patch("meshchatx.meshchat.generate_ssl_certificate"):
        app = ReticulumMeshChat(
            identity=mock_rns_minimal,
            storage_dir=temp_dir,
            reticulum_config_dir=temp_dir,
        )
        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/contacts/import"
                and route.method == "POST"
            ):
                handler = route.handler
                break
        assert handler is not None

        payload = {
            "contacts": [
                {"name": "First", "remote_identity_hash": "a" * 32},
                {"name": "Second", "remote_identity_hash": "a" * 32},
                {"name": "Third", "remote_identity_hash": "b" * 32},
            ],
        }
        request = MagicMock()
        request.json = AsyncMock(return_value=payload)
        request.content = JsonContent(payload)
        response = await handler(request)
        data = json.loads(response.body)
        assert data["added"] == 2
        assert data["skipped"] == 0
        rows = app.database.contacts.get_contacts(limit=10)
        assert len(rows) == 2
        names = {r["name"] for r in rows}
        assert names == {"Second", "Third"}


@pytest.mark.asyncio
async def test_contacts_import_roundtrips_icon_and_skips_short_hash(
    mock_rns_minimal,
    temp_dir,
):
    with patch("meshchatx.meshchat.generate_ssl_certificate"):
        app = ReticulumMeshChat(
            identity=mock_rns_minimal,
            storage_dir=temp_dir,
            reticulum_config_dir=temp_dir,
        )
        handler = None
        for route in app.get_routes():
            if (
                route.path == "/api/v1/telephone/contacts/import"
                and route.method == "POST"
            ):
                handler = route.handler
                break
        assert handler is not None

        payload = {
            "contacts": [
                {
                    "name": "Alice",
                    "remote_identity_hash": "a" * 32,
                    "lxmf_icon": {
                        "icon_name": "account",
                        "foreground_colour": "#FFFFFF",
                        "background_colour": "#000000",
                    },
                },
                {"name": "Nope", "remote_identity_hash": "aa"},
            ],
        }
        request = MagicMock()
        request.json = AsyncMock(return_value=payload)
        request.content = JsonContent(payload)
        response = await handler(request)
        data = json.loads(response.body)
        assert data["added"] == 1
        assert data["skipped"] == 1
        icon = app.database.misc.get_user_icon("a" * 32)
        assert icon is not None
        assert icon["icon_name"] == "account"
        rows = app.database.contacts.get_contacts(limit=10)
        assert len(rows) == 1
        assert rows[0]["name"] == "Alice"
