<template>
    <!-- LXMF QR modal -->
    <div
        v-if="showLxmfQr"
        class="fixed inset-0 z-190 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        @click.self="$emit('update:showLxmfQr', false)"
    >
        <div class="w-full max-w-sm bg-sem-surface rounded-2xl shadow-2xl overflow-hidden">
            <div class="px-4 py-3 border-b border-sem-border flex items-center justify-between">
                <h3 class="text-sm font-semibold text-sem-fg">Identity QR (LXMA)</h3>
                <button
                    type="button"
                    class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg transition-colors"
                    @click="$emit('update:showLxmfQr', false)"
                >
                    <MaterialDesignIcon icon-name="close" class="size-5" />
                </button>
            </div>
            <div class="p-4 space-y-3">
                <div class="flex justify-center">
                    <img
                        v-if="lxmfQrDataUrl"
                        :src="lxmfQrDataUrl"
                        alt="LXMF QR"
                        class="w-48 h-48 bg-sem-surface rounded-xl border border-sem-border"
                    />
                </div>
                <div
                    v-if="config?.lxmf_address_hash"
                    class="text-xs font-mono text-sem-fg-secondary text-center wrap-break-word"
                >
                    {{ getMyIdentityUri() }}
                </div>
                <div class="flex justify-center">
                    <button
                        type="button"
                        class="px-3 py-1.5 text-xs font-semibold text-sem-accent hover:underline"
                        @click="copyIdentityUri"
                    >
                        {{ $t("common.copy") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    showLxmfQr: {
        type: Boolean,
        default: false,
    },
    lxmfQrDataUrl: {
        validator: (value) => value == null || typeof value === "string",
    },
    config: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    getMyIdentityUri: {
        type: Function,
        required: true,
    },
    copyIdentityUri: {
        type: Function,
        required: true,
    },
});

defineEmits(["update:showLxmfQr"]);
</script>
