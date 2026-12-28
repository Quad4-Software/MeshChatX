<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="mx-auto w-full max-w-3xl space-y-3">
        <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
                <h2 class="text-lg font-semibold">{{ $t("relay_chat.discovery_title") }}</h2>
                <p class="text-sm text-sem-fg-muted">{{ $t("relay_chat.discovery_subtitle") }}</p>
            </div>
            <button
                type="button"
                :class="session.btnSecondary"
                :disabled="session.discoveryLoading"
                @click="session.refreshDiscovered"
            >
                <MaterialDesignIcon
                    icon-name="refresh"
                    class="size-4"
                    :class="{ 'animate-spin': session.discoveryLoading }"
                />
                {{ $t("relay_chat.refresh") }}
            </button>
        </div>

        <SearchInput
            v-model="discoverySearch"
            :placeholder="$t('relay_chat.discovery_search', { count: session.discovered.length })"
            @input="session.onDiscoverySearch"
        />

        <div
            v-if="session.discovered.length === 0"
            class="flex flex-col items-center gap-2 rounded-xl border border-sem-border bg-sem-canvas p-8 text-center text-sm text-sem-fg-muted"
        >
            <MaterialDesignIcon icon-name="radar" class="size-10 opacity-40" />
            {{ $t("relay_chat.discovery_empty") }}
        </div>

        <div class="space-y-2">
            <div
                v-for="node in session.discovered"
                :key="node.destination_hash"
                class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sem-border bg-sem-canvas p-4 transition-colors hover:border-sem-border-strong"
            >
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                        <MaterialDesignIcon icon-name="forum-outline" class="size-4 shrink-0 text-sem-accent" />
                        <span class="truncate font-semibold">{{ session.nodeName(node) }}</span>
                    </div>
                    <button
                        type="button"
                        class="mt-1 flex items-center gap-1.5 font-mono text-xs text-sem-fg-muted hover:text-sem-accent"
                        :title="$t('relay_chat.copy_hash')"
                        @click="session.copyHash(node.destination_hash)"
                    >
                        <MaterialDesignIcon icon-name="content-copy" class="size-3.5" />
                        <span class="truncate">{{ session.formatHash(node.destination_hash) }}</span>
                    </button>
                    <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-sem-fg-muted">
                        <span class="inline-flex items-center gap-1">
                            <MaterialDesignIcon icon-name="clock-outline" class="size-3.5" />
                            {{ $t("relay_chat.announced_ago", { time: session.timeAgo(node.updated_at) }) }}
                        </span>
                        <span v-if="node.hops != null" class="inline-flex items-center gap-1">
                            <MaterialDesignIcon icon-name="transit-connection-variant" class="size-3.5" />
                            {{ $t("relay_chat.hops_away", { count: node.hops }) }}
                        </span>
                    </div>
                </div>
                <button
                    v-if="session.isHubAdded(node.destination_hash)"
                    type="button"
                    :class="session.btnSecondary"
                    @click="session.openDiscovered(node)"
                >
                    <MaterialDesignIcon icon-name="open-in-app" class="size-4" />
                    {{ $t("relay_chat.discovery_open") }}
                </button>
                <button v-else type="button" :class="session.btnPrimary" @click="session.addFromDiscovery(node)">
                    <MaterialDesignIcon icon-name="plus" class="size-4" />
                    {{ $t("relay_chat.discovery_add") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { proxyRefs } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";

const discoverySearch = defineModel("discoverySearch", {
    default: "",
    validator: (value) => value == null || typeof value === "string",
});

const props = defineProps({
    session: { type: Object, required: true },
});
const session = proxyRefs(props.session);
</script>
