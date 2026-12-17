<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <button
        type="button"
        class="secondary-chip py-1.5! px-3! text-[10px]!"
        :disabled="interfaceModuleBusy"
        @click="pickInterfaceModuleFile"
    >
        {{ $t("interfaces.custom_external_install_button") }}
    </button>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    interfaceModuleBusy: {
        type: Boolean,
        required: true,
    },
    pickInterfaceModuleFile: {
        type: Function,
        required: true,
    },
});
</script>
