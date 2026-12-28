<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas text-sem-fg">
        <div class="flex-1 overflow-y-auto overflow-x-hidden w-full px-3 sm:px-5 md:px-5 lg:px-8 py-3 sm:py-4">
            <div class="space-y-0 w-full min-w-0 max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto flex-1">
                <div
                    v-if="showRestartReminder"
                    class="bg-sem-action-warning text-sem-action-warning-text border border-sem-warning/40 p-4 sm:rounded-xl flex flex-wrap gap-3 items-center mb-3 sm:mb-4"
                >
                    <div class="flex items-center gap-3">
                        <MaterialDesignIcon icon-name="alert" class="w-6 h-6 shrink-0" />
                        <div>
                            <div class="text-lg font-semibold">{{ $t("interfaces.restart_required") }}</div>
                            <div class="text-sm">{{ $t("interfaces.restart_description") }}</div>
                        </div>
                    </div>
                    <button
                        v-if="isDesktop"
                        type="button"
                        class="ml-auto inline-flex items-center gap-2 rounded-full bg-sem-surface px-4 py-1.5 text-sm font-bold text-sem-warning hover:bg-sem-surface-muted transition shadow-xs"
                        @click="relaunch"
                    >
                        <MaterialDesignIcon icon-name="restart" class="w-4 h-4 shrink-0" />
                        {{ $t("interfaces.restart_now") }}
                    </button>
                </div>

                <InterfacesHero
                    v-model:search-term="searchTerm"
                    v-model:type-filter="typeFilter"
                    :show-restart-reminder="showRestartReminder"
                    :show-import-interfaces-modal="showImportInterfacesModal"
                    :export-interfaces="exportInterfaces"
                    :reloading-rns="reloadingRns"
                    :reload-rns="reloadRns"
                    :sorted-interface-types="sortedInterfaceTypes"
                />

                <div class="interfaces-section space-y-4">
                    <div class="flex flex-wrap gap-2">
                        <button
                            v-for="tab in ['overview', 'discovery']"
                            :key="tab"
                            type="button"
                            :class="tabChipClass(activeTab === tab)"
                            @click="activeTab = tab"
                        >
                            <span v-if="tab === 'overview'">Overview</span>
                            <span v-else>Discovery Settings</span>
                        </button>
                    </div>

                    <div v-if="activeTab === 'overview'" class="space-y-4">
                        <InterfacesConfiguredPanel
                            :filtered-interfaces="filteredInterfaces"
                            :filter-chip-class="filterChipClass"
                            :status-filter="statusFilter"
                            :set-status-filter="setStatusFilter"
                            :is-reticulum-running="isReticulumRunning"
                            :enable-interface="enableInterface"
                            :disable-interface="disableInterface"
                            :edit-interface="editInterface"
                            :export-interface="exportInterface"
                            :share-interface="shareInterface"
                            :delete-interface="deleteInterface"
                            :restart-interface="restartInterface"
                            :interfaces-loaded="interfacesLoaded"
                            :interfaces-with-stats="interfacesWithStats"
                        />

                        <div class="interfaces-subpanel space-y-3">
                            <div class="flex flex-col gap-3 min-w-0 lg:flex-row lg:items-start lg:justify-between">
                                <div class="min-w-0 flex-1">
                                    <div class="text-xs uppercase tracking-wide text-sem-fg-muted">
                                        Discovered Interfaces
                                    </div>
                                    <div class="text-xl font-semibold text-sem-fg">
                                        Recently Heard Announces
                                        <span
                                            v-if="sortedDiscoveredInterfaces.length > 0"
                                            class="ml-2 text-sm font-medium text-sem-fg-muted"
                                            >({{ sortedDiscoveredInterfaces.length }})</span
                                        >
                                    </div>
                                    <div class="text-sm text-sem-fg-muted">
                                        Discovery runs continually. Heard announces stay listed. Connected entries show
                                        a green pill. Disconnected entries are dimmed with a red label.
                                    </div>
                                </div>
                                <div class="flex flex-wrap gap-2 items-center shrink-0 min-w-0">
                                    <div class="flex gap-1.5 mr-2">
                                        <button
                                            type="button"
                                            :class="filterChipClass(discoveredStatusFilter === 'all')"
                                            class="py-1! px-3!"
                                            @click="discoveredStatusFilter = 'all'"
                                        >
                                            {{ $t("interfaces.all") }}
                                        </button>
                                        <button
                                            type="button"
                                            :class="filterChipClass(discoveredStatusFilter === 'connected')"
                                            class="py-1! px-3!"
                                            @click="discoveredStatusFilter = 'connected'"
                                        >
                                            {{ $t("interfaces.connected_only") }}
                                        </button>
                                    </div>
                                    <button
                                        v-if="interfacesWithLocation.length > 0"
                                        type="button"
                                        class="secondary-chip text-xs bg-sem-warning/15 hover:bg-sem-warning/15 text-sem-accent border-sem-accent/30"
                                        @click="mapAllDiscovered"
                                    >
                                        <MaterialDesignIcon icon-name="map-marker-multiple" class="w-4 h-4" />
                                        Map All ({{ interfacesWithLocation.length }})
                                    </button>
                                    <button
                                        type="button"
                                        class="secondary-chip text-xs"
                                        :disabled="exportingDiscoveredInterfaces"
                                        @click="exportDiscoveredInterfaces"
                                    >
                                        <MaterialDesignIcon icon-name="export" class="w-4 h-4" />
                                        Export
                                    </button>
                                    <button
                                        type="button"
                                        class="secondary-chip text-xs"
                                        :disabled="importingDiscoveredInterfaces"
                                        @click="onImportDiscoveredClick"
                                    >
                                        <MaterialDesignIcon icon-name="import" class="w-4 h-4" />
                                        Import
                                    </button>
                                    <input
                                        ref="discoveredImportInputRef"
                                        type="file"
                                        accept=".zip,application/zip"
                                        class="hidden"
                                        @change="onDiscoveredImportFile"
                                    />
                                    <button
                                        type="button"
                                        class="secondary-chip text-xs"
                                        @click="refreshDiscoveredInterfacesList"
                                    >
                                        <MaterialDesignIcon icon-name="refresh" class="w-4 h-4" />
                                        Refresh
                                    </button>
                                </div>
                            </div>

                            <div
                                v-if="sortedDiscoveredInterfaces.length === 0"
                                class="text-sm text-gray-500 dark:text-sem-fg-secondary"
                            >
                                {{ discoveredEmptyMessage }}
                            </div>

                            <InterfacesDiscoveredGrid
                                v-else
                                :paged-discovered-interfaces="pagedDiscoveredInterfaces"
                                :is-discovered-connected="isDiscoveredConnected"
                                :is-discovered-blacklisted="isDiscoveredBlacklisted"
                                :get-discovery-icon="getDiscoveryIcon"
                                :format-last-heard="formatLastHeard"
                                :discovered-bytes="discoveredBytes"
                                :copy-to-clipboard="copyToClipboard"
                                :discovered-network-name="discoveredNetworkName"
                                :discovered-passphrase="discoveredPassphrase"
                                :mask-passphrase="maskPassphrase"
                                :close-discovery-actions-menu="closeDiscoveryActionsMenu"
                                :toggle-discovery-actions-menu="toggleDiscoveryActionsMenu"
                                :open-discovery-action-key="openDiscoveryActionKey"
                                :discovery-key="discoveryKey"
                                :use-discovered-interface="useDiscoveredInterface"
                                :copy-discovered-config-entry="copyDiscoveredConfigEntry"
                                :saving-discovery-action="savingDiscoveryAction"
                                :add-discovered-interface-to-list="addDiscoveredInterfaceToList"
                                :go-to-map="goToMap"
                            />

                            <InterfacesDiscoveredPagination
                                v-model:discovered-page-size="discoveredPageSize"
                                v-model:discovered-page="discoveredPage"
                                :sorted-discovered-interfaces="sortedDiscoveredInterfaces"
                                :discovered-range-start="discoveredRangeStart"
                                :discovered-range-end="discoveredRangeEnd"
                                :discovered-page-count="discoveredPageCount"
                            />
                        </div>
                    </div>

                    <InterfacesDiscoverySettings
                        v-else
                        v-model:discovery-config="discoveryConfig"
                        :saving-discovery="savingDiscovery"
                        :save-discovery-config="saveDiscoveryConfig"
                    />
                </div>
            </div>
        </div>

        <RouterLink
            :to="{ name: 'interfaces.add' }"
            class="sm:hidden fixed z-60 flex h-14 w-14 items-center justify-center rounded-full bg-sem-action-primary text-sem-action-primary-text shadow-lg ring-1 ring-sem-info transition active:scale-95 right-[max(1rem,env(safe-area-inset-right,0px))] bottom-[max(1.25rem,env(safe-area-inset-bottom,0px))]"
            :title="$t('interfaces.add_interface')"
        >
            <MaterialDesignIcon icon-name="plus" class="w-7 h-7" />
        </RouterLink>

        <ImportInterfacesModal ref="importInterfacesModalRef" @dismissed="onImportInterfacesModalDismissed" />
    </div>
