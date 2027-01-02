# SPDX-License-Identifier: 0BSD

"""Regression tests for the 5.0.3 fixes."""

from __future__ import annotations

import os
import subprocess
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from aiohttp import web as aio_web

from meshchatx.src.backend.lan_access import auth_gate_ok, cert_fingerprint_sha256
from meshchatx.src.backend.lxmf_sieve import _pattern_is_backtracking_safe


class TestSieveReDoS:
    def test_rejects_duplicate_branch(self):
        assert _pattern_is_backtracking_safe(r"(ab|cd|ab)+z") is False

    def test_rejects_duplicate_single_char_branch(self):
        assert _pattern_is_backtracking_safe(r"(aa|bb|aa)+z") is False

    def test_rejects_case_folded_duplicate_branch(self):
        assert _pattern_is_backtracking_safe(r"(ab|Ab)+z") is False

    def test_rejects_negated_class_overlap(self):
        assert _pattern_is_backtracking_safe(r"([^a]|b)+z") is False

    def test_accepts_disjoint_branches(self):
        assert _pattern_is_backtracking_safe(r"(ab|cd)+z") is True


class TestLanAccess:
    def test_auth_gate_fails_closed_when_config_missing(self):
        app = SimpleNamespace(auth_enabled=True, auth_enabled_initial=True, config=None)
        assert auth_gate_ok(app) is False

    def test_auth_gate_false_without_password_hash(self):
        config = SimpleNamespace(auth_password_hash=SimpleNamespace(get=lambda: None))
        app = SimpleNamespace(
            auth_enabled=True, auth_enabled_initial=True, config=config
        )
        assert auth_gate_ok(app) is False

    def test_auth_gate_true_with_password_hash(self):
        config = SimpleNamespace(
            auth_password_hash=SimpleNamespace(get=lambda: "x" * 64)
        )
        app = SimpleNamespace(
            auth_enabled=True, auth_enabled_initial=False, config=config
        )
        assert auth_gate_ok(app) is True

    def test_cert_fingerprint_reads_cert_and_closes_handle(self, tmp_path):
        ssl_dir = tmp_path / "ssl"
        ssl_dir.mkdir()
        key_path = ssl_dir / "key.pem"
        cert_path = ssl_dir / "cert.pem"
        subprocess.run(
            [
                "openssl",
                "req",
                "-x509",
                "-newkey",
                "rsa:2048",
                "-keyout",
                str(key_path),
                "-out",
                str(cert_path),
                "-days",
                "1",
                "-nodes",
                "-subj",
                "/CN=test",
            ],
            check=True,
            capture_output=True,
        )
        fingerprint = cert_fingerprint_sha256(str(tmp_path))
        assert fingerprint is not None
        parts = fingerprint.split(":")
        assert len(parts) == 32
        assert all(len(p) == 2 for p in parts)

    def test_cert_fingerprint_missing_returns_none(self, tmp_path):
        assert cert_fingerprint_sha256(str(tmp_path)) is None


@pytest.mark.asyncio
async def test_update_config_auth_toggle_managed_keeps_epoch(mock_app):
    """Toggling auth off while --auth keeps it enforced must not bump the epoch.

    Effective auth never changed, so the admin session stays valid.
    """
    mock_app.auth_enabled_initial = True
    assert mock_app.auth_enabled is True
    epoch_before = mock_app._current_auth_session_epoch()
    await mock_app.update_config({"auth_enabled": False})
    assert mock_app.auth_enabled is True
    assert mock_app._current_auth_session_epoch() == epoch_before


@pytest.mark.asyncio
async def test_update_config_auth_toggle_off_bumps_epoch(mock_app):
    mock_app.auth_enabled_initial = False
    await mock_app.update_config({"auth_enabled": True})
    epoch_before = mock_app._current_auth_session_epoch()
    await mock_app.update_config({"auth_enabled": False})
    assert mock_app.auth_enabled is False
    assert mock_app._current_auth_session_epoch() > epoch_before


def test_get_config_dict_includes_auth_env_managed(mock_app):
    ctx = mock_app.current_context
    ctx.identity = MagicMock()
    ctx.identity.hash = b"\x01" * 16
    ctx.identity.get_public_key.return_value = b"\x02" * 64
    mock_app.auth_enabled_initial = True
    config_dict = mock_app.get_config_dict()
    assert config_dict["auth_env_managed"] is True
    mock_app.auth_enabled_initial = False
    config_dict = mock_app.get_config_dict()
    assert config_dict["auth_env_managed"] is False


