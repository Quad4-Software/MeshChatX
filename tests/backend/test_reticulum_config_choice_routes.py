# SPDX-License-Identifier: 0BSD

import json
from types import SimpleNamespace

import pytest

from meshchatx.src.backend.http.routes.reticulum_config_choice import (
    register_reticulum_config_choice_routes,
)
from tests.backend.http_request_stubs import json_request


class _Routes:
    def __init__(self):
        self.table = {}

    def _add(self, method, path):
        def deco(fn):
            self.table[(method, path)] = fn
            return fn

        return deco

    def get(self, path):
        return self._add("GET", path)

    def post(self, path):
        return self._add("POST", path)


@pytest.fixture
def registered():
    app = SimpleNamespace(
        reticulum_config_choice_state=lambda: {
            "required": True,
            "system_dir": "/system",
            "private_dir": "/private",
            "modes": ["private", "copy", "shared"],
        },
        apply_reticulum_config_choice=lambda mode: (
            "/private"
            if mode == "private"
            else (_ for _ in ()).throw(ValueError("invalid mode"))
        ),
        _startup_status_payload=lambda: {"stage": "starting"},
    )
    routes = _Routes()
    register_reticulum_config_choice_routes(routes, app)
    return routes.table


def _local_request(payload=None):
    request = json_request(payload) if payload is not None else SimpleNamespace()
    request.remote = "127.0.0.1"
    request.headers = {}
    return request


@pytest.mark.asyncio
async def test_config_choice_get(registered):
    response = await registered[("GET", "/api/v1/reticulum/config-choice")](
        _local_request()
    )
    data = json.loads(response.text)
    assert response.status == 200
    assert data["required"] is True
    assert data["private_dir"] == "/private"


@pytest.mark.asyncio
async def test_config_choice_post_valid(registered):
    response = await registered[("POST", "/api/v1/reticulum/config-choice")](
        _local_request({"mode": "private"})
    )
    data = json.loads(response.text)
    assert response.status == 200
    assert data["path"] == "/private"


@pytest.mark.asyncio
async def test_config_choice_post_invalid_mode_400(registered):
    response = await registered[("POST", "/api/v1/reticulum/config-choice")](
        _local_request({"mode": "bogus"})
    )
    assert response.status == 400


@pytest.mark.asyncio
async def test_config_choice_post_non_object_400(registered):
    response = await registered[("POST", "/api/v1/reticulum/config-choice")](
        _local_request([])
    )
    assert response.status == 400


@pytest.mark.asyncio
async def test_config_choice_post_rejects_non_loopback_peer(registered):
    request = _local_request({"mode": "private"})
    request.remote = "192.0.2.10"
    request.headers = {}
    response = await registered[("POST", "/api/v1/reticulum/config-choice")](request)
    assert response.status == 403


@pytest.mark.asyncio
async def test_config_choice_get_rejects_non_loopback_peer(registered):
    request = _local_request()
    request.remote = "192.0.2.10"
    response = await registered[("GET", "/api/v1/reticulum/config-choice")](request)
    assert response.status == 403
