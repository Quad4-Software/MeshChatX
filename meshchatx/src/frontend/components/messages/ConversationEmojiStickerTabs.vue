<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex shrink-0 border-b border-sem-border p-1 gap-0.5" role="tablist">
        <button
            type="button"
            role="tab"
            :aria-selected="emojiStickerTab === 'emoji'"
            class="flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors"
            :class="
                emojiStickerTab === 'emoji'
                    ? 'bg-sem-info/10 text-sem-info'
                    : 'text-sem-fg-muted hover:bg-sem-surface-muted'
            "
            @click="emojiStickerTab = 'emoji'"
        >
            {{ $t("stickers.tab_emojis") }}
        </button>
        <button
            type="button"
            role="tab"
            :aria-selected="emojiStickerTab === 'stickers'"
            class="flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors"
            :class="
                emojiStickerTab === 'stickers'
                    ? 'bg-sem-info/10 text-sem-info'
                    : 'text-sem-fg-muted hover:bg-sem-surface-muted'
            "
            @click="emojiStickerTab = 'stickers'"
        >
            {{ $t("stickers.tab_stickers") }}
        </button>
        <button
            type="button"
            role="tab"
            :aria-selected="emojiStickerTab === 'gifs'"
            class="flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors"
            :class="
                emojiStickerTab === 'gifs'
                    ? 'bg-sem-info/10 text-sem-info'
                    : 'text-sem-fg-muted hover:bg-sem-surface-muted'
            "
            @click="onGifsTabSelected"
        >
            {{ $t("gifs.tab_gifs") }}
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

const emojiStickerTab = defineModel("emojiStickerTab", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    onGifsTabSelected: { type: Function, required: true },
});
</script>
