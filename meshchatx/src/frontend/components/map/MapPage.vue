<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col h-full w-full bg-sem-surface overflow-hidden">
        <!-- Title only for standalone / pop-out (embedded tabs already name the map) -->
        <div
            v-if="!embedded"
            class="flex items-center gap-2 px-3 py-2 sm:px-4 border-b border-sem-border bg-sem-surface dark:bg-sem-surface backdrop-blur-sm z-10 relative"
        >
            <MaterialDesignIcon icon-name="map" class="size-6 text-sem-info shrink-0" />
            <h1 class="text-lg sm:text-xl font-black text-sem-fg truncate">
                {{ tabTitle || $t("map.title") }}
            </h1>
        </div>

        <!-- Controls: teleports into the tab strip on wide embedded layouts -->
        <Teleport v-if="showMapToolbar" :disabled="!useTabToolbar" to="#map-browser-toolbar-host">
            <div
                :class="
                    useTabToolbar
                        ? 'flex flex-wrap items-center gap-1 min-w-0'
                        : 'flex flex-nowrap items-center gap-1 px-2 py-1 sm:px-4 border-b border-sem-border bg-sem-surface z-10 relative min-w-0'
                "
            >
                <div class="hidden sm:flex flex-1 min-w-0 max-w-md">
                    <MapSearchBar
                        v-model="searchQuery"
                        class="w-full min-w-0"
                        compact
                        :results="searchResults"
                        :error="searchError"
                        :searching="isSearching"
                        :show-results="isSearchFocused"
                        :outside-dismiss="!isMobileScreen"
                        :placeholder="
                            offlineEnabled ? $t('map.search_placeholder_offline') : $t('map.search_placeholder')
                        "
                        @input="onSearchInput"
                        @search="performSearch"
                        @clear="clearSearch"
                        @focus="isSearchFocused = true"
                        @blur="isSearchFocused = false"
                        @select="selectSearchResult"
                    />
                </div>

                <input ref="fileInput" type="file" accept=".mbtiles,.pmtiles" class="hidden" @change="onFileSelected" />

                <div class="ml-auto flex items-center gap-1 shrink-0 min-w-0">
                    <button
                        type="button"
                        :class="
                            discoveredVisible
                                ? 'bg-sem-surface-muted text-sem-success'
                                : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                        "
                        class="size-9 inline-flex items-center justify-center rounded-lg transition-colors shrink-0"
                        :title="discoveredVisible ? 'Hide Discovered Interfaces' : 'Show Discovered Interfaces'"
                        :aria-pressed="discoveredVisible"
                        :disabled="discoveredLoading"
                        @click="toggleDiscoveredNodes"
                    >
                        <MaterialDesignIcon v-if="discoveredLoading" icon-name="loading" class="size-4 animate-spin" />
                        <MaterialDesignIcon v-else icon-name="map-marker-radius" class="size-4" />
                    </button>
                    <select
                        v-if="discoveredVisible"
                        v-model="discoveredTypeFilter"
                        class="h-9 min-w-0 max-w-28 shrink rounded-lg border border-sem-border bg-sem-surface px-2 text-xs text-sem-fg"
                        :title="$t('map.filter_type')"
                        @change="updateMarkers"
                    >
                        <option value="">{{ $t("map.all_types") }}</option>
                        <option v-for="discoveredType in discoveredTypes" :key="discoveredType" :value="discoveredType">
                            {{ discoveredType.replace("Interface", "") }}
                        </option>
                    </select>
                    <button
                        type="button"
                        data-testid="map-connectivity-toggle"
                        :class="
                            offlineEnabled
                                ? 'bg-sem-surface-muted text-sem-accent'
                                : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                        "
                        class="size-9 inline-flex items-center justify-center rounded-lg transition-colors shrink-0"
                        :aria-pressed="offlineEnabled ? 'true' : 'false'"
                        :aria-label="offlineEnabled ? $t('map.offline_mode') : $t('map.online_mode')"
                        :title="offlineEnabled ? $t('map.offline_mode') : $t('map.online_mode')"
                        @click="toggleOffline(!offlineEnabled)"
                    >
                        <MaterialDesignIcon :icon-name="offlineEnabled ? 'wifi-off' : 'wifi'" class="size-4" />
                    </button>
                    <button
                        v-if="!isPopoutMode"
                        type="button"
                        class="hidden sm:inline-flex size-9 items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
                        :title="$t('map.pop_out')"
                        @click="openMapPopout"
                    >
                        <MaterialDesignIcon icon-name="open-in-new" class="size-4" />
                    </button>
                    <button
                        type="button"
                        class="sm:hidden size-9 inline-flex items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
                        :title="$t('map.search_placeholder')"
                        @click="toggleMobileSearch"
                    >
                        <MaterialDesignIcon :icon-name="isMobileSearchOpen ? 'close' : 'magnify'" class="size-4" />
                    </button>
                    <button
                        ref="mapToolsButton"
                        type="button"
                        class="size-9 inline-flex items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
                        :title="$t('map.side_panel')"
                        @click="isMapToolsOpen = !isMapToolsOpen"
                    >
                        <MaterialDesignIcon icon-name="layers-triple" class="size-4" />
                    </button>
                    <button
                        type="button"
                        class="size-9 inline-flex items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors shrink-0"
                        :title="$t('map.settings')"
                        @click="isSettingsOpen = !isSettingsOpen"
                    >
                        <MaterialDesignIcon icon-name="cog" class="size-4" />
                    </button>
                </div>
            </div>
        </Teleport>

        <!-- map container (h-full so absolute overlays can use max-h-full / inset height) -->
        <div ref="mapViewOverlayRoot" class="relative flex-1 min-h-0 h-full">
            <MapDrawingToolbar
                ref="mapDrawingToolbar"
                :is-mobile="isMobileScreen"
                :tools="drawingTools"
                :draw-type="drawType"
                :measuring="isMeasuring"
                :bearing-mode="isBearingMode"
                :bearing-from-gps="bearingFromGps"
                :export-mode="isExportMode"
                :selected-feature="selectedFeature"
                @toggle-draw="toggleDraw"
                @toggle-measure="toggleMeasure"
                @toggle-bearing="toggleBearingMode"
                @clear="clearDrawings"
                @edit-note="startEditingNote"
                @delete-feature="deleteSelectedFeature"
                @save="showSaveDrawingModal = true"
                @load="openLoadDrawingModal"
                @locate="goToMyLocation"
            />

            <MapBearingInstructions
                v-if="isBearingMode"
                :from-gps-active="bearingFromGps"
                :awaiting-second-tap="bearingFromGps || !!bearingFirstMapCoord"
                @use-my-location="startBearingFromMyLocation"
            />

            <div
                v-show="isMobileSearchOpen"
                ref="searchContainer"
                class="absolute left-14 right-4 top-2 z-30 sm:hidden"
            >
                <MapSearchBar
                    v-model="searchQuery"
                    :results="searchResults"
                    :error="searchError"
                    :searching="isSearching"
                    :show-results="isSearchFocused"
                    :outside-dismiss="isMobileScreen && isMobileSearchOpen"
                    :placeholder="offlineEnabled ? $t('map.search_placeholder_offline') : $t('map.search_placeholder')"
                    @input="onSearchInput"
                    @search="performSearch"
                    @clear="clearSearch"
                    @focus="isSearchFocused = true"
                    @blur="isSearchFocused = false"
                    @select="selectSearchResult"
                />
            </div>

            <div
                ref="mapContainer"
                class="absolute inset-0"
                :class="{ 'cursor-crosshair': isExportMode }"
                @dragover.prevent="onMapDragOver"
                @dragleave="onMapDragLeave"
                @drop.prevent="onMapDrop"
            ></div>

            <!-- Drag-and-drop file indicator -->
            <div
                v-if="isMapDropTarget"
                class="absolute inset-0 z-40 flex flex-col items-center justify-center bg-sem-warning/15 backdrop-blur-sm border-4 border-sem-accent border-dashed m-4 rounded-2xl pointer-events-none transition-opacity"
            >
                <MaterialDesignIcon icon-name="map-plus" class="w-16 h-16 text-sem-accent mb-4" />
                <h3 class="text-lg font-bold text-sem-info">{{ $t("map.drop_geo_files") }}</h3>
                <p class="text-sm text-sem-accent mt-1">{{ $t("map.drop_map_files_hint") }}</p>
            </div>

            <!-- note hover tooltip -->
            <div
                v-if="
                    hoveredFeature &&
                    (hoveredFeature.get('note') ||
                        (hoveredFeature.get('telemetry') && hoveredFeature.get('telemetry').note)) &&
                    !editingFeature
                "
                class="absolute pointer-events-none z-50 bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border rounded-lg shadow-xl p-2 text-sm text-sem-fg max-w-xs transform -translate-x-1/2 -translate-y-full mb-4"
                :style="{
                    left: map.getPixelFromCoordinate(hoveredFeature.getGeometry().getCoordinates())[0] + 'px',
                    top: map.getPixelFromCoordinate(hoveredFeature.getGeometry().getCoordinates())[1] + 'px',
                }"
            >
                <div class="font-bold flex items-center gap-1 mb-1 text-sem-warning">
                    <MaterialDesignIcon icon-name="note-text" class="size-4" />
                    <span>{{
                        hoveredFeature.get("telemetry") ? hoveredFeature.get("peer")?.display_name || "Peer" : "Note"
                    }}</span>
                </div>
                <div class="whitespace-pre-wrap wrap-break-word">
                    {{ hoveredFeature.get("note") || hoveredFeature.get("telemetry")?.note }}
                </div>
            </div>

            <!-- inline note editor (overlay) -->
            <div ref="noteOverlayElement" class="absolute z-40">
                <div
                    v-if="editingFeature && !isMobileScreen"
                    class="bg-sem-surface rounded-xl shadow-2xl border border-sem-border p-4 w-64 transform -translate-x-1/2 -translate-y-full mb-6"
                >
                    <div class="flex items-center justify-between mb-2">
                        <span class="text-sm font-bold text-sem-fg flex items-center gap-1">
                            <MaterialDesignIcon icon-name="note-edit" class="size-4 text-sem-warning" />
                            Edit Note
                        </span>
                        <button class="text-sem-fg-muted hover:text-sem-fg" @click="closeNoteEditor">
                            <MaterialDesignIcon icon-name="close" class="size-4" />
                        </button>
                    </div>
                    <textarea
                        v-model="noteText"
                        class="w-full h-24 p-2 text-sm bg-sem-surface-muted border border-sem-border rounded-lg focus:ring-2 focus:ring-sem-warning focus:border-transparent outline-hidden resize-none text-sem-fg"
                        placeholder="Type your note here..."
                    ></textarea>
                    <div class="flex justify-between mt-3">
                        <button
                            class="px-3 py-1.5 text-xs font-semibold text-sem-danger hover:bg-sem-danger/15 dark:hover:bg-sem-danger/15 rounded-lg transition-colors flex items-center gap-1"
                            @click="deleteNote"
                        >
                            <MaterialDesignIcon icon-name="trash-can-outline" class="size-3.5" />
                            Delete
                        </button>
                        <button
                            class="px-3 py-1.5 text-xs font-semibold bg-sem-warning text-white hover:bg-sem-warning rounded-lg shadow-xs transition-colors"
                            @click="saveNote"
                        >
                            Save
                        </button>
                    </div>
                </div>
            </div>

            <div ref="drawFeatureInfoElement" class="absolute z-45 pointer-events-none">
                <div
                    v-show="drawFeatureInfoPayload"
                    class="info-popup pointer-events-auto min-w-52 max-w-[min(22rem,calc(100vw-2rem))] max-h-[min(22rem,calc(100vh-6rem))] overflow-y-auto rounded-xl border border-sem-border bg-sem-surface dark:bg-sem-surface backdrop-blur-sm shadow-xl px-3 py-2.5 transform -translate-x-1/2 -translate-y-full mb-2"
                    @click.stop
                    @mousedown.stop
                    @pointerdown.stop
                    @touchstart.stop
                >
                    <template v-if="drawFeatureInfoPayload">
                        <div class="flex items-start justify-between gap-2 mb-1">
                            <div v-if="drawFeatureInfoPayload.iconSrc" class="flex justify-center shrink-0">
                                <img
                                    :src="drawFeatureInfoPayload.iconSrc"
                                    alt=""
                                    class="max-h-12 max-w-18 object-contain rounded-sm border border-sem-border bg-sem-surface-muted/50"
                                />
                            </div>
                            <div class="flex items-center gap-0.5 ml-auto shrink-0">
                                <button
                                    v-if="!drawFeatureInfoEditing && canEditSelectedDrawFeature"
                                    type="button"
                                    class="p-1 rounded-md text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted"
                                    :title="$t('map.feature_edit')"
                                    @click.stop="startDrawFeatureInfoEdit"
                                >
                                    <MaterialDesignIcon icon-name="pencil" class="size-3.5" />
                                </button>
                                <button
                                    type="button"
                                    class="p-1 rounded-md text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted"
                                    :title="$t('common.close')"
                                    @click.stop="clearDrawFeatureSelection"
                                >
                                    <MaterialDesignIcon icon-name="close" class="size-3.5" />
                                </button>
                            </div>
                        </div>
                        <template v-if="drawFeatureInfoEditing">
                            <label
                                class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-wider mb-0.5"
                            >
                                {{ $t("map.feature_name") }}
                            </label>
                            <input
                                v-model="drawFeatureEditName"
                                type="text"
                                class="w-full mb-2 px-2 py-1.5 text-xs rounded-lg border border-sem-border bg-sem-surface text-sem-fg"
                            />
                            <label
                                class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-wider mb-0.5"
                            >
                                {{ $t("map.feature_description") }}
                            </label>
                            <textarea
                                v-model="drawFeatureEditDescription"
                                rows="5"
                                class="w-full mb-2 px-2 py-1.5 text-[11px] rounded-lg border border-sem-border bg-sem-surface text-sem-fg resize-y"
                            ></textarea>
                            <div class="flex justify-end gap-2">
                                <button
                                    type="button"
                                    class="px-2 py-1 text-[10px] font-semibold rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted"
                                    @click.stop="cancelDrawFeatureInfoEdit"
                                >
                                    {{ $t("common.cancel") }}
                                </button>
                                <button
                                    type="button"
                                    class="px-2 py-1 text-[10px] font-semibold rounded-lg bg-sem-action-primary text-sem-action-primary-text hover:bg-sem-info"
                                    @click.stop="saveDrawFeatureInfoEdit"
                                >
                                    {{ $t("common.save") }}
                                </button>
                            </div>
                        </template>
                        <template v-else>
                            <div
                                v-if="drawFeatureInfoPayload.name"
                                class="text-xs font-bold text-sem-fg leading-snug mb-1"
                            >
                                {{ drawFeatureInfoPayload.name }}
                            </div>
                            <div
                                v-if="drawFeatureInfoPayload.description && !drawFeatureInfoPayload.descriptionIsHtml"
                                class="text-[11px] text-sem-fg-muted whitespace-pre-wrap wrap-break-word leading-snug"
                            >
                                <template
                                    v-for="(part, idx) in splitTextWithLinks(drawFeatureInfoPayload.description)"
                                    :key="'d' + idx"
                                >
                                    <a
                                        v-if="part.kind === 'link'"
                                        :href="part.href"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        class="text-sem-info underline break-all"
                                        >{{ part.text }}</a
                                    >
                                    <span v-else>{{ part.text }}</span>
                                </template>
                            </div>
                            <!-- eslint-disable vue/no-v-html -- sanitized via drawFeatureDescriptionSanitized -->
                            <div
                                v-else-if="drawFeatureDescriptionSanitized"
                                class="min-w-0 text-[11px] text-sem-fg-muted prose prose-sm dark:prose-invert max-w-none leading-snug wrap-break-word [&_*]:bg-transparent! [&_*]:text-inherit!"
                                v-html="drawFeatureDescriptionSanitized"
                            ></div>
                            <!-- eslint-enable vue/no-v-html -->
                            <dl
                                v-if="drawFeatureInfoPayload.extended.length"
                                class="mt-2 space-y-1.5 border-t border-sem-border pt-2"
                            >
                                <template v-for="row in drawFeatureInfoPayload.extended" :key="row.key">
                                    <div
                                        class="grid grid-cols-[minmax(0,38%)_1fr] gap-x-2 gap-y-0.5 text-[10px] min-w-0"
                                    >
                                        <dt class="font-semibold text-sem-fg-muted wrap-break-word" :title="row.key">
                                            {{ row.key }}
                                        </dt>
                                        <dd class="text-sem-fg m-0 wrap-break-word min-w-0">
                                            <template
                                                v-for="(part, idx) in splitTextWithLinks(row.value)"
                                                :key="row.key + idx"
                                            >
                                                <a
                                                    v-if="part.kind === 'link'"
                                                    :href="part.href"
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    class="text-sem-info underline break-all"
                                                    >{{ part.text }}</a
                                                >
                                                <span v-else>{{ part.text }}</span>
                                            </template>
                                        </dd>
                                    </div>
                                </template>
                            </dl>
                        </template>
                    </template>
                </div>
            </div>

            <!-- context menu -->
            <ContextMenuPanel
                v-click-outside="{ handler: closeContextMenu, capture: true }"
                :show="showContextMenu"
                :x="contextMenuPos.x"
                :y="contextMenuPos.y"
                panel-class="z-120 overflow-hidden text-sm"
            >
                <template #header>
                    <div class="px-3 py-2 font-semibold border-b border-sem-border text-sem-fg-secondary">
                        {{ contextMenuFeature ? "Feature actions" : "Map actions" }}
                    </div>
                </template>
                <ContextMenuItem
                    v-if="contextMenuFeature && isEditableDrawFeature(contextMenuFeature)"
                    @click="contextSelectFeature"
                >
                    <MaterialDesignIcon icon-name="cursor-default" class="size-4" />
                    Select / Move
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="contextMenuFeature && isEditableDrawFeature(contextMenuFeature)"
                    @click="contextEditFeatureInfo"
                >
                    <MaterialDesignIcon icon-name="pencil" class="size-4" />
                    {{ $t("map.feature_edit") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="contextMenuFeature && isEditableDrawFeature(contextMenuFeature)"
                    @click="contextAddNote"
                >
                    <MaterialDesignIcon icon-name="note-edit" class="size-4" />
                    Add / Edit Note
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="contextMenuFeature && isEditableDrawFeature(contextMenuFeature)"
                    item-class="text-sem-danger"
                    @click="contextDeleteFeature"
                >
                    <MaterialDesignIcon icon-name="delete" class="size-4" />
                    Delete
                </ContextMenuItem>
                <ContextMenuItem @click="contextCopyCoords">
                    <MaterialDesignIcon icon-name="crosshairs-gps" class="size-4" />
                    {{ $t("map.copy_coords") }}
                </ContextMenuItem>
                <ContextMenuItem @click="contextPingHere">
                    <MaterialDesignIcon icon-name="send" class="size-4" />
                    {{ $t("map.ping_here") }}
                </ContextMenuItem>
                <ContextMenuItem v-if="!contextMenuFeature" @click="contextClearMap">
                    <MaterialDesignIcon icon-name="delete-sweep" class="size-4" />
                    Clear drawings
                </ContextMenuItem>
                <ContextMenuDivider />
                <div class="px-3 py-2 border-t border-sem-border space-y-1 max-w-[18rem]">
                    <div class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted mb-1">
                        {{ $t("map.context_coords") }}
                    </div>
                    <button
                        v-for="row in contextMenuCoordRows"
                        :key="row.format"
                        type="button"
                        class="w-full text-left rounded-md px-1.5 py-1 hover:bg-sem-surface-muted transition-colors"
                        :title="$t('map.copy_coords_format', { format: row.label })"
                        @click="contextCopyCoordFormat(row.format)"
                    >
                        <div class="text-[9px] uppercase tracking-wider text-sem-fg-muted">{{ row.label }}</div>
                        <div class="text-[11px] font-mono text-sem-fg tabular-nums break-all leading-snug">
                            {{ row.text || "…" }}
                        </div>
                    </button>
                </div>
            </ContextMenuPanel>

            <!-- loading skeleton for map -->
            <div v-if="!isMapLoaded" class="absolute inset-0 z-0 bg-slate-100 dark:bg-sem-surface animate-pulse">
                <div class="grid grid-cols-4 grid-rows-4 h-full w-full gap-1 p-1 opacity-20">
                    <div v-for="i in 16" :key="i" class="bg-slate-300 dark:bg-sem-surface-muted rounded-lg"></div>
                </div>
            </div>

            <!-- offline mode with no basemap: friendly empty state with actions -->
            <div
                v-if="offlineEnabled && isMapLoaded && !hasOfflineMap"
                class="absolute inset-0 z-15 flex items-center justify-center p-4 pointer-events-none"
            >
                <div
                    class="pointer-events-auto max-w-sm w-full bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border rounded-2xl shadow-2xl p-5 text-center space-y-3"
                >
                    <MaterialDesignIcon icon-name="map-outline" class="size-10 mx-auto text-sem-fg-muted" />
                    <p class="text-sm text-sem-fg leading-snug">
                        {{ $t("map.offline_empty_hint") }}
                    </p>
                    <div class="flex flex-col gap-2 pt-1">
                        <button type="button" class="primary-chip w-full justify-center" @click="restoreStarterTiles">
                            {{ $t("map.restore_starter_tiles") }}
                        </button>
                        <button
                            type="button"
                            class="secondary-chip w-full justify-center"
                            @click="triggerMbtilesUpload"
                        >
                            {{ $t("map.upload_offline_map") }}
                        </button>
                        <button
                            type="button"
                            class="w-full px-3 py-2 rounded-xl text-sm font-medium text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted transition-colors focus-ring-sem"
                            @click="toggleOffline(false)"
                        >
                            {{ $t("map.online_mode") }}
                        </button>
                    </div>
                </div>
            </div>

            <MapMarkerPanel
                v-if="selectedMarker"
                :marker="selectedMarker"
                :mini-chat-open="isMiniChatOpen"
                :coordinate-format="coordinateFormat"
                :geo-wasm-epoch="geoWasmEpoch"
                :ref-lon="currentCenter?.[0] || 0"
                :ref-lat="currentCenter?.[1] || 0"
                @close="selectedMarker = null"
                @toggle-tracking="toggleTracking"
                @toggle-mini-chat="isMiniChatOpen = !isMiniChatOpen"
            />

            <MapClusterPanel
                v-if="selectedCluster && !selectedMarker"
                :cluster="selectedCluster"
                @close="closeClusterPanel"
                @select="selectClusterItem"
            />

            <MapExportInstructions
                v-if="isExportMode && !selectedBbox"
                :presets="exportRegionPresets"
                @select-preset="applyExportRegionPreset"
            />

            <MapExportConfigPanel
                v-if="isExportMode && selectedBbox"
                v-model:min-zoom="exportMinZoom"
                v-model:max-zoom="exportMaxZoom"
                :estimated-tiles="estimatedTiles"
                :exporting="isExporting"
                :tile-limit-exceeded="exportTileLimitExceeded"
                @cancel="cancelExport"
                @start="startExport"
            />

            <MapExportProgressPanel
                v-if="exportStatus"
                :status="exportStatus"
                :export-id="exportId"
                @dismiss="exportStatus = null"
                @cancel="cancelActiveExport"
                @show-offline-maps="isSettingsOpen = true"
            />

            <MapLoadingOverlay v-if="isUploading" />

            <div
                v-if="showMapPingModal"
                class="fixed inset-0 z-200 flex items-center justify-center bg-black/40 p-4"
                role="dialog"
                aria-modal="true"
                @click.self="showMapPingModal = false"
            >
                <div
                    class="bg-sem-surface rounded-xl shadow-2xl max-w-md w-full p-4 border border-sem-border text-sem-fg"
                >
                    <div class="flex items-center justify-between mb-3">
                        <h3 class="font-bold text-lg">{{ $t("map.ping_modal_title") }}</h3>
                        <button
                            type="button"
                            class="p-1 rounded-lg hover:bg-sem-surface-muted"
                            @click="showMapPingModal = false"
                        >
                            <MaterialDesignIcon icon-name="close" class="size-5" />
                        </button>
                    </div>
                    <p class="text-xs text-sem-fg-muted mb-2">
                        {{ mapPingSummary }}
                    </p>
                    <label class="block text-[10px] font-bold text-sem-fg-muted uppercase mb-1">{{
                        $t("map.ping_destination")
                    }}</label>
                    <select
                        v-model="pingDestinationHash"
                        class="w-full mb-2 bg-sem-surface border border-sem-border rounded-lg px-3 py-2 text-sm text-sem-fg"
                    >
                        <option value="">{{ $t("map.ping_pick_conversation") }}</option>
                        <option v-for="p in conversationOptions" :key="p.hash" :value="p.hash">
                            {{ p.label }}
                        </option>
                    </select>
                    <button
                        type="button"
                        class="w-full py-2 mb-3 text-sm font-bold bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg"
                        :disabled="!pingDestinationHash"
                        @click="sendMapPing"
                    >
                        {{ $t("map.ping_send") }}
                    </button>
                    <button
                        type="button"
                        class="w-full py-2 text-sm font-semibold bg-sem-surface-muted rounded-lg"
                        @click="showMapPingModal = false"
                    >
                        {{ $t("common.cancel") }}
                    </button>
                </div>
            </div>

            <!-- bottom-right chrome row: scale line sits left of the attribution chip so they can never overlap. On small screens only the attribution shows, above the zoom pill -->
            <div
                class="absolute bottom-4 right-4 z-10 flex items-end justify-end gap-2 pointer-events-none max-sm:bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] max-sm:right-3"
            >
                <div
                    v-show="!isMobileScreen"
                    ref="scaleLineMount"
                    class="ol-scale-line-host pointer-events-auto min-w-[120px] max-w-[min(55vw,14rem)]"
                    :class="{ 'ol-scale-line-host--dark-basemap': isDarkRasterBasemap }"
                ></div>
                <div
                    ref="attributionMount"
                    class="ol-attribution-mount pointer-events-auto min-w-0 max-sm:max-w-[34vw]"
                ></div>
            </div>

            <!-- map info overlay (north + metadata + coords) -->
            <div
                class="absolute bottom-4 left-4 z-10 flex flex-col gap-2 pointer-events-none max-w-[min(100vw-2rem,22rem)] max-sm:max-w-[60vw] max-sm:left-2 max-sm:gap-1 max-sm:bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
            >
                <div
                    class="flex flex-col items-center justify-end text-sem-fg bg-sem-surface dark:bg-sem-surface border border-sem-border rounded-lg px-2 py-1 shadow-xs pointer-events-auto w-fit"
                    :title="$t('map.north_up')"
                >
                    <div
                        class="flex flex-col items-center justify-end origin-center"
                        :style="northIndicatorRotateStyle"
                    >
                        <span class="text-[10px] font-black leading-none">N</span>
                        <MaterialDesignIcon icon-name="navigation" class="size-5 text-sem-accent -mb-0.5" />
                    </div>
                </div>
                <div
                    v-if="showMetadataBadge"
                    class="bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border p-2 rounded-lg text-xs text-sem-fg-muted pointer-events-auto shadow-xs"
                >
                    <div class="font-semibold text-sem-fg mb-1">
                        {{ metadata.name }}
                    </div>
                    <div
                        v-if="metadata.attribution"
                        class="max-w-xs overflow-hidden text-ellipsis whitespace-nowrap"
                        :title="metadata.attribution"
                    >
                        {{ metadata.attribution }}
                    </div>
                </div>

                <!-- Coordinate readout -->
                <div
                    data-testid="map-coord-readout"
                    class="bg-sem-surface dark:bg-sem-surface backdrop-blur-sm border border-sem-border p-2 rounded-lg text-xs text-sem-fg-muted pointer-events-auto shadow-xs flex flex-col space-y-0.5 min-w-[11rem] max-sm:min-w-0 max-sm:max-w-[72vw] max-sm:flex-row max-sm:items-center max-sm:gap-1.5 max-sm:space-y-0 max-sm:p-1.5"
                >
                    <div class="flex items-center justify-between gap-2 mb-0.5 max-sm:mb-0 max-sm:shrink-0">
                        <label
                            class="opacity-50 uppercase tracking-tighter shrink-0 max-sm:hidden"
                            for="map-coord-format"
                            >{{ $t("map.coordinate_format") }}</label
                        >
                        <select
                            id="map-coord-format"
                            v-model="coordinateFormat"
                            class="bg-transparent text-sem-fg text-xs font-medium border border-sem-border rounded pl-1.5 pr-5 py-0.5 h-7 max-w-[8.5rem] min-w-[5.5rem] max-sm:min-w-0 max-sm:max-w-[5.25rem] max-sm:h-6 max-sm:text-[10px]"
                            @change="onCoordinateFormatChange"
                        >
                            <option value="wgs84">{{ $t("map.coord_format_wgs84") }}</option>
                            <option value="utm">{{ $t("map.coord_format_utm") }}</option>
                            <option value="mgrs">{{ $t("map.coord_format_mgrs") }}</option>
                            <option value="olc">{{ $t("map.coord_format_olc") }}</option>
                        </select>
                    </div>
                    <div v-if="coordinateFormat === 'wgs84'" class="flex flex-col space-y-0.5 max-sm:hidden">
                        <div class="flex justify-between space-x-4">
                            <span class="opacity-50 uppercase tracking-tighter">{{ $t("map.coord_lat") }}</span>
                            <span class="text-sem-fg tabular-nums">{{
                                displayCoords ? displayCoords[1].toFixed(6) : "--"
                            }}</span>
                        </div>
                        <div class="flex justify-between space-x-4">
                            <span class="opacity-50 uppercase tracking-tighter">{{ $t("map.coord_lon") }}</span>
                            <span class="text-sem-fg tabular-nums">{{
                                displayCoords ? displayCoords[0].toFixed(6) : "--"
                            }}</span>
                        </div>
                    </div>
                    <div
                        v-if="coordinateFormat === 'wgs84'"
                        class="hidden max-sm:block text-sem-fg tabular-nums truncate leading-snug"
                    >
                        {{ displayCoords ? `${displayCoords[1].toFixed(5)}, ${displayCoords[0].toFixed(5)}` : "--" }}
                    </div>
                    <div
                        v-else
                        class="text-sem-fg tabular-nums break-all leading-snug max-sm:truncate max-sm:break-normal"
                    >
                        {{ formattedDisplayCoords }}
                    </div>
                </div>
            </div>

            <!-- controls overlay -->
            <div
                v-if="isSettingsOpen"
                ref="settingsPanel"
                class="absolute z-20 bg-sem-surface dark:bg-sem-surface backdrop-blur-xs rounded-xl shadow-2xl border border-sem-border overflow-hidden flex flex-col min-h-0 animate-in fade-in zoom-in-95 duration-200"
                :class="
                    settingsPanelPos
                        ? 'w-96 max-w-[min(100vw-2rem,28rem)] max-h-full'
                        : isMobileScreen
                          ? 'left-0 right-0 bottom-0 w-auto max-w-none max-h-[70dvh] rounded-b-none pb-[env(safe-area-inset-bottom,0px)]'
                          : 'top-14 right-4 w-96 max-w-[min(100vw-2rem,28rem)] max-h-full'
                "
                :style="
                    settingsPanelPos
                        ? { left: `${settingsPanelPos.left}px`, top: `${settingsPanelPos.top}px` }
                        : undefined
                "
            >
                <div
                    ref="settingsPanelHeader"
                    class="p-3 border-b border-sem-border flex items-center justify-between shrink-0 bg-sem-surface-muted/80 dark:bg-sem-surface/80 touch-none select-none cursor-grab active:cursor-grabbing"
                    @pointerdown="onSettingsPanelPointerDown"
                    @pointermove="onSettingsPanelPointerMove"
                    @pointerup="onSettingsPanelPointerUp"
                    @pointercancel="onSettingsPanelPointerUp"
                >
                    <div class="flex items-center space-x-2">
                        <MaterialDesignIcon icon-name="cog" class="size-4 text-gray-500 dark:text-sem-fg-secondary" />
                        <h3 class="font-bold text-sem-fg text-xs uppercase tracking-widest">
                            {{ $t("app.settings") }}
                        </h3>
                    </div>
                    <button
                        type="button"
                        class="p-1 hover:bg-sem-surface-muted hover:bg-sem-surface-muted rounded-lg transition-colors text-gray-500 dark:text-sem-fg-secondary cursor-pointer"
                        @pointerdown.stop
                        @click="isSettingsOpen = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-4" />
                    </button>
                </div>

                <div class="p-3 space-y-4 overflow-y-auto scrollbar-thin flex-1">
                    <div class="grid grid-cols-2 gap-2">
                        <button
                            class="flex items-center justify-center space-x-1.5 px-2 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight shadow-xs active:scale-95"
                            @click="setAsDefaultView"
                        >
                            <MaterialDesignIcon icon-name="pin" class="size-3" />
                            <span>{{ $t("map.set_as_default") }}</span>
                        </button>
                        <label
                            class="flex items-center justify-center space-x-1.5 px-2 py-2 bg-sem-surface-muted hover:bg-sem-surface-muted hover:bg-sem-surface-muted text-sem-fg-muted rounded-lg transition-all text-[10px] font-bold uppercase tracking-tight"
                        >
                            <input v-model="clusterMarkersEnabled" type="checkbox" class="rounded-sm" />
                            <span>{{ $t("map.cluster_markers") }}</span>
                        </label>
                    </div>

                    <!-- Online sources (clearnet). Collapsed by default when offline. -->
                    <details class="space-y-2 group" :open="!offlineEnabled">
                        <summary
                            class="flex items-center justify-between cursor-pointer list-none text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest select-none"
                        >
                            <span>{{ $t("map.online_sources") }}</span>
                            <MaterialDesignIcon
                                icon-name="chevron-down"
                                class="size-4 transition-transform group-open:rotate-180"
                            />
                        </summary>
                        <div class="space-y-2 pt-1">
                            <p class="text-[9px] text-sem-fg-muted leading-snug">
                                {{ $t("map.online_sources_hint") }}
                            </p>
                            <div class="grid grid-cols-3 gap-1">
                                <button
                                    v-for="style in [
                                        {
                                            id: 'planet-pmtiles',
                                            label: 'PMTiles',
                                            title: $t('map.tile_source_planet_pmtiles'),
                                        },
                                        { id: 'osm', label: 'OSM' },
                                        { id: 'openfreemap', label: 'OFM' },
                                        { id: 'carto-dark', label: 'Dark' },
                                        { id: 'carto-voyager', label: 'Voy' },
                                        { id: 'carto-light', label: 'Lite' },
                                    ]"
                                    :key="style.id"
                                    :title="style.title || style.label"
                                    class="py-1.5 text-[8px] font-bold uppercase rounded-md transition-all border leading-tight"
                                    :class="
                                        (style.id === 'planet-pmtiles' && tileServerUrl.includes('s3.quad4.io')) ||
                                        (style.id === 'openfreemap' &&
                                            tileServerUrl.includes('tiles.openfreemap.org/styles/')) ||
                                        (style.id === 'osm' && tileServerUrl.includes('openstreetmap.org')) ||
                                        (style.id === 'carto-dark' &&
                                            tileServerUrl.includes('basemaps.cartocdn.com/dark_all')) ||
                                        (style.id === 'carto-voyager' &&
                                            tileServerUrl.includes('rastertiles/voyager')) ||
                                        (style.id === 'carto-light' &&
                                            tileServerUrl.includes('basemaps.cartocdn.com/light_all'))
                                            ? 'bg-sem-action-primary border-sem-info text-sem-action-primary-text shadow-xs ring-2 ring-sem-info/50'
                                            : 'bg-sem-surface border-sem-border text-sem-fg-muted hover:bg-sem-surface-muted'
                                    "
                                    @click="setTileServer(style.id)"
                                >
                                    {{ style.label }}
                                </button>
                            </div>

                            <div class="space-y-1">
                                <label class="text-[9px] font-bold text-sem-fg-muted uppercase flex items-center">
                                    <MaterialDesignIcon icon-name="gpu" class="size-3 mr-1" />
                                    {{ $t("map.basemap_renderer") }}
                                </label>
                                <div class="grid grid-cols-4 gap-1">
                                    <button
                                        v-for="mode in basemapRendererModes"
                                        :key="mode"
                                        :title="$t(`map.basemap_renderer_${mode}`)"
                                        class="py-1.5 text-[8px] font-bold uppercase rounded-md transition-all border leading-tight"
                                        :class="
                                            basemapRenderer === mode
                                                ? 'bg-sem-action-primary border-sem-info text-sem-action-primary-text shadow-xs ring-2 ring-sem-info/50'
                                                : 'bg-sem-surface border-sem-border text-sem-fg-muted hover:bg-sem-surface-muted'
                                        "
                                        @click="setBasemapRenderer(mode)"
                                    >
                                        {{ $t(`map.basemap_renderer_${mode}`) }}
                                    </button>
                                </div>
                            </div>

                            <div class="space-y-1">
                                <label class="text-[9px] font-bold text-sem-fg-muted uppercase flex items-center">
                                    <MaterialDesignIcon icon-name="link-variant" class="size-3 mr-1" />
                                    Tile Server URL
                                </label>
                                <input
                                    v-model="tileServerUrl"
                                    type="text"
                                    class="w-full bg-sem-surface-muted/80 dark:bg-sem-surface border border-sem-border rounded-lg px-2 py-1.5 text-[10px] text-sem-fg font-mono focus:ring-1 focus:ring-sem-accent transition-all outline-hidden"
                                    :placeholder="$t('map.tile_server_url_placeholder')"
                                    @blur="saveTileServerUrl"
                                />
                            </div>

                            <div class="space-y-1">
                                <label class="text-[9px] font-bold text-sem-fg-muted uppercase flex items-center">
                                    <MaterialDesignIcon icon-name="magnify" class="size-3 mr-1" />
                                    Geocoder API
                                </label>
                                <input
                                    v-model="nominatimApiUrl"
                                    type="text"
                                    class="w-full bg-sem-surface-muted/80 dark:bg-sem-surface border border-sem-border rounded-lg px-2 py-1.5 text-[10px] text-sem-fg font-mono focus:ring-1 focus:ring-sem-accent transition-all outline-hidden"
                                    :placeholder="$t('map.nominatim_api_url_placeholder')"
                                    @blur="saveNominatimApiUrl"
                                />
                            </div>
                        </div>
                    </details>

                    <!-- Live Tracking -->
                    <div class="space-y-2">
                        <div class="flex items-center justify-between">
                            <label class="text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest"
                                >Live Tracking</label
                            >
                            <div class="h-px flex-1 bg-sem-surface-muted ml-3"></div>
                        </div>
                        <div v-if="trackedPeers.length === 0" class="text-[10px] text-sem-fg-muted italic px-2">
                            No peers currently being tracked.
                        </div>
                        <div v-else class="space-y-1">
                            <div
                                v-for="peer in trackedPeers"
                                :key="peer.destination_hash"
                                class="flex items-center justify-between p-2 bg-sem-surface-muted/50 rounded-lg group"
                            >
                                <div class="flex flex-col min-w-0">
                                    <span class="text-[10px] font-bold text-sem-fg truncate">
                                        {{
                                            peers[peer.destination_hash]?.display_name ||
                                            peer.destination_hash.substring(0, 8)
                                        }}
                                    </span>
                                    <span class="text-[8px] text-sem-fg-muted font-mono">
                                        {{ peer.destination_hash }}
                                    </span>
                                </div>
                                <button
                                    class="p-1 text-sem-danger hover:text-sem-danger transition-colors opacity-0 group-hover:opacity-100"
                                    title="Stop Tracking"
                                    @click="toggleTracking(peer.destination_hash)"
                                >
                                    <MaterialDesignIcon icon-name="close-circle" class="size-3" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Footer Stats -->
                <div class="p-2.5 bg-sem-surface-muted/50 border-t border-sem-border shrink-0">
                    <div class="grid grid-cols-3 gap-2">
                        <div class="flex flex-col items-center">
                            <span class="text-[8px] font-black text-sem-fg-muted uppercase tracking-tighter mb-0.5"
                                >Zoom</span
                            >
                            <span class="text-[10px] font-bold text-sem-fg-muted leading-none tabular-nums">{{
                                Number.isFinite(currentZoom) ? currentZoom.toFixed(1) : "--"
                            }}</span>
                        </div>
                        <div class="flex flex-col items-center border-x border-sem-border col-span-2 px-1">
                            <span class="text-[8px] font-black text-sem-fg-muted uppercase tracking-tighter mb-0.5">{{
                                $t("map.coordinate_format")
                            }}</span>
                            <span
                                class="text-[9px] font-bold text-sem-fg-muted leading-tight tabular-nums text-center break-all"
                                >{{
                                    coordinateFormat === "wgs84"
                                        ? displayCoords
                                            ? `${displayCoords[1].toFixed(4)}, ${displayCoords[0].toFixed(4)}`
                                            : "--"
                                        : formattedDisplayCoords
                                }}</span
                            >
                        </div>
                    </div>
                </div>
            </div>

            <div
                v-if="isMapToolsOpen"
                class="absolute z-20 bg-sem-surface dark:bg-sem-surface backdrop-blur-xs rounded-xl shadow-2xl border border-sem-border overflow-hidden flex flex-col min-h-0"
                :class="
                    isMobileScreen
                        ? 'left-0 right-0 bottom-0 w-auto max-h-[70dvh] rounded-b-none pb-[env(safe-area-inset-bottom,0px)]'
                        : 'top-14 right-4 w-96 max-h-[min(36rem,calc(100%-4rem))]'
                "
            >
                <div class="p-3 border-b border-sem-border flex items-center justify-between shrink-0">
                    <h3 class="font-bold text-sem-fg text-xs uppercase tracking-widest">
                        {{ $t("map.side_panel") }}
                    </h3>
                    <button
                        type="button"
                        class="p-1 hover:bg-sem-surface-muted hover:bg-sem-surface-muted rounded-lg"
                        @click="isMapToolsOpen = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-4" />
                    </button>
                </div>
                <MapSidePanel
                    class="flex-1 min-h-0"
                    :draw-source="drawSource"
                    :has-vector-draw-features="hasVectorDrawFeatures"
                    :map-ready="Boolean(map)"
                    :offline-enabled="offlineEnabled"
                    :caching-enabled="cachingEnabled"
                    :mbtiles-list="mbtilesList"
                    :mbtiles-dir="mbtilesDir"
                    :has-offline-map="hasOfflineMap"
                    :announce-listen-enabled="announceListenEnabled"
                    :announce-listen-busy="announceListenBusy"
                    @overlays-changed="onRemoteOverlaysChanged"
                    @import-features="onVectorExchangeImport"
                    @import-error="onVectorExchangeImportError"
                    @export-geojson="exportVectorGeoJson"
                    @export-kml="exportVectorKml"
                    @export-kmz="exportVectorKmz"
                    @export-gpx="exportVectorGpx"
                    @export-overlay="onRemoteOverlayExport"
                    @copy-overlay-to-drawings="onRemoteOverlayCopyToDrawings"
                    @overlay-error="onRemoteOverlayError"
                    @toggle-announce-listen="onToggleAnnounceListen"
                    @toggle-offline="toggleOffline"
                    @toggle-caching="toggleCaching"
                    @upload-mbtiles="triggerMbtilesUpload"
                    @set-active-mbtiles="setActiveMBTiles"
                    @delete-mbtiles="deleteMBTiles"
                    @save-mbtiles-dir="onSaveMbtilesDirFromPanel"
                    @clear-cache="clearCache"
                    @export-region="toggleExportMode"
                    @restore-starter="restoreStarterTiles"
                />
            </div>

            <div
                v-if="!offlineEnabled && showTileConnectivityBanner"
                class="absolute top-14 left-1/2 -translate-x-1/2 z-30 w-full max-w-md px-4 animate-in fade-in slide-in-from-top-4 duration-500"
            >
                <div
                    class="rounded-xl shadow-2xl p-4 flex items-start gap-3 border border-zinc-700/80 bg-sem-surface text-sem-fg border-sem-border dark:bg-sem-surface"
                >
                    <MaterialDesignIcon icon-name="wifi-off" class="size-6 shrink-0 mt-0.5 text-sem-warning" />
                    <div class="flex-1 min-w-0 space-y-2">
                        <p class="text-sm font-semibold leading-snug text-white">
                            {{ $t("map.tile_connectivity_title") }}
                        </p>
                        <p class="text-xs leading-relaxed text-sem-fg-secondary">
                            {{ $t("map.tile_connectivity_body") }}
                        </p>
                        <div class="flex flex-wrap gap-2 pt-1">
                            <button
                                type="button"
                                class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sem-action-primary hover:bg-sem-info text-sem-action-primary-text transition-colors"
                                @click="retryMapTiles"
                            >
                                {{ $t("map.tile_connectivity_retry") }}
                            </button>
                            <button
                                v-if="hasOfflineMap"
                                type="button"
                                class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sem-surface-muted hover:bg-zinc-600 text-white transition-colors"
                                @click="switchToOfflineFromTileBanner"
                            >
                                {{ $t("map.tile_connectivity_use_offline") }}
                            </button>
                            <button
                                type="button"
                                class="px-3 py-1.5 rounded-lg text-xs font-semibold text-sem-fg-secondary hover:bg-sem-surface transition-colors"
                                @click="dismissTileConnectivityBanner"
                            >
                                {{ $t("map.tile_connectivity_dismiss") }}
                            </button>
                            <button
                                type="button"
                                class="px-3 py-1.5 rounded-lg text-xs font-semibold text-sem-fg-muted hover:text-sem-fg transition-colors"
                                @click="
                                    dismissTileConnectivityBanner();
                                    isSettingsOpen = true;
                                "
                            >
                                {{ $t("map.settings") }}
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            <!-- onboarding tooltip -->
            <div
                v-if="showOnboardingTooltip"
                class="fixed inset-0 z-100 pointer-events-none"
                @click="dismissOnboardingTooltip"
            >
                <div class="absolute inset-0 bg-black/50 pointer-events-auto"></div>
                <div
                    ref="tooltipElement"
                    class="absolute bg-sem-surface rounded-xl shadow-2xl border border-sem-border p-4 pointer-events-auto max-w-xs sm:max-w-sm"
                    :style="tooltipStyle"
                >
                    <div class="flex items-start justify-between mb-2">
                        <h3 class="font-semibold text-sem-fg text-sm">
                            {{ $t("map.onboarding_title") }}
                        </h3>
                        <button class="text-sem-fg-muted hover:text-sem-fg" @click="dismissOnboardingTooltip">
                            <MaterialDesignIcon icon-name="close" class="size-4" />
                        </button>
                    </div>
                    <p class="text-sm text-sem-fg-muted mb-3">
                        {{ $t("map.onboarding_text") }}
                    </p>
                    <button
                        class="w-full px-3 py-2 bg-sem-info hover:bg-sem-action-primary text-sem-action-primary-text rounded-lg transition-colors text-sm font-medium"
                        @click="dismissOnboardingTooltip"
                    >
                        {{ $t("map.onboarding_got_it") }}
                    </button>
                </div>
                <svg
                    v-if="arrowPath && !isMobileScreen"
                    ref="arrowElement"
                    class="absolute pointer-events-none"
                    :style="arrowStyle"
                    :width="arrowSvgWidth"
                    :height="arrowSvgHeight"
                    :viewBox="`0 0 ${arrowSvgWidth} ${arrowSvgHeight}`"
                >
                    <path :d="arrowPath" stroke="#3b82f6" stroke-width="3" fill="none" marker-end="url(#arrowhead)" />
                    <defs>
                        <marker id="arrowhead" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto">
                            <polygon points="0 0, 10 3, 0 6" fill="#3b82f6" />
                        </marker>
                    </defs>
                </svg>
            </div>
        </div>

        <!-- save drawing modal -->
        <MapSaveDrawingModal
            ref="saveDrawingModal"
            :show="showSaveDrawingModal"
            :name="newDrawingName"
            @update:name="newDrawingName = $event"
            @close="showSaveDrawingModal = false"
            @save="saveDrawing"
        />

        <!-- load drawing modal -->
        <MapLoadDrawingModal
            :show="showLoadDrawingModal"
            :loading="isLoadingDrawings"
            :drawings="savedDrawings"
            @close="showLoadDrawingModal = false"
            @load="loadDrawing"
            @delete="deleteDrawing"
        />

        <!-- mobile note modal -->
        <MapMobileNoteModal
            :show="showNoteModal"
            :text="noteText"
            @update:text="noteText = $event"
            @close="closeNoteEditor"
            @save="saveNote"
            @delete="deleteNote"
        />
    </div>
</template>

<script setup>
import {
    ref,
    reactive,
    computed,
    watch,
    onMounted,
    onBeforeUnmount,
    nextTick,
    toRefs,
    markRaw,
    getCurrentInstance,
} from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useConfigStore } from "../../js/stores/configStore";

