<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Network Security -->
    <section v-show="showSection('networkSecurity')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">RNS Security</div>
                <h2>Network Security</h2>
                <p>Manage mesh-level security features.</p>
            </div>
        </header>
        <div class="settings-section__body space-y-4">
            <div class="setting-toggle">
                <div class="setting-toggle__label">
                    <div class="setting-toggle__title">
                        {{ $t("app.blackhole_integration_enabled") }}
                    </div>
                    <div class="setting-toggle__description text-xs text-sem-fg-muted">
                        {{ $t("app.blackhole_integration_description") }}
                    </div>
                </div>
                <Toggle
                    v-model="config.blackhole_integration_enabled"
                    @update:model-value="
                        updateConfig(
                            {
                                blackhole_integration_enabled: config.blackhole_integration_enabled,
                            },
                            'blackhole_integration_enabled'
                        )
                    "
                />
            </div>
            <div class="space-y-4">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.announce_limits") }}
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.announce_limits_description") }}
                </div>
                <div class="text-xs font-medium text-sem-fg">
                    {{ $t("app.announce_store_heading") }}
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.announce_store_description") }}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label class="setting-toggle">
                        <Toggle
                            :model-value="config.announce_store_lxmf_delivery"
                            @update:model-value="(v) => onAnnounceStoreToggle('announce_store_lxmf_delivery', v)"
                        />
                        <span class="setting-toggle__label">
                            <span class="setting-toggle__title">{{ $t("app.announce_store_lxmf") }}</span>
                        </span>
                    </label>
                    <label class="setting-toggle">
                        <Toggle
                            :model-value="config.announce_store_lxst_telephony"
                            @update:model-value="(v) => onAnnounceStoreToggle('announce_store_lxst_telephony', v)"
                        />
                        <span class="setting-toggle__label">
                            <span class="setting-toggle__title">{{ $t("app.announce_store_lxst") }}</span>
                        </span>
                    </label>
                    <label class="setting-toggle">
                        <Toggle
                            :model-value="config.announce_store_nomadnetwork_node"
                            @update:model-value="(v) => onAnnounceStoreToggle('announce_store_nomadnetwork_node', v)"
                        />
                        <span class="setting-toggle__label">
                            <span class="setting-toggle__title">{{ $t("app.announce_store_nomad") }}</span>
                        </span>
                    </label>
                    <label class="setting-toggle">
                        <Toggle
                            :model-value="config.announce_store_lxmf_propagation"
                            @update:model-value="(v) => onAnnounceStoreToggle('announce_store_lxmf_propagation', v)"
                        />
                        <span class="setting-toggle__label">
                            <span class="setting-toggle__title">{{ $t("app.announce_store_prop") }}</span>
                        </span>
                    </label>
                    <label class="setting-toggle">
                        <Toggle
                            :model-value="config.announce_store_map_data"
                            @update:model-value="(v) => onAnnounceStoreToggle('announce_store_map_data', v)"
                        />
                        <span class="setting-toggle__label">
                            <span class="setting-toggle__title">{{ $t("app.announce_store_map_data") }}</span>
                        </span>
                    </label>
                </div>
                <div class="text-xs font-semibold text-sem-fg-muted uppercase tracking-wide">
                    {{ $t("app.announce_max_stored_heading") }}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_limit_lxmf") }}</label>
                        <input
                            v-model.number="config.announce_max_stored_lxmf_delivery"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                    </div>
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_limit_nomadnet") }}</label>
                        <input
                            v-model.number="config.announce_max_stored_nomadnetwork_node"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                    </div>
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_limit_prop") }}</label>
                        <input
                            v-model.number="config.announce_max_stored_lxmf_propagation"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                    </div>
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_limit_map_data") }}</label>
                        <input
                            v-model.number="config.announce_max_stored_map_data"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                    </div>
                </div>
                <div class="text-xs font-semibold text-sem-fg-muted uppercase tracking-wide">
                    {{ $t("app.announce_fetch_limit_heading") }}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_limit_lxmf") }}</label>
                        <input
                            v-model.number="config.announce_fetch_limit_lxmf_delivery"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                    </div>
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_limit_nomadnet") }}</label>
                        <input
                            v-model.number="config.announce_fetch_limit_nomadnetwork_node"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                    </div>
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_limit_prop") }}</label>
                        <input
                            v-model.number="config.announce_fetch_limit_lxmf_propagation"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                    </div>
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_limit_map_data") }}</label>
                        <input
                            v-model.number="config.announce_fetch_limit_map_data"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.announce_search_max_fetch") }}</label>
                        <input
                            v-model.number="config.announce_search_max_fetch"
                            type="number"
                            min="100"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                        <p class="text-[10px] text-sem-fg-muted">
                            {{ $t("app.announce_search_max_fetch_hint") }}
                        </p>
                    </div>
                    <div class="space-y-1">
                        <label class="text-xs font-medium">{{ $t("app.discovered_interfaces_max_return") }}</label>
                        <input
                            v-model.number="config.discovered_interfaces_max_return"
                            type="number"
                            min="1"
                            class="input-field"
                            @change="onAnnounceLimitsChange"
                        />
                        <p class="text-[10px] text-sem-fg-muted">
                            {{ $t("app.discovered_interfaces_max_return_hint") }}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    config: {
        validator: (value) => value == null || typeof value === "object",
        default: null,
    },
    updateConfig: {
        type: Function,
        required: true,
    },
    onAnnounceStoreToggle: {
        type: Function,
        required: true,
    },
    onAnnounceLimitsChange: {
        type: Function,
        required: true,
    },
});
</script>
