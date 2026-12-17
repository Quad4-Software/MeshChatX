<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- LocalInterface: IPC path used internally by RNS. Optional external module -->
    <div v-if="newInterfaceType === 'LocalInterface'" class="space-y-4">
        <div class="text-sm text-sem-fg leading-snug">
            {{ $t("interfaces.loopback_local_title") }}
        </div>
        <p class="text-xs text-sem-fg-muted leading-relaxed">
            {{ $t("interfaces.loopback_local_body") }}
        </p>
        <BundledDocsHint
            hint-i18n-key="interfaces.loopback_local_docs_hint"
            link-i18n-key="interfaces.loopback_local_docs_link"
            :docs-rel-path="docsReticulumInterfacesOverview"
            paragraph-class="text-xs text-sem-fg-muted"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import BundledDocsHint from "./BundledDocsHint.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    docsReticulumInterfacesOverview: {
        type: String,
        required: true,
    },
});
</script>