import "ol/ol.css";
import "../../js/mapVectorWebFonts.js";
import { apply as applyMapboxStyle } from "ol-mapbox-style";
import { buildLocalPmtilesBaseMapLayer, buildPlanetPmtilesBaseMapLayer } from "../../js/mapPmtilesBasemap.js";
import { buildMaplibreLocalPmtilesBaseMapLayer, buildMaplibrePlanetBaseMapLayer } from "../../js/mapMaplibreBasemap.js";
import {
    detectWebglSupport,
    getBasemapRendererSetting,
    setBasemapRendererSetting,
    resolveBasemapRenderer,
    MAP_BASEMAP_MODES,
} from "../../js/mapRenderCapability.js";
import OlMap from "ol/Map";
import View from "ol/View";
import LayerGroup from "ol/layer/Group";
import TileLayer from "ol/layer/Tile";
import VectorLayer from "ol/layer/Vector";
import XYZ from "ol/source/XYZ";
import TileState from "ol/TileState";
import VectorSource from "ol/source/Vector";
import Feature from "ol/Feature";
import Point from "ol/geom/Point";
import { getMdiIconPath } from "../../js/mdiIconNames.js";
import { Style, Fill, Stroke, Circle as CircleStyle } from "ol/style";
import { shared as olIconCache } from "ol/style/IconImageCache";
import { fromLonLat, toLonLat, transformExtent } from "ol/proj";
import { defaults as defaultControls } from "ol/control";
import ScaleLine from "ol/control/ScaleLine";
import DragBox from "ol/interaction/DragBox";
import Draw from "ol/interaction/Draw";
import Modify from "ol/interaction/Modify";
import Snap from "ol/interaction/Snap";
import Select from "ol/interaction/Select";
import Translate from "ol/interaction/Translate";
import { getArea, getLength } from "ol/sphere";
import { LineString, Polygon, Circle } from "ol/geom";
import { fromCircle } from "ol/geom/Polygon";
import { unByKey } from "ol/Observable";
import Overlay from "ol/Overlay";
import GeoJSON from "ol/format/GeoJSON";
import {
    extend as extendExtent,
    extendCoordinate,
    createEmpty as createEmptyExtent,
    isEmpty as isExtentEmpty,
} from "ol/extent";
import {
    extentDiagonal as computeExtentDiagonal,
    buildClusterItems as buildClusterItemsHelper,
    gridClusterCandidates,
} from "./internal/clusterUtils.js";
import { shouldPollKeepAliveEmbedded } from "../../js/keepAlivePoll.js";
import { MAP_TELEMETRY_MS, documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";
import { registerMapProvider, unregisterMapProvider } from "../../js/plugins/pluginMapBridge.js";
import { getDiscoveredIconName as getDiscoveredIconNameHelper } from "./internal/discoveredIcons.js";
import {
    dedupeDiscoveredMapNodes as dedupeDiscoveredMapNodesHelper,
    dedupeTelemetryMarkersForMap as dedupeTelemetryMarkersForMapHelper,
} from "./internal/mapDedupe.js";
import {
    BADGE_SCALE_HOVER,
    BADGE_SCALE_NORMAL,
    DEFAULT_DISCOVERED_FACE,
    DEFAULT_PEER_FACE,
    DEFAULT_PEER_GLYPH,
    getCachedClusterStyle,
    getCachedPeerBadgeStyle,
    shouldShowMarkerLabel,
} from "./internal/markerStyles.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import DOMPurify from "dompurify";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import TileCache from "../../js/TileCache";
import { mapViewStateKey } from "../../js/mapStateKeys.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import { publishPatchedConfig } from "../../js/settings/settingsConfigService.js";
import {
    COORD_FORMATS,
    ensureGeoCoordsReady,
    formatCoordinate,
    isValidLatLon,
    normalizeCoordinateFormat,
    parseCoordinateQuery,
    logGeoFallbackInfoOnce,
} from "../../js/mapGeoCoords.js";
import {
    attributionForTileUrl,
    detectRasterTileProviderId,
    nextRasterTileProviderId,
    TILE_PROVIDER_URLS,
    DEFAULT_TILE_SERVER_URL,
    PLANET_PM_TILES_URL,
    KNOWN_DEFAULT_BASEMAP_URLS,
} from "../../js/mapTileProviders.js";
import {
    fetchTileBlobWithRetry,
    fetchJsonWithRetry,
    buildGeocoderSearchUrl,
    buildGeocoderReverseUrl,
    parseGeocoderResponse,
    effectiveGeocoderBase,
    DEFAULT_GEOCODER_BASE_URL,
    neighborTileCoords,
    expandTileUrl,
    ResolvedTileJSON,
    NOMINATIM_FETCH_TIMEOUT_MS,
    NOMINATIM_FETCH_RETRIES,
    NOMINATIM_FETCH_RETRY_BASE_DELAY_MS,
} from "../../js/mapTileNetwork";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import MapClusterPanel from "./internal/MapClusterPanel.vue";
import MapMarkerPanel from "./internal/MapMarkerPanel.vue";
import MapDrawingToolbar from "./internal/MapDrawingToolbar.vue";
import MapBearingInstructions from "./internal/MapBearingInstructions.vue";
import MapSearchBar from "./internal/MapSearchBar.vue";
import MapExportInstructions from "./internal/MapExportInstructions.vue";
import MapExportConfigPanel from "./internal/MapExportConfigPanel.vue";
import MapExportProgressPanel from "./internal/MapExportProgressPanel.vue";
import MapLoadingOverlay from "./internal/MapLoadingOverlay.vue";
import MapSidePanel from "./internal/MapSidePanel.vue";
import MapSaveDrawingModal from "./internal/MapSaveDrawingModal.vue";
import MapLoadDrawingModal from "./internal/MapLoadDrawingModal.vue";
import MapMobileNoteModal from "./internal/MapMobileNoteModal.vue";
import { getAndroidPosition } from "../../js/androidLocation.js";
import { readGeoJsonToFeatures, writeFeaturesToGeoJson } from "../../js/mapExchange/geoJsonCodec.js";
import { readKmlToFeatures, writeFeaturesToKml } from "../../js/mapExchange/kmlCodec.js";
import { readKmzToFeatures, writeFeaturesToKmzBlob } from "../../js/mapExchange/kmzCodec.js";
import { readGpxToFeatures, writeFeaturesToGpx } from "../../js/mapExchange/gpxCodec.js";
import {
    applyFeatureMetadataEdits,
    getDrawFeatureMetadataPayload,
    getFeatureAnchorCoordinate,
    splitTextWithLinks,
} from "../../js/mapExchange/metadataUtils.js";
import { styleFromMcxProperties } from "../../js/mapExchange/styleFromProperties.js";
import { computeSegmentMetrics, buildBearingOverlayHtml, buildBearingLiveTooltipHtml } from "../../js/mapGeodesy.js";
import { isLocalMapServiceUrl } from "../../js/mapLocalUrl.js";
import * as lxmfApi from "../../js/api/lxmf.js";
import { useMapPing } from "../../js/map/useMapPing.js";

const DEFAULT_OSM_RASTER = DEFAULT_TILE_SERVER_URL;
const OFFLINE_MB_TILES_URL = apiPath("/map/tiles/{z}/{x}/{y}.png");
const OFFLINE_TRANSPARENT_TILE_PNG =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

const MAX_EXPORT_TILES = 200000;

const WORLD_MBTILES_BBOX = [-180, -85.051129, 180, 85.051129];

const MAP_FEATURE_HIT_TOLERANCE = 15;

defineOptions({ name: "MapPage" });

const props = defineProps({
    embedded: {
        type: Boolean,
        default: false,
    },
    tabStorageId: {
        type: String,
        default: "",
    },
    tabTitle: {
        type: String,
        default: "",
    },
    isActiveTab: {
        type: Boolean,
        default: true,
    },
});

const emit = defineEmits(["update-title"]);

const t = useTranslateUi();
const instance = getCurrentInstance();

function getRoute() {
    return instance?.proxy?.$route ?? { query: {}, name: undefined, meta: {} };
}

function getRouter() {
    return instance?.proxy?.$router;
}

let _persistedDrawings = null;
let _onPageHideFlush = null;
let _onVisibilityFlush = null;
let _mapVis = { hidden: false };
let _mapResume = { last: null };
let _onTelemetryVisibility = null;
let reloadInterval = null;
let onConfigUpdatedExternally = null;
let _unmounted = null;
let _prefetchTimer = null;
let _pointerMoveRaf = null;
let _pluginMapProviderId = null;
let _saveStateTimer = null;
let _pendingSaveResolvers = null;
let _mapBooted = false;
let _moveEndAttached = false;
let _forcedBasemapRenderer = null;
let _offlinePmtilesHeader = null;
let _offlineBoundsFitted = false;
let _drawListener = null;
let _lastCursorCoordsAt = 0;
let _pendingPointerPixel = null;
let _markerFeaturesByKey = null;
let exposedSetupState = null;

const fileInput = ref(null);
const mapToolsButton = ref(null);
const mapViewOverlayRoot = ref(null);
const mapDrawingToolbar = ref(null);
const searchContainer = ref(null);
const mapContainer = ref(null);
const noteOverlayElement = ref(null);
const drawFeatureInfoElement = ref(null);
const scaleLineMount = ref(null);
const attributionMount = ref(null);
const settingsPanel = ref(null);
const settingsPanelHeader = ref(null);
const tooltipElement = ref(null);
const arrowElement = ref(null);
const saveDrawingModal = ref(null);

const mapPingReturn = useMapPing({
    t: (key) => t(key),
    getLayers: () => layersTagForShare(),
});

const state = reactive({
    map: null,
    showMapToolbar: true,
    useTabToolbar: false,
    offlineEnabled: true,
    hasOfflineMap: false,
    metadata: null,
    isUploading: false,
    isMapDropTarget: false,
    isSettingsOpen: false,
    isMapToolsOpen: false,
    clusterMarkersEnabled: true,
    settingsPanelPos: null,
    settingsPanelDrag: null,
    currentCenter: [0, 0],
    currentZoom: 2,
    cursorCoords: null,
    coordinateFormat: "wgs84",
    geoWasmEpoch: 0,
    config: null,
    peers: {},

    // telemetry
    telemetryList: [],
    markerSource: null,
    markerLayer: null,
    historySource: null,
    historyLayer: null,
    selectedMarker: null,
    selectedCluster: null,
    isMiniChatOpen: false,
    queryMarker: null,
    discoveredMarkers: [],
    discoveredVisible: false,
    discoveredLoading: false,
    discoveredTypeFilter: "",

    // caching
    cachingEnabled: true,

    // tile server
    tileServerUrl: PLANET_PM_TILES_URL,
    basemapRenderer: getBasemapRendererSetting(),
    basemapRendererModes: MAP_BASEMAP_MODES,

    // search
    searchQuery: "",
    searchResults: [],
    isSearching: false,
    searchGeneration: 0,
    isSearchFocused: false,
    searchError: null,
    nominatimApiUrl: DEFAULT_GEOCODER_BASE_URL,
    searchTimeout: null,

    // export mode
    isExportMode: false,
    dragBox: null,
    selectedBbox: null,
    exportMinZoom: 0,
    exportMaxZoom: 10,
    isExporting: false,
    exportId: null,
    exportStatus: null,
    exportInterval: null,

    // onboarding
    showOnboardingTooltip: false,
    tooltipStyle: {},
    arrowStyle: {},
    arrowPath: null,
    arrowSvgWidth: 200,
    arrowSvgHeight: 200,
    isMobileScreen: false,
    isMobileSearchOpen: false,
    mapViewRotationRad: 0,

    // MBTiles management
    mbtilesList: [],
    mbtilesDir: "",
    isMapLoaded: false,
    tileErrorCount: 0,
    tileProvidersAttempted: [],
    tileFailoverInProgress: false,
    showTileConnectivityBanner: false,
    tileConnectivityBannerTimer: null,

    // remote overlay layers (id -> { source, layer })
    remoteOverlayLayers: {},
    remoteOverlayLoadGeneration: 0,

    // drawing tools
    draw: null,
    modify: null,
    snap: null,
    drawSource: null,
    drawLayer: null,
    drawType: null, // 'Point', 'LineString', 'Polygon', 'Circle' or null
    isDrawing: false,
    drawingTools: [
        { type: "Select", icon: "cursor-default" },
        { type: "Point", icon: "map-marker-plus" },
        { type: "LineString", icon: "vector-line" },
        { type: "Polygon", icon: "vector-polygon" },
        { type: "Circle", icon: "circle-outline" },
    ],

    // measurement
    isMeasuring: false,
    isBearingMode: false,
    bearingFromGps: false,
    bearingGpsMapCoord: null,
    bearingFirstMapCoord: null,
    bearingPreviewFeature: null,
    sketch: null,
    helpTooltipElement: null,
    helpTooltip: null,
    measureTooltipElement: null,
    measureTooltip: null,
    measurementOverlays: [],

    // drawing storage
    savedDrawings: [],

    // note editing
    editingFeature: null,
    noteText: "",
    hoveredFeature: null,
    hoveredMarker: null,
    noteOverlay: null,
    drawFeatureInfoOverlay: null,
    drawFeatureInfoPayload: null,
    drawFeatureInfoEditing: false,
    drawFeatureEditName: "",
    drawFeatureEditDescription: "",
    announceListenEnabled: false,
    announceListenBusy: false,
    showNoteModal: false,
    showSaveDrawingModal: false,
    newDrawingName: "",
    isLoadingDrawings: false,
    showLoadDrawingModal: false,
    styleCache: {},
    selectedFeature: null,
    select: null,
    translate: null,
    // context menu
    showContextMenu: false,
    contextMenuPos: { x: 0, y: 0 },
    contextMenuFeature: null,
    contextMenuCoord: null,

    exportRegionPresets: [
        { id: "world", bbox: WORLD_MBTILES_BBOX.slice(), minZoom: 0, maxZoom: 4 },
        { id: "europe", bbox: [-12, 35, 40, 72], minZoom: 0, maxZoom: 10 },
        { id: "north_america", bbox: [-170, 15, -50, 72], minZoom: 0, maxZoom: 10 },
        { id: "south_america", bbox: [-82, -56, -34, 14], minZoom: 0, maxZoom: 10 },
        { id: "africa", bbox: [-20, -36, 52, 38], minZoom: 0, maxZoom: 10 },
        { id: "asia", bbox: [25, -12, 145, 55], minZoom: 0, maxZoom: 10 },
        { id: "oceania", bbox: [110, -48, 179, 0], minZoom: 0, maxZoom: 10 },
    ],
});

const {
    map,
    showMapToolbar,
    useTabToolbar,
    offlineEnabled,
    hasOfflineMap,
    metadata,
    isUploading,
    isMapDropTarget,
    isSettingsOpen,
    isMapToolsOpen,
    clusterMarkersEnabled,
    settingsPanelPos,
    settingsPanelDrag,
    currentCenter,
    currentZoom,
    cursorCoords,
    coordinateFormat,
    geoWasmEpoch,
    config,
    peers,
    telemetryList,
    markerSource,
    markerLayer,
    historySource,
    historyLayer,
    selectedMarker,
    selectedCluster,
    isMiniChatOpen,
    queryMarker,
    discoveredMarkers,
    discoveredVisible,
    discoveredLoading,
    discoveredTypeFilter,
    cachingEnabled,
    tileServerUrl,
    basemapRenderer,
    basemapRendererModes,
    searchQuery,
    searchResults,
    isSearching,
    searchGeneration,
    isSearchFocused,
    searchError,
    nominatimApiUrl,
    searchTimeout,
    isExportMode,
    dragBox,
    selectedBbox,
    exportMinZoom,
    exportMaxZoom,
    isExporting,
    exportId,
    exportStatus,
    exportInterval,
    showOnboardingTooltip,
    tooltipStyle,
    arrowStyle,
    arrowPath,
    arrowSvgWidth,
    arrowSvgHeight,
    isMobileScreen,
    isMobileSearchOpen,
    mapViewRotationRad,
    mbtilesList,
    mbtilesDir,
    isMapLoaded,
    tileErrorCount,
    tileProvidersAttempted,
    tileFailoverInProgress,
    showTileConnectivityBanner,
    tileConnectivityBannerTimer,
    remoteOverlayLayers,
    remoteOverlayLoadGeneration,
    draw,
    modify,
    snap,
    drawSource,
    drawLayer,
    drawType,
    isDrawing,
    drawingTools,
    isMeasuring,
    isBearingMode,
    bearingFromGps,
    bearingGpsMapCoord,
    bearingFirstMapCoord,
    bearingPreviewFeature,
    sketch,
    helpTooltipElement,
    helpTooltip,
    measureTooltipElement,
    measureTooltip,
    measurementOverlays,
    savedDrawings,
    editingFeature,
    noteText,
    hoveredFeature,
    hoveredMarker,
    noteOverlay,
    drawFeatureInfoOverlay,
    drawFeatureInfoPayload,
    drawFeatureInfoEditing,
    drawFeatureEditName,
    drawFeatureEditDescription,
    announceListenEnabled,
    announceListenBusy,
    showNoteModal,
    showSaveDrawingModal,
    newDrawingName,
    isLoadingDrawings,
    showLoadDrawingModal,
    styleCache,
    selectedFeature,
    select,
    translate,
    showContextMenu,
    contextMenuPos,
    contextMenuFeature,
    contextMenuCoord,
    exportRegionPresets,
} = toRefs(state);

const discoveredTypes = computed(() => {
    const types = new Set();
    for (const f of discoveredMarkers.value) {
        const t = f.get("discovered")?.type;
        if (t) types.add(t);
    }
    return [...types].sort();
});

const filteredDiscoveredMarkers = computed(() => {
    if (!discoveredTypeFilter.value) {
        return discoveredMarkers.value;
    }
    return discoveredMarkers.value.filter((f) => (f.get("discovered")?.type || "") === discoveredTypeFilter.value);
});

const showMetadataBadge = computed(() => {
    if (!metadata.value || !metadata.value.name) {
        return false;
    }
    if (metadata.value.name.startsWith("Map Export")) {
        return false;
    }
    const path = String(metadata.value.path || "");
    return !path.endsWith("starter_world.mbtiles");
});

const mapStateKey = computed(() => {
    const identityHash = config.value?.identity_hash || useConfigStore().config?.identity_hash || null;
    return mapViewStateKey(identityHash, props.tabStorageId || null);
});

const popoutRouteType = computed(() => {
    if (getRoute()?.meta?.popoutType) {
        return getRoute().meta.popoutType;
    }
    return getRoute()?.query?.popout ?? getHashPopoutValue();
});

const isDarkRasterBasemap = computed(() => {
    const u = (tileServerUrl.value || "").toLowerCase();
    return u.includes("dark_all");
});

const isPopoutMode = computed(() => {
    return popoutRouteType.value === "map";
});

const trackedPeers = computed(() => {
    return telemetryList.value.filter((t) => t.is_tracking);
});

const estimatedTiles = computed(() => {
    if (!selectedBbox.value) return 0;
    const [minLon, minLat, maxLon, maxLat] = selectedBbox.value;
    if (!Number.isFinite(minLon) || !Number.isFinite(minLat) || !Number.isFinite(maxLon) || !Number.isFinite(maxLat)) {
        return 0;
    }
    let total = 0;
    const minZoom = Math.max(0, Math.floor(exportMinZoom.value));
    const maxZoom = Math.max(minZoom, Math.min(22, Math.floor(exportMaxZoom.value)));
    for (let z = minZoom; z <= maxZoom; z++) {
        const n = 2 ** z;
        const lonSpan = maxLon - minLon;
        let xCount;
        const x1 = lonToTileMin(minLon, z);
        const x2 = lonToTileMax(maxLon, z);
        if (lonSpan >= 360 - 1e-9) {
            xCount = n;
        } else if (lonSpan < 0) {
            xCount = n - x1 + (x2 + 1);
        } else {
            xCount = Math.max(0, x2 - x1 + 1);
        }
        const y1 = latToTile(maxLat, z);
        const y2 = latToTile(minLat, z);
        const yCount = Math.max(0, Math.abs(y2 - y1) + 1);
        total += xCount * yCount;
    }
    return Number.isFinite(total) ? total : 0;
});

const displayCoords = computed(() => {
    const c = cursorCoords.value || currentCenter.value;
    if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
        return c;
    }
    return null;
});

