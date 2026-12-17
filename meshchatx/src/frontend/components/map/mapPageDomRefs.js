// SPDX-License-Identifier: 0BSD

import { watch, watchEffect, nextTick } from "vue";

export function installMapPageDomRefSync(options) {
    const {
        mapTilesApi,
        mapToolbarComponent,
        mapViewportComponent,
        mapNoteOverlay,
        fileInput,
        mapToolsButton,
        mapViewOverlayRoot,
        mapDrawingToolbar,
        searchContainer,
        mapContainer,
        scaleLineMount,
        attributionMount,
        mapSettingsPanelComponent,
        mapOnboardingTooltipComponent,
        noteOverlayElement,
        drawFeatureInfoElement,
        settingsPanel,
        settingsPanelHeader,
        tooltipElement,
        arrowElement,
        isSettingsOpen,
        showOnboardingTooltip,
    } = options;

    function unwrapExposedDomRef(maybeRef) {
        if (maybeRef && typeof maybeRef === "object" && "value" in maybeRef) {
            return maybeRef.value;
        }
        return maybeRef ?? null;
    }

    function exposedChildComponentSurface(childRef) {
        const child = childRef.value;
        if (!child) {
            return null;
        }
        return child.$?.exposed ?? child;
    }

    function mapNoteOverlayExposedSurface() {
        return exposedChildComponentSurface(mapNoteOverlay);
    }

    function syncMapToolbarDomRefs() {
        const exposed = exposedChildComponentSurface(mapToolbarComponent);
        if (!exposed) {
            fileInput.value = null;
            mapToolsButton.value = null;
            return;
        }
        fileInput.value = unwrapExposedDomRef(exposed.fileInput);
        mapToolsButton.value = unwrapExposedDomRef(exposed.mapToolsButton);
    }

    function syncMapViewportDomRefs() {
        const exposed = exposedChildComponentSurface(mapViewportComponent);
        if (!exposed) {
            mapViewOverlayRoot.value = null;
            mapDrawingToolbar.value = null;
            searchContainer.value = null;
            mapContainer.value = null;
            mapNoteOverlay.value = null;
            scaleLineMount.value = null;
            attributionMount.value = null;
            mapSettingsPanelComponent.value = null;
            mapOnboardingTooltipComponent.value = null;
            return;
        }
        mapViewOverlayRoot.value = unwrapExposedDomRef(exposed.mapViewOverlayRoot);
        mapDrawingToolbar.value = unwrapExposedDomRef(exposed.mapDrawingToolbar);
        searchContainer.value = unwrapExposedDomRef(exposed.searchContainer);
        mapContainer.value = unwrapExposedDomRef(exposed.mapContainer);
        mapNoteOverlay.value = unwrapExposedDomRef(exposed.mapNoteOverlay);
        scaleLineMount.value = unwrapExposedDomRef(exposed.scaleLineMount);
        attributionMount.value = unwrapExposedDomRef(exposed.attributionMount);
        mapSettingsPanelComponent.value = unwrapExposedDomRef(exposed.mapSettingsPanelComponent);
        mapOnboardingTooltipComponent.value = unwrapExposedDomRef(exposed.mapOnboardingTooltipComponent);
    }

    function syncMapNoteOverlayDomRefs() {
        const exposed = mapNoteOverlayExposedSurface();
        if (!exposed) {
            noteOverlayElement.value = null;
            drawFeatureInfoElement.value = null;
            return;
        }
        noteOverlayElement.value = unwrapExposedDomRef(exposed.noteOverlayElement);
        drawFeatureInfoElement.value = unwrapExposedDomRef(exposed.drawFeatureInfoElement);
    }

    function syncSettingsPanelDomRef() {
        const exposed = exposedChildComponentSurface(mapSettingsPanelComponent);
        settingsPanel.value = exposed ? unwrapExposedDomRef(exposed.settingsPanel) : null;
    }

    function syncSettingsPanelHeaderDomRef() {
        const exposed = exposedChildComponentSurface(mapSettingsPanelComponent);
        settingsPanelHeader.value = exposed ? unwrapExposedDomRef(exposed.settingsPanelHeader) : null;
    }

    function syncTooltipElementDomRef() {
        const exposed = exposedChildComponentSurface(mapOnboardingTooltipComponent);
        tooltipElement.value = exposed ? unwrapExposedDomRef(exposed.tooltipElement) : null;
    }

    function syncArrowElementDomRef() {
        const exposed = exposedChildComponentSurface(mapOnboardingTooltipComponent);
        arrowElement.value = exposed ? unwrapExposedDomRef(exposed.arrowElement) : null;
    }

    function syncMapOnboardingTooltipDomRefs() {
        syncTooltipElementDomRef();
        syncArrowElementDomRef();
    }

    {
        const _bootMap = mapTilesApi.bootMap;
        mapTilesApi.bootMap = async (...args) => {
            syncMapToolbarDomRefs();
            syncMapViewportDomRefs();
            syncMapNoteOverlayDomRefs();
            return _bootMap(...args);
        };
    }

    watchEffect(() => {
        void mapToolbarComponent.value;
        nextTick(syncMapToolbarDomRefs);
    });

    watchEffect(() => {
        void mapViewportComponent.value;
        nextTick(syncMapViewportDomRefs);
    });

    watchEffect(() => {
        void mapNoteOverlay.value;
        nextTick(syncMapNoteOverlayDomRefs);
    });

    watchEffect(() => {
        void mapSettingsPanelComponent.value;
        void isSettingsOpen.value;
        nextTick(syncSettingsPanelDomRef);
    });

    watchEffect(() => {
        void mapSettingsPanelComponent.value;
        void isSettingsOpen.value;
        nextTick(syncSettingsPanelHeaderDomRef);
    });

    watchEffect(() => {
        void mapOnboardingTooltipComponent.value;
        void showOnboardingTooltip.value;
        nextTick(syncTooltipElementDomRef);
    });

    watchEffect(() => {
        void mapOnboardingTooltipComponent.value;
        void showOnboardingTooltip.value;
        nextTick(syncArrowElementDomRef);
    });

    return { syncMapOnboardingTooltipDomRefs };
}

