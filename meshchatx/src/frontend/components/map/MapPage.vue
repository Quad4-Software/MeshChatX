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
                        <option v-for="t in discoveredTypes" :key="t" :value="t">
                            {{ t.replace("Interface", "") }}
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

<script>
import { useConfigStore } from "../../js/stores/configStore";

import { getCurrentInstance, markRaw } from "vue";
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
import { buildMeshchatMapUri, buildWebHashMapUrl } from "../../js/mapLinkUtils.js";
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

export default {
    name: "MapPage",
    components: {
        ContextMenuItem,
        ContextMenuPanel,
        ContextMenuDivider,
        MaterialDesignIcon,
        MapClusterPanel,
        MapMarkerPanel,
        MapDrawingToolbar,
        MapBearingInstructions,
        MapSearchBar,
        MapExportInstructions,
        MapExportConfigPanel,
        MapExportProgressPanel,
        MapLoadingOverlay,
        MapSidePanel,
        MapSaveDrawingModal,
        MapLoadDrawingModal,
        MapMobileNoteModal,
    },
    props: {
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
    },
    emits: ["update-title"],
    setup() {
        const inst = getCurrentInstance();
        return {
            ...useMapPing({
                t: (key) => inst?.proxy.$t(key),
                getLayers: () => inst?.proxy.layersTagForShare(),
            }),
        };
    },
    data() {
        return {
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
        };
    },
    computed: {
        discoveredTypes() {
            const types = new Set();
            for (const f of this.discoveredMarkers) {
                const t = f.get("discovered")?.type;
                if (t) types.add(t);
            }
            return [...types].sort();
        },
        filteredDiscoveredMarkers() {
            if (!this.discoveredTypeFilter) {
                return this.discoveredMarkers;
            }
            return this.discoveredMarkers.filter(
                (f) => (f.get("discovered")?.type || "") === this.discoveredTypeFilter
            );
        },
        showMetadataBadge() {
            if (!this.metadata || !this.metadata.name) {
                return false;
            }
            if (this.metadata.name.startsWith("Map Export")) {
                return false;
            }
            const path = String(this.metadata.path || "");
            return !path.endsWith("starter_world.mbtiles");
        },
        mapStateKey() {
            const identityHash = this.config?.identity_hash || useConfigStore().config?.identity_hash || null;
            return mapViewStateKey(identityHash, this.tabStorageId || null);
        },
        popoutRouteType() {
            if (this.$route?.meta?.popoutType) {
                return this.$route.meta.popoutType;
            }
            return this.$route?.query?.popout ?? this.getHashPopoutValue();
        },
        isDarkRasterBasemap() {
            const u = (this.tileServerUrl || "").toLowerCase();
            return u.includes("dark_all");
        },
        isPopoutMode() {
            return this.popoutRouteType === "map";
        },
        trackedPeers() {
            return this.telemetryList.filter((t) => t.is_tracking);
        },
        estimatedTiles() {
            if (!this.selectedBbox) return 0;
            const [minLon, minLat, maxLon, maxLat] = this.selectedBbox;
            if (
                !Number.isFinite(minLon) ||
                !Number.isFinite(minLat) ||
                !Number.isFinite(maxLon) ||
                !Number.isFinite(maxLat)
            ) {
                return 0;
            }
            let total = 0;
            const minZoom = Math.max(0, Math.floor(this.exportMinZoom));
            const maxZoom = Math.max(minZoom, Math.min(22, Math.floor(this.exportMaxZoom)));
            for (let z = minZoom; z <= maxZoom; z++) {
                const n = 2 ** z;
                const lonSpan = maxLon - minLon;
                let xCount;
                const x1 = this.lonToTileMin(minLon, z);
                const x2 = this.lonToTileMax(maxLon, z);
                if (lonSpan >= 360 - 1e-9) {
                    xCount = n;
                } else if (lonSpan < 0) {
                    xCount = n - x1 + (x2 + 1);
                } else {
                    xCount = Math.max(0, x2 - x1 + 1);
                }
                const y1 = this.latToTile(maxLat, z);
                const y2 = this.latToTile(minLat, z);
                const yCount = Math.max(0, Math.abs(y2 - y1) + 1);
                total += xCount * yCount;
            }
            return Number.isFinite(total) ? total : 0;
        },
        displayCoords() {
            const c = this.cursorCoords || this.currentCenter;
            if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
                return c;
            }
            return null;
        },
        formattedDisplayCoords() {
            // Depend on geoWasmEpoch so the readout refreshes when WASM becomes ready.
            void this.geoWasmEpoch;
            const c = this.displayCoords;
            if (!c) {
                return "--";
            }
            const [lon, lat] = c;
            const res = formatCoordinate(lon, lat, this.coordinateFormat, {
                hasRef: true,
                refLat: this.currentCenter?.[1] || 0,
                refLon: this.currentCenter?.[0] || 0,
            });
            return res?.text || `${Number(lat).toFixed(6)}, ${Number(lon).toFixed(6)}`;
        },
        northIndicatorRotateStyle() {
            const r = this.mapViewRotationRad || 0;
            return {
                transform: `rotate(${-r}rad)`,
                transformOrigin: "center center",
            };
        },
        contextMenuCoordRows() {
            if (!this.contextMenuCoord) {
                return [];
            }
            const [lon, lat] = this.contextMenuCoord;
            const refLat = this.currentCenter?.[1] || lat;
            const refLon = this.currentCenter?.[0] || lon;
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
        },
        hasVectorDrawFeatures() {
            return Boolean(this.drawSource && this.drawSource.getFeatures().length > 0);
        },
        exportTileLimitExceeded() {
            return this.estimatedTiles > MAX_EXPORT_TILES;
        },
        conversationOptions() {
            const out = [];
            for (const c of Object.values(this.peers || {})) {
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
        },
        drawFeatureDescriptionSanitized() {
            const p = this.drawFeatureInfoPayload;
            if (!p || !p.description?.trim() || !p.descriptionIsHtml) {
                return "";
            }
            return DOMPurify.sanitize(p.description, {
                USE_PROFILES: { html: true },
                FORBID_ATTR: ["style"],
            });
        },
        canEditSelectedDrawFeature() {
            return this.isEditableDrawFeature(this.selectedFeature);
        },
    },
    watch: {
        isSettingsOpen(open) {
            if (open) {
                this.$nextTick(() => this.clampSettingsPanelIntoView());
            }
        },
        selectedMarker(newVal, oldVal) {
            // Close mini-chat if the selected peer changed
            if (!newVal || !oldVal || newVal.telemetry?.destination_hash !== oldVal.telemetry?.destination_hash) {
                this.isMiniChatOpen = false;
            }
            // Re-evaluate zoom-gated labels when selection changes.
            if (typeof this.markerLayer?.changed === "function") {
                this.markerLayer.changed();
            }
        },
        showSaveDrawingModal(val) {
            if (val) {
                this.$nextTick(() => {
                    this.$refs.saveDrawingModal?.focusNameInput?.();
                });
            }
        },
        "$route.query": {
            handler() {
                const name = this.$route.name;
                if (name !== "map" && name !== "map-popout") {
                    return;
                }
                if (this.embedded && !this.isActiveTab) {
                    return;
                }
                if (!this.map || !this.markerSource) {
                    return;
                }
                this.applyMapViewFromRoute();
            },
            deep: true,
        },
        isActiveTab(active) {
            if (active) {
                this.bootMap().then(() => {
                    if (this.map && typeof this.map.updateSize === "function") {
                        this.map.updateSize();
                    }
                    if (this.embedded) {
                        this.applyMapViewFromRoute();
                    }
                });
                return;
            }
            if (!active || !this.map) {
                return;
            }
            this.$nextTick(() => {
                if (this.map && typeof this.map.updateSize === "function") {
                    this.map.updateSize();
                }
            });
            if (this.embedded) {
                this.applyMapViewFromRoute();
            }
        },
        clusterMarkersEnabled() {
            this.updateMarkers();
        },
    },
    async mounted() {
        await this.getConfig();
        await this.refreshGeoWasmEpoch();

        // Load persisted map state
        try {
            const savedState = await TileCache.getMapState(this.mapStateKey);
            if (savedState) {
                this.currentCenter = savedState.center || [0, 0];
                this.currentZoom = savedState.zoom || 2;
                if (savedState.offlineEnabled !== undefined) this.offlineEnabled = savedState.offlineEnabled;
                // Tile URL comes from identity config (defaults to OSM). Do not let a stale
                // TileCache map-state override the configured basemap.
                if (savedState.telemetry) this.telemetryList = savedState.telemetry;

                // Temporarily store drawings to restore after map/source init
                this._persistedDrawings = savedState.drawings;
            }
        } catch (e) {
            console.warn("Failed to load map state from cache", e);
        }
        try {
            const lo = localStorage.getItem(STORAGE_KEYS.MAP_OFFLINE_MODE);
            if (lo === "1") this.offlineEnabled = true;
            else if (lo === "0") this.offlineEnabled = false;
        } catch {
            /* ignore */
        }

        await this.bootMap();

        await this.checkOfflineMap();
        await this.loadMBTilesList();

        await this.fetchPeers();
        await this.fetchTelemetryMarkers();

        // Handle view modes
        if (this.$route.query.view === "discovered") {
            await this.mapDiscoveredNodes();
        }

        // Listen for websocket messages
        onWsEvent(WS_EVENTS.LXMF_TELEMETRY, this.onLxmfTelemetry);

        this.onConfigUpdatedExternally = (cfg) => {
            if (!cfg || typeof cfg !== "object") {
                return;
            }
            if (Object.prototype.hasOwnProperty.call(cfg, "announce_store_map_data")) {
                this.announceListenEnabled = Boolean(cfg.announce_store_map_data);
                if (this.config) {
                    this.config.announce_store_map_data = cfg.announce_store_map_data;
                }
            }
            if (Object.prototype.hasOwnProperty.call(cfg, "map_coordinate_format")) {
                const fmt = normalizeCoordinateFormat(cfg.map_coordinate_format);
                this.coordinateFormat = fmt;
                if (this.config) {
                    this.config.map_coordinate_format = fmt;
                }
                if (fmt !== "wgs84") {
                    this.refreshGeoWasmEpoch();
                }
            }
        };
        GlobalEmitter.on(EMITTER_EVENTS.CONFIG_UPDATED, this.onConfigUpdatedExternally);

        this.applyMapViewFromRoute();

        this.attachMapMoveEndListener();

        // Check if onboarding tooltip should be shown
        this.checkOnboardingTooltip();

        // Add click outside handler for search
        document.addEventListener("click", this.handleClickOutside);

        // Check screen size for mobile
        this.checkScreenSize();
        window.addEventListener("resize", this.checkScreenSize);

        document.addEventListener("keydown", this.onDeleteKey);

        // Update info every few seconds
        this.reloadInterval = setInterval(() => {
            if (this.shouldPollTelemetry()) {
                this.fetchTelemetryMarkers();
            }
        }, 30000);
        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.onWebsocketReconnected);

        // Flush pending debounced map state when the page is hidden or killed so the
        // last view survives an app restart (beforeUnmount never runs on process kill).
        this._onPageHideFlush = () => this.flushPendingMapStateSave();
        this._onVisibilityFlush = () => {
            if (document.visibilityState === "hidden") this.flushPendingMapStateSave();
        };
        window.addEventListener("pagehide", this._onPageHideFlush);
        document.addEventListener("visibilitychange", this._onVisibilityFlush);
    },
    beforeUnmount() {
        this._unmounted = true;
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.onWebsocketReconnected);
        if (this.map && this.map.getViewport()) {
            this.map.getViewport().removeEventListener("contextmenu", this.onContextMenu);
        }
        if (this.onConfigUpdatedExternally) {
            GlobalEmitter.off(EMITTER_EVENTS.CONFIG_UPDATED, this.onConfigUpdatedExternally);
        }
        document.removeEventListener("click", this.handleGlobalClick);
        window.removeEventListener("pagehide", this._onPageHideFlush);
        document.removeEventListener("visibilitychange", this._onVisibilityFlush);
        this.flushPendingMapStateSave();
        if (this.reloadInterval) clearInterval(this.reloadInterval);
        if (this._prefetchTimer) {
            clearTimeout(this._prefetchTimer);
            this._prefetchTimer = null;
        }
        if (this.exportInterval) clearInterval(this.exportInterval);
        if (this.searchTimeout) clearTimeout(this.searchTimeout);
        if (this.tileConnectivityBannerTimer) {
            clearTimeout(this.tileConnectivityBannerTimer);
            this.tileConnectivityBannerTimer = null;
        }
        document.removeEventListener("click", this.handleClickOutside);
        window.removeEventListener("resize", this.checkScreenSize);
        document.removeEventListener("keydown", this.onDeleteKey);
        offWsEvent(WS_EVENTS.LXMF_TELEMETRY, this.onLxmfTelemetry);
        if (this._pointerMoveRaf != null) {
            cancelAnimationFrame(this._pointerMoveRaf);
            this._pointerMoveRaf = null;
        }
        if (this.settingsPanelDrag?.rafId != null) {
            cancelAnimationFrame(this.settingsPanelDrag.rafId);
            this.settingsPanelDrag.rafId = null;
        }
        if (this._pluginMapProviderId) {
            unregisterMapProvider(this._pluginMapProviderId);
            this._pluginMapProviderId = null;
        }
        const settingsEl = this.$refs.settingsPanel;
        if (settingsEl) {
            settingsEl.style.transform = "";
            settingsEl.style.willChange = "";
        }
        if (this.map) {
            for (const id of Object.keys(this.remoteOverlayLayers || {})) {
                this.removeRemoteOverlayLayer(id);
            }
            const v = this.map.getView();
            if (v && typeof v.un === "function") {
                v.un("change:rotation", this.syncMapNorthIndicatorFromViewRotation);
            }
            this.map.setTarget(null);
            this.map = null;
            if (window.__mcxMap) {
                delete window.__mcxMap;
            }
        }
    },
    methods: {
        onWebsocketReconnected() {
            if (this.shouldPollTelemetry()) {
                this.fetchTelemetryMarkers();
            }
        },
        shouldPollTelemetry() {
            return shouldPollKeepAliveEmbedded(this.embedded, this.isActiveTab);
        },
        syncMapNorthIndicatorFromViewRotation() {
            if (!this.map) {
                return;
            }
            const view = this.map.getView();
            if (!view || typeof view.getRotation !== "function") {
                return;
            }
            this.mapViewRotationRad = view.getRotation();
        },
        flushPendingMapStateSave() {
            if (this._saveStateTimer) {
                clearTimeout(this._saveStateTimer);
                this._saveStateTimer = null;
            }
            if (!this._pendingSaveResolvers || this._pendingSaveResolvers.length === 0) {
                return;
            }
            const pending = this._pendingSaveResolvers.slice();
            this._pendingSaveResolvers = [];
            this.saveMapStateImmediate().then(
                () => pending.forEach((p) => p.resolve()),
                (e) => pending.forEach((p) => p.reject(e))
            );
        },
        saveMapState() {
            if (!this._pendingSaveResolvers) {
                this._pendingSaveResolvers = [];
            }
            return new Promise((resolve, reject) => {
                this._pendingSaveResolvers.push({ resolve, reject });
                if (this._saveStateTimer) clearTimeout(this._saveStateTimer);
                this._saveStateTimer = setTimeout(async () => {
                    const pending = this._pendingSaveResolvers.slice();
                    this._pendingSaveResolvers = [];
                    this._saveStateTimer = null;
                    try {
                        await this.saveMapStateImmediate();
                        pending.forEach((p) => p.resolve());
                    } catch (e) {
                        pending.forEach((p) => p.reject(e));
                    }
                }, 150);
            });
        },
        async saveMapStateImmediate() {
            try {
                let drawings = null;
                if (this.drawSource) {
                    const format = new GeoJSON();
                    const features = this.serializeFeatures(this.drawSource.getFeatures());
                    drawings = format.writeFeatures(features, {
                        dataProjection: "EPSG:4326",
                        featureProjection: "EPSG:3857",
                    });
                }
                const state = JSON.parse(
                    JSON.stringify({
                        center: this.currentCenter,
                        zoom: this.currentZoom,
                        offlineEnabled: this.offlineEnabled,
                        tileServerUrl: this.tileServerUrl,
                        drawings: drawings,
                        telemetry: this.telemetryList,
                    })
                );
                await TileCache.setMapState(this.mapStateKey, state);
                console.log("Map state persisted to cache, drawings size:", drawings ? drawings.length : 0);
            } catch (e) {
                console.error("Failed to save map state", e);
            }
        },
        async getConfig() {
            try {
                const response = await window.api.get(apiPath("/config"));
                this.config = response.data.config;
                this.offlineEnabled = this.config.map_offline_enabled;
                this.announceListenEnabled = Boolean(this.config.announce_store_map_data);
                this.cachingEnabled =
                    this.config.map_tile_cache_enabled !== undefined ? this.config.map_tile_cache_enabled : true;
                this.mbtilesDir = this.config.map_mbtiles_dir || "";
                const fmt = normalizeCoordinateFormat(this.config.map_coordinate_format);
                this.coordinateFormat = fmt;
                if (this.config.map_tile_server_url) {
                    this.tileServerUrl = this.config.map_tile_server_url;
                }
                if (this.config.map_nominatim_api_url) {
                    this.nominatimApiUrl = effectiveGeocoderBase(this.config.map_nominatim_api_url);
                }
            } catch (e) {
                console.error("Failed to load config", e);
            }
        },
        async onCoordinateFormatChange() {
            const fmt = normalizeCoordinateFormat(this.coordinateFormat);
            this.coordinateFormat = fmt;
            if (fmt !== "wgs84") {
                await this.refreshGeoWasmEpoch();
            }
            try {
                await window.api.patch(apiPath("/config"), { map_coordinate_format: fmt });
                if (this.config) {
                    this.config.map_coordinate_format = fmt;
                }
            } catch (e) {
                console.error("Failed to save coordinate format", e);
            }
        },
        async refreshGeoWasmEpoch() {
            const ready = await ensureGeoCoordsReady();
            this.geoWasmEpoch += 1;
            logGeoFallbackInfoOnce();
            return ready;
        },
        async loadMBTilesList() {
            try {
                const [mbtilesRes, pmtilesRes] = await Promise.all([
                    window.api.get(apiPath("/map/mbtiles")),
                    window.api.get(apiPath("/map/pmtiles")).catch(() => ({ data: [] })),
                ]);
                this.mbtilesList = [
                    ...(Array.isArray(pmtilesRes.data) ? pmtilesRes.data : []),
                    ...(Array.isArray(mbtilesRes.data) ? mbtilesRes.data : []),
                ];
            } catch (e) {
                console.error("Failed to load offline map list", e);
            }
        },
        async setActiveMBTiles(filename) {
            try {
                await window.api.post(apiPath("/map/mbtiles/active"), { filename });
                await this.checkOfflineMap();
                await this.loadMBTilesList();
                ToastUtils.success(this.$t("map.source_updated"));
            } catch {
                ToastUtils.error(this.$t("map.failed_set_active"));
            }
        },
        triggerMbtilesUpload() {
            const input = this.$refs.fileInput;
            if (input && typeof input.click === "function") {
                input.click();
            }
        },
        async restoreStarterTiles() {
            try {
                await window.api.post(apiPath("/map/mbtiles/restore-starter"), {});
                await this.checkOfflineMap();
                await this.loadMBTilesList();
                ToastUtils.success(this.$t("map.starter_restored"));
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("map.failed_restore_starter"));
            }
        },
        async deleteMBTiles(filename) {
            if (!(await DialogUtils.confirm(this.$t("map.delete_file_confirm", { name: filename })))) return;
            try {
                const route = filename.toLowerCase().endsWith(".pmtiles")
                    ? `/map/pmtiles/${encodeURIComponent(filename)}`
                    : `/map/mbtiles/${encodeURIComponent(filename)}`;
                await window.api.delete(apiPath(route));
                await this.loadMBTilesList();
                if (this.metadata && this.metadata.path && this.metadata.path.endsWith(filename)) {
                    await this.checkOfflineMap();
                }
                ToastUtils.success(this.$t("map.file_deleted"));
            } catch {
                ToastUtils.error(this.$t("map.failed_delete_file"));
            }
        },
        async saveMBTilesDir() {
            try {
                await window.api.patch(apiPath("/config"), {
                    map_mbtiles_dir: this.mbtilesDir,
                });
                ToastUtils.success(this.$t("map.storage_saved"));
                this.loadMBTilesList();
            } catch {
                ToastUtils.error(this.$t("map.failed_save_storage"));
            }
        },
        onSaveMbtilesDirFromPanel(value) {
            this.mbtilesDir = value;
            this.saveMBTilesDir();
        },
        async bootMap() {
            if (this._mapBooted) {
                return;
            }
            if (this.embedded && !this.isActiveTab) {
                return;
            }
            this._mapBooted = true;
            try {
                await this.initMap();
            } catch (e) {
                this._mapBooted = false;
                console.error("Map initialization failed", e);
                return;
            }
            if (this.telemetryList.length > 0) {
                this.updateMarkers();
            }
            if (this._persistedDrawings && this.drawSource) {
                try {
                    const features = readGeoJsonToFeatures(this._persistedDrawings, "EPSG:3857");
                    this.drawSource.addFeatures(features);
                    this.rebuildMeasurementOverlays();
                } catch (e) {
                    console.error("Failed to restore persisted drawings", e);
                }
                delete this._persistedDrawings;
            }
            this.attachMapMoveEndListener();
            this.applyMapViewFromRoute();
        },
        attachMapMoveEndListener() {
            if (!this.map || this._moveEndAttached) {
                return;
            }
            this._moveEndAttached = true;
            this.map.on("moveend", () => {
                const view = this.map.getView();
                // toLonLat and getZoom can return null or NaN, so keep
                // the last good values and never render garbage.
                const c = view && typeof view.getCenter === "function" ? toLonLat(view.getCenter()) : null;
                if (Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1])) {
                    this.currentCenter = c;
                }
                const z = view && typeof view.getZoom === "function" ? view.getZoom() : null;
                if (Number.isFinite(z)) {
                    this.currentZoom = z;
                }
                this.saveMapState();
                this.updateMarkers();
                this.scheduleTilePrefetch();
            });
        },
        scheduleTilePrefetch() {
            if (this._prefetchTimer) {
                clearTimeout(this._prefetchTimer);
            }
            this._prefetchTimer = setTimeout(() => {
                this._prefetchTimer = null;
                this.prefetchViewportRing();
            }, 400);
        },
        async prefetchViewportRing() {
            if (this.offlineEnabled || !this.cachingEnabled || !this.map) {
                return;
            }
            const url = (this.tileServerUrl || DEFAULT_OSM_RASTER).trim();
            if (!url.includes("{z}") || this.isOpenFreeMapStyleUrl(url)) {
                return;
            }
            const tiles = neighborTileCoords(this.currentCenter[0], this.currentCenter[1], this.currentZoom, 1);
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
        },
        async initMap() {
            const parsedLat = parseFloat(this.config?.map_default_lat || 0);
            const parsedLon = parseFloat(this.config?.map_default_lon || 0);
            const parsedZoom = parseInt(this.config?.map_default_zoom || 2, 10);
            // Reject stored junk (e.g. non-numeric strings) instead of
            // seeding the view with NaN.
            const defaultLat = Number.isFinite(parsedLat) ? parsedLat : 0;
            const defaultLon = Number.isFinite(parsedLon) ? parsedLon : 0;
            const defaultZoom = Number.isFinite(parsedZoom) ? parsedZoom : 2;

            // Use saved state if available, otherwise use defaults
            const startCenter =
                this.currentCenter[0] !== 0 || this.currentCenter[1] !== 0
                    ? fromLonLat(this.currentCenter)
                    : fromLonLat([defaultLon, defaultLat]);
            const startZoom = this.currentZoom !== 2 ? this.currentZoom : defaultZoom;

            const baseLayer = await this.buildBaseMapLayer();
            // The component may have unmounted while the base layer awaited.
            if (this._unmounted || !this.$refs.mapContainer) {
                return;
            }
            if (baseLayer && typeof baseLayer.once === "function") {
                // WebGL context creation or a context loss at runtime renders
                // the MapLibre layer blank. Rebuild once on the CPU path.
                baseLayer.once("maplibre-init-error", async () => {
                    try {
                        this._forcedBasemapRenderer = "cpu";
                        if (this.map) {
                            this.map.removeLayer(baseLayer);
                            const fallback = await this.buildBaseMapLayer();
                            this.map.getLayers().insertAt(0, fallback);
                        }
                    } catch (e) {
                        console.warn("CPU basemap fallback after WebGL failure failed", e);
                    }
                });
            }
            const mapPixelRatio = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
            this.map = new OlMap({
                target: this.$refs.mapContainer,
                layers: [baseLayer],
                view: new View({
                    center: startCenter,
                    zoom: startZoom,
                }),
                controls: defaultControls({
                    attributionOptions: {
                        collapsible: true,
                        ...(this.$refs.attributionMount ? { target: this.$refs.attributionMount } : {}),
                    },
                    rotate: false,
                }),
                pixelRatio: mapPixelRatio,
                maxTilesLoading: 48,
            });
            // Test/debug handle so e2e specs can drive the view directly.
            window.__mcxMap = this.map;

            const mapView = this.map.getView();
            if (mapView && typeof mapView.on === "function" && typeof mapView.getRotation === "function") {
                mapView.on("change:rotation", this.syncMapNorthIndicatorFromViewRotation);
                this.syncMapNorthIndicatorFromViewRotation();
            }

            // setup drawing layer
            this.drawSource = new VectorSource();
            this.drawLayer = new VectorLayer({
                source: this.drawSource,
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
                        return this.createMarkerStyle({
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
            this.map.addLayer(this.drawLayer);
            this.attachDrawPersistence();

            this.noteOverlay = new Overlay({
                element: this.$refs.noteOverlayElement,
                autoPan: {
                    animation: {
                        duration: 250,
                    },
                },
            });
            this.map.addOverlay(this.noteOverlay);

            this.drawFeatureInfoOverlay = new Overlay({
                element: this.$refs.drawFeatureInfoElement,
                offset: [0, -10],
                positioning: "bottom-center",
                stopEvent: true,
            });
            this.map.addOverlay(this.drawFeatureInfoOverlay);

            this.modify = new Modify({ source: this.drawSource });
            this.modify.on("modifystart", (e) => {
                const feats = (e.features && e.features.getArray()) || this.select.getFeatures().getArray();
                feats.forEach((f) => this.clearMeasurementOverlay(f));
            });
            this.modify.on("modifyend", (e) => {
                const feats = (e.features && e.features.getArray()) || this.select.getFeatures().getArray();
                feats.forEach((f) => this.finalizeMeasurementOverlay(f));
                this.saveMapState();
                this.syncDrawFeatureInfoOverlay();
            });
            this.map.addInteraction(this.modify);

            this.select = new Select({
                layers: [this.drawLayer],
                hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
                style: null, // Keep original feature style
            });
            this.select.on("select", (e) => {
                const picked = e.selected[0];
                this.drawFeatureInfoEditing = false;
                this.selectedFeature = picked ? markRaw(picked) : null;
                this.syncDrawFeatureInfoOverlay();
            });
            this.map.addInteraction(this.select);

            this.translate = new Translate({
                features: this.select.getFeatures(),
                layers: [this.drawLayer], // Only move drawing layer items, not telemetry
            });
            this.translate.on("translateend", (e) => {
                const feats = (e.features && e.features.getArray()) || this.select.getFeatures().getArray();
                feats.forEach((f) => this.finalizeMeasurementOverlay(f));
                this.saveMapState();
                this.syncDrawFeatureInfoOverlay();
            });
            this.map.addInteraction(this.translate);

            // Default to Select tool
            this.drawType = "Select";
            this.select.setActive(true);
            this.translate.setActive(true);
            this.modify.setActive(true);

            this.snap = new Snap({ source: this.drawSource });
            this.map.addInteraction(this.snap);

            // Right-click context menu
            this.map.getViewport().addEventListener("contextmenu", this.onContextMenu);

            // setup history layer (trail)
            this.historySource = new VectorSource();
            this.historyLayer = new VectorLayer({
                source: this.historySource,
                style: new Style({
                    stroke: new Stroke({
                        color: "rgba(234, 179, 8, 0.6)", // yellow-500 light
                        width: 3,
                        lineDash: [10, 10], // dashed trail
                    }),
                }),
                zIndex: 40,
            });
            this.map.addLayer(this.historyLayer);

            // setup telemetry markers
            this.markerSource = new VectorSource();
            this.markerLayer = new VectorLayer({
                source: this.markerSource,
                updateWhileAnimating: false,
                updateWhileInteracting: false,
                style: (feature) => {
                    const isHovered = this.hoveredMarker === feature;

                    if (feature.get("cluster")) {
                        const style = this.createClusterStyle(feature.get("clusterCount") || 0, isHovered);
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
                    const zoom = this.map?.getView?.()?.getZoom?.();
                    const selectedHash = this.selectedMarker?.telemetry?.destination_hash;
                    const t = feature.get("telemetry");
                    const peer = feature.get("peer");
                    const disc = feature.get("discovered");
                    const isSelected = Boolean(
                        (t && selectedHash && t.destination_hash === selectedHash) ||
                        (disc && this.selectedMarker?.discovered && this.selectedMarker.discovered === disc)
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
                                iconPath = this.getMdiPath(peer.lxmf_user_icon.icon_name);
                            }
                        }
                    } else if (disc) {
                        displayName = disc.name;
                        iconColor = DEFAULT_PEER_GLYPH;
                        bgColor = DEFAULT_DISCOVERED_FACE;
                        iconPath = this.getMdiPath(this.getDiscoveredIconName(disc));
                    } else if (feature === this.queryMarker) {
                        displayName = "Search Result";
                        iconColor = DEFAULT_PEER_GLYPH;
                        bgColor = "#dc2626";
                    }

                    const style = this.createMarkerStyle({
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
            this.map.addLayer(this.markerLayer);

            this.map.on("pointermove", this.handleMapPointerMove);
            this.map.on("click", (evt) => {
                if (this.isClickFromDrawFeatureInfo(evt)) {
                    return;
                }
                if (this.isBearingMode) {
                    this.handleBearingClick(evt);
                    this.closeContextMenu();
                    return;
                }
                this.handleMapClick(evt);
                this.$refs.mapDrawingToolbar?.collapseMobile?.();
                this.closeContextMenu();
                const feature = this.map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
                    hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
                });
                if (feature && feature.get("cluster")) {
                    this.openCluster(feature);
                } else if (feature && (feature.get("telemetry") || feature.get("discovered"))) {
                    this.onMarkerClick(feature);
                    this.selectedCluster = null;
                } else {
                    this.selectedMarker = null;
                    this.selectedCluster = null;
                    if (feature && this.isMapInfoFeature(feature)) {
                        this.drawFeatureInfoEditing = false;
                        this.selectedFeature = markRaw(feature);
                        this.syncDrawFeatureInfoOverlay();
                    } else if (!feature) {
                        this.selectedFeature = null;
                        this.drawFeatureInfoEditing = false;
                        this.syncDrawFeatureInfoOverlay();
                    }
                }

                // Deselect drawing if clicking empty space
                if (!feature && this.select) {
                    this.select.getFeatures().clear();
                    this.selectedFeature = null;
                    this.syncDrawFeatureInfoOverlay();
                }
            });

            this.currentCenter = [defaultLon, defaultLat];
            this.currentZoom = defaultZoom;

            // Setup dragBox for export
            this.dragBox = new DragBox({
                condition: () => this.isExportMode,
            });

            this.dragBox.on("boxend", () => {
                const extent = this.dragBox.getGeometry().getExtent();
                const min = toLonLat([extent[0], extent[1]]);
                const max = toLonLat([extent[2], extent[3]]);
                this.selectedBbox = [min[0], min[1], max[0], max[1]];
                this.exportMinZoom = Math.floor(this.map.getView().getZoom());
                this.exportMaxZoom = Math.min(this.exportMinZoom + 3, 18);
            });

            this.map.addInteraction(this.dragBox);
            await this.$nextTick();
            if (this._unmounted || !this.map || !this.$refs.mapContainer) {
                return;
            }
            if (this.$refs.scaleLineMount) {
                this.map.addControl(
                    new ScaleLine({
                        target: this.$refs.scaleLineMount,
                        units: "metric",
                    })
                );
            }
            this.isMapLoaded = true;

            this._pluginMapProviderId =
                this.embedded && this.tabStorageId
                    ? `embedded:${this.tabStorageId}`
                    : `standalone:${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6)}`;
            registerMapProvider({
                id: this._pluginMapProviderId,
                map: this.map,
                isActive: () => !this.embedded || Boolean(this.isActiveTab),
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
            document.addEventListener("click", this.handleGlobalClick);
        },
        applyExportRegionPreset(preset) {
            if (!preset || !preset.bbox) {
                return;
            }
            this.selectedBbox = preset.bbox.slice();
            this.exportMinZoom = preset.minZoom;
            this.exportMaxZoom = preset.maxZoom;
        },
        applyLayersFromRouteString(layersStr) {
            if (!layersStr || typeof layersStr !== "string") {
                return;
            }
            const parts = layersStr
                .split(",")
                .map((s) => s.trim().toLowerCase())
                .filter(Boolean);
            if (parts.includes("discovered")) {
                this.mapDiscoveredNodes({ skipFit: true, silent: true });
            }
        },
        applyMapViewFromRoute() {
            if (!this.map || !this.markerSource) {
                return;
            }
            const q = this.$route.query || {};
            const latRaw = q.lat;
            const lonRaw = q.lon;
            if (latRaw == null || lonRaw == null || latRaw === "" || lonRaw === "") {
                if (q.layers) {
                    this.applyLayersFromRouteString(String(q.layers));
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

            if (this.queryMarker) {
                this.markerSource.removeFeature(this.queryMarker);
                this.queryMarker = null;
            }

            this.map.getView().setCenter(fromLonLat([lon, lat]));
            this.map.getView().setZoom(zoom);

            const feature = new Feature({
                geometry: new Point(fromLonLat([lon, lat])),
                originalCoord: fromLonLat([lon, lat]),
            });
            feature.setStyle(
                this.createMarkerStyle({
                    iconColor: DEFAULT_PEER_GLYPH,
                    bgColor: "#2563eb",
                    label: String(label),
                    isStale: false,
                    iconPath: null,
                    showLabel: true,
                })
            );
            this.queryMarker = feature;
            this.markerSource.addFeature(feature);

            if (q.layers) {
                this.applyLayersFromRouteString(String(q.layers));
            }
        },
        layersTagForShare() {
            return this.discoveredVisible ? "discovered" : "";
        },
        async shareMapView() {
            if (!this.map) {
                return;
            }
            const view = this.map.getView();
            const c = toLonLat(view.getCenter());
            const z = view.getZoom();
            const lat = c[1];
            const lon = c[0];
            const layers = this.layersTagForShare();
            const mesh = buildMeshchatMapUri({ lat, lon, zoom: z, layers });
            const web = buildWebHashMapUrl({ lat, lon, zoom: z, layers });
            const text = `${this.$t("map.share_message_prefix")} ${mesh}\n${web}`;
            try {
                if (navigator?.clipboard?.writeText) {
                    await navigator.clipboard.writeText(text);
                    ToastUtils.success(this.$t("map.share_copied"));
                } else {
                    ToastUtils.info(text);
                }
            } catch (e) {
                console.error(e);
                ToastUtils.warning(web);
            }
        },
        openPingModalFromMapCenter() {
            if (!this.map) {
                return;
            }
            const view = this.map.getView();
            const c = toLonLat(view.getCenter());
            this.mapPingLat = c[1];
            this.mapPingLon = c[0];
            this.mapPingZoom = view.getZoom();
            this.pingDestinationHash = "";
            this.showMapPingModal = true;
        },
        isLocalUrl(url) {
            return isLocalMapServiceUrl(url, typeof window !== "undefined" ? window.location.origin : "");
        },
        isDefaultOnlineUrl(url) {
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
        },
        async checkApiConnection(url) {
            if (!url || this.isLocalUrl(url)) {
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
        },
        isOpenFreeMapStyleUrl(url) {
            return typeof url === "string" && url.includes("tiles.openfreemap.org/styles/");
        },
        isKnownDefaultBasemapUrl(url) {
            const normalized = (url || "").trim();
            return KNOWN_DEFAULT_BASEMAP_URLS.has(normalized);
        },
        resolveRasterTileUrl(url) {
            let normalized = (url || DEFAULT_OSM_RASTER).trim();
            if (this.isOpenFreeMapStyleUrl(normalized)) {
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
        },
        getOnboardingAnchorEl() {
            return this.$refs.mapToolsButton || null;
        },
        usesOfflinePmtiles() {
            const path = this.metadata && this.metadata.path ? String(this.metadata.path) : "";
            return Boolean(this.offlineEnabled && path.toLowerCase().endsWith(".pmtiles"));
        },
        usesOfflineMbtilesRaster() {
            if (!this.offlineEnabled) return false;
            const customTileUrl = this.tileServerUrl || PLANET_PM_TILES_URL;
            const isCustomLocal = this.isLocalUrl(customTileUrl);
            if (isCustomLocal) return false;
            const isDefaultOnline = this.isDefaultOnlineUrl(customTileUrl);
            if (isDefaultOnline) return true;
            if (!this.isKnownDefaultBasemapUrl(customTileUrl)) return false;
            return true;
        },
        offlineMbtilesZoomRange() {
            if (!this.metadata || !this.offlineEnabled) {
                return { minZoom: 0, maxZoom: 22 };
            }
            const min = parseInt(this.metadata.minzoom, 10);
            const max = parseInt(this.metadata.maxzoom, 10);
            return {
                minZoom: Number.isFinite(min) ? min : 0,
                maxZoom: Number.isFinite(max) ? max : 22,
            };
        },
        async buildBaseMapLayer() {
            const url = (this.tileServerUrl || PLANET_PM_TILES_URL).trim();
            const renderMode =
                this._forcedBasemapRenderer ||
                resolveBasemapRenderer(getBasemapRendererSetting(), detectWebglSupport());
            if (!this.offlineEnabled && url === PLANET_PM_TILES_URL && renderMode !== "raster") {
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
                        new Promise((_, reject) =>
                            setTimeout(() => reject(new Error("PMTiles basemap timed out")), 10000)
                        ),
                    ]);
                } catch (e) {
                    console.warn("PMTiles basemap failed to load, using raster fallback", e);
                }
            }
            if (!this.offlineEnabled && !this.cachingEnabled && this.isOpenFreeMapStyleUrl(url)) {
                const group = new LayerGroup();
                try {
                    await applyMapboxStyle(group, url);
                    return group;
                } catch (e) {
                    console.warn("Mapbox style failed to load, using raster fallback", e);
                }
            }
            if (this.usesOfflinePmtiles()) {
                try {
                    const name = encodeURIComponent(String(this.metadata.path).split(/[\\/]/).pop());
                    if (renderMode === "gpu") {
                        try {
                            const built = await buildMaplibreLocalPmtilesBaseMapLayer(`/api/v1/map/pmtiles/${name}`);
                            this._offlinePmtilesHeader = built.header;
                            return built.layer;
                        } catch (e) {
                            console.warn("MapLibre local basemap failed, falling back to CPU vector", e);
                        }
                    }
                    const built = await buildLocalPmtilesBaseMapLayer(`/api/v1/map/pmtiles/${name}`);
                    this._offlinePmtilesHeader = built.header;
                    return built.layer;
                } catch (e) {
                    console.warn("Local PMTiles basemap failed, using raster fallback", e);
                    this._offlinePmtilesHeader = null;
                }
            }
            if (this.cachingEnabled && this.usesOfflineMbtilesRaster()) {
                return new LayerGroup({
                    layers: [
                        new TileLayer({
                            source: this.getOfflineRasterCacheOnlySource(),
                            preload: 2,
                            transition: 0,
                            cacheSize: 2048,
                        }),
                        new TileLayer({
                            source: this.getOfflineMbtilesTopSource(),
                            preload: 2,
                            transition: 0,
                            cacheSize: 2048,
                        }),
                    ],
                });
            }
            return new TileLayer({
                source: this.getTileSource(),
                preload: 2,
                transition: 0,
                cacheSize: 2048,
            });
        },
        /**
         * Decode tile blobs off the critical path where possible (createImageBitmap)
         * and avoid object URLs when bitmap path succeeds.
         */
        async fastApplyBlobToTile(tile, blob) {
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
            await this.applyRasterPlaceholderTile(tile, "dark");
        },
        async applyRasterPlaceholderTile(tile, variant) {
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
        },
        parseZxyFromTileUrl(url) {
            if (typeof url !== "string") return null;
            const m = url.match(/\/(\d+)\/(\d+)\/(\d+)\.(?:png|jpg|jpeg|webp)(\?|$)/i);
            if (!m) return null;
            return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
        },
        expandRasterTileUrlTemplates(template, z, x, y) {
            const out = [];
            if (typeof template !== "string") return out;
            if (!template.includes("{z}") || !template.includes("{x}") || !template.includes("{y}")) return out;
            const zs = String(z);
            const xs = String(x);
            const ys = String(y);
            if (template.includes("{r}")) {
                const a = template
                    .replaceAll("{z}", zs)
                    .replaceAll("{x}", xs)
                    .replaceAll("{y}", ys)
                    .replaceAll("{r}", "");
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
        },
        offlineTileCacheLookupUrls(tileCoord, primarySrc) {
            let z;
            let x;
            let y;
            if (Array.isArray(tileCoord) && tileCoord.length >= 3) {
                z = tileCoord[0];
                x = tileCoord[1];
                y = tileCoord[2];
            } else {
                const parsed = this.parseZxyFromTileUrl(primarySrc);
                if (!parsed) return primarySrc ? [primarySrc] : [];
                [z, x, y] = parsed;
            }
            const ordered = [];
            const push = (u) => {
                if (typeof u === "string" && u.length > 0 && !ordered.includes(u)) ordered.push(u);
            };
            push(primarySrc);
            const ts = this.resolveRasterTileUrl(this.tileServerUrl || DEFAULT_OSM_RASTER);
            for (const u of this.expandRasterTileUrlTemplates(ts, z, x, y)) push(u);
            return ordered;
        },
        offlineCachedRasterOnlyLookupUrls(tileCoord, primarySrc) {
            let z;
            let x;
            let y;
            if (Array.isArray(tileCoord) && tileCoord.length >= 3) {
                z = tileCoord[0];
                x = tileCoord[1];
                y = tileCoord[2];
            } else {
                const parsed = this.parseZxyFromTileUrl(primarySrc);
                if (!parsed) return [];
                [z, x, y] = parsed;
            }
            const ordered = [];
            const push = (u) => {
                if (typeof u === "string" && u.length > 0 && !ordered.includes(u)) ordered.push(u);
            };
            const ts = this.resolveRasterTileUrl(this.tileServerUrl || DEFAULT_OSM_RASTER);
            for (const u of this.expandRasterTileUrlTemplates(ts, z, x, y)) push(u);
            return ordered;
        },
        async tryApplyCachedRasterTilesOnly(tile, src) {
            if (!this.cachingEnabled) return false;
            const coord = typeof tile.getTileCoord === "function" ? tile.getTileCoord() : null;
            const urls = this.offlineCachedRasterOnlyLookupUrls(coord, src);
            for (const key of urls) {
                try {
                    const cached = await TileCache.getTile(key);
                    if (cached) {
                        await this.fastApplyBlobToTile(tile, cached);
                        return true;
                    }
                } catch {
                    /* ignore */
                }
            }
            return false;
        },
        getOfflineRasterCacheOnlySource() {
            const zoom = this.offlineMbtilesZoomRange();
            const source = new XYZ({
                url: OFFLINE_MB_TILES_URL,
                minZoom: zoom.minZoom,
                maxZoom: zoom.maxZoom,
                crossOrigin: "anonymous",
                transition: 0,
                cacheSize: 2048,
            });
            source.setTileLoadFunction(async (tile, src) => {
                if (await this.tryApplyCachedRasterTilesOnly(tile, src)) return;
                await this.applyRasterPlaceholderTile(tile, "dark");
            });
            return source;
        },
        getOfflineMbtilesTopSource() {
            const zoom = this.offlineMbtilesZoomRange();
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
                    await this.fastApplyBlobToTile(tile, result.blob);
                    return;
                }
                await this.applyRasterPlaceholderTile(tile, "transparent");
            });
            return source;
        },
        async tryApplyCachedTileForOfflineView(tile, src) {
            if (!this.cachingEnabled) return false;
            const coord = typeof tile.getTileCoord === "function" ? tile.getTileCoord() : null;
            const urls = this.offlineTileCacheLookupUrls(coord, src);
            for (const key of urls) {
                try {
                    const cached = await TileCache.getTile(key);
                    if (cached) {
                        await this.fastApplyBlobToTile(tile, cached);
                        return true;
                    }
                } catch {
                    /* ignore */
                }
            }
            return false;
        },
        getTileSource() {
            const isOffline = this.offlineEnabled;
            const customTileUrl = this.tileServerUrl || PLANET_PM_TILES_URL;
            const isCustomLocal = this.isLocalUrl(customTileUrl);
            const isDefaultOnline = this.isDefaultOnlineUrl(customTileUrl);

            let tileUrl;
            if (isOffline) {
                // If it's a known online URL, force offline tiles from MBTiles
                if (isDefaultOnline) {
                    tileUrl = OFFLINE_MB_TILES_URL;
                } else if (isCustomLocal) {
                    // It's a local/mesh URL, allow it
                    tileUrl = customTileUrl;
                } else if (!this.isKnownDefaultBasemapUrl(customTileUrl)) {
                    // It's a custom URL that isn't a known online one,
                    // assume it might be a local mesh server with a domain.
                    tileUrl = customTileUrl;
                } else {
                    tileUrl = OFFLINE_MB_TILES_URL;
                }
            } else {
                tileUrl = this.resolveRasterTileUrl(customTileUrl);
            }

            if (this.isTileJsonUrl(tileUrl)) {
                // TileJSON: the document carries its own tiles templates,
                // attribution, and zoom range.
                return this.getTileJsonRasterSource(tileUrl, isOffline);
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
                const zoom = this.offlineMbtilesZoomRange();
                xyzOptions.minZoom = zoom.minZoom;
                xyzOptions.maxZoom = zoom.maxZoom;
            }
            const source = new XYZ(xyzOptions);

            if (!isOffline && source && typeof source.on === "function") {
                source.on("tileloadend", () => {
                    this.onOnlineRasterTileLoadedOk();
                });
            }
            this.wireRasterTileLoading(source, isOffline);
            return source;
        },
        isTileJsonUrl(url) {
            if (typeof url !== "string") {
                return false;
            }
            const path = url.split(/[?#]/, 1)[0].toLowerCase();
            return path.endsWith(".json");
        },
        getTileJsonRasterSource(tileUrl, isOffline) {
            const source = new ResolvedTileJSON({
                url: this.resolveRasterTileUrl(tileUrl),
                crossOrigin: "anonymous",
                transition: 0,
                cacheSize: 2048,
            });
            if (!isOffline) {
                source.on("tileloadend", () => {
                    this.onOnlineRasterTileLoadedOk();
                });
                // A bad doc (404, malformed JSON, missing tiles) lands here
                // with no tile requests, so failover would never kick in.
                // Source.setState("error") emits "change", not "error".
                source.on("change", () => {
                    if (source.getState() === "error") {
                        this.onOnlineRasterTileLoadFailure();
                    }
                });
            }
            this.wireRasterTileLoading(source, isOffline);
            return source;
        },
        wireRasterTileLoading(source, isOffline) {
            if (isOffline) {
                source.setTileLoadFunction(async (tile, src) => {
                    // Cached tiles first: offline view should render instantly
                    // from whatever was cached instead of waiting on a fetch.
                    if (await this.tryApplyCachedTileForOfflineView(tile, src)) return;
                    const result = await fetchTileBlobWithRetry(src, { credentials: "omit" }, {});
                    if (result.ok) {
                        await this.fastApplyBlobToTile(tile, result.blob);
                        return;
                    }
                    await this.applyRasterPlaceholderTile(tile, "dark");
                });
            } else {
                source.setTileLoadFunction(async (tile, src) => {
                    if (this.cachingEnabled) {
                        try {
                            const cached = await TileCache.getTile(src);
                            if (cached) {
                                await this.fastApplyBlobToTile(tile, cached);
                                return;
                            }
                        } catch {
                            /* ignore */
                        }
                    }

                    const result = await fetchTileBlobWithRetry(src, { credentials: "omit" }, {});
                    if (result.ok) {
                        await this.fastApplyBlobToTile(tile, result.blob);
                        if (this.cachingEnabled) {
                            queueMicrotask(() => {
                                TileCache.setTile(src, result.blob).catch(() => {});
                            });
                        }
                        return;
                    }
                    await this.applyRasterPlaceholderTile(tile, "dark");
                    this.onOnlineRasterTileLoadFailure();
                });
            }
        },
        onOnlineRasterTileLoadedOk() {
            this.tileErrorCount = Math.max(0, this.tileErrorCount - 4);
            if (this.tileErrorCount === 0) {
                this.tileProvidersAttempted = [];
            }
        },
        onOnlineRasterTileLoadFailure() {
            if (this.offlineEnabled || this.tileFailoverInProgress) {
                return;
            }
            this.tileErrorCount++;
            if (this.tileErrorCount > 10) {
                this.tileErrorCount = 0;
                this.tryTileProviderFailoverOrOffline();
            }
        },
        async tryTileProviderFailoverOrOffline() {
            if (this.offlineEnabled || this.tileFailoverInProgress) {
                return;
            }
            const currentId = detectRasterTileProviderId(this.tileServerUrl);
            const nextId = nextRasterTileProviderId(currentId, this.tileProvidersAttempted);
            if (nextId) {
                this.tileFailoverInProgress = true;
                if (currentId) {
                    this.tileProvidersAttempted.push(currentId);
                }
                this.dismissTileConnectivityBanner();
                const label = this.tileProviderLabel(nextId);
                ToastUtils.info(this.$t("map.tile_failover_trying", { provider: label }));
                await this.setTileServer(nextId);
                this.tileFailoverInProgress = false;
                return;
            }
            if (this.hasOfflineMap) {
                ToastUtils.info(this.$t("map.tile_failover_offline"));
                await this.switchToOfflineFromTileBanner();
                return;
            }
            this.showTileConnectivityBanner = true;
            if (this.tileConnectivityBannerTimer) {
                clearTimeout(this.tileConnectivityBannerTimer);
            }
            this.tileConnectivityBannerTimer = setTimeout(() => {
                this.showTileConnectivityBanner = false;
                this.tileConnectivityBannerTimer = null;
            }, 45000);
        },
        tileProviderLabel(providerId) {
            const labels = {
                openfreemap: "OpenFreeMap",
                osm: "OSM",
                "carto-dark": "Carto Dark",
                "carto-voyager": "Carto Voyager",
                "carto-light": "Carto Light",
            };
            return labels[providerId] || providerId;
        },
        dismissTileConnectivityBanner() {
            this.showTileConnectivityBanner = false;
            if (this.tileConnectivityBannerTimer) {
                clearTimeout(this.tileConnectivityBannerTimer);
                this.tileConnectivityBannerTimer = null;
            }
        },
        refreshBaseMapTileSources() {
            if (!this.map) return;
            const base = this.map.getLayers().item(0);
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
        },
        retryMapTiles() {
            this.tileErrorCount = 0;
            this.dismissTileConnectivityBanner();
            this.refreshBaseMapTileSources();
        },
        async switchToOfflineFromTileBanner() {
            this.dismissTileConnectivityBanner();
            await this.toggleOffline(true);
        },
        async checkOfflineMap() {
            try {
                const response = await window.api.get(apiPath("/map/offline"));
                if (response.data && response.data.loaded !== false && Object.keys(response.data).length > 0) {
                    this.metadata = response.data;
                    this.hasOfflineMap = true;

                    if (this.offlineEnabled) {
                        await this.updateMapSource();
                    }
                } else {
                    this.hasOfflineMap = false;
                    this.metadata = null;
                    if (this.offlineEnabled) {
                        await this.updateMapSource();
                    }
                }
            } catch {
                this.hasOfflineMap = false;
                this.metadata = null;
                if (this.offlineEnabled) {
                    await this.updateMapSource();
                }
            }
        },
        async updateMapSource() {
            if (!this.map) return;
            try {
                // Build the replacement while the old base layer stays visible so
                // toggling online/offline does not flash an empty canvas.
                const newBaseLayer = await this.buildBaseMapLayer();
                if (!this.map) return;
                if (this._offlinePmtilesHeader && !this._offlineBoundsFitted) {
                    this._offlineBoundsFitted = true;
                    const h = this._offlinePmtilesHeader;
                    if (h.minLon < h.maxLon && h.minLat < h.maxLat) {
                        const ext = transformExtent([h.minLon, h.minLat, h.maxLon, h.maxLat], "EPSG:4326", "EPSG:3857");
                        this.map.getView().fit(ext, { padding: [24, 24, 24, 24], duration: 250 });
                    }
                }
                const layers = this.map.getLayers();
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
        },
        async toggleOffline(enabled) {
            this.tileErrorCount = 0;
            this.dismissTileConnectivityBanner();

            if (enabled) {
                const defaultNominatimUrl = DEFAULT_GEOCODER_BASE_URL;

                const isCustomTileLocal = this.isLocalUrl(this.tileServerUrl);
                const isDefaultTileOnline = this.isDefaultOnlineUrl(this.tileServerUrl);
                const hasCustomTile = this.tileServerUrl && !this.isKnownDefaultBasemapUrl(this.tileServerUrl);

                const isCustomNominatimLocal = this.isLocalUrl(this.nominatimApiUrl);
                const isDefaultNominatimOnline = this.isDefaultOnlineUrl(this.nominatimApiUrl);
                const hasCustomNominatim = this.nominatimApiUrl && this.nominatimApiUrl !== defaultNominatimUrl;

                if (hasCustomTile && !isCustomTileLocal && !isDefaultTileOnline) {
                    const isAccessible = await this.checkApiConnection(this.tileServerUrl);
                    if (!isAccessible) {
                        ToastUtils.error(this.$t("map.custom_tile_server_unavailable"));
                        return;
                    }
                }

                if (hasCustomNominatim && !isCustomNominatimLocal && !isDefaultNominatimOnline) {
                    const isAccessible = await this.checkApiConnection(this.nominatimApiUrl);
                    if (!isAccessible) {
                        ToastUtils.error(this.$t("map.custom_nominatim_unavailable"));
                        return;
                    }
                }
            }

            this.offlineEnabled = enabled;
            try {
                localStorage.setItem(STORAGE_KEYS.MAP_OFFLINE_MODE, enabled ? "1" : "0");
            } catch {
                /* ignore */
            }
            if (enabled) {
                this.isExportMode = false;
                this.clearSearch();
            }
            await this.updateMapSource();
            await this.saveMapState();

            // Persist setting
            try {
                await window.api.patch(apiPath("/config"), {
                    map_offline_enabled: enabled,
                });
            } catch (e) {
                console.error("Failed to save offline setting", e);
            }
        },
        async toggleCaching(enabled) {
            this.cachingEnabled = enabled;
            this.tileErrorCount = 0;
            this.dismissTileConnectivityBanner();
            try {
                await window.api.patch(apiPath("/config"), {
                    map_tile_cache_enabled: enabled,
                });
                await this.updateMapSource();
            } catch (e) {
                console.error("Failed to save caching setting", e);
            }
        },
        toggleExportMode() {
            this.isExportMode = !this.isExportMode;
            if (this.isExportMode) {
                this.stopBearingMode();
            }
            if (!this.isExportMode) {
                this.selectedBbox = null;
            }
        },
        cancelExport() {
            this.selectedBbox = null;
            this.isExportMode = false;
        },
        async cancelActiveExport() {
            if (!this.exportId) {
                this.exportStatus = null;
                return;
            }
            try {
                await window.api.delete(apiPath(`/map/export/${this.exportId}`));
                this.exportStatus = null;
                this.exportId = null;
                ToastUtils.success(this.$t("map.export_cancelled"));
            } catch {
                ToastUtils.error(this.$t("map.failed_cancel_export"));
            }
        },
        async startExport() {
            if (!this.selectedBbox || this.exportTileLimitExceeded) return;
            this.isExporting = true;
            try {
                const response = await window.api.post(apiPath("/map/export"), {
                    bbox: this.selectedBbox,
                    min_zoom: this.exportMinZoom,
                    max_zoom: this.exportMaxZoom,
                    name: `Map Export ${new Date().toLocaleString()}`,
                });
                this.exportId = response.data.export_id;
                this.isExportMode = false;
                this.selectedBbox = null;
                this.pollExportStatus();
            } catch (e) {
                const msg = e.response?.data?.error || this.$t("map.failed_start_export");
                ToastUtils.error(msg);
                this.isExporting = false;
            }
        },
        pollExportStatus() {
            if (this.exportInterval) clearInterval(this.exportInterval);
            this.exportInterval = setInterval(async () => {
                try {
                    const response = await window.api.get(apiPath(`/map/export/${this.exportId}`));
                    this.exportStatus = response.data;
                    if (this.exportStatus.status === "completed" || this.exportStatus.status === "failed") {
                        clearInterval(this.exportInterval);
                        this.isExporting = false;
                        if (this.exportStatus.status === "completed") {
                            await this.loadMBTilesList();
                            const exportedName =
                                this.exportStatus.filename ||
                                (this.exportStatus.file_path
                                    ? String(this.exportStatus.file_path).split(/[/\\]/).pop()
                                    : this.exportId
                                      ? `export_${this.exportId}.mbtiles`
                                      : null);
                            if (exportedName) {
                                const useIt = await DialogUtils.confirm(this.$t("map.export_set_active_confirm"));
                                if (useIt) {
                                    await this.setActiveMBTiles(exportedName);
                                }
                            }
                        }
                    }
                } catch {
                    clearInterval(this.exportInterval);
                    this.isExporting = false;
                }
            }, 2000);
        },
        lonToTileMin(lon, zoom) {
            const n = 2 ** zoom;
            let x = Math.floor(((lon + 180) / 360) * n);
            x = ((x % n) + n) % n;
            return x;
        },
        lonToTileMax(lon, zoom) {
            const n = 2 ** zoom;
            let x = Math.floor(((lon + 180 - 1e-9) / 360) * n);
            return Math.max(0, Math.min(n - 1, x));
        },
        latToTile(lat, zoom) {
            const n = 2 ** zoom;
            const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
            let y = Math.floor(
                ((1 -
                    Math.log(Math.tan((clamped * Math.PI) / 180) + 1 / Math.cos((clamped * Math.PI) / 180)) / Math.PI) /
                    2) *
                    n
            );
            return Math.max(0, Math.min(n - 1, y));
        },
        async onFileSelected(event) {
            const file = event.target.files[0];
            if (!file) return;

            await this.uploadMbtilesFile(file);
            event.target.value = "";
        },
        isMbtilesFile(file) {
            const name = (file?.name || "").toLowerCase();
            return Boolean(name.endsWith(".mbtiles") || name.endsWith(".pmtiles"));
        },
        async uploadMbtilesFile(file) {
            if (!this.isMbtilesFile(file)) {
                ToastUtils.error(this.$t("map.invalid_map_file"));
                return false;
            }

            this.isUploading = true;
            const formData = new FormData();
            formData.append("file", file, file.name);

            try {
                const response = await window.api.post(apiPath("/map/offline"), formData);

                this.metadata = response.data.metadata;
                this.hasOfflineMap = true;
                this.offlineEnabled = true;
                try {
                    localStorage.setItem(STORAGE_KEYS.MAP_OFFLINE_MODE, "1");
                } catch {
                    /* ignore */
                }
                await this.loadMBTilesList();
                await this.checkOfflineMap();
                await this.updateMapSource();
                ToastUtils.success(this.$t("map.upload_success"));

                if (this.metadata.bounds) {
                    const bounds = this.metadata.bounds.split(",").map(parseFloat);
                    if (bounds.length === 4) {
                        const extent = [...fromLonLat([bounds[0], bounds[1]]), ...fromLonLat([bounds[2], bounds[3]])];
                        this.map.getView().fit(extent, { padding: [20, 20, 20, 20] });
                    }
                }
                return true;
            } catch (e) {
                const error = e.response?.data?.error || e.message;
                ToastUtils.error(this.$t("map.upload_failed") + ": " + error);
                return false;
            } finally {
                this.isUploading = false;
            }
        },
        async setAsDefaultView() {
            if (!this.map) return;
            const view = this.map.getView();
            const center = toLonLat(view.getCenter());
            const zoom = Math.round(view.getZoom());

            try {
                await window.api.patch(apiPath("/config"), {
                    map_default_lat: center[1],
                    map_default_lon: center[0],
                    map_default_zoom: zoom,
                });
                ToastUtils.success(this.$t("map.view_saved"));
            } catch {
                ToastUtils.error(this.$t("map.failed_save_view"));
            }
        },
        async clearCache() {
            try {
                await TileCache.clear();
                this.dismissTileConnectivityBanner();
                ToastUtils.success(this.$t("map.cache_cleared"));
            } catch {
                ToastUtils.error(this.$t("map.failed_clear_cache"));
            }
        },
        async saveTileServerUrl() {
            try {
                await window.api.patch(apiPath("/config"), {
                    map_tile_server_url: this.tileServerUrl,
                });
                this.dismissTileConnectivityBanner();
                await this.updateMapSource();
                ToastUtils.success(this.$t("map.tile_server_saved"));
                await this.saveMapState();
            } catch {
                ToastUtils.error(this.$t("map.failed_save_tile_server"));
            }
        },
        async setBasemapRenderer(mode) {
            if (this.basemapRenderer === mode) return;
            this.basemapRenderer = setBasemapRendererSetting(mode);
            await this.updateMapSource();
        },
        async setTileServer(type) {
            this.tileErrorCount = 0;
            this.tileProvidersAttempted = [];
            this.dismissTileConnectivityBanner();
            const url = TILE_PROVIDER_URLS[type];
            if (url) {
                this.tileServerUrl = url;
            }
            await this.saveTileServerUrl();
        },
        async saveNominatimApiUrl() {
            try {
                await window.api.patch(apiPath("/config"), {
                    map_nominatim_api_url: this.nominatimApiUrl,
                });
                ToastUtils.success(this.$t("map.nominatim_api_saved"));
            } catch {
                ToastUtils.error(this.$t("map.failed_save_nominatim"));
            }
        },
        checkOnboardingTooltip() {
            const hasSeenOnboarding = localStorage.getItem(STORAGE_KEYS.MAP_ONBOARDING_SEEN);
            if (!hasSeenOnboarding && !this.offlineEnabled) {
                this.$nextTick(() => {
                    this.showOnboardingTooltip = true;
                    this.positionOnboardingTooltip();
                });
            }
        },
        positionOnboardingTooltip() {
            this.$nextTick(() => {
                const anchorButton = this.getOnboardingAnchorEl();
                if (!anchorButton || !this.$refs.tooltipElement) return;

                const tooltip = this.$refs.tooltipElement;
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

                this.tooltipStyle = {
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

                this.arrowSvgWidth = maxX - minX;
                this.arrowSvgHeight = maxY - minY;

                const adjustedStartX = arrowStartX - minX;
                const adjustedStartY = arrowStartY - minY;
                const adjustedEndX = arrowEndX - minX;
                const adjustedEndY = arrowEndY - minY;

                const controlX1 = adjustedStartX + (adjustedEndX - adjustedStartX) * 0.5;
                const controlY1 = adjustedStartY + (adjustedEndY - adjustedStartY) * 0.3;
                const controlX2 = adjustedStartX + (adjustedEndX - adjustedStartX) * 0.7;
                const controlY2 = adjustedStartY + (adjustedEndY - adjustedStartY) * 0.7;

                this.arrowPath = `M ${adjustedStartX} ${adjustedStartY} C ${controlX1} ${controlY1}, ${controlX2} ${controlY2}, ${adjustedEndX} ${adjustedEndY}`;

                this.arrowStyle = {
                    left: `${minX}px`,
                    top: `${minY}px`,
                };
            });
        },
        dismissOnboardingTooltip() {
            this.showOnboardingTooltip = false;
            localStorage.setItem(STORAGE_KEYS.MAP_ONBOARDING_SEEN, "true");
        },
        onSearchInput() {
            this.searchError = null;
            if (this.searchTimeout) {
                clearTimeout(this.searchTimeout);
            }
        },
        async performSearch() {
            if (!this.searchQuery || this.isSearching) return;

            // Take the lock before any await so concurrent Enter/clicks cannot double-fetch.
            const query = String(this.searchQuery);
            const gen = ++this.searchGeneration;
            this.isSearching = true;
            this.searchError = null;
            this.searchResults = [];

            try {
                await ensureGeoCoordsReady();
                if (gen !== this.searchGeneration) return;

                const parsed = parseCoordinateQuery(query, {
                    hasRef: true,
                    refLat: this.currentCenter?.[1] || 0,
                    refLon: this.currentCenter?.[0] || 0,
                });
                if (parsed.ok && Number.isFinite(parsed.lat) && Number.isFinite(parsed.lon)) {
                    let label = parsed.kind || "coordinates";
                    if (!this.offlineEnabled) {
                        const place = await this.lookupGeocoderReverse(parsed.lat, parsed.lon);
                        if (gen !== this.searchGeneration) return;
                        if (place) {
                            label = place;
                        }
                    }
                    this.selectSearchResult({
                        display_name: label,
                        lat: parsed.lat,
                        lon: parsed.lon,
                        type: parsed.kind || "coords",
                    });
                    return;
                }

                const defaultNominatimUrl = DEFAULT_GEOCODER_BASE_URL;
                const isCustomLocal = this.isLocalUrl(this.nominatimApiUrl);
                const isDefaultOnline = this.isDefaultOnlineUrl(this.nominatimApiUrl);

                if (this.offlineEnabled) {
                    if (isCustomLocal || (!isDefaultOnline && this.nominatimApiUrl !== defaultNominatimUrl)) {
                        const isAccessible = await this.checkApiConnection(this.nominatimApiUrl);
                        if (gen !== this.searchGeneration) return;
                        if (!isAccessible) {
                            this.searchError = this.$t("map.search_offline_error");
                            return;
                        }
                    } else {
                        this.searchError = this.$t("map.search_offline_coord_hint");
                        return;
                    }
                }

                const url = buildGeocoderSearchUrl(this.nominatimApiUrl, query, {
                    limit: 8,
                    lat: Number(this.currentCenter?.[1]),
                    lon: Number(this.currentCenter?.[0]),
                    zoom: this.currentZoom,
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
                if (gen !== this.searchGeneration) return;

                if (!result.ok) {
                    if (result.status === 503 || (result.error && result.error.name === "AbortError")) {
                        this.searchError = this.$t("map.search_timeout_error");
                    } else if (result.status) {
                        this.searchError = `${this.$t("map.search_error")} (HTTP ${result.status})`;
                    } else {
                        this.searchError = this.$t("map.search_connection_error");
                    }
                    return;
                }

                const data = await result.response.json();
                if (gen !== this.searchGeneration) return;

                const places = parseGeocoderResponse(data);
                if (places.length > 0) {
                    this.searchResults = places;
                } else {
                    this.searchError = this.$t("map.search_no_results");
                }
            } catch (e) {
                if (gen !== this.searchGeneration) return;
                console.error("Search error:", e);
                this.searchError = this.$t("map.search_error") + ": " + (e.message || String(e));
            } finally {
                if (gen === this.searchGeneration) {
                    this.isSearching = false;
                }
            }
        },
        async lookupGeocoderReverse(lat, lon) {
            try {
                const url = buildGeocoderReverseUrl(this.nominatimApiUrl, lat, lon, 1);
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
        },
        selectSearchResult(result) {
            if (!this.map) return;
            if (!isValidLatLon(result.lat, result.lon)) return;

            const view = this.map.getView();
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

            this.clearSearch();
            const label = (result.display_name || result.name || "").trim();
            if (label) {
                this.$emit("update-title", label);
            }
        },
        clearSearch() {
            this.searchQuery = "";
            this.searchResults = [];
            this.searchError = null;
            this.isSearchFocused = false;
            if (this.searchTimeout) {
                clearTimeout(this.searchTimeout);
                this.searchTimeout = null;
            }
        },
        handleClickOutside(event) {
            if (this.$refs.searchContainer && !this.$refs.searchContainer.contains(event.target)) {
                this.isSearchFocused = false;
            }
        },
        checkScreenSize() {
            this.isMobileScreen = window.innerWidth < 640;
            if (!this.isMobileScreen) {
                this.isMobileSearchOpen = false;
            }
            this.clampSettingsPanelIntoView();
        },
        clampSettingsPanelIntoView() {
            if (!this.isSettingsOpen || !this.settingsPanelPos) {
                return;
            }
            const root = this.$refs.mapViewOverlayRoot;
            const panel = this.$refs.settingsPanel;
            if (!root || !panel) {
                return;
            }
            const margin = 6;
            const w = panel.offsetWidth;
            const h = panel.offsetHeight;
            const maxLeft = Math.max(margin, root.clientWidth - w - margin);
            const maxTop = Math.max(margin, root.clientHeight - h - margin);
            const left = Math.min(Math.max(this.settingsPanelPos.left, margin), maxLeft);
            const top = Math.min(Math.max(this.settingsPanelPos.top, margin), maxTop);
            if (left !== this.settingsPanelPos.left || top !== this.settingsPanelPos.top) {
                this.settingsPanelPos = { left, top };
            }
        },
        onSettingsPanelPointerDown(e) {
            if (e.pointerType === "mouse" && e.button !== 0) {
                return;
            }
            if (e.target.closest("button")) {
                return;
            }
            const root = this.$refs.mapViewOverlayRoot;
            const panel = this.$refs.settingsPanel;
            const header = this.$refs.settingsPanelHeader;
            if (!root || !panel || !header) {
                return;
            }
            const rootRect = root.getBoundingClientRect();
            const panelRect = panel.getBoundingClientRect();
            if (!this.settingsPanelPos) {
                this.settingsPanelPos = {
                    left: panelRect.left - rootRect.left,
                    top: panelRect.top - rootRect.top,
                };
            }
            header.setPointerCapture(e.pointerId);
            const anchorLeft = this.settingsPanelPos.left;
            const anchorTop = this.settingsPanelPos.top;
            this.settingsPanelDrag = {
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
        },
        settingsPanelDragClamped() {
            const d = this.settingsPanelDrag;
            if (!d) {
                return null;
            }
            const root = this.$refs.mapViewOverlayRoot;
            const panel = this.$refs.settingsPanel;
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
        },
        scheduleSettingsPanelDragRaf() {
            const d = this.settingsPanelDrag;
            if (!d || d.rafId != null) {
                return;
            }
            d.rafId = requestAnimationFrame(() => {
                d.rafId = null;
                const panel = this.$refs.settingsPanel;
                const fin = this.settingsPanelDragClamped();
                if (!panel || !fin) {
                    return;
                }
                panel.style.transform = `translate3d(${fin.tx}px,${fin.ty}px,0)`;
            });
        },
        onSettingsPanelPointerMove(e) {
            if (!this.settingsPanelDrag || this.settingsPanelDrag.pointerId !== e.pointerId) {
                return;
            }
            this.settingsPanelDrag.lastClientX = e.clientX;
            this.settingsPanelDrag.lastClientY = e.clientY;
            this.scheduleSettingsPanelDragRaf();
        },
        onSettingsPanelPointerUp(e) {
            if (!this.settingsPanelDrag || this.settingsPanelDrag.pointerId !== e.pointerId) {
                return;
            }
            const d = this.settingsPanelDrag;
            if (d.rafId != null) {
                cancelAnimationFrame(d.rafId);
                d.rafId = null;
            }
            d.lastClientX = e.clientX;
            d.lastClientY = e.clientY;
            const panel = this.$refs.settingsPanel;
            const fin = this.settingsPanelDragClamped();
            if (panel) {
                panel.style.transform = "";
                panel.style.willChange = "";
                panel.style.backdropFilter = "";
            }
            if (fin) {
                this.settingsPanelPos = { left: fin.left, top: fin.top };
            }
            const header = this.$refs.settingsPanelHeader;
            if (header) {
                try {
                    header.releasePointerCapture(e.pointerId);
                } catch {
                    /* already released */
                }
            }
            this.settingsPanelDrag = null;
        },
        toggleMobileSearch() {
            this.isMobileSearchOpen = !this.isMobileSearchOpen;
            if (this.isMobileSearchOpen) {
                this.$refs.mapDrawingToolbar?.collapseMobile?.();
                this.$nextTick(() => {
                    const input = this.$refs.searchContainer?.querySelector("input");
                    if (input) {
                        input.focus();
                    }
                });
            } else {
                this.isSearchFocused = false;
            }
        },
        async fetchPeers() {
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
                this.peers = peers;
            } catch (e) {
                console.error("Failed to fetch peers", e);
            }
        },

        attachDrawPersistence() {
            if (!this.drawSource) return;
            const persist = () => this.saveMapState();
            this.drawSource.on("addfeature", persist);
            this.drawSource.on("removefeature", persist);
            this.drawSource.on("changefeature", persist);
            this.drawSource.on("clear", persist);
            this.drawSource.on("clear", () => olIconCache.clear());
        },

        deleteSelectedFeature() {
            if (this.selectedFeature && this.drawSource) {
                this.clearMeasurementOverlay(this.selectedFeature);
                this.drawSource.removeFeature(this.selectedFeature);
                if (this.select) this.select.getFeatures().clear();
                this.selectedFeature = null;
                this.drawFeatureInfoEditing = false;
                this.syncDrawFeatureInfoOverlay();
                this.saveMapState();
            }
        },

        clearDrawFeatureSelection() {
            this.drawFeatureInfoEditing = false;
            if (this.select) {
                this.select.getFeatures().clear();
            }
            this.selectedFeature = null;
            this.syncDrawFeatureInfoOverlay();
        },

        isClickFromDrawFeatureInfo(evt) {
            const target = evt?.originalEvent?.target;
            const root = this.$refs.drawFeatureInfoElement;
            if (!target || !root || typeof root.contains !== "function") {
                return false;
            }
            return root.contains(target);
        },

        isEditableDrawFeature(feature) {
            if (!feature || !this.drawSource) {
                return false;
            }
            if (!this.drawSource.hasFeature(feature)) {
                return false;
            }
            if (feature.get("telemetry") || feature.get("discovered") || feature.get("cluster")) {
                return false;
            }
            if (feature.get("type") === "remote_overlay" || feature.get("type") === "history_trail") {
                return false;
            }
            return true;
        },

        isMapInfoFeature(feature) {
            if (!feature) {
                return false;
            }
            if (feature.get("telemetry") || feature.get("discovered") || feature.get("cluster")) {
                return false;
            }
            if (feature.get("type") === "history_trail") {
                return false;
            }
            if (this.drawSource && this.drawSource.hasFeature(feature)) {
                return true;
            }
            for (const entry of Object.values(this.remoteOverlayLayers || {})) {
                if (
                    entry?.source &&
                    typeof entry.source.hasFeature === "function" &&
                    entry.source.hasFeature(feature)
                ) {
                    return true;
                }
            }
            return false;
        },

        splitTextWithLinks,

        startDrawFeatureInfoEdit() {
            const f = this.selectedFeature;
            if (!this.isEditableDrawFeature(f)) {
                return;
            }
            this.drawFeatureEditName = String(f.get("name") || f.get("Name") || "");
            this.drawFeatureEditDescription = String(f.get("description") || f.get("Description") || "");
            this.drawFeatureInfoEditing = true;
        },

        cancelDrawFeatureInfoEdit() {
            this.drawFeatureInfoEditing = false;
        },

        saveDrawFeatureInfoEdit() {
            const f = this.selectedFeature;
            if (!this.isEditableDrawFeature(f)) {
                return;
            }
            applyFeatureMetadataEdits(f, {
                name: this.drawFeatureEditName,
                description: this.drawFeatureEditDescription,
            });
            this.drawFeatureInfoEditing = false;
            this.syncDrawFeatureInfoOverlay();
            this.saveMapState();
            ToastUtils.success(this.$t("map.feature_saved"));
        },

        contextEditFeatureInfo() {
            this.showContextMenu = false;
            if (!this.isEditableDrawFeature(this.contextMenuFeature)) {
                return;
            }
            this.selectedFeature = markRaw(this.contextMenuFeature);
            if (this.select) {
                this.select.getFeatures().clear();
                this.select.getFeatures().push(this.contextMenuFeature);
            }
            this.syncDrawFeatureInfoOverlay();
            this.$nextTick(() => this.startDrawFeatureInfoEdit());
        },

        async onToggleAnnounceListen(enabled) {
            if (this.announceListenBusy) {
                return;
            }
            this.announceListenBusy = true;
            const next = Boolean(enabled);
            try {
                const response = await window.api.patch(apiPath("/config"), {
                    announce_store_map_data: next,
                });
                if (response?.data?.config) {
                    this.config = response.data.config;
                    publishPatchedConfig(response.data.config);
                } else if (this.config) {
                    this.config.announce_store_map_data = next;
                    publishPatchedConfig({ announce_store_map_data: next });
                }
                this.announceListenEnabled = next;
                ToastUtils.success(
                    next ? this.$t("map.data_listen_enabled_toast") : this.$t("map.data_listen_disabled_toast")
                );
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("common.save_failed"));
            } finally {
                this.announceListenBusy = false;
            }
        },

        syncDrawFeatureInfoOverlay() {
            if (!this.drawFeatureInfoOverlay || !this.map) {
                return;
            }
            const f = this.selectedFeature;
            if (!f || !this.isMapInfoFeature(f)) {
                this.drawFeatureInfoOverlay.setPosition(undefined);
                this.drawFeatureInfoPayload = null;
                this.drawFeatureInfoEditing = false;
                return;
            }
            const payload = getDrawFeatureMetadataPayload(f);
            if (!payload) {
                this.drawFeatureInfoOverlay.setPosition(undefined);
                this.drawFeatureInfoPayload = null;
                this.drawFeatureInfoEditing = false;
                return;
            }
            this.drawFeatureInfoPayload = payload;
            const coord = getFeatureAnchorCoordinate(f);
            if (!coord) {
                this.drawFeatureInfoOverlay.setPosition(undefined);
                return;
            }
            this.drawFeatureInfoOverlay.setPosition(coord);
        },

        // Drawing methods
        toggleDraw(type) {
            if (!this.map) return;
            if (this.drawType === type && !this.isDrawing) {
                this.stopDrawing();
                return;
            }

            this.stopDrawing();
            this.isMeasuring = false;
            this.stopBearingMode();
            this.drawType = type;

            if (type === "Select") {
                if (this.select) this.select.setActive(true);
                if (this.translate) this.translate.setActive(true);
                if (this.modify) this.modify.setActive(true);
                return;
            }

            // Disable selection/translation while drawing
            if (this.select) this.select.setActive(false);
            if (this.translate) this.translate.setActive(false);
            if (this.modify) this.modify.setActive(false);

            this.draw = new Draw({
                source: this.drawSource,
                type: type,
            });

            this.draw.on("drawstart", (evt) => {
                this.isDrawing = true;
                this.sketch = evt.feature;

                // For LineString, Polygon, and Circle, show measure tooltip while drawing
                if (type === "LineString" || type === "Polygon" || type === "Circle") {
                    this.createMeasureTooltip();
                    this._drawListener = this.sketch.getGeometry().on("change", (e) => {
                        const geom = e.target;
                        let output;
                        let tooltipCoord;
                        if (geom instanceof Polygon) {
                            output = this.formatArea(geom);
                            tooltipCoord = geom.getInteriorPoint().getCoordinates();
                        } else if (geom instanceof LineString) {
                            output = this.formatLength(geom);
                            tooltipCoord = geom.getLastCoordinate();
                        } else if (geom instanceof Circle) {
                            const radius = geom.getRadius();
                            const center = geom.getCenter();
                            // Calculate radius distance in projection (sphere-aware)
                            const edge = [center[0] + radius, center[1]];
                            const line = new LineString([center, edge]);
                            output = `Radius: ${this.formatLength(line)}`;
                            tooltipCoord = edge;
                        }
                        if (output) {
                            this.measureTooltipElement.innerHTML = output;
                            this.measureTooltip.setPosition(tooltipCoord);
                        }
                    });
                }
            });

            this.draw.on("drawend", (evt) => {
                this.isDrawing = false;
                const feature = evt.feature;
                feature.set("type", "draw"); // Tag as custom drawing for styling

                // Clean up sketch listener and tooltips unless it was the Measure tool
                if (this._drawListener) {
                    unByKey(this._drawListener);
                    this._drawListener = null;
                }
                this.sketch = null;

                // Finalize measurement overlay for the drawn feature
                this.finalizeMeasurementOverlay(feature);
                this.cleanupMeasureTooltip();

                // Re-enable select/translate/modify after drawing
                if (this.select) this.select.setActive(true);
                if (this.translate) this.translate.setActive(true);
                if (this.modify) this.modify.setActive(true);
                this.drawType = "Select";

                setTimeout(() => this.saveMapState(), 100);
            });

            this.map.addInteraction(this.draw);
        },

        startEditingNote(feature) {
            this.editingFeature = feature;
            const telemetry = feature.get("telemetry");
            this.noteText = telemetry ? telemetry.note || "" : feature.get("note") || "";
            if (this.isMobileScreen) {
                this.showNoteModal = true;
            } else {
                this.updateNoteOverlay();
            }
        },

        updateNoteOverlay() {
            if (!this.editingFeature || !this.map) return;
            const geometry = this.editingFeature.getGeometry();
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
                coord = this.map.getView().getCenter();
            }
            this.noteOverlay.setPosition(coord);
        },

        saveNote() {
            if (this.editingFeature) {
                const telemetry = this.editingFeature.get("telemetry");
                if (telemetry) {
                    telemetry.note = this.noteText;
                } else {
                    this.editingFeature.set("note", this.noteText);
                }
                this.saveMapState();
            }
            this.closeNoteEditor();
        },

        cancelNote() {
            // If it's a new note (no text and just added), we might want to remove it
            // but for now just close
            this.closeNoteEditor();
        },

        closeNoteEditor() {
            this.editingFeature = null;
            this.noteText = "";
            this.showNoteModal = false;
            if (this.noteOverlay) {
                this.noteOverlay.setPosition(undefined);
            }
        },

        deleteNote() {
            if (this.editingFeature) {
                this.drawSource.removeFeature(this.editingFeature);
                this.saveMapState();
            }
            this.closeNoteEditor();
        },

        // Measurement helpers
        cleanupMeasureTooltip() {
            if (this.measureTooltipElement && this.measureTooltipElement.parentNode) {
                this.measureTooltipElement.parentNode.removeChild(this.measureTooltipElement);
            }
            if (this.measureTooltip) {
                this.map.removeOverlay(this.measureTooltip);
            }
            this.measureTooltipElement = null;
            this.measureTooltip = null;
        },
        getMeasurementForGeometry(geom) {
            if (geom instanceof Polygon) {
                return {
                    text: this.formatArea(geom),
                    coord: geom.getInteriorPoint().getCoordinates(),
                };
            }
            if (geom instanceof LineString) {
                return {
                    text: this.formatLength(geom),
                    coord: geom.getLastCoordinate(),
                };
            }
            if (geom instanceof Circle) {
                const center = geom.getCenter();
                const edge = [center[0] + geom.getRadius(), center[1]];
                const line = new LineString([center, edge]);
                return {
                    text: `Radius: ${this.formatLength(line)}`,
                    coord: edge,
                };
            }
            return null;
        },
        clearMeasurementOverlay(feature) {
            const overlay = feature.get("_measureOverlay");
            if (overlay) {
                this.map.removeOverlay(overlay);
                feature.unset("_measureOverlay", true);
            }
        },
        finalizeMeasurementOverlay(feature) {
            if (!this.map) return;
            this.clearMeasurementOverlay(feature);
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
                el.innerHTML = buildBearingOverlayHtml(metrics, (k) => this.$t(k));
                const overlay = new Overlay({
                    element: el,
                    offset: [0, -7],
                    positioning: "bottom-center",
                });
                overlay.set("isMeasureTooltip", true);
                this.map.addOverlay(overlay);
                overlay.setPosition(coord);
                feature.set("_measureOverlay", overlay);
                return;
            }
            const geom = feature.getGeometry();
            const measurement = this.getMeasurementForGeometry(geom);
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
            this.map.addOverlay(overlay);
            overlay.setPosition(measurement.coord);
            feature.set("_measureOverlay", overlay);
        },
        rebuildMeasurementOverlays() {
            if (!this.drawSource || !this.map) return;
            // Remove all existing measure overlays
            const overlays = this.map.getOverlays().getArray();
            for (let i = overlays.length - 1; i >= 0; i--) {
                const ov = overlays[i];
                if (ov.get && ov.get("isMeasureTooltip")) {
                    this.map.removeOverlay(ov);
                }
            }
            // Rebuild for all features
            this.drawSource.getFeatures().forEach((f) => {
                if (f.get("bearingPreview")) {
                    return;
                }
                f.unset("_measureOverlay", true);
                this.finalizeMeasurementOverlay(f);
            });
        },
        serializeFeatures(features) {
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
        },
        // Context menu handlers
        onContextMenu(evt) {
            if (!this.map) return;
            if (!shouldOpenCustomContextMenu(evt)) return;
            evt.preventDefault();
            const pixel = this.map.getEventPixel(evt);
            const feature = this.map.forEachFeatureAtPixel(pixel, (f) => f, {
                hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
            });
            this.contextMenuFeature = feature || null;
            this.contextMenuCoord = toLonLat(this.map.getCoordinateFromPixel(pixel));
            this.contextMenuPos = { x: evt.clientX, y: evt.clientY };
            if (feature && this.select) {
                this.select.getFeatures().clear();
                this.select.getFeatures().push(feature);
                this.selectedFeature = markRaw(feature);
            }
            this.showContextMenu = true;
        },
        closeContextMenu() {
            this.showContextMenu = false;
        },
        contextSelectFeature() {
            if (!this.contextMenuFeature || !this.select || !this.translate) {
                this.closeContextMenu();
                return;
            }
            this.select.setActive(true);
            this.translate.setActive(true);
            this.modify?.setActive(true);
            this.select.getFeatures().clear();
            this.select.getFeatures().push(this.contextMenuFeature);
            this.selectedFeature = markRaw(this.contextMenuFeature);
            this.drawType = "Select";
            this.closeContextMenu();
        },
        contextDeleteFeature() {
            if (this.isEditableDrawFeature(this.contextMenuFeature)) {
                this.drawSource.removeFeature(this.contextMenuFeature);
                this.saveMapState();
            }
            this.closeContextMenu();
        },
        onDeleteKey(e) {
            if (e.key !== "Delete" && e.key !== "Backspace") return;
            if (
                e.target &&
                (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA" || e.target.isContentEditable)
            )
                return;
            const f = this.selectedFeature;
            if (!this.isEditableDrawFeature(f)) return;
            this.drawSource.removeFeature(f);
            this.selectedFeature = null;
            this.syncDrawFeatureInfoOverlay();
            this.saveMapState();
        },
        contextAddNote() {
            if (this.isEditableDrawFeature(this.contextMenuFeature)) {
                this.startEditingNote(this.contextMenuFeature);
            }
            this.closeContextMenu();
        },
        contextCopyCoords() {
            this.contextCopyCoordFormat(this.coordinateFormat);
        },
        async contextCopyCoordFormat(format) {
            if (!this.contextMenuCoord) {
                this.closeContextMenu();
                return;
            }
            const [lon, lat] = this.contextMenuCoord;
            const fmt = normalizeCoordinateFormat(format);
            if (fmt !== "wgs84") {
                await ensureGeoCoordsReady();
            }
            const formatted = formatCoordinate(lon, lat, fmt, {
                hasRef: true,
                refLat: this.currentCenter?.[1] || lat,
                refLon: this.currentCenter?.[0] || lon,
            });
            const text = formatted?.text || `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
            try {
                if (navigator?.clipboard?.writeText) {
                    await navigator.clipboard.writeText(text);
                    ToastUtils.success(this.$t("map.copied_coordinates"));
                } else {
                    ToastUtils.success(text);
                }
            } catch (e) {
                console.error("Copy failed", e);
                ToastUtils.warning(text);
            }
            this.closeContextMenu();
        },
        contextPingHere() {
            if (!this.contextMenuCoord || !this.map) {
                this.closeContextMenu();
                return;
            }
            const [lon, lat] = this.contextMenuCoord;
            const z = this.map.getView().getZoom();
            this.openPingModalAt(lat, lon, z);
            this.closeContextMenu();
        },
        contextClearMap() {
            this.clearDrawings();
            this.closeContextMenu();
        },
        // Clear all overlays on escape/context close
        handleGlobalClick() {
            if (this.showContextMenu) {
                this.closeContextMenu();
            }
        },

        handleMapPointerMove(evt) {
            if (!this.map) return;
            const lonLat = toLonLat(evt.coordinate);
            // The readout cannot change faster than it is drawn. Throttle the
            // reactive write or every pointer event re-renders the whole page.
            const now = performance.now();
            if (now - (this._lastCursorCoordsAt || 0) > 120) {
                this._lastCursorCoordsAt = now;
                this.cursorCoords = [lonLat[0], lonLat[1]];
            }
            if (this.isBearingMode && !evt.dragging) {
                this.updateBearingPointerUi(evt);
            }
            if (evt.dragging || this.isDrawing || this.isMeasuring) return;

            const pixel = this.map.getEventPixel(evt.originalEvent);
            if (this._pointerMoveRaf != null) {
                this._pendingPointerPixel = pixel;
                return;
            }
            this._pendingPointerPixel = pixel;
            this._pointerMoveRaf = requestAnimationFrame(() => {
                this._pointerMoveRaf = null;
                const p = this._pendingPointerPixel;
                this._pendingPointerPixel = null;
                if (!this.map || !p) return;

                const feature = this.map.forEachFeatureAtPixel(p, (f) => f, {
                    hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
                });

                if (feature) {
                    const hasNote = feature.get("note") || (feature.get("telemetry") && feature.get("telemetry").note);
                    if (hasNote) {
                        this.hoveredFeature = feature;
                    } else {
                        this.hoveredFeature = null;
                    }

                    const isMarker = feature.get("telemetry") || feature.get("discovered") || feature.get("cluster");
                    if (isMarker && this.hoveredMarker !== feature) {
                        const oldHovered = this.hoveredMarker;
                        this.hoveredMarker = feature;
                        feature.changed();
                        if (oldHovered) oldHovered.changed();
                    }

                    this.map.getTargetElement().style.cursor = "pointer";
                } else {
                    this.hoveredFeature = null;
                    if (this.hoveredMarker) {
                        const oldHovered = this.hoveredMarker;
                        this.hoveredMarker = null;
                        oldHovered.changed();
                    }
                    this.map.getTargetElement().style.cursor = "";
                }
            });
        },

        handleMapClick(evt) {
            if (this.isDrawing || this.isMeasuring || this.isBearingMode) return;

            const pixel = this.map.getEventPixel(evt.originalEvent);
            const feature = this.map.forEachFeatureAtPixel(pixel, (f) => f, {
                layerFilter: (l) => l === this.drawLayer,
                hitTolerance: MAP_FEATURE_HIT_TOLERANCE,
            });

            if (feature && feature.get("type") === "note") {
                this.startEditingNote(feature);
            } else {
                this.closeNoteEditor();
            }
        },

        stopDrawing() {
            this.stopBearingMode();
            if (this.draw) {
                this.map.removeInteraction(this.draw);
                this.draw = null;
            }
            if (this.select) this.select.setActive(true);
            if (this.translate) this.translate.setActive(true);
            if (this.modify) this.modify.setActive(true);
            this.drawType = null;
            this.isDrawing = false;
            this.stopMeasuring();
        },

        async clearDrawings() {
            if (!(await DialogUtils.confirm(this.$t("map.clear_drawings_confirm")))) {
                return;
            }
            this.drawSource.clear();
            if (this.select) {
                this.select.getFeatures().clear();
            }
            this.selectedFeature = null;
            this.syncDrawFeatureInfoOverlay();
            const overlays = this.map.getOverlays().getArray();
            for (let i = overlays.length - 1; i >= 0; i--) {
                const overlay = overlays[i];
                if (overlay.get("isMeasureTooltip")) {
                    this.map.removeOverlay(overlay);
                }
            }
            this.saveMapState();
        },

        // Measurement methods
        toggleMeasure() {
            if (!this.map) return;
            if (this.isMeasuring) {
                this.stopMeasuring();
                this.drawType = null;
                return;
            }

            this.stopDrawing();
            this.isMeasuring = true;
            this.drawType = "LineString";

            this.createMeasureTooltip();
            this.createHelpTooltip();

            this.draw = new Draw({
                source: this.drawSource,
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
            this.map.addInteraction(this.draw);

            let listener;
            this.draw.on("drawstart", (evt) => {
                this.sketch = evt.feature;
                let tooltipCoord = evt.coordinate;

                listener = this.sketch.getGeometry().on("change", (evt) => {
                    const geom = evt.target;
                    let output;
                    if (geom instanceof Polygon) {
                        output = this.formatArea(geom);
                        tooltipCoord = geom.getInteriorPoint().getCoordinates();
                    } else if (geom instanceof LineString) {
                        output = this.formatLength(geom);
                        tooltipCoord = geom.getLastCoordinate();
                    }
                    this.measureTooltipElement.innerHTML = output;
                    this.measureTooltip.setPosition(tooltipCoord);
                });
            });

            this.draw.on("drawend", () => {
                this.measureTooltipElement.className = "ol-tooltip ol-tooltip-static";
                this.measureTooltip.setOffset([0, -7]);
                this.sketch = null;
                this.measureTooltipElement = null;
                this.createMeasureTooltip();
                unByKey(listener);
            });

            this.map.on("pointermove", this.pointerMoveHandler);
        },

        stopMeasuring() {
            this.isMeasuring = false;
            if (this.draw && this.map) {
                this.map.removeInteraction(this.draw);
                this.draw = null;
            }
            if (this.map) {
                this.map.un("pointermove", this.pointerMoveHandler);
            }
            if (this.helpTooltip && this.map) {
                this.map.removeOverlay(this.helpTooltip);
                this.helpTooltip = null;
            }
            this.sketch = null;
        },

        pointerMoveHandler(evt) {
            if (evt.dragging) return;
            let helpMsg = "Click to start drawing";
            if (this.sketch) {
                helpMsg = "Click to continue drawing, double-click to finish";
            }
            this.helpTooltipElement.innerHTML = helpMsg;
            this.helpTooltip.setPosition(evt.coordinate);
            this.helpTooltipElement.classList.remove("hidden");
        },

        stopBearingMode() {
            if (!this.isBearingMode) {
                return;
            }
            this.removeBearingPreview();
            this.cleanupBearingTooltips();
            this.isBearingMode = false;
            this.bearingFromGps = false;
            this.bearingGpsMapCoord = null;
            this.bearingFirstMapCoord = null;
            if (this.drawType === "Bearing") {
                this.drawType = null;
            }
            if (this.select) {
                this.select.setActive(true);
            }
            if (this.translate) {
                this.translate.setActive(true);
            }
            if (this.modify) {
                this.modify.setActive(true);
            }
        },

        cleanupBearingTooltips() {
            this.cleanupMeasureTooltip();
            if (this.helpTooltip && this.map) {
                this.map.removeOverlay(this.helpTooltip);
                this.helpTooltip = null;
            }
            this.helpTooltipElement = null;
        },

        setupBearingTooltips() {
            if (!this.map) {
                return;
            }
            this.cleanupBearingTooltips();
            this.createHelpTooltip();
            this.createMeasureTooltip();
            if (this.helpTooltipElement) {
                this.helpTooltipElement.classList.remove("hidden");
            }
        },

        toggleBearingMode() {
            if (!this.map) {
                return;
            }
            if (this.isBearingMode) {
                this.stopBearingMode();
                return;
            }
            this.stopDrawing();
            this.isMeasuring = false;
            this.bearingFromGps = false;
            this.bearingGpsMapCoord = null;
            this.bearingFirstMapCoord = null;
            this.isBearingMode = true;
            this.drawType = "Bearing";
            if (this.select) {
                this.select.setActive(false);
            }
            if (this.translate) {
                this.translate.setActive(false);
            }
            if (this.modify) {
                this.modify.setActive(false);
            }
            this.setupBearingTooltips();
        },

        async resolveMyLocationWgs84() {
            if (this.config?.location_source === "disabled") {
                return null;
            }
            if (this.config?.location_source === "manual") {
                const lat = parseFloat(this.config.location_manual_lat);
                const lon = parseFloat(this.config.location_manual_lon);
                if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
                    return { lon, lat };
                }
            }
            if (this.config && (this.config.lxmf_address_hash || this.config.identity_hash)) {
                const myHashes = new Set(
                    [this.config.lxmf_address_hash, this.config.identity_hash]
                        .filter(Boolean)
                        .map((h) => String(h).toLowerCase())
                );
                const myTelemetry = this.telemetryList.find((t) =>
                    myHashes.has(String(t.destination_hash || "").toLowerCase())
                );
                if (myTelemetry && myTelemetry.telemetry?.location) {
                    const loc = myTelemetry.telemetry.location;
                    if (loc.longitude != null && loc.latitude != null) {
                        return { lon: loc.longitude, lat: loc.latitude };
                    }
                }
            }
            if (this.config?.location_source === "android") {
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
        },

        async startBearingFromMyLocation() {
            if (!this.map) {
                return;
            }
            const loc = await this.resolveMyLocationWgs84();
            // the map may have been torn down while the lookup was in flight
            if (!this.map) {
                return;
            }
            if (!loc) {
                ToastUtils.warning(this.$t("map.location_not_determined"));
                return;
            }
            this.stopDrawing();
            this.bearingFirstMapCoord = null;
            this.removeBearingPreview();
            this.isBearingMode = true;
            this.bearingFromGps = true;
            this.bearingGpsMapCoord = fromLonLat([loc.lon, loc.lat]);
            this.drawType = "Bearing";
            if (this.select) {
                this.select.setActive(false);
            }
            if (this.translate) {
                this.translate.setActive(false);
            }
            if (this.modify) {
                this.modify.setActive(false);
            }
            this.setupBearingTooltips();
        },

        handleBearingClick(evt) {
            const coord = evt.coordinate;
            if (this.bearingFromGps && this.bearingGpsMapCoord) {
                this.finishBearingSegment(this.bearingGpsMapCoord, coord);
                return;
            }
            if (!this.bearingFirstMapCoord) {
                this.bearingFirstMapCoord = coord;
                return;
            }
            this.finishBearingSegment(this.bearingFirstMapCoord, coord);
        },

        finishBearingSegment(startMapCoord, endMapCoord) {
            if (!this.map || !this.drawSource) {
                return;
            }
            const ll0 = toLonLat(startMapCoord);
            const ll1 = toLonLat(endMapCoord);
            const metrics = computeSegmentMetrics(ll0[0], ll0[1], ll1[0], ll1[1]);
            this.removeBearingPreview();
            const line = new LineString([startMapCoord, endMapCoord]);
            const feature = new Feature({
                geometry: line,
                type: "draw",
                segmentKind: "bearing",
                bearingMetrics: metrics,
            });
            this.drawSource.addFeature(feature);
            this.finalizeMeasurementOverlay(feature);
            this.stopBearingMode();
            if (this.select) {
                this.select.setActive(true);
            }
            if (this.translate) {
                this.translate.setActive(true);
            }
            if (this.modify) {
                this.modify.setActive(true);
            }
            setTimeout(() => this.saveMapState(), 100);
        },

        removeBearingPreview() {
            if (this.bearingPreviewFeature && this.drawSource) {
                this.drawSource.removeFeature(this.bearingPreviewFeature);
            }
            this.bearingPreviewFeature = null;
        },

        ensureBearingPreviewLine(endMapCoord) {
            if (!this.drawSource) {
                return;
            }
            const origin = this.bearingFromGps ? this.bearingGpsMapCoord : this.bearingFirstMapCoord;
            if (!origin) {
                return;
            }
            if (!this.bearingPreviewFeature) {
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
                this.drawSource.addFeature(f);
                this.bearingPreviewFeature = f;
            } else {
                /** @type {import("ol/geom/LineString").default} */ (
                    this.bearingPreviewFeature.getGeometry()
                ).setCoordinates([origin, endMapCoord]);
            }
        },

        updateBearingPointerUi(evt) {
            const origin = this.bearingFromGps ? this.bearingGpsMapCoord : this.bearingFirstMapCoord;
            if (this.helpTooltip && this.helpTooltipElement) {
                const msg = !origin ? this.$t("map.bearing_help_first") : this.$t("map.bearing_help_drag");
                this.helpTooltipElement.textContent = msg;
                this.helpTooltip.setPosition(evt.coordinate);
                this.helpTooltipElement.classList.remove("hidden");
            }
            if (!origin) {
                return;
            }
            this.ensureBearingPreviewLine(evt.coordinate);
            const ll0 = toLonLat(origin);
            const ll1 = toLonLat(evt.coordinate);
            const metrics = computeSegmentMetrics(ll0[0], ll0[1], ll1[0], ll1[1]);
            if (!this.measureTooltipElement || !this.measureTooltip) {
                this.createMeasureTooltip();
            }
            if (this.measureTooltipElement && this.measureTooltip) {
                this.measureTooltipElement.className = "ol-tooltip ol-tooltip-measure";
                this.measureTooltipElement.innerHTML = buildBearingLiveTooltipHtml(metrics, (k) => this.$t(k));
                this.measureTooltip.setPosition(evt.coordinate);
            }
        },

        formatLength(line) {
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
        },

        formatArea(polygon) {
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
        },

        createHelpTooltip() {
            if (!this.map) return;
            if (this.helpTooltipElement && this.helpTooltipElement.parentNode) {
                this.helpTooltipElement.parentNode.removeChild(this.helpTooltipElement);
            }
            this.helpTooltipElement = document.createElement("div");
            this.helpTooltipElement.className = "ol-tooltip hidden";
            this.helpTooltip = new Overlay({
                element: this.helpTooltipElement,
                offset: [15, 0],
                positioning: "center-left",
            });
            this.map.addOverlay(this.helpTooltip);
        },

        createMeasureTooltip() {
            if (!this.map) return;
            this.measureTooltipElement = document.createElement("div");
            this.measureTooltipElement.className = "ol-tooltip ol-tooltip-measure";
            this.measureTooltip = new Overlay({
                element: this.measureTooltipElement,
                offset: [0, -15],
                positioning: "bottom-center",
                stopEvent: false,
                insertFirst: false,
            });
            this.measureTooltip.set("isMeasureTooltip", true);
            this.map.addOverlay(this.measureTooltip);
        },

        // Drawing storage methods
        async openLoadDrawingModal() {
            this.showLoadDrawingModal = true;
            this.isLoadingDrawings = true;
            try {
                const response = await window.api.get(apiPath("/map/drawings"));
                this.savedDrawings = response.data.drawings;
            } catch {
                ToastUtils.error(this.$t("map.failed_load_drawings"));
            } finally {
                this.isLoadingDrawings = false;
            }
        },

        async saveDrawing() {
            if (!this.newDrawingName.trim()) return;
            if (!this.drawSource) {
                ToastUtils.error(this.$t("map.not_initialized"));
                return;
            }

            const format = new GeoJSON();
            const features = this.serializeFeatures(this.drawSource.getFeatures());
            const json = format.writeFeatures(features, {
                dataProjection: "EPSG:4326",
                featureProjection: "EPSG:3857",
            });

            try {
                await window.api.post(apiPath("/map/drawings"), {
                    name: this.newDrawingName,
                    data: json,
                });
                ToastUtils.success(this.$t("map.drawing_saved"));
                this.showSaveDrawingModal = false;
                this.newDrawingName = "";
            } catch {
                ToastUtils.error(this.$t("map.failed_save_drawing"));
            }
        },

        async loadDrawing(drawing) {
            const features = readGeoJsonToFeatures(drawing.data, "EPSG:3857");
            this.drawSource.clear();
            if (this.select) {
                this.select.getFeatures().clear();
            }
            this.selectedFeature = null;
            this.syncDrawFeatureInfoOverlay();
            this.drawSource.addFeatures(features);
            this.rebuildMeasurementOverlays();
            await this.saveMapState();
            this.showLoadDrawingModal = false;
            ToastUtils.success(`Loaded "${drawing.name}"`);
        },

        onVectorExchangeImport({ features, merge }) {
            if (!this.drawSource || !features?.length) {
                ToastUtils.warning(this.$t("map.vector_import_empty"));
                return;
            }
            if (!merge) {
                this.drawSource.clear();
                if (this.select) {
                    this.select.getFeatures().clear();
                }
                this.selectedFeature = null;
                this.syncDrawFeatureInfoOverlay();
            }
            for (const f of features) {
                if (f.get("type") == null || f.get("type") === "") {
                    f.set("type", "draw");
                }
            }
            this.drawSource.addFeatures(features);
            this.rebuildMeasurementOverlays();
            this.saveMapState();
            ToastUtils.success(this.$t("map.vector_import_ok", { count: features.length }));
        },

        onVectorExchangeImportError() {
            ToastUtils.error(this.$t("map.vector_import_failed"));
        },

        onRemoteOverlayError(err) {
            console.error(err);
            ToastUtils.error(this.$t("map.remote_overlays_error"));
        },

        async onRemoteOverlaysChanged(overlays) {
            if (!this.map) {
                return;
            }
            const gen = ++this.remoteOverlayLoadGeneration;
            const list = Array.isArray(overlays) ? overlays : [];
            const keep = new Set(list.map((o) => String(o.id)));
            for (const id of Object.keys(this.remoteOverlayLayers)) {
                if (!keep.has(id)) {
                    this.removeRemoteOverlayLayer(id);
                }
            }
            for (const overlay of list) {
                if (gen !== this.remoteOverlayLoadGeneration) {
                    return;
                }
                const id = String(overlay.id);
                const visible = Boolean(overlay.visible);
                if (overlay.status !== "ready" || !overlay.format) {
                    const existing = this.remoteOverlayLayers[id];
                    if (existing?.layer) {
                        existing.layer.setVisible(false);
                    }
                    continue;
                }
                try {
                    await this.ensureRemoteOverlayLayer(overlay);
                    if (gen !== this.remoteOverlayLoadGeneration) {
                        this.removeRemoteOverlayLayer(id);
                        return;
                    }
                    const entry = this.remoteOverlayLayers[id];
                    if (entry?.layer) {
                        entry.layer.setVisible(visible);
                    }
                } catch (e) {
                    console.error(e);
                }
            }
        },

        removeRemoteOverlayLayer(id) {
            const entry = this.remoteOverlayLayers[id];
            if (!entry) {
                return;
            }
            if (this.map && entry.layer) {
                this.map.removeLayer(entry.layer);
            }
            delete this.remoteOverlayLayers[id];
        },

        async ensureRemoteOverlayLayer(overlay) {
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
            let entry = this.remoteOverlayLayers[id];
            if (!entry) {
                const source = new VectorSource();
                const layer = new VectorLayer({
                    source,
                    zIndex: 45,
                    opacity: 0.95,
                });
                this.map.addLayer(layer);
                entry = { source, layer, sha: overlay.content_sha256 };
                this.remoteOverlayLayers[id] = entry;
            }
            entry.source.clear();
            entry.source.addFeatures(features);
            entry.sha = overlay.content_sha256;
        },

        async onRemoteOverlayExport({ id, format }) {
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
                this.downloadBlobFile(name, blob, blob.type || "application/octet-stream");
                ToastUtils.success(this.$t("map.remote_overlays_export_ok"));
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("map.remote_overlays_export_failed"));
            }
        },

        async onRemoteOverlayCopyToDrawings(overlay) {
            if (!this.drawSource || !overlay?.id) {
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
                this.drawSource.addFeatures(features);
                this.rebuildMeasurementOverlays();
                this.saveMapState();
                ToastUtils.success(this.$t("map.remote_overlays_copied"));
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("map.remote_overlays_error"));
            }
        },

        onMapDragOver(ev) {
            if (ev.dataTransfer && ev.dataTransfer.types.includes("Files")) {
                this.isMapDropTarget = true;
            }
        },
        onMapDragLeave() {
            this.isMapDropTarget = false;
        },
        async onMapDrop(ev) {
            this.isMapDropTarget = false;
            const files = Array.from(ev.dataTransfer?.files || []);
            if (!files.length) return;

            const mbtilesFiles = files.filter((f) => this.isMbtilesFile(f));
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
                ToastUtils.warning(this.$t("map.drop_no_supported_files"));
                return;
            }

            for (const file of mbtilesFiles) {
                await this.uploadMbtilesFile(file);
            }

            for (const file of geoFiles) {
                try {
                    const name = file.name.toLowerCase();
                    let features = [];
                    if (name.endsWith(".kmz")) {
                        const buf = await this.readFileArrayBuffer(file);
                        features = await readKmzToFeatures(buf, "EPSG:3857");
                    } else if (name.endsWith(".kml")) {
                        const text = await this.readFileText(file);
                        features = readKmlToFeatures(text, "EPSG:3857");
                    } else if (name.endsWith(".gpx")) {
                        const text = await this.readFileText(file);
                        features = readGpxToFeatures(text, "EPSG:3857");
                    } else {
                        const text = await this.readFileText(file);
                        if (!this.looksLikeGeoJsonText(text)) {
                            ToastUtils.warning(this.$t("map.drop_no_supported_files"));
                            continue;
                        }
                        features = readGeoJsonToFeatures(text, "EPSG:3857");
                    }
                    this.onVectorExchangeImport({ features, merge: true });
                } catch (e) {
                    console.error("Map drop import failed:", e);
                    ToastUtils.error(this.$t("map.vector_import_failed") + ` - ${file.name}`);
                }
            }
        },
        looksLikeGeoJsonText(text) {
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
        },
        readFileText(file) {
            return new Promise((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => resolve(String(r.result || ""));
                r.onerror = () => reject(new Error("read failed"));
                r.readAsText(file);
            });
        },
        readFileArrayBuffer(file) {
            return new Promise((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => resolve(/** @type {ArrayBuffer} */ (r.result));
                r.onerror = () => reject(new Error("read failed"));
                r.readAsArrayBuffer(file);
            });
        },

        exportVectorGeoJson() {
            if (!this.drawSource || !this.hasVectorDrawFeatures) {
                return;
            }
            const raw = this.drawSource.getFeatures();
            const features = this.serializeFeatures(raw);
            const text = writeFeaturesToGeoJson(features, "EPSG:3857");
            const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.geojson`;
            this.downloadTextFile(name, text, "application/geo+json");
            ToastUtils.success(this.$t("map.vector_export_ok"));
        },

        exportVectorKml() {
            if (!this.drawSource || !this.hasVectorDrawFeatures) {
                return;
            }
            const raw = this.drawSource.getFeatures();
            const features = this.serializeFeatures(raw);
            const text = writeFeaturesToKml(features, "EPSG:3857");
            const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.kml`;
            this.downloadTextFile(name, text, "application/vnd.google-earth.kml+xml");
            ToastUtils.success(this.$t("map.vector_export_ok"));
        },

        async exportVectorKmz() {
            if (!this.drawSource || !this.hasVectorDrawFeatures) {
                return;
            }
            const raw = this.drawSource.getFeatures();
            const features = this.serializeFeatures(raw);
            try {
                const blob = await writeFeaturesToKmzBlob(features, "EPSG:3857");
                const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.kmz`;
                this.downloadBlobFile(name, blob, "application/vnd.google-earth.kmz");
                ToastUtils.success(this.$t("map.vector_export_ok"));
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("map.vector_import_failed"));
            }
        },

        exportVectorGpx() {
            if (!this.drawSource || !this.hasVectorDrawFeatures) {
                return;
            }
            const raw = this.drawSource.getFeatures();
            const features = this.serializeFeatures(raw);
            const text = writeFeaturesToGpx(features, "EPSG:3857");
            const name = `meshchatx-drawings-${new Date().toISOString().slice(0, 10)}.gpx`;
            this.downloadTextFile(name, text, "application/gpx+xml");
            ToastUtils.success(this.$t("map.vector_export_ok"));
        },

        downloadBlobFile(filename, blob, mime) {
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
        },

        downloadTextFile(filename, text, mime) {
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
        },

        async deleteDrawing(drawing) {
            if (!(await DialogUtils.confirm(this.$t("map.delete_drawing_confirm", { name: drawing.name })))) return;
            try {
                await window.api.delete(apiPath(`/map/drawings/${drawing.id}`));
                this.savedDrawings = this.savedDrawings.filter((d) => d.id !== drawing.id);
                ToastUtils.success(this.$t("map.deleted"));
            } catch {
                ToastUtils.error(this.$t("map.failed_delete"));
            }
        },

        async goToMyLocation() {
            if (this.config?.location_source === "disabled") {
                ToastUtils.warning(this.$t("map.location_not_determined"));
                return;
            }
            // Priority 1: Use manual location if configured
            if (this.config?.location_source === "manual") {
                const lat = parseFloat(this.config.location_manual_lat);
                const lon = parseFloat(this.config.location_manual_lon);
                if (!isNaN(lat) && !isNaN(lon)) {
                    this.map.getView().animate({
                        center: fromLonLat([lon, lat]),
                        zoom: 15,
                        duration: 1000,
                    });
                    return;
                }
            }

            // Priority 2: Use telemetry data if available for our LXMF or identity hash
            if (this.config && (this.config.lxmf_address_hash || this.config.identity_hash)) {
                const myHashes = new Set(
                    [this.config.lxmf_address_hash, this.config.identity_hash]
                        .filter(Boolean)
                        .map((h) => String(h).toLowerCase())
                );
                const myTelemetry = this.telemetryList.find((t) =>
                    myHashes.has(String(t.destination_hash || "").toLowerCase())
                );
                if (myTelemetry && myTelemetry.telemetry?.location) {
                    const loc = myTelemetry.telemetry.location;
                    this.map.getView().animate({
                        center: fromLonLat([loc.longitude, loc.latitude]),
                        zoom: 15,
                        duration: 1000,
                    });
                    return;
                }
            }

            // Priority 3: Use native Android GPS via the WebView bridge
            if (this.config?.location_source === "android") {
                try {
                    const pos = await getAndroidPosition();
                    if (!this.map) {
                        return;
                    }
                    this.map.getView().animate({
                        center: fromLonLat([pos.longitude, pos.latitude]),
                        zoom: 15,
                        duration: 1000,
                    });
                } catch {
                    ToastUtils.warning(this.$t("map.location_not_determined"));
                }
                return;
            }

            // Priority 4: Use browser geolocation if online or available
            if (navigator.geolocation) {
                navigator.geolocation.getCurrentPosition(
                    (pos) => {
                        if (!this.map) {
                            return;
                        }
                        this.map.getView().animate({
                            center: fromLonLat([pos.coords.longitude, pos.coords.latitude]),
                            zoom: 15,
                            duration: 1000,
                        });
                    },
                    (err) => {
                        console.error("Geolocation failed", err);
                        ToastUtils.warning(this.$t("map.location_not_determined"));
                    }
                );
            } else {
                ToastUtils.warning(this.$t("map.geolocation_not_supported"));
            }
        },
        async fetchTelemetryMarkers() {
            if (!window.api) return;
            try {
                const response = await window.api.get(apiPath("/telemetry/peers"));
                this.telemetryList = response.data.telemetry;
                this.updateMarkers();
            } catch (e) {
                console.error("Failed to fetch telemetry", e);
            }
        },
        dedupeTelemetryMarkersForMap(telemetryList) {
            return dedupeTelemetryMarkersForMapHelper(telemetryList, this.peers || {});
        },
        dedupeDiscoveredMapNodes(nodes) {
            return dedupeDiscoveredMapNodesHelper(nodes);
        },
        updateMarkers() {
            if (!this.markerSource || !this.map) return;
            const byKey = this._markerFeaturesByKey || (this._markerFeaturesByKey = new Map());
            const seen = new Set();
            const candidates = [];

            for (const t of this.dedupeTelemetryMarkersForMap(this.telemetryList)) {
                const loc = t.telemetry?.location;
                if (!loc || !isValidLatLon(loc.latitude, loc.longitude)) continue;
                const coord = fromLonLat([loc.longitude, loc.latitude]);
                const key = `t:${t.destination_hash}`;
                let feature = byKey.get(key);
                if (!feature) {
                    feature = new Feature({
                        geometry: new Point(coord),
                        telemetry: t,
                        peer: this.peers[t.destination_hash],
                        originalCoord: coord,
                    });
                    byKey.set(key, feature);
                } else {
                    feature.set("telemetry", t);
                    feature.set("peer", this.peers[t.destination_hash]);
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

            if (this.filteredDiscoveredMarkers && this.filteredDiscoveredMarkers.length > 0) {
                for (const feature of this.filteredDiscoveredMarkers) {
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
                    if (stale && typeof this.markerSource.removeFeature === "function") {
                        try {
                            this.markerSource.removeFeature(stale);
                        } catch {
                            /* already gone */
                        }
                    }
                    byKey.delete(key);
                }
            }

            const view = this.map.getView();
            const resolution = view && typeof view.getResolution === "function" ? view.getResolution() : 1;
            const safeResolution = Number.isFinite(resolution) && resolution > 0 ? resolution : 1;
            const clusterPixelDistance = 38;
            const clusterCoordDistance = clusterPixelDistance * safeResolution;
            const groups = this.clusterMarkersEnabled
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

            if (this.queryMarker) {
                const coord = this.queryMarker.get("originalCoord") || this.queryMarker.getGeometry().getCoordinates();
                if (!this.queryMarker.get("originalCoord")) this.queryMarker.set("originalCoord", coord);
                this.queryMarker.setGeometry(new Point(coord));
                keep.add(this.queryMarker);
                toAdd.push(this.queryMarker);
            }

            const existing = typeof this.markerSource.getFeatures === "function" ? this.markerSource.getFeatures() : [];
            for (const f of existing) {
                if (!keep.has(f) && typeof this.markerSource.removeFeature === "function") {
                    this.markerSource.removeFeature(f);
                }
            }
            const existingSet = new Set(existing);
            for (const f of toAdd) {
                if (!existingSet.has(f)) {
                    this.markerSource.addFeature(f);
                }
            }
        },
        createClusterStyle(count, isHovered) {
            return getCachedClusterStyle(this.styleCache, {
                count,
                hovered: Boolean(isHovered),
            });
        },
        buildClusterItems(feature) {
            return buildClusterItemsHelper(feature);
        },
        /**
         * Open the cluster details overlay and zoom the viewport to encompass
         * the cluster's items. Always called when a user clicks a cluster
         * marker on the map.
         */
        openCluster(feature) {
            if (!feature) return;
            const items = this.buildClusterItems(feature);
            this.selectedMarker = null;
            this.selectedCluster = {
                count: items.length || feature.get("clusterCount") || 0,
                items,
            };
            this.zoomToCluster(feature);
        },
        closeClusterPanel() {
            this.selectedCluster = null;
        },
        selectClusterItem(item) {
            if (!item || !item.feature) return;
            const view = this.map ? this.map.getView() : null;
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
            this.onMarkerClick(item.feature);
            this.selectedCluster = null;
        },
        extentDiagonal(extent) {
            return computeExtentDiagonal(extent);
        },
        /**
         * Smoothly zoom the viewport to fit a cluster's contents. Handles the
         * tricky cases that previously made clustering feel "weird":
         *   - all items at the same coordinate -> animate-zoom to that point
         *   - cluster spans less than ~1px       -> treat as point
         *   - cluster fits in the current view   -> still zoom in (don't sit
         *     at the same zoom level after a click)
         *   - very large clusters                -> respect a sensible maxZoom
         */
        zoomToCluster(feature) {
            if (!feature || !this.map) return;
            const items = feature.get("clusterItems") || [];
            if (items.length === 0) return;

            const view = this.map.getView();
            const currentZoom = (typeof view.getZoom === "function" && view.getZoom()) || 12;
            const viewMaxZoom = typeof view.getMaxZoom === "function" ? view.getMaxZoom() : 19;
            const safeMaxZoom = Number.isFinite(viewMaxZoom) ? viewMaxZoom : 19;

            const extent = createEmptyExtent();
            const coords = [];
            for (const item of items) {
                const coord =
                    item.get("originalCoord") ||
                    (typeof item.getGeometry === "function" && item.getGeometry()
                        ? item.getGeometry().getCoordinates()
                        : null);
                if (coord && Array.isArray(coord) && coord.length >= 2) {
                    coords.push(coord);
                    extendCoordinate(extent, coord);
                }
            }

            if (coords.length === 0) return;

            const resolution = typeof view.getResolution === "function" ? view.getResolution() : 1;
            const safeResolution = Number.isFinite(resolution) && resolution > 0 ? resolution : 1;
            const diagonal = this.extentDiagonal(extent);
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

            this.$nextTick(() => {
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
        },
        createMarkerStyle({
            iconColor,
            bgColor,
            label,
            isStale,
            iconPath,
            scale = BADGE_SCALE_NORMAL,
            isTracking = false,
            showLabel = true,
        }) {
            return getCachedPeerBadgeStyle(this.styleCache, {
                iconColor,
                bgColor,
                label,
                isStale,
                iconPath,
                scale,
                isTracking,
                showLabel,
            });
        },
        onMarkerClick(feature) {
            this.selectedMarker = {
                telemetry: feature.get("telemetry"),
                peer: feature.get("peer"),
                discovered: feature.get("discovered"),
            };

            // draw path for telemetry markers
            if (this.selectedMarker.telemetry) {
                this.drawTelemetryPath(this.selectedMarker.telemetry.destination_hash);
            } else {
                this.clearTelemetryPath();
            }
        },
        async drawTelemetryPath(hash) {
            this.clearTelemetryPath();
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

                if (this.historySource) {
                    this.historySource.addFeature(feature);
                }
            } catch (e) {
                console.error("Failed to draw telemetry path", e);
            }
        },
        clearTelemetryPath() {
            if (this.historySource) {
                this.historySource.clear();
            }
        },
        onLxmfTelemetry(json) {
            if (!json || typeof json.destination_hash !== "string" || !json.destination_hash) {
                return;
            }
            // Find and update or add to telemetryList
            const index = this.telemetryList.findIndex((t) => t.destination_hash === json.destination_hash);
            const oldEntry = index !== -1 ? this.telemetryList[index] : null;
            const entry = {
                destination_hash: json.destination_hash,
                timestamp: json.timestamp,
                telemetry: json.telemetry,
                updated_at: new Date().toISOString(),
                is_tracking:
                    json.is_tracking !== undefined ? json.is_tracking : oldEntry ? oldEntry.is_tracking : false,
                physical_link: json.physical_link || oldEntry?.physical_link,
            };

            if (index !== -1) {
                this.telemetryList.splice(index, 1, entry);
            } else {
                this.telemetryList.push(entry);
            }

            // Show notification for tracked peers
            if (entry.telemetry?.location) {
                const peer = this.peers[json.destination_hash];
                const name = peer?.display_name || json.destination_hash.substring(0, 8);
                const isTracked = this.telemetryList.find(
                    (t) => t.destination_hash === json.destination_hash
                )?.is_tracking;
                const lat = Number(entry.telemetry.location?.latitude);
                const lon = Number(entry.telemetry.location?.longitude);

                if (isTracked && Number.isFinite(lat) && Number.isFinite(lon)) {
                    ToastUtils.info(`Live update: ${name} is at ${lat.toFixed(4)}, ${lon.toFixed(4)}`);
                }

                // Update trail if this marker is currently selected
                if (this.selectedMarker?.telemetry?.destination_hash === json.destination_hash) {
                    this.drawTelemetryPath(json.destination_hash);
                }
            }

            this.updateMarkers();
        },
        formatTimestamp(ts) {
            return new Date(ts * 1000).toLocaleString();
        },
        getMdiPath(iconName) {
            if (!iconName) return null;
            const path = getMdiIconPath(iconName);
            return path || null;
        },
        openChat(hash) {
            this.$router.push({
                name: "messages",
                params: { destinationHash: hash },
            });
        },
        async toggleTracking(hash) {
            try {
                const response = await window.api.post(apiPath(`/telemetry/tracking/${hash}/toggle`), {
                    is_tracking: this.selectedMarker.telemetry.is_tracking ? false : true,
                });
                if (this.selectedMarker && this.selectedMarker.telemetry.destination_hash === hash) {
                    this.selectedMarker.telemetry.is_tracking = response.data.is_tracking;
                }
                // Also update in telemetryList
                const t = this.telemetryList.find((t) => t.destination_hash === hash);
                if (t) t.is_tracking = response.data.is_tracking;

                ToastUtils.success(
                    response.data.is_tracking ? this.$t("map.tracking_enabled") : this.$t("map.tracking_disabled")
                );
            } catch (e) {
                console.error("Failed to toggle tracking", e);
                ToastUtils.error(this.$t("map.failed_update_tracking"));
            }
        },
        async toggleDiscoveredNodes() {
            if (this.discoveredVisible) {
                this.hideDiscoveredNodes();
                return;
            }
            await this.mapDiscoveredNodes();
        },
        hideDiscoveredNodes() {
            this.discoveredMarkers = [];
            this.discoveredVisible = false;
            if (this.selectedMarker?.discovered) {
                this.selectedMarker = null;
                this.clearTelemetryPath();
            }
            this.updateMarkers();
        },
        getDiscoveredIconName(node) {
            return getDiscoveredIconNameHelper(node);
        },
        async mapDiscoveredNodes(options = {}) {
            const skipFit = options.skipFit === true;
            const silent = options.silent === true;
            if (!silent) {
                this.discoveredLoading = true;
            }
            try {
                const response = await window.api.get(apiPath("/reticulum/discovered-interfaces"));
                const discovered = response.data?.interfaces ?? [];
                const nodesWithLoc = discovered.filter((n) => isValidLatLon(n.latitude, n.longitude));
                const nodesDeduped = this.dedupeDiscoveredMapNodes(nodesWithLoc);

                if (nodesDeduped.length === 0) {
                    if (!silent) {
                        ToastUtils.info(this.$t("map.no_nodes_location"));
                    }
                    return;
                }

                const extent = createEmptyExtent();
                this.discoveredMarkers = [];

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
                        this.discoveredMarkers.push(feature);
                    }
                    if (i + CHUNK < nodesDeduped.length) {
                        await new Promise((resolve) => setTimeout(resolve, 0));
                    }
                }

                this.discoveredVisible = true;
                this.updateMarkers();

                if (!skipFit && !isExtentEmpty(extent)) {
                    this.map.getView().fit(extent, {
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
                    ToastUtils.error(this.$t("map.failed_fetch_nodes"));
                }
            } finally {
                this.discoveredLoading = false;
            }
        },
        openMapPopout() {
            const url = `${window.location.origin}${window.location.pathname}#/popout/map`;
            window.open(url, "_blank", "width=960,height=720,noopener");
        },
        getHashPopoutValue() {
            const hash = window.location.hash || "";
            const match = hash.match(/popout=([^&]+)/);
            return match ? decodeURIComponent(match[1]) : null;
        },
    },
};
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