const formattedDisplayCoords = computed(() => {
    void geoWasmEpoch.value;
    const c = displayCoords.value;
    if (!c) {
        return "--";
    }
    const [lon, lat] = c;
    const res = formatCoordinate(lon, lat, coordinateFormat.value, {
        hasRef: true,
        refLat: currentCenter.value?.[1] || 0,
        refLon: currentCenter.value?.[0] || 0,
    });
    return res?.text || `${Number(lat).toFixed(6)}, ${Number(lon).toFixed(6)}`;
});

const northIndicatorRotateStyle = computed(() => {
    const r = mapViewRotationRad.value || 0;
    return {
        transform: `rotate(${-r}rad)`,
        transformOrigin: "center center",
    };
});

const contextMenuCoordRows = computed(() => {
    if (!contextMenuCoord.value) {
        return [];
    }
    const [lon, lat] = contextMenuCoord.value;
    const refLat = currentCenter.value?.[1] || lat;
    const refLon = currentCenter.value?.[0] || lon;
    return COORD_FORMATS.map((fmt) => {
        const formatted = formatCoordinate(lon, lat, fmt, {
            hasRef: true,
            refLat,
            refLon,
        });
        const label = fmt === "olc" ? "Plus Code" : fmt.toUpperCase();
        return {
            format: fmt,
            label,
            text: formatted?.text || "",
        };
    });
});

