# SPDX-License-Identifier: 0BSD
"""WebSocket handlers: handlers_lxmf."""

from __future__ import annotations

import asyncio
import base64
import json
import math

import LXMF
import RNS

from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.constants import WsInboundType
from meshchatx.src.backend.meshchat_utils import (
    json_bool,
    normalize_identity_storage_hash,
)


async def handle_lxmf_forwarding_rules_get(app, client, data):
    rules = app.database.misc.get_forwarding_rules()
    AsyncUtils.run_async(
        client.send_str(
            json.dumps(
                {
                    "type": "lxmf.forwarding.rules",
                    "rules": [
                        {
                            "id": rule["id"],
                            "name": rule.get("name") or "",
                            "identity_hash": rule["identity_hash"],
                            "forward_to_hash": rule["forward_to_hash"],
                            "source_filter_hash": rule["source_filter_hash"],
                            "is_active": bool(rule["is_active"]),
                        }
                        for rule in rules
                    ],
                },
            ),
        ),
    )


def _canonical_forwarding_dest_hash(raw) -> str | None:
    """32-char dest hash, or None. Empty optional filters become empty string."""
    if raw is None:
        return ""
    text = str(raw).strip()
    if not text:
        return ""
    canonical = normalize_identity_storage_hash(text)
    return canonical or None


async def handle_lxmf_forwarding_rule_add(app, client, data):
    rule_data = data.get("rule")
    if not isinstance(rule_data, dict) or "forward_to_hash" not in rule_data:
        print(
            "Missing rule data or forward_to_hash in lxmf.forwarding.rule.add",
        )
        return

    forward_to_hash = _canonical_forwarding_dest_hash(rule_data.get("forward_to_hash"))
    if not forward_to_hash:
        print("Invalid forward_to_hash in lxmf.forwarding.rule.add")
        return

    identity_raw = rule_data.get("identity_hash")
    identity_hash = _canonical_forwarding_dest_hash(identity_raw)
    if identity_raw not in (None, "") and identity_hash is None:
        print("Invalid identity_hash in lxmf.forwarding.rule.add")
        return
    if identity_hash == "":
        identity_hash = None

    source_raw = rule_data.get("source_filter_hash")
    source_filter_hash = _canonical_forwarding_dest_hash(source_raw)
    if source_raw not in (None, "") and source_filter_hash is None:
        print("Invalid source_filter_hash in lxmf.forwarding.rule.add")
        return
    if source_filter_hash == "":
        source_filter_hash = None

    # Reject self-forwarding rules. A rule targeting the identity it applies
    # to (or the local LXMF address) can only loop messages back into the
    # forwarding pipeline.
    local_lxmf_hash = None
    ctx = getattr(app, "current_context", None)
    for dest in (
        getattr(ctx, "local_lxmf_destination", None),
        getattr(ctx, "lxmf_destination", None),
        getattr(app, "lxmf_destination", None),
    ):
        dest_hash_bytes = getattr(dest, "hash", None)
        if isinstance(dest_hash_bytes, (bytes, bytearray)):
            local_lxmf_hash = bytes(dest_hash_bytes).hex().lower()
            break
    if identity_hash is not None and forward_to_hash == identity_hash:
        print("Rejecting self-forwarding rule in lxmf.forwarding.rule.add")
        return
    if identity_hash is None and local_lxmf_hash and forward_to_hash == local_lxmf_hash:
        print("Rejecting self-forwarding rule in lxmf.forwarding.rule.add")
        return

    app.database.misc.create_forwarding_rule(
        identity_hash=identity_hash,
        forward_to_hash=forward_to_hash,
        source_filter_hash=source_filter_hash,
        is_active=json_bool(rule_data.get("is_active"), True),
        name=rule_data.get("name"),
    )
    # notify updated
    AsyncUtils.run_async(
        app.on_websocket_data_received(
            client,
            {"type": WsInboundType.LXMF_FORWARDING_RULES_GET},
        ),
    )


async def handle_lxmf_forwarding_rule_delete(app, client, data):
    rule_id = data.get("id")
    if rule_id is not None:
        app.database.misc.delete_forwarding_rule(rule_id)
        # notify updated
        AsyncUtils.run_async(
            app.on_websocket_data_received(
                client,
                {"type": WsInboundType.LXMF_FORWARDING_RULES_GET},
            ),
        )


async def handle_lxmf_forwarding_rule_toggle(app, client, data):
    rule_id = data.get("id")
    if rule_id is not None:
        app.database.misc.toggle_forwarding_rule(rule_id)
        # notify updated
        AsyncUtils.run_async(
            app.on_websocket_data_received(
                client,
                {"type": WsInboundType.LXMF_FORWARDING_RULES_GET},
            ),
        )

    # handle ingesting an lxmf uri (paper message)


