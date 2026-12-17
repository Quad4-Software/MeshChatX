<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- node info -->
    <div class="my-auto text-sem-fg flex-1 min-w-0 flex items-center gap-2 overflow-hidden">
        <span
            class="font-medium truncate inline-block min-w-0 max-w-[min(100%,12rem)] sm:max-w-xs md:max-w-sm"
            :title="selectedNode.custom_display_name || selectedNode.display_name"
            >{{ selectedNode.custom_display_name || selectedNode.display_name }}</span
        >
        <button
            v-if="selectedNode.destination_hash"
            type="button"
            class="nomad-labeled-btn hidden sm:inline-flex shrink-0 font-mono text-sem-fg-muted"
            data-testid="nomad-destination-id"
            :title="selectedNode.destination_hash"
            :aria-label="`${$t('nomadnet.copy_address')} ${selectedNode.destination_hash}`"
            @click="copySelectedNodeAddress"
        >
            {{ formatDestinationHash(selectedNode.destination_hash) }}
        </button>
        <span
            v-if="selectedNodePath"
            class="text-xs text-sem-fg-muted cursor-pointer whitespace-nowrap shrink-0 hidden sm:inline"
            @click="onDestinationPathClick(selectedNodePath)"
        >
            {{ selectedNodePath.hops }}
            {{ selectedNodePath.hops === 1 ? $t("app.hop") : $t("app.hops_plural") }}
            <template v-if="navbarPageStats">
                · {{ navbarPageStats.duration }} · {{ navbarPageStats.sizeLabel }}
            </template>
        </span>
        <ClickPopover v-if="nomadBrowserRendererChip && !isLoadingNodePage">
            <template #activator>
                <span
                    class="shrink-0 hidden sm:inline-flex sm:items-center max-w-[7.5rem] md:max-w-[9rem] truncate rounded px-1 py-0.5 text-[11px] font-medium leading-tight text-sem-fg-muted cursor-pointer outline-hidden focus-visible:ring-2 focus-visible:ring-sem-accent dark:focus-visible:ring-sem-info"
                    tabindex="0"
                    role="button"
                    >{{ nomadBrowserRendererChip.label }}</span
                >
            </template>
            <div
                class="rounded-lg border border-[var(--mc-border-strong)] bg-[var(--mc-surface)] px-3 py-2 text-xs leading-snug text-[var(--mc-text-secondary)] shadow-lg"
            >
                <template v-if="nomadBrowserRendererChip.popoverVariant === 'wasm_active'">
                    <span>{{ $t("nomadnet.renderer_popover_micron_wasm_powered") }}</span>
                    <a
                        class="font-medium text-[var(--mc-text-secondary)] underline underline-offset-2 hover:opacity-90"
                        :href="micronParserGoRepoUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        @click.stop
                        >{{ $t("settings.nomad_micron_wasm_link_label") }}</a><span>{{
                        $t("nomadnet.renderer_popover_micron_wasm_active_tail", {
                            version: nomadBrowserRendererChip.micronGoRelease,
                        })
                    }}</span>
                </template>
                <template v-else-if="nomadBrowserRendererChip.popoverVariant === 'wasm_pending'">
                    <a
                        class="font-medium text-[var(--mc-text-secondary)] underline underline-offset-2 hover:opacity-90"
                        :href="micronParserGoRepoUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        @click.stop
                        >{{ $t("settings.nomad_micron_wasm_link_label") }}</a><span>{{
                        $t("nomadnet.renderer_popover_micron_wasm_pending_tail", {
                            version: nomadBrowserRendererChip.micronGoRelease,
                        })
                    }}</span>
                </template>
                <template v-else>
                    {{ nomadBrowserRendererChip.tooltipBody }}
                </template>

                <div
                    v-if="showMicronRendererInMobileMenu"
                    class="mt-2 pt-2 border-t border-[var(--mc-border-strong)] flex flex-col gap-1.5"
                >
                    <div
                        class="text-[10px] font-bold uppercase tracking-wider text-[var(--mc-text-secondary)] opacity-80"
                    >
                        {{ $t("nomadnet.renderer_switch_title") }}
                    </div>
                    <div class="flex gap-1">
                        <button
                            class="flex-1 rounded px-2 py-1 text-[10px] font-bold transition-colors"
                            :class="
                                (configStore.config.nomad_micron_default_engine || 'js') === 'js'
                                    ? 'bg-sem-action-primary text-sem-action-primary-text dark:bg-sem-info'
                                    : 'bg-[var(--mc-context-hover)] text-[var(--mc-text-secondary)] hover:bg-[var(--mc-border-strong)]'
                            "
                            :disabled="!configStore.config.nomad_micron_wasm_enabled"
                            @click.stop="
                                (configStore.config.nomad_micron_default_engine || 'js') === 'js'
                                    ? null
                                    : applyNomadMicronDefaultEngine('js')
                            "
                        >
                            JS
                        </button>
                        <button
                            class="flex-1 rounded px-2 py-1 text-[10px] font-bold transition-colors"
                            :class="
                                (configStore.config.nomad_micron_default_engine || 'js') === 'wasm'
                                    ? 'bg-sem-action-primary text-sem-action-primary-text dark:bg-sem-info'
                                    : 'bg-[var(--mc-context-hover)] text-[var(--mc-text-secondary)] hover:bg-[var(--mc-border-strong)]'
                            "
                            :disabled="!configStore.config.nomad_micron_wasm_enabled"
                            @click.stop="
                                (configStore.config.nomad_micron_default_engine || 'js') === 'wasm'
                                    ? null
                                    : applyNomadMicronDefaultEngine('wasm')
                            "
                        >
                            WASM
                        </button>
                    </div>
                </div>
            </div>
        </ClickPopover>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ClickPopover from "../ClickPopover.vue";

defineProps({
    selectedNode: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    formatDestinationHash: {
        type: Function,
        required: true,
    },
    copySelectedNodeAddress: {
        type: Function,
        required: true,
    },
    selectedNodePath: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onDestinationPathClick: {
        type: Function,
        required: true,
    },
    navbarPageStats: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    nomadBrowserRendererChip: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isLoadingNodePage: {
        type: Boolean,
        required: true,
    },
    micronParserGoRepoUrl: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    showMicronRendererInMobileMenu: {
        type: Boolean,
        required: true,
    },
    configStore: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    applyNomadMicronDefaultEngine: {
        type: Function,
        required: true,
    },
});
</script>
