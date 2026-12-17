<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <div>
        <FormLabel class="glass-label">{{ $t("interfaces.custom_external_type_label") }}</FormLabel>
        <input
            v-model="customExternalTypeName"
            type="text"
            class="input-field font-mono text-xs"
            :placeholder="$t('interfaces.custom_external_type_placeholder')"
            autocomplete="off"
            spellcheck="false"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import FormLabel from "../forms/FormLabel.vue";

const customExternalTypeName = defineModel("customExternalTypeName", {
    validator: (value) => value == null || typeof value === "string",
});
</script>
