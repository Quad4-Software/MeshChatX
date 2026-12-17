<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-show="emojiStickerTab === 'emoji'" class="min-h-0 flex-1 flex flex-col overflow-hidden p-0" role="tabpanel">
        <emoji-picker
            :data-source="emojiPickerDataUrl"
            :class="emojiPickerThemeClass"
            class="compose-emoji-picker"
            @emoji-click="onEmojiPickerClick"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    emojiStickerTab: { validator: (value) => value == null || typeof value === "string" },
    emojiPickerDataUrl: { validator: (value) => value == null || typeof value === "string" },
    emojiPickerThemeClass: { validator: (value) => value == null || typeof value === "string" },
    onEmojiPickerClick: { type: Function, required: true },
});
</script>
