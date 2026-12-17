<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        class="grid gap-4 min-w-0 grid-cols-1 sm:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 3xl:grid-cols-5 4xl:grid-cols-6"
    >
        <div
            v-for="iface in pagedDiscoveredInterfaces"
            :key="iface.discovery_hash || iface.name"
            class="interface-card group transition-all duration-300 min-w-0"
            :class="{
                'opacity-85 md:opacity-70 md:grayscale-[0.3]': !isDiscoveredConnected(iface),
            }"
        >
            <div class="flex flex-col gap-3 sm:flex-row sm:gap-4 sm:items-start relative min-w-0 pt-11 sm:pt-0">
                <InterfaceDisconnectedOverlay
                    :iface="iface"
                    :is-discovered-connected="isDiscoveredConnected"
                    :is-discovered-blacklisted="isDiscoveredBlacklisted"
                />

                <div class="flex gap-3 sm:gap-4 min-w-0 flex-1">
                    <div class="interface-card__icon shrink-0">
                        <MaterialDesignIcon :icon-name="getDiscoveryIcon(iface)" class="w-6 h-6" />
                    </div>

                    <div class="flex-1 min-w-0 space-y-2">
                        <div class="flex items-center gap-2 flex-nowrap min-w-0">
                            <div class="text-base sm:text-lg font-semibold text-sem-fg truncate min-w-0">
                                {{ iface.name }}
                            </div>
                            <span class="type-chip shrink-0">{{ iface.type }}</span>
                        </div>

                        <div class="flex items-center gap-2 flex-wrap">
                            <span v-if="iface.value" class="text-[10px] font-bold text-sem-accent">
                                Stamps: {{ iface.value }}
                            </span>
                            <span
                                v-if="isDiscoveredConnected(iface)"
                                class="inline-flex items-center rounded-full bg-sem-success/15 text-sem-success px-2 py-0.5 text-[10px] font-semibold dark:bg-sem-success/15 text-sem-success shrink-0"
                            >
                                Connected
                            </span>
                            <span
                                v-if="iface.is_blacklisted"
                                class="inline-flex items-center rounded-full bg-sem-danger/15 text-sem-danger px-2 py-0.5 text-[10px] font-semibold dark:bg-sem-danger/15 text-sem-danger shrink-0"
                            >
                                Blocked
                            </span>
                            <span
                                v-else-if="iface.is_allowed === false"
                                class="inline-flex items-center rounded-full bg-sem-warning/15 text-sem-warning px-2 py-0.5 text-[10px] font-semibold dark:bg-sem-warning/15 dark:text-sem-warning shrink-0"
                            >
                                Not allowed
                            </span>
                        </div>

                        <div class="flex flex-wrap gap-1.5 text-[10px] sm:text-xs">
                            <span class="stat-chip bg-sem-surface-muted/50">Hops: {{ iface.hops }}</span>
                            <span class="stat-chip capitalize bg-sem-surface-muted/50">{{ iface.status }}</span>
                            <span
                                v-if="iface.impl_name"
                                class="stat-chip bg-sem-surface-muted/50"
                                :title="$t('interfaces.discovered_impl_hint')"
                            >
                                {{ iface.impl_name }}<template v-if="iface.version"> {{ iface.version }}</template>
                            </span>
                            <span v-if="iface.last_heard" class="stat-chip bg-sem-surface-muted/50">
                                Heard: {{ formatLastHeard(iface.last_heard) }}
                            </span>
                            <template v-if="discoveredBytes(iface)">
                                <span class="stat-chip bg-sem-surface-muted/50">
                                    {{ $t("interface.tx") }}
                                    {{ discoveredBytes(iface).tx }}
                                </span>
                                <span class="stat-chip bg-sem-surface-muted/50">
                                    {{ $t("interface.rx") }}
                                    {{ discoveredBytes(iface).rx }}
                                </span>
                            </template>
                        </div>

                        <div class="grid gap-1.5 text-[10px] sm:text-[11px] pt-1 min-w-0">
                            <div
                                v-if="iface.reachable_on"
                                class="flex items-center gap-2 text-sem-fg-muted hover:text-sem-info cursor-pointer transition-colors min-w-0"
                                @click="copyToClipboard(`${iface.reachable_on}:${iface.port}`, 'Address')"
                            >
                                <MaterialDesignIcon icon-name="link-variant" class="w-3.5 h-3.5 shrink-0" />
                                <span class="truncate">Address: {{ iface.reachable_on }}:{{ iface.port }}</span>
                            </div>

                            <div
                                v-if="iface.transport_id"
                                class="flex items-center gap-2 text-sem-fg-muted hover:text-sem-info cursor-pointer transition-colors min-w-0"
                                @click="copyToClipboard(iface.transport_id, 'Transport ID')"
                            >
                                <MaterialDesignIcon icon-name="identifier" class="w-3.5 h-3.5 shrink-0" />
                                <span class="truncate font-mono">Transport ID: {{ iface.transport_id }}</span>
                            </div>

                            <div
                                v-if="iface.network_id"
                                class="flex items-center gap-2 text-sem-fg-muted hover:text-sem-info cursor-pointer transition-colors min-w-0"
                                @click="copyToClipboard(iface.network_id, 'Network ID')"
                            >
                                <MaterialDesignIcon icon-name="lan" class="w-3.5 h-3.5 shrink-0" />
                                <span class="truncate font-mono">Network ID: {{ iface.network_id }}</span>
                            </div>

                            <div
                                v-if="discoveredNetworkName(iface)"
                                class="flex items-center gap-2 text-sem-warning hover:text-sem-warning cursor-pointer transition-colors min-w-0"
                                :title="$t('interfaces.discovered_copy_network_name')"
                                data-testid="discovered-network-name"
                                @click="
                                    copyToClipboard(
                                        discoveredNetworkName(iface),
                                        $t('interfaces.discovered_network_name')
                                    )
                                "
                            >
                                <MaterialDesignIcon icon-name="shield-key" class="w-3.5 h-3.5 shrink-0" />
                                <span class="truncate font-mono"
                                    >{{ $t("interfaces.discovered_network_name") }}:
                                    {{ discoveredNetworkName(iface) }}</span
                                >
                            </div>

                            <div
                                v-if="discoveredPassphrase(iface)"
                                class="flex items-center gap-2 text-sem-warning hover:text-sem-warning cursor-pointer transition-colors min-w-0"
                                :title="$t('interfaces.discovered_copy_passphrase')"
                                data-testid="discovered-passphrase"
                                @click="
                                    copyToClipboard(discoveredPassphrase(iface), $t('interfaces.discovered_passphrase'))
                                "
                            >
                                <MaterialDesignIcon icon-name="shield-lock" class="w-3.5 h-3.5 shrink-0" />
                                <span class="truncate font-mono"
                                    >{{ $t("interfaces.discovered_passphrase") }}:
                                    {{ maskPassphrase(discoveredPassphrase(iface)) }}</span
                                >
                            </div>

                            <div
                                v-if="iface.latitude != null && iface.longitude != null"
                                class="flex items-center gap-2 text-sem-fg-muted hover:text-sem-info cursor-pointer transition-colors min-w-0"
                                @click="copyToClipboard(`${iface.latitude}, ${iface.longitude}`, 'Location')"
                            >
                                <MaterialDesignIcon icon-name="map-marker" class="w-3.5 h-3.5 shrink-0" />
                                <span class="truncate">Loc: {{ iface.latitude }}, {{ iface.longitude }}</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div
                    class="absolute top-0 right-0 z-20 flex flex-row gap-1 sm:static sm:z-auto sm:ml-auto sm:flex-col sm:gap-2 sm:shrink-0 sm:self-auto sm:justify-end"
                >
                    <div v-click-outside="closeDiscoveryActionsMenu" class="relative">
                        <button
                            type="button"
                            class="secondary-chip p-2! rounded-xl!"
                            title="Discovery actions"
                            @click.stop="toggleDiscoveryActionsMenu(iface)"
                        >
                            <MaterialDesignIcon icon-name="dots-vertical" class="w-4 h-4" />
                        </button>
                        <div
                            v-if="openDiscoveryActionKey === discoveryKey(iface)"
                            class="absolute right-0 mt-1 z-20 min-w-44 rounded-xl border border-sem-border bg-sem-surface shadow-lg p-1"
                        >
                            <button
                                type="button"
                                class="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-sem-info/15 dark:hover:bg-sem-info/15 text-sem-info"
                                data-testid="use-discovered-interface"
                                @click="useDiscoveredInterface(iface)"
                            >
                                {{ $t("interfaces.discovered_use_this") }}
                            </button>
                            <button
                                v-if="iface.config_entry"
                                type="button"
                                class="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-sem-surface-muted text-sem-fg"
                                data-testid="copy-discovered-config"
                                @click="copyDiscoveredConfigEntry(iface)"
                            >
                                {{ $t("interfaces.discovered_copy_config") }}
                            </button>
                            <button
                                type="button"
                                class="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-sem-success/15 dark:hover:bg-sem-success/15 text-sem-success"
                                :disabled="savingDiscoveryAction"
                                @click="addDiscoveredInterfaceToList(iface, 'allow')"
                            >
                                Allow this announce
                            </button>
                            <button
                                type="button"
                                class="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-sem-danger/15 dark:hover:bg-sem-danger/15 text-sem-danger"
                                :disabled="savingDiscoveryAction"
                                @click="addDiscoveredInterfaceToList(iface, 'block')"
                            >
                                Blacklist this announce
                            </button>
                        </div>
                    </div>
                    <button
                        v-if="iface.latitude != null && iface.longitude != null"
                        type="button"
                        class="secondary-chip p-2! rounded-xl!"
                        :title="$t('map.title')"
                        @click="goToMap(iface)"
                    >
                        <MaterialDesignIcon icon-name="map" class="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import InterfaceDisconnectedOverlay from "./InterfaceDisconnectedOverlay.vue";