export function registerMapPageWatches(options) {
    const {
        isSettingsOpen,
        clampSettingsPanelIntoView,
        selectedMarker,
        isMiniChatOpen,
        markerLayer,
        showSaveDrawingModal,
        saveDrawingModal,
        getRoute,
        props,
        map,
        markerSource,
        applyMapViewFromRoute,
        bootMap,
        clusterMarkersEnabled,
        updateMarkers,
    } = options;

    watch(isSettingsOpen, (open) => {
        if (open) {
            nextTick(() => clampSettingsPanelIntoView());
        }
    });

    watch(selectedMarker, (newVal, oldVal) => {
        if (!newVal || !oldVal || newVal.telemetry?.destination_hash !== oldVal.telemetry?.destination_hash) {
            isMiniChatOpen.value = false;
        }
        if (typeof markerLayer.value?.changed === "function") {
            markerLayer.value.changed();
        }
    });

    watch(showSaveDrawingModal, (val) => {
        if (val) {
            nextTick(() => {
                saveDrawingModal.value?.focusNameInput?.();
            });
        }
    });

    watch(
        () => getRoute().query,
        () => {
            const name = getRoute().name;
            if (name !== "map" && name !== "map-popout") {
                return;
            }
            if (props.embedded && !props.isActiveTab) {
                return;
            }
            if (!map.value || !markerSource.value) {
                return;
            }
            applyMapViewFromRoute();
        },
        { deep: true }
    );

    watch(
        () => props.isActiveTab,
        (active) => {
            if (active) {
                bootMap().then(() => {
                    if (map.value && typeof map.value.updateSize === "function") {
                        map.value.updateSize();
                    }
                    if (props.embedded) {
                        applyMapViewFromRoute();
                    }
                });
            }
        }
    );

    watch(clusterMarkersEnabled, () => {
        updateMarkers();
    });
}