</template>

<script setup>
import ImportInterfacesModal from "./ImportInterfacesModal.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import InterfacesHero from "./InterfacesHero.vue";
import InterfacesConfiguredPanel from "./InterfacesConfiguredPanel.vue";
import InterfacesDiscoveredGrid from "./InterfacesDiscoveredGrid.vue";
import InterfacesDiscoveredPagination from "./InterfacesDiscoveredPagination.vue";
import InterfacesDiscoverySettings from "./InterfacesDiscoverySettings.vue";
import { useInterfacesPage } from "./useInterfacesPage.js";

defineOptions({ name: "InterfacesPage" });

const {
    DEFAULT_DISCOVERED_INTERFACES_CAP,
    t,
    router,
    interfaces,
    interfacesLoaded,
    interfaceStats,
    reloadInterval,
    loadInterfacesSeq,
    loadDiscoveredInterfacesSeq,
    reloadingRns,
    isReticulumRunning,
    discoveryConfig,
    savingDiscovery,
    savingDiscoveryAction,
    openDiscoveryActionKey,
    discoveredInterfaces,
    discoveredActive,
    exportingDiscoveredInterfaces,
    importingDiscoveredInterfaces,
    discoveredStatusFilter,
    discoveredPage,
    discoveredPageSize,
    discoveryInterval,
    activeTab,
    importInterfacesModalRef,
    discoveredImportInputRef,
    hasPendingInterfaceChanges,
    modifiedInterfaceNames,
    interfacesWithStats,
    searchTerm,
    statusFilter,
    typeFilter,
    filteredInterfaces,
    setStatusFilter,
    _batterySaverPrefsHandler,
    _interfacesVisibilityHandler,
    _interfacesVis,
    _interfacesResume,
    _liveTransportReadyWatch,
    isDesktop,
    discoveredInterfacesCap,
    showRestartReminder,
    sortedInterfaceTypes,
    sortedDiscoveredInterfaces,
    pagedDiscoveredInterfaces,
    discoveredPageCount,
    discoveredRangeStart,
    discoveredRangeEnd,
    interfacesWithLocation,
    activeInterfaceStats,
    tabChipClass,
    discoveredActiveTransportIds,
    discoveredEmptyMessage,
    discoveryAutoconnectMetadataPresent,
    onIdentitySwitched,
    onWebsocketReconnected,
    startInterfacePollIntervals,
    relaunch,
    trackInterfaceChange,
    untrackInterfaceChange,
    loadInterfaces,
    updateInterfaceStats,
    enableInterface,
    disableInterface,
    restartInterface,
    editInterface,
    deleteInterface,
    exportInterfaces,
    exportInterface,
    shareInterface,
    showImportInterfacesModal,
    onImportInterfacesModalDismissed,
    loadDiscoveredInterfaces,
    isDiscoveredConnected,
    goToMap,
    mapAllDiscovered,
    discoveredBytes,
    formatBytes,
    loadDiscoveryConfig,
    saveDiscoveryConfig,
    exportDiscoveredInterfaces,
    onImportDiscoveredClick,
    onDiscoveredImportFile,
    toggleDiscoveryActionsMenu,
    closeDiscoveryActionsMenu,
    isDiscoveredBlacklisted,
    addDiscoveredInterfaceToList,
    copyDiscoveredConfigEntry,
    useDiscoveredInterface,
    refreshDiscoveredInterfacesList,
    filterChipClass,
    reloadRns,
    discoveryKey,
    formatLastHeard,
    getDiscoveryIcon,
    copyToClipboard,
    discoveredNetworkName,
    discoveredPassphrase,
    maskPassphrase,
} = useInterfacesPage();

