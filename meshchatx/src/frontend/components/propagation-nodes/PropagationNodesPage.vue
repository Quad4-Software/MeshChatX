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
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import Utils from "../../js/Utils";
import ToastUtils from "../../js/ToastUtils";
import { copyTextToClipboard, readTextFromClipboard } from "../../js/clipboardUtils.js";
import { postDestinationPath } from "../../js/reticulumPathfinding.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToolsPageHeader from "../tools/ToolsPageHeader.vue";
import SegmentedControl from "../forms/SegmentedControl.vue";
import SliderSelect from "../forms/SliderSelect.vue";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import * as lxmfApi from "../../js/api/lxmf.js";
import {
    incomingDeliveryBytesFromCustom,
    incomingDeliveryBytesFromPresetKey,
    syncIncomingDeliveryFieldsFromBytes,
} from "../../js/settings/incomingDeliveryLimit";
import { bytesToMb, mbToBytes } from "../../js/propagation/propagationByteFormat.js";

defineOptions({ name: "PropagationNodesPage" });

const t = useTranslateUi();

let exposedSetupState = null;
let isUnmounted = false;
let configLoadSeq = 0;
let nodesLoadSeq = 0;

const searchTerm = ref("");
const sortBy = ref("preferred");
const propagationNodes = ref([]);
const config = ref({
    lxmf_preferred_propagation_node_destination_hash: null,
    lxmf_preferred_propagation_node_auto_select: false,
    lxmf_local_propagation_node_address_hash: null,
    lxmf_delivery_transfer_limit_in_bytes: 1000 * 1000 * 10,
    lxmf_propagation_transfer_limit_in_bytes: 1000 * 256,
    lxmf_propagation_sync_limit_in_bytes: 1000 * 10240,
    lxmf_propagation_node_stamp_cost: 16,
});
const manualHashDraft = ref("");
const isSavingPreferred = ref(false);
const currentPage = ref(1);
const itemsPerPage = ref(20);
const saveTimeouts = reactive({
    deliveryLimit: null,
    propagationLimit: null,
    propagationSyncLimit: null,
    propagationStampCost: null,
});
const isLocalManagerCollapsed = ref(true);
const localNodeDisplayNameDraft = ref("");
const lxmfIncomingDeliveryPreset = ref("10mb");
const lxmfIncomingDeliveryCustomAmount = ref(10);
const lxmfIncomingDeliveryCustomUnit = ref("mb");
const propagationLimitInputMb = ref(0);
const propagationSyncLimitInputMb = ref(0);
const nodePathsByHash = ref({});

const incomingSizeOptions = computed(() => [
    { value: "1mb", label: "app.incoming_message_size_1mb" },
    { value: "10mb", label: "app.incoming_message_size_10mb" },
    { value: "25mb", label: "app.incoming_message_size_25mb" },
    { value: "50mb", label: "app.incoming_message_size_50mb" },
    { value: "1gb", label: "app.incoming_message_size_1gb" },
    { value: "custom", label: "app.incoming_message_size_custom" },
]);

const sortOptions = computed(() => [
    { value: "preferred", label: "tools.propagation_nodes.sort_preferred" },
    { value: "recent", label: "tools.propagation_nodes.sort_recent" },
    { value: "oldest", label: "tools.propagation_nodes.sort_oldest" },
    { value: "name", label: "tools.propagation_nodes.sort_name" },
    { value: "name-desc", label: "tools.propagation_nodes.sort_name_desc" },
]);

const localPropagationNode = computed(() => (propagationNodes.value || []).find((node) => node.is_local_node) ?? null);

const localNodeIsRunning = computed(() => {
    const running = localPropagationNode.value?.local_node_stats?.is_running;
    if (typeof running === "boolean") {
        return running;
    }
    return Boolean(localPropagationNode.value?.is_propagation_enabled);
});

const localNodeStatsVisible = computed(() =>
    Boolean(localPropagationNode.value?.local_node_stats && localNodeIsRunning.value)
);

const searchedPropagationNodes = computed(() =>
    propagationNodes.value.filter((propagationNode) => {
        const search = searchTerm.value.toLowerCase();
        const matchesOperatorDisplayName =
            propagationNode.operator_display_name?.toLowerCase()?.includes(search) ?? false;
        const matchesDestinationHash = String(propagationNode.destination_hash || "")
            .toLowerCase()
            .includes(search);
        return matchesOperatorDisplayName || matchesDestinationHash;
    })
);

