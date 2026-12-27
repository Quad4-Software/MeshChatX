<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas text-sem-fg">
        <ToolsPageHeader icon="mailbox" :title="$t('tools.propagation_nodes.title')" accent="cyan">
            <template #actions>
                <button
                    type="button"
                    class="inline-flex size-9 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-accent"
                    :title="$t('tools.propagation_nodes.reload')"
                    @click="loadPropagationNodes"
                >
                    <MaterialDesignIcon icon-name="refresh" class="size-5" />
                </button>
            </template>
        </ToolsPageHeader>

        <div class="shrink-0 border-b border-sem-border">
            <div class="flex items-center gap-2 px-3 py-1.5 min-h-10">
                <button
                    type="button"
                    class="flex min-w-0 flex-1 items-center gap-2 text-left"
                    data-testid="prop-nodes-hosted-toggle"
                    @click="isLocalManagerCollapsed = !isLocalManagerCollapsed"
                >
                    <MaterialDesignIcon
                        :icon-name="isLocalManagerCollapsed ? 'chevron-right' : 'chevron-down'"
                        class="size-4 text-sem-fg-muted shrink-0"
                    />
                    <span class="text-sm font-medium truncate">{{ $t("tools.propagation_nodes.hosted_heading") }}</span>
                    <span
                        v-if="localPropagationNode"
                        class="inline-flex items-center rounded-full px-1.5 py-0 text-[10px] font-semibold shrink-0"
                        :class="
                            localNodeIsRunning
                                ? 'bg-sem-surface border border-sem-success/40 text-sem-success'
                                : 'bg-sem-surface-muted text-sem-fg-muted'
                        "
                    >
                        {{
                            localNodeIsRunning
                                ? $t("tools.propagation_nodes.running")
                                : $t("tools.propagation_nodes.stopped")
                        }}
                    </span>
                    <span
                        v-if="
                            localPropagationNode &&
                            config.lxmf_preferred_propagation_node_destination_hash ===
                                localPropagationNode.destination_hash
                        "
                        class="inline-flex items-center rounded-full bg-sem-surface border border-sem-info/40 px-1.5 py-0 text-[10px] font-semibold text-sem-info shrink-0"
                    >
                        {{ $t("tools.propagation_nodes.preferred_badge") }}
                    </span>
                </button>
                <div class="flex items-center gap-0.5 shrink-0">
                    <button
                        type="button"
                        class="inline-flex size-8 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-accent disabled:opacity-40"
                        :title="$t('app.announce_now')"
                        :disabled="!localPropagationNode"
                        @click="announceNow"
                    >
                        <MaterialDesignIcon icon-name="bullhorn" class="size-4" />
                    </button>
                    <button
                        v-if="!localNodeIsRunning"
                        type="button"
                        class="inline-flex size-8 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-success disabled:opacity-40"
                        :title="$t('tools.propagation_nodes.start_node')"
                        :disabled="!localPropagationNode"
                        @click="startLocalPropagationNode"
                    >
                        <MaterialDesignIcon icon-name="play" class="size-4" />
                    </button>
                    <button
                        v-if="localNodeIsRunning"
                        type="button"
                        class="inline-flex size-8 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-warning"
                        :title="$t('tools.propagation_nodes.restart_node')"
                        @click="restartLocalPropagationNode"
                    >
                        <MaterialDesignIcon icon-name="refresh" class="size-4" />
                    </button>
                    <button
                        v-if="localNodeIsRunning"
                        type="button"
                        class="inline-flex size-8 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-danger"
                        :title="$t('tools.propagation_nodes.stop_node')"
                        @click="stopLocalPropagationNode"
                    >
                        <MaterialDesignIcon icon-name="stop" class="size-4" />
                    </button>
                </div>
            </div>

            <div
                v-if="!isLocalManagerCollapsed"
                data-testid="prop-nodes-hosted-expanded"
                class="px-3 pb-3 space-y-2 border-t border-sem-border"
            >
                <button
                    v-if="config.lxmf_local_propagation_node_address_hash"
                    type="button"
                    class="block w-full pt-2 text-left text-[11px] font-mono text-sem-fg-muted break-all cursor-pointer hover:text-sem-accent transition-colors"
                    :title="$t('tools.propagation_nodes.copy_hash')"
                    @click="copyLocalNodeHash"
                >
                    {{ formatDestinationHash(config.lxmf_local_propagation_node_address_hash) }}
                </button>
                <div class="text-[11px] text-sem-fg-muted flex items-center gap-2">
                    <span>{{ formatPathLabel(nodePathFor(config.lxmf_local_propagation_node_address_hash)) }}</span>
                    <button
                        type="button"
                        class="inline-flex size-7 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-accent disabled:opacity-40"
                        :title="$t('tools.propagation_nodes.find_path')"
                        :disabled="!config.lxmf_local_propagation_node_address_hash"
                        @click="requestPathForNode(config.lxmf_local_propagation_node_address_hash)"
                    >
                        <MaterialDesignIcon icon-name="map-marker-path" class="size-4" />
                    </button>
                </div>
                <label class="block text-[11px] text-sem-fg-muted">
                    {{ $t("tools.propagation_nodes.display_name") }}
                    <div class="mt-1 flex items-center gap-2">
                        <input
                            v-model.trim="localNodeDisplayNameDraft"
                            type="text"
                            maxlength="64"
                            class="input-field py-1.5 text-sm"
                            :placeholder="$t('tools.propagation_nodes.display_name')"
                            @keydown.enter.prevent="saveLocalNodeDisplayName"
                        />
                        <button
                            type="button"
                            class="inline-flex size-8 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-success"
                            :title="$t('tools.propagation_nodes.save_name')"
                            @click="saveLocalNodeDisplayName"
                        >
                            <MaterialDesignIcon icon-name="check" class="size-4" />
                        </button>
                        <button
                            type="button"
                            class="inline-flex size-8 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted"
                            :title="$t('tools.propagation_nodes.reset_name')"
                            @click="resetLocalNodeDisplayName"
                        >
                            <MaterialDesignIcon icon-name="restore" class="size-4" />
                        </button>
                    </div>
                </label>
                <div
                    v-if="localNodeStatsVisible"
                    class="text-[11px] text-sem-fg-muted flex flex-wrap gap-x-3 gap-y-0.5"
                >
                    <span>{{
                        $t("tools.propagation_nodes.stats_uptime", {
                            time: formatSeconds(localPropagationNode.local_node_stats.uptime_seconds),
                        })
                    }}</span>
                    <span>{{
                        $t("tools.propagation_nodes.stats_peers", {
                            count: localPropagationNode.local_node_stats.total_peers,
                        })
                    }}</span>
                    <span>{{
                        $t("tools.propagation_nodes.stats_messages", {
                            count: localPropagationNode.local_node_stats.messagestore_count,
                        })
                    }}</span>
                    <span>{{
                        $t("tools.propagation_nodes.stats_received", {
                            count: localPropagationNode.local_node_stats.client_messages_received,
                        })
                    }}</span>
                    <span>{{
                        $t("tools.propagation_nodes.stats_served", {
                            count: localPropagationNode.local_node_stats.client_messages_served,
                        })
                    }}</span>
                    <span>{{
                        $t("tools.propagation_nodes.stats_storage", {
                            size: formatStorageUsage(localPropagationNode.local_node_stats),
                        })
                    }}</span>
                    <span>RX {{ formatByteSize(localPropagationNode.local_node_stats.rx_bytes) }}</span>
                    <span>TX {{ formatByteSize(localPropagationNode.local_node_stats.tx_bytes) }}</span>
                </div>
                <div v-else class="text-[11px] text-sem-fg-muted">
                    {{ $t("tools.propagation_nodes.stats_when_running") }}
                </div>
                <div class="space-y-3">
                    <div>
                        <div class="text-[11px] font-medium text-sem-fg-muted mb-1.5">
                            {{ $t("app.incoming_message_size") }}
                        </div>
                        <SliderSelect
                            v-model="lxmfIncomingDeliveryPreset"
                            :options="incomingSizeOptions"
                            @change="onLxmfIncomingDeliveryPresetChange"
                        />
                        <div v-if="lxmfIncomingDeliveryPreset === 'custom'" class="mt-2 flex items-center gap-2">
                            <input
                                v-model.number="lxmfIncomingDeliveryCustomAmount"
                                type="number"
                                min="0.001"
                                step="any"
                                class="input-field min-w-0 w-24 py-1.5 text-sm"
                                @input="onLxmfIncomingDeliveryCustomChange"
                            />
                            <SegmentedControl
                                v-model="lxmfIncomingDeliveryCustomUnit"
                                :options="[
                                    { value: 'mb', label: 'app.incoming_message_size_unit_mb' },
                                    { value: 'gb', label: 'app.incoming_message_size_unit_gb' },
                                ]"
                                @change="onLxmfIncomingDeliveryCustomChange"
                            />
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <div class="text-[11px] font-medium text-sem-fg-muted mb-1.5">
                                {{ $t("tools.propagation_nodes.transfer_limit_mb") }}
                            </div>
                            <div class="flex items-center gap-2">
                                <input
                                    v-model.number="propagationLimitInputMb"
                                    type="range"
                                    min="0.001"
                                    max="10"
                                    step="0.1"
                                    class="range-input flex-1 min-w-0 touch-pan-x"
                                    @input="onPropagationTransferLimitChange"
                                    @change="onPropagationTransferLimitChange"
                                />
                                <input
                                    v-model.number="propagationLimitInputMb"
                                    type="number"
                                    min="0.001"
                                    max="10"
                                    step="0.01"
                                    class="input-field !w-16 !py-1 !text-sm shrink-0"
                                    @input="onPropagationTransferLimitChange"
                                />
                            </div>
                        </div>
                        <div>
                            <div class="text-[11px] font-medium text-sem-fg-muted mb-1.5">
                                {{ $t("tools.propagation_nodes.sync_limit_mb") }}
                            </div>
                            <div class="flex items-center gap-2">
                                <input
                                    v-model.number="propagationSyncLimitInputMb"
                                    type="range"
                                    min="0.001"
                                    max="50"
                                    step="0.1"
                                    class="range-input flex-1 min-w-0 touch-pan-x"
                                    @input="onPropagationSyncLimitChange"
                                    @change="onPropagationSyncLimitChange"
                                />
                                <input
                                    v-model.number="propagationSyncLimitInputMb"
                                    type="number"
                                    min="0.001"
                                    max="50"
                                    step="0.01"
                                    class="input-field !w-16 !py-1 !text-sm shrink-0"
                                    @input="onPropagationSyncLimitChange"
                                />
                            </div>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <div class="text-[11px] font-medium text-sem-fg-muted mb-1.5">
                                {{ $t("tools.propagation_nodes.stamp_cost") }}
                            </div>
                            <div class="flex items-center gap-2">
                                <input
                                    v-model.number="config.lxmf_propagation_node_stamp_cost"
                                    type="range"
                                    min="13"
                                    max="254"
                                    class="range-input flex-1 min-w-0 touch-pan-x"
                                    @input="onPropagationStampCostChange"
                                    @change="onPropagationStampCostChange"
                                />
                                <input
                                    v-model.number="config.lxmf_propagation_node_stamp_cost"
                                    type="number"
                                    min="13"
                                    max="254"
                                    class="input-field !w-16 !py-1 !text-sm shrink-0"
                                    @input="onPropagationStampCostChange"
                                />
                            </div>
                        </div>
                        <div class="flex items-end">
                            <button
                                type="button"
                                class="primary-chip text-xs"
                                :disabled="!localPropagationNode"
                                @click="useLocalPropagationNode"
                            >
                                {{ $t("tools.propagation_nodes.use_our_node") }}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div class="shrink-0 border-b border-sem-border px-3 py-1.5 space-y-1.5">
            <div class="flex items-center gap-2 min-w-0">
                <span class="text-xs font-medium text-sem-fg-muted shrink-0">{{
                    $t("tools.propagation_nodes.preferred_heading")
                }}</span>
                <span
                    v-if="config.lxmf_preferred_propagation_node_destination_hash"
                    class="min-w-0 flex-1 truncate font-mono text-[11px] text-sem-fg-secondary"
                    :title="config.lxmf_preferred_propagation_node_destination_hash"
                >
                    {{ formatDestinationHash(config.lxmf_preferred_propagation_node_destination_hash) }}
                </span>
                <span v-else class="min-w-0 flex-1 truncate text-[11px] text-sem-fg-muted">{{
                    $t("tools.propagation_nodes.preferred_none_short")
                }}</span>
                <div
                    v-if="config.lxmf_preferred_propagation_node_destination_hash"
                    class="flex items-center gap-0.5 shrink-0"
                >
                    <button
                        type="button"
                        class="inline-flex size-7 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-accent"
                        :title="$t('tools.propagation_nodes.copy_hash')"
                        @click="copyPreferredHash"
                    >
                        <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                    </button>
                    <button
                        type="button"
                        class="inline-flex size-7 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-accent"
                        :title="$t('tools.propagation_nodes.find_path')"
                        @click="requestPathForNode(config.lxmf_preferred_propagation_node_destination_hash)"
                    >
                        <MaterialDesignIcon icon-name="map-marker-path" class="size-4" />
                    </button>
                    <button
                        type="button"
                        class="inline-flex size-7 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-danger"
                        :title="$t('tools.propagation_nodes.clear_preferred')"
                        @click="stopUsingPropagationNode"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-4" />
                    </button>
                </div>
            </div>
            <div
                v-if="nodePathFor(config.lxmf_preferred_propagation_node_destination_hash)"
                class="text-[11px] text-sem-fg-muted"
            >
                {{ formatPathLabel(nodePathFor(config.lxmf_preferred_propagation_node_destination_hash)) }}
            </div>
            <p v-if="config.lxmf_preferred_propagation_node_auto_select" class="text-[11px] text-sem-warning">
                {{ $t("tools.propagation_nodes.auto_select_on_notice") }}
            </p>
            <div class="flex gap-1.5 items-center">
                <input
                    v-model="manualHashDraft"
                    type="text"
                    spellcheck="false"
                    autocomplete="off"
                    :placeholder="$t('tools.propagation_nodes.manual_placeholder')"
                    :title="$t('tools.propagation_nodes.manual_hint')"
                    class="input-field min-w-0 flex-1 py-1.5 font-mono text-xs"
                    @keydown.enter.prevent="setPreferredFromDraft"
                    @paste="onManualHashPaste"
                />
                <button type="button" class="secondary-chip shrink-0 text-xs px-3 py-1.5" @click="pastePreferredHash">
                    {{ $t("tools.propagation_nodes.paste_hash") }}
                </button>
                <button
                    type="button"
                    class="primary-chip shrink-0 text-xs px-3 py-1.5"
                    :disabled="isSavingPreferred || !manualHashDraft"
                    @click="setPreferredFromDraft"
                >
                    {{ $t("tools.propagation_nodes.set_preferred") }}
                </button>
            </div>
        </div>

        <div
            v-if="propagationNodes.length > 0"
            class="shrink-0 flex items-center gap-2 px-3 py-2 border-b border-sem-border"
        >
            <div class="relative min-w-0 flex-1">
                <MaterialDesignIcon
                    icon-name="magnify"
                    class="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-sem-fg-muted pointer-events-none"
                />
                <input
                    v-model="searchTerm"
                    type="search"
                    data-testid="prop-nodes-search"
                    :placeholder="$t('tools.propagation_nodes.search_placeholder', { count: propagationNodes.length })"
                    class="input-field pl-11! py-2 text-sm"
                />
            </div>
            <SegmentedControl v-model="sortBy" data-testid="prop-nodes-sort" :options="sortOptions" />
        </div>

        <div data-testid="prop-nodes-list" class="flex-1 min-h-0 overflow-y-auto">
            <div
                v-if="paginatedNodes.length > 0"
                class="divide-y divide-sem-border"
                role="radiogroup"
                :aria-label="$t('tools.propagation_nodes.preferred_heading')"
            >
                <div
                    v-for="propagationNode of paginatedNodes"
                    :key="propagationNode.destination_hash"
                    class="flex items-center gap-0.5 hover:bg-sem-surface-muted/60"
                    :class="{
                        'bg-sem-accent/5': isPreferredNode(propagationNode.destination_hash),
                    }"
                >
                    <button
                        type="button"
                        role="radio"
                        :aria-checked="isPreferredNode(propagationNode.destination_hash) ? 'true' : 'false'"
                        :data-testid="'prop-node-' + propagationNode.destination_hash"
                        class="flex min-w-0 flex-1 items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-sem-surface-muted/50"
                        :title="
                            isPreferredNode(propagationNode.destination_hash)
                                ? $t('tools.propagation_nodes.preferred_badge')
                                : $t('tools.propagation_nodes.set_as_preferred')
                        "
                        @click="selectPreferredNode(propagationNode.destination_hash)"
                    >
                        <div class="flex shrink-0 items-center gap-2">
                            <div
                                class="size-2.5 rounded-full shrink-0"
                                :class="
                                    isPreferredNode(propagationNode.destination_hash)
                                        ? 'bg-sem-accent'
                                        : propagationNode.is_propagation_enabled === false
                                          ? 'bg-sem-danger/60'
                                          : 'bg-sem-fg-muted/40'
                                "
                            />
                        </div>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="truncate text-sm font-medium">{{
                                    propagationNode.operator_display_name ||
                                    $t("tools.propagation_nodes.unknown_operator")
                                }}</span>
                                <span
                                    v-if="propagationNode.is_propagation_enabled === false"
                                    class="shrink-0 rounded-full bg-sem-surface border border-sem-danger/40 px-1.5 py-0.5 text-[10px] font-semibold text-sem-danger"
                                >
                                    {{ $t("tools.propagation_nodes.disabled") }}
                                </span>
                                <span
                                    v-if="propagationNode.is_local_node"
                                    class="shrink-0 rounded-full bg-sem-surface border border-sem-accent/40 px-1.5 py-0.5 text-[10px] font-semibold text-sem-accent"
                                >
                                    {{ $t("tools.propagation_nodes.our_node") }}
                                </span>
                            </div>
                            <div class="mt-0.5 flex items-center gap-1.5 text-[11px] text-sem-fg-muted">
                                <span class="font-mono truncate" :title="propagationNode.destination_hash">{{
                                    formatDestinationHash(propagationNode.destination_hash)
                                }}</span>
                                <span class="shrink-0">·</span>
                                <span class="shrink-0">{{
                                    $t("tools.propagation_nodes.announced_ago", {
                                        time: formatTimeAgo(propagationNode.updated_at),
                                    })
                                }}</span>
                                <span class="shrink-0">·</span>
                                <span class="shrink-0 truncate">{{
                                    formatPathLabel(nodePathFor(propagationNode.destination_hash))
                                }}</span>
                            </div>
                        </div>
                    </button>
                    <div class="flex shrink-0 items-center gap-1 pr-2">
                        <button
                            v-if="isPreferredNode(propagationNode.destination_hash)"
                            type="button"
                            class="inline-flex size-8 items-center justify-center rounded-lg text-sem-accent hover:bg-sem-surface-muted"
                            :title="$t('tools.propagation_nodes.preferred_badge')"
                        >
                            <MaterialDesignIcon icon-name="star" class="size-4" />
                        </button>
                        <button
                            type="button"
                            class="inline-flex size-8 items-center justify-center rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-accent"
                            :title="$t('tools.propagation_nodes.find_path')"
                            @click="requestPathForNode(propagationNode.destination_hash)"
                        >
                            <MaterialDesignIcon icon-name="map-marker-path" class="size-4" />
                        </button>
                    </div>
                </div>
            </div>

            <div
                v-if="totalPages > 1"
                class="flex items-center justify-between gap-2 px-3 py-2 border-t border-sem-border text-xs text-sem-fg-muted"
            >
                <span>{{
                    $t("tools.propagation_nodes.showing_range", {
                        start: startIndex + 1,
                        end: endIndex,
                        total: sortedAndSearchedPropagationNodes.length,
                    })
                }}</span>
                <div class="flex items-center gap-1">
                    <button
                        :disabled="currentPage === 1"
                        type="button"
                        class="secondary-chip text-xs px-2 py-1 disabled:opacity-40"
                        @click="currentPage = Math.max(1, currentPage - 1)"
                    >
                        {{ $t("tools.propagation_nodes.previous") }}
                    </button>
                    <button
                        :disabled="currentPage === totalPages"
                        type="button"
                        class="secondary-chip text-xs px-2 py-1 disabled:opacity-40"
                        @click="currentPage = Math.min(totalPages, currentPage + 1)"
                    >
                        {{ $t("tools.propagation_nodes.next") }}
                    </button>
                </div>
            </div>

            <div
                v-if="sortedAndSearchedPropagationNodes.length === 0"
                class="flex h-full min-h-40 items-center justify-center px-4 text-center"
            >
                <div v-if="propagationNodes.length === 0" class="flex flex-col items-center text-sem-fg-muted">
                    <MaterialDesignIcon icon-name="mailbox" class="size-8 mb-2 opacity-70" />
                    <div class="font-semibold text-sem-fg">{{ $t("tools.propagation_nodes.no_nodes_title") }}</div>
                    <div class="text-sm mt-1">{{ $t("tools.propagation_nodes.empty_announced") }}</div>
                    <button type="button" class="primary-chip mt-3 text-xs" @click="loadPropagationNodes">
                        {{ $t("tools.propagation_nodes.reload") }}
                    </button>
                </div>
                <div v-else-if="searchTerm !== ''" class="flex flex-col items-center text-sem-fg-muted">
                    <MaterialDesignIcon icon-name="magnify" class="size-8 mb-2 opacity-70" />
                    <div class="font-semibold text-sem-fg">{{ $t("tools.propagation_nodes.no_search_title") }}</div>
                    <div class="text-sm mt-1">{{ $t("tools.propagation_nodes.no_search_hint") }}</div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
