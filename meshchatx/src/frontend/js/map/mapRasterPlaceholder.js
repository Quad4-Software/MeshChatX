// SPDX-License-Identifier: 0BSD

import TileState from "ol/TileState";

const OFFLINE_TRANSPARENT_TILE_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

export async function applyRasterPlaceholderTile(tile, variant) {
    const isTransparent = variant === "transparent";
    if (typeof createImageBitmap === "function") {
        try {
            const c = document.createElement("canvas");
            const size = isTransparent ? 1 : 256;
            c.width = size;
            c.height = size;
            const ctx = c.getContext("2d");
            if (isTransparent) {
                ctx.clearRect(0, 0, 1, 1);
            } else {
                ctx.fillStyle = "#18181b";
                ctx.fillRect(0, 0, size, size);
            }
            const bitmap = await createImageBitmap(c);
            tile.setImage(bitmap);
            tile.setState(TileState.LOADED);
            return;
        } catch {
            /* fall through */
        }
    }
    const el = tile.getImage();
    if (el && "src" in el) {
        el.removeAttribute("crossorigin");
        if (isTransparent) {
            el.src = OFFLINE_TRANSPARENT_TILE_PNG;
        } else {
            const c = document.createElement("canvas");
            c.width = 256;
            c.height = 256;
            const ctx = c.getContext("2d");
            ctx.fillStyle = "#18181b";
            ctx.fillRect(0, 0, 256, 256);
            el.src = c.toDataURL("image/png");
        }
        tile.setState(TileState.LOADED);
        return;
    }
    tile.setState(TileState.ERROR);
}

export async function fastApplyBlobToTile(tile, blob) {
    if (typeof createImageBitmap === "function") {
        try {
            const bitmap = await createImageBitmap(blob);
            tile.setImage(bitmap);
            tile.setState(TileState.LOADED);
            return;
        } catch {
            /* fall through */
        }
    }
    const el = tile.getImage();
    if (el && "src" in el) {
        const previousUrl = el.dataset?.meshchatxBlobUrl;
        if (previousUrl) {
            URL.revokeObjectURL(previousUrl);
        }
        const url = URL.createObjectURL(blob);
        if (el.dataset) {
            el.dataset.meshchatxBlobUrl = url;
        }
        const prev = el.onload;
        const revoke = () => {
            URL.revokeObjectURL(url);
            if (el.dataset?.meshchatxBlobUrl === url) {
                delete el.dataset.meshchatxBlobUrl;
            }
        };
        el.onload = () => {
            revoke();
            el.onload = prev;
            tile.setState(TileState.LOADED);
        };
        el.onerror = () => {
            revoke();
            el.onerror = null;
            tile.setState(TileState.ERROR);
        };
        el.src = url;
        return;
    }
    await applyRasterPlaceholderTile(tile, "dark");
}
