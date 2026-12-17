<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Iodine DNS tunnel (UDP over iodine) -->
    <div v-if="newInterfaceType === 'IodineUDPInterface'" class="space-y-4">
        <div
            class="bg-sem-warning/15 dark:bg-sem-warning/15 p-3 rounded-2xl border border-sem-warning dark:border-sem-warning text-xs text-sem-warning dark:text-sem-warning space-y-1"
        >
            <div class="font-semibold">
                {{ $t("interfaces.iodine_requirements_title") }}
            </div>
            <p>{{ $t("interfaces.iodine_requirements_body") }}</p>
        </div>
        <div class="flex items-center gap-2">
            <button
                type="button"
                class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                :class="
                    newInterfaceIodineRole === 'client'
                        ? 'bg-sem-warning/15 border-sem-success text-sem-success dark:text-sem-success'
                        : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                "
                @click="newInterfaceIodineRole = 'client'"
            >
                {{ $t("interfaces.iodine_role_client") }}
            </button>
            <button
                type="button"
                class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                :class="
                    newInterfaceIodineRole === 'server'
                        ? 'bg-sem-warning/15 border-sem-success text-sem-success dark:text-sem-success'
                        : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                "
                @click="newInterfaceIodineRole = 'server'"
            >
                {{ $t("interfaces.iodine_role_server") }}
            </button>
        </div>
        <div>
            <FormLabel class="glass-label">{{ $t("interfaces.iodine_domain") }}</FormLabel>
            <input
                v-model="newInterfaceIodineDomain"
                type="text"
                placeholder="tunnel.example.com"
                class="input-field"
            />
        </div>
        <p class="text-xs text-sem-fg-muted leading-relaxed font-mono">
            {{ iodineCommandHint }}
        </p>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import FormLabel from "../forms/FormLabel.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    iodineCommandHint: {
        type: String,
        required: true,
    },
});

const newInterfaceIodineRole = defineModel("newInterfaceIodineRole", {
    type: String,
    required: true,
});
const newInterfaceIodineDomain = defineModel("newInterfaceIodineDomain", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
</script>
