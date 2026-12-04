# SPDX-License-Identifier: 0BSD

"""LAN access: settings file, gates, middleware defaults, API."""

from __future__ import annotations

import secrets
import stat

import bcrypt
import pytest
from aiohttp import web
from aiohttp.test_utils import TestClient, TestServer
from aiohttp_session import setup as setup_session

from meshchatx.src.backend.lan_access import (
    client_ip_in_private_ranges,
    extra_hosts_for_bind,
    is_valid_bind_value,
    lan_private_default_active,
    load_lan_access,
    plan_listen_hosts,
    save_lan_access,
)
from tests.backend.conftest import extend_meshchat_middlewares, fetch_api_csrf_headers


def _make_aio_app(mock_app, use_https: bool = False):
    mock_app.session_secret_key = secrets.token_urlsafe(32)
    mock_app.listen_host = "127.0.0.1"
    mock_app.listen_port = 8000
    mock_app.use_https = use_https
    mock_app.landlock_active = False
    routes = web.RouteTableDef()
    middlewares = mock_app._define_routes(routes)
    aio_app = web.Application()
    setup_session(aio_app, mock_app._encrypted_cookie_storage(use_https))
    extend_meshchat_middlewares(aio_app, middlewares)
    aio_app.add_routes(routes)
    return aio_app


def _enable_auth(mock_app):
    mock_app.config.auth_enabled.set(True)
    stored = bcrypt.hashpw(b"lan-test-password", bcrypt.gensalt()).decode("utf-8")
    mock_app.config.auth_password_hash.set(stored)


async def _login(client):
    headers = await fetch_api_csrf_headers(client)
    login = await client.post(
        "/api/v1/auth/login",
        json={"password": "lan-test-password"},
        headers=headers,
    )
    assert login.status == 200
    return headers


# --- settings file ---


def test_settings_file_roundtrip_and_perms(tmp_path):
    save_lan_access(str(tmp_path), enabled=True, bind="192.168.1.20")
    loaded = load_lan_access(str(tmp_path))
    assert loaded == {"enabled": True, "bind": "192.168.1.20"}
    mode = stat.S_IMODE((tmp_path / "lan_access.json").stat().st_mode)
    assert mode == 0o600


def test_settings_file_missing_or_invalid_defaults(tmp_path):
    assert load_lan_access(str(tmp_path)) == {"enabled": False, "bind": "all"}
    (tmp_path / "lan_access.json").write_text("{not json")
    assert load_lan_access(str(tmp_path)) == {"enabled": False, "bind": "all"}
    (tmp_path / "lan_access.json").write_text('{"enabled": "yes", "bind": 5}')
    loaded = load_lan_access(str(tmp_path))
    assert loaded["enabled"] is False


def test_bind_validation():
    assert is_valid_bind_value("all")
    assert is_valid_bind_value("192.168.1.20")
    assert is_valid_bind_value("fd00::1")
    assert not is_valid_bind_value("example.com")
    assert not is_valid_bind_value("999.1.1.1")
    assert extra_hosts_for_bind("all") == ["0.0.0.0"]
    assert extra_hosts_for_bind("192.168.1.20") == ["192.168.1.20"]


def test_private_range_classification():
    assert client_ip_in_private_ranges("192.168.1.5")
    assert client_ip_in_private_ranges("10.0.0.9")
    assert client_ip_in_private_ranges("172.16.5.5")
    assert client_ip_in_private_ranges("169.254.1.1")
    assert client_ip_in_private_ranges("fd00::5")
    assert client_ip_in_private_ranges("127.0.0.1")
    assert not client_ip_in_private_ranges("8.8.8.8")
    assert not client_ip_in_private_ranges("172.32.0.1")
    assert not client_ip_in_private_ranges("garbage")


# --- listen host planning (startup gate) ---


class _FakeConfig:
    def __init__(self, hash_value):
        self.auth_password_hash = type(
            "H", (), {"get": staticmethod(lambda: hash_value)}
        )()


def test_plan_hosts_refuses_without_https():
    hosts, granted, reason = plan_listen_hosts(
        "127.0.0.1",
        ["0.0.0.0"],
        https_active=False,
        config=None,
        auth_enabled=True,
    )
    assert hosts == "127.0.0.1"
    assert granted == []
    assert reason == "https_required"