const hasVectorDrawFeatures = computed(() => {
    return Boolean(drawSource.value && drawSource.value.getFeatures().length > 0);
});

const exportTileLimitExceeded = computed(() => {
    return estimatedTiles.value > MAX_EXPORT_TILES;
});

const conversationOptions = computed(() => {
    const out = [];
    for (const c of Object.values(peers.value || {})) {
        const hash = c.destination_hash;
        if (!hash) {
            continue;
        }
        const name = (c.display_name || "").trim();
        const label = name ? `${name} (${hash.substring(0, 8)}…)` : hash;
        out.push({ hash, label });
    }
    out.sort((a, b) => a.label.localeCompare(b.label));
    return out;
});

const drawFeatureDescriptionSanitized = computed(() => {
    const p = drawFeatureInfoPayload.value;
    if (!p || !p.description?.trim() || !p.descriptionIsHtml) {
        return "";
    }
    return DOMPurify.sanitize(p.description, {
        USE_PROFILES: { html: true },
        FORBID_ATTR: ["style"],
    });
});

const canEditSelectedDrawFeature = computed(() => {
    return isEditableDrawFeature(selectedFeature.value);
});

function startTelemetryReloadInterval() {
    if (reloadInterval) {
        clearInterval(reloadInterval);
        reloadInterval = null;
    }
    if (documentIsHidden()) {
        return;
    }
    reloadInterval = setInterval(() => {
        if (documentIsHidden()) {
            clearInterval(reloadInterval);
            reloadInterval = null;
            return;
        }
        if (shouldPollTelemetry()) {
            fetchTelemetryMarkers();
        }
    }, MAP_TELEMETRY_MS);
}

function onWebsocketReconnected() {
    if (shouldPollTelemetry()) {
        fetchTelemetryMarkers();
    }
}

function shouldPollTelemetry() {
    return shouldPollKeepAliveEmbedded(props.embedded, props.isActiveTab);
}

function syncMapNorthIndicatorFromViewRotation() {
    if (!map.value) {
        return;
    }
    const view = map.value.getView();
    if (!view || typeof view.getRotation !== "function") {
        return;
    }
    mapViewRotationRad.value = view.getRotation();
}

function flushPendingMapStateSave() {
    if (_saveStateTimer) {
        clearTimeout(_saveStateTimer);
        _saveStateTimer = null;
    }
    if (!_pendingSaveResolvers || _pendingSaveResolvers.length === 0) {
        return;
    }
    const pending = _pendingSaveResolvers.slice();
    _pendingSaveResolvers = [];
    saveMapStateImmediate().then(
        () => pending.forEach((p) => p.resolve()),
        (e) => pending.forEach((p) => p.reject(e))
    );
}

function saveMapState() {
    if (!_pendingSaveResolvers) {
        _pendingSaveResolvers = [];
    }
    return new Promise((resolve, reject) => {
        _pendingSaveResolvers.push({ resolve, reject });
        if (_saveStateTimer) clearTimeout(_saveStateTimer);
        _saveStateTimer = setTimeout(async () => {
            const pending = _pendingSaveResolvers.slice();
            _pendingSaveResolvers = [];
            _saveStateTimer = null;
            try {
                await saveMapStateImmediate();
                pending.forEach((p) => p.resolve());
            } catch (e) {
                pending.forEach((p) => p.reject(e));
            }
        }, 150);
    });
}

async function saveMapStateImmediate() {
    try {
        let drawings = null;
        if (drawSource.value) {
            const format = new GeoJSON();
            const features = serializeFeatures(drawSource.value.getFeatures());
            drawings = format.writeFeatures(features, {
                dataProjection: "EPSG:4326",
                featureProjection: "EPSG:3857",
            });
        }
        const state = JSON.parse(
            JSON.stringify({
                center: currentCenter.value,
                zoom: currentZoom.value,
                offlineEnabled: offlineEnabled.value,
                tileServerUrl: tileServerUrl.value,
                drawings: drawings,
                telemetry: telemetryList.value,
            })
        );
        await TileCache.setMapState(mapStateKey.value, state);
        console.log("Map state persisted to cache, drawings size:", drawings ? drawings.length : 0);
    } catch (e) {
        console.error("Failed to save map state", e);
    }
}

async function getConfig() {
    try {
        const response = await window.api.get(apiPath("/config"));
        config.value = response.data.config;
        offlineEnabled.value = config.value.map_offline_enabled;
        announceListenEnabled.value = Boolean(config.value.announce_store_map_data);
        cachingEnabled.value =
            config.value.map_tile_cache_enabled !== undefined ? config.value.map_tile_cache_enabled : true;
        mbtilesDir.value = config.value.map_mbtiles_dir || "";
        const fmt = normalizeCoordinateFormat(config.value.map_coordinate_format);
        coordinateFormat.value = fmt;
        if (config.value.map_tile_server_url) {
            tileServerUrl.value = config.value.map_tile_server_url;
        }
        if (config.value.map_nominatim_api_url) {
            nominatimApiUrl.value = effectiveGeocoderBase(config.value.map_nominatim_api_url);
        }
    } catch (e) {
        console.error("Failed to load config", e);
    }
}

async function onCoordinateFormatChange() {
    const fmt = normalizeCoordinateFormat(coordinateFormat.value);
    coordinateFormat.value = fmt;
    if (fmt !== "wgs84") {
        await refreshGeoWasmEpoch();
    }
    try {
        await window.api.patch(apiPath("/config"), { map_coordinate_format: fmt });
        if (config.value) {
            config.value.map_coordinate_format = fmt;
        }
    } catch (e) {
        console.error("Failed to save coordinate format", e);
    }
}

async function refreshGeoWasmEpoch() {
    const ready = await ensureGeoCoordsReady();
    geoWasmEpoch.value += 1;
    logGeoFallbackInfoOnce();
    return ready;
}

async function loadMBTilesList() {
    try {
        const [mbtilesRes, pmtilesRes] = await Promise.all([
            window.api.get(apiPath("/map/mbtiles")),
            window.api.get(apiPath("/map/pmtiles")).catch(() => ({ data: [] })),
        ]);
        mbtilesList.value = [
            ...(Array.isArray(pmtilesRes.data) ? pmtilesRes.data : []),
            ...(Array.isArray(mbtilesRes.data) ? mbtilesRes.data : []),
        ];
    } catch (e) {
        console.error("Failed to load offline map list", e);
    }
}

async function setActiveMBTiles(filename) {
    try {
        await window.api.post(apiPath("/map/mbtiles/active"), { filename });
        await checkOfflineMap();
        await loadMBTilesList();
        ToastUtils.success(t("map.source_updated"));
    } catch {
        ToastUtils.error(t("map.failed_set_active"));
    }
}

function triggerMbtilesUpload() {
    const input = fileInput.value;
    if (input && typeof input.click === "function") {
        input.click();
    }
}

async function restoreStarterTiles() {
    try {
        await window.api.post(apiPath("/map/mbtiles/restore-starter"), {});
        await checkOfflineMap();
        await loadMBTilesList();
        ToastUtils.success(t("map.starter_restored"));
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("map.failed_restore_starter"));
    }
}

async function deleteMBTiles(filename) {
    if (!(await DialogUtils.confirm(t("map.delete_file_confirm", { name: filename })))) return;
    try {
        const route = filename.toLowerCase().endsWith(".pmtiles")
            ? `/map/pmtiles/${encodeURIComponent(filename)}`
            : `/map/mbtiles/${encodeURIComponent(filename)}`;
        await window.api.delete(apiPath(route));
        await loadMBTilesList();
        if (metadata.value && metadata.value.path && metadata.value.path.endsWith(filename)) {
            await checkOfflineMap();
        }
        ToastUtils.success(t("map.file_deleted"));
    } catch {
        ToastUtils.error(t("map.failed_delete_file"));
    }
}

async function saveMBTilesDir() {
    try {
        await window.api.patch(apiPath("/config"), {
            map_mbtiles_dir: mbtilesDir.value,
        });
        ToastUtils.success(t("map.storage_saved"));
        loadMBTilesList();
    } catch {
        ToastUtils.error(t("map.failed_save_storage"));
    }
}

function onSaveMbtilesDirFromPanel(value) {
    mbtilesDir.value = value;
    saveMBTilesDir();
}

async function bootMap() {
    if (_mapBooted) {
        return;
    }
    if (props.embedded && !props.isActiveTab) {
        return;
    }
    _mapBooted = true;
    try {
        await initMap();
    } catch (e) {
        _mapBooted = false;
        console.error("Map initialization failed", e);
        return;
    }
    if (telemetryList.value.length > 0) {
        updateMarkers();
    }
    if (_persistedDrawings && drawSource.value) {
        try {
            const features = readGeoJsonToFeatures(_persistedDrawings, "EPSG:3857");
            drawSource.value.addFeatures(features);
            rebuildMeasurementOverlays();
        } catch (e) {
            console.error("Failed to restore persisted drawings", e);
        }
        _persistedDrawings = null;
    }
    attachMapMoveEndListener();
    applyMapViewFromRoute();
}

