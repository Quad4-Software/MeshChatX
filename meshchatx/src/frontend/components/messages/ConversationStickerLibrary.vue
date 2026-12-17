<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="userStickerPacks.length > 0"
        class="flex shrink-0 gap-1 overflow-x-auto pb-2 mb-2 border-b border-sem-border"
    >
        <button
            type="button"
            class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium border"
            :class="
                activeStickerPackId === null
                    ? 'bg-sem-info/10 border-sem-info text-sem-info'
                    : 'border-transparent text-sem-fg-muted hover:bg-sem-surface-muted'
            "
            @click="activeStickerPackId = null"
        >
            {{ $t("sticker_packs.all") }}
        </button>
        <button
            v-for="pack in userStickerPacks"
            :key="pack.id"
            type="button"
            class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium border max-w-[120px] truncate"
            :class="
                activeStickerPackId === pack.id
                    ? 'bg-sem-info/10 border-sem-info text-sem-info'
                    : 'border-transparent text-sem-fg-muted hover:bg-sem-surface-muted'
            "
            :title="pack.title"
            @click="activeStickerPackId = pack.id"
        >
            {{ pack.title }}
        </button>
    </div>
    <div v-if="visibleStickers.length > 0" class="grid grid-cols-4 gap-2 mb-2">
        <button
            v-for="s in visibleStickers"
            :key="s.id"
            type="button"
            class="aspect-square rounded-lg overflow-hidden border border-sem-border hover:ring-2 hover:ring-sem-focus/50 bg-sem-surface-muted"
            :title="s.name || s.emoji || 'Sticker'"
            @click="addStickerFromLibrary(s)"
        >
            <StickerView :src="stickerImageUrl(s.id)" :image-type="s.image_type" />
        </button>
    </div>
    <div v-if="visibleStickers.length === 0" class="text-center text-sm text-sem-fg-muted mb-2 px-1">
        {{ $t("stickers.empty_library") }}
    </div>
    <button
        type="button"
        class="w-full rounded-xl border-2 border-dashed border-sem-border px-2 py-2 text-xs hover:border-sem-accent"
        :class="stickerDropActive ? 'border-sem-accent bg-sem-info/5' : ''"
        :disabled="isStickerUploading"
        @click="triggerStickerUploadInput"
    >
        <div class="flex items-center justify-center gap-1">
            <MaterialDesignIcon icon-name="upload" class="size-4 text-sem-accent" />
            {{ $t("stickers.upload_short") }}
        </div>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import StickerView from "../stickers/StickerView.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const activeStickerPackId = defineModel("activeStickerPackId", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    userStickerPacks: { validator: (value) => Array.isArray(value), required: true },
    visibleStickers: { validator: (value) => Array.isArray(value), required: true },
    addStickerFromLibrary: { type: Function, required: true },
    stickerImageUrl: { type: Function, required: true },
    stickerDropActive: { type: Boolean, required: true },
    isStickerUploading: { type: Boolean, required: true },
    triggerStickerUploadInput: { type: Function, required: true },
});
</script>
