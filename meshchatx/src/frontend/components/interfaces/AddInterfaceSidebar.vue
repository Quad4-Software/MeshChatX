<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <aside
        class="w-full shrink-0 space-y-4 xl:w-96 xl:sticky xl:top-4 xl:self-start xl:max-h-[min(calc(100dvh-6rem),920px)] xl:overflow-y-auto xl:border-l border-sem-border/80 xl:pl-8"
        :aria-label="$t('interfaces.add_interface_sidebar_a11y')"
    >
        <div
            v-if="!isEditingInterface && communityPresetsEnabled && communityInterfaces.length > 0"
            class="glass-card p-0! overflow-hidden"
        >
            <div
                class="bg-sem-surface-muted/50 dark:bg-sem-surface-muted/50 p-4 border-b border-sem-border flex items-center justify-between gap-2"
            >
                <div class="min-w-0">
                    <h2 class="font-bold text-sem-fg flex items-center gap-2 text-sm">
                        <MaterialDesignIcon icon-name="lightning-bolt" class="size-5 text-sem-warning" />
                        {{ $t("interfaces.community_quick_start") }}
                    </h2>
                    <p class="text-xs text-sem-fg-muted mt-0.5">
                        {{ $t("interfaces.community_quick_start_hint") }}
                    </p>
                </div>
                <div class="flex items-center gap-0.5 shrink-0">
                    <DropDownMenu>
                        <template #button>
                            <button
                                type="button"
                                class="relative p-1 text-sem-fg-muted transition-colors hover:text-sem-fg shrink-0"
                                :title="$t('interfaces.community_filter_title')"
                            >
                                <MaterialDesignIcon icon-name="filter-variant" class="size-5" />
                                <span
                                    v-if="communityTypeFilter !== 'all'"
                                    class="absolute right-0 top-0 size-2 rounded-full bg-sem-action-primary"
                                ></span>
                            </button>
                        </template>
                        <template #items>
                            <DropDownMenuItem
                                v-for="opt in communityTypeFilterOptions"
                                :key="opt.id"
                                @click.stop="communityTypeFilter = opt.id"
                            >
                                <MaterialDesignIcon
                                    :icon-name="communityTypeFilter === opt.id ? 'check' : opt.icon"
                                    class="w-5 h-5"
                                    :class="communityTypeFilter === opt.id ? 'text-sem-accent' : 'text-sem-fg-muted'"
                                />
                                <span>{{ $t(opt.labelKey) }}</span>
                            </DropDownMenuItem>
                        </template>
                    </DropDownMenu>
                    <button
                        type="button"
                        class="text-sem-fg-muted hover:text-sem-fg-muted hover:text-sem-fg transition-colors p-1 shrink-0"
                        :title="$t('interfaces.community_quick_start_hide')"
                        @click="updateConfig({ show_suggested_community_interfaces: false })"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
            </div>

            <div class="divide-y divide-gray-100 dark:divide-zinc-800 max-h-[min(50vh,28rem)] overflow-y-auto">
                <div
                    v-for="communityIface in filteredCommunityInterfaces"
                    :key="communityIface.name + (communityIface.target_host || '') + (communityIface.target_port || '')"
                    class="flex p-3 sm:p-4 items-center gap-2 hover:bg-sem-surface-muted/30 dark:hover:bg-zinc-800/20 transition-colors"
                >
                    <div class="min-w-0 flex-1">
                        <div class="font-bold text-sm text-sem-fg truncate" :title="communityIface.name">
                            {{ communityIface.name }}
                        </div>
                        <div
                            class="text-[10px] font-mono text-sem-fg-muted mt-0.5 flex flex-wrap items-center gap-2 min-w-0"
                        >
                            <MaterialDesignIcon icon-name="server-network" class="size-3 shrink-0" />
                            <span class="truncate max-w-full" :title="communityPresetAddress(communityIface)">
                                {{ communityPresetAddress(communityIface) }}
                            </span>
                            <span
                                v-if="communityIface.online === true"
                                class="text-sem-success flex items-center gap-1"
                            >
                                <span class="size-1.5 rounded-full bg-sem-success animate-pulse"></span>
                                Online
                            </span>
                            <span v-else-if="communityIface.online === false" class="text-sem-danger">Offline</span>
                        </div>
                        <div
                            v-if="communityIface.description"
                            class="text-[10px] text-sem-fg-muted mt-1 italic line-clamp-2"
                        >
                            {{ communityIface.description }}
                        </div>
                    </div>
                    <button
                        type="button"
                        class="primary-chip py-1.5! px-2! text-[10px]! shrink-0"
                        @click="quickAddInterfaceFromConfig(communityIface)"
                    >
                        {{ $t("interfaces.community_use_preset") }}
                    </button>
                </div>
            </div>
        </div>

        <div
            v-else-if="!isEditingInterface && communityPresetsDismissed && communityInterfaces.length > 0"
            class="glass-card p-4 space-y-3"
        >
            <p class="text-sm text-sem-fg-muted">
                {{ $t("interfaces.community_presets_hidden_hint") }}
            </p>
            <button
                type="button"
                class="primary-chip py-2! px-4! text-xs! w-full"
                @click="updateConfig({ show_suggested_community_interfaces: true })"
            >
                {{ $t("interfaces.community_presets_show_again") }}
            </button>
        </div>

        <div
            v-else-if="
                !isEditingInterface &&
                communityPresetsEnabled &&
                communityInterfacesFetchDone &&
                communityInterfaces.length === 0
            "
            class="glass-card p-4 text-sm text-sem-fg-muted"
        >
            {{ $t("interfaces.community_presets_empty") }}
        </div>

        <div class="grid grid-cols-1 gap-4">
            <div
                class="glass-card flex items-center gap-4 bg-sem-info/5 dark:bg-sem-info/15 border-sem-info dark:border-sem-info"
            >
                <div
                    class="size-10 rounded-2xl bg-sem-info/10 flex items-center justify-center text-sem-accent shrink-0"
                >
                    <MaterialDesignIcon icon-name="map-search-outline" class="size-6" />
                </div>
                <div class="flex-1 min-w-0">
                    <h3 class="text-sm font-bold text-sem-fg">
                        {{ $t("interfaces.find_more_nodes") }}
                    </h3>
                    <div class="flex flex-wrap gap-2 mt-1">
                        <a
                            href="https://directory.rns.recipes/"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="secondary-chip py-1! px-2! text-[9px]!"
                            >rns.recipes</a
                        >
                        <a
                            :href="brand.homepage + '/interfaces'"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="secondary-chip py-1! px-2! text-[9px]!"
                            >{{ brandHost }}</a
                        >
                        <a
                            href="https://rmap.world/"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="secondary-chip py-1! px-2! text-[9px]!"
                            >rmap.world</a
                        >
                    </div>
                </div>
            </div>

            <div
                class="glass-card flex flex-col gap-2 p-4! bg-sem-success/15 dark:bg-sem-success/15 border-sem-success dark:border-sem-success"
            >
                <div class="flex items-center justify-between gap-2">
                    <h3
                        class="text-xs font-bold text-sem-success dark:text-sem-success uppercase tracking-widest flex items-center gap-2"
                    >
                        <MaterialDesignIcon icon-name="import" class="size-4" />
                        {{ $t("interfaces.quick_import") }}
                    </h3>
                    <span class="text-[10px] text-sem-fg-muted shrink-0">{{
                        $t("interfaces.quick_import_paste_hint")
                    }}</span>
                </div>
                <textarea
                    v-model="rawConfigInput"
                    :placeholder="$t('interfaces.quick_import_placeholder')"
                    class="w-full h-20 bg-white/50 dark:bg-sem-surface/50 border border-emerald-100/50 dark:border-sem-success rounded-xl p-2 text-[10px] font-mono focus:ring-1 focus:ring-sem-success outline-hidden transition"
                    @input="handleRawConfigInput"
                ></textarea>

                <div v-if="detectedConfigs.length > 1" class="flex flex-wrap gap-2 mt-1">
                    <button
                        v-for="cfg in detectedConfigs"
                        :key="cfg.name"
                        type="button"
                        class="bg-sem-success/10 hover:bg-sem-warning/15 border border-sem-success/20 rounded-lg px-2 py-1 text-[9px] font-bold text-sem-success transition"
                        @click="quickAddInterfaceFromConfig(cfg)"
                    >
                        {{ $t("interfaces.quick_import_apply", { name: cfg.name }) }}
                    </button>
                </div>
            </div>
        </div>
    </aside>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";

const rawConfigInput = defineModel("rawConfigInput", {
    validator: (value) => value == null || typeof value === "string",
});

const communityTypeFilter = defineModel("communityTypeFilter", {
    required: true,
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    isEditingInterface: {
        type: Boolean,
        required: true,
    },
    communityPresetsEnabled: {
        type: Boolean,
        required: true,
    },
    communityInterfaces: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
    communityTypeFilterOptions: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
    filteredCommunityInterfaces: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
    updateConfig: {
        type: Function,
        required: true,
    },
    communityPresetAddress: {
        type: Function,
        required: true,
    },
    quickAddInterfaceFromConfig: {
        type: Function,
        required: true,
    },
    communityPresetsDismissed: {
        type: Boolean,
        required: true,
    },
    communityInterfacesFetchDone: {
        type: Boolean,
        required: true,
    },
    brand: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        required: true,
    },
    brandHost: {
        validator: (value) => value == null || typeof value === "string",
        required: true,
    },
    handleRawConfigInput: {
        type: Function,
        required: true,
    },
    detectedConfigs: {
        validator: (value) => Array.isArray(value),
        required: true,
    },
});
</script>