function attachMapMoveEndListener() {
    if (!map.value || _moveEndAttached) {
        return;
    }
    _moveEndAttached = true;
    map.value.on("moveend", () => {
        const view = map.value.getView();
        // toLonLat and getZoom can return null or NaN, so keep
        // the last good values and never render garbage.
        const c = view && typeof view.getCenter === "function" ? toLonLat(view.getCenter()) : null;
        if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
            currentCenter.value = c;
        }
        const z = view && typeof view.getZoom === "function" ? view.getZoom() : null;
        if (Number.isFinite(z)) {
            currentZoom.value = z;
        }
        saveMapState();
        updateMarkers();
        scheduleTilePrefetch();
    });
}

function scheduleTilePrefetch() {
    if (_prefetchTimer) {
        clearTimeout(_prefetchTimer);
    }
    _prefetchTimer = setTimeout(() => {
        _prefetchTimer = null;
        prefetchViewportRing();
    }, 400);
}

async function prefetchViewportRing() {
    if (offlineEnabled.value || !cachingEnabled.value || !map.value) {
        return;
    }
    const url = (tileServerUrl.value || DEFAULT_OSM_RASTER).trim();
    if (!url.includes("{z}") || isOpenFreeMapStyleUrl(url)) {
        return;
    }
    const tiles = neighborTileCoords(currentCenter.value[0], currentCenter.value[1], currentZoom.value, 1);
    for (const t of tiles) {
        const src = expandTileUrl(url, t.z, t.x, t.y);
        if (!src) {
            continue;
        }
        try {
            const cached = await TileCache.getTile(src);
            if (cached) {
                continue;
            }
            const result = await fetchTileBlobWithRetry(src, { credentials: "omit" }, {});
            if (result.ok) {
                await TileCache.setTile(src, result.blob);
            }
        } catch {
            /* ignore prefetch failures */
        }
    }
}

async function initMap() {
    const parsedLat = parseFloat(config.value?.map_default_lat || 0);
    const parsedLon = parseFloat(config.value?.map_default_lon || 0);
    const parsedZoom = parseInt(config.value?.map_default_zoom || 2, 10);
    // Reject stored junk (e.g. non-numeric strings) instead of
    // seeding the view with NaN.
    const defaultLat = Number.isFinite(parsedLat) ? parsedLat : 0;
    const defaultLon = Number.isFinite(parsedLon) ? parsedLon : 0;
    const defaultZoom = Number.isFinite(parsedZoom) ? parsedZoom : 2;

    // Use saved state if available, otherwise use defaults
    const startCenter =
        currentCenter.value[0] !== 0 || currentCenter.value[1] !== 0
            ? fromLonLat(currentCenter.value)
            : fromLonLat([defaultLon, defaultLat]);
    const startZoom = currentZoom.value !== 2 ? currentZoom.value : defaultZoom;

    const baseLayer = await buildBaseMapLayer();
    // The component may have unmounted while the base layer awaited.
    if (_unmounted || !mapContainer.value) {
        return;
    }
    if (baseLayer && typeof baseLayer.once === "function") {
        // WebGL context creation or a context loss at runtime renders
        // the MapLibre layer blank. Rebuild once on the CPU path.
        baseLayer.once("maplibre-init-error", async () => {
            try {
                _forcedBasemapRenderer = "cpu";
                if (map.value) {
                    map.value.removeLayer(baseLayer);
                    const fallback = await buildBaseMapLayer();
                    map.value.getLayers().insertAt(0, fallback);
                }
            } catch (e) {
                console.warn("CPU basemap fallback after WebGL failure failed", e);
            }
        });
    }
    const mapPixelRatio = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
    map.value = new OlMap({
        target: mapContainer.value,
        layers: [baseLayer],
        view: new View({
            center: startCenter,
            zoom: startZoom,
        }),
        controls: defaultControls({
            attributionOptions: {
                collapsible: true,
                ...(attributionMount.value ? { target: attributionMount.value } : {}),
            },
            rotate: false,
        }),
        pixelRatio: mapPixelRatio,
        maxTilesLoading: 48,
    });
    // Test/debug handle so e2e specs can drive the view directly.
    window.__mcxMap = map.value;

    const mapView = map.value.getView();
    if (mapView && typeof mapView.on === "function" && typeof mapView.getRotation === "function") {
        mapView.on("change:rotation", syncMapNorthIndicatorFromViewRotation);
        syncMapNorthIndicatorFromViewRotation();
    }

    // setup drawing layer
    drawSource.value = new VectorSource();
    drawLayer.value = new VectorLayer({
        source: drawSource.value,
        updateWhileAnimating: false,
        updateWhileInteracting: false,
        style: (feature, resolution) => {
            const own = feature.getStyle();
            if (own != null) {
                if (typeof own === "function") {
                    return own(feature, resolution);
                }
                return own;
            }
            const fromProps = styleFromMcxProperties(feature);
            if (fromProps) {
                return fromProps;
            }
            const type = feature.get("type");
            const geometry = feature.getGeometry();
            const geomType = geometry ? geometry.getType() : null;

            if (type === "note" || geomType === "Point") {
                const isNote = type === "note";
                return createMarkerStyle({
                    iconColor: DEFAULT_PEER_GLYPH,
                    bgColor: isNote ? "#d97706" : "#2563eb",
                    label: isNote && feature.get("note") ? "Note" : "",
                    isStale: false,
                    iconPath: isNote
                        ? "M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zM6 20V4h7v5h5v11H6z"
                        : null,
                    showLabel: Boolean(isNote && feature.get("note")),
                });
            }
            return new Style({
                fill: new Fill({
                    color: "rgba(59, 130, 246, 0.2)",
                }),
                stroke: new Stroke({
                    color: "#3b82f6",
                    width: 3,
                }),
                image: new CircleStyle({
                    radius: 7,
                    fill: new Fill({
                        color: "#3b82f6",
                    }),
                }),
            });
        },
        zIndex: 50,
    });
    map.value.addLayer(drawLayer.value);
    attachDrawPersistence();

    noteOverlay.value = new Overlay({
        element: noteOverlayElement.value,
        autoPan: {
            animation: {
                duration: 250,
            },
        },
    });
    map.value.addOverlay(noteOverlay.value);

    drawFeatureInfoOverlay.value = new Overlay({
        element: drawFeatureInfoElement.value,
        offset: [0, -10],
        positioning: "bottom-center",
        stopEvent: true,
    });
    map.value.addOverlay(drawFeatureInfoOverlay.value);

    modify.value = new Modify({ source: drawSource.value });
    modify.value.on("modifystart", (e) => {
        const feats = (e.features && e.features.getArray()) || select.value.getFeatures().getArray();
        feats.forEach((f) => clearMeasurementOverlay(f));
    });
    modify.value.on("modifyend", (e) => {
        const feats = (e.features && e.features.getArray()) || select.value.getFeatures().getArray();
        feats.forEach((f) => finalizeMeasurementOverlay(f));
        saveMapState();
        syncDrawFeatureInfoOverlay();
    });
    map.value.addInteraction(modify.value);

    select.value = new Select({
        layers: [drawLayer.value],
        hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
        style: null, // Keep original feature style
    });
    select.value.on("select", (e) => {
        const picked = e.selected[0];
        drawFeatureInfoEditing.value = false;
        selectedFeature.value = picked ? markRaw(picked) : null;
        syncDrawFeatureInfoOverlay();
    });
    map.value.addInteraction(select.value);

    translate.value = new Translate({
        features: select.value.getFeatures(),
        layers: [drawLayer.value], // Only move drawing layer items, not telemetry
    });
    translate.value.on("translateend", (e) => {
        const feats = (e.features && e.features.getArray()) || select.value.getFeatures().getArray();
        feats.forEach((f) => finalizeMeasurementOverlay(f));
        saveMapState();
        syncDrawFeatureInfoOverlay();
    });
    map.value.addInteraction(translate.value);

    // Default to Select tool
    drawType.value = "Select";
    select.value.setActive(true);
    translate.value.setActive(true);
    modify.value.setActive(true);

    snap.value = new Snap({ source: drawSource.value });
    map.value.addInteraction(snap.value);

    // Right-click context menu
    map.value.getViewport().addEventListener("contextmenu", onContextMenu);

    // setup history layer (trail)
    historySource.value = new VectorSource();
    historyLayer.value = new VectorLayer({
        source: historySource.value,
        style: new Style({
            stroke: new Stroke({
                color: "rgba(234, 179, 8, 0.6)", // yellow-500 light
                width: 3,
                lineDash: [10, 10], // dashed trail
            }),
        }),
        zIndex: 40,
    });
    map.value.addLayer(historyLayer.value);

    // setup telemetry markers
    markerSource.value = new VectorSource();
    markerLayer.value = new VectorLayer({
        source: markerSource.value,
        updateWhileAnimating: false,
        updateWhileInteracting: false,
        style: (feature) => {
            const isHovered = hoveredMarker.value === feature;

            if (feature.get("cluster")) {
                const style = createClusterStyle(feature.get("clusterCount") || 0, isHovered);
                const z = isHovered ? 1000 : 200;
                if (Array.isArray(style)) {
                    for (const s of style) s.setZIndex(z);
                } else {
                    style.setZIndex(z);
                }
                return style;
            }

            const scale = isHovered ? BADGE_SCALE_HOVER : BADGE_SCALE_NORMAL;
            const zIndex = isHovered ? 1000 : 100;
            const zoom = map.value?.getView?.()?.getZoom?.();
            const selectedHash = selectedMarker.value?.telemetry?.destination_hash;
            const t = feature.get("telemetry");
            const peer = feature.get("peer");
            const disc = feature.get("discovered");
            const isSelected = Boolean(
                (t && selectedHash && t.destination_hash === selectedHash) ||
                (disc && selectedMarker.value?.discovered && selectedMarker.value.discovered === disc)
            );
            const showLabel = shouldShowMarkerLabel({
                zoom,
                hovered: isHovered,
                selected: isSelected,
            });

            let displayName = "";
            let isStale = false;
            let iconColor = DEFAULT_PEER_GLYPH;
            let bgColor = DEFAULT_PEER_FACE;
            let iconPath = null;

            if (t) {
                displayName = peer?.display_name || t.destination_hash.substring(0, 8);
                const now = Date.now();
                const updatedAt = t.updated_at
                    ? new Date(t.updated_at).getTime()
                    : t.timestamp
                      ? t.timestamp * 1000
                      : now;
                isStale = now - updatedAt > 10 * 60 * 1000;

                if (peer?.lxmf_user_icon) {
                    iconColor = peer.lxmf_user_icon.foreground_colour || iconColor;
                    bgColor = peer.lxmf_user_icon.background_colour || bgColor;
                    if (peer.lxmf_user_icon.icon_name) {
                        iconPath = getMdiPath(peer.lxmf_user_icon.icon_name);
                    }
                }
            } else if (disc) {
                displayName = disc.name;
                iconColor = DEFAULT_PEER_GLYPH;
                bgColor = DEFAULT_DISCOVERED_FACE;
                iconPath = getMdiPath(getDiscoveredIconName(disc));
            } else if (feature === queryMarker.value) {
                displayName = "Search Result";
                iconColor = DEFAULT_PEER_GLYPH;
                bgColor = "#dc2626";
            }

            const style = createMarkerStyle({
                iconColor,
                bgColor,
                label: displayName,
                isStale,
                iconPath,
                scale,
                isTracking: t ? t.is_tracking : false,
                showLabel,
            });
            style.setZIndex(zIndex);
            return style;
        },
        zIndex: 100,
    });
    map.value.addLayer(markerLayer.value);

    map.value.on("pointermove", handleMapPointerMove);
    map.value.on("click", (evt) => {
        if (isClickFromDrawFeatureInfo(evt)) {
            return;
        }
        if (isBearingMode.value) {
            handleBearingClick(evt);
            closeContextMenu();
            return;
        }
        handleMapClick(evt);
        mapDrawingToolbar.value?.collapseMobile?.();
        closeContextMenu();
        const feature = map.value.forEachFeatureAtPixel(evt.pixel, (f) => f, {
            hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
        });
        if (feature && feature.get("cluster")) {
            openCluster(feature);
        } else if (feature && (feature.get("telemetry") || feature.get("discovered"))) {
            onMarkerClick(feature);
            selectedCluster.value = null;
        } else {
            selectedMarker.value = null;
            selectedCluster.value = null;
            if (feature && isMapInfoFeature(feature)) {
                drawFeatureInfoEditing.value = false;
                selectedFeature.value = markRaw(feature);
                syncDrawFeatureInfoOverlay();
            } else if (!feature) {
                selectedFeature.value = null;
                drawFeatureInfoEditing.value = false;
                syncDrawFeatureInfoOverlay();
            }
        }

        // Deselect drawing if clicking empty space
        if (!feature && select.value) {
            select.value.getFeatures().clear();
            selectedFeature.value = null;
            syncDrawFeatureInfoOverlay();
        }
    });

    currentCenter.value = [defaultLon, defaultLat];
    currentZoom.value = defaultZoom;

    // Setup dragBox for export
    dragBox.value = new DragBox({
        condition: () => isExportMode.value,
    });

    dragBox.value.on("boxend", () => {
        const extent = dragBox.value.getGeometry().getExtent();
        const min = toLonLat([extent[0], extent[1]]);
        const max = toLonLat([extent[2], extent[3]]);
        selectedBbox.value = [min[0], min[1], max[0], max[1]];
        exportMinZoom.value = Math.floor(map.value.getView().getZoom());
        exportMaxZoom.value = Math.min(exportMinZoom.value + 3, 18);
    });

    map.value.addInteraction(dragBox.value);
    await nextTick();
    if (_unmounted || !map.value || !mapContainer.value) {
        return;
    }
    if (scaleLineMount.value) {
        map.value.addControl(
            new ScaleLine({
                target: scaleLineMount.value,
                units: "metric",
            })
        );
    }
    isMapLoaded.value = true;

    _pluginMapProviderId =
        props.embedded && props.tabStorageId
            ? `embedded:${props.tabStorageId}`
            : `standalone:${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6)}`;
    registerMapProvider({
        id: _pluginMapProviderId,
        map: map.value,
        isActive: () => !props.embedded || Boolean(props.isActiveTab),
        toLonLat,
        fromLonLat,
        createPluginLayer: () => {
            const source = new VectorSource();
            const layer = new VectorLayer({
                source,
                zIndex: 46,
                opacity: 0.95,
            });
            return { layer, source };
        },
        parsePluginGeoJson: (text) => readGeoJsonToFeatures(text, "EPSG:3857"),
    });

    // Close context menu when clicking elsewhere
    document.addEventListener("click", handleGlobalClick);
}

function applyExportRegionPreset(preset) {
    if (!preset || !preset.bbox) {
        return;
    }
    selectedBbox.value = preset.bbox.slice();
    exportMinZoom.value = preset.minZoom;
    exportMaxZoom.value = preset.maxZoom;
}

function applyLayersFromRouteString(layersStr) {
    if (!layersStr || typeof layersStr !== "string") {
        return;
    }
    const parts = layersStr
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
    if (parts.includes("discovered")) {
        mapDiscoveredNodes({ skipFit: true, silent: true });
    }
}

function applyMapViewFromRoute() {
    if (!map.value || !markerSource.value) {
        return;
    }
    const q = getRoute().query || {};
    const latRaw = q.lat;
    const lonRaw = q.lon;
    if (latRaw == null || lonRaw == null || latRaw === "" || lonRaw === "") {
        if (q.layers) {
            applyLayersFromRouteString(String(q.layers));
        }
        return;
    }
    const lat = parseFloat(latRaw);
    const lon = parseFloat(lonRaw);
    const zRaw = q.zoom != null && q.zoom !== "" ? q.zoom : q.z;
    let zoom = parseFloat(zRaw != null && zRaw !== "" ? zRaw : "15");
    if (!Number.isFinite(zoom)) {
        zoom = 15;
    }
    zoom = Math.max(0, Math.min(22, zoom));
    const label = (q.label != null && String(q.label)) || "Target";

    if (!isValidLatLon(lat, lon)) {
        return;
    }

    if (queryMarker.value) {
        markerSource.value.removeFeature(queryMarker.value);
        queryMarker.value = null;
    }

    map.value.getView().setCenter(fromLonLat([lon, lat]));
    map.value.getView().setZoom(zoom);

    const feature = new Feature({
        geometry: new Point(fromLonLat([lon, lat])),
        originalCoord: fromLonLat([lon, lat]),
    });
    feature.setStyle(
        createMarkerStyle({
            iconColor: DEFAULT_PEER_GLYPH,
            bgColor: "#2563eb",
            label: String(label),
            isStale: false,
            iconPath: null,
            showLabel: true,
        })
    );
    queryMarker.value = feature;
    markerSource.value.addFeature(feature);

    if (q.layers) {
        applyLayersFromRouteString(String(q.layers));
    }
}

function layersTagForShare() {
    return discoveredVisible.value ? "discovered" : "";
}

function openPingModalFromMapCenter() {
    if (!map.value) {
        return;
    }
    const view = map.value.getView();
    const c = toLonLat(view.getCenter());
    openPingModalAt(c[1], c[0], view.getZoom());
}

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

