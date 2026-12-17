// SPDX-License-Identifier: 0BSD

import { markRaw, nextTick } from "vue";
import { unByKey } from "ol/Observable";
import Draw from "ol/interaction/Draw";
import { LineString, Polygon, Circle } from "ol/geom";
import Point from "ol/geom/Point";
import { fromCircle } from "ol/geom/Polygon";
import Overlay from "ol/Overlay";
import { shared as olIconCache } from "ol/style/IconImageCache";
import { fromLonLat, toLonLat } from "ol/proj";
import DOMPurify from "dompurify";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import { STORAGE_KEYS, apiPath, EMITTER_EVENTS } from "../../js/constants";
import GlobalEmitter from "../../js/GlobalEmitter";
import { publishPatchedConfig } from "../../js/settings/settingsConfigService.js";
import {
    ensureGeoCoordsReady,
    formatCoordinate,
    parseCoordinateQuery,
    normalizeCoordinateFormat,
    isValidLatLon,
} from "../../js/mapGeoCoords.js";
import {
    buildGeocoderSearchUrl,
    buildGeocoderReverseUrl,
    parseGeocoderResponse,
    fetchJsonWithRetry,
    DEFAULT_GEOCODER_BASE_URL,
    NOMINATIM_FETCH_TIMEOUT_MS,
    NOMINATIM_FETCH_RETRIES,
    NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
} from "../../js/mapTileNetwork";
import {
    applyFeatureMetadataEdits,
    getDrawFeatureMetadataPayload,
    getFeatureAnchorCoordinate,
} from "../../js/mapExchange/metadataUtils.js";
import { computeSegmentMetrics, buildBearingOverlayHtml } from "../../js/mapGeodesy.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import * as lxmfApi from "../../js/api/lxmf.js";

const MAP_FEATURE_HIT_TOLERANCE = 15;

