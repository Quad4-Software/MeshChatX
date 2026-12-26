# SPDX-License-Identifier: 0BSD
"""HTTP routes: lxmf."""

from __future__ import annotations

import asyncio as asyncio

import RNS as RNS

from meshchatx.src.backend import reticulum_pathfinding as reticulum_pathfinding
from meshchatx.src.backend.async_utils import AsyncUtils as AsyncUtils
from meshchatx.src.backend.http.routes.lxmf_inbox import register_lxmf_inbox_routes
from meshchatx.src.backend.http.routes.lxmf_messages import register_lxmf_message_routes
from meshchatx.src.backend.http.routes.lxmf_propagation import (
    register_lxmf_propagation_routes,
)
from meshchatx.src.backend.http.routes.lxmf_route_helpers import (
    _lxmf_fields_to_send_parts as _lxmf_fields_to_send_parts,
)
from meshchatx.src.backend.http.routes.lxmf_route_helpers import (
    reset_manual_propagation_sync_cooldown_for_tests as reset_manual_propagation_sync_cooldown_for_tests,
)
from meshchatx.src.backend.http.routes.lxmf_send import register_lxmf_send_routes
from meshchatx.src.backend.lxmf_utils import (
    convert_db_lxmf_message_to_dict as convert_db_lxmf_message_to_dict,
)
from meshchatx.src.backend.lxmf_utils import (
    convert_lxmf_message_to_dict as convert_lxmf_message_to_dict,
)


def register_lxmf_routes(routes, app):
    register_lxmf_propagation_routes(routes, app)
    register_lxmf_send_routes(routes, app)
    register_lxmf_message_routes(routes, app)
    register_lxmf_inbox_routes(routes, app)
