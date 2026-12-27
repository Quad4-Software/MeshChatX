// SPDX-License-Identifier: 0BSD

import { getMdiIconSvg } from "./networkVisualiserRuntime.js";
import { loadMdiCatalog } from "../../js/mdiIconNames.js";

export function useNetworkGraphIcons(options = {}) {
    const { iconCache, abortController } = options;

    async function createIconImage(iconName, foregroundColor, backgroundColor, size = 64) {
        const cacheKey = `${iconName}-${foregroundColor}-${backgroundColor}-${size}`;
        if (iconCache.value[cacheKey]) {
            return iconCache.value[cacheKey];
        }
        await loadMdiCatalog().catch(() => null);

        // Limit cache size to 500 icons (approx 15-20MB max)
        const cacheKeys = Object.keys(iconCache.value);
        if (cacheKeys.length >= 500) {
            // simple FIFO eviction
            const oldKey = cacheKeys[0];
            const oldUrl = iconCache.value[oldKey];
            if (oldUrl && oldUrl.startsWith("blob:")) {
                // Check if any other keys use this URL before revoking
                const stillUsed = Object.values(iconCache.value).some(
                    (u, i) => u === oldUrl && Object.keys(iconCache.value)[i] !== oldKey
                );
                if (!stillUsed) {
                    URL.revokeObjectURL(oldUrl);
                }
            }
            delete iconCache.value[oldKey];
        }

        return new Promise((resolve) => {
            const canvas = document.createElement("canvas");
            canvas.width = size;
            canvas.height = size;
            const ctx = canvas.getContext("2d", { alpha: true });

            // draw background circle with subtle gradient
            const gradient = ctx.createLinearGradient(0, 0, 0, size);
            gradient.addColorStop(0, backgroundColor);
            gradient.addColorStop(1, backgroundColor);

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2 - 2, 0, 2 * Math.PI);
            ctx.fill();

            // Add subtle inner shadow for depth
            const innerShadow = ctx.createRadialGradient(
                size / 2,
                size / 2,
                size / 2 - 10,
                size / 2,
                size / 2,
                size / 2
            );
            innerShadow.addColorStop(0, "rgba(0,0,0,0)");
            innerShadow.addColorStop(1, "rgba(0,0,0,0.15)");
            ctx.fillStyle = innerShadow;
            ctx.fill();

            // Add a glass highlight on top
            const highlight = ctx.createLinearGradient(0, 0, 0, size);
            highlight.addColorStop(0, "rgba(255,255,255,0.25)");
            highlight.addColorStop(0.5, "rgba(255,255,255,0)");
            ctx.fillStyle = highlight;
            ctx.beginPath();
            ctx.arc(size / 2, size / 2, size / 2 - 4, 0, 2 * Math.PI);
            ctx.fill();

            // stroke
            ctx.strokeStyle = "rgba(255,255,255,0.2)";
            ctx.lineWidth = 2;
            ctx.stroke();

            // load MDI icon SVG
            const iconSvg = getMdiIconSvg(iconName, foregroundColor);
            const img = new Image();
            const svgBlob = new Blob([iconSvg], { type: "image/svg+xml" });
            const url = URL.createObjectURL(svgBlob);
            img.onload = () => {
                if (abortController.value.signal.aborted) {
                    URL.revokeObjectURL(url);
                    resolve(null);
                    return;
                }
                // Draw a subtle shadow for the icon itself
                ctx.shadowColor = "rgba(0,0,0,0.2)";
                ctx.shadowBlur = 4;
                ctx.shadowOffsetX = 0;
                ctx.shadowOffsetY = 2;

                ctx.drawImage(img, size * 0.22, size * 0.22, size * 0.56, size * 0.56);

                // Reset shadow for next operations
                ctx.shadowColor = "transparent";
                ctx.shadowBlur = 0;
                ctx.shadowOffsetX = 0;
                ctx.shadowOffsetY = 0;

                URL.revokeObjectURL(url);
                canvasToIconUrl(canvas, cacheKey, resolve);
            };
            img.onerror = () => {
                if (abortController.value.signal.aborted) {
                    URL.revokeObjectURL(url);
                    resolve(null);
                    return;
                }
                URL.revokeObjectURL(url);
                canvasToIconUrl(canvas, cacheKey, resolve);
            };
            img.src = url;
        });
    }

    function canvasToIconUrl(canvas, cacheKey, resolve) {
        // toBlob can yield null (empty or tainted canvas) and
        // createObjectURL can throw. Resolving null keeps the icon queue
        // from stalling on a promise that never settles.
        canvas.toBlob((blob) => {
            try {
                if (!blob) {
                    resolve(null);
                    return;
                }
                const blobUrl = URL.createObjectURL(blob);
                iconCache.value[cacheKey] = blobUrl;
                resolve(blobUrl);
            } catch {
                resolve(null);
            }
        }, "image/png");
    }

    return {
        createIconImage,
        canvasToIconUrl,
    };
}