export function useMapInteractionSearch(options = {}) {
    const {
        announceListenBusy,
        announceListenEnabled,
        canEditSelectedDrawFeature,
        checkApiConnection,
        clearDrawings,
        config,
        contextMenuCoord,
        contextMenuCoordRows,
        contextMenuFeature,
        contextMenuPos,
        coordinateFormat,
        createMeasureTooltip,
        currentCenter,
        currentZoom,
        cursorCoords,
        displayCoords,
        draw,
        drawFeatureDescriptionSanitized,
        drawFeatureEditDescription,
        drawFeatureEditName,
        drawFeatureInfoEditing,
        drawFeatureInfoElement,
        drawFeatureInfoOverlay,
        drawFeatureInfoPayload,
        drawLayer,
        drawSource,
        drawType,
        editingFeature,
        emit,
        exposedSetupState,
        formatArea,
        formatLength,
        geoWasmEpoch,
        hoveredFeature,
        hoveredMarker,
        isBearingMode,
        isDefaultOnlineUrl,
        isDrawing,
        isLocalUrl,
        isMeasuring,
        isMobileScreen,
        isMobileSearchOpen,
        isSearchFocused,
        isSearching,
        isSettingsOpen,
        map,
        mapDrawingToolbar,
        mapViewOverlayRoot,
        measureTooltip,
        measureTooltipElement,
        measurementOverlays,
        modify,
        nominatimApiUrl,
        noteOverlay,
        noteText,
        offlineEnabled,
        openPingModalAt,
        peers,
        saveMapState,
        searchContainer,
        searchError,
        searchGeneration,
        searchQuery,
        searchResults,
        searchTimeout,
        remoteOverlayLayers,
        select,
        selectedFeature,
        selectedMarker,
        settingsPanel,
        settingsPanelDrag,
        settingsPanelHeader,
        settingsPanelPos,
        showContextMenu,
        showNoteModal,
        sketch,
        snap,
        stopBearingMode,
        stopDrawing,
        t,
        telemetryList,
        translate,
        updateBearingPointerUi,
    } = options;

    let _pointerMoveRaf = null;
    let _pendingPointerPixel = null;
    let _lastCursorCoordsAt = 0;
    let _drawListener = null;

    async function performSearch() {
        if (!searchQuery.value || isSearching.value) return;

        // Take the lock before any await so concurrent Enter/clicks cannot double-fetch.
        const query = String(searchQuery.value);
        const gen = ++searchGeneration.value;
        isSearchFocused.value = true;
        isSearching.value = true;
        searchError.value = null;
        searchResults.value = [];

        try {
            await ensureGeoCoordsReady();
            if (gen !== searchGeneration.value) return;

            const parsed = parseCoordinateQuery(query, {
                hasRef: true,
                refLat: currentCenter.value?.[1] || 0,
                refLon: currentCenter.value?.[0] || 0,
            });
            if (parsed.ok && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon)) {
                let label = parsed.kind || "coordinates";
                if (!offlineEnabled.value) {
                    const place = await lookupGeocoderReverse(parsed.lat, parsed.lon);
                    if (gen !== searchGeneration.value) return;
                    if (place) {
                        label = place;
                    }
                }
                (exposedSetupState?.selectSearchResult ?? selectSearchResult)({
                    display_name: label,
                    lat: parsed.lat,
                    lon: parsed.lon,
                    type: parsed.kind || "coords",
                });
                return;
            }

            const defaultNominatimUrl = DEFAULT_GEOCODER_BASE_URL;
            const isCustomLocal = isLocalUrl(nominatimApiUrl.value);
            const isDefaultOnline = isDefaultOnlineUrl(nominatimApiUrl.value);

            if (offlineEnabled.value) {
                if (isCustomLocal || (!isDefaultOnline && nominatimApiUrl.value !== defaultNominatimUrl)) {
                    const isAccessible = await checkApiConnection(nominatimApiUrl.value);
                    if (gen !== searchGeneration.value) return;
                    if (!isAccessible) {
                        searchError.value = t("map.search_offline_error");
                        return;
                    }
                } else {
                    searchError.value = t("map.search_offline_coord_hint");
                    return;
                }
            }

            const url = buildGeocoderSearchUrl(nominatimApiUrl.value, query, {
                limit: 8,
                lat: Number(currentCenter.value?.[1]),
                lon: Number(currentCenter.value?.[0]),
                zoom: currentZoom.value,
            });
            const result = await fetchJsonWithRetry(
                url,
                {},
                {
                    timeoutMs: NOMINATIM_FETCH_TIMEOUT_MS,
                    retries: NOMINATIM_FETCH_RETRIES,
                    retryBaseDelayMs: NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
                }
            );
            if (gen !== searchGeneration.value) return;

            if (!result.ok) {
                if (result.status === 503 || (result.error && result.error.name === "AbortError")) {
                    searchError.value = t("map.search_timeout_error");
                } else if (result.status) {
                    searchError.value = `${t("map.search_error")} (HTTP ${result.status})`;
                } else {
                    searchError.value = t("map.search_connection_error");
                }
                return;
            }

            const data = await result.response.json();
            if (gen !== searchGeneration.value) return;

            const places = parseGeocoderResponse(data);
            if (places.length > 0) {
                searchResults.value = places;
            } else {
                searchError.value = t("map.search_no_results");
            }
        } catch (e) {
            if (gen !== searchGeneration.value) return;
            console.error("Search error:", e);
            searchError.value = t("map.search_error") + ": " + (e.message || String(e));
        } finally {
            if (gen === searchGeneration.value) {
                isSearching.value = false;
            }
        }
    }

    async function lookupGeocoderReverse(lat, lon) {
        try {
            const url = buildGeocoderReverseUrl(nominatimApiUrl.value, lat, lon, 1);
            const result = await fetchJsonWithRetry(
                url,
                {},
                {
                    timeoutMs: NOMINATIM_FETCH_TIMEOUT_MS,
                    retries: NOMINATIM_FETCH_RETRIES,
                    retryBaseDelayMs: NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
                }
            );
            if (!result.ok) {
                return "";
            }
            const data = await result.response.json();
            return parseGeocoderResponse(data)[0]?.display_name || "";
        } catch {
            return "";
        }
    }

    function selectSearchResult(result) {
        if (!map.value) return;
        if (!isValidLatLon(result.lat, result.lon)) return;

        const view = map.value.getView();
        const center = fromLonLat([Number(result.lon), Number(result.lat)]);

        if (result.boundingbox && result.boundingbox.length === 4) {
            const [minLat, maxLat, minLon, maxLon] = result.boundingbox.map(parseFloat);
            if (isValidLatLon(minLat, minLon) && isValidLatLon(maxLat, maxLon)) {
                const extent = [...fromLonLat([minLon, minLat]), ...fromLonLat([maxLon, maxLat])];
                view.fit(extent, {
                    padding: [50, 50, 50, 50],
                    duration: 500,
                });
            } else {
                view.animate({
                    center: center,
                    zoom: Math.max(view.getZoom(), 15),
                    duration: 500,
                });
            }
        } else {
            view.animate({
                center: center,
                zoom: Math.max(view.getZoom(), 15),
                duration: 500,
            });
        }

        clearSearch();
        const label = (result.display_name || result.name || "").trim();
        if (label) {
            emit("update-title", label);
        }
    }

    function clearSearch() {
        searchQuery.value = "";
        searchResults.value = [];
        searchError.value = null;
        isSearchFocused.value = false;
        if (searchTimeout.value) {
            clearTimeout(searchTimeout.value);
            searchTimeout.value = null;
        }
    }

    function checkScreenSize() {
        isMobileScreen.value = window.innerWidth < 640;
        if (!isMobileScreen.value) {
            isMobileSearchOpen.value = false;
        }
        clampSettingsPanelIntoView();
    }

    function clampSettingsPanelIntoView() {
        if (!isSettingsOpen.value || !settingsPanelPos.value) {
            return;
        }
        const root = mapViewOverlayRoot.value;
        const panel = settingsPanel.value;
        if (!root || !panel) {
            return;
        }
        const margin = 6;
        const w = panel.offsetWidth;
        const h = panel.offsetHeight;
        const maxLeft = Math.max(margin, root.clientWidth - w - margin);
        const maxTop = Math.max(margin, root.clientHeight - h - margin);
        const left = Math.min(Math.max(settingsPanelPos.value.left, margin), maxLeft);
        const top = Math.min(Math.max(settingsPanelPos.value.top, margin), maxTop);
        if (left !== settingsPanelPos.value.left || top !== settingsPanelPos.value.top) {
            settingsPanelPos.value = { left, top };
        }
    }

    function onSettingsPanelPointerDown(e) {
        if (e.pointerType === "mouse" && e.button !== 0) {
            return;
        }
        if (e.target.closest("button")) {
            return;
        }
        const root = mapViewOverlayRoot.value;
        const panel = settingsPanel.value;
        const header = settingsPanelHeader.value;
        if (!root || !panel || !header) {
            return;
        }
        const rootRect = root.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();
        if (!settingsPanelPos.value) {
            settingsPanelPos.value = {
                left: panelRect.left - rootRect.left,
                top: panelRect.top - rootRect.top,
            };
        }
        header.setPointerCapture(e.pointerId);
        const anchorLeft = settingsPanelPos.value.left;
        const anchorTop = settingsPanelPos.value.top;
        settingsPanelDrag.value = {
            pointerId: e.pointerId,
            startClientX: e.clientX,
            startClientY: e.clientY,
            lastClientX: e.clientX,
            lastClientY: e.clientY,
            anchorLeft,
            anchorTop,
            rafId: null,
        };
        panel.style.willChange = "transform";
        // backdrop-filter re-renders the blur against the moving canvas
        // every frame, which is what makes the drag feel heavy.
        panel.style.backdropFilter = "none";
    }

    function settingsPanelDragClamped() {
        const d = settingsPanelDrag.value;
        if (!d) {
            return null;
        }
        const root = mapViewOverlayRoot.value;
        const panel = settingsPanel.value;
        if (!root || !panel) {
            return null;
        }
        const margin = 6;
        const dx = d.lastClientX - d.startClientX;
        const dy = d.lastClientY - d.startClientY;
        let left = d.anchorLeft + dx;
        let top = d.anchorTop + dy;
        const maxLeft = Math.max(margin, root.clientWidth - panel.offsetWidth - margin);
        const maxTop = Math.max(margin, root.clientHeight - panel.offsetHeight - margin);
        left = Math.min(Math.max(left, margin), maxLeft);
        top = Math.min(Math.max(top, margin), maxTop);
        return {
            left,
            top,
            tx: left - d.anchorLeft,
            ty: top - d.anchorTop,
        };
    }

    function scheduleSettingsPanelDragRaf() {
        const d = settingsPanelDrag.value;
        if (!d || d.rafId != null) {
            return;
        }
        d.rafId = requestAnimationFrame(() => {
            d.rafId = null;
            const panel = settingsPanel.value;
            const fin = settingsPanelDragClamped();
            if (!panel || !fin) {
                return;
            }
            panel.style.transform = `translate3d(${fin.tx}px,${fin.ty}px,0)`;
        });
    }

    function onSettingsPanelPointerMove(e) {
        if (!settingsPanelDrag.value || settingsPanelDrag.value.pointerId !== e.pointerId) {
            return;
        }
        settingsPanelDrag.value.lastClientX = e.clientX;
        settingsPanelDrag.value.lastClientY = e.clientY;
        scheduleSettingsPanelDragRaf();
    }

    function onSettingsPanelPointerUp(e) {
        if (!settingsPanelDrag.value || settingsPanelDrag.value.pointerId !== e.pointerId) {
            return;
        }
        const d = settingsPanelDrag.value;
        if (d.rafId != null) {
            cancelAnimationFrame(d.rafId);
            d.rafId = null;
        }
        d.lastClientX = e.clientX;
        d.lastClientY = e.clientY;
        const panel = settingsPanel.value;
        const fin = settingsPanelDragClamped();
        if (panel) {
            panel.style.transform = "";
            panel.style.willChange = "";
            panel.style.backdropFilter = "";
        }
        if (fin) {
            settingsPanelPos.value = { left: fin.left, top: fin.top };
        }
        const header = settingsPanelHeader.value;
        if (header) {
            try {
                header.releasePointerCapture(e.pointerId);
            } catch {
                /* already released */
            }
        }
        settingsPanelDrag.value = null;
    }

    function toggleMobileSearch() {
        isMobileSearchOpen.value = !isMobileSearchOpen.value;
        if (isMobileSearchOpen.value) {
            mapDrawingToolbar.value?.collapseMobile?.();
            nextTick(() => {
                const input = searchContainer.value?.querySelector("input");
                if (input) {
                    input.focus();
                }
            });
        } else {
            isSearchFocused.value = false;
        }
    }

    async function fetchPeers() {
        if (!window.api) return;
        try {
            const response = await lxmfApi.listConversations({
                params: { limit: 2000 },
            });
            const conversations = Array.isArray(response?.data?.conversations) ? response.data.conversations : [];
            const peers = {};
            for (const conv of conversations) {
                if (conv && conv.destination_hash) {
                    peers[conv.destination_hash] = conv;
                }
            }
            peers.value = peers;
        } catch (e) {
            console.error("Failed to fetch peers", e);
        }
    }

    function attachDrawPersistence() {
        if (!drawSource.value) return;
        const persist = () => saveMapState();
        drawSource.value.on("addfeature", persist);
        drawSource.value.on("removefeature", persist);
        drawSource.value.on("changefeature", persist);
        drawSource.value.on("clear", persist);
        drawSource.value.on("clear", () => olIconCache.clear());
    }

    function deleteSelectedFeature() {
        if (selectedFeature.value && drawSource.value) {
            clearMeasurementOverlay(selectedFeature.value);
            drawSource.value.removeFeature(selectedFeature.value);
            if (select.value) select.value.getFeatures().clear();
            selectedFeature.value = null;
            drawFeatureInfoEditing.value = false;
            syncDrawFeatureInfoOverlay();
            saveMapState();
        }
    }

    function clearDrawFeatureSelection() {
        drawFeatureInfoEditing.value = false;
        if (select.value) {
            select.value.getFeatures().clear();
        }
        selectedFeature.value = null;
        syncDrawFeatureInfoOverlay();
    }

    function isClickFromDrawFeatureInfo(evt) {
        const target = evt?.originalEvent?.target;
        const root = drawFeatureInfoElement.value;
        if (!target || !root || typeof root.contains !== "function") {
            return false;
        }
        return root.contains(target);
    }

    function isEditableDrawFeature(feature) {
        if (!feature || !drawSource.value) {
            return false;
        }
        if (!drawSource.value.hasFeature(feature)) {
            return false;
        }
        if (feature.get("telemetry") || feature.get("discovered") || feature.get("cluster")) {
            return false;
        }
        if (feature.get("type") === "remote_overlay" || feature.get("type") === "history_trail") {
            return false;
        }
        return true;
    }

    function isMapInfoFeature(feature) {
        if (!feature) {
            return false;
        }
        if (feature.get("telemetry") || feature.get("discovered") || feature.get("cluster")) {
            return false;
        }
        if (feature.get("type") === "history_trail") {
            return false;
        }
        if (drawSource.value && drawSource.value.hasFeature(feature)) {
            return true;
        }
        for (const entry of Object.values(remoteOverlayLayers.value || {})) {
            if (entry?.source && typeof entry.source.hasFeature === "function" && entry.source.hasFeature(feature)) {
                return true;
            }
        }
        return false;
    }

    function startDrawFeatureInfoEdit() {
        const f = selectedFeature.value;
        if (!isEditableDrawFeature(f)) {
            return;
        }
        drawFeatureEditName.value = String(f.get("name") || f.get("Name") || "");
        drawFeatureEditDescription.value = String(f.get("description") || f.get("Description") || "");
        drawFeatureInfoEditing.value = true;
    }

    function cancelDrawFeatureInfoEdit() {
        drawFeatureInfoEditing.value = false;
    }

    function saveDrawFeatureInfoEdit() {
        const f = selectedFeature.value;
        if (!isEditableDrawFeature(f)) {
            return;
        }
        applyFeatureMetadataEdits(f, {
            name: drawFeatureEditName.value,
            description: drawFeatureEditDescription.value,
        });
        drawFeatureInfoEditing.value = false;
        syncDrawFeatureInfoOverlay();
        saveMapState();
        ToastUtils.success(t("map.feature_saved"));
    }

    function contextEditFeatureInfo() {
        showContextMenu.value = false;
        if (!isEditableDrawFeature(contextMenuFeature.value)) {
            return;
        }
        selectedFeature.value = markRaw(contextMenuFeature.value);
        if (select.value) {
            select.value.getFeatures().clear();
            select.value.getFeatures().push(contextMenuFeature.value);
        }
        syncDrawFeatureInfoOverlay();
        nextTick(() => startDrawFeatureInfoEdit());
    }

    async function onToggleAnnounceListen(enabled) {
        if (announceListenBusy.value) {
            return;
        }
        announceListenBusy.value = true;
        const next = Boolean(enabled);
        try {
            const response = await window.api.patch(apiPath("/config"), {
                announce_store_map_data: next,
            });
            if (response?.data?.config) {
                config.value = response.data.config;
                publishPatchedConfig(response.data.config);
            } else if (config.value) {
                config.value.announce_store_map_data = next;
                publishPatchedConfig({ announce_store_map_data: next });
            }
            announceListenEnabled.value = next;
            ToastUtils.success(next ? t("map.data_listen_enabled_toast") : t("map.data_listen_disabled_toast"));
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("common.save_failed"));
        } finally {
            announceListenBusy.value = false;
        }
    }

    function syncDrawFeatureInfoOverlay() {
        if (!drawFeatureInfoOverlay.value || !map.value) {
            return;
        }
        const f = selectedFeature.value;
        if (!f || !isMapInfoFeature(f)) {
            drawFeatureInfoOverlay.value.setPosition(undefined);
            drawFeatureInfoPayload.value = null;
            drawFeatureInfoEditing.value = false;
            return;
        }
        const payload = getDrawFeatureMetadataPayload(f);
        if (!payload) {
            drawFeatureInfoOverlay.value.setPosition(undefined);
            drawFeatureInfoPayload.value = null;
            drawFeatureInfoEditing.value = false;
            return;
        }
        drawFeatureInfoPayload.value = payload;
        const coord = getFeatureAnchorCoordinate(f);
        if (!coord) {
            drawFeatureInfoOverlay.value.setPosition(undefined);
            return;
        }
        drawFeatureInfoOverlay.value.setPosition(coord);
    }

    function toggleDraw(type) {
        if (!map.value) return;
        if (drawType.value === type && !isDrawing.value) {
            stopDrawing();
            return;
        }

        stopDrawing();
        isMeasuring.value = false;
        stopBearingMode();
        drawType.value = type;

        if (type === "Select") {
            if (select.value) select.value.setActive(true);
            if (translate.value) translate.value.setActive(true);
            if (modify.value) modify.value.setActive(true);
            return;
        }

        // Disable selection/translation while drawing
        if (select.value) select.value.setActive(false);
        if (translate.value) translate.value.setActive(false);
        if (modify.value) modify.value.setActive(false);

        draw.value = new Draw({
            source: drawSource.value,
            type: type,
        });

        draw.value.on("drawstart", (evt) => {
            isDrawing.value = true;
            sketch.value = evt.feature;

            // For LineString, Polygon, and Circle, show measure tooltip while drawing
            if (type === "LineString" || type === "Polygon" || type === "Circle") {
                createMeasureTooltip();
                _drawListener = sketch.value.getGeometry().on("change", (e) => {
                    const geom = e.target;
                    let output;
                    let tooltipCoord;
                    if (geom instanceof Polygon) {
                        output = formatArea(geom);
                        tooltipCoord = geom.getInteriorPoint().getCoordinates();
                    } else if (geom instanceof LineString) {
                        output = formatLength(geom);
                        tooltipCoord = geom.getLastCoordinate();
                    } else if (geom instanceof Circle) {
                        const radius = geom.getRadius();
                        const center = geom.getCenter();
                        // Calculate radius distance in projection (sphere-aware)
                        const edge = [center[0] + radius, center[1]];
                        const line = new LineString([center, edge]);
                        output = `Radius: ${formatLength(line)}`;
                        tooltipCoord = edge;
                    }
                    if (output) {
                        measureTooltipElement.value.innerHTML = output;
                        measureTooltip.value.setPosition(tooltipCoord);
                    }
                });
            }
        });

        draw.value.on("drawend", (evt) => {
            isDrawing.value = false;
            const feature = evt.feature;
            feature.set("type", "draw"); // Tag as custom drawing for styling

            // Clean up sketch listener and tooltips unless it was the Measure tool
            if (_drawListener) {
                unByKey(_drawListener);
                _drawListener = null;
            }
            sketch.value = null;

            // Finalize measurement overlay for the drawn feature
            finalizeMeasurementOverlay(feature);
            cleanupMeasureTooltip();

            // Re-enable select/translate/modify after drawing
            if (select.value) select.value.setActive(true);
            if (translate.value) translate.value.setActive(true);
            if (modify.value) modify.value.setActive(true);
            drawType.value = "Select";

            setTimeout(() => saveMapState(), 100);
        });

        map.value.addInteraction(draw.value);
    }

    function startEditingNote(feature) {
        editingFeature.value = feature;
        const telemetry = feature.get("telemetry");
        noteText.value = telemetry ? telemetry.note || "" : feature.get("note") || "";
        if (isMobileScreen.value) {
            showNoteModal.value = true;
        } else {
            updateNoteOverlay();
        }
    }

    function updateNoteOverlay() {
        if (!editingFeature.value || !map.value) return;
        const geometry = editingFeature.value.getGeometry();
        let coord;
        if (geometry instanceof Point) {
            coord = geometry.getCoordinates();
        } else if (geometry instanceof LineString) {
            coord = geometry.getCoordinateAt(0.5); // Middle of line
        } else if (geometry instanceof Polygon) {
            coord = geometry.getInteriorPoint().getCoordinates();
        } else if (geometry instanceof Circle) {
            coord = geometry.getCenter();
        } else {
            coord = map.value.getView().getCenter();
        }
        noteOverlay.value.setPosition(coord);
    }

    function saveNote() {
        if (editingFeature.value) {
            const telemetry = editingFeature.value.get("telemetry");
            if (telemetry) {
                telemetry.note = noteText.value;
            } else {
                editingFeature.value.set("note", noteText.value);
            }
            saveMapState();
        }
        closeNoteEditor();
    }

    function cancelNote() {
        // If it's a new note (no text and just added), we might want to remove it
        // but for now just close
        closeNoteEditor();
    }

    function closeNoteEditor() {
        editingFeature.value = null;
        noteText.value = "";
        showNoteModal.value = false;
        if (noteOverlay.value) {
            noteOverlay.value.setPosition(undefined);
        }
    }

    function deleteNote() {
        if (editingFeature.value) {
            drawSource.value.removeFeature(editingFeature.value);
            saveMapState();
        }
        closeNoteEditor();
    }

    function cleanupMeasureTooltip() {
        if (measureTooltipElement.value && measureTooltipElement.value.parentNode) {
            measureTooltipElement.value.parentNode.removeChild(measureTooltipElement.value);
        }
        if (measureTooltip.value) {
            map.value.removeOverlay(measureTooltip.value);
        }
        measureTooltipElement.value = null;
        measureTooltip.value = null;
    }

    function getMeasurementForGeometry(geom) {
        if (geom instanceof Polygon) {
            return {
                text: formatArea(geom),
                coord: geom.getInteriorPoint().getCoordinates(),
            };
        }
        if (geom instanceof LineString) {
            return {
                text: formatLength(geom),
                coord: geom.getLastCoordinate(),
            };
        }
        if (geom instanceof Circle) {
            const center = geom.getCenter();
            const edge = [center[0] + geom.getRadius(), center[1]];
            const line = new LineString([center, edge]);
            return {
                text: `Radius: ${formatLength(line)}`,
                coord: edge,
            };
        }
        return null;
    }

    function clearMeasurementOverlay(feature) {
        const overlay = feature.get("_measureOverlay");
        if (overlay) {
            map.value.removeOverlay(overlay);
            feature.unset("_measureOverlay", true);
        }
    }

    function finalizeMeasurementOverlay(feature) {
        if (!map.value) return;
        clearMeasurementOverlay(feature);
        if (feature.get("bearingPreview")) {
            return;
        }
        if (feature.get("segmentKind") === "bearing") {
            let metrics = feature.get("bearingMetrics");
            if (!metrics) {
                const g = feature.getGeometry();
                if (g && g.getType() === "LineString") {
                    const c = g.getCoordinates();
                    if (c.length === 2) {
                        const p0 = toLonLat(c[0]);
                        const p1 = toLonLat(c[1]);
                        metrics = computeSegmentMetrics(p0[0], p0[1], p1[0], p1[1]);
                        feature.set("bearingMetrics", metrics);
                    }
                }
            }
            if (!metrics) {
                return;
            }
            const g = feature.getGeometry();
            const coord =
                g && g.getType() === "LineString"
                    ? /** @type {import("ol/geom/LineString").default} */ (g).getCoordinateAt(0.5)
                    : null;
            if (!coord) {
                return;
            }
            const el = document.createElement("div");
            el.className = "ol-tooltip ol-tooltip-static";
            el.innerHTML = buildBearingOverlayHtml(metrics, (k) => t(k));
            const overlay = new Overlay({
                element: el,
                offset: [0, -7],
                positioning: "bottom-center",
            });
            overlay.set("isMeasureTooltip", true);
            map.value.addOverlay(overlay);
            overlay.setPosition(coord);
            feature.set("_measureOverlay", overlay);
            return;
        }
        const geom = feature.getGeometry();
        const measurement = getMeasurementForGeometry(geom);
        if (!measurement) return;
        const el = document.createElement("div");
        el.className = "ol-tooltip ol-tooltip-static";
        el.innerHTML = measurement.text;
        const overlay = new Overlay({
            element: el,
            offset: [0, -7],
            positioning: "bottom-center",
        });
        overlay.set("isMeasureTooltip", true);
        map.value.addOverlay(overlay);
        overlay.setPosition(measurement.coord);
        feature.set("_measureOverlay", overlay);
    }

    function rebuildMeasurementOverlays() {
        if (!drawSource.value || !map.value) return;
        // Remove all existing measure overlays
        const overlays = map.value.getOverlays().getArray();
        for (let i = overlays.length - 1; i >= 0; i--) {
            const ov = overlays[i];
            if (ov.get && ov.get("isMeasureTooltip")) {
                map.value.removeOverlay(ov);
            }
        }
        // Rebuild for all features
        drawSource.value.getFeatures().forEach((f) => {
            if (f.get("bearingPreview")) {
                return;
            }
            f.unset("_measureOverlay", true);
            finalizeMeasurementOverlay(f);
        });
    }

    function serializeFeatures(features) {
        return features
            .filter((f) => !f.get("bearingPreview"))
            .map((f) => {
                const clone = f.clone();
                clone.unset("_measureOverlay", true); // avoid circular refs
                const geom = clone.getGeometry();
                if (geom instanceof Circle) {
                    clone.setGeometry(fromCircle(geom, 128));
                }
                const st = f.getStyle();
                if (st != null && typeof st !== "function") {
                    clone.setStyle(st);
                }
                return clone;
            });
    }

    function onContextMenu(evt) {
        if (!map.value) return;
        if (!shouldOpenCustomContextMenu(evt)) return;
        evt.preventDefault();
        const pixel = map.value.getEventPixel(evt);
        const feature = map.value.forEachFeatureAtPixel(pixel, (f) => f, {
            hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
        });
        contextMenuFeature.value = feature || null;
        contextMenuCoord.value = toLonLat(map.value.getCoordinateFromPixel(pixel));
        contextMenuPos.value = { x: evt.clientX, y: evt.clientY };
        if (feature && select.value) {
            select.value.getFeatures().clear();
            select.value.getFeatures().push(feature);
            selectedFeature.value = markRaw(feature);
        }
        showContextMenu.value = true;
    }

    function closeContextMenu() {
        showContextMenu.value = false;
    }

    function contextSelectFeature() {
        if (!contextMenuFeature.value || !select.value || !translate.value) {
            closeContextMenu();
            return;
        }
        select.value.setActive(true);
        translate.value.setActive(true);
        modify.value?.setActive(true);
        select.value.getFeatures().clear();
        select.value.getFeatures().push(contextMenuFeature.value);
        selectedFeature.value = markRaw(contextMenuFeature.value);
        drawType.value = "Select";
        closeContextMenu();
    }

    function contextDeleteFeature() {
        if (isEditableDrawFeature(contextMenuFeature.value)) {
            drawSource.value.removeFeature(contextMenuFeature.value);
            saveMapState();
        }
        closeContextMenu();
    }

    function onDeleteKey(e) {
        if (e.key !== "Delete" && e.key !== "Backspace") return;
        if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable))
            return;
        const f = selectedFeature.value;
        if (!isEditableDrawFeature(f)) return;
        drawSource.value.removeFeature(f);
        selectedFeature.value = null;
        syncDrawFeatureInfoOverlay();
        saveMapState();
    }

    function contextAddNote() {
        if (isEditableDrawFeature(contextMenuFeature.value)) {
            startEditingNote(contextMenuFeature.value);
        }
        closeContextMenu();
    }

    function contextCopyCoords() {
        contextCopyCoordFormat(coordinateFormat.value);
    }

    async function contextCopyCoordFormat(format) {
        if (!contextMenuCoord.value) {
            closeContextMenu();
            return;
        }
        const [lon, lat] = contextMenuCoord.value;
        const fmt = normalizeCoordinateFormat(format);
        if (fmt !== "wgs84") {
            await ensureGeoCoordsReady();
        }
        const formatted = formatCoordinate(lon, lat, fmt, {
            hasRef: true,
            refLat: currentCenter.value?.[1] || lat,
            refLon: currentCenter.value?.[0] || lon,
        });
        const text = formatted?.text || `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
        try {
            if (navigator?.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
                ToastUtils.success(t("map.copied_coordinates"));
            } else {
                ToastUtils.success(text);
            }
        } catch (e) {
            console.error("Copy failed", e);
            ToastUtils.warning(text);
        }
        closeContextMenu();
    }

    function contextPingHere() {
        if (!contextMenuCoord.value || !map.value) {
            closeContextMenu();
            return;
        }
        const [lon, lat] = contextMenuCoord.value;
        const z = map.value.getView().getZoom();
        openPingModalAt(lat, lon, z);
        closeContextMenu();
    }

    function contextClearMap() {
        clearDrawings();
        closeContextMenu();
    }

    function handleGlobalClick() {
        if (showContextMenu.value) {
            closeContextMenu();
        }
    }

    function handleMapPointerMove(evt) {
        if (!map.value) return;
        const lonLat = toLonLat(evt.coordinate);
        // The readout cannot change faster than it is drawn. Throttle the
        // reactive write or every pointer event re-renders the whole page.
        const now = performance.now();
        if (now - (_lastCursorCoordsAt || 0) > 120) {
            _lastCursorCoordsAt = now;
            cursorCoords.value = [lonLat[0], lonLat[1]];
        }
        if (isBearingMode.value && !evt.dragging) {
            updateBearingPointerUi(evt);
        }
        if (evt.dragging || isDrawing.value || isMeasuring.value) return;

        const pixel = map.value.getEventPixel(evt.originalEvent);
        if (_pointerMoveRaf != null) {
            _pendingPointerPixel = pixel;
            return;
        }
        _pendingPointerPixel = pixel;
        _pointerMoveRaf = requestAnimationFrame(() => {
            _pointerMoveRaf = null;
            const p = _pendingPointerPixel;
            _pendingPointerPixel = null;
            if (!map.value || !p) return;

            const feature = map.value.forEachFeatureAtPixel(p, (f) => f, {
                hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
            });

            if (feature) {
                const hasNote = feature.get("note") || (feature.get("telemetry") && feature.get("telemetry").note);
                if (hasNote) {
                    hoveredFeature.value = feature;
                } else {
                    hoveredFeature.value = null;
                }

                const isMarker = feature.get("telemetry") || feature.get("discovered") || feature.get("cluster");
                if (isMarker && hoveredMarker.value !== feature) {
                    const oldHovered = hoveredMarker.value;
                    hoveredMarker.value = feature;
                    feature.changed();
                    if (oldHovered) oldHovered.changed();
                }

                map.value.getTargetElement().style.cursor = "pointer";
            } else {
                hoveredFeature.value = null;
                if (hoveredMarker.value) {
                    const oldHovered = hoveredMarker.value;
                    hoveredMarker.value = null;
                    oldHovered.changed();
                }
                map.value.getTargetElement().style.cursor = "";
            }
        });
    }

    function disposeMapInteractionPointers() {
        if (_pointerMoveRaf != null) {
            cancelAnimationFrame(_pointerMoveRaf);
            _pointerMoveRaf = null;
        }
        if (_drawListener) {
            unByKey(_drawListener);
            _drawListener = null;
        }
    }

    return {
        performSearch,
        lookupGeocoderReverse,
        selectSearchResult,
        clearSearch,
        checkScreenSize,
        clampSettingsPanelIntoView,
        onSettingsPanelPointerDown,
        settingsPanelDragClamped,
        scheduleSettingsPanelDragRaf,
        onSettingsPanelPointerMove,
        onSettingsPanelPointerUp,
        toggleMobileSearch,
        fetchPeers,
        attachDrawPersistence,
        deleteSelectedFeature,
        clearDrawFeatureSelection,
        isClickFromDrawFeatureInfo,
        isEditableDrawFeature,
        isMapInfoFeature,
        startDrawFeatureInfoEdit,
        cancelDrawFeatureInfoEdit,
        saveDrawFeatureInfoEdit,
        contextEditFeatureInfo,
        onToggleAnnounceListen,
        syncDrawFeatureInfoOverlay,
        toggleDraw,
        startEditingNote,
        updateNoteOverlay,
        saveNote,
        cancelNote,
        closeNoteEditor,
        deleteNote,
        cleanupMeasureTooltip,
        getMeasurementForGeometry,
        clearMeasurementOverlay,
        finalizeMeasurementOverlay,
        rebuildMeasurementOverlays,
        serializeFeatures,
        onContextMenu,
        closeContextMenu,
        contextSelectFeature,
        contextDeleteFeature,
        onDeleteKey,
        contextAddNote,
        contextCopyCoords,
        contextCopyCoordFormat,
        contextPingHere,
        contextClearMap,
        handleGlobalClick,
        handleMapPointerMove,
        disposeMapInteractionPointers,
    };
}
