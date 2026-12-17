<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <p class="text-xs text-sem-warning dark:text-amber-200/90 leading-relaxed">
        {{ $t("interfaces.custom_external_install_intro") }}
    </p>
    <p v-if="interfaceModulesPath" class="text-[10px] font-mono text-amber-800/80 dark:text-amber-200/70 break-all">
        {{ $t("interfaces.custom_external_interfacepath_label") }}:
        {{ interfaceModulesPath }}
    </p>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    interfaceModulesPath: {
        validator: (value) => value == null || typeof value === "string",
    },
});
</script>