def test_plan_hosts_refuses_without_auth_when_config_loaded():
    hosts, granted, reason = plan_listen_hosts(
        "127.0.0.1",
        ["192.168.1.20"],
        https_active=True,
        config=_FakeConfig(None),
        auth_enabled=True,
    )
    assert hosts == "127.0.0.1"
    assert granted == []
    assert reason == "auth_required"


def test_plan_hosts_refuses_when_auth_disabled_and_config_loaded():
    _hosts, granted, reason = plan_listen_hosts(
        "127.0.0.1",
        ["192.168.1.20"],
        https_active=True,
        config=_FakeConfig("x"),
        auth_enabled=False,
    )
    assert granted == []
    assert reason == "auth_required"


def test_plan_hosts_specific_ip_keeps_loopback():
    hosts, _granted, reason = plan_listen_hosts(
        "127.0.0.1",
        ["192.168.1.20"],
        https_active=True,
        config=_FakeConfig("hash"),
        auth_enabled=True,
    )
    assert hosts == ["127.0.0.1", "192.168.1.20"]
    assert reason is None


def test_plan_hosts_wildcard_replaces_loopback():
    hosts, _granted, _reason = plan_listen_hosts(
        "127.0.0.1",
        ["0.0.0.0"],
        https_active=True,
        config=_FakeConfig("hash"),
        auth_enabled=True,
    )
    assert hosts == ["0.0.0.0"]
    assert "127.0.0.1" not in hosts


# --- API gates ---


@pytest.mark.asyncio
async def test_put_rejected_without_auth(mock_app):
    aio_app = _make_aio_app(mock_app)
    async with TestClient(TestServer(aio_app)) as client:
        headers = await fetch_api_csrf_headers(client)
        response = await client.put(
            "/api/v1/lan-access",
            json={"enabled": True, "bind": "all"},
            headers=headers,
        )
        assert response.status in (400, 401, 403)
        payload = await response.json()
        if response.status == 400:
            assert payload.get("code") == "lan_auth_required"
            # Canonical error shape: every API error carries both keys.
            assert payload.get("error")
            assert payload.get("message") == payload.get("error")
        assert load_lan_access(mock_app.storage_dir)["enabled"] is False


@pytest.mark.asyncio
async def test_put_accepted_with_auth_and_persists(mock_app):
    _enable_auth(mock_app)
    aio_app = _make_aio_app(mock_app)
    async with TestClient(TestServer(aio_app)) as client:
        headers = await _login(client)
        response = await client.put(
            "/api/v1/lan-access",
            json={"enabled": True, "bind": "all"},
            headers=headers,
        )
        assert response.status == 200
        payload = await response.json()
        assert payload["restart_required"] is True
        assert load_lan_access(mock_app.storage_dir) == {"enabled": True, "bind": "all"}


@pytest.mark.asyncio
async def test_put_rejects_invalid_bind(mock_app):
    _enable_auth(mock_app)
    aio_app = _make_aio_app(mock_app)
    async with TestClient(TestServer(aio_app)) as client:
        headers = await _login(client)
        response = await client.put(
            "/api/v1/lan-access",
            json={"enabled": True, "bind": "203.0.113.9"},
            headers=headers,
        )
        assert response.status == 400
        assert load_lan_access(mock_app.storage_dir)["enabled"] is False


@pytest.mark.asyncio
async def test_status_payload_has_no_secrets(mock_app):
    _enable_auth(mock_app)
    aio_app = _make_aio_app(mock_app)
    async with TestClient(TestServer(aio_app)) as client:
        headers = await _login(client)
        response = await client.get("/api/v1/lan-access/status", headers=headers)
        assert response.status == 200
        payload = await response.json()
        for key in (
            "enabled",
            "bind",
            "port",
            "https",
            "auth_ok",
            "restart_required",
            "active_listeners",
            "candidates",
            "urls",
            "cert_fingerprint_sha256",
            "private_range_default_active",
        ):
            assert key in payload
        text = await response.text()
        assert "auth_password_hash" not in text
        assert "$2b$" not in text


# --- middleware: private range default + fail closed without auth ---


def _prime_trusted_proxy(mock_app):
    from meshchatx.src.backend.app_security_settings import save_app_security_settings

    save_app_security_settings(
        mock_app.storage_dir,
        {"trusted_proxy_cidrs": "127.0.0.1/32"},
    )


