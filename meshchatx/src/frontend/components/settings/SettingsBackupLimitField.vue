<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <div class="space-y-2 pt-2 border-t border-sem-border">
        <div class="text-sm font-medium text-sem-fg">Automatic Backup Limit</div>
        <input
            v-model.number="config.backup_max_count"
            type="number"
            min="1"
            max="50"
            class="input-field"
            @input="onBackupConfigChange"
        />
        <div class="text-xs text-sem-fg-muted">Number of automatic backups to keep.</div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    config: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onBackupConfigChange: {
        type: Function,
        required: true,
    },
});
</script>
