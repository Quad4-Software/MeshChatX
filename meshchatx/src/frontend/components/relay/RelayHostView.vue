<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- host view -->
    <div v-show="session.view === 'host'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <RelayHostModerationPage
            v-if="session.hostModeration.hub"
            :hub="session.hostModerationHub"
            :initial-tab="session.hostModeration.tab"
            :room-filter="session.hostModeration.room"
            @back="session.closeHostModeration"
            @refresh="session.fetchServers"
        />
        <div v-else class="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4">
            <div class="mx-auto w-full max-w-3xl space-y-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 class="text-lg font-semibold">{{ $t("relay_chat.host_title") }}</h2>
                        <p class="text-sm text-sem-fg-muted">{{ $t("relay_chat.host_subtitle") }}</p>
                    </div>
                    <button type="button" :class="session.btnPrimary" @click="session.openCreateHub">
                        <MaterialDesignIcon icon-name="plus" class="size-4" />
                        {{ $t("relay_chat.create_hub") }}
                    </button>
                </div>

                <div
                    v-if="session.serverHubs.length === 0"
                    class="flex flex-col items-center gap-2 rounded-xl border border-sem-border bg-sem-canvas p-8 text-center text-sm text-sem-fg-muted"
                >
                    <MaterialDesignIcon icon-name="server-network-off" class="size-10 opacity-40" />
                    {{ $t("relay_chat.no_hosted_hubs") }}
                </div>

                <div
                    v-for="hub in session.serverHubs"
                    :key="hub.id"
                    class="rounded-xl border border-sem-border bg-sem-canvas p-4 space-y-3"
                >
                    <div class="flex flex-wrap items-start justify-between gap-3">
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-2">
                                <span
                                    class="size-2 shrink-0 rounded-full"
                                    :class="hub.running ? 'bg-sem-success' : 'bg-sem-fg-muted'"
                                ></span>
                                <span class="font-semibold truncate">{{ hub.name }}</span>
                            </div>
                            <button
                                type="button"
                                class="mt-1 flex items-center gap-1.5 text-xs font-mono text-sem-fg-muted hover:text-sem-accent"
                                :title="$t('relay_chat.copy_hash')"
                                @click="session.copyHash(hub.dest_hash)"
                            >
                                <MaterialDesignIcon icon-name="content-copy" class="size-3.5" />
                                <span class="truncate">{{ session.formatHash(hub.dest_hash) }}</span>
                            </button>
                        </div>
                        <div class="flex shrink-0 items-center gap-1.5">
                            <button
                                v-if="!session.isHubAdded(hub.dest_hash)"
                                type="button"
                                :class="session.btnIcon"
                                :title="$t('relay_chat.host_join_as_client')"
                                :disabled="!hub.running || !hub.dest_hash"
                                @click="session.joinHostedAsClient(hub)"
                            >
                                <MaterialDesignIcon icon-name="login" class="size-4" />
                            </button>
                            <button
                                v-else
                                type="button"
                                :class="session.btnIcon"
                                :title="$t('relay_chat.host_leave_as_client')"
                                @click="session.leaveHostedAsClient(hub)"
                            >
                                <MaterialDesignIcon icon-name="logout" class="size-4" />
                            </button>
                            <button
                                type="button"
                                :class="session.btnIcon"
                                :title="$t('relay_chat.share_hub')"
                                @click="session.shareHubLink({ hub_hash: hub.dest_hash, name: hub.name })"
                            >
                                <MaterialDesignIcon icon-name="share-variant" class="size-4" />
                            </button>
                            <button
                                v-if="!hub.running"
                                type="button"
                                :class="[session.btnSecondary, 'px-2.5! py-1.5! text-xs!']"
                                @click="session.startServerHub(hub)"
                            >
                                <MaterialDesignIcon icon-name="play" class="size-4" />
                                {{ $t("relay_chat.host_start") }}
                            </button>
                            <button
                                v-else
                                type="button"
                                :class="[session.btnSecondary, 'px-2.5! py-1.5! text-xs!']"
                                @click="session.stopServerHub(hub)"
                            >
                                <MaterialDesignIcon icon-name="stop" class="size-4" />
                                {{ $t("relay_chat.host_stop") }}
                            </button>
                            <button
                                type="button"
                                :class="session.btnIcon"
                                :title="$t('relay_chat.host_hub_settings')"
                                @click="session.openHostHubSettings(hub)"
                            >
                                <MaterialDesignIcon icon-name="cog" class="size-4" />
                            </button>
                            <button
                                type="button"
                                :class="session.btnIcon"
                                :title="$t('relay_chat.host_announce')"
                                :disabled="!hub.running"
                                @click="session.announceServerHub(hub)"
                            >
                                <MaterialDesignIcon icon-name="bullhorn-outline" class="size-4" />
                            </button>
                            <button
                                type="button"
                                :class="session.btnDanger"
                                :title="$t('relay_chat.host_delete')"
                                @click="session.deleteServerHub(hub)"
                            >
                                <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                            </button>
                        </div>
                    </div>

                    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sem-fg-muted">
                        <span class="inline-flex items-center gap-1">
                            <MaterialDesignIcon icon-name="account-group" class="size-3.5" />
                            {{ hub.clients }} {{ $t("relay_chat.host_users") }}
                        </span>
                        <span class="inline-flex items-center gap-1">
                            <MaterialDesignIcon icon-name="pound" class="size-3.5" />
                            {{ hub.rooms.length }} {{ $t("relay_chat.host_rooms") }}
                        </span>
                        <span v-if="hub.running" class="inline-flex items-center gap-1">
                            <MaterialDesignIcon icon-name="clock-outline" class="size-3.5" />
                            {{
                                $t("relay_chat.host_moderation_uptime", {
                                    time: session.formatUptime(session.hostedHubUptimeSeconds(hub)),
                                })
                            }}
                        </span>
                    </div>

                    <button
                        type="button"
                        :class="[session.btnSecondary, 'w-full py-2! text-xs!']"
                        @click="session.openHostModeration(hub)"
                    >
                        <MaterialDesignIcon icon-name="shield-account" class="size-4" />
                        {{ $t("relay_chat.host_moderate") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { proxyRefs } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import RelayHostModerationPage from "./RelayHostModerationPage.vue";

const props = defineProps({
    session: { type: Object, required: true },
});
const session = proxyRefs(props.session);
</script>
