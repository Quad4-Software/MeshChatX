<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->
<template>
    <!-- Shared Advanced Settings -->
    <ExpandingSection class="glass-card p-0! overflow-hidden">
        <template #title
            ><span class="text-sm font-bold">{{ $t("interfaces.advanced_section_title") }}</span></template
        >
        <template #content>
            <div class="p-6 space-y-6">
                <div class="grid grid-cols-2 gap-4">
                    <div v-if="!['HTTPInterface', 'AwareInterface'].includes(newInterfaceType)">
                        <FormLabel class="glass-label">{{ $t("interfaces.interface_mode_label") }}</FormLabel>
                        <select v-model="sharedInterfaceSettings.mode" class="input-field">
                            <option :value="undefined">
                                {{ $t("interfaces.mode_default_full") }}
                            </option>
                            <option value="full">{{ $t("interfaces.mode_full") }}</option>
                            <option value="gateway">
                                {{ $t("interfaces.mode_gateway") }}
                            </option>
                            <option value="access_point">
                                {{ $t("interfaces.mode_access_point") }}
                            </option>
                            <option value="roaming">
                                {{ $t("interfaces.mode_roaming") }}
                            </option>
                            <option value="boundary">
                                {{ $t("interfaces.mode_boundary") }}
                            </option>
                            <option value="internal">
                                {{ $t("interfaces.mode_internal") }}
                            </option>
                        </select>
                        <p class="text-xs text-sem-fg-muted mt-1">
                            {{ $t("interfaces.mode_hint") }}
                        </p>
                    </div>
                    <div v-else-if="newInterfaceType === 'HTTPInterface'" class="col-span-2">
                        <p class="text-xs text-sem-fg-muted">
                            {{ $t("interfaces.http_tunnel_mode_note") }}
                        </p>
                    </div>
                    <div v-else class="col-span-2">
                        <p class="text-xs text-sem-fg-muted">
                            {{ $t("interfaces.aware_mode_note") }}
                        </p>
                    </div>
                    <div>
                        <FormLabel class="glass-label">{{ $t("interfaces.forced_bitrate_label") }}</FormLabel>
                        <BitrateInput
                            v-model="sharedInterfaceSettings.bitrate"
                            :placeholder="$t('interfaces.forced_bitrate_placeholder')"
                        />
                    </div>
                </div>
                <div class="space-y-4 pt-2">
                    <div class="flex items-start justify-between gap-4">
                        <div class="min-w-0 max-w-md">
                            <FormLabel class="glass-label mb-0!">{{ $t("interfaces.recursive_prs_label") }}</FormLabel>
                            <p class="text-xs text-sem-fg-muted mt-1">
                                {{ $t("interfaces.recursive_prs_hint") }}
                            </p>
                        </div>
                        <Toggle v-model="sharedInterfaceSettings.recursive_prs" />
                    </div>
                    <div class="flex items-start justify-between gap-4">
                        <div class="min-w-0 max-w-md">
                            <FormLabel class="glass-label mb-0!">{{
                                $t("interfaces.announces_from_internal_label")
                            }}</FormLabel>
                            <p class="text-xs text-sem-fg-muted mt-1">
                                {{ $t("interfaces.announces_from_internal_hint") }}
                            </p>
                        </div>
                        <Toggle v-model="sharedInterfaceSettings.announces_from_internal" />
                    </div>
                    <div class="flex items-start justify-between gap-4">
                        <div class="min-w-0 max-w-md">
                            <FormLabel class="glass-label mb-0!">{{
                                $t("interfaces.announces_to_internal_label")
                            }}</FormLabel>
                            <p class="text-xs text-sem-fg-muted mt-1">
                                {{ $t("interfaces.announces_to_internal_hint") }}
                            </p>
                        </div>
                        <Toggle v-model="sharedInterfaceSettings.announces_to_internal" />
                    </div>
                    <div>
                        <FormLabel class="glass-label">{{ $t("interfaces.gravity_label") }}</FormLabel>
                        <input
                            v-model="sharedInterfaceSettings.gravity"
                            type="number"
                            :placeholder="$t('interfaces.gravity_placeholder')"
                            class="input-field"
                        />
                        <p class="text-xs text-sem-fg-muted mt-1">
                            {{ $t("interfaces.gravity_hint") }}
                        </p>
                    </div>
                    <div>
                        <FormLabel class="glass-label">{{ $t("interfaces.hop_limiter_label") }}</FormLabel>
                        <input
                            v-model="sharedInterfaceSettings.hop_limiter"
                            type="number"
                            min="0"
                            max="128"
                            :placeholder="$t('interfaces.hop_limiter_placeholder')"
                            class="input-field"
                        />
                        <p class="text-xs text-sem-fg-muted mt-1">
                            {{ $t("interfaces.hop_limiter_hint") }}
                        </p>
                    </div>
                </div>
                <div class="space-y-4 pt-4 border-t border-sem-border">
                    <FormLabel class="glass-label">Interface Access Code (IFAC)</FormLabel>
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <input
                            v-model="sharedInterfaceSettings.network_name"
                            type="text"
                            placeholder="Network Name"
                            class="input-field"
                        />
                        <input
                            v-model="sharedInterfaceSettings.passphrase"
                            type="text"
                            placeholder="Passphrase"
                            class="input-field"
                        />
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
import BitrateInput from "../forms/BitrateInput.vue";
import Toggle from "../forms/Toggle.vue";

defineProps({
    newInterfaceType: {
        validator: (value) => value == null || typeof value === "string",
    },
    sharedInterfaceSettings: {
        validator: (value) => value != null && typeof value === "object",
        required: true,
    },
});
</script>