async def handle_lxm_ingest_uri(app, client, data):
    uri = data.get("uri")
    if not uri:
        return
    # Echoed on every result so clients can correlate concurrent ingests.
    request_id = data.get("request_id")

    local_delivery_signal = "local_delivery_occurred"
    duplicate_signal = "duplicate_lxm"

    try:
        uri_raw = uri.strip()
        lu = uri_raw.lower()
        if lu.startswith("meshchatx://map") or lu.startswith("meshchat://map"):
            from urllib.parse import parse_qsl, urlparse

            parsed = urlparse(uri_raw)
            q = dict(parse_qsl(parsed.query, keep_blank_values=True))
            try:
                lat = float(q.get("lat", "") or "")
                lon = float(q.get("lon", "") or "")
                if not (math.isfinite(lat) and math.isfinite(lon)):
                    raise ValueError("non-finite coordinate")
            except (TypeError, ValueError):
                AsyncUtils.run_async(
                    client.send_str(
                        json.dumps(
                            {
                                "type": "lxm.ingest_uri.result",
                                "status": "error",
                                "message": "Invalid map link: lat and lon must be numbers.",
                                "request_id": request_id,
                            },
                        ),
                    ),
                )
                return
            zraw = q.get("z") or q.get("zoom") or "10"
            try:
                zoom = int(float(zraw))
            except (TypeError, ValueError):
                zoom = 10
            zoom = max(0, min(22, zoom))
            layers = (q.get("layers") or "").strip()
            label = (q.get("label") or "").strip()
            mq = {
                "lat": lat,
                "lon": lon,
                "zoom": zoom,
            }
            if layers:
                mq["layers"] = layers
            if label:
                mq["label"] = label
            AsyncUtils.run_async(
                client.send_str(
                    json.dumps(
                        {
                            "type": "lxm.ingest_uri.result",
                            "status": "success",
                            "message": "Opening map view.",
                            "ingest_type": "map_view",
                            "map_query": mq,
                            "request_id": request_id,
                        },
                    ),
                ),
            )
            return

        if uri_raw.lower().startswith(("meshchatx://", "meshchat://")):
            from urllib.parse import parse_qsl, unquote, urlparse

            _parsed = urlparse(uri_raw)
            _sch = (_parsed.scheme or "").lower()
            _host = (_parsed.netloc or "").lower()
            if _sch in ("meshchatx", "meshchat") and _host == "docs":
                _q = dict(parse_qsl(_parsed.query, keep_blank_values=True))
                rel = (_q.get("reticulum") or _q.get("path") or "").strip()
                if not rel and _parsed.path and _parsed.path != "/":
                    rel = unquote(_parsed.path.lstrip("/"))
                payload: dict = {
                    "type": "lxm.ingest_uri.result",
                    "status": "success",
                    "message": "Opening documentation.",
                    "ingest_type": "docs_view",
                    "request_id": request_id,
                }
                if rel:
                    payload["docs_query"] = {"reticulum": rel}
                AsyncUtils.run_async(
                    client.send_str(
                        json.dumps(payload),
                    ),
                )
                return

            # Known hosts (map/docs) are handled above. Relay and app
            # deep links are frontend-routed. Anything else must not
            # fall through to LXMF ingest.
            AsyncUtils.run_async(
                client.send_str(
                    json.dumps(
                        {
                            "type": "lxm.ingest_uri.result",
                            "status": "error",
                            "message": (
                                f"Unknown or unsupported meshchatx link host "
                                f"'{_host or '(empty)'}'. "
                                "Supported hosts include map, docs, relay, and app."
                            ),
                            "ingest_type": "unknown_meshchatx",
                            "host": _host,
                            "request_id": request_id,
                        },
                    ),
                ),
            )
            return

        # LXMA contact sharing URI:
        # lxma://<destination_hash_hex>:<public_key_hex>
        if uri_raw.lower().startswith("lxma://"):
            from meshchatx.src.backend.lxma_contact import bind_lxma_contact

            destination_hash_hex, identity = bind_lxma_contact(
                uri_raw,
                app._identity_from_public_key_bytes,
            )

            remote_identity_hash = identity.hash.hex()
            existing_contact = app.database.contacts.get_contact_by_identity_hash(
                remote_identity_hash,
            )
            contact_name = (
                existing_contact["name"]
                if existing_contact and existing_contact.get("name")
                else f"Contact {destination_hash_hex[:8]}"
            )

            app.database.contacts.add_contact(
                contact_name,
                remote_identity_hash,
                lxmf_address=destination_hash_hex,
            )
            app.sync_telephone_call_policy()

            # Persist pubkey so outbound LXMF works before any announce.
            try:
                RNS.Identity.remember(
                    None,
                    bytes.fromhex(destination_hash_hex),
                    identity.get_public_key(),
                    None,
                )
            except Exception as remember_exc:
                print(
                    f"LXMA remember failed for {destination_hash_hex}: "
                    f"{type(remember_exc).__name__}: {remember_exc!r}",
                )

            AsyncUtils.run_async(
                client.send_str(
                    json.dumps(
                        {
                            "type": "lxm.ingest_uri.result",
                            "status": "success",
                            "message": f"Contact imported from LXMA URI ({destination_hash_hex})",
                            "ingest_type": "lxma_contact",
                            "destination_hash": destination_hash_hex,
                            "request_id": request_id,
                        },
                    ),
                ),
            )
            return

        # ensure uri starts with lxmf:// or lxm://
        if not uri_raw.lower().startswith(
            LXMF.LXMessage.URI_SCHEMA + "://",
        ) and not uri_raw.lower().startswith("lxm://"):
            uri = LXMF.LXMessage.URI_SCHEMA + "://" + uri_raw
        else:
            uri = uri_raw

        # LXMF parse/decrypt is synchronous and CPU-bound; keep it off the
        # event loop so a large paper URI cannot stall every client.
        ingest_result = await asyncio.to_thread(
            app.message_router.ingest_lxm_uri,
            uri,
            signal_local_delivery=local_delivery_signal,
            signal_duplicate=duplicate_signal,
        )

        if ingest_result is False:
            response = "The URI contained no decodable messages"
            status = "error"
        elif ingest_result == local_delivery_signal:
            response = "Message was decoded, decrypted successfully, and added to your conversation list."
            status = "success"
        elif ingest_result == duplicate_signal:
            response = "The decoded message has already been processed by the LXMF Router, and will not be ingested again."
            status = "info"
        else:
            response = "The decoded message was not addressed to your LXMF address, and has been discarded."
            status = "warning"

        AsyncUtils.run_async(
            client.send_str(
                json.dumps(
                    {
                        "type": "lxm.ingest_uri.result",
                        "status": status,
                        "message": response,
                        "request_id": request_id,
                    },
                ),
            ),
        )
    except Exception as e:
        detail = str(e) if isinstance(e, ValueError) else "ingest failed"
        AsyncUtils.run_async(
            client.send_str(
                json.dumps(
                    {
                        "type": "lxm.ingest_uri.result",
                        "status": "error",
                        "message": f"Error ingesting message from URI: {detail}",
                        "request_id": request_id,
                    },
                ),
            ),
        )

    # handle generating a paper message uri


