<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <div>
        <FormLabel class="glass-label">{{ $t("interfaces.custom_external_json_label") }}</FormLabel>
        <textarea
            v-model="customExternalOptionsJson"
            rows="10"
            class="input-field font-mono text-xs min-h-[10rem]"
            :placeholder="$t('interfaces.custom_external_json_placeholder')"
        ></textarea>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import FormLabel from "../forms/FormLabel.vue";

const customExternalOptionsJson = defineModel("customExternalOptionsJson", {
    validator: (value) => value == null || typeof value === "string",
});
</script>