async function buildBaseMapLayer() {
    const url = (tileServerUrl.value || PLANET_PM_TILES_URL).trim();
    const renderMode =
        _forcedBasemapRenderer || resolveBasemapRenderer(getBasemapRendererSetting(), detectWebglSupport());
    if (!offlineEnabled.value && url === PLANET_PM_TILES_URL && renderMode !== "raster") {
        if (renderMode === "gpu") {
            try {
                return await Promise.race([
                    buildMaplibrePlanetBaseMapLayer(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error("PMTiles basemap timed out")), 10000)),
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
                    _offlinePmtilesHeader = built.header;
                    return built.layer;
                } catch (e) {
                    console.warn("MapLibre local basemap failed, falling back to CPU vector", e);
                }
            }
            const built = await buildLocalPmtilesBaseMapLayer(`/api/v1/map/pmtiles/${name}`);
            _offlinePmtilesHeader = built.header;
            return built.layer;
        } catch (e) {
            console.warn("Local PMTiles basemap failed, using raster fallback", e);
            _offlinePmtilesHeader = null;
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
        const b = template.replaceAll("{z}", zs).replaceAll("{x}", xs).replaceAll("{y}", ys).replaceAll("{r}", "@2x");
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
        if (_offlinePmtilesHeader && !_offlineBoundsFitted) {
            _offlineBoundsFitted = true;
            const h = _offlinePmtilesHeader;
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
        ((1 - Math.log(Math.tan((clamped * Math.PI) / 180) + 1 / Math.cos((clamped * Math.PI) / 180)) / Math.PI) / 2) *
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
    try {
        await window.api.patch(apiPath("/config"), {
            map_tile_server_url: tileServerUrl.value,
        });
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
        const arrowStartY = isMobile ? (tooltipAboveButton ? tooltipTop + tooltipRect.height : tooltipTop) : tooltipTop;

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

function handleMapClick(evt) {
    if (isDrawing.value || isMeasuring.value || isBearingMode.value) return;

    const pixel = map.value.getEventPixel(evt.originalEvent);
    const feature = map.value.forEachFeatureAtPixel(pixel, (f) => f, {
        layerFilter: (l) => l === drawLayer.value,
        hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
    });

    if (feature && feature.get("type") === "note") {
        startEditingNote(feature);
    } else {
        closeNoteEditor();
    }
}

function stopDrawing() {
    stopBearingMode();
    if (draw.value) {
        map.value.removeInteraction(draw.value);
        draw.value = null;
    }
    if (select.value) select.value.setActive(true);
    if (translate.value) translate.value.setActive(true);
    if (modify.value) modify.value.setActive(true);
    drawType.value = null;
    isDrawing.value = false;
    stopMeasuring();
}

async function clearDrawings() {
    if (!(await DialogUtils.confirm(t("map.clear_drawings_confirm")))) {
        return;
    }
    drawSource.value.clear();
    if (select.value) {
        select.value.getFeatures().clear();
    }
    selectedFeature.value = null;
    syncDrawFeatureInfoOverlay();
    const overlays = map.value.getOverlays().getArray();
    for (let i = overlays.length - 1; i >= 0; i--) {
        const overlay = overlays[i];
        if (overlay.get("isMeasureTooltip")) {
            map.value.removeOverlay(overlay);
        }
    }
    saveMapState();
}

function toggleMeasure() {
    if (!map.value) return;
    if (isMeasuring.value) {
        stopMeasuring();
        drawType.value = null;
        return;
    }

    stopDrawing();
    isMeasuring.value = true;
    drawType.value = "LineString";

    createMeasureTooltip();
    createHelpTooltip();

    draw.value = new Draw({
        source: drawSource.value,
        type: "LineString",
        style: new Style({
            fill: new Fill({
                color: "rgba(255, 255, 255, 0.2)",
            }),
            stroke: new Stroke({
                color: "rgba(0, 0, 0, 0.5)",
                lineDash: [10, 10],
                width: 2,
            }),
            image: new CircleStyle({
                radius: 5,
                stroke: new Stroke({
                    color: "rgba(0, 0, 0, 0.7)",
                }),
                fill: new Fill({
                    color: "rgba(255, 255, 255, 0.2)",
                }),
            }),
        }),
    });
    map.value.addInteraction(draw.value);

    let listener;
    draw.value.on("drawstart", (evt) => {
        sketch.value = evt.feature;
        let tooltipCoord = evt.coordinate;

        listener = sketch.value.getGeometry().on("change", (evt) => {
            const geom = evt.target;
            let output;
            if (geom instanceof Polygon) {
                output = formatArea(geom);
                tooltipCoord = geom.getInteriorPoint().getCoordinates();
            } else if (geom instanceof LineString) {
                output = formatLength(geom);
                tooltipCoord = geom.getLastCoordinate();
            }
            measureTooltipElement.value.innerHTML = output;
            measureTooltip.value.setPosition(tooltipCoord);
        });
    });

    draw.value.on("drawend", () => {
        measureTooltipElement.value.className = "ol-tooltip ol-tooltip-static";
        measureTooltip.value.setOffset([0, -7]);
        sketch.value = null;
        measureTooltipElement.value = null;
        createMeasureTooltip();
        unByKey(listener);
    });

    map.value.on("pointermove", pointerMoveHandler);
}

function stopMeasuring() {
    isMeasuring.value = false;
    if (draw.value && map.value) {
        map.value.removeInteraction(draw.value);
        draw.value = null;
    }
    if (map.value) {
        map.value.un("pointermove", pointerMoveHandler);
    }
    if (helpTooltip.value && map.value) {
        map.value.removeOverlay(helpTooltip.value);
        helpTooltip.value = null;
    }
    sketch.value = null;
}

function pointerMoveHandler(evt) {
    if (evt.dragging) return;
    let helpMsg = "Click to start drawing";
    if (sketch.value) {
        helpMsg = "Click to continue drawing, double-click to finish";
    }
    helpTooltipElement.value.innerHTML = helpMsg;
    helpTooltip.value.setPosition(evt.coordinate);
    helpTooltipElement.value.classList.remove("hidden");
}

function stopBearingMode() {
    if (!isBearingMode.value) {
        return;
    }
    removeBearingPreview();
    cleanupBearingTooltips();
    isBearingMode.value = false;
    bearingFromGps.value = false;
    bearingGpsMapCoord.value = null;
    bearingFirstMapCoord.value = null;
    if (drawType.value === "Bearing") {
        drawType.value = null;
    }
    if (select.value) {
        select.value.setActive(true);
    }
    if (translate.value) {
        translate.value.setActive(true);
    }
    if (modify.value) {
        modify.value.setActive(true);
    }
}

function cleanupBearingTooltips() {
    cleanupMeasureTooltip();
    if (helpTooltip.value && map.value) {
        map.value.removeOverlay(helpTooltip.value);
        helpTooltip.value = null;
    }
    helpTooltipElement.value = null;
}

function setupBearingTooltips() {
    if (!map.value) {
        return;
    }
    cleanupBearingTooltips();
    createHelpTooltip();
    createMeasureTooltip();
    if (helpTooltipElement.value) {
        helpTooltipElement.value.classList.remove("hidden");
    }
}

function toggleBearingMode() {
    if (!map.value) {
        return;
    }
    if (isBearingMode.value) {
        stopBearingMode();
        return;
    }
    stopDrawing();
    isMeasuring.value = false;
    bearingFromGps.value = false;
    bearingGpsMapCoord.value = null;
    bearingFirstMapCoord.value = null;
    isBearingMode.value = true;
    drawType.value = "Bearing";
    if (select.value) {
        select.value.setActive(false);
    }
    if (translate.value) {
        translate.value.setActive(false);
    }
    if (modify.value) {
        modify.value.setActive(false);
    }
    setupBearingTooltips();
}

async function resolveMyLocationWgs84() {
    if (config.value?.location_source === "disabled") {
        return null;
    }
    if (config.value?.location_source === "manual") {
        const lat = parseFloat(config.value.location_manual_lat);
        const lon = parseFloat(config.value.location_manual_lon);
        if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
            return { lon, lat };
        }
    }
    if (config.value && (config.value.lxmf_address_hash || config.value.identity_hash)) {
        const myHashes = new Set(
            [config.value.lxmf_address_hash, config.value.identity_hash]
                .filter(Boolean)
                .map((h) => String(h).toLowerCase())
        );
        const myTelemetry = telemetryList.value.find((t) =>
            myHashes.has(String(t.destination_hash || "").toLowerCase())
        );
        if (myTelemetry && myTelemetry.telemetry?.location) {
            const loc = myTelemetry.telemetry.location;
            if (loc.longitude != null && loc.latitude != null) {
                return { lon: loc.longitude, lat: loc.latitude };
            }
        }
    }
    if (config.value?.location_source === "android") {
        try {
            const pos = await getAndroidPosition();
            return { lon: pos.longitude, lat: pos.latitude };
        } catch {
            return null;
        }
    }
    if (!navigator.geolocation) {
        return null;
    }
    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                resolve({ lon: pos.coords.longitude, lat: pos.coords.latitude });
            },
            () => resolve(null),
            { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
        );
    });
}

async function startBearingFromMyLocation() {
    if (!map.value) {
        return;
    }
    const loc = await resolveMyLocationWgs84();
    // the map may have been torn down while the lookup was in flight
    if (!map.value) {
        return;
    }
    if (!loc) {
        ToastUtils.warning(t("map.location_not_determined"));
        return;
    }
    stopDrawing();
    bearingFirstMapCoord.value = null;
    removeBearingPreview();
    isBearingMode.value = true;
    bearingFromGps.value = true;
    bearingGpsMapCoord.value = fromLonLat([loc.lon, loc.lat]);
    drawType.value = "Bearing";
    if (select.value) {
        select.value.setActive(false);
    }
    if (translate.value) {
        translate.value.setActive(false);
    }
    if (modify.value) {
        modify.value.setActive(false);
    }
    setupBearingTooltips();
}

function handleBearingClick(evt) {
    const coord = evt.coordinate;
    if (bearingFromGps.value && bearingGpsMapCoord.value) {
        finishBearingSegment(bearingGpsMapCoord.value, coord);
        return;
    }
    if (!bearingFirstMapCoord.value) {
        bearingFirstMapCoord.value = coord;
        return;
    }
    finishBearingSegment(bearingFirstMapCoord.value, coord);
}

function finishBearingSegment(startMapCoord, endMapCoord) {
    if (!map.value || !drawSource.value) {
        return;
    }
    const ll0 = toLonLat(startMapCoord);
    const ll1 = toLonLat(endMapCoord);
    const metrics = computeSegmentMetrics(ll0[0], ll0[1], ll1[0], ll1[1]);
    removeBearingPreview();
    const line = new LineString([startMapCoord, endMapCoord]);
    const feature = new Feature({
        geometry: line,
        type: "draw",
        segmentKind: "bearing",
        bearingMetrics: metrics,
    });
    drawSource.value.addFeature(feature);
    finalizeMeasurementOverlay(feature);
    stopBearingMode();
    if (select.value) {
        select.value.setActive(true);
    }
    if (translate.value) {
        translate.value.setActive(true);
    }
    if (modify.value) {
        modify.value.setActive(true);
    }
    setTimeout(() => saveMapState(), 100);
}

function removeBearingPreview() {
    if (bearingPreviewFeature.value && drawSource.value) {
        drawSource.value.removeFeature(bearingPreviewFeature.value);
    }
    bearingPreviewFeature.value = null;
}

function ensureBearingPreviewLine(endMapCoord) {
    if (!drawSource.value) {
        return;
    }
    const origin = bearingFromGps.value ? bearingGpsMapCoord.value : bearingFirstMapCoord.value;
    if (!origin) {
        return;
    }
    if (!bearingPreviewFeature.value) {
        const f = new Feature({
            geometry: new LineString([origin, endMapCoord]),
            type: "draw",
            bearingPreview: true,
        });
        f.setStyle(
            new Style({
                stroke: new Stroke({
                    color: "rgba(13, 148, 136, 0.85)",
                    width: 2,
                    lineDash: [8, 6],
                }),
            })
        );
        drawSource.value.addFeature(f);
        bearingPreviewFeature.value = f;
    } else {
        /** @type {import("ol/geom/LineString").default} */ (bearingPreviewFeature.value.getGeometry()).setCoordinates([
            origin,
            endMapCoord,
        ]);
    }
}

function updateBearingPointerUi(evt) {
    const origin = bearingFromGps.value ? bearingGpsMapCoord.value : bearingFirstMapCoord.value;
    if (helpTooltip.value && helpTooltipElement.value) {
        const msg = !origin ? t("map.bearing_help_first") : t("map.bearing_help_drag");
        helpTooltipElement.value.textContent = msg;
        helpTooltip.value.setPosition(evt.coordinate);
        helpTooltipElement.value.classList.remove("hidden");
    }
    if (!origin) {
        return;
    }
    ensureBearingPreviewLine(evt.coordinate);
    const ll0 = toLonLat(origin);
    const ll1 = toLonLat(evt.coordinate);
    const metrics = computeSegmentMetrics(ll0[0], ll0[1], ll1[0], ll1[1]);
    if (!measureTooltipElement.value || !measureTooltip.value) {
        createMeasureTooltip();
    }
    if (measureTooltipElement.value && measureTooltip.value) {
        measureTooltipElement.value.className = "ol-tooltip ol-tooltip-measure";
        measureTooltipElement.value.innerHTML = buildBearingLiveTooltipHtml(metrics, (k) => t(k));
        measureTooltip.value.setPosition(evt.coordinate);
    }
}

function formatLength(line) {
    const length = getLength(line);
    let output;
    let imperialOutput;

    // Metric
    if (length > 100) {
        output = Math.round((length / 1000) * 100) / 100 + " km";
    } else {
        output = Math.round(length * 100) / 100 + " m";
    }

    // Imperial
    const feet = length * 3.28084;
    if (feet > 5280) {
        const miles = length * 0.000621371;
        imperialOutput = Math.round(miles * 100) / 100 + " mi";
    } else {
        imperialOutput = Math.round(feet * 100) / 100 + " ft";
    }

    return `${output}<br/><span class="text-[10px] opacity-80">${imperialOutput}</span>`;
}

function formatArea(polygon) {
    const area = getArea(polygon);
    let output;
    let imperialOutput;

    // Metric
    if (area > 10000) {
        output = Math.round((area / 1000000) * 100) / 100 + " km²";
    } else {
        output = Math.round(area * 100) / 100 + " m²";
    }

    // Imperial
    const sqFeet = area * 10.7639;
    if (sqFeet > 27878400) {
        // > 1 sq mile
        const sqMiles = area * 0.000000386102;
        imperialOutput = Math.round(sqMiles * 100) / 100 + " mi²";
    } else {
        imperialOutput = Math.round(sqFeet * 100) / 100 + " ft²";
    }

    return `${output}<br/><span class="text-[10px] opacity-80">${imperialOutput}</span>`;
}

function createHelpTooltip() {
    if (!map.value) return;
    if (helpTooltipElement.value && helpTooltipElement.value.parentNode) {
        helpTooltipElement.value.parentNode.removeChild(helpTooltipElement.value);
    }
    helpTooltipElement.value = document.createElement("div");
    helpTooltipElement.value.className = "ol-tooltip hidden";
    helpTooltip.value = new Overlay({
        element: helpTooltipElement.value,
        offset: [15, 0],
        positioning: "center-left",
    });
    map.value.addOverlay(helpTooltip.value);
}

function createMeasureTooltip() {
    if (!map.value) return;
    measureTooltipElement.value = document.createElement("div");
    measureTooltipElement.value.className = "ol-tooltip ol-tooltip-measure";
    measureTooltip.value = new Overlay({
        element: measureTooltipElement.value,
        offset: [0, -15],
        positioning: "bottom-center",
        stopEvent: false,
        insertFirst: false,
    });
    measureTooltip.value.set("isMeasureTooltip", true);
    map.value.addOverlay(measureTooltip.value);
}

async function openLoadDrawingModal() {
    showLoadDrawingModal.value = true;
    isLoadingDrawings.value = true;
    try {
        const response = await window.api.get(apiPath("/map/drawings"));
        savedDrawings.value = response.data.drawings;
    } catch {
        ToastUtils.error(t("map.failed_load_drawings"));
    } finally {
        isLoadingDrawings.value = false;
    }
}

async function saveDrawing() {
    if (!newDrawingName.value.trim()) return;
    if (!drawSource.value) {
        ToastUtils.error(t("map.not_initialized"));
        return;
    }

    const format = new GeoJSON();
    const features = serializeFeatures(drawSource.value.getFeatures());
    const json = format.writeFeatures(features, {
        dataProjection: "EPSG:4326",
        featureProjection: "EPSG:3857",
    });

    try {
        await window.api.post(apiPath("/map/drawings"), {
            name: newDrawingName.value,
            data: json,
        });
        ToastUtils.success(t("map.drawing_saved"));
        showSaveDrawingModal.value = false;
        newDrawingName.value = "";
    } catch {
        ToastUtils.error(t("map.failed_save_drawing"));
    }
}

async function loadDrawing(drawing) {
    const features = readGeoJsonToFeatures(drawing.data, "EPSG:3857");
    drawSource.value.clear();
    if (select.value) {
        select.value.getFeatures().clear();
    }
    selectedFeature.value = null;
    syncDrawFeatureInfoOverlay();
    drawSource.value.addFeatures(features);
    rebuildMeasurementOverlays();
    await saveMapState();
    showLoadDrawingModal.value = false;
    ToastUtils.success(`Loaded "${drawing.name}"`);
}

function onVectorExchangeImport({ features, merge }) {
    if (!drawSource.value || !features?.length) {
        ToastUtils.warning(t("map.vector_import_empty"));
        return;
    }
    if (!merge) {
        drawSource.value.clear();
        if (select.value) {
            select.value.getFeatures().clear();
        }
        selectedFeature.value = null;
        syncDrawFeatureInfoOverlay();
    }
    for (const f of features) {
        if (f.get("type") == null || f.get("type") === "") {
            f.set("type", "draw");
        }
    }
    drawSource.value.addFeatures(features);
    rebuildMeasurementOverlays();
    saveMapState();
    ToastUtils.success(t("map.vector_import_ok", { count: features.length }));
}

function onVectorExchangeImportError() {
    ToastUtils.error(t("map.vector_import_failed"));
}

function onRemoteOverlayError(err) {
    console.error(err);
    ToastUtils.error(t("map.remote_overlays_error"));
}

async function onRemoteOverlaysChanged(overlays) {
    if (!map.value) {
        return;
    }
    const gen = ++remoteOverlayLoadGeneration.value;
    const list = Array.isArray(overlays) ? overlays : [];
    const keep = new Set(list.map((o) => String(o.id)));
    for (const id of Object.keys(remoteOverlayLayers.value)) {
        if (!keep.has(id)) {
            removeRemoteOverlayLayer(id);
        }
    }
    for (const overlay of list) {
        if (gen !== remoteOverlayLoadGeneration.value) {
            return;
        }
        const id = String(overlay.id);
        const visible = Boolean(overlay.visible);
        if (overlay.status !== "ready" || !overlay.format) {
            const existing = remoteOverlayLayers.value[id];
            if (existing?.layer) {
                existing.layer.setVisible(false);
            }
            continue;
        }
        try {
            await ensureRemoteOverlayLayer(overlay);
            if (gen !== remoteOverlayLoadGeneration.value) {
                removeRemoteOverlayLayer(id);
                return;
            }
            const entry = remoteOverlayLayers.value[id];
            if (entry?.layer) {
                entry.layer.setVisible(visible);
            }
        } catch (e) {
            console.error(e);
        }
    }
}

function removeRemoteOverlayLayer(id) {
    const entry = remoteOverlayLayers.value[id];
    if (!entry) {
        return;
    }
    if (map.value && entry.layer) {
        map.value.removeLayer(entry.layer);
    }
    delete remoteOverlayLayers.value[id];
}

async function ensureRemoteOverlayLayer(overlay) {
    const id = String(overlay.id);
    const contentRes = await fetch(apiPath(`/map/overlays/${overlay.id}/content`), {
        credentials: "same-origin",
    });
    if (!contentRes.ok) {
        throw new Error(`overlay content ${contentRes.status}`);
    }
    let features;
    const fmt = overlay.format;
    if (fmt === "kmz") {
        const buf = await contentRes.arrayBuffer();
        features = await readKmzToFeatures(buf, "EPSG:3857");
    } else {
        const text = await contentRes.text();
        if (fmt === "kml") {
            features = readKmlToFeatures(text, "EPSG:3857");
        } else {
            features = readGeoJsonToFeatures(text, "EPSG:3857");
        }
    }
    for (const f of features) {
        f.set("type", "remote_overlay");
        f.set("overlay_id", overlay.id);
    }
    let entry = remoteOverlayLayers.value[id];
    if (!entry) {
        const source = new VectorSource();
        const layer = new VectorLayer({
            source,
            zIndex: 45,
            opacity: 0.95,
        });
        map.value.addLayer(layer);
        entry = { source, layer, sha: overlay.content_sha256 };
        remoteOverlayLayers.value[id] = entry;
    }
    entry.source.clear();
    entry.source.addFeatures(features);
    entry.sha = overlay.content_sha256;
}

async function onRemoteOverlayExport({ id, format }) {
    try {
        const res = await fetch(apiPath(`/map/overlays/${id}/export?format=${encodeURIComponent(format)}`), {
            credentials: "same-origin",
        });
        if (!res.ok) {
            throw new Error(`export ${res.status}`);
        }
        const blob = await res.blob();
        const cd = res.headers.get("Content-Disposition") || "";
        const match = /filename="([^"]+)"/.exec(cd);
        const name = match?.[1] || `overlay-${id}.${format}`;
        downloadBlobFile(name, blob, blob.type || "application/octet-stream");
        ToastUtils.success(t("map.remote_overlays_export_ok"));
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("map.remote_overlays_export_failed"));
    }
}

