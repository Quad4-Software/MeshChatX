<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- attachments button inside the pill, left side -->
    <div v-click-outside="closeMobileAttachmentMenu" class="relative shrink-0 self-center">
        <button
            type="button"
            class="inline-flex items-center justify-center rounded-xl size-8 text-sem-fg-muted hover:bg-sem-surface-raised hover:text-sem-fg transition-colors"
            :title="$t('messages.attachments')"
            @click.stop="toggleMobileAttachmentMenu"
        >
            <MaterialDesignIcon icon-name="paperclip" class="w-5 h-5" />
        </button>
        <div
            v-if="showMobileAttachmentMenu"
            class="absolute left-0 bottom-full mb-2 z-50 min-w-[200px] rounded-xl border border-sem-border bg-sem-surface shadow-lg"
        >
            <div
                class="absolute -bottom-[5px] left-4 w-2.5 h-2.5 rotate-45 bg-sem-surface border-b border-r border-sem-border"
                aria-hidden="true"
            ></div>
            <div class="overflow-hidden rounded-xl">
                <div class="max-h-[70vh] overflow-y-auto">
                    <button
                        type="button"
                        class="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-sem-fg hover:bg-sem-surface-muted border-b border-sem-border/50"
                        @click="mobileImageQualityOpen = !mobileImageQualityOpen"
                    >
                        <MaterialDesignIcon icon-name="image-plus" class="size-4" />
                        <span class="flex-1 text-left">{{ $t("messages.add_image") }}</span>
                        <MaterialDesignIcon
                            :icon-name="mobileImageQualityOpen ? 'chevron-up' : 'chevron-down'"
                            class="size-4 text-sem-fg-muted"
                        />
                    </button>
                    <div v-if="mobileImageQualityOpen" class="border-b border-sem-border/50">
                        <button
                            v-for="quality in ['low', 'medium', 'high', 'original']"
                            :key="quality"
                            type="button"
                            class="w-full text-left pl-9 pr-3 py-2 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                            @click="onMobileAttachImageQuality(quality)"
                        >
                            {{ $t(`messages.image_quality_${quality}`) }}
                        </button>
                    </div>
                    <button
                        type="button"
                        class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                        @click="onMobileAttachVideo"
                    >
                        <MaterialDesignIcon icon-name="video-plus" class="size-4" />
                        {{ $t("messages.add_video") }}
                    </button>
                    <button
                        type="button"
                        class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                        @click="onMobileShareLocation"
                    >
                        <MaterialDesignIcon icon-name="map-marker" class="size-4" />
                        {{ $t("messages.share_location") }}
                    </button>
                    <button
                        type="button"
                        class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                        @click="onMobileRequestLocation"
                    >
                        <MaterialDesignIcon icon-name="map-marker-question" class="size-4" />
                        {{ $t("messages.request_location") }}
                    </button>
                    <button
                        type="button"
                        class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                        @click="onMobileAttachFiles"
                    >
                        <MaterialDesignIcon icon-name="file-plus" class="size-4" />
                        {{ $t("messages.add_files") }}
                    </button>
                    <button
                        v-if="hasTranslator && newMessageText"
                        type="button"
                        class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                        @click="onMobileTranslate"
                    >
                        <MaterialDesignIcon icon-name="translate" class="size-4" />
                        {{ $t("translator.translate") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const mobileImageQualityOpen = defineModel("mobileImageQualityOpen", {
    type: Boolean,
    default: false,
});

defineProps({
    closeMobileAttachmentMenu: { type: Function, required: true },
    toggleMobileAttachmentMenu: { type: Function, required: true },
    showMobileAttachmentMenu: { type: Boolean, required: true },
    onMobileAttachImageQuality: { type: Function, required: true },
    onMobileAttachVideo: { type: Function, required: true },
    onMobileShareLocation: { type: Function, required: true },
    onMobileRequestLocation: { type: Function, required: true },
    onMobileAttachFiles: { type: Function, required: true },
    hasTranslator: { type: Boolean, required: true },
    newMessageText: { type: String, required: true },
    onMobileTranslate: { type: Function, required: true },
});
</script>
