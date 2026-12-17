<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->
<template>
    <!-- Global Discovery Settings -->
    <ExpandingSection class="glass-card p-0! overflow-hidden">
        <template #title><span class="text-sm font-bold">Discovery Listener (Peer)</span></template>
        <template #content>
            <div class="p-6 space-y-6">
                <div class="flex items-center justify-between">
                    <div class="max-w-md">
                        <FormLabel class="glass-label mb-0!">Enable Discovery Listener</FormLabel>
                        <p class="text-xs text-sem-fg-muted">
                            Listen for announced interfaces and optionally auto-connect.
                        </p>
                    </div>
                    <Toggle v-model="reticulumDiscovery.discover_interfaces" />
                </div>
                <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2">
                    <div class="max-w-xl min-w-0">
                        <FormLabel class="glass-label mb-0! text-sm">{{
                            $t("interfaces.discovery_default_bootstrap_only")
                        }}</FormLabel>
                        <BundledDocsHint paragraph-class="text-xs text-sem-fg-muted" />
                    </div>
                    <Toggle v-model="reticulumDiscovery.default_bootstrap_only" />
                </div>
                <div
                    v-if="reticulumDiscovery.discover_interfaces"
                    class="space-y-4 pt-4 border-t border-sem-border animate-in fade-in slide-in-from-top-2"
                >
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <input
                            v-model="reticulumDiscovery.interface_discovery_whitelist"
                            type="text"
                            placeholder="Whitelist (names, hosts, IDs)"
                            class="input-field"
                        />
                        <input
                            v-model="reticulumDiscovery.interface_discovery_blacklist"
                            type="text"
                            placeholder="Blacklist (names, hosts, IDs)"
                            class="input-field"
                        />
                    </div>
                    <div class="flex justify-end">
                        <button
                            type="button"
                            class="primary-chip text-[10px]!"
                            :disabled="savingDiscovery"
                            @click="saveReticulumDiscoveryConfig"
                        >
                            <MaterialDesignIcon icon-name="content-save" class="size-3" />
                            Save Listener Prefs
                        </button>
                    </div>
                </div>
            </div>
        </template>
    </ExpandingSection>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import ExpandingSection from "./ExpandingSection.vue";
import FormLabel from "../forms/FormLabel.vue";
import Toggle from "../forms/Toggle.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import BundledDocsHint from "./BundledDocsHint.vue";

defineProps({
    reticulumDiscovery: {
        validator: (value) => value == null || typeof value === "object",
    },
    savingDiscovery: {
        type: Boolean,
        required: true,
    },
    saveReticulumDiscoveryConfig: {
        type: Function,
        required: true,
    },
});
</script>