async def handle_lxm_generate_paper_uri(app, client, data):
    destination_hash = data.get("destination_hash")
    content = data.get("content")
    title = data.get("title", "")

    if not destination_hash or not content:
        # Always answer so callers do not wait on a reply that never comes.
        AsyncUtils.run_async(
            client.send_str(
                json.dumps(
                    {
                        "type": "lxm.generate_paper_uri.result",
                        "status": "error",
                        "message": "Error generating paper message: destination_hash and content are required",
                    },
                ),
            ),
        )
        return

    def _build_paper_uri():
        destination_hash_bytes = bytes.fromhex(destination_hash)
        destination_identity = RNS.Identity.recall(destination_hash_bytes)

        if destination_identity is None:
            announce = app.database.announces.get_announce_by_hash(
                destination_hash,
            )
            if announce and announce.get("identity_public_key"):
                from meshchatx.src.backend.lxmf_utils import (
                    _identity_from_public_key_bytes,
                )

                destination_identity = _identity_from_public_key_bytes(
                    base64.b64decode(announce["identity_public_key"]),
                )

        if destination_identity is None:
            raise ValueError(
                "Recipient identity not found. Please wait for an announce or add them as a contact.",
            )

        lxmf_destination = RNS.Destination(
            destination_identity,
            RNS.Destination.OUT,
            RNS.Destination.SINGLE,
            "lxmf",
            "delivery",
        )

        lxm = LXMF.LXMessage(
            lxmf_destination,
            app.local_lxmf_destination,
            content,
            title=title,
            desired_method=LXMF.LXMessage.PAPER,
        )
        return lxm.as_uri()

    try:
        uri = await asyncio.to_thread(_build_paper_uri)

        AsyncUtils.run_async(
            client.send_str(
                json.dumps(
                    {
                        "type": "lxm.generate_paper_uri.result",
                        "status": "success",
                        "destination_hash": destination_hash,
                        "uri": uri,
                    },
                ),
            ),
        )
    except Exception as e:
        detail = str(e) if isinstance(e, ValueError) else "generation failed"
        AsyncUtils.run_async(
            client.send_str(
                json.dumps(
                    {
                        "type": "lxm.generate_paper_uri.result",
                        "status": "error",
                        "destination_hash": destination_hash,
                        "message": f"Error generating paper message: {detail}",
                    },
                ),
            ),
        )

    # handle getting keyboard shortcuts


HANDLERS = {
    WsInboundType.LXMF_FORWARDING_RULES_GET: handle_lxmf_forwarding_rules_get,
    WsInboundType.LXMF_FORWARDING_RULE_ADD: handle_lxmf_forwarding_rule_add,
    WsInboundType.LXMF_FORWARDING_RULE_DELETE: handle_lxmf_forwarding_rule_delete,
    WsInboundType.LXMF_FORWARDING_RULE_TOGGLE: handle_lxmf_forwarding_rule_toggle,
    WsInboundType.LXM_INGEST_URI: handle_lxm_ingest_uri,
    WsInboundType.LXM_GENERATE_PAPER_URI: handle_lxm_generate_paper_uri,
}