const sortedAndSearchedPropagationNodes = computed(() => {
    let nodes = [...searchedPropagationNodes.value];

    switch (sortBy.value) {
        case "name":
            nodes.sort((a, b) => {
                const nameA = (a.operator_display_name || t("tools.propagation_nodes.unknown_operator")).toLowerCase();
                const nameB = (b.operator_display_name || t("tools.propagation_nodes.unknown_operator")).toLowerCase();
                return nameA.localeCompare(nameB);
            });
            break;
        case "name-desc":
            nodes.sort((a, b) => {
                const nameA = (a.operator_display_name || t("tools.propagation_nodes.unknown_operator")).toLowerCase();
                const nameB = (b.operator_display_name || t("tools.propagation_nodes.unknown_operator")).toLowerCase();
                return nameB.localeCompare(nameA);
            });
            break;
        case "recent":
            nodes.sort((a, b) => {
                const timeA = new Date(a.updated_at).getTime();
                const timeB = new Date(b.updated_at).getTime();
                return timeB - timeA;
            });
            break;
        case "oldest":
            nodes.sort((a, b) => {
                const timeA = new Date(a.updated_at).getTime();
                const timeB = new Date(b.updated_at).getTime();
                return timeA - timeB;
            });
            break;
        case "preferred":
        default:
            nodes.sort((a, b) => {
                const aIsPreferred =
                    config.value.lxmf_preferred_propagation_node_destination_hash === a.destination_hash;
                const bIsPreferred =
                    config.value.lxmf_preferred_propagation_node_destination_hash === b.destination_hash;
                if (aIsPreferred && !bIsPreferred) return -1;
                if (!aIsPreferred && bIsPreferred) return 1;
                if (a.is_local_node && !b.is_local_node) return -1;
                if (!a.is_local_node && b.is_local_node) return 1;
                const timeA = new Date(a.updated_at).getTime();
                const timeB = new Date(b.updated_at).getTime();
                return timeB - timeA;
            });
            break;
    }

    return nodes;
});

const totalPages = computed(() => Math.ceil(sortedAndSearchedPropagationNodes.value.length / itemsPerPage.value));

const startIndex = computed(() => (currentPage.value - 1) * itemsPerPage.value);

const endIndex = computed(() =>
    Math.min(startIndex.value + itemsPerPage.value, sortedAndSearchedPropagationNodes.value.length)
);

const paginatedNodes = computed(() => sortedAndSearchedPropagationNodes.value.slice(startIndex.value, endIndex.value));

watch(searchTerm, () => {
    currentPage.value = 1;
});

watch(sortBy, () => {
    currentPage.value = 1;
});