defineOptions({ name: "PropagationNodesPage" });

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import SegmentedControl from "../forms/SegmentedControl.vue";
import SliderSelect from "../forms/SliderSelect.vue";

import { usePropagationNodesPage } from "./usePropagationNodesPage.js";

const {
    onWebsocketReconnected,
    onConfigEvent,
    getConfig,
    updateConfig,
    loadPropagationNodes,
    usePropagationNode,
    isPreferredNode,
    selectPreferredNode,
    stopUsingPropagationNode,
    syncManualHashDraftFromConfig,
    onManualHashPaste,
    pastePreferredHash,
    copyPreferredHash,
    copyLocalNodeHash,
    setPreferredFromDraft,
    useLocalPropagationNode,
    restartLocalPropagationNode,
    stopLocalPropagationNode,
    startLocalPropagationNode,
    announceNow,
    saveLocalNodeDisplayName,
    resetLocalNodeDisplayName,
    syncManagerInputsFromConfig,
    refreshPriorityNodePaths,
    requestPathForNode,
    nodePathFor,
    formatPathLabel,
    formatDestinationHash,
    onLxmfIncomingDeliveryPresetChange,
    onLxmfIncomingDeliveryCustomChange,
    onPropagationTransferLimitChange,
    onPropagationSyncLimitChange,
    onPropagationStampCostChange,
    formatTimeAgo,
    formatSeconds,
    formatByteSize,
    formatStorageUsage,
    onIdentitySwitched,
    t,
    searchTerm,
    sortBy,
    propagationNodes,
    config,
    manualHashDraft,
    isSavingPreferred,
    currentPage,
    itemsPerPage,
    saveTimeouts,
    isLocalManagerCollapsed,
    localNodeDisplayNameDraft,
    lxmfIncomingDeliveryPreset,
    lxmfIncomingDeliveryCustomAmount,
    lxmfIncomingDeliveryCustomUnit,
    propagationLimitInputMb,
    propagationSyncLimitInputMb,
    nodePathsByHash,
    incomingSizeOptions,
    sortOptions,
    localPropagationNode,
    localNodeIsRunning,
    localNodeStatsVisible,
    searchedPropagationNodes,
    sortedAndSearchedPropagationNodes,
    totalPages,
    startIndex,
    endIndex,
    paginatedNodes,
    bytesToMb,
    mbToBytes,
} = usePropagationNodesPage();

