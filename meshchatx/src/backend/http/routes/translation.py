# SPDX-License-Identifier: 0BSD
"""HTTP routes for local offline translation packs."""

from __future__ import annotations

import asyncio
import contextlib
import os
import shutil

import aiohttp
import RNS
from aiohttp import web

from meshchatx.src.backend.constants import API_V1_PREFIX
from meshchatx.src.backend.http.errors import (
    http_bad_request,
    http_error_from_exception,
    http_not_found,
    http_payload_too_large,
    http_unavailable,
)
from meshchatx.src.backend.http.safe_file_response import file_response
from meshchatx.src.backend.http.uploads import (
    UPLOAD_LIMITS,
    PayloadTooLargeError,
    read_json_limited,
    write_field_to_path,
)
from meshchatx.src.backend.meshchat_utils import json_bool
from meshchatx.src.backend.privacy_mode import ensure_outbound_http_allowed
from meshchatx.src.backend.translation_catalog import (
    download_pair_files,
    fetch_catalog,
    staging_dir,
)
from meshchatx.src.path_utils import safe_path_under_dir


def configured_models_base(app) -> str | None:
    cfg = getattr(app, "config", None)
    if cfg is None:
        return None
    url_cfg = getattr(cfg, "translation_models_url", None)
    if url_cfg is None:
        return None
    get_fn = getattr(url_cfg, "get", None)
    if not callable(get_fn):
        return None
    value = get_fn()
    if not isinstance(value, str):
        return None
    return value


def register_translation_routes(routes, app) -> None:
    """Register pack import, listing, removal, and file-serving routes."""

    @routes.get(API_V1_PREFIX + "/translation/packs")
    async def list_translation_packs(request):
        if not app.translation_pack_manager:
            return http_unavailable("Translation pack manager not available")
        try:
            packs = app.translation_pack_manager.list_installed()
            return web.json_response({"packs": packs})
        except Exception as e:
            RNS.log(f"Error listing translation packs: {e}", RNS.LOG_ERROR)
            return http_error_from_exception(e, fallback_status=500)

    @routes.post(API_V1_PREFIX + "/translation/packs/import")
    async def import_translation_pack(request):
        if not app.translation_pack_manager:
            return http_unavailable("Translation pack manager not available")

        try:
            reader = await request.multipart()
            field = await reader.next()
            if field is None or field.name != "file":
                return http_bad_request("No file field")

            filename = os.path.basename(field.filename or "")
            if not filename or filename in (".", ".."):
                return http_bad_request("Invalid filename")
            incoming_dir = app.translation_pack_manager.incoming_dir
            os.makedirs(incoming_dir, exist_ok=True)
            archive_path = os.path.join(incoming_dir, filename)
            if not safe_path_under_dir(incoming_dir, archive_path):
                return http_bad_request("Invalid filename")

            try:
                await write_field_to_path(
                    field,
                    archive_path,
                    UPLOAD_LIMITS["translation_pack"],
                )

                # Archive extraction is synchronous and CPU/IO bound; keep it
                # off the event loop.
                pairs = await asyncio.to_thread(
                    app.translation_pack_manager.import_archive,
                    archive_path,
                )
            except Exception:
                # A failed upload or import must not leave a partial archive
                # behind for the incoming-pack watcher to pick up.
                if os.path.exists(archive_path):
                    with contextlib.suppress(OSError):
                        os.remove(archive_path)
                raise
            return web.json_response({"pairs": pairs})
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception as e:
            RNS.log(f"Error importing translation pack: {e}", RNS.LOG_ERROR)
            return http_error_from_exception(e)

    @routes.delete(API_V1_PREFIX + "/translation/packs/{pair}")
    async def remove_translation_pack(request):
        if not app.translation_pack_manager:
            return http_unavailable("Translation pack manager not available")
        pair = request.match_info.get("pair", "").lower()
        if not pair:
            return http_bad_request("Missing pair")
        try:
            ok = app.translation_pack_manager.remove_pack(pair)
            if not ok:
                return http_not_found("Pack not found")
            return web.json_response({"removed": pair})
        except Exception as e:
            RNS.log(f"Error removing translation pack: {e}", RNS.LOG_ERROR)
            return http_error_from_exception(e, fallback_status=500)

    @routes.get(API_V1_PREFIX + "/translation/catalog")
    async def list_translation_catalog(request):
        if not app.translation_pack_manager:
            return http_unavailable("Translation pack manager not available")
        try:
            ensure_outbound_http_allowed(
                app.config, feature="translation pack downloads"
            )
            pairs = await fetch_catalog(
                aiohttp.ClientTimeout(total=60, sock_read=30),
                models_base=configured_models_base(app),
            )
            return web.json_response(
                {"pairs": sorted(pairs.values(), key=lambda p: p["pair"])}
            )
        except Exception as e:
            RNS.log(f"Error fetching translation catalog: {e}", RNS.LOG_ERROR)
            return http_error_from_exception(e, fallback_status=502)

    @routes.post(API_V1_PREFIX + "/translation/packs/fetch")
    async def fetch_translation_pack(request):
        if not app.translation_pack_manager:
            return http_unavailable("Translation pack manager not available")
        try:
            ensure_outbound_http_allowed(
                app.config, feature="translation pack downloads"
            )
            data = await read_json_limited(request)
            want_all = json_bool(data.get("all"), False)
            pair = str(data.get("pair") or "").lower()
            if not want_all and not pair:
                return http_bad_request("pair required")

            models_base = configured_models_base(app)
            pairs = await fetch_catalog(
                aiohttp.ClientTimeout(total=60, sock_read=30),
                models_base=models_base,
            )
            targets = sorted(pairs) if want_all else ([pair] if pair in pairs else None)
            if targets is None:
                return http_not_found("Pair not in catalog")

            installed = []
            failed = []
            for target in targets:
                tmp_dir = staging_dir(app.translation_pack_manager.incoming_dir)
                try:
                    pair_entry = pairs[target]
                    await download_pair_files(
                        pair_entry,
                        tmp_dir,
                        aiohttp.ClientTimeout(total=None, sock_read=120),
                        models_base=models_base,
                    )
                    app.translation_pack_manager.install_files_dir(
                        os.path.join(tmp_dir, target),
                        target,
                        metadata={
                            "version": pair_entry.get("version", ""),
                            "architecture": pair_entry.get("architecture", ""),
                            "content_id": pair_entry.get("content_id", ""),
                        },
                    )
                    installed.append(target)
                except Exception as e:
                    RNS.log(
                        f"Error fetching translation pack {target}: {e}",
                        RNS.LOG_ERROR,
                    )
                    failed.append({"pair": target, "error": str(e)})
                finally:
                    shutil.rmtree(tmp_dir, ignore_errors=True)

            status = 200 if installed and not failed else (207 if installed else 502)
            return web.json_response(
                {"installed": installed, "failed": failed}, status=status
            )
        except PayloadTooLargeError:
            return http_payload_too_large()
        except Exception as e:
            RNS.log(f"Error fetching translation packs: {e}", RNS.LOG_ERROR)
            return http_error_from_exception(e, fallback_status=502)

    @routes.get("/translation-packs/{path:.*}")
    async def serve_translation_pack_file(request):
        if not app.translation_pack_manager:
            return http_unavailable("Translation pack manager not available")
        path = request.match_info.get("path", "")
        file_path = app.translation_pack_manager.safe_file_path(path)
        if not file_path or not os.path.isfile(file_path):
            return http_not_found("Not found")
        return file_response(file_path)