function onWebsocketReconnected() {
    void Promise.all([getConfig(), loadPropagationNodes()]);
}
function onConfigEvent(json) {
    config.value = json.config;
    syncManagerInputsFromConfig();
    syncManualHashDraftFromConfig();
}
async function getConfig() {
    const seq = ++configLoadSeq;
    try {
        const response = await window.api.get(apiPath("/config"));
        if (isUnmounted || seq !== configLoadSeq) {
            return;
        }
        config.value =
            response?.data?.config && typeof response.data.config === "object" ? response.data.config : config.value;
        syncManagerInputsFromConfig();
        syncManualHashDraftFromConfig();
    } catch (e) {
        if (isUnmounted || seq !== configLoadSeq) {
            return;
        }
        console.log(e);
        ToastUtils.error(t("common.save_failed"));
    }
}
async function updateConfig(configPatch) {
    try {
        const response = await window.api.patch(apiPath("/config"), configPatch);
        if (isUnmounted) {
            return false;
        }
        config.value =
            response?.data?.config && typeof response.data.config === "object" ? response.data.config : config.value;
        syncManagerInputsFromConfig();
        return true;
    } catch (e) {
        if (isUnmounted) {
            return false;
        }
        ToastUtils.error(t("common.save_failed"));
        console.log(e);
        return false;
    }
}
async function loadPropagationNodes() {
    const seq = ++nodesLoadSeq;
    try {
        const response = await lxmfApi.listPropagationNodes({
            params: {
                limit: 500,
            },
        });
        if (isUnmounted || seq !== nodesLoadSeq) {
            return;
        }
        const nodes = response?.data?.lxmf_propagation_nodes;
        propagationNodes.value = Array.isArray(nodes) ? nodes : [];
        await refreshPriorityNodePaths();
    } catch {
        if (isUnmounted || seq !== nodesLoadSeq) {
            return;
        }
        ToastUtils.error(t("tools.propagation_nodes.load_failed"));
    }
}
async function usePropagationNode(destination_hash) {
    const parsed = Utils.parseDestinationHash(destination_hash);
    if (!parsed) {
        ToastUtils.error(t("tools.propagation_nodes.invalid_hash"));
        return false;
    }
    const patch = {
        lxmf_preferred_propagation_node_destination_hash: parsed,
    };
    if (config.value.lxmf_preferred_propagation_node_auto_select) {
        patch.lxmf_preferred_propagation_node_auto_select = false;
    }
    const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
    const didUpdate = await patchFn(patch);
    if (!didUpdate) {
        return false;
    }
    manualHashDraft.value = parsed;
    ToastUtils.success(t("tools.propagation_nodes.preferred_set"));
    const pathFn = exposedSetupState?.requestPathForNode ?? requestPathForNode;
    await pathFn(parsed);
    return true;
}
function isPreferredNode(destinationHash) {
    return config.value.lxmf_preferred_propagation_node_destination_hash === destinationHash;
}
async function selectPreferredNode(destinationHash) {
    const preferredCheck = exposedSetupState?.isPreferredNode ?? isPreferredNode;
    if (preferredCheck(destinationHash)) {
        return;
    }
    const selectFn = exposedSetupState?.usePropagationNode ?? usePropagationNode;
    await selectFn(destinationHash);
}
async function stopUsingPropagationNode() {
    const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
    const didUpdate = await patchFn({
        lxmf_preferred_propagation_node_destination_hash: null,
    });
    if (!didUpdate) {
        return;
    }
    manualHashDraft.value = "";
    ToastUtils.success(t("tools.propagation_nodes.preferred_cleared"));
}
function syncManualHashDraftFromConfig() {
    const preferred = config.value.lxmf_preferred_propagation_node_destination_hash || "";
    manualHashDraft.value = preferred;
}
function onManualHashPaste(event) {
    const text = event.clipboardData?.getData("text") || "";
    const parsed = Utils.parseDestinationHash(text);
    if (!parsed) {
        return;
    }
    event.preventDefault();
    manualHashDraft.value = parsed;
}
async function pastePreferredHash() {
    const result = await readTextFromClipboard();
    if (!result.ok) {
        ToastUtils.error(t("messages.failed_read_clipboard"));
        return;
    }
    const parsed = Utils.parseDestinationHash(result.text);
    if (!parsed) {
        ToastUtils.error(t("tools.propagation_nodes.invalid_hash"));
        return;
    }
    manualHashDraft.value = parsed;
    const selectFn = exposedSetupState?.usePropagationNode ?? usePropagationNode;
    await selectFn(parsed);
}
async function copyPreferredHash() {
    const hash = config.value.lxmf_preferred_propagation_node_destination_hash;
    if (!hash) {
        return;
    }
    const ok = await copyTextToClipboard(hash);
    if (ok) {
        ToastUtils.success(t("common.copied"));
    } else {
        ToastUtils.error(t("common.failed_to_copy"));
    }
}
async function copyLocalNodeHash() {
    const hash = config.value.lxmf_local_propagation_node_address_hash;
    if (!hash) {
        return;
    }
    const ok = await copyTextToClipboard(hash);
    if (ok) {
        ToastUtils.success(t("common.copied"));
    } else {
        ToastUtils.error(t("common.failed_to_copy"));
    }
}
async function setPreferredFromDraft() {
    if (isSavingPreferred.value) {
        return;
    }
    isSavingPreferred.value = true;
    try {
        await usePropagationNode(manualHashDraft.value);
    } finally {
        isSavingPreferred.value = false;
    }
}
async function useLocalPropagationNode() {
    if (!localPropagationNode.value) return;
    const hash = localPropagationNode.value.destination_hash;
    const selectFn = exposedSetupState?.usePropagationNode ?? usePropagationNode;
    const pathFn = exposedSetupState?.requestPathForNode ?? requestPathForNode;
    await selectFn(hash);
    await pathFn(hash);
}
async function restartLocalPropagationNode() {
    try {
        await window.api.post(apiPath("/lxmf/propagation-node/restart"));
        ToastUtils.success(t("tools.propagation_nodes.local_restarted"));
        await Promise.all([getConfig(), loadPropagationNodes()]);
        await refreshPriorityNodePaths();
    } catch {
        ToastUtils.error(t("common.save_failed"));
    }
}
async function stopLocalPropagationNode() {
    try {
        await window.api.post(apiPath("/lxmf/propagation-node/stop"));
        ToastUtils.success(t("tools.propagation_nodes.local_stopped"));
        await Promise.all([getConfig(), loadPropagationNodes()]);
        await refreshPriorityNodePaths();
    } catch {
        ToastUtils.error(t("common.save_failed"));
    }
}
async function startLocalPropagationNode() {
    try {
        const didUpdate = await updateConfig({ lxmf_local_propagation_node_enabled: true });
        if (!didUpdate) {
            return;
        }
        ToastUtils.success(t("tools.propagation_nodes.local_started"));
        await Promise.all([getConfig(), loadPropagationNodes()]);
        await refreshPriorityNodePaths();
    } catch {
        ToastUtils.error(t("common.save_failed"));
    }
}
async function announceNow(showSuccessToast = true) {
    try {
        await window.api.post(apiPath("/announce"));
        if (showSuccessToast) {
            ToastUtils.success(t("tools.propagation_nodes.announce_triggered"));
        }
        await loadPropagationNodes();
        await refreshPriorityNodePaths();
    } catch {
        ToastUtils.error(t("common.save_failed"));
    }
}
async function saveLocalNodeDisplayName() {
    const nextName = (localNodeDisplayNameDraft.value || "").trim() || "Anonymous Peer";
    try {
        const didUpdate = await updateConfig({ display_name: nextName });
        if (!didUpdate) {
            return;
        }
        localNodeDisplayNameDraft.value = nextName;
        const announceFn = exposedSetupState?.announceNow ?? announceNow;
        await announceFn(false);
        ToastUtils.success(t("tools.propagation_nodes.name_saved"));
        await loadPropagationNodes();
        await refreshPriorityNodePaths();
    } catch {
        ToastUtils.error(t("common.save_failed"));
    }
}
async function resetLocalNodeDisplayName() {
    localNodeDisplayNameDraft.value = "Anonymous Peer";
    const saveFn = exposedSetupState?.saveLocalNodeDisplayName ?? saveLocalNodeDisplayName;
    await saveFn();
}
function syncManagerInputsFromConfig() {
    const displayName = (config.value.display_name || "").trim();
    localNodeDisplayNameDraft.value = displayName || "Anonymous Peer";
    const incoming = syncIncomingDeliveryFieldsFromBytes(config.value.lxmf_delivery_transfer_limit_in_bytes);
    lxmfIncomingDeliveryPreset.value = incoming.preset;
    lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
    lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
    propagationLimitInputMb.value = bytesToMb(config.value.lxmf_propagation_transfer_limit_in_bytes);
    propagationSyncLimitInputMb.value = bytesToMb(config.value.lxmf_propagation_sync_limit_in_bytes);
}
async function refreshPriorityNodePaths() {
    const hashes = new Set();
    const localHash = config.value.lxmf_local_propagation_node_address_hash;
    if (localHash) {
        hashes.add(localHash);
    }
    const preferredHash = config.value.lxmf_preferred_propagation_node_destination_hash;
    if (preferredHash) {
        hashes.add(preferredHash);
    }
    for (const hash of hashes) {
        await requestPathForNode(hash);
    }
}
async function requestPathForNode(destinationHash) {
    const hash = (destinationHash || "").trim();
    if (!hash) {
        return;
    }
    try {
        const response = await postDestinationPath(window.api, hash, {
            timeout: 4,
        });
        if (isUnmounted) {
            return;
        }
        nodePathsByHash.value = {
            ...nodePathsByHash.value,
            [hash]: response.data.path || null,
        };
    } catch {
        if (isUnmounted) {
            return;
        }
        nodePathsByHash.value = {
            ...nodePathsByHash.value,
            [hash]: null,
        };
    }
}
function nodePathFor(destinationHash) {
    const hash = (destinationHash || "").trim();
    if (!hash) {
        return null;
    }
    return nodePathsByHash.value[hash] || null;
}
function formatPathLabel(path) {
    if (!path) {
        return t("tools.propagation_nodes.no_path");
    }
    const hops = Number(path.hops);
    let hopsText = t("tools.propagation_nodes.unknown_hops");
    if (Number.isFinite(hops)) {
        hopsText =
            hops === 1 ? t("tools.propagation_nodes.hop_one") : t("tools.propagation_nodes.hop_many", { count: hops });
    }
    const iface = path.next_hop_interface || t("tools.propagation_nodes.unknown_interface");
    return t("tools.propagation_nodes.path_via", { hops: hopsText, iface });
}
function formatDestinationHash(hash) {
    return Utils.formatDestinationHash(hash);
}
async function onLxmfIncomingDeliveryPresetChange() {
    if (lxmfIncomingDeliveryPreset.value === "custom") {
        const incoming = syncIncomingDeliveryFieldsFromBytes(config.value.lxmf_delivery_transfer_limit_in_bytes);
        lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
        lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
        return;
    }
    const bytes = incomingDeliveryBytesFromPresetKey(lxmfIncomingDeliveryPreset.value);
    if (bytes == null) {
        return;
    }
    await updateConfig({
        lxmf_delivery_transfer_limit_in_bytes: bytes,
    });
}
function onLxmfIncomingDeliveryCustomChange() {
    if (lxmfIncomingDeliveryPreset.value !== "custom") {
        return;
    }
    if (saveTimeouts.deliveryLimit) clearTimeout(saveTimeouts.deliveryLimit);
    saveTimeouts.deliveryLimit = setTimeout(async () => {
        const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
        await patchFn({
            lxmf_delivery_transfer_limit_in_bytes: incomingDeliveryBytesFromCustom(
                lxmfIncomingDeliveryCustomAmount.value,
                lxmfIncomingDeliveryCustomUnit.value
            ),
        });
    }, 450);
}
function onPropagationTransferLimitChange() {
    if (saveTimeouts.propagationLimit) clearTimeout(saveTimeouts.propagationLimit);
    saveTimeouts.propagationLimit = setTimeout(async () => {
        const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
        await patchFn({
            lxmf_propagation_transfer_limit_in_bytes: mbToBytes(propagationLimitInputMb.value),
        });
    }, 450);
}
function onPropagationSyncLimitChange() {
    if (saveTimeouts.propagationSyncLimit) clearTimeout(saveTimeouts.propagationSyncLimit);
    saveTimeouts.propagationSyncLimit = setTimeout(async () => {
        const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
        await patchFn({
            lxmf_propagation_sync_limit_in_bytes: mbToBytes(propagationSyncLimitInputMb.value),
        });
    }, 450);
}
function onPropagationStampCostChange() {
    if (saveTimeouts.propagationStampCost) clearTimeout(saveTimeouts.propagationStampCost);
    saveTimeouts.propagationStampCost = setTimeout(async () => {
        let cost = Number(config.value.lxmf_propagation_node_stamp_cost);
        if (!Number.isFinite(cost) || cost < 13) {
            cost = 13;
        } else if (cost > 254) {
            cost = 254;
        }
        config.value.lxmf_propagation_node_stamp_cost = cost;
        const patchFn = exposedSetupState?.updateConfig ?? updateConfig;
        await patchFn({
            lxmf_propagation_node_stamp_cost: cost,
        });
    }, 450);
}
function formatTimeAgo(datetimeString) {
    return Utils.formatTimeAgo(datetimeString);
}
function formatSeconds(seconds) {
    if (seconds == null || Number.isNaN(Number(seconds))) return "0s";
    const total = Math.max(0, Number(seconds));
    if (total < 60) return `${Math.floor(total)}s`;
    const minutes = Math.floor(total / 60);
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
}
function formatByteSize(bytes) {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value < 0) return "0 B";
    if (value < 1000) return `${Math.round(value)} B`;
    if (value < 1000 * 1000) return `${(value / 1000).toFixed(1)} KB`;
    if (value < 1000 * 1000 * 1000) return `${(value / (1000 * 1000)).toFixed(2)} MB`;
    return `${(value / (1000 * 1000 * 1000)).toFixed(2)} GB`;
}
function formatStorageUsage(stats) {
    if (!stats || typeof stats !== "object") {
        return "0 B";
    }
    const used = formatByteSize(stats.messagestore_bytes);
    const limitValue = Number(stats.messagestore_limit_bytes);
    if (!Number.isFinite(limitValue) || limitValue <= 0) {
        return used;
    }
    return `${used} / ${formatByteSize(limitValue)}`;
}

onBeforeUnmount(() => {
    isUnmounted = true;
    configLoadSeq += 1;
    nodesLoadSeq += 1;
    offWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    for (const timeoutKey of Object.keys(saveTimeouts)) {
        if (saveTimeouts[timeoutKey]) {
            clearTimeout(saveTimeouts[timeoutKey]);
        }
    }
});

function onIdentitySwitched() {
    for (const timeoutKey of Object.keys(saveTimeouts)) {
        if (saveTimeouts[timeoutKey]) {
            clearTimeout(saveTimeouts[timeoutKey]);
            saveTimeouts[timeoutKey] = null;
        }
    }
    configLoadSeq += 1;
    nodesLoadSeq += 1;
    void getConfig();
    void loadPropagationNodes();
}

onMounted(() => {
    isUnmounted = false;
    exposedSetupState = getCurrentInstance()?.setupState ?? null;
    onWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);

    if (window.matchMedia && window.matchMedia("(max-width: 640px)").matches) {
        isLocalManagerCollapsed.value = true;
    }
    getConfig();
    loadPropagationNodes();
});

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
