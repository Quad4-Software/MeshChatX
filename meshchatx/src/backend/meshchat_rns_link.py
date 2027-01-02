# SPDX-License-Identifier: 0BSD AND MIT

import contextlib

from meshchatx.src.backend.async_utils import AsyncUtils
from meshchatx.src.backend.meshchat_rns_bootstrap import _RNS_LINK_RESPONSE_MAX_BYTES
from meshchatx.src.backend.meshchat_utils import json_bool


class ReticulumMeshChatRnsLinkMixin:
    async def _handle_rns_link_open(self, client, data):
        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.open",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        auto_identify = json_bool(data.get("auto_identify"), False)

        def on_phase(phase):
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.open",
                        "request_id": request_id,
                        "status": "phase",
                        "phase": phase,
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        link, identified, failure_reason = await self.rns_link_manager.open_link(
            dest_hash,
            aspect,
            auto_identify=auto_identify,
            on_phase=on_phase,
        )
        if link is None:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.open",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": failure_reason or "unknown",
                    "destination_hash": dest_hash.hex(),
                    "aspect": aspect,
                },
            )
            return
        await self._rns_link_send(
            client,
            {
                "type": "rns.link.open",
                "request_id": request_id,
                "status": "success",
                "identified": identified,
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            },
        )

    async def _handle_rns_link_identify(self, client, data):
        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.identify",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        ok, failure_reason = self.rns_link_manager.identify(dest_hash, aspect)
        await self._rns_link_send(
            client,
            {
                "type": "rns.link.identify",
                "request_id": request_id,
                "status": "success" if ok else "failure",
                "failure_reason": failure_reason,
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            },
        )

    async def _handle_rns_link_request(self, client, data):
        import base64

        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        path = data.get("path")
        if not path:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": "missing_path",
                },
            )
            return
        # data_b64 is msgpack-encoded request payload. Decode to a native value
        # so RNS.Link.request embeds it in the wire envelope correctly.
        data_b64 = data.get("data_b64")
        try:
            body_bytes = base64.b64decode(data_b64, validate=True) if data_b64 else None
        except Exception:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": "invalid_data_b64",
                },
            )
            return
        if body_bytes is None or len(body_bytes) == 0:
            link_request_data = None
        else:
            try:
                from RNS.vendor import umsgpack

                link_request_data = umsgpack.unpackb(body_bytes)
            except Exception as e:
                await self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "failure",
                        "failure_reason": f"data_msgpack_decode_failed: {e}",
                    },
                )
                return
        timeout = data.get("timeout")

        def on_phase(phase):
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "phase",
                        "phase": phase,
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        link, _identified, failure_reason = await self.rns_link_manager.open_link(
            dest_hash,
            aspect,
            auto_identify=False,
            on_phase=on_phase,
        )
        if link is None:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": failure_reason or "unknown",
                    "destination_hash": dest_hash.hex(),
                    "aspect": aspect,
                },
            )
            return

        def on_response(request_receipt):
            self._rns_request_receipts.pop((client, request_id), None)
            raw = request_receipt.response
            from RNS.vendor import umsgpack

            try:
                if hasattr(raw, "read") and not isinstance(raw, (bytes, bytearray)):
                    raw_to_pack = raw.read(_RNS_LINK_RESPONSE_MAX_BYTES + 1)
                    if len(raw_to_pack) > _RNS_LINK_RESPONSE_MAX_BYTES:
                        with contextlib.suppress(Exception):
                            raw.close()
                        raise ValueError("response exceeds size limit")
                else:
                    raw_to_pack = raw
                body_b64 = base64.b64encode(umsgpack.packb(raw_to_pack)).decode("ascii")
            except Exception as e:
                print(f"[rns.link.request] msgpack encode failed: {e}")
                body_b64 = ""
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "success",
                        "body_b64": body_b64,
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        def on_failed(_receipt=None):
            self._rns_request_receipts.pop((client, request_id), None)
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "failure",
                        "failure_reason": "request_failed",
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        def on_progress(receipt):
            AsyncUtils.run_async(
                self._rns_link_send(
                    client,
                    {
                        "type": "rns.link.request",
                        "request_id": request_id,
                        "status": "progress",
                        "progress": receipt.progress,
                        "destination_hash": dest_hash.hex(),
                        "aspect": aspect,
                    },
                ),
            )

        try:
            receipt = self.rns_link_manager.request(
                dest_hash,
                aspect,
                path,
                link_request_data,
                response_callback=on_response,
                failed_callback=on_failed,
                progress_callback=on_progress,
                timeout=timeout,
            )
            self._rns_request_receipts[(client, request_id)] = receipt
        except Exception as e:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.request",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": f"request_dispatch_failed: {e}",
                    "destination_hash": dest_hash.hex(),
                    "aspect": aspect,
                },
            )

    async def _handle_rns_link_send(self, client, data):
        import base64

        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.send",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        payload_b64 = data.get("payload_b64", "")
        try:
            payload = (
                base64.b64decode(payload_b64, validate=True) if payload_b64 else b""
            )
        except Exception:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.send",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": "invalid_payload_b64",
                },
            )
            return
        ok, failure_reason = self.rns_link_manager.send_packet(
            dest_hash,
            aspect,
            payload,
        )
        await self._rns_link_send(
            client,
            {
                "type": "rns.link.send",
                "request_id": request_id,
                "status": "success" if ok else "failure",
                "failure_reason": failure_reason,
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            },
        )

    async def _handle_rns_link_close(self, client, data):
        request_id = data.get("request_id")
        dest_hash, aspect, err = self._rns_link_parse_dest_aspect(data)
        if err:
            await self._rns_link_send(
                client,
                {
                    "type": "rns.link.close",
                    "request_id": request_id,
                    "status": "failure",
                    "failure_reason": err,
                },
            )
            return
        ok = self.rns_link_manager.close(dest_hash, aspect)
        await self._rns_link_send(
            client,
            {
                "type": "rns.link.close",
                "request_id": request_id,
                "status": "success" if ok else "failure",
                "failure_reason": None if ok else "no_active_link",
                "destination_hash": dest_hash.hex(),
                "aspect": aspect,
            },
        )
