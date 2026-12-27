// SPDX-License-Identifier: 0BSD

import { getCurrentInstance, onBeforeUnmount, onMounted } from "vue";
import TileCache from "../../js/TileCache";
import GlobalEmitter from "../../js/GlobalEmitter";
import { EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { normalizeCoordinateFormat } from "../../js/mapGeoCoords.js";
import { documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import { unregisterMapProvider } from "../../js/plugins/pluginMapBridge.js";

export function useMapPageLifecycle(options) {
    const {
        setExposedSetupState,
        getOnConfigUpdatedExternally,
        setOnConfigUpdatedExternally,
        getConfig,
        refreshGeoWasmEpoch,
        mapStateKey,
        currentCenter,
        currentZoom,
        offlineEnabled,
        telemetryList,
        setPersistedDrawingsSlot,
        bootMap,
        checkOfflineMap,
        loadMBTilesList,
        fetchPeers,
        fetchTelemetryMarkers,
        getRoute,
        mapDiscoveredNodes,
        onLxmfTelemetry,
        announceListenEnabled,
        config,
        coordinateFormat,
        applyMapViewFromRoute,
        attachMapMoveEndListener,
        syncMapOnboardingTooltipDomRefs,
        checkOnboardingTooltip,
        checkScreenSize,
        onDeleteKey,
        startTelemetryReloadInterval,
        onWebsocketReconnected,
        flushPendingMapStateSave,
        clearTelemetryReloadInterval,
        shouldPollTelemetry,
        setMapUnmounted,
        map,
        onContextMenu,
        handleGlobalClick,
        disposeMapTilesTimers,
        exportInterval,
        searchTimeout,
        tileConnectivityBannerTimer,
        disposeMapInteractionPointers,
        settingsPanelDrag,
        clearPluginMapProviderRegistration,
        settingsPanel,
        remoteOverlayLayers,
        removeRemoteOverlayLayer,
        syncMapNorthIndicatorFromViewRotation,
    } = options;

    let _onPageHideFlush = null;
    let _onVisibilityFlush = null;
    let _mapVis = { hidden: false };
    let _mapResume = { last: null };
    let _onTelemetryVisibility = null;

    onMounted(async () => {
        setExposedSetupState(getCurrentInstance()?.setupState ?? null);

        await getConfig();
        await refreshGeoWasmEpoch();

        // Load persisted map state
        try {
            const savedState = await TileCache.getMapState(mapStateKey.value);
            if (savedState) {
                currentCenter.value = savedState.center || [0, 0];
                currentZoom.value = savedState.zoom || 2;
                if (savedState.offlineEnabled !== undefined) offlineEnabled.value = savedState.offlineEnabled;
                // Tile URL comes from identity config (defaults to OSM). Do not let a stale
                // TileCache map-state override the configured basemap.
                if (savedState.telemetry) telemetryList.value = savedState.telemetry;

                // Temporarily store drawings to restore after map/source init
                setPersistedDrawingsSlot(savedState.drawings);
            }
        } catch (e) {
            console.warn("Failed to load map state from cache", e);
        }
        try {
            const lo = localStorage.getItem(STORAGE_KEYS.MAP_OFFLINE_MODE);
            if (lo === "1") offlineEnabled.value = true;
            else if (lo === "0") offlineEnabled.value = false;
        } catch {
            /* ignore */
        }

        await bootMap();

        await checkOfflineMap();
        await loadMBTilesList();

        await fetchPeers();
        await fetchTelemetryMarkers();

        // Handle view modes
        if (getRoute().query.view === "discovered") {
            await mapDiscoveredNodes();
        }

        // Listen for websocket messages
        onWsEvent(WS_EVENTS.LXMF_TELEMETRY, onLxmfTelemetry);

        setOnConfigUpdatedExternally((cfg) => {
            if (!cfg || typeof cfg !== "object") {
                return;
            }
            if (Object.prototype.hasOwnProperty.call(cfg, "announce_store_map_data")) {
                announceListenEnabled.value = Boolean(cfg.announce_store_map_data);
                if (config.value) {
                    config.value.announce_store_map_data = cfg.announce_store_map_data;
                }
            }
            if (Object.prototype.hasOwnProperty.call(cfg, "map_coordinate_format")) {
                const fmt = normalizeCoordinateFormat(cfg.map_coordinate_format);
                coordinateFormat.value = fmt;
                if (config.value) {
                    config.value.map_coordinate_format = fmt;
                }
                if (fmt !== "wgs84") {
                    refreshGeoWasmEpoch();
                }
            }
        });
        GlobalEmitter.on(EMITTER_EVENTS.CONFIG_UPDATED, getOnConfigUpdatedExternally());

        applyMapViewFromRoute();

        attachMapMoveEndListener();

        // Check if onboarding tooltip should be shown
        syncMapOnboardingTooltipDomRefs();
        checkOnboardingTooltip();

        // Check screen size for mobile
        checkScreenSize();
        window.addEventListener("resize", checkScreenSize);

        document.addEventListener("keydown", onDeleteKey);

        startTelemetryReloadInterval();
        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);

        // Flush pending debounced map state when the page is hidden or killed so the
        // last view survives an app restart (beforeUnmount never runs on process kill).
        _onPageHideFlush = () => flushPendingMapStateSave();
        _onVisibilityFlush = () => {
            if (document.visibilityState === "hidden") flushPendingMapStateSave();
        };
        _mapVis = { hidden: documentIsHidden() };
        _mapResume = { last: null };
        _onTelemetryVisibility = () => {
            const edge = noteVisibilityEdge(_mapVis, documentIsHidden());
            if (!edge.changed) {
                return;
            }
            if (edge.becameHidden) {
                clearTelemetryReloadInterval();
                return;
            }
            startTelemetryReloadInterval();
            if (shouldPollTelemetry() && takeVisibleResume(_mapResume)) {
                fetchTelemetryMarkers();
            }
        };
        window.addEventListener("pagehide", _onPageHideFlush);
        document.addEventListener("visibilitychange", _onVisibilityFlush);
        document.addEventListener("visibilitychange", _onTelemetryVisibility);
    });

    onBeforeUnmount(() => {
        setMapUnmounted();
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
        if (map.value && map.value.getViewport()) {
            map.value.getViewport().removeEventListener("contextmenu", onContextMenu);
        }
        if (getOnConfigUpdatedExternally()) {
            GlobalEmitter.off(EMITTER_EVENTS.CONFIG_UPDATED, getOnConfigUpdatedExternally());
        }
        document.removeEventListener("click", handleGlobalClick);
        window.removeEventListener("pagehide", _onPageHideFlush);
        document.removeEventListener("visibilitychange", _onVisibilityFlush);
        if (_onTelemetryVisibility) {
            document.removeEventListener("visibilitychange", _onTelemetryVisibility);
            _onTelemetryVisibility = null;
        }
        disposeMapTilesTimers();
        if (exportInterval.value) clearInterval(exportInterval.value);
        if (searchTimeout.value) clearTimeout(searchTimeout.value);
        if (tileConnectivityBannerTimer.value) {
            clearTimeout(tileConnectivityBannerTimer.value);
            tileConnectivityBannerTimer.value = null;
        }
        window.removeEventListener("resize", checkScreenSize);
        document.removeEventListener("keydown", onDeleteKey);
        offWsEvent(WS_EVENTS.LXMF_TELEMETRY, onLxmfTelemetry);
        disposeMapInteractionPointers();
        if (settingsPanelDrag.value?.rafId != null) {
            cancelAnimationFrame(settingsPanelDrag.value.rafId);
            settingsPanelDrag.value.rafId = null;
        }
        clearPluginMapProviderRegistration(unregisterMapProvider);
        const settingsEl = settingsPanel.value;
        if (settingsEl) {
            settingsEl.style.transform = "";
            settingsEl.style.willChange = "";
        }
        if (map.value) {
            for (const id of Object.keys(remoteOverlayLayers.value || {})) {
                removeRemoteOverlayLayer(id);
            }
            const v = map.value.getView();
            if (v && typeof v.un === "function") {
                v.un("change:rotation", syncMapNorthIndicatorFromViewRotation);
            }
            map.value.setTarget(null);
            map.value = null;
            if (window.__mcxMap) {
                delete window.__mcxMap;
            }
        }
    });
}
