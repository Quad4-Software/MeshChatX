// SPDX-License-Identifier: 0BSD

import { isLocalMapServiceUrl } from "../../js/mapLocalUrl.js";
import { DEFAULT_TILE_SERVER_URL, PLANET_PM_TILES_URL } from "../../js/mapTileProviders.js";

const DEFAULT_OSM_RASTER = DEFAULT_TILE_SERVER_URL;

export function useMapTilesBasemapUrl(options = {}) {
    const { KNOWN_DEFAULT_BASEMAP_URLS, mapToolsButton, metadata, offlineEnabled, tileServerUrl } = options;
    function isLocalUrl(url) {
        return isLocalMapServiceUrl(url, typeof window !== "undefined" ? window.location.origin : "");
    }

    function isDefaultOnlineUrl(url) {
        if (!url) return false;
        const onlinePatterns = [
            "openstreetmap.org",
            "openfreemap.org",
            "cartocdn.com",
            "s3.quad4.io",
            "geocoder.quad4.io",
            "thunderforest.com",
            "stamen.com",
            "google.com",
            "mapbox.com",
            "arcgisonline.com",
            "wmflabs.org",
            "maptiler.com",
        ];
        const lowerUrl = url.toLowerCase();
        return onlinePatterns.some((pattern) => lowerUrl.includes(pattern));
    }

    async function checkApiConnection(url) {
        if (!url || isLocalUrl(url)) {
            return true;
        }
        let timeoutId = null;
        try {
            let testUrl = url.endsWith("/") ? url.slice(0, -1) : url;
            if (!testUrl.includes("://")) {
                testUrl = `https://${testUrl.replace(/^\/+/, "")}`;
            }
            testUrl = testUrl
                .replaceAll("{z}", "0")
                .replaceAll("{x}", "0")
                .replaceAll("{-y}", "0")
                .replaceAll("{y}", "0")
                .replaceAll("{s}", "a")
                .replaceAll("{a-c}", "a")
                .replaceAll("{r}", "");
            const controller = new AbortController();
            timeoutId = setTimeout(() => controller.abort(), 8000);
            const response = await fetch(testUrl, {
                method: "HEAD",
                signal: controller.signal,
                headers: {
                    "User-Agent": "ReticulumMeshChatX/1.0",
                },
            });
            return response.ok || response.status === 405 || response.status === 404;
        } catch {
            return false;
        } finally {
            if (timeoutId != null) {
                clearTimeout(timeoutId);
            }
        }
    }

    function isOpenFreeMapStyleUrl(url) {
        return typeof url === "string" && url.includes("tiles.openfreemap.org/styles/");
    }

    function isKnownDefaultBasemapUrl(url) {
        const normalized = (url || "").trim();
        return KNOWN_DEFAULT_BASEMAP_URLS.has(normalized);
    }

    function resolveRasterTileUrl(url) {
        let normalized = (url || DEFAULT_OSM_RASTER).trim();
        if (isOpenFreeMapStyleUrl(normalized)) {
            return DEFAULT_OSM_RASTER;
        }
        // The PMTiles archive is a vector source, not a raster template.
        // When it is selected but unavailable, raster paths fall back to
        // the stock OSM tiles instead of 404ing every request.
        if (normalized === PLANET_PM_TILES_URL) {
            return DEFAULT_OSM_RASTER;
        }
        // Scheme-less hosts or //host paths resolve relative to the app
        // origin and always fail.
        if (normalized && !normalized.includes("://")) {
            normalized = `https://${normalized.replace(/^\/+/, "")}`;
        }
        // OpenLayers expands {z}/{x}/{y}/{-y}/{a-c} only. Leaflet style
        // {s} and {r} placeholders would stay literal in the request URL.
        normalized = normalized.replaceAll("{s}", "{a-c}").replaceAll("{r}", "");
        return normalized;
    }

    function getOnboardingAnchorEl() {
        return mapToolsButton.value || null;
    }

    function usesOfflinePmtiles() {
        const path = metadata.value && metadata.value.path ? String(metadata.value.path) : "";
        return Boolean(offlineEnabled.value && path.toLowerCase().endsWith(".pmtiles"));
    }

    function usesOfflineMbtilesRaster() {
        if (!offlineEnabled.value) return false;
        const customTileUrl = tileServerUrl.value || PLANET_PM_TILES_URL;
        const isCustomLocal = isLocalUrl(customTileUrl);
        if (isCustomLocal) return false;
        const isDefaultOnline = isDefaultOnlineUrl(customTileUrl);
        if (isDefaultOnline) return true;
        if (!isKnownDefaultBasemapUrl(customTileUrl)) return false;
        return true;
    }

    function offlineMbtilesZoomRange() {
        if (!metadata.value || !offlineEnabled.value) {
            return { minZoom: 0, maxZoom: 22 };
        }
        const min = parseInt(metadata.value.minzoom, 10);
        const max = parseInt(metadata.value.maxzoom, 10);
        return {
            minZoom: Number.isFinite(min) ? min : 0,
            maxZoom: Number.isFinite(max) ? max : 22,
        };
    }

    return {
        isLocalUrl,
        isDefaultOnlineUrl,
        checkApiConnection,
        isOpenFreeMapStyleUrl,
        isKnownDefaultBasemapUrl,
        resolveRasterTileUrl,
        getOnboardingAnchorEl,
        usesOfflinePmtiles,
        usesOfflineMbtilesRaster,
        offlineMbtilesZoomRange,
    };
}
