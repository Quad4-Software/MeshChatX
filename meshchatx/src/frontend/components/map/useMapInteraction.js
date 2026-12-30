// SPDX-License-Identifier: 0BSD

import { nextTick } from "vue";

import "ol/ol.css";
import "../../js/mapVectorWebFonts.js";

import { setBasemapRendererSetting } from "../../js/mapRenderCapability.js";

import { fromLonLat, toLonLat, transformExtent } from "ol/proj";

import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import TileCache from "../../js/TileCache";

import { TILE_PROVIDER_URLS, PLANET_PM_TILES_URL } from "../../js/mapTileProviders.js";
import { DEFAULT_GEOCODER_BASE_URL } from "../../js/mapTileNetwork";

import { apiPath, STORAGE_KEYS } from "../../js/constants";

import { confirmInternetAccess } from "../../js/internetAccessConfirm.js";

import { useMapInteractionSearch } from "./useMapInteractionSearch.js";

export function useMapInteraction(options = {}) {
    const {
        arrowPath,
        arrowStyle,
        arrowSvgHeight,
        arrowSvgWidth,
        basemapRenderer,
        buildBaseMapLayer,
        cachingEnabled,
        config,
        exportId,
        exportInterval,
        exportMaxZoom,
        exportMinZoom,
        exportStatus,
        exportTileLimitExceeded,
        getOnboardingAnchorEl,
        hasOfflineMap,
        isExportMode,
        isExporting,
        isUploading,
        loadMBTilesList,
        map,
        metadata,
        nominatimApiUrl,
        offlineEnabled,
        saveMapState,
        searchError,
        searchTimeout,
        selectedBbox,
        setActiveMBTiles,
        showOnboardingTooltip,
        showTileConnectivityBanner,
        stopBearingMode,
        t,
        tileConnectivityBannerTimer,
        tileErrorCount,
        tileProvidersAttempted,
        tileServerUrl,
        tooltipElement,
        tooltipStyle,
        sharedPmtilesState,
        isLocalUrl,
        isDefaultOnlineUrl,
        isKnownDefaultBasemapUrl,
        checkApiConnection,
    } = options;

    let lastSavedTileServerUrl = tileServerUrl.value;

    function previousTileServerUrl() {
        return config.value?.map_tile_server_url || lastSavedTileServerUrl || PLANET_PM_TILES_URL;
    }

    function dismissTileConnectivityBanner() {
        showTileConnectivityBanner.value = false;
        if (tileConnectivityBannerTimer.value) {
            clearTimeout(tileConnectivityBannerTimer.value);
            tileConnectivityBannerTimer.value = null;
        }
    }

    function refreshBaseMapTileSources() {
        if (!map.value) return;
        const base = map.value.getLayers().item(0);
        if (!base) return;
        const walk = (layer) => {
            const s = layer.getSource && layer.getSource();
            if (s && typeof s.refresh === "function") {
                s.refresh();
            }
            const inner = layer.getLayers && layer.getLayers();
            if (inner && typeof inner.forEach === "function") {
                inner.forEach(walk);
            }
        };
        walk(base);
    }

    function retryMapTiles() {
        tileErrorCount.value = 0;
        dismissTileConnectivityBanner();
        refreshBaseMapTileSources();
    }

    async function switchToOfflineFromTileBanner() {
        dismissTileConnectivityBanner();
        await toggleOffline(true);
    }

    async function checkOfflineMap() {
        try {
            const response = await window.api.get(apiPath("/map/offline"));
            if (response.data && response.data.loaded !== false && Object.keys(response.data).length > 0) {
                metadata.value = response.data;
                hasOfflineMap.value = true;

                if (offlineEnabled.value) {
                    await updateMapSource();
                }
            } else {
                hasOfflineMap.value = false;
                metadata.value = null;
                if (offlineEnabled.value) {
                    await updateMapSource();
                }
            }
        } catch {
            hasOfflineMap.value = false;
            metadata.value = null;
            if (offlineEnabled.value) {
                await updateMapSource();
            }
        }
    }

    async function updateMapSource() {
        if (!map.value) return;
        try {
            // Build the replacement while the old base layer stays visible so
            // toggling online/offline does not flash an empty canvas.
            const newBaseLayer = await buildBaseMapLayer();
            if (!map.value) return;
            if (sharedPmtilesState._offlinePmtilesHeader && !sharedPmtilesState._offlineBoundsFitted) {
                sharedPmtilesState._offlineBoundsFitted = true;
                const h = sharedPmtilesState._offlinePmtilesHeader;
                if (h.minLon < h.maxLon && h.minLat < h.maxLat) {
                    const ext = transformExtent([h.minLon, h.minLat, h.maxLon, h.maxLat], "EPSG:4326", "EPSG:3857");
                    map.value.getView().fit(ext, { padding: [24, 24, 24, 24], duration: 250 });
                }
            }
            const layers = map.value.getLayers();
            const arr = typeof layers.getArray === "function" ? layers.getArray() : layers;
            const oldBaseLayer = arr?.[0];
            if (typeof layers.insertAt === "function") {
                layers.insertAt(0, newBaseLayer);
            } else if (Array.isArray(arr)) {
                arr.unshift(newBaseLayer);
            }
            if (oldBaseLayer && oldBaseLayer !== newBaseLayer) {
                if (typeof layers.remove === "function") {
                    layers.remove(oldBaseLayer);
                } else if (Array.isArray(arr)) {
                    const idx = arr.indexOf(oldBaseLayer);
                    if (idx > 0) arr.splice(idx, 1);
                }
            }
        } catch (e) {
            console.warn("updateMapSource failed", e);
        }
    }

    async function toggleOffline(enabled) {
        if (!enabled) {
            const targetTileUrl = tileServerUrl.value || PLANET_PM_TILES_URL;
            const confirmed = await confirmInternetAccess({
                t,
                action: t("internet_confirm.action_map_online"),
                url: targetTileUrl,
            });
            if (!confirmed) {
                return;
            }
        }

        tileErrorCount.value = 0;
        dismissTileConnectivityBanner();

        if (enabled) {
            const defaultNominatimUrl = DEFAULT_GEOCODER_BASE_URL;

            const isCustomTileLocal = isLocalUrl(tileServerUrl.value);
            const isDefaultTileOnline = isDefaultOnlineUrl(tileServerUrl.value);
            const hasCustomTile = tileServerUrl.value && !isKnownDefaultBasemapUrl(tileServerUrl.value);

            const isCustomNominatimLocal = isLocalUrl(nominatimApiUrl.value);
            const isDefaultNominatimOnline = isDefaultOnlineUrl(nominatimApiUrl.value);
            const hasCustomNominatim = nominatimApiUrl.value && nominatimApiUrl.value !== defaultNominatimUrl;

            if (hasCustomTile && !isCustomTileLocal && !isDefaultTileOnline) {
                const isAccessible = await checkApiConnection(tileServerUrl.value);
                if (!isAccessible) {
                    ToastUtils.error(t("map.custom_tile_server_unavailable"));
                    return;
                }
            }

            if (hasCustomNominatim && !isCustomNominatimLocal && !isDefaultNominatimOnline) {
                const isAccessible = await checkApiConnection(nominatimApiUrl.value);
                if (!isAccessible) {
                    ToastUtils.error(t("map.custom_nominatim_unavailable"));
                    return;
                }
            }
        }

        offlineEnabled.value = enabled;
        try {
            localStorage.setItem(STORAGE_KEYS.MAP_OFFLINE_MODE, enabled ? "1" : "0");
        } catch {
            /* ignore */
        }
        if (enabled) {
            isExportMode.value = false;
            clearSearch();
        }
        await updateMapSource();
        await saveMapState();

        // Persist setting
        try {
            await window.api.patch(apiPath("/config"), {
                map_offline_enabled: enabled,
            });
        } catch (e) {
            console.error("Failed to save offline setting", e);
        }
    }

    async function toggleCaching(enabled) {
        cachingEnabled.value = enabled;
        tileErrorCount.value = 0;
        dismissTileConnectivityBanner();
        try {
            await window.api.patch(apiPath("/config"), {
                map_tile_cache_enabled: enabled,
            });
            await updateMapSource();
        } catch (e) {
            console.error("Failed to save caching setting", e);
        }
    }

    function toggleExportMode() {
        isExportMode.value = !isExportMode.value;
        if (isExportMode.value) {
            stopBearingMode();
        }
        if (!isExportMode.value) {
            selectedBbox.value = null;
        }
    }

    function cancelExport() {
        selectedBbox.value = null;
        isExportMode.value = false;
    }

    async function cancelActiveExport() {
        if (!exportId.value) {
            exportStatus.value = null;
            return;
        }
        try {
            await window.api.delete(apiPath(`/map/export/${exportId.value}`));
            exportStatus.value = null;
            exportId.value = null;
            ToastUtils.success(t("map.export_cancelled"));
        } catch {
            ToastUtils.error(t("map.failed_cancel_export"));
        }
    }

    async function startExport() {
        if (!selectedBbox.value || exportTileLimitExceeded.value) return;
        const confirmed = await confirmInternetAccess({
            t,
            action: t("internet_confirm.action_map_export"),
            url: tileServerUrl.value || PLANET_PM_TILES_URL,
        });
        if (!confirmed) {
            return;
        }
        isExporting.value = true;
        try {
            const response = await window.api.post(apiPath("/map/export"), {
                bbox: selectedBbox.value,
                min_zoom: exportMinZoom.value,
                max_zoom: exportMaxZoom.value,
                name: `Map Export ${new Date().toLocaleString()}`,
            });
            exportId.value = response.data.export_id;
            isExportMode.value = false;
            selectedBbox.value = null;
            pollExportStatus();
        } catch (e) {
            const msg = e.response?.data?.error || t("map.failed_start_export");
            ToastUtils.error(msg);
            isExporting.value = false;
        }
    }

    function pollExportStatus() {
        if (exportInterval.value) clearInterval(exportInterval.value);
        exportInterval.value = setInterval(async () => {
            try {
                const response = await window.api.get(apiPath(`/map/export/${exportId.value}`));
                exportStatus.value = response.data;
                if (exportStatus.value.status === "completed" || exportStatus.value.status === "failed") {
                    clearInterval(exportInterval.value);
                    isExporting.value = false;
                    if (exportStatus.value.status === "completed") {
                        await loadMBTilesList();
                        const exportedName =
                            exportStatus.value.filename ||
                            (exportStatus.value.file_path
                                ? String(exportStatus.value.file_path).split(/[/\\]/).pop()
                                : exportId.value
                                  ? `export_${exportId.value}.mbtiles`
                                  : null);
                        if (exportedName) {
                            const useIt = await DialogUtils.confirm(t("map.export_set_active_confirm"));
                            if (useIt) {
                                await setActiveMBTiles(exportedName);
                            }
                        }
                    }
                }
            } catch {
                clearInterval(exportInterval.value);
                isExporting.value = false;
            }
        }, 2000);
    }

    function lonToTileMin(lon, zoom) {
        const n = 2 ** zoom;
        let x = Math.floor(((lon + 180) / 360) * n);
        x = ((x % n) + n) % n;
        return x;
    }

    function lonToTileMax(lon, zoom) {
        const n = 2 ** zoom;
        let x = Math.floor(((lon + 180 - 1e-9) / 360) * n);
        return Math.max(0, Math.min(n - 1, x));
    }

    function latToTile(lat, zoom) {
        const n = 2 ** zoom;
        const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
        let y = Math.floor(
            ((1 - Math.log(Math.tan((clamped * Math.PI) / 180) + 1 / Math.cos((clamped * Math.PI) / 180)) / Math.PI) /
                2) *
                n
        );
        return Math.max(0, Math.min(n - 1, y));
    }

    async function onFileSelected(event) {
        const file = event.target.files[0];
        if (!file) return;

        await uploadMbtilesFile(file);
        event.target.value = "";
    }

    function isMbtilesFile(file) {
        const name = (file?.name || "").toLowerCase();
        return Boolean(name.endsWith(".mbtiles") || name.endsWith(".pmtiles"));
    }

    async function uploadMbtilesFile(file) {
        if (!isMbtilesFile(file)) {
            ToastUtils.error(t("map.invalid_map_file"));
            return false;
        }

        isUploading.value = true;
        const formData = new FormData();
        formData.append("file", file, file.name);

        try {
            const response = await window.api.post(apiPath("/map/offline"), formData);

            metadata.value = response.data.metadata;
            hasOfflineMap.value = true;
            offlineEnabled.value = true;
            try {
                localStorage.setItem(STORAGE_KEYS.MAP_OFFLINE_MODE, "1");
            } catch {
                /* ignore */
            }
            await loadMBTilesList();
            await checkOfflineMap();
            await updateMapSource();
            ToastUtils.success(t("map.upload_success"));

            if (metadata.value.bounds) {
                const bounds = metadata.value.bounds.split(",").map(parseFloat);
                if (bounds.length === 4) {
                    const extent = [...fromLonLat([bounds[0], bounds[1]]), ...fromLonLat([bounds[2], bounds[3]])];
                    map.value.getView().fit(extent, { padding: [20, 20, 20, 20] });
                }
            }
            return true;
        } catch (e) {
            const error = e.response?.data?.error || e.message;
            ToastUtils.error(t("map.upload_failed") + ": " + error);
            return false;
        } finally {
            isUploading.value = false;
        }
    }

    async function setAsDefaultView() {
        if (!map.value) return;
        const view = map.value.getView();
        const center = toLonLat(view.getCenter());
        const zoom = Math.round(view.getZoom());

        try {
            await window.api.patch(apiPath("/config"), {
                map_default_lat: center[1],
                map_default_lon: center[0],
                map_default_zoom: zoom,
            });
            ToastUtils.success(t("map.view_saved"));
        } catch {
            ToastUtils.error(t("map.failed_save_view"));
        }
    }

    async function clearCache() {
        try {
            await TileCache.clear();
            dismissTileConnectivityBanner();
            ToastUtils.success(t("map.cache_cleared"));
        } catch {
            ToastUtils.error(t("map.failed_clear_cache"));
        }
    }

    async function saveTileServerUrl() {
        const previousUrl = previousTileServerUrl();
        const candidateUrl = tileServerUrl.value || PLANET_PM_TILES_URL;
        if (!offlineEnabled.value && candidateUrl !== previousUrl) {
            const confirmed = await confirmInternetAccess({
                t,
                action: t("internet_confirm.action_map_tile_server"),
                url: candidateUrl,
            });
            if (!confirmed) {
                tileServerUrl.value = previousUrl;
                return;
            }
        }
        try {
            await window.api.patch(apiPath("/config"), {
                map_tile_server_url: tileServerUrl.value,
            });
            lastSavedTileServerUrl = tileServerUrl.value;
            if (config.value) {
                config.value.map_tile_server_url = tileServerUrl.value;
            }
            dismissTileConnectivityBanner();
            await updateMapSource();
            ToastUtils.success(t("map.tile_server_saved"));
            await saveMapState();
        } catch {
            ToastUtils.error(t("map.failed_save_tile_server"));
        }
    }

    async function setBasemapRenderer(mode) {
        if (basemapRenderer.value === mode) return;
        basemapRenderer.value = setBasemapRendererSetting(mode);
        await updateMapSource();
    }

    async function setTileServer(type) {
        tileErrorCount.value = 0;
        tileProvidersAttempted.value = [];
        dismissTileConnectivityBanner();
        const url = TILE_PROVIDER_URLS[type];
        if (url) {
            tileServerUrl.value = url;
        }
        await saveTileServerUrl();
    }

    async function saveNominatimApiUrl() {
        try {
            await window.api.patch(apiPath("/config"), {
                map_nominatim_api_url: nominatimApiUrl.value,
            });
            ToastUtils.success(t("map.nominatim_api_saved"));
        } catch {
            ToastUtils.error(t("map.failed_save_nominatim"));
        }
    }

    function checkOnboardingTooltip() {
        const hasSeenOnboarding = localStorage.getItem(STORAGE_KEYS.MAP_ONBOARDING_SEEN);
        if (!hasSeenOnboarding && !offlineEnabled.value) {
            nextTick(() => {
                showOnboardingTooltip.value = true;
                positionOnboardingTooltip();
            });
        }
    }

    function positionOnboardingTooltip() {
        nextTick(() => {
            const anchorButton = getOnboardingAnchorEl();
            if (!anchorButton || !tooltipElement.value) return;

            const tooltip = tooltipElement.value;
            const buttonRect = anchorButton.getBoundingClientRect();
            const tooltipRect = tooltip.getBoundingClientRect();

            const isMobile = window.innerWidth < 640;
            let tooltipLeft, tooltipTop;
            let tooltipAboveButton = false;

            if (isMobile) {
                tooltipLeft = window.innerWidth / 2 - tooltipRect.width / 2;
                tooltipTop = buttonRect.top - tooltipRect.height - 20;
                tooltipAboveButton = true;
                if (tooltipTop < 10) {
                    tooltipTop = buttonRect.bottom + 20;
                    tooltipAboveButton = false;
                }
            } else {
                // below the toolbar button, right edge aligned with the button
                tooltipTop = buttonRect.bottom + 16;
                tooltipLeft = buttonRect.right - tooltipRect.width;
            }

            if (tooltipTop < 10) tooltipTop = 10;
            if (tooltipLeft < 10) tooltipLeft = 10;
            if (tooltipLeft + tooltipRect.width > window.innerWidth - 10) {
                tooltipLeft = window.innerWidth - tooltipRect.width - 10;
            }

            tooltipStyle.value = {
                left: `${tooltipLeft}px`,
                top: `${tooltipTop}px`,
            };

            const buttonCenterX = buttonRect.left + buttonRect.width / 2;
            const buttonCenterY = buttonRect.top + buttonRect.height / 2;
            const tooltipCenterX = tooltipLeft + tooltipRect.width / 2;

            const arrowStartX = isMobile ? tooltipCenterX : buttonCenterX;
            const arrowStartY = isMobile
                ? tooltipAboveButton
                    ? tooltipTop + tooltipRect.height
                    : tooltipTop
                : tooltipTop;

            const arrowEndX = isMobile ? buttonRect.left + buttonRect.width * 0.25 : buttonCenterX;
            const arrowEndY = isMobile ? buttonCenterY : buttonRect.bottom;

            const minX = Math.min(arrowStartX, arrowEndX) - 20;
            const maxX = Math.max(arrowStartX, arrowEndX) + 20;
            const minY = Math.min(arrowStartY, arrowEndY) - 20;
            const maxY = Math.max(arrowStartY, arrowEndY) + 20;

            arrowSvgWidth.value = maxX - minX;
            arrowSvgHeight.value = maxY - minY;

            const adjustedStartX = arrowStartX - minX;
            const adjustedStartY = arrowStartY - minY;
            const adjustedEndX = arrowEndX - minX;
            const adjustedEndY = arrowEndY - minY;

            const controlX1 = adjustedStartX + (adjustedEndX - adjustedStartX) * 0.5;
            const controlY1 = adjustedStartY + (adjustedEndY - adjustedStartY) * 0.3;
            const controlX2 = adjustedStartX + (adjustedEndX - adjustedStartX) * 0.7;
            const controlY2 = adjustedStartY + (adjustedEndY - adjustedStartY) * 0.7;

            arrowPath.value = `M ${adjustedStartX} ${adjustedStartY} C ${controlX1} ${controlY1}, ${controlX2} ${controlY2}, ${adjustedEndX} ${adjustedEndY}`;

            arrowStyle.value = {
                left: `${minX}px`,
                top: `${minY}px`,
            };
        });
    }

    function dismissOnboardingTooltip() {
        showOnboardingTooltip.value = false;
        localStorage.setItem(STORAGE_KEYS.MAP_ONBOARDING_SEEN, "true");
    }

    function onSearchInput() {
        searchError.value = null;
        if (searchTimeout.value) {
            clearTimeout(searchTimeout.value);
        }
    }

    const searchApi = useMapInteractionSearch(options);
    const { clearSearch } = searchApi;

    return {
        ...searchApi,
        dismissTileConnectivityBanner,
        refreshBaseMapTileSources,
        retryMapTiles,
        switchToOfflineFromTileBanner,
        checkOfflineMap,
        updateMapSource,
        toggleOffline,
        toggleCaching,
        toggleExportMode,
        cancelExport,
        cancelActiveExport,
        startExport,
        pollExportStatus,
        lonToTileMin,
        lonToTileMax,
        latToTile,
        onFileSelected,
        isMbtilesFile,
        uploadMbtilesFile,
        setAsDefaultView,
        clearCache,
        saveTileServerUrl,
        setBasemapRenderer,
        setTileServer,
        saveNominatimApiUrl,
        checkOnboardingTooltip,
        positionOnboardingTooltip,
        dismissOnboardingTooltip,
        onSearchInput,
    };
}