@pytest.mark.asyncio
async def test_lan_enabled_blocks_public_ip_client(mock_app):
    _enable_auth(mock_app)
    save_lan_access(mock_app.storage_dir, enabled=True, bind="all")
    _prime_trusted_proxy(mock_app)
    aio_app = _make_aio_app(mock_app)
    async with TestClient(TestServer(aio_app)) as client:
        headers = await _login(client)
        headers["X-Forwarded-For"] = "8.8.8.8"
        response = await client.get("/api/v1/lan-access/status", headers=headers)
        assert response.status == 403


@pytest.mark.asyncio
async def test_lan_enabled_fails_closed_without_password(mock_app):
    # Auth fully off: without the fail-closed enforcement this request would
    # be a plain 200, so a 403 here proves the LAN gate did it.
    mock_app.config.auth_enabled.set(False)
    mock_app.config.auth_password_hash.set(None)
    save_lan_access(mock_app.storage_dir, enabled=True, bind="all")
    _prime_trusted_proxy(mock_app)
    aio_app = _make_aio_app(mock_app)
    async with TestClient(TestServer(aio_app)) as client:
        response = await client.get(
            "/api/v1/lan-access/status",
            headers={"X-Forwarded-For": "192.168.1.50"},
        )
        assert response.status == 403


@pytest.mark.asyncio
async def test_lan_enabled_allows_private_ip_with_auth(mock_app):
    _enable_auth(mock_app)
    save_lan_access(mock_app.storage_dir, enabled=True, bind="all")
    _prime_trusted_proxy(mock_app)
    aio_app = _make_aio_app(mock_app)
    async with TestClient(TestServer(aio_app)) as client:
        headers = await _login(client)
        headers["X-Forwarded-For"] = "192.168.1.50"
        response = await client.get("/api/v1/lan-access/status", headers=headers)
        assert response.status == 200


@pytest.mark.asyncio
async def test_lan_disabled_no_private_default(mock_app):
    _enable_auth(mock_app)
    _prime_trusted_proxy(mock_app)
    aio_app = _make_aio_app(mock_app)
    async with TestClient(TestServer(aio_app)) as client:
        headers = await _login(client)
        headers["X-Forwarded-For"] = "8.8.8.8"
        response = await client.get("/api/v1/lan-access/status", headers=headers)
        assert response.status == 200
    assert lan_private_default_active(mock_app.storage_dir, "") is False


@pytest.mark.asyncio
async def test_user_allowlist_overrides_private_default(mock_app):
    _enable_auth(mock_app)
    save_lan_access(mock_app.storage_dir, enabled=True, bind="all")
    from meshchatx.src.backend.app_security_settings import save_app_security_settings

    save_app_security_settings(
        mock_app.storage_dir,
        {"web_ui_ip_allowlist": "192.168.0.0/16"},
    )
    assert lan_private_default_active(mock_app.storage_dir, "192.168.0.0/16") is False


# --- auth disable auto-turns LAN off ---


@pytest.mark.asyncio
async def test_disabling_auth_turns_lan_off(mock_app):
    _enable_auth(mock_app)
    save_lan_access(mock_app.storage_dir, enabled=True, bind="all")
    try:
        await mock_app.update_config({"auth_enabled": False})
    except Exception:
        # The mock identity harness cannot complete downstream announce work;
        # the auth-disable path runs before it, which is what we assert on.
        pass
    assert load_lan_access(mock_app.storage_dir)["enabled"] is False


# --- integration: multi-host aiohttp binding ---


def _loopback_alias_available() -> bool:
    import socket

    sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        sock.bind(("127.0.0.2", 0))
    except OSError:
        return False
    finally:
        sock.close()
    return True


@pytest.mark.asyncio
async def test_aiohttp_binds_loopback_plus_second_address():
    if not _loopback_alias_available():
        pytest.skip("127.0.0.2 loopback alias unavailable")

    async def hello(_request):
        return web.Response(text="ok")

    app = web.Application()
    app.router.add_get("/", hello)
    runner = web.AppRunner(app)
    await runner.setup()
    hosts, _granted, _ = plan_listen_hosts(
        "127.0.0.1",
        ["127.0.0.2"],
        https_active=True,
        config=_FakeConfig("hash"),
        auth_enabled=True,
    )
    assert hosts == ["127.0.0.1", "127.0.0.2"]
    site = web.TCPSite(runner, hosts, 0)
    try:
        await site.start()
        server = runner.server
        assert server is not None
    finally:
        await runner.cleanup()
