<template>
    <!-- Ingest Paper Message Modal -->
    <div
        v-if="isIngestModalOpen"
        class="fixed inset-0 z-100 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        @click.self="$emit('update:isIngestModalOpen', false)"
    >
        <div class="w-full max-w-md bg-sem-surface rounded-2xl shadow-2xl overflow-hidden">
            <div class="px-6 py-4 border-b border-sem-border flex items-center justify-between">
                <h3 class="text-lg font-bold text-sem-fg">{{ $t("messages.ingest_paper_message_title") }}</h3>
                <button
                    type="button"
                    class="text-sem-fg-muted hover:text-sem-fg transition-colors"
                    @click="$emit('update:isIngestModalOpen', false)"
                >
                    <MaterialDesignIcon icon-name="close" class="size-6" />
                </button>
            </div>
            <div class="p-6">
                <p class="text-sm text-sem-fg-muted mb-4">
                    {{ $t("messages.ingest_paper_message_desc") }}
                </p>
                <div class="space-y-4">
                    <div>
                        <label class="block text-xs font-medium text-sem-fg-muted uppercase tracking-wider mb-1">
                            {{ $t("messages.lxmf_uri_label") }}
                        </label>
                        <div class="flex gap-2">
                            <input
                                v-model="ingestUri"
                                type="text"
                                placeholder="lxmf://... or lxma://..."
                                class="input-field flex-1 min-w-0"
                                @keydown.enter="ingestPaperMessage"
                            />
                            <button
                                type="button"
                                class="px-3 py-2 bg-sem-surface-muted text-sem-fg-muted rounded-lg hover:bg-sem-surface-muted focus-ring-sem transition-colors"
                                :title="$t('messages.paste_from_clipboard')"
                                @click="pasteFromClipboard"
                            >
                                <MaterialDesignIcon icon-name="clipboard-text-outline" class="size-5" />
                            </button>
                            <button
                                v-if="cameraSupported"
                                type="button"
                                class="px-3 py-2 bg-sem-surface-muted text-sem-fg-muted rounded-lg hover:bg-sem-surface-muted focus-ring-sem transition-colors"
                                :title="$t('messages.scan_qr')"
                                @click="openIngestScannerModal"
                            >
                                <MaterialDesignIcon icon-name="qrcode-scan" class="size-5" />
                            </button>
                        </div>
                    </div>
                    <button
                        type="button"
                        class="primary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem"
                        :disabled="!ingestUri"
                        @click="ingestPaperMessage"
                    >
                        {{ $t("messages.read_lxm") }}
                    </button>
                    <p v-if="!cameraSupported" class="text-xs text-sem-fg-muted">
                        {{ $t("messages.camera_not_supported") }}
                    </p>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isIngestModalOpen: { type: Boolean, required: true },
    cameraSupported: { type: Boolean, required: true },
    ingestPaperMessage: { type: Function, required: true },
    pasteFromClipboard: { type: Function, required: true },
    openIngestScannerModal: { type: Function, required: true },
});

const ingestUri = defineModel("ingestUri", {
    type: String,
    default: "",
});

defineEmits(["update:isIngestModalOpen"]);
</script>
