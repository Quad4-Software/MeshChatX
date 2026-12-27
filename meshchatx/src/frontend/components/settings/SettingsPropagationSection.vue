<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Propagation nodes -->
    <section v-show="showSection('propagation')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">LXMF</div>
                <h2>{{ $t("app.propagation_nodes") }}</h2>
                <p>{{ $t("app.propagation_nodes_description") }}</p>
            </div>
            <RouterLink :to="{ name: 'propagation-nodes' }" class="primary-chip">
                {{ $t("app.browse_nodes") }}
            </RouterLink>
        </header>
        <div class="settings-section__body space-y-5">
            <div class="info-callout">
                <ul class="list-disc list-inside space-y-1 text-sm">
                    <li>{{ $t("app.nodes_info_1") }}</li>
                    <li>{{ $t("app.nodes_info_2") }}</li>
                    <li>{{ $t("app.nodes_info_3") }}</li>
                </ul>
            </div>
            <label class="setting-toggle">
                <Toggle
                    id="local-propagation-node"
                    v-model="config.lxmf_local_propagation_node_enabled"
                    @update:model-value="onLxmfLocalPropagationNodeEnabledChangeWrapper"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.run_local_node") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.run_local_node_description") }}</span>
                    <span class="setting-toggle__hint monospace-field">{{
                        config.lxmf_local_propagation_node_address_hash || "-"
                    }}</span>
                </span>
            </label>
            <label class="setting-toggle">
                <Toggle
                    id="auto-select-propagation-node"
                    v-model="config.lxmf_preferred_propagation_node_auto_select"
                    @update:model-value="onLxmfPreferredPropagationNodeAutoSelectChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.auto_select_node") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.auto_select_node_description") }}</span>
                    <span
                        v-if="config.lxmf_preferred_propagation_node_auto_select"
                        class="setting-toggle__hint block mt-1 text-xs text-sem-fg-muted"
                    >
                        <template v-if="config.lxmf_preferred_propagation_node_destination_hash">
                            <span class="block">{{ $t("app.auto_select_using_label") }}</span>
                            <span class="monospace-field break-all block mt-0.5">{{
                                config.lxmf_preferred_propagation_node_destination_hash
                            }}</span>
                        </template>
                        <template v-else>
                            {{ $t("app.auto_select_pending") }}
                        </template>
                    </span>
                </span>
            </label>
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.preferred_propagation_node") }}
                </div>
                <div class="flex flex-col sm:flex-row gap-2">
                    <input
                        v-model="config.lxmf_preferred_propagation_node_destination_hash"
                        type="text"
                        spellcheck="false"
                        autocomplete="off"
                        :placeholder="$t('app.preferred_node_placeholder')"
                        class="input-field monospace-field flex-1 min-w-0"
                        @input="onLxmfPreferredPropagationNodeDestinationHashChange"
                        @keydown.enter.prevent="savePreferredPropagationNodeHash(true)"
                        @paste="onPreferredPropagationNodePaste"
                    />
                    <button type="button" class="secondary-chip shrink-0" @click="pastePreferredPropagationNodeHash">
                        {{ $t("tools.propagation_nodes.paste_hash") }}
                    </button>
                    <button type="button" class="primary-chip shrink-0" @click="savePreferredPropagationNodeHash(true)">
                        {{ $t("tools.propagation_nodes.set_preferred") }}
                    </button>
                    <button
                        v-if="config.lxmf_preferred_propagation_node_destination_hash"
                        type="button"
                        class="secondary-chip shrink-0"
                        @click="clearPreferredPropagationNodeHash"
                    >
                        {{ $t("tools.propagation_nodes.clear_preferred") }}
                    </button>
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.fallback_node_description") }}
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("tools.propagation_nodes.manual_hint") }}
                </div>
            </div>
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.auto_sync_interval") }}
                </div>
                <select
                    v-model="config.lxmf_preferred_propagation_node_auto_sync_interval_seconds"
                    class="input-field"
                    @change="onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange"
                >
                    <option value="0">{{ $t("app.disabled") }}</option>
                    <option :value="MIN_ANNOUNCE_INTERVAL_SECONDS">Every 15 Minutes</option>
                    <option :value="MIN_ANNOUNCE_INTERVAL_SECONDS * 2">Every 30 Minutes</option>
                    <option :value="MIN_ANNOUNCE_INTERVAL_SECONDS * 4">Every 1 Hour</option>
                    <option :value="MIN_ANNOUNCE_INTERVAL_SECONDS * 12">Every 3 Hours</option>
                    <option :value="DEFAULT_ANNOUNCE_INTERVAL_SECONDS">Every 6 Hours</option>
                    <option :value="DEFAULT_ANNOUNCE_INTERVAL_SECONDS * 2">Every 12 Hours</option>
                    <option :value="MAX_ANNOUNCE_INTERVAL_SECONDS">Every 24 Hours</option>
                </select>
                <div class="text-xs text-sem-fg-muted">
                    <span v-if="config.lxmf_preferred_propagation_node_last_synced_at">{{
                        $t("app.last_synced", {
                            time: formatSecondsAgoForI18n(config.lxmf_preferred_propagation_node_last_synced_at),
                        })
                    }}</span>
                    <span v-else>{{ $t("app.last_synced_never") }}</span>
                </div>
            </div>
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.incoming_message_size") }}
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.incoming_message_size_description") }}
                </div>
                <select
                    v-model="lxmfIncomingDeliveryPreset"
                    class="input-field"
                    @change="onLxmfIncomingDeliveryPresetChange"
                >
                    <option value="1mb">{{ $t("app.incoming_message_size_1mb") }}</option>
                    <option value="10mb">{{ $t("app.incoming_message_size_10mb") }}</option>
                    <option value="25mb">{{ $t("app.incoming_message_size_25mb") }}</option>
                    <option value="50mb">{{ $t("app.incoming_message_size_50mb") }}</option>
                    <option value="1gb">{{ $t("app.incoming_message_size_1gb") }}</option>
                    <option value="custom">{{ $t("app.incoming_message_size_custom") }}</option>
                </select>
                <div v-if="lxmfIncomingDeliveryPreset === 'custom'" class="flex flex-wrap items-center gap-2">
                    <input
                        v-model.number="lxmfIncomingDeliveryCustomAmount"
                        type="number"
                        min="0.001"
                        step="any"
                        class="input-field max-w-40"
                        @input="onLxmfIncomingDeliveryCustomChange"
                    />
                    <select
                        v-model="lxmfIncomingDeliveryCustomUnit"
                        class="input-field max-w-32"
                        @change="onLxmfIncomingDeliveryCustomChange"
                    >
                        <option value="mb">{{ $t("app.incoming_message_size_unit_mb") }}</option>
                        <option value="gb">{{ $t("app.incoming_message_size_unit_gb") }}</option>
                    </select>
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ formatByteSize(config.lxmf_delivery_transfer_limit_in_bytes) }}
                </div>
            </div>
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">Propagation transfer limit (MB)</div>
                <input
                    v-model.number="lxmfPropagationTransferLimitInputMb"
                    type="number"
                    min="0.001"
                    step="0.01"
                    class="input-field"
                    @input="onLxmfPropagationTransferLimitChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ formatByteSize(config.lxmf_propagation_transfer_limit_in_bytes) }}
                </div>
            </div>
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">Propagation sync limit (MB)</div>
                <input
                    v-model.number="lxmfPropagationSyncLimitInputMb"
                    type="number"
                    min="0.001"
                    step="0.01"
                    class="input-field"
                    @input="onLxmfPropagationSyncLimitChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ formatByteSize(config.lxmf_propagation_sync_limit_in_bytes) }}
                </div>
            </div>
            <div v-if="config.lxmf_local_propagation_node_enabled" class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.propagation_stamp_cost") }}
                </div>
                <input
                    v-model.number="config.lxmf_propagation_node_stamp_cost"
                    type="number"
                    min="13"
                    max="254"
                    placeholder="16"
                    class="input-field"
                    @input="onLxmfPropagationNodeStampCostChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.propagation_stamp_description") }}
                </div>
            </div>
            <label v-if="config.lxmf_local_propagation_node_enabled" class="setting-toggle">
                <Toggle
                    id="propagation-sequential-validation"
                    v-model="config.lxmf_propagation_sequential_validation"
                    @update:model-value="onLxmfPropagationSequentialValidationChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.propagation_sequential_validation") }}</span>
                    <span class="setting-toggle__description">{{
                        $t("app.propagation_sequential_validation_description")
                    }}</span>
                </span>
            </label>
            <label v-if="config.lxmf_local_propagation_node_enabled" class="setting-toggle">
                <Toggle
                    id="propagation-static-peers-bypass-sequential"
                    v-model="config.lxmf_propagation_static_peers_bypass_sequential"
                    @update:model-value="onLxmfPropagationStaticPeersBypassChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{
                        $t("app.propagation_static_peers_bypass_sequential")
                    }}</span>
                    <span class="setting-toggle__description">{{
                        $t("app.propagation_static_peers_bypass_sequential_description")
                    }}</span>
                </span>
            </label>
            <div v-if="config.lxmf_local_propagation_node_enabled" class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.propagation_max_inbound_syncs") }}
                </div>
                <input
                    v-model.number="config.lxmf_propagation_max_inbound_syncs"
                    type="number"
                    min="1"
                    max="64"
                    placeholder="3"
                    class="input-field"
                    @input="onLxmfPropagationMaxInboundSyncsChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.propagation_max_inbound_syncs_description") }}
                </div>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";
