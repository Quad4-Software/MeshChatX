// SPDX-License-Identifier: 0BSD

import { apply as applyMapboxStyle } from "ol-mapbox-style";
import { buildLocalPmtilesBaseMapLayer, buildPlanetPmtilesBaseMapLayer } from "../../js/mapPmtilesBasemap.js";
import { buildMaplibreLocalPmtilesBaseMapLayer, buildMaplibrePlanetBaseMapLayer } from "../../js/mapMaplibreBasemap.js";
import { detectWebglSupport, getBasemapRendererSetting, resolveBasemapRenderer } from "../../js/mapRenderCapability.js";
import LayerGroup from "ol/layer/Group";
import TileLayer from "ol/layer/Tile";
import XYZ from "ol/source/XYZ";
import TileState from "ol/TileState";
import {
    attributionForTileUrl,
    detectRasterTileProviderId,
    nextRasterTileProviderId,
    DEFAULT_TILE_SERVER_URL,
    PLANET_PM_TILES_URL,
} from "../../js/mapTileProviders.js";
import { fetchTileBlobWithRetry, ResolvedTileJSON } from "../../js/mapTileNetwork";
import ToastUtils from "../../js/ToastUtils";
import TileCache from "../../js/TileCache";
import { apiPath } from "../../js/constants";

const DEFAULT_OSM_RASTER = DEFAULT_TILE_SERVER_URL;
const OFFLINE_MB_TILES_URL = apiPath("/map/tiles/{z}/{x}/{y}.png");
const OFFLINE_TRANSPARENT_TILE_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