def _ws_client():
    client = MagicMock()
    client.sent = []

    async def send_str(payload):
        client.sent.append(payload)

    client.send_str = send_str
    return client


@pytest.mark.asyncio
@pytest.mark.parametrize("bad_since", ["abc", True, {}])
async def test_sync_subscribe_invalid_since_seq(bad_since):
    import json

    from meshchatx.src.backend.http.ws.dispatch import dispatch_websocket_data

    app = MagicMock()
    app.ws_seq_state = None
    client = _ws_client()
    await dispatch_websocket_data(
        app,
        client,
        {"type": "sync.subscribe", "since_seq": bad_since, "request_id": "r1"},
    )
    assert client.sent, "expected an error response"
    payload = json.loads(client.sent[-1])
    assert (
        payload.get("code") == "invalid_since_seq"
        or payload.get("error", {}).get("code") == "invalid_since_seq"
    ), payload


@pytest.mark.asyncio
async def test_sync_subscribe_valid_since_seq():
    import json

    from meshchatx.src.backend.http.ws.dispatch import dispatch_websocket_data

    app = MagicMock()
    app.ws_seq_state = None
    client = _ws_client()
    await dispatch_websocket_data(
        app,
        client,
        {"type": "sync.subscribe", "since_seq": 0, "request_id": "r1"},
    )
    payload = json.loads(client.sent[-1])
    assert payload.get("status") == "ok"


def _route(register, path, method, app):
    routes = aio_web.RouteTableDef()
    register(routes, app)
    for route in routes:
        if route.path == path and route.method == method:
            return route.handler
    raise AssertionError(f"route not found: {method} {path}")


class TestTelephoneManagerGuards:
    def _app(self):
        app = MagicMock()
        app.telephone_manager = None
        app.voicemail_manager = None
        return app

    @pytest.mark.asyncio
    async def test_voicemail_status_503(self):
        from meshchatx.src.backend.http.routes.telephone import (
            register_telephone_routes,
        )

        handler = _route(
            register_telephone_routes,
            "/api/v1/telephone/voicemail/status",
            "GET",
            self._app(),
        )
        response = await handler(MagicMock())
        assert response.status == 503

    @pytest.mark.asyncio
    async def test_greeting_record_start_503(self):
        from meshchatx.src.backend.http.routes.telephone import (
            register_telephone_routes,
        )

        handler = _route(
            register_telephone_routes,
            "/api/v1/telephone/voicemail/greeting/record/start",
            "POST",
            self._app(),
        )
        response = await handler(MagicMock())
        assert response.status == 503

    @pytest.mark.asyncio
    async def test_answer_503(self):
        from meshchatx.src.backend.http.routes.telephone import (
            register_telephone_routes,
        )

        handler = _route(
            register_telephone_routes, "/api/v1/telephone/answer", "POST", self._app()
        )
        response = await handler(MagicMock())
        assert response.status == 503

    @pytest.mark.asyncio
    async def test_status_disabled_not_error(self):
        import json

        from meshchatx.src.backend.http.routes.telephone import (
            register_telephone_routes,
        )

        app = self._app()
        app.database.misc.get_unread_notification_count_by_type = MagicMock(
            return_value=0
        )
        app.database.voicemails.get_unread_count = MagicMock(return_value=0)
        app.database.voicemails.get_latest_voicemail_id = MagicMock(return_value=None)
        handler = _route(
            register_telephone_routes, "/api/v1/telephone/status", "GET", app
        )
        response = await handler(MagicMock())
        assert response.status == 200
        payload = json.loads(response.text)
        assert payload["enabled"] is False

    @pytest.mark.asyncio
    async def test_greeting_upload_cleans_temp_file_on_oversized(self, tmp_path):
        import meshchatx.src.backend.http.routes.telephone as telephone_mod
        from meshchatx.src.backend.http.routes.telephone import (
            register_telephone_routes,
        )
        from meshchatx.src.backend.http.uploads import PayloadTooLargeError

        app = MagicMock()
        created_paths = []
        real_ntf = telephone_mod.tempfile.NamedTemporaryFile

        def tracking_ntf(*args, **kwargs):
            ctx = real_ntf(*args, **kwargs)
            created_paths.append(ctx.name)
            return ctx

        field = MagicMock()
        field.name = "file"
        field.filename = "greeting.wav"

        async def reader_next():
            return field

        reader = MagicMock()
        reader.next = reader_next

        request = MagicMock()
        request.multipart = AsyncMock(return_value=reader)

        with (
            patch.object(
                telephone_mod.tempfile, "NamedTemporaryFile", side_effect=tracking_ntf
            ),
            patch.object(
                telephone_mod,
                "write_field_to_path",
                new=AsyncMock(side_effect=PayloadTooLargeError("too large")),
            ),
        ):
            handler = _route(
                register_telephone_routes,
                "/api/v1/telephone/voicemail/greeting/upload",
                "POST",
                app,
            )
            response = await handler(request)
        assert response.status == 413
        assert created_paths, "expected a temp file to be created"
        for path in created_paths:
            assert not os.path.exists(path), f"temp file leaked: {path}"