defineExpose({
    searchTerm,
    sortBy,
    propagationNodes,
    config,
    manualHashDraft,
    isSavingPreferred,
    currentPage,
    itemsPerPage,
    saveTimeouts,
    isLocalManagerCollapsed,
    localNodeDisplayNameDraft,
    lxmfIncomingDeliveryPreset,
    propagationLimitInputMb,
    propagationSyncLimitInputMb,
    nodePathsByHash,
    incomingSizeOptions,
    sortOptions,
    localPropagationNode,
    localNodeIsRunning,
    localNodeStatsVisible,
    sortedAndSearchedPropagationNodes,
    paginatedNodes,
    onWebsocketReconnected,
    onConfigEvent,
    getConfig,
    updateConfig,
    loadPropagationNodes,
    usePropagationNode,
    isPreferredNode,
    selectPreferredNode,
    stopUsingPropagationNode,
    syncManualHashDraftFromConfig,
    onManualHashPaste,
    pastePreferredHash,
    copyPreferredHash,
    copyLocalNodeHash,
    setPreferredFromDraft,
    useLocalPropagationNode,
    restartLocalPropagationNode,
    stopLocalPropagationNode,
    startLocalPropagationNode,
    announceNow,
    saveLocalNodeDisplayName,
    resetLocalNodeDisplayName,
    syncManagerInputsFromConfig,
    bytesToMb,
    mbToBytes,
    refreshPriorityNodePaths,
    requestPathForNode,
    nodePathFor,
    formatPathLabel,
    formatDestinationHash,
    onLxmfIncomingDeliveryPresetChange,
    onLxmfIncomingDeliveryCustomChange,
    onPropagationTransferLimitChange,
    onPropagationSyncLimitChange,
    onPropagationStampCostChange,
    formatTimeAgo,
    formatSeconds,
    formatByteSize,
    formatStorageUsage,
});
</script>
