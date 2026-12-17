<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col gap-2">
        <button
            type="button"
            class="primary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem disabled:opacity-50 disabled:pointer-events-none"
            :disabled="!mobileComposeAddress.trim() || isMobileComposeSubmitting"
            @click="submitMobileCompose"
        >
            {{ $t("app.compose") }}
        </button>
        <button
            v-if="cameraSupported"
            type="button"
            class="secondary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem"
            @click="isMobileComposeScannerOpen = true"
        >
            <MaterialDesignIcon icon-name="qrcode-scan" class="size-5 shrink-0" />
            {{ $t("messages.scan_lxmf") }}
        </button>
        <button
            type="button"
            class="secondary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem"
            data-testid="mobile-compose-show-qr"
            @click="showMyQrFromMobileCompose"
        >
            <MaterialDesignIcon icon-name="qrcode" class="size-5 shrink-0" />
            {{ $t("messages.show_my_qr") }}
        </button>
        <button
            type="button"
            class="secondary-chip w-full! rounded-xl! py-2.5! text-sm! focus-ring-sem"
            @click="openIngestFromMobileCompose"
        >
            <MaterialDesignIcon icon-name="qrcode" class="size-5 shrink-0" />
            {{ $t("messages.ingest_paper_message") }}
        </button>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const isMobileComposeScannerOpen = defineModel("isMobileComposeScannerOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});

defineProps({
    mobileComposeAddress: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    isMobileComposeSubmitting: { type: Boolean, required: true },
    submitMobileCompose: { type: Function, required: true },
    cameraSupported: { type: Boolean, required: true },
    showMyQrFromMobileCompose: { type: Function, required: true },
    openIngestFromMobileCompose: { type: Function, required: true },
});
</script>
