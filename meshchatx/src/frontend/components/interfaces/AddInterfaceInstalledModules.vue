<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <ul class="text-[10px] font-mono text-sem-fg-muted space-y-1">
        <li
            v-for="mod in installedInterfaceModules"
            :key="mod.filename"
            class="flex items-center justify-between gap-2"
        >
            <button type="button" class="text-left hover:underline" @click="customExternalTypeName = mod.type">
                {{ mod.filename }}
            </button>
            <button
                type="button"
                class="text-sem-danger hover:text-sem-danger shrink-0"
                :disabled="interfaceModuleBusy"
                :title="$t('interfaces.custom_external_module_delete')"
                @click="deleteInstalledInterfaceModule(mod.type)"
            >
                {{ $t("interfaces.custom_external_module_delete") }}
            </button>
        </li>
    </ul>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    installedInterfaceModules: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    interfaceModuleBusy: {
        type: Boolean,
        required: true,
    },
    deleteInstalledInterfaceModule: {
        type: Function,
        required: true,
    },
});

const customExternalTypeName = defineModel("customExternalTypeName", {
    validator: (value) => value == null || typeof value === "string",
});
</script>
