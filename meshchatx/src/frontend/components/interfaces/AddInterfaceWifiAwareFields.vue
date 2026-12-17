<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- WiFi Aware (NAN) - Android only, bundled AwareInterface module -->
    <div v-if="newInterfaceType === 'AwareInterface'" class="space-y-4">
        <p class="text-xs text-sem-fg-muted leading-relaxed">
            {{ $t("tools.nearby.aware_description") }}
        </p>
        <div
            v-if="awareNeedsPermission"
            class="rounded-xl border border-sem-warning dark:border-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 p-3 space-y-2"
        >
            <p class="text-xs text-sem-warning dark:text-amber-200/90 leading-relaxed">
                {{ $t("interfaces.aware_permission_banner") }}
            </p>
            <button
                type="button"
                class="secondary-chip py-1.5! px-3! text-[10px]!"
                :disabled="awarePermissionRequesting"
                @click="requestAwarePermission"
            >
                {{ $t("interfaces.aware_permission_grant") }}
            </button>
        </div>
        <div>
            <FormLabel class="glass-label">{{ $t("interfaces.aware_role_label") }}</FormLabel>
            <div class="flex items-center gap-2">
                <button
                    type="button"
                    class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                    :class="
                        newInterfaceAwareMode === 'subscribe'
                            ? 'bg-lime-500/10 border-lime-500 text-lime-700 dark:text-lime-300'
                            : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                    "
                    @click="newInterfaceAwareMode = 'subscribe'"
                >
                    {{ $t("tools.nearby.aware_subscribe") }}
                </button>
                <button
                    type="button"
                    class="flex-1 py-2 rounded-2xl border text-xs font-bold uppercase tracking-tight transition"
                    :class="
                        newInterfaceAwareMode === 'publish'
                            ? 'bg-lime-500/10 border-lime-500 text-lime-700 dark:text-lime-300'
                            : 'bg-sem-surface-muted/50 bg-sem-surface border-sem-border text-sem-fg-muted'
                    "
                    @click="newInterfaceAwareMode = 'publish'"
                >
                    {{ $t("tools.nearby.aware_publish") }}
                </button>
            </div>
            <p class="text-xs text-sem-fg-muted mt-1.5 leading-relaxed">
                {{ $t("tools.nearby.aware_hint") }}
            </p>
        </div>
        <div>
            <FormLabel class="glass-label">{{ $t("interfaces.aware_max_peers") }}</FormLabel>
            <input v-model="newInterfaceAwarePeers" type="number" min="1" max="8" placeholder="4" class="input-field" />
            <p class="text-xs text-sem-fg-muted mt-1.5 leading-relaxed">
                {{ $t("interfaces.aware_max_peers_hint") }}
            </p>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import FormLabel from "../forms/FormLabel.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    awareNeedsPermission: {
        type: Boolean,
        required: true,
    },
    awarePermissionRequesting: {
        type: Boolean,
        required: true,
    },
    requestAwarePermission: {
        type: Function,
        required: true,
    },
});

const newInterfaceAwareMode = defineModel("newInterfaceAwareMode", {
    validator: (value) => value == null || typeof value === "string",
    default: null,
});
const newInterfaceAwarePeers = defineModel("newInterfaceAwarePeers", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
    default: null,
});
</script>