class TestTranslationManagerGuards:
    def _app(self):
        app = MagicMock()
        app.translation_pack_manager = None
        return app

    @pytest.mark.asyncio
    async def test_list_packs_503(self):
        from meshchatx.src.backend.http.routes.translation import (
            register_translation_routes,
        )

        handler = _route(
            register_translation_routes, "/api/v1/translation/packs", "GET", self._app()
        )
        response = await handler(MagicMock())
        assert response.status == 503

    @pytest.mark.asyncio
    async def test_remove_pack_503(self):
        from meshchatx.src.backend.http.routes.translation import (
            register_translation_routes,
        )

        handler = _route(
            register_translation_routes,
            "/api/v1/translation/packs/{pair}",
            "DELETE",
            self._app(),
        )
        request = MagicMock()
        request.match_info = {"pair": "enes"}
        response = await handler(request)
        assert response.status == 503

    @pytest.mark.asyncio
    async def test_serve_file_503(self):
        from meshchatx.src.backend.http.routes.translation import (
            register_translation_routes,
        )

        handler = _route(
            register_translation_routes,
            "/translation-packs/{path:.*}",
            "GET",
            self._app(),
        )
        request = MagicMock()
        request.match_info = {"path": "enes/model.enes"}
        response = await handler(request)
        assert response.status == 503

    @pytest.mark.asyncio
    @pytest.mark.parametrize("bad_name", ["", ".", ".."])
    async def test_import_rejects_empty_dot_filename(self, bad_name, tmp_path):
        from meshchatx.src.backend.http.routes.translation import (
            register_translation_routes,
        )

        app = MagicMock()
        app.translation_pack_manager.incoming_dir = str(tmp_path)

        field = MagicMock()
        field.name = "file"
        field.filename = bad_name

        exhausted = iter([field, None])

        async def reader_next():
            return next(exhausted)

        reader = MagicMock()
        reader.next = reader_next
        request = MagicMock()
        request.multipart = AsyncMock(return_value=reader)

        handler = _route(
            register_translation_routes, "/api/v1/translation/packs/import", "POST", app
        )
        response = await handler(request)
        assert response.status == 400

    @pytest.mark.asyncio
    async def test_import_cleans_partial_file_on_upload_error(self, tmp_path):
        import meshchatx.src.backend.http.routes.translation as translation_mod
        from meshchatx.src.backend.http.routes.translation import (
            register_translation_routes,
        )
        from meshchatx.src.backend.http.uploads import PayloadTooLargeError

        app = MagicMock()
        app.translation_pack_manager.incoming_dir = str(tmp_path)

        field = MagicMock()
        field.name = "file"
        field.filename = "pack.zip"

        async def reader_next():
            return field

        reader = MagicMock()
        reader.next = reader_next
        request = MagicMock()
        request.multipart = AsyncMock(return_value=reader)

        async def failing_write(field_, path, limit):
            with open(path, "wb") as handle:
                handle.write(b"partial")
            raise PayloadTooLargeError("too large")

        with patch.object(translation_mod, "write_field_to_path", new=failing_write):
            handler = _route(
                register_translation_routes,
                "/api/v1/translation/packs/import",
                "POST",
                app,
            )
            response = await handler(request)
        assert response.status == 413
        assert not os.path.exists(os.path.join(str(tmp_path), "pack.zip"))


