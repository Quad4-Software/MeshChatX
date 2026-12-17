<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Smart Crawler -->
    <section v-show="showSection('crawler')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Discovery</div>
                <h2>Smart Crawler</h2>
                <p>
                    Opt-in NomadNet indexer. Listens for announces, prefers nearby low-hop nodes, fetches at most one
                    page per node per day, stays within a small hop and RTT budget, and only walks a couple of levels
                    from the front page (hard cap 20 pages per node). Nodes can opt out forever with a
                    <code class="text-xs"># nocrawl</code> line on their index page, or from the Archives viewer.
                </p>
            </div>
        </header>
        <div class="settings-section__body space-y-4">
            <label class="setting-toggle">
                <Toggle
                    id="crawler-enabled"
                    v-model="config.crawler_enabled"
                    @update:model-value="onCrawlerEnabledChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">Enable Crawler</span>
                    <span class="setting-toggle__description"
                        >Off by default. When on, archives announced Nomad nodes under the limits below.</span
                    >
                </span>
            </label>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">Max hops</div>
                    <input
                        v-model.number="config.crawler_max_hops"
                        type="number"
                        min="1"
                        max="16"
                        class="input-field"
                        @input="onCrawlerConfigChange"
                    />
                    <div class="text-xs text-sem-fg-muted">Skip nodes farther than this path length (default 4).</div>
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">Max link RTT (ms)</div>
                    <input
                        v-model.number="config.crawler_max_rtt_ms"
                        type="number"
                        min="100"
                        max="60000"
                        class="input-field"
                        @input="onCrawlerConfigChange"
                    />
                    <div class="text-xs text-sem-fg-muted">
                        Do not index nodes whose link RTT is above this (default 2500).
                    </div>
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">Max depth</div>
                    <input
                        v-model.number="config.crawler_max_depth"
                        type="number"
                        min="0"
                        max="2"
                        class="input-field"
                        @input="onCrawlerConfigChange"
                    />
                    <div class="text-xs text-sem-fg-muted">
                        0 is front page only. 2 is front page plus two levels down.
                    </div>
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">Max pages per node</div>
                    <input
                        v-model.number="config.crawler_max_pages_per_node"
                        type="number"
                        min="1"
                        max="20"
                        class="input-field"
                        @input="onCrawlerConfigChange"
                    />
                    <div class="text-xs text-sem-fg-muted">Hard cap on indexed paths per destination (default 20).</div>
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">Requests per day per node</div>
                    <input
                        v-model.number="config.crawler_requests_per_day_per_node"
                        type="number"
                        min="1"
                        max="3"
                        class="input-field"
                        @input="onCrawlerConfigChange"
                    />
                    <div class="text-xs text-sem-fg-muted">
                        Default 1. Keeps scrape load trivial on constrained links.
                    </div>
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">Homepage refresh (days)</div>
                    <input
                        v-model.number="config.crawler_refresh_days"
                        type="number"
                        min="1"
                        max="365"
                        class="input-field"
                        @input="onCrawlerConfigChange"
                    />
                    <div class="text-xs text-sem-fg-muted">
                        Re-queue a completed homepage after this many days (default 30).
                    </div>
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">Max Retries</div>
                    <input
                        v-model.number="config.crawler_max_retries"
                        type="number"
                        min="1"
                        max="10"
                        class="input-field"
                        @input="onCrawlerConfigChange"
                    />
                    <div class="text-xs text-sem-fg-muted">Attempts before giving up.</div>
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">Retry Delay (seconds)</div>
                    <input
                        v-model.number="config.crawler_retry_delay_seconds"
                        type="number"
                        min="60"
                        class="input-field"
                        @input="onCrawlerConfigChange"
                    />
                    <div class="text-xs text-sem-fg-muted">Wait time between attempts.</div>
                </div>
            </div>

            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">Max Concurrent Crawls</div>
                <input
                    v-model.number="config.crawler_max_concurrent"
                    type="number"
                    min="1"
                    max="2"
                    class="input-field"
                    @input="onCrawlerConfigChange"
                />
                <div class="text-xs text-sem-fg-muted">Capped at 2. Prefer 1 on LoRa-class links.</div>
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
    onCrawlerEnabledChange: {
        type: Function,
        required: true,
    },
    onCrawlerConfigChange: {
        type: Function,
        required: true,
    },
});
</script>