export function useMapTilesBasemap(options = {}) {
    const {
        cachingEnabled,
        dismissTileConnectivityBanner,
        hasOfflineMap,
        isDefaultOnlineUrl,
        isKnownDefaultBasemapUrl,
        isLocalUrl,
        isOpenFreeMapStyleUrl,
        metadata,
        offlineEnabled,
        offlineMbtilesZoomRange,
        resolveRasterTileUrl,
        setTileServer,
        sharedPmtilesState,
        showTileConnectivityBanner,
        switchToOfflineFromTileBanner,
        t,
        tileConnectivityBannerTimer,
        tileErrorCount,
        tileFailoverInProgress,
        tileProvidersAttempted,
        tileServerUrl,
        usesOfflineMbtilesRaster,
        usesOfflinePmtiles,
    } = options;

    let _forcedBasemapRenderer = null;

    async function buildBaseMapLayer() {
        const url = (tileServerUrl.value || PLANET_PM_TILES_URL).trim();
        const renderMode =
            _forcedBasemapRenderer || resolveBasemapRenderer(getBasemapRendererSetting(), detectWebglSupport());
        if (!offlineEnabled.value && url === PLANET_PM_TILES_URL && renderMode !== "raster") {
            if (renderMode === "gpu") {
                try {
                    return await Promise.race([
                        buildMaplibrePlanetBaseMapLayer(),
                        new Promise((_, reject) =>
                            setTimeout(() => reject(new Error("PMTiles basemap timed out")), 10000)
                        ),
                    ]);
                } catch (e) {
                    console.warn("MapLibre basemap failed, falling back to CPU vector", e);
                }
            }
            try {
                // Bound the wait: header + sprite fetches must not stall
                // map boot on dead networks; raster fallback loads instantly.
                return await Promise.race([
                    buildPlanetPmtilesBaseMapLayer(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error("PMTiles basemap timed out")), 10000)),
                ]);
            } catch (e) {
                console.warn("PMTiles basemap failed to load, using raster fallback", e);
            }
        }
        if (!offlineEnabled.value && !cachingEnabled.value && isOpenFreeMapStyleUrl(url)) {
            const group = new LayerGroup();
            try {
                await applyMapboxStyle(group, url);
                return group;
            } catch (e) {
                console.warn("Mapbox style failed to load, using raster fallback", e);
            }
        }
        if (usesOfflinePmtiles()) {
            try {
                const name = encodeURIComponent(String(metadata.value.path).split(/[\\/]/).pop());
                if (renderMode === "gpu") {
                    try {
                        const built = await buildMaplibreLocalPmtilesBaseMapLayer(`/api/v1/map/pmtiles/${name}`);
                        sharedPmtilesState._offlinePmtilesHeader = built.header;
                        return built.layer;
                    } catch (e) {
                        console.warn("MapLibre local basemap failed, falling back to CPU vector", e);
                    }
                }
                const built = await buildLocalPmtilesBaseMapLayer(`/api/v1/map/pmtiles/${name}`);
                sharedPmtilesState._offlinePmtilesHeader = built.header;
                return built.layer;
            } catch (e) {
                console.warn("Local PMTiles basemap failed, using raster fallback", e);
                sharedPmtilesState._offlinePmtilesHeader = null;
            }
        }
        if (cachingEnabled.value && usesOfflineMbtilesRaster()) {
            return new LayerGroup({
                layers: [
                    new TileLayer({
                        source: getOfflineRasterCacheOnlySource(),
                        preload: 2,
                        transition: 0,
                        cacheSize: 2048,
                    }),
                    new TileLayer({
                        source: getOfflineMbtilesTopSource(),
                        preload: 2,
                        transition: 0,
                        cacheSize: 2048,
                    }),
                ],
            });
        }
        return new TileLayer({
            source: getTileSource(),
            preload: 2,
            transition: 0,
            cacheSize: 2048,
        });
    }

    async function fastApplyBlobToTile(tile, blob) {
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
            const url = URL.createObjectURL(blob);
            const prev = el.onload;
            el.onload = () => {
                URL.revokeObjectURL(url);
                el.onload = prev;
                tile.setState(TileState.LOADED);
            };
            el.onerror = () => {
                URL.revokeObjectURL(url);
                el.onerror = null;
                tile.setState(TileState.ERROR);
            };
            el.src = url;
            return;
        }
        await applyRasterPlaceholderTile(tile, "dark");
    }

    async function applyRasterPlaceholderTile(tile, variant) {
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

    function parseZxyFromTileUrl(url) {
        if (typeof url !== "string") return null;
        const m = url.match(/\/(\d+)\/(\d+)\/(\d+)\.(?:png|jpg|jpeg|webp)(\?|$)/i);
        if (!m) return null;
        return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
    }

    function expandRasterTileUrlTemplates(template, z, x, y) {
        const out = [];
        if (typeof template !== "string") return out;
        if (!template.includes("{z}") || !template.includes("{x}") || !template.includes("{y}")) return out;
        const zs = String(z);
        const xs = String(x);
        const ys = String(y);
        if (template.includes("{r}")) {
            const a = template.replaceAll("{z}", zs).replaceAll("{x}", xs).replaceAll("{y}", ys).replaceAll("{r}", "");
            out.push(a);
            const b = template
                .replaceAll("{z}", zs)
                .replaceAll("{x}", xs)
                .replaceAll("{y}", ys)
                .replaceAll("{r}", "@2x");
            if (!out.includes(b)) out.push(b);
        } else {
            out.push(template.replaceAll("{z}", zs).replaceAll("{x}", xs).replaceAll("{y}", ys));
        }
        return out;
    }

    function offlineTileCacheLookupUrls(tileCoord, primarySrc) {
        let z;
        let x;
        let y;
        if (Array.isArray(tileCoord) && tileCoord.length >= 3) {
            z = tileCoord[0];
            x = tileCoord[1];
            y = tileCoord[2];
        } else {
            const parsed = parseZxyFromTileUrl(primarySrc);
            if (!parsed) return primarySrc ? [primarySrc] : [];
            [z, x, y] = parsed;
        }
        const ordered = [];
        const push = (u) => {
            if (typeof u === "string" && u.length > 0 && !ordered.includes(u)) ordered.push(u);
        };
        push(primarySrc);
        const ts = resolveRasterTileUrl(tileServerUrl.value || DEFAULT_OSM_RASTER);
        for (const u of expandRasterTileUrlTemplates(ts, z, x, y)) push(u);
        return ordered;
    }

    function offlineCachedRasterOnlyLookupUrls(tileCoord, primarySrc) {
        let z;
        let x;
        let y;
        if (Array.isArray(tileCoord) && tileCoord.length >= 3) {
            z = tileCoord[0];
            x = tileCoord[1];
            y = tileCoord[2];
        } else {
            const parsed = parseZxyFromTileUrl(primarySrc);
            if (!parsed) return [];
            [z, x, y] = parsed;
        }
        const ordered = [];
        const push = (u) => {
            if (typeof u === "string" && u.length > 0 && !ordered.includes(u)) ordered.push(u);
        };
        const ts = resolveRasterTileUrl(tileServerUrl.value || DEFAULT_OSM_RASTER);
        for (const u of expandRasterTileUrlTemplates(ts, z, x, y)) push(u);
        return ordered;
    }

    async function tryApplyCachedRasterTilesOnly(tile, src) {
        if (!cachingEnabled.value) return false;
        const coord = typeof tile.getTileCoord === "function" ? tile.getTileCoord() : null;
        const urls = offlineCachedRasterOnlyLookupUrls(coord, src);
        for (const key of urls) {
            try {
                const cached = await TileCache.getTile(key);
                if (cached) {
                    await fastApplyBlobToTile(tile, cached);
                    return true;
                }
            } catch {
                /* ignore */
            }
        }
        return false;
    }

    function getOfflineRasterCacheOnlySource() {
        const zoom = offlineMbtilesZoomRange();
        const source = new XYZ({
            url: OFFLINE_MB_TILES_URL,
            minZoom: zoom.minZoom,
            maxZoom: zoom.maxZoom,
            crossOrigin: "anonymous",
            transition: 0,
            cacheSize: 2048,
        });
        source.setTileLoadFunction(async (tile, src) => {
            if (await tryApplyCachedRasterTilesOnly(tile, src)) return;
            await applyRasterPlaceholderTile(tile, "dark");
        });
        return source;
    }

    function getOfflineMbtilesTopSource() {
        const zoom = offlineMbtilesZoomRange();
        const source = new XYZ({
            url: OFFLINE_MB_TILES_URL,
            minZoom: zoom.minZoom,
            maxZoom: zoom.maxZoom,
            crossOrigin: "anonymous",
            transition: 0,
            cacheSize: 2048,
        });
        source.setTileLoadFunction(async (tile, src) => {
            const result = await fetchTileBlobWithRetry(src, { credentials: "omit" }, {});
            if (result.ok) {
                await fastApplyBlobToTile(tile, result.blob);
                return;
            }
            await applyRasterPlaceholderTile(tile, "transparent");
        });
        return source;
    }

    async function tryApplyCachedTileForOfflineView(tile, src) {
        if (!cachingEnabled.value) return false;
        const coord = typeof tile.getTileCoord === "function" ? tile.getTileCoord() : null;
        const urls = offlineTileCacheLookupUrls(coord, src);
        for (const key of urls) {
            try {
                const cached = await TileCache.getTile(key);
                if (cached) {
                    await fastApplyBlobToTile(tile, cached);
                    return true;
                }
            } catch {
                /* ignore */
            }
        }
        return false;
    }

    function getTileSource() {
        const isOffline = offlineEnabled.value;
        const customTileUrl = tileServerUrl.value || PLANET_PM_TILES_URL;
        const isCustomLocal = isLocalUrl(customTileUrl);
        const isDefaultOnline = isDefaultOnlineUrl(customTileUrl);

        let tileUrl;
        if (isOffline) {
            // If it's a known online URL, force offline tiles from MBTiles
            if (isDefaultOnline) {
                tileUrl = OFFLINE_MB_TILES_URL;
            } else if (isCustomLocal) {
                // It's a local/mesh URL, allow it
                tileUrl = customTileUrl;
            } else if (!isKnownDefaultBasemapUrl(customTileUrl)) {
                // It's a custom URL that isn't a known online one,
                // assume it might be a local mesh server with a domain.
                tileUrl = customTileUrl;
            } else {
                tileUrl = OFFLINE_MB_TILES_URL;
            }
        } else {
            tileUrl = resolveRasterTileUrl(customTileUrl);
        }

        if (isTileJsonUrl(tileUrl)) {
            // TileJSON: the document carries its own tiles templates,
            // attribution, and zoom range.
            return getTileJsonRasterSource(tileUrl, isOffline);
        }

        const xyzOptions = {
            url: tileUrl,
            crossOrigin: "anonymous",
            transition: 0,
            cacheSize: 2048,
        };
        if (!isOffline) {
            const attribution = attributionForTileUrl(tileUrl);
            if (attribution) {
                xyzOptions.attributions = attribution;
            }
        }
        if (isOffline && tileUrl === OFFLINE_MB_TILES_URL) {
            const zoom = offlineMbtilesZoomRange();
            xyzOptions.minZoom = zoom.minZoom;
            xyzOptions.maxZoom = zoom.maxZoom;
        }
        const source = new XYZ(xyzOptions);

        if (!isOffline && source && typeof source.on === "function") {
            source.on("tileloadend", () => {
                onOnlineRasterTileLoadedOk();
            });
        }
        wireRasterTileLoading(source, isOffline);
        return source;
    }

    function isTileJsonUrl(url) {
        if (typeof url !== "string") {
            return false;
        }
        const path = url.split(/[?#]/, 1)[0].toLowerCase();
        return path.endsWith(".json");
    }

    function getTileJsonRasterSource(tileUrl, isOffline) {
        const source = new ResolvedTileJSON({
            url: resolveRasterTileUrl(tileUrl),
            crossOrigin: "anonymous",
            transition: 0,
            cacheSize: 2048,
        });
        if (!isOffline) {
            source.on("tileloadend", () => {
                onOnlineRasterTileLoadedOk();
            });
            // A bad doc (404, malformed JSON, missing tiles) lands here
            // with no tile requests, so failover would never kick in.
            // Source.setState("error") emits "change", not "error".
            source.on("change", () => {
                if (source.getState() === "error") {
                    onOnlineRasterTileLoadFailure();
                }
            });
        }
        wireRasterTileLoading(source, isOffline);
        return source;
    }

    function wireRasterTileLoading(source, isOffline) {
        if (isOffline) {
            source.setTileLoadFunction(async (tile, src) => {
                // Cached tiles first: offline view should render instantly
                // from whatever was cached instead of waiting on a fetch.
                if (await tryApplyCachedTileForOfflineView(tile, src)) return;
                const result = await fetchTileBlobWithRetry(src, { credentials: "omit" }, {});
                if (result.ok) {
                    await fastApplyBlobToTile(tile, result.blob);
                    return;
                }
                await applyRasterPlaceholderTile(tile, "dark");
            });
        } else {
            source.setTileLoadFunction(async (tile, src) => {
                if (cachingEnabled.value) {
                    try {
                        const cached = await TileCache.getTile(src);
                        if (cached) {
                            await fastApplyBlobToTile(tile, cached);
                            return;
                        }
                    } catch {
                        /* ignore */
                    }
                }

                const result = await fetchTileBlobWithRetry(src, { credentials: "omit" }, {});
                if (result.ok) {
                    await fastApplyBlobToTile(tile, result.blob);
                    if (cachingEnabled.value) {
                        queueMicrotask(() => {
                            TileCache.setTile(src, result.blob).catch(() => {});
                        });
                    }
                    return;
                }
                await applyRasterPlaceholderTile(tile, "dark");
                onOnlineRasterTileLoadFailure();
            });
        }
    }

    function onOnlineRasterTileLoadedOk() {
        tileErrorCount.value = Math.max(0, tileErrorCount.value - 4);
        if (tileErrorCount.value === 0) {
            tileProvidersAttempted.value = [];
        }
    }

    function onOnlineRasterTileLoadFailure() {
        if (offlineEnabled.value || tileFailoverInProgress.value) {
            return;
        }
        tileErrorCount.value++;
        if (tileErrorCount.value > 10) {
            tileErrorCount.value = 0;
            tryTileProviderFailoverOrOffline();
        }
    }

    async function tryTileProviderFailoverOrOffline() {
        if (offlineEnabled.value || tileFailoverInProgress.value) {
            return;
        }
        const currentId = detectRasterTileProviderId(tileServerUrl.value);
        const nextId = nextRasterTileProviderId(currentId, tileProvidersAttempted.value);
        if (nextId) {
            tileFailoverInProgress.value = true;
            if (currentId) {
                tileProvidersAttempted.value.push(currentId);
            }
            dismissTileConnectivityBanner();
            const label = tileProviderLabel(nextId);
            ToastUtils.info(t("map.tile_failover_trying", { provider: label }));
            await setTileServer(nextId);
            tileFailoverInProgress.value = false;
            return;
        }
        if (hasOfflineMap.value) {
            ToastUtils.info(t("map.tile_failover_offline"));
            await switchToOfflineFromTileBanner();
            return;
        }
        showTileConnectivityBanner.value = true;
        if (tileConnectivityBannerTimer.value) {
            clearTimeout(tileConnectivityBannerTimer.value);
        }
        tileConnectivityBannerTimer.value = setTimeout(() => {
            showTileConnectivityBanner.value = false;
            tileConnectivityBannerTimer.value = null;
        }, 45000);
    }

    function tileProviderLabel(providerId) {
        const labels = {
            openfreemap: "OpenFreeMap",
            osm: "OSM",
            "carto-dark": "Carto Dark",
            "carto-voyager": "Carto Voyager",
            "carto-light": "Carto Light",
        };
        return labels[providerId] || providerId;
    }

    function assignForcedBasemapRenderer(mode) {
        _forcedBasemapRenderer = mode;
    }

    return {
        buildBaseMapLayer,
        fastApplyBlobToTile,
        applyRasterPlaceholderTile,
        parseZxyFromTileUrl,
        expandRasterTileUrlTemplates,
        offlineTileCacheLookupUrls,
        offlineCachedRasterOnlyLookupUrls,
        tryApplyCachedRasterTilesOnly,
        getOfflineRasterCacheOnlySource,
        getOfflineMbtilesTopSource,
        tryApplyCachedTileForOfflineView,
        getTileSource,
        isTileJsonUrl,
        getTileJsonRasterSource,
        wireRasterTileLoading,
        onOnlineRasterTileLoadedOk,
        onOnlineRasterTileLoadFailure,
        tryTileProviderFailoverOrOffline,
        tileProviderLabel,
        assignForcedBasemapRenderer,
    };
}