defineExpose({
    interfaces,
    interfaceStats,
    interfacesWithStats,
    filteredInterfaces,
    discoveredInterfaces,
    sortedDiscoveredInterfaces,
    pagedDiscoveredInterfaces,
    discoveredPage,
    discoveredPageSize,
    discoveredPageCount,
    discoveredRangeStart,
    discoveredRangeEnd,
    discoveredStatusFilter,
    discoveryConfig,
    loadInterfaces,
    updateInterfaceStats,
    loadDiscoveredInterfaces,
    reloadRns,
    discoveredNetworkName,
    discoveredPassphrase,
    maskPassphrase,
    copyDiscoveredConfigEntry,
    useDiscoveredInterface,
    setStatusFilter,
    searchTerm,
    typeFilter,
});
</script>

<style scoped>
@reference "../../style.css";
:deep(.interfaces-section) {
    @apply w-full border-b border-sem-border py-4 sm:py-6;
}
:deep(.interfaces-section--hero) {
    @apply border-b border-sem-border py-4 sm:py-6;
}
:deep(.interfaces-subpanel) {
    @apply mt-4 pt-4 border-t border-sem-border first:mt-0 first:pt-0 first:border-0;
}
.fill-up::before {
    content: "";
    position: absolute;
    inset: 0;
    background: currentColor;
    opacity: 0.15;
    border-radius: inherit;
    animation: fillUp 1.5s ease-in-out infinite;
    pointer-events: none;
}
@keyframes fillUp {
    0% {
        clip-path: inset(100% 0 0 0);
    }
    50% {
        clip-path: inset(0% 0 0 0);
    }
    100% {
        clip-path: inset(0% 0 0 0);
    }
}
</style>
