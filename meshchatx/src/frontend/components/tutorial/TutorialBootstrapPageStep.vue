<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Step 4: Bootstrap Selection -->
    <div key="page-step4-bootstrap" class="tutorial-step max-w-4xl">
        <header class="tutorial-step-header">
            <div class="tutorial-step-icon">
                <MaterialDesignIcon icon-name="server-network" class="size-6" />
            </div>
            <div class="min-w-0">
                <h2 class="tutorial-step-title">{{ $t("tutorial.bootstrap_title") }}</h2>
                <p class="tutorial-step-desc">{{ $t("tutorial.bootstrap_desc_page") }}</p>
            </div>
        </header>

        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
                type="button"
                class="tutorial-action-btn tutorial-action-btn-secondary"
                :disabled="bootstrapPickBusy"
                @click="pickRandomTcpBootstraps"
            >
                <MaterialDesignIcon
                    v-if="bootstrapPickBusy"
                    icon-name="loading"
                    class="size-4 animate-spin text-sem-accent"
                />
                <MaterialDesignIcon v-else icon-name="shuffle-variant" class="size-4" />
                {{ $t("tutorial.bootstrap_pick_random_tcp") }}
            </button>
            <div
                v-if="bootstrapSelectedLabels.length > 0"
                class="w-full rounded-xl border border-sem-border bg-sem-surface-muted/60 px-3 py-2 sm:max-w-xs"
            >
                <div class="text-[11px] font-bold uppercase tracking-wide text-sem-fg-muted">
                    {{ $t("tutorial.bootstrap_selected_nodes_heading") }}
                </div>
                <ul class="mt-1 max-h-24 space-y-0.5 overflow-y-auto text-xs text-sem-fg custom-scrollbar">
                    <li v-for="(label, idx) in bootstrapSelectedLabels" :key="selectedBootstrapKeys[idx]">
                        {{ label }}
                    </li>
                </ul>
            </div>
        </div>

        <div class="tutorial-card flex items-start gap-3">
            <div class="flex shrink-0 items-start pt-0.5">
                <Toggle
                    v-model="defaultBootstrapOnly"
                    :disabled="bootstrapActionBusy"
                    @update:model-value="persistDefaultBootstrapOnly"
                />
            </div>
            <div class="min-w-0 flex-1">
                <div class="text-sm font-semibold text-sem-fg">
                    {{ $t("tutorial.bootstrap_only_label") }}
                </div>
                <p class="mt-1 text-xs leading-relaxed text-sem-fg-muted">
                    {{ $t("tutorial.bootstrap_only_hint") }}
                </p>
            </div>
        </div>

        <div class="tutorial-notice tutorial-notice--info">
            <div class="flex items-start gap-3">
                <MaterialDesignIcon icon-name="lan-connect" class="mt-0.5 size-5 shrink-0 text-sem-info" />
                <div class="min-w-0 flex-1 space-y-3">
                    <div>
                        <div class="text-sm font-bold text-sem-fg">
                            {{ $t("tutorial.custom_interfaces") }}
                        </div>
                        <p class="mt-0.5 text-sm text-sem-fg-muted">
                            {{
                                isPage
                                    ? $t("tutorial.custom_interfaces_desc_page")
                                    : $t("tutorial.custom_interfaces_desc")
                            }}
                        </p>
                    </div>
                    <button
                        type="button"
                        class="tutorial-mini-btn tutorial-mini-btn--secondary"
                        :disabled="tutorialNavBusy"
                        @click="gotoAddInterface()"
                    >
                        {{ $t("tutorial.open_interfaces") }}
                        <MaterialDesignIcon icon-name="arrow-right" class="size-4" />
                    </button>
                </div>
            </div>
        </div>

        <template v-if="hasAnyBootstrapsToShow">
            <div class="relative">
                <MaterialDesignIcon
                    icon-name="magnify"
                    class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-sem-fg-muted"
                />
                <input
                    v-model="bootstrapListSearch"
                    type="search"
                    autocomplete="off"
                    :placeholder="$t('tutorial.bootstrap_search_placeholder')"
                    class="search-input"
                />
                <button
                    v-if="bootstrapListSearch"
                    type="button"
                    class="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-sem-fg-muted transition-colors hover:bg-sem-surface-muted hover:text-sem-fg"
                    :title="$t('tutorial.bootstrap_search_clear')"
                    :aria-label="$t('tutorial.bootstrap_search_clear')"
                    @click="bootstrapListSearch = ''"
                >
                    <MaterialDesignIcon icon-name="close" class="size-4" />
                </button>
            </div>

            <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-2" :aria-busy="bootstrapActionBusy">
                <div v-if="sortedDiscoveredInterfaces.length > 0" class="tutorial-section tutorial-section--discovered">
                    <button
                        type="button"
                        class="tutorial-section__head"
                        :aria-expanded="bootstrapDiscoveredSectionOpen"
                        @click="bootstrapDiscoveredSectionOpen = !bootstrapDiscoveredSectionOpen"
                    >
                        <span
                            class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sem-success/10 text-sem-success"
                        >
                            <MaterialDesignIcon icon-name="radar" class="size-4" />
                        </span>
                        <span class="text-sm font-bold text-sem-fg">{{ $t("tutorial.bootstrap_discovered") }}</span>
                        <span class="tutorial-count-chip">{{ sortedDiscoveredInterfaces.length }}</span>
                        <MaterialDesignIcon
                            :icon-name="bootstrapDiscoveredSectionOpen ? 'chevron-up' : 'chevron-down'"
                            class="ml-auto size-5 shrink-0 text-sem-fg-muted"
                        />
                    </button>
                    <div v-show="bootstrapDiscoveredSectionOpen" class="px-4 pb-4">
                        <p
                            v-if="
                                bootstrapListSearch &&
                                sortedDiscoveredInterfaces.length > 0 &&
                                filteredDiscoveredForBootstrap.length === 0
                            "
                            class="text-xs text-sem-fg-muted"
                        >
                            {{ $t("tutorial.bootstrap_search_no_match") }}
                        </p>
                        <div
                            v-else
                            class="max-h-72 space-y-2 overflow-y-auto pt-1 custom-scrollbar"
                            :class="{ 'pointer-events-none opacity-60': bootstrapActionBusy }"
                        >
                            <label
                                v-for="iface in filteredDiscoveredForBootstrap"
                                :key="iface.discovery_hash || iface.name"
                                class="tutorial-bootstrap-row"
                                :class="
                                    isBootstrapSelected(`disc:${iface.discovery_hash || iface.name}`)
                                        ? 'tutorial-bootstrap-row--selected'
                                        : ''
                                "
                            >
                                <input
                                    type="checkbox"
                                    class="size-4 shrink-0 accent-sem-accent"
                                    :disabled="bootstrapActionBusy"
                                    :checked="isBootstrapSelected(`disc:${iface.discovery_hash || iface.name}`)"
                                    @change="toggleBootstrap(`disc:${iface.discovery_hash || iface.name}`)"
                                />
                                <MaterialDesignIcon
                                    :icon-name="getDiscoveryIcon(iface)"
                                    class="size-5 shrink-0 text-sem-success"
                                />
                                <span class="min-w-0 flex-1">
                                    <span class="block truncate text-sm font-semibold text-sem-fg">
                                        {{ iface.name }}
                                    </span>
                                    <span class="mt-0.5 block truncate font-mono text-[11px] text-sem-fg-muted">
                                        <span v-if="iface.reachable_on"
                                            >{{ iface.reachable_on
                                            }}<span v-if="iface.port">:{{ iface.port }}</span></span
                                        >
                                        <span v-else>{{ iface.type }}</span>
                                        <span class="ml-2 capitalize">{{ iface.status }}</span>
                                    </span>
                                </span>
                            </label>
                        </div>
                    </div>
                </div>

                <div
                    class="tutorial-section tutorial-section--community"
                    :class="[sortedDiscoveredInterfaces.length === 0 ? 'lg:col-span-2' : '']"
                >
                    <button
                        type="button"
                        class="tutorial-section__head"
                        :aria-expanded="bootstrapCommunitySectionOpen"
                        @click="bootstrapCommunitySectionOpen = !bootstrapCommunitySectionOpen"
                    >
                        <span
                            class="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sem-accent/10 text-sem-accent"
                        >
                            <MaterialDesignIcon icon-name="web" class="size-4" />
                        </span>
                        <span class="text-sm font-bold text-sem-fg">{{ $t("tutorial.bootstrap_community") }}</span>
                        <span class="tutorial-count-chip">{{ communityInterfaces.length }}</span>
                        <MaterialDesignIcon
                            :icon-name="bootstrapCommunitySectionOpen ? 'chevron-up' : 'chevron-down'"
                            class="ml-auto size-5 shrink-0 text-sem-fg-muted"
                        />
                    </button>
                    <div v-show="bootstrapCommunitySectionOpen" class="px-4 pb-4">
                        <p
                            v-if="
                                bootstrapListSearch &&
                                communityInterfaces.length > 0 &&
                                filteredCommunityForBootstrap.length === 0
                            "
                            class="text-xs text-sem-fg-muted"
                        >
                            {{ $t("tutorial.bootstrap_search_no_match") }}
                        </p>
                        <div
                            v-else
                            class="max-h-72 space-y-2 overflow-y-auto pt-1 custom-scrollbar"
                            :class="{ 'pointer-events-none opacity-60': bootstrapActionBusy }"
                        >
                            <label
                                v-for="iface in filteredCommunityForBootstrap"
                                :key="iface.name"
                                class="tutorial-bootstrap-row"
                                :class="
                                    isBootstrapSelected(`comm:${iface.name}`) ? 'tutorial-bootstrap-row--selected' : ''
                                "
                            >
                                <input
                                    type="checkbox"
                                    class="size-4 shrink-0 accent-sem-accent"
                                    :disabled="bootstrapActionBusy"
                                    :checked="isBootstrapSelected(`comm:${iface.name}`)"
                                    @change="toggleBootstrap(`comm:${iface.name}`)"
                                />
                                <MaterialDesignIcon
                                    icon-name="server-network"
                                    class="size-5 shrink-0 text-sem-accent"
                                />
                                <span class="min-w-0 flex-1">
                                    <span class="block truncate text-sm font-semibold text-sem-fg">
                                        {{ iface.name }}
                                    </span>
                                    <span class="block truncate font-mono text-[11px] text-sem-fg-muted">
                                        {{ iface.target_host
                                        }}<span v-if="iface.target_port">:{{ iface.target_port }}</span>
                                    </span>
                                </span>
                                <span v-if="iface.online" class="tutorial-online-badge">{{
                                    $t("tutorial.online")
                                }}</span>
                            </label>
                            <div v-if="loadingInterfaces" class="flex justify-center py-3">
                                <MaterialDesignIcon icon-name="loading" class="size-6 animate-spin text-sem-accent" />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </template>
        <div v-else class="tutorial-notice tutorial-notice--info">
            <div class="flex items-start gap-3">
                <MaterialDesignIcon icon-name="radar" class="mt-0.5 size-5 shrink-0 text-sem-info" />
                <div class="min-w-0 flex-1">
                    <div class="text-sm font-bold text-sem-fg">
                        {{ $t("tutorial.bootstrap_empty_title") }}
                    </div>
                    <p class="mt-0.5 text-sm text-sem-fg-muted">
                        {{ $t("tutorial.bootstrap_empty") }}
                    </p>
                </div>
            </div>
        </div>

        <div
            class="sticky bottom-0 -mx-4 border-t border-sem-border bg-sem-surface px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:-mx-6 sm:px-6 md:-mx-10 md:px-10"
            :aria-busy="bootstrapActionBusy"
        >
            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p class="text-xs text-sem-fg-muted">
                    {{
                        $t("tutorial.bootstrap_selected", {
                            count: selectedBootstrapCount,
                        })
                    }}
                </p>
                <div class="flex flex-col gap-2 sm:flex-row">
                    <button
                        type="button"
                        class="tutorial-action-btn tutorial-action-btn-secondary w-full sm:w-auto"
                        :disabled="bootstrapActionBusy"
                        @click="skipBootstraps"
                    >
                        {{ $t("tutorial.bootstrap_skip") }}
                    </button>
                    <button
                        type="button"
                        class="tutorial-action-btn tutorial-action-btn-success w-full sm:w-auto"
                        :disabled="bootstrapActionBusy || selectedBootstrapCount === 0"
                        @click="confirmBootstraps"
                    >
                        <MaterialDesignIcon
                            v-if="bootstrapActionBusy"
                            icon-name="loading"
                            class="size-4 animate-spin"
                        />
                        {{ $t("tutorial.bootstrap_confirm") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import Toggle from "../forms/Toggle.vue";

const defaultBootstrapOnly = defineModel("defaultBootstrapOnly", {
    default: false,
});
const bootstrapListSearch = defineModel("bootstrapListSearch", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});
const bootstrapDiscoveredSectionOpen = defineModel("bootstrapDiscoveredSectionOpen", {
    default: true,
});
const bootstrapCommunitySectionOpen = defineModel("bootstrapCommunitySectionOpen", {
    default: true,
});

defineProps({
    bootstrapPickBusy: {
        type: Boolean,
        required: true,
    },
    pickRandomTcpBootstraps: {
        type: Function,
        required: true,
    },
    bootstrapSelectedLabels: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    selectedBootstrapKeys: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    bootstrapActionBusy: {
        type: Boolean,
        required: true,
    },
    persistDefaultBootstrapOnly: {
        type: Function,
        required: true,
    },
    isPage: {
        type: Boolean,
        required: true,
    },
    tutorialNavBusy: {
        type: Boolean,
        required: true,
    },
    gotoAddInterface: {
        type: Function,
        required: true,
    },
    hasAnyBootstrapsToShow: {
        type: Boolean,
        required: true,
    },
    sortedDiscoveredInterfaces: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    filteredDiscoveredForBootstrap: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    isBootstrapSelected: {
        type: Function,
        required: true,
    },
    toggleBootstrap: {
        type: Function,
        required: true,
    },
    getDiscoveryIcon: {
        type: Function,
        required: true,
    },
    communityInterfaces: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    filteredCommunityForBootstrap: {
        default: null,
        validator: (value) => value == null || Array.isArray(value),
    },
    loadingInterfaces: {
        type: Boolean,
        required: true,
    },
    selectedBootstrapCount: {
        type: Number,
        required: true,
    },
    skipBootstraps: {
        type: Function,
        required: true,
    },
    confirmBootstraps: {
        type: Function,
        required: true,
    },
});
</script>
