<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="mx-auto w-full max-w-3xl space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h2 class="text-lg font-semibold">{{ $t("relay_chat.discovery_title") }}</h2>
                <p class="text-sm text-sem-fg-muted">{{ $t("relay_chat.discovery_subtitle") }}</p>
            </div>
            <button type="button" :class="btnSecondary" :disabled="discoveryLoading" @click="refreshDiscovered">
                <MaterialDesignIcon icon-name="refresh" class="size-4" :class="{ 'animate-spin': discoveryLoading }" />
                {{ $t("relay_chat.refresh") }}
            </button>
        </div>

        <SearchInput
            v-model="discoverySearch"
            :placeholder="$t('relay_chat.discovery_search', { count: discovered.length })"
            @input="onDiscoverySearch"
        />

        <div
            v-if="discovered.length === 0"
            class="flex flex-col items-center gap-2 rounded-xl border border-sem-border bg-sem-canvas p-8 text-center text-sm text-sem-fg-muted"
        >
            <MaterialDesignIcon icon-name="radar" class="size-10 opacity-40" />
            {{ $t("relay_chat.discovery_empty") }}
        </div>

        <div class="space-y-2">
            <div
                v-for="node in discovered"
                :key="node.destination_hash"
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sem-border bg-sem-canvas p-4 transition-colors hover:border-sem-border-strong"
            >
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                        <MaterialDesignIcon icon-name="forum-outline" class="size-4 shrink-0 text-sem-accent" />
                        <span class="truncate font-semibold">{{ nodeName(node) }}</span>
                    </div>
                    <button
                        type="button"
                        class="mt-1 flex items-center gap-1.5 font-mono text-xs text-sem-fg-muted hover:text-sem-accent"
                        :title="$t('relay_chat.copy_hash')"
                        @click="copyHash(node.destination_hash)"
                    >
                        <MaterialDesignIcon icon-name="content-copy" class="size-3.5" />
                        <span class="truncate">{{ formatHash(node.destination_hash) }}</span>
                    </button>
                    <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-sem-fg-muted">
                        <span class="inline-flex items-center gap-1">
                            <MaterialDesignIcon icon-name="clock-outline" class="size-3.5" />
                            {{ $t("relay_chat.announced_ago", { time: timeAgo(node.updated_at) }) }}
                        </span>
                        <span v-if="node.hops != null" class="inline-flex items-center gap-1">
                            <MaterialDesignIcon icon-name="transit-connection-variant" class="size-3.5" />
                            {{ $t("relay_chat.hops_away", { count: node.hops }) }}
                        </span>
                    </div>
                </div>
                <button
                    v-if="isHubAdded(node.destination_hash)"
                    type="button"
                    :class="btnSecondary"
                    @click="openDiscovered(node)"
                >
                    <MaterialDesignIcon icon-name="open-in-app" class="size-4" />
                    {{ $t("relay_chat.discovery_open") }}
                </button>
                <button v-else type="button" :class="btnPrimary" @click="addFromDiscovery(node)">
                    <MaterialDesignIcon icon-name="plus" class="size-4" />
                    {{ $t("relay_chat.discovery_add") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";

const discoverySearch = defineModel("discoverySearch", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    btnSecondary: {
        default: null,
        validator: (value) =>
            value == null || typeof value === "string" || (typeof value === "object" && !Array.isArray(value)),
    },
    btnPrimary: {
        default: null,
        validator: (value) =>
            value == null || typeof value === "string" || (typeof value === "object" && !Array.isArray(value)),
    },
    discoveryLoading: { type: Boolean, default: false },
    discovered: { type: Array, required: true },
    refreshDiscovered: { type: Function, required: true },
    onDiscoverySearch: { type: Function, required: true },
    nodeName: { type: Function, required: true },
    copyHash: { type: Function, required: true },
    formatHash: { type: Function, required: true },
    timeAgo: { type: Function, required: true },
    isHubAdded: { type: Function, required: true },
    openDiscovered: { type: Function, required: true },
    addFromDiscovery: { type: Function, required: true },
});
</script>
