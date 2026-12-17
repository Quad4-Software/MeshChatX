<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-if="userGifs.length > 0" class="grid grid-cols-2 gap-2 mb-2">
        <button
            v-for="g in userGifs"
            :key="g.id"
            type="button"
            class="relative aspect-video rounded-lg overflow-hidden border border-sem-border hover:ring-2 hover:ring-sem-focus/50 group"
            :title="g.name || 'GIF'"
            @click="addGifFromLibrary(g)"
        >
            <InViewAnimatedImg
                :src="gifImageUrl(g.id)"
                fit-parent
                img-class="w-full h-full object-contain bg-sem-surface-muted"
            />
            <span
                v-if="g.usage_count > 0"
                class="pointer-events-none absolute bottom-1 right-1 rounded-full bg-black/60 text-white text-[10px] px-1.5 py-0.5"
            >
                {{ g.usage_count }}
            </span>
        </button>
    </div>
    <div v-if="userGifs.length === 0" class="text-center text-sm text-sem-fg-muted mb-2 px-1">
        {{ $t("gifs.empty_library") }}
    </div>
    <button
        type="button"
        class="w-full rounded-xl border-2 border-dashed border-sem-border px-3 py-3 text-left transition-colors hover:border-sem-accent hover:hover:bg-sem-info/10"
        :class="gifDropActive ? 'border-sem-accent bg-sem-info/5' : ''"
        :disabled="isGifUploading"
        @click="triggerGifUploadInput"
    >
        <div class="flex items-start gap-2">
            <MaterialDesignIcon icon-name="upload" class="size-5 shrink-0 text-sem-accent mt-0.5" />
            <div class="min-w-0">
                <div class="text-xs font-medium text-sem-fg">
                    {{ userGifs.length > 0 ? $t("gifs.add_more_hint") : $t("gifs.drop_or_click_hint") }}
                </div>
                <div v-if="isGifUploading" class="text-[11px] text-sem-accent mt-1">
                    {{ $t("common.loading") }}
                </div>
            </div>
        </div>
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import InViewAnimatedImg from "./InViewAnimatedImg.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    userGifs: { validator: (value) => Array.isArray(value), required: true },
    addGifFromLibrary: { type: Function, required: true },
    gifImageUrl: { type: Function, required: true },
    gifDropActive: { type: Boolean, required: true },
    isGifUploading: { type: Boolean, required: true },
    triggerGifUploadInput: { type: Function, required: true },
});
</script>
