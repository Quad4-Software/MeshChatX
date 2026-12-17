<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col h-full min-h-0 bg-sem-surface border-r border-sem-border">
        <div class="hidden sm:flex h-10 shrink-0 items-center justify-center border-b border-sem-border px-2">
            <button
                type="button"
                class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted text-sem-fg-muted dark:hover:bg-sem-surface transition-colors focus-ring-inset"
                @click="$emit('toggle-collapse')"
            >
                <MaterialDesignIcon icon-name="chevron-right" class="size-5" />
            </button>
        </div>
        <div class="flex flex-col items-center gap-1 py-2 px-1 border-b border-sem-border">
            <button
                type="button"
                class="p-2 rounded-xl transition-colors focus-ring-inset"
                :class="
                    tab === 'favourites'
                        ? 'bg-sem-action-primary text-sem-action-primary-text dark:bg-sem-info'
                        : 'text-sem-fg-muted hover:bg-sem-surface-muted text-sem-fg-muted dark:hover:bg-sem-surface'
                "
                @click="tab = 'favourites'"
            >
                <MaterialDesignIcon icon-name="star" class="size-6" />
            </button>
            <button
                type="button"
                class="p-2 rounded-xl transition-colors focus-ring-inset"
                :class="
                    tab === 'announces'
                        ? 'bg-sem-action-primary text-sem-action-primary-text dark:bg-sem-info'
                        : 'text-sem-fg-muted hover:bg-sem-surface-muted text-sem-fg-muted dark:hover:bg-sem-surface'
                "
                @click="tab = 'announces'"
            >
                <MaterialDesignIcon icon-name="satellite-uplink" class="size-6" />
            </button>
        </div>
        <div
            v-if="tab === 'favourites'"
            class="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center gap-1 py-1 px-0.5"
        >
            <button
                v-for="fav in collapsedFavouritePreview"
                :key="fav.destination_hash"
                type="button"
                class="shrink-0 p-1 rounded-xl transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-accent"
                :class="
                    fav.destination_hash === selectedDestinationHash
                        ? 'ring-2 ring-sem-accent ring-offset-1 ring-offset-sem-surface'
                        : 'hover:bg-white/10'
                "
                :title="favouriteDisplayName(fav)"
                @click="onFavouriteClick(fav)"
            >
                <MaterialDesignIcon icon-name="server-network" class="size-6 text-sem-fg-muted" />
            </button>
        </div>
        <div
            v-else-if="tab === 'announces'"
            class="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center gap-1 py-1 px-0.5"
        >
            <button
                v-for="node in collapsedAnnounceNodesPreview"
                :key="node.destination_hash"
                type="button"
                class="shrink-0 p-1 rounded-xl transition-colors focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-accent"
                :class="
                    node.destination_hash === selectedDestinationHash
                        ? 'ring-2 ring-sem-accent ring-offset-1 ring-offset-sem-surface'
                        : 'hover:bg-white/10'
                "
                :title="node.custom_display_name || node.display_name"
                @click="onNodeClick(node)"
            >
                <MaterialDesignIcon icon-name="satellite-uplink" class="size-6 text-sem-fg-muted" />
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const tab = defineModel("tab", { type: String, required: true });

defineProps({
    collapsedFavouritePreview: { type: Array, required: true },
    collapsedAnnounceNodesPreview: { type: Array, required: true },
    selectedDestinationHash: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    favouriteDisplayName: { type: Function, required: true },
    onFavouriteClick: { type: Function, required: true },
    onNodeClick: { type: Function, required: true },
});

defineEmits(["toggle-collapse"]);
</script>