async function onRemoteOverlayCopyToDrawings(overlay) {
    if (!drawSource.value || !overlay?.id) {
        return;
    }
    try {
        const contentRes = await fetch(apiPath(`/map/overlays/${overlay.id}/content`), {
            credentials: "same-origin",
        });
        if (!contentRes.ok) {
            throw new Error(`overlay content ${contentRes.status}`);
        }
        let features = [];
        const fmt = overlay.format;
        if (fmt === "kmz") {
            const buf = await contentRes.arrayBuffer();
            features = await readKmzToFeatures(buf, "EPSG:3857");
        } else {
            const text = await contentRes.text();
            if (fmt === "kml") {
                features = readKmlToFeatures(text, "EPSG:3857");
            } else {
                features = readGeoJsonToFeatures(text, "EPSG:3857");
            }
        }
        for (const f of features) {
            f.set("type", "draw");
            f.unset("overlay_id");
        }
        drawSource.value.addFeatures(features);
        rebuildMeasurementOverlays();
        saveMapState();
        ToastUtils.success(t("map.remote_overlays_copied"));
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("map.remote_overlays_error"));
    }
}

function onMapDragOver(ev) {
    if (ev.dataTransfer && ev.dataTransfer.types.includes("Files")) {
        isMapDropTarget.value = true;
    }
}

function onMapDragLeave() {
    isMapDropTarget.value = false;
}

async function onMapDrop(ev) {
    isMapDropTarget.value = false;
    const files = Array.from(ev.dataTransfer?.files || []);
    if (!files.length) return;

    const mbtilesFiles = files.filter((f) => isMbtilesFile(f));
    const geoFiles = files.filter((f) => {
        const name = f.name.toLowerCase();
        return (
            name.endsWith(".geojson") ||
            name.endsWith(".json") ||
            name.endsWith(".kml") ||
            name.endsWith(".kmz") ||
            name.endsWith(".gpx")
        );
    });
    if (!mbtilesFiles.length && !geoFiles.length) {
        ToastUtils.warning(t("map.drop_no_supported_files"));
        return;
    }

    for (const file of mbtilesFiles) {
        await uploadMbtilesFile(file);
    }

    for (const file of geoFiles) {
        try {
            const name = file.name.toLowerCase();
            let features = [];
            if (name.endsWith(".kmz")) {
                const buf = await readFileArrayBuffer(file);
                features = await readKmzToFeatures(buf, "EPSG:3857");
            } else if (name.endsWith(".kml")) {
                const text = await readFileText(file);
                features = readKmlToFeatures(text, "EPSG:3857");
            } else if (name.endsWith(".gpx")) {
                const text = await readFileText(file);
                features = readGpxToFeatures(text, "EPSG:3857");
            } else {
                const text = await readFileText(file);
                if (!looksLikeGeoJsonText(text)) {
                    ToastUtils.warning(t("map.drop_no_supported_files"));
                    continue;
                }
                features = readGeoJsonToFeatures(text, "EPSG:3857");
            }
            onVectorExchangeImport({ features, merge: true });
        } catch (e) {
            console.error("Map drop import failed:", e);
            ToastUtils.error(t("map.vector_import_failed") + ` - ${file.name}`);
        }
    }
}

function looksLikeGeoJsonText(text) {
    try {
        const obj = JSON.parse(String(text || ""));
        if (!obj || typeof obj !== "object") {
            return false;
        }
        const t = obj.type;
        return (
            t === "FeatureCollection" ||
            t === "Feature" ||
            t === "Point" ||
            t === "MultiPoint" ||
            t === "LineString" ||
            t === "MultiLineString" ||
            t === "Polygon" ||
            t === "MultiPolygon" ||
            t === "GeometryCollection"
        );
    } catch {
        return false;
    }
}

function readFileText(file) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => reject(new Error("read failed"));
        r.readAsText(file);
    });
}

function readFileArrayBuffer(file) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(/** @type {ArrayBuffer} */ (r.result));
        r.onerror = () => reject(new Error("read failed"));
        r.readAsArrayBuffer(file);
    });
}

function exportVectorGeoJson() {
    if (!drawSource.value || !hasVectorDrawFeatures.value) {
        return;
    }
    const raw = drawSource.value.getFeatures();
    const features = serializeFeatures(raw);
    const text = writeFeaturesToGeoJson(features, "EPSG:3857");
    const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.geojson`;
    downloadTextFile(name, text, "application/geo+json");
    ToastUtils.success(t("map.vector_export_ok"));
}

function exportVectorKml() {
    if (!drawSource.value || !hasVectorDrawFeatures.value) {
        return;
    }
    const raw = drawSource.value.getFeatures();
    const features = serializeFeatures(raw);
    const text = writeFeaturesToKml(features, "EPSG:3857");
    const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.kml`;
    downloadTextFile(name, text, "application/vnd.google-earth.kml+xml");
    ToastUtils.success(t("map.vector_export_ok"));
}

async function exportVectorKmz() {
    if (!drawSource.value || !hasVectorDrawFeatures.value) {
        return;
    }
    const raw = drawSource.value.getFeatures();
    const features = serializeFeatures(raw);
    try {
        const blob = await writeFeaturesToKmzBlob(features, "EPSG:3857");
        const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.kmz`;
        downloadBlobFile(name, blob, "application/vnd.google-earth.kmz");
        ToastUtils.success(t("map.vector_export_ok"));
    } catch (e) {
        console.error(e);
        ToastUtils.error(t("map.vector_import_failed"));
    }
}

function exportVectorGpx() {
    if (!drawSource.value || !hasVectorDrawFeatures.value) {
        return;
    }
    const raw = drawSource.value.getFeatures();
    const features = serializeFeatures(raw);
    const text = writeFeaturesToGpx(features, "EPSG:3857");
    const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.gpx`;
    downloadTextFile(name, text, "application/gpx+xml");
    ToastUtils.success(t("map.vector_export_ok"));
}

function downloadBlobFile(filename, blob, mime) {
    const b = new Blob([blob], { type: mime });
    const url = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function downloadTextFile(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

async function deleteDrawing(drawing) {
    if (!(await DialogUtils.confirm(t("map.delete_drawing_confirm", { name: drawing.name })))) return;
    try {
        await window.api.delete(apiPath(`/map/drawings/${drawing.id}`));
        savedDrawings.value = savedDrawings.value.filter((d) => d.id !== drawing.id);
        ToastUtils.success(t("map.deleted"));
    } catch {
        ToastUtils.error(t("map.failed_delete"));
    }
}

async function goToMyLocation() {
    if (config.value?.location_source === "disabled") {
        ToastUtils.warning(t("map.location_not_determined"));
        return;
    }
    // Priority 1: Use manual location if configured
    if (config.value?.location_source === "manual") {
        const lat = parseFloat(config.value.location_manual_lat);
        const lon = parseFloat(config.value.location_manual_lon);
        if (!isNaN(lat) && !isNaN(lon)) {
            map.value.getView().animate({
                center: fromLonLat([lon, lat]),
                zoom: 15,
                duration: 1000,
            });
            return;
        }
    }

    // Priority 2: Use telemetry data if available for our LXMF or identity hash
    if (config.value && (config.value.lxmf_address_hash || config.value.identity_hash)) {
        const myHashes = new Set(
            [config.value.lxmf_address_hash, config.value.identity_hash]
                .filter(Boolean)
                .map((h) => String(h).toLowerCase())
        );
        const myTelemetry = telemetryList.value.find((t) =>
            myHashes.has(String(t.destination_hash || "").toLowerCase())
        );
        if (myTelemetry && myTelemetry.telemetry?.location) {
            const loc = myTelemetry.telemetry.location;
            map.value.getView().animate({
                center: fromLonLat([loc.longitude, loc.latitude]),
                zoom: 15,
                duration: 1000,
            });
            return;
        }
    }

    // Priority 3: Use native Android GPS via the WebView bridge
    if (config.value?.location_source === "android") {
        try {
            const pos = await getAndroidPosition();
            if (!map.value) {
                return;
            }
            map.value.getView().animate({
                center: fromLonLat([pos.longitude, pos.latitude]),
                zoom: 15,
                duration: 1000,
            });
        } catch {
            ToastUtils.warning(t("map.location_not_determined"));
        }
        return;
    }

    // Priority 4: Use browser geolocation if online or available
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                if (!map.value) {
                    return;
                }
                map.value.getView().animate({
                    center: fromLonLat([pos.coords.longitude, pos.coords.latitude]),
                    zoom: 15,
                    duration: 1000,
                });
            },
            (err) => {
                console.error("Geolocation failed", err);
                ToastUtils.warning(t("map.location_not_determined"));
            }
        );
    } else {
        ToastUtils.warning(t("map.geolocation_not_supported"));
    }
}

async function fetchTelemetryMarkers() {
    if (!window.api) return;
    try {
        const response = await window.api.get(apiPath("/telemetry/peers"));
        telemetryList.value = response.data.telemetry;
        updateMarkers();
    } catch (e) {
        console.error("Failed to fetch telemetry", e);
    }
}

function dedupeTelemetryMarkersForMap(telemetryList) {
    return dedupeTelemetryMarkersForMapHelper(telemetryList, peers.value || {});
}

function dedupeDiscoveredMapNodes(nodes) {
    return dedupeDiscoveredMapNodesHelper(nodes);
}

function updateMarkers() {
    if (!markerSource.value || !map.value) return;
    const byKey = _markerFeaturesByKey || (_markerFeaturesByKey = new Map());
    const seen = new Set();
    const candidates = [];

    for (const t of dedupeTelemetryMarkersForMap(telemetryList.value)) {
        const loc = t.telemetry?.location;
        if (!loc || !isValidLatLon(loc.latitude, loc.longitude)) continue;
        const coord = fromLonLat([loc.longitude, loc.latitude]);
        const key = `t:${t.destination_hash}`;
        let feature = byKey.get(key);
        if (!feature) {
            feature = new Feature({
                geometry: new Point(coord),
                telemetry: t,
                peer: peers.value[t.destination_hash],
                originalCoord: coord,
            });
            byKey.set(key, feature);
        } else {
            feature.set("telemetry", t);
            feature.set("peer", peers.value[t.destination_hash]);
            feature.set("originalCoord", coord);
            const geom = feature.getGeometry();
            if (geom && typeof geom.setCoordinates === "function") {
                geom.setCoordinates(coord);
            } else {
                feature.setGeometry(new Point(coord));
            }
        }
        seen.add(key);
        candidates.push({ feature, coord, clusterable: true, key });
    }

    if (filteredDiscoveredMarkers.value && filteredDiscoveredMarkers.value.length > 0) {
        for (const feature of filteredDiscoveredMarkers.value) {
            const coord = feature.get("originalCoord") || feature.getGeometry().getCoordinates();
            if (!feature.get("originalCoord")) feature.set("originalCoord", coord);
            const disc = feature.get("discovered") || {};
            const key = `d:${disc.interface || disc.via || disc.name || coord.join(",")}`;
            byKey.set(key, feature);
            seen.add(key);
            candidates.push({ feature, coord, clusterable: true, key });
        }
    }

    for (const key of [...byKey.keys()]) {
        if (!seen.has(key)) {
            const stale = byKey.get(key);
            if (stale && typeof markerSource.value.removeFeature === "function") {
                try {
                    markerSource.value.removeFeature(stale);
                } catch {
                    /* already gone */
                }
            }
            byKey.delete(key);
        }
    }

    const view = map.value.getView();
    const resolution = view && typeof view.getResolution === "function" ? view.getResolution() : 1;
    const safeResolution = Number.isFinite(resolution) && resolution > 0 ? resolution : 1;
    const clusterPixelDistance = 38;
    const clusterCoordDistance = clusterPixelDistance * safeResolution;
    const groups = clusterMarkersEnabled.value
        ? gridClusterCandidates(candidates, clusterCoordDistance)
        : candidates.map((c) => [c]);

    const keep = new Set();
    const toAdd = [];
    for (const groupItems of groups) {
        if (!groupItems.length) continue;
        if (groupItems.length === 1) {
            const seed = groupItems[0];
            const feature = seed.feature;
            const originalCoord = feature.get("originalCoord") || seed.coord;
            const geom = feature.getGeometry();
            if (geom && typeof geom.setCoordinates === "function") {
                geom.setCoordinates(originalCoord);
            } else {
                feature.setGeometry(new Point(originalCoord));
            }
            keep.add(feature);
            toAdd.push(feature);
            continue;
        }
        let cx = 0;
        let cy = 0;
        for (const item of groupItems) {
            cx += item.coord[0];
            cy += item.coord[1];
        }
        cx /= groupItems.length;
        cy /= groupItems.length;
        const clusterFeature = new Feature({
            geometry: new Point([cx, cy]),
            cluster: true,
            clusterCount: groupItems.length,
            clusterItems: groupItems.map((g) => g.feature),
            originalCoord: [cx, cy],
        });
        keep.add(clusterFeature);
        toAdd.push(clusterFeature);
    }

    if (queryMarker.value) {
        const coord = queryMarker.value.get("originalCoord") || queryMarker.value.getGeometry().getCoordinates();
        if (!queryMarker.value.get("originalCoord")) queryMarker.value.set("originalCoord", coord);
        queryMarker.value.setGeometry(new Point(coord));
        keep.add(queryMarker.value);
        toAdd.push(queryMarker.value);
    }

    const existing = typeof markerSource.value.getFeatures === "function" ? markerSource.value.getFeatures() : [];
    for (const f of existing) {
        if (!keep.has(f) && typeof markerSource.value.removeFeature === "function") {
            markerSource.value.removeFeature(f);
        }
    }
    const existingSet = new Set(existing);
    for (const f of toAdd) {
        if (!existingSet.has(f)) {
            markerSource.value.addFeature(f);
        }
    }
}

function createClusterStyle(count, isHovered) {
    return getCachedClusterStyle(styleCache.value, {
        count,
        hovered: Boolean(isHovered),
    });
}

function buildClusterItems(feature) {
    return buildClusterItemsHelper(feature);
}

function openCluster(feature) {
    if (!feature) return;
    const items = buildClusterItems(feature);
    selectedMarker.value = null;
    selectedCluster.value = {
        count: items.length || feature.get("clusterCount") || 0,
        items,
    };
    zoomToCluster(feature);
}

function closeClusterPanel() {
    selectedCluster.value = null;
}

function selectClusterItem(item) {
    if (!item || !item.feature) return;
    const view = map.value ? map.value.getView() : null;
    const coord = item.coord;
    if (view && coord && Array.isArray(coord) && coord.length >= 2) {
        const currentZoom = (typeof view.getZoom === "function" && view.getZoom()) || 12;
        if (typeof view.animate === "function") {
            view.animate({
                center: coord,
                zoom: Math.min(currentZoom + 2, 19),
                duration: 300,
            });
        }
    }
    onMarkerClick(item.feature);
    selectedCluster.value = null;
}

function extentDiagonal(extent) {
    return computeExtentDiagonal(extent);
}

function zoomToCluster(feature) {
    if (!feature || !map.value) return;
    const items = feature.get("clusterItems") || [];
    if (items.length === 0) return;

    const view = map.value.getView();
    const currentZoom = (typeof view.getZoom === "function" && view.getZoom()) || 12;
    const viewMaxZoom = typeof view.getMaxZoom === "function" ? view.getMaxZoom() : 19;
    const safeMaxZoom = Number.isFinite(viewMaxZoom) ? viewMaxZoom : 19;

    const extent = createEmptyExtent();
    const coords = [];
    for (const item of items) {
        const coord =
            item.get("originalCoord") ||
            (typeof item.getGeometry === "function" && item.getGeometry() ? item.getGeometry().getCoordinates() : null);
        if (coord && Array.isArray(coord) && coord.length >= 2) {
            coords.push(coord);
            extendCoordinate(extent, coord);
        }
    }

    if (coords.length === 0) return;

    const resolution = typeof view.getResolution === "function" ? view.getResolution() : 1;
    const safeResolution = Number.isFinite(resolution) && resolution > 0 ? resolution : 1;
    const diagonal = extentDiagonal(extent);
    const isDegenerate = isExtentEmpty(extent) || diagonal <= safeResolution;

    if (isDegenerate) {
        let cx = 0;
        let cy = 0;
        for (const c of coords) {
            cx += c[0];
            cy += c[1];
        }
        cx /= coords.length;
        cy /= coords.length;
        const targetZoom = Math.min(currentZoom + 4, safeMaxZoom);
        if (typeof view.animate === "function") {
            view.animate({ center: [cx, cy], zoom: targetZoom, duration: 400 });
        } else {
            if (typeof view.setCenter === "function") view.setCenter([cx, cy]);
            if (typeof view.setZoom === "function") view.setZoom(targetZoom);
        }
        return;
    }

    if (typeof view.fit === "function") {
        view.fit(extent, {
            padding: [80, 80, 80, 80],
            maxZoom: Math.min(currentZoom + 3, safeMaxZoom),
            duration: 400,
        });
    }

    nextTick(() => {
        const newZoom = (typeof view.getZoom === "function" && view.getZoom()) || currentZoom;
        if (newZoom <= currentZoom + 0.01) {
            const targetZoom = Math.min(currentZoom + 1, safeMaxZoom);
            if (typeof view.animate === "function") {
                view.animate({ zoom: targetZoom, duration: 250 });
            } else if (typeof view.setZoom === "function") {
                view.setZoom(targetZoom);
            }
        }
    });
}

function createMarkerStyle({
    iconColor,
    bgColor,
    label,
    isStale,
    iconPath,
    scale = BADGE_SCALE_NORMAL,
    isTracking = false,
    showLabel = true,
}) {
    return getCachedPeerBadgeStyle(styleCache.value, {
        iconColor,
        bgColor,
        label,
        isStale,
        iconPath,
        scale,
        isTracking,
        showLabel,
    });
}

function onMarkerClick(feature) {
    selectedMarker.value = {
        telemetry: feature.get("telemetry"),
        peer: feature.get("peer"),
        discovered: feature.get("discovered"),
    };

    // draw path for telemetry markers
    if (selectedMarker.value.telemetry) {
        drawTelemetryPath(selectedMarker.value.telemetry.destination_hash);
    } else {
        clearTelemetryPath();
    }
}

async function drawTelemetryPath(hash) {
    clearTelemetryPath();
    try {
        const response = await window.api.get(apiPath(`/telemetry/history/${hash}?limit=50`));
        const history = response.data.telemetry;
        if (!history || history.length < 2) return;

        // collect coordinates
        const coords = [];
        for (const entry of history) {
            const loc = entry.telemetry?.location;
            if (loc && isValidLatLon(loc.latitude, loc.longitude)) {
                coords.push(fromLonLat([Number(loc.longitude), Number(loc.latitude)]));
            }
        }

        if (coords.length < 2) return;

        // create line feature
        const line = new LineString(coords);
        const feature = new Feature({
            geometry: line,
            type: "history_trail",
        });

        if (historySource.value) {
            historySource.value.addFeature(feature);
        }
    } catch (e) {
        console.error("Failed to draw telemetry path", e);
    }
}

function clearTelemetryPath() {
    if (historySource.value) {
        historySource.value.clear();
    }
}

function onLxmfTelemetry(json) {
    if (!json || typeof json.destination_hash !== "string" || !json.destination_hash) {
        return;
    }
    // Find and update or add to telemetryList
    const index = telemetryList.value.findIndex((t) => t.destination_hash === json.destination_hash);
    const oldEntry = index !== -1 ? telemetryList.value[index] : null;
    const entry = {
        destination_hash: json.destination_hash,
        timestamp: json.timestamp,
        telemetry: json.telemetry,
        updated_at: new Date().toISOString(),
        is_tracking: json.is_tracking !== undefined ? json.is_tracking : oldEntry ? oldEntry.is_tracking : false,
        physical_link: json.physical_link || oldEntry?.physical_link,
    };

    if (index !== -1) {
        telemetryList.value.splice(index, 1, entry);
    } else {
        telemetryList.value.push(entry);
    }

    // Show notification for tracked peers
    if (entry.telemetry?.location) {
        const peer = peers.value[json.destination_hash];
        const name = peer?.display_name || json.destination_hash.substring(0, 8);
        const isTracked = telemetryList.value.find((t) => t.destination_hash === json.destination_hash)?.is_tracking;
        const lat = Number(entry.telemetry.location?.latitude);
        const lon = Number(entry.telemetry.location?.longitude);

        if (isTracked && Number.isFinite(lat) && Number.isFinite(lon)) {
            ToastUtils.info(`Live update: ${name} is at ${lat.toFixed(4)}, ${lon.toFixed(4)}`);
        }

        // Update trail if this marker is currently selected
        if (selectedMarker.value?.telemetry?.destination_hash === json.destination_hash) {
            drawTelemetryPath(json.destination_hash);
        }
    }

    updateMarkers();
}

