// SPDX-License-Identifier: 0BSD

// @ts-check

import { DEFAULT_TILE_SERVER_URL, PLANET_PM_TILES_URL, KNOWN_DEFAULT_BASEMAP_URLS } from "../mapTileProviders.js";

const DEFAULT_OSM_RASTER = DEFAULT_TILE_SERVER_URL;

export function isOpenFreeMapStyleUrl(url) {
    return typeof url === "string" && url.includes("tiles.openfreemap.org/styles/");
}

export function isKnownDefaultBasemapUrl(url) {
    const normalized = (url || "").trim();
    return KNOWN_DEFAULT_BASEMAP_URLS.has(normalized);
}

export function resolveRasterTileUrl(url) {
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
