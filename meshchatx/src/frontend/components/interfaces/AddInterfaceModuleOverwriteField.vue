<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <label class="flex items-center gap-1.5 text-[10px] text-sem-fg-muted">
        <input v-model="interfaceModuleOverwrite" type="checkbox" class="rounded-sm" />
        {{ $t("interfaces.custom_external_install_overwrite") }}
    </label>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

const interfaceModuleOverwrite = defineModel("interfaceModuleOverwrite", {
    validator: (value) => value == null || typeof value === "boolean",
});
</script>