import {
    DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
    MAX_ANNOUNCE_INTERVAL_SECONDS,
    MIN_ANNOUNCE_INTERVAL_SECONDS,
} from "../../js/constants";

const lxmfIncomingDeliveryPreset = defineModel("lxmfIncomingDeliveryPreset", { default: "" });
const lxmfIncomingDeliveryCustomAmount = defineModel("lxmfIncomingDeliveryCustomAmount", { default: null });
const lxmfIncomingDeliveryCustomUnit = defineModel("lxmfIncomingDeliveryCustomUnit", { default: "" });
const lxmfPropagationTransferLimitInputMb = defineModel("lxmfPropagationTransferLimitInputMb", { default: null });
const lxmfPropagationSyncLimitInputMb = defineModel("lxmfPropagationSyncLimitInputMb", { default: null });

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    config: {
        type: Object,
        default: null,
    },
    formatSecondsAgoForI18n: {
        type: Function,
        required: true,
    },
    formatByteSize: {
        type: Function,
        required: true,
    },
    onLxmfLocalPropagationNodeEnabledChangeWrapper: {
        type: Function,
        required: true,
    },
    onLxmfPreferredPropagationNodeAutoSelectChange: {
        type: Function,
        required: true,
    },
    onLxmfPreferredPropagationNodeDestinationHashChange: {
        type: Function,
        required: true,
    },
    savePreferredPropagationNodeHash: {
        type: Function,
        required: true,
    },
    onPreferredPropagationNodePaste: {
        type: Function,
        required: true,
    },
    pastePreferredPropagationNodeHash: {
        type: Function,
        required: true,
    },
    clearPreferredPropagationNodeHash: {
        type: Function,
        required: true,
    },
    onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange: {
        type: Function,
        required: true,
    },
    onLxmfIncomingDeliveryPresetChange: {
        type: Function,
        required: true,
    },
    onLxmfIncomingDeliveryCustomChange: {
        type: Function,
        required: true,
    },
    onLxmfPropagationTransferLimitChange: {
        type: Function,
        required: true,
    },
    onLxmfPropagationSyncLimitChange: {
        type: Function,
        required: true,
    },
    onLxmfPropagationNodeStampCostChange: {
        type: Function,
        required: true,
    },
    onLxmfPropagationSequentialValidationChange: {
        type: Function,
        required: true,
    },
    onLxmfPropagationStaticPeersBypassChange: {
        type: Function,
        required: true,
    },
    onLxmfPropagationMaxInboundSyncsChange: {
        type: Function,
        required: true,
    },
});
</script>