defineProps({
    pagedDiscoveredInterfaces: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    isDiscoveredConnected: {
        type: Function,
        required: true,
    },
    isDiscoveredBlacklisted: {
        type: Function,
        required: true,
    },
    getDiscoveryIcon: {
        type: Function,
        required: true,
    },
    formatLastHeard: {
        type: Function,
        required: true,
    },
    discoveredBytes: {
        type: Function,
        required: true,
    },
    copyToClipboard: {
        type: Function,
        required: true,
    },
    discoveredNetworkName: {
        type: Function,
        required: true,
    },
    discoveredPassphrase: {
        type: Function,
        required: true,
    },
    maskPassphrase: {
        type: Function,
        required: true,
    },
    closeDiscoveryActionsMenu: {
        type: Function,
        required: true,
    },
    toggleDiscoveryActionsMenu: {
        type: Function,
        required: true,
    },
    openDiscoveryActionKey: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    discoveryKey: {
        type: Function,
        required: true,
    },
    useDiscoveredInterface: {
        type: Function,
        required: true,
    },
    copyDiscoveredConfigEntry: {
        type: Function,
        required: true,
    },
    savingDiscoveryAction: {
        type: Boolean,
        required: true,
    },
    addDiscoveredInterfaceToList: {
        type: Function,
        required: true,
    },
    goToMap: {
        type: Function,
        required: true,
    },
});
</script>