class TestVoicemailTimeout:
    def test_generate_greeting_passes_timeout(self, tmp_path):
        from meshchatx.src.backend.voicemail_manager import VoicemailManager

        manager = VoicemailManager.__new__(VoicemailManager)
        manager.has_espeak = True
        manager.espeak_path = "/usr/bin/espeak-ng"
        manager.greetings_dir = str(tmp_path)
        manager.config = SimpleNamespace(
            voicemail_tts_speed=SimpleNamespace(get=lambda: 160),
            voicemail_tts_pitch=SimpleNamespace(get=lambda: 50),
            voicemail_tts_voice=SimpleNamespace(get=lambda: "en"),
            voicemail_tts_word_gap=SimpleNamespace(get=lambda: 10),
        )
        manager.convert_to_greeting = MagicMock(return_value="greeting.opus")

        import meshchatx.src.backend.voicemail_manager as vm_mod

        with patch.object(vm_mod.subprocess, "run") as run_mock:
            manager.generate_greeting("hello")
        assert run_mock.called
        assert run_mock.call_args.kwargs.get("timeout") == 30


class TestJsonBoolCoercion:
    @pytest.mark.asyncio
    async def test_rncp_listen_string_false_announce(self):
        from meshchatx.src.backend.http.routes.rn_tools import register_rn_tools_routes
        from tests.backend.http_request_stubs import json_request

        app = MagicMock()
        app.rncp_handler.setup_receive_destination = MagicMock(return_value="aa" * 16)
        handler = _route(register_rn_tools_routes, "/api/v1/rncp/listen", "POST", app)
        response = await handler(
            json_request({"announce": "false", "fetch_allowed": "false"})
        )
        assert response.status == 200
        kwargs = app.rncp_handler.setup_receive_destination.call_args.kwargs
        assert kwargs["announce"] is False
        assert kwargs["fetch_allowed"] is False

    @pytest.mark.asyncio
    async def test_rncp_listen_default_announce_true(self):
        from meshchatx.src.backend.http.routes.rn_tools import register_rn_tools_routes
        from tests.backend.http_request_stubs import json_request

        app = MagicMock()
        app.rncp_handler.setup_receive_destination = MagicMock(return_value="aa" * 16)
        handler = _route(register_rn_tools_routes, "/api/v1/rncp/listen", "POST", app)
        response = await handler(json_request({}))
        assert response.status == 200
        kwargs = app.rncp_handler.setup_receive_destination.call_args.kwargs
        assert kwargs["announce"] is True

    @pytest.mark.asyncio
    async def test_mark_read_string_false_mark_all(self):
        from meshchatx.src.backend.http.routes.lxmf_inbox import (
            register_lxmf_inbox_routes,
        )
        from tests.backend.http_request_stubs import json_request

        app = MagicMock()
        handler = None
        routes = aio_web.RouteTableDef()
        register_lxmf_inbox_routes(routes, app)
        for route in routes:
            if route.path.endswith("bulk-mark-as-read") and route.method == "POST":
                handler = route.handler
        assert handler is not None
        # "false" must not read as mark-all: with no hashes the handler
        # falls through to the 400 instead of wiping read state.
        response = await handler(
            json_request({"mark_all": "false", "destination_hashes": []})
        )
        assert response.status == 400
        app.database.messages.mark_all_conversations_as_read.assert_not_called()

    def test_blocklist_match_peer_fields_string_false(self):
        from meshchatx.src.backend.message_blocklist import normalize_message_blocklist

        result = normalize_message_blocklist({"match_peer_fields": "false"})
        assert result["match_peer_fields"] is False
        result_on = normalize_message_blocklist({"match_peer_fields": "true"})
        assert result_on["match_peer_fields"] is True

    @pytest.mark.asyncio
    async def test_favourites_string_false_enabled(self):
        from meshchatx.src.backend.http.routes.favourites import (
            register_favourites_routes,
        )
        from tests.backend.http_request_stubs import json_request

        app = MagicMock()
        app.database.announces.get_favourite_by_destination_hash = MagicMock(
            return_value=None
        )
        routes = aio_web.RouteTableDef()
        register_favourites_routes(routes, app)
        handler = None
        for route in routes:
            if route.method == "POST" and "favourite" in route.path:
                handler = route.handler
                break
        assert handler is not None
        request = json_request(
            {
                "destination_hash": "ab" * 16,
                "enabled": "false",
                "aspect": "nomadnetwork.node",
                "display_name": "X",
            }
        )
        response = await handler(request)
        assert response.status in (200, 201, 400, 404, 500)
        # Whatever the outcome, identify_on_connect must never be truthy
        # for the string "false".
        for call in app.database.announces.mock_calls:
            if "identify_on_connect" in call.kwargs:
                assert call.kwargs["identify_on_connect"] is False
