<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <a v-if="showMainShell" href="#main-content" class="skip-link">{{ $t("app.skip_to_content") }}</a>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    showMainShell: {
        validator: (value) => value == null || typeof value === "boolean",
    },
});
</script>