function formatTimestamp(ts) {
    return new Date(ts * 1000).toLocaleString();
}

function getMdiPath(iconName) {
    if (!iconName) return null;
    const path = getMdiIconPath(iconName);
    return path || null;
}

function openChat(hash) {
    getRouter().push({
        name: "messages",
        params: { destinationHash: hash },
    });
}

async function toggleTracking(hash) {
    try {
        const response = await window.api.post(apiPath(`/telemetry/tracking/${hash}/toggle`), {
            is_tracking: selectedMarker.value.telemetry.is_tracking ? false : true,
        });
        if (selectedMarker.value && selectedMarker.value.telemetry.destination_hash === hash) {
            selectedMarker.value.telemetry.is_tracking = response.data.is_tracking;
        }
        // Also update in telemetryList
        const t = telemetryList.value.find((t) => t.destination_hash === hash);
        if (t) t.is_tracking = response.data.is_tracking;

        ToastUtils.success(response.data.is_tracking ? t("map.tracking_enabled") : t("map.tracking_disabled"));
    } catch (e) {
        console.error("Failed to toggle tracking", e);
        ToastUtils.error(t("map.failed_update_tracking"));
    }
}

async function toggleDiscoveredNodes() {
    if (discoveredVisible.value) {
        hideDiscoveredNodes();
        return;
    }
    await mapDiscoveredNodes();
}

function hideDiscoveredNodes() {
    discoveredMarkers.value = [];
    discoveredVisible.value = false;
    if (selectedMarker.value?.discovered) {
        selectedMarker.value = null;
        clearTelemetryPath();
    }
    updateMarkers();
}

function getDiscoveredIconName(node) {
    return getDiscoveredIconNameHelper(node);
}

async function mapDiscoveredNodes(options = {}) {
    const skipFit = options.skipFit === true;
    const silent = options.silent === true;
    if (!silent) {
        discoveredLoading.value = true;
    }
    try {
        const response = await window.api.get(apiPath("/reticulum/discovered-interfaces"));
        const discovered = response.data?.interfaces ?? [];
        const nodesWithLoc = discovered.filter((n) => isValidLatLon(n.latitude, n.longitude));
        const nodesDeduped = dedupeDiscoveredMapNodes(nodesWithLoc);

        if (nodesDeduped.length === 0) {
            if (!silent) {
                ToastUtils.info(t("map.no_nodes_location"));
            }
            return;
        }

        const extent = createEmptyExtent();
        discoveredMarkers.value = [];

        const CHUNK = 250;
        for (let i = 0; i < nodesDeduped.length; i += CHUNK) {
            for (const node of nodesDeduped.slice(i, i + CHUNK)) {
                const coord = fromLonLat([node.longitude, node.latitude]);
                extendExtent(extent, coord);

                const feature = new Feature({
                    geometry: new Point(coord),
                    originalCoord: coord,
                    discovered: node,
                });
                discoveredMarkers.value.push(feature);
            }
            if (i + CHUNK < nodesDeduped.length) {
                await new Promise((resolve) => setTimeout(resolve, 0));
            }
        }

        discoveredVisible.value = true;
        updateMarkers();

        if (!skipFit && !isExtentEmpty(extent)) {
            map.value.getView().fit(extent, {
                padding: [100, 100, 100, 100],
                maxZoom: 12,
                duration: 1000,
            });
        }

        if (!silent) {
            ToastUtils.success(`Mapped ${nodesDeduped.length} discovered nodes`);
        }
    } catch (e) {
        console.error("Failed to map discovered nodes", e);
        if (!silent) {
            ToastUtils.error(t("map.failed_fetch_nodes"));
        }
    } finally {
        discoveredLoading.value = false;
    }
}

function openMapPopout() {
    const url = `${window.location.origin}${window.location.pathname}#/popout/map`;
    window.open(url, "_blank", "width=960,height=720,noopener");
}

function getHashPopoutValue() {
    const hash = window.location.hash || "";
    const match = hash.match(/popout=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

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

onMounted(async () => {
    exposedSetupState = getCurrentInstance()?.setupState ?? null;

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
            _persistedDrawings = savedState.drawings;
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

    onConfigUpdatedExternally = (cfg) => {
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
    };
    GlobalEmitter.on(EMITTER_EVENTS.CONFIG_UPDATED, onConfigUpdatedExternally);

    applyMapViewFromRoute();

    attachMapMoveEndListener();

    // Check if onboarding tooltip should be shown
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
            if (reloadInterval) {
                clearInterval(reloadInterval);
                reloadInterval = null;
            }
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
    _unmounted = true;
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    if (map.value && map.value.getViewport()) {
        map.value.getViewport().removeEventListener("contextmenu", onContextMenu);
    }
    if (onConfigUpdatedExternally) {
        GlobalEmitter.off(EMITTER_EVENTS.CONFIG_UPDATED, onConfigUpdatedExternally);
    }
    document.removeEventListener("click", handleGlobalClick);
    window.removeEventListener("pagehide", _onPageHideFlush);
    document.removeEventListener("visibilitychange", _onVisibilityFlush);
    if (_onTelemetryVisibility) {
        document.removeEventListener("visibilitychange", _onTelemetryVisibility);
        _onTelemetryVisibility = null;
    }
    flushPendingMapStateSave();
    if (reloadInterval) clearInterval(reloadInterval);
    if (_prefetchTimer) {
        clearTimeout(_prefetchTimer);
        _prefetchTimer = null;
    }
    if (exportInterval.value) clearInterval(exportInterval.value);
    if (searchTimeout.value) clearTimeout(searchTimeout.value);
    if (tileConnectivityBannerTimer.value) {
        clearTimeout(tileConnectivityBannerTimer.value);
        tileConnectivityBannerTimer.value = null;
    }
    window.removeEventListener("resize", checkScreenSize);
    document.removeEventListener("keydown", onDeleteKey);
    offWsEvent(WS_EVENTS.LXMF_TELEMETRY, onLxmfTelemetry);
    if (_pointerMoveRaf != null) {
        cancelAnimationFrame(_pointerMoveRaf);
        _pointerMoveRaf = null;
    }
    if (settingsPanelDrag.value?.rafId != null) {
        cancelAnimationFrame(settingsPanelDrag.value.rafId);
        settingsPanelDrag.value.rafId = null;
    }
    if (_pluginMapProviderId) {
        unregisterMapProvider(_pluginMapProviderId);
        _pluginMapProviderId = null;
    }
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

const { showMapPingModal, pingDestinationHash, mapPingSummary, openPingModalAt, sendMapPing } = mapPingReturn;

defineExpose({
    map,
    showMapToolbar,
    useTabToolbar,
    offlineEnabled,
    hasOfflineMap,
    metadata,
    isUploading,
    isMapDropTarget,
    isSettingsOpen,
    isMapToolsOpen,
    clusterMarkersEnabled,
    settingsPanelPos,
    settingsPanelDrag,
    currentCenter,
    currentZoom,
    cursorCoords,
    coordinateFormat,
    geoWasmEpoch,
    config,
    peers,
    telemetryList,
    markerSource,
    markerLayer,
    historySource,
    historyLayer,
    selectedMarker,
    selectedCluster,
    isMiniChatOpen,
    queryMarker,
    discoveredMarkers,
    discoveredVisible,
    discoveredLoading,
    discoveredTypeFilter,
    cachingEnabled,
    tileServerUrl,
    basemapRenderer,
    basemapRendererModes,
    searchQuery,
    searchResults,
    isSearching,
    searchGeneration,
    isSearchFocused,
    searchError,
    nominatimApiUrl,
    searchTimeout,
    isExportMode,
    dragBox,
    selectedBbox,
    exportMinZoom,
    exportMaxZoom,
    isExporting,
    exportId,
    exportStatus,
    exportInterval,
    showOnboardingTooltip,
    tooltipStyle,
    arrowStyle,
    arrowPath,
    arrowSvgWidth,
    arrowSvgHeight,
    isMobileScreen,
    isMobileSearchOpen,
    mapViewRotationRad,
    mbtilesList,
    mbtilesDir,
    isMapLoaded,
    tileErrorCount,
    tileProvidersAttempted,
    tileFailoverInProgress,
    showTileConnectivityBanner,
    tileConnectivityBannerTimer,
    remoteOverlayLayers,
    remoteOverlayLoadGeneration,
    draw,
    modify,
    snap,
    drawSource,
    drawLayer,
    drawType,
    isDrawing,
    drawingTools,
    isMeasuring,
    isBearingMode,
    bearingFromGps,
    bearingGpsMapCoord,
    bearingFirstMapCoord,
    bearingPreviewFeature,
    sketch,
    helpTooltipElement,
    helpTooltip,
    measureTooltipElement,
    measureTooltip,
    measurementOverlays,
    savedDrawings,
    editingFeature,
    noteText,
    hoveredFeature,
    hoveredMarker,
    noteOverlay,
    drawFeatureInfoOverlay,
    drawFeatureInfoPayload,
    drawFeatureInfoEditing,
    drawFeatureEditName,
    drawFeatureEditDescription,
    announceListenEnabled,
    announceListenBusy,
    showNoteModal,
    showSaveDrawingModal,
    newDrawingName,
    isLoadingDrawings,
    showLoadDrawingModal,
    styleCache,
    selectedFeature,
    select,
    translate,
    showContextMenu,
    contextMenuPos,
    contextMenuFeature,
    contextMenuCoord,
    exportRegionPresets,
    startTelemetryReloadInterval,
    onWebsocketReconnected,
    shouldPollTelemetry,
    syncMapNorthIndicatorFromViewRotation,
    flushPendingMapStateSave,
    saveMapState,
    triggerMbtilesUpload,
    onSaveMbtilesDirFromPanel,
    attachMapMoveEndListener,
    scheduleTilePrefetch,
    applyExportRegionPreset,
    applyLayersFromRouteString,
    applyMapViewFromRoute,
    layersTagForShare,
    openPingModalFromMapCenter,
    isLocalUrl,
    isDefaultOnlineUrl,
    isOpenFreeMapStyleUrl,
    isKnownDefaultBasemapUrl,
    resolveRasterTileUrl,
    getOnboardingAnchorEl,
    usesOfflinePmtiles,
    usesOfflineMbtilesRaster,
    offlineMbtilesZoomRange,
    parseZxyFromTileUrl,
    expandRasterTileUrlTemplates,
    offlineTileCacheLookupUrls,
    offlineCachedRasterOnlyLookupUrls,
    getOfflineRasterCacheOnlySource,
    getOfflineMbtilesTopSource,
    getTileSource,
    isTileJsonUrl,
    getTileJsonRasterSource,
    wireRasterTileLoading,
    onOnlineRasterTileLoadedOk,
    onOnlineRasterTileLoadFailure,
    tileProviderLabel,
    dismissTileConnectivityBanner,
    refreshBaseMapTileSources,
    retryMapTiles,
    toggleExportMode,
    cancelExport,
    pollExportStatus,
    lonToTileMin,
    lonToTileMax,
    latToTile,
    isMbtilesFile,
    checkOnboardingTooltip,
    positionOnboardingTooltip,
    dismissOnboardingTooltip,
    onSearchInput,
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
    contextPingHere,
    contextClearMap,
    handleGlobalClick,
    handleMapPointerMove,
    handleMapClick,
    stopDrawing,
    toggleMeasure,
    stopMeasuring,
    pointerMoveHandler,
    stopBearingMode,
    cleanupBearingTooltips,
    setupBearingTooltips,
    toggleBearingMode,
    handleBearingClick,
    finishBearingSegment,
    removeBearingPreview,
    ensureBearingPreviewLine,
    updateBearingPointerUi,
    formatLength,
    formatArea,
    createHelpTooltip,
    createMeasureTooltip,
    onVectorExchangeImport,
    onVectorExchangeImportError,
    onRemoteOverlayError,
    removeRemoteOverlayLayer,
    onMapDragOver,
    onMapDragLeave,
    looksLikeGeoJsonText,
    readFileText,
    readFileArrayBuffer,
    exportVectorGeoJson,
    exportVectorKml,
    exportVectorGpx,
    downloadBlobFile,
    downloadTextFile,
    dedupeTelemetryMarkersForMap,
    dedupeDiscoveredMapNodes,
    updateMarkers,
    createClusterStyle,
    buildClusterItems,
    openCluster,
    closeClusterPanel,
    selectClusterItem,
    extentDiagonal,
    zoomToCluster,
    createMarkerStyle,
    onMarkerClick,
    clearTelemetryPath,
    onLxmfTelemetry,
    formatTimestamp,
    getMdiPath,
    openChat,
    hideDiscoveredNodes,
    getDiscoveredIconName,
    openMapPopout,
    getHashPopoutValue,
    discoveredTypes,
    filteredDiscoveredMarkers,
    showMetadataBadge,
    mapStateKey,
    popoutRouteType,
    isDarkRasterBasemap,
    isPopoutMode,
    trackedPeers,
    estimatedTiles,
    displayCoords,
    formattedDisplayCoords,
    northIndicatorRotateStyle,
    contextMenuCoordRows,
    hasVectorDrawFeatures,
    exportTileLimitExceeded,
    conversationOptions,
    drawFeatureDescriptionSanitized,
    canEditSelectedDrawFeature,
    _mapBooted,
    _unmounted,
});
</script>

<style scoped>
/* Ensure map takes full space */
:deep(.ol-viewport) {
    border-radius: inherit;
}

.cursor-crosshair {
    cursor: crosshair !important;
}

:deep(.ol-tooltip) {
    position: relative;
    background: rgba(0, 0, 0, 0.7);
    border-radius: 4px;
    color: white;
    padding: 4px 8px;
    opacity: 0.7;
    font-size: 12px;
    cursor: default;
    user-select: none;
    text-align: center;
    line-height: 1.2;
}
:deep(.ol-tooltip-measure) {
    opacity: 1;
    font-weight: bold;
}
:deep(.ol-tooltip-static) {
    background-color: #3b82f6;
    color: white;
    border: 1px solid white;
}
:deep(.ol-tooltip-measure:before),
:deep(.ol-tooltip-static:before) {
    border-top: 6px solid rgba(0, 0, 0, 0.7);
    border-right: 6px solid transparent;
    border-left: 6px solid transparent;
    content: "";
    position: absolute;
    bottom: -6px;
    margin-left: -7px;
    left: 50%;
}
:deep(.ol-tooltip-static:before) {
    border-top-color: #3b82f6;
}

@keyframes slide-up {
    from {
        transform: translateY(100%);
    }
    to {
        transform: translateY(0);
    }
}

@keyframes fade-in {
    from {
        opacity: 0;
    }
    to {
        opacity: 1;
    }
}

.animate-slide-up {
    animation: slide-up 0.3s ease-out;
}

.animate-fade-in {
    animation: fade-in 0.3s ease-out;
}

.fade-enter-active,
.fade-leave-active {
    transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}

/* Themed OpenLayers chrome: zoom pill, attribution chip, scale bar. */
:deep(.ol-zoom) {
    background: transparent;
    padding: 0;
    border-radius: 0.75rem;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    box-shadow: 0 10px 25px -5px rgb(0 0 0 / 0.18);
    border: 1px solid var(--mc-border);
}
:deep(.ol-zoom button) {
    width: 2.375rem;
    height: 2.375rem;
    margin: 0;
    border: none;
    border-bottom: 1px solid var(--mc-border);
    border-radius: 0;
    background: var(--mc-surface);
    color: var(--mc-text);
    font-size: 1.25rem;
    font-weight: 600;
    line-height: 1;
    cursor: pointer;
    transition: background-color 0.15s ease;
}
:deep(.ol-zoom button:last-child) {
    border-bottom: none;
}
:deep(.ol-zoom button:hover),
:deep(.ol-zoom button:focus-visible) {
    background: var(--mc-surface-muted);
    color: var(--mc-text);
    outline: none;
}
:deep(.ol-zoom button:focus-visible) {
    box-shadow: inset 0 0 0 2px var(--mc-focus);
}

:deep(.ol-attribution) {
    background: var(--mc-surface);
    border: 1px solid var(--mc-border);
    border-radius: 0.5rem;
    padding: 0;
    right: 0.5rem;
    bottom: 0.5rem;
    box-shadow: 0 4px 12px rgb(0 0 0 / 0.12);
    overflow: hidden;
}
:deep(.ol-attribution ul) {
    color: var(--mc-text-muted);
    font-size: 0.625rem;
    padding: 0.25rem 0.5rem;
    text-shadow: none;
}
:deep(.ol-attribution ul a) {
    color: var(--mc-focus);
}
:deep(.ol-attribution.ol-uncollapsible) {
    height: auto;
    padding: 0.25rem 0.5rem;
}
:deep(.ol-attribution.ol-uncollapsible ul) {
    padding: 0;
}
:deep(.ol-attribution button) {
    background: transparent;
    color: var(--mc-text-muted);
    width: 1.5rem;
    height: 1.5rem;
    margin: 0;
    border-radius: 0.5rem;
}
:deep(.ol-attribution button:hover),
:deep(.ol-attribution button:focus-visible) {
    background: var(--mc-surface-muted);
    color: var(--mc-text);
}
:deep(.ol-attribution button span) {
    line-height: 1.4;
}

/* When the attribution control is mounted into the corner row it must flow
   inline next to the scale chip instead of using OpenLayers absolute corners. */
.ol-attribution-mount :deep(.ol-attribution) {
    position: static;
    right: auto;
    bottom: auto;
    max-width: 100%;
}

.ol-scale-line-host :deep(.ol-scale-line) {
    position: relative;
    bottom: auto;
    left: auto;
    right: auto;
    top: auto;
    background: color-mix(in srgb, var(--mc-surface) 88%, transparent);
    backdrop-filter: blur(8px);
    border: 1px solid var(--mc-border);
    border-radius: 0.5rem;
    padding: 3px 8px;
    max-width: 100%;
    box-shadow: 0 4px 12px rgb(0 0 0 / 0.12);
    --ol-foreground-color: var(--mc-text);
    --ol-subtle-foreground-color: var(--mc-text);
}
.ol-scale-line-host :deep(.ol-scale-line-inner) {
    border-color: var(--mc-text);
    color: var(--mc-text);
    font-size: 0.625rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
}

.ol-scale-line-host--dark-basemap :deep(.ol-scale-line) {
    background: transparent;
    border-color: transparent;
    box-shadow: none;
    backdrop-filter: none;
    --ol-foreground-color: rgba(255, 255, 255, 0.85);
    --ol-subtle-foreground-color: rgba(255, 255, 255, 0.85);
}
.ol-scale-line-host--dark-basemap :deep(.ol-scale-line-inner) {
    color: rgba(255, 255, 255, 0.9);
    border-color: rgba(255, 255, 255, 0.85);
    text-shadow:
        0 0 2px rgba(0, 0, 0, 0.9),
        0 1px 3px rgba(0, 0, 0, 0.85);
}

@media (max-width: 639px) {
    :deep(.ol-zoom) {
        left: auto;
        right: 0.75rem;
        top: auto;
        bottom: calc(0.75rem + env(safe-area-inset-bottom, 0px));
        z-index: 12;
    }
    :deep(.ol-attribution) {
        bottom: calc(5.5rem + env(safe-area-inset-bottom, 0px));
        right: 0.75rem;
    }
}
</style>
