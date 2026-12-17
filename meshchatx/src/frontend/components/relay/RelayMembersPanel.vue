<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- members panel -->
    <div
        v-show="showMembers && selectedRoom"
        class="absolute inset-y-0 right-0 z-40 flex w-72 max-w-[min(18rem,100%)] min-h-0 flex-col border-l border-sem-border bg-sem-canvas shadow-xl md:static md:z-auto md:max-w-none md:w-72 md:shadow-none"
    >
        <div class="flex shrink-0 items-center justify-between gap-2 border-b border-sem-border px-3 py-2.5">
            <div class="flex items-center gap-1.5 font-semibold">
                <MaterialDesignIcon icon-name="account-group" class="size-4 text-sem-accent" />
                {{ $t("relay_chat.members_title") }}
            </div>
            <button
                type="button"
                class="rounded-lg p-1 text-sem-fg-muted hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30"
                :title="$t('relay_chat.hide_members')"
                @click="$emit('update:showMembers', false)"
            >
                <MaterialDesignIcon icon-name="close" class="size-4" />
            </button>
        </div>
        <div class="shrink-0 border-b border-sem-border p-2">
            <SearchInput
                v-model="membersSearch"
                compact
                type="search"
                :placeholder="$t('relay_chat.members_search_placeholder')"
            />
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto custom-scrollbar">
            <div>
                <div
                    class="sticky top-0 z-10 border-b border-sem-border/50 bg-sem-canvas/95 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-sem-fg-muted backdrop-blur"
                >
                    {{ $t("relay_chat.members_online") }} ({{ filteredOnlineMembers.length }})
                </div>
                <ul class="p-1.5">
                    <li
                        v-for="m in filteredOnlineMembers"
                        :key="m.hash"
                        class="group/member flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30"
                        :title="m.hash"
                        @click="insertMention(m.name)"
                        @contextmenu="onMemberContextMenu($event, m)"
                    >
                        <span
                            class="relative flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold uppercase"
                            :style="memberAvatarStyle(m.hash)"
                        >
                            {{ memberInitial(m.name) }}
                            <span
                                class="absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full border-2 border-sem-canvas bg-sem-success"
                            ></span>
                        </span>
                        <span
                            class="min-w-0 flex-1 truncate text-sm font-medium"
                            :style="{ color: colorForHash(m.hash) }"
                            >{{ m.name }}</span
                        >
                        <span class="flex items-center gap-1 shrink-0">
                            <MaterialDesignIcon
                                v-if="memberDmLoadingHash === m.hash"
                                icon-name="loading"
                                class="size-3.5 animate-spin text-sem-accent"
                            />
                            <button
                                v-else
                                type="button"
                                class="flex items-center rounded p-0.5 text-sem-fg-muted opacity-0 transition-opacity hover:text-sem-accent focus-ring-sem group-hover/member:opacity-70 max-sm:opacity-60"
                                :title="$t('relay_chat.dm_member')"
                                @click.stop="openMemberDm(m)"
                            >
                                <MaterialDesignIcon icon-name="message-text-outline" class="size-3.5" />
                            </button>
                            <MaterialDesignIcon
                                icon-name="at"
                                class="size-3.5 text-sem-fg-muted opacity-0 transition-opacity group-hover/member:opacity-70"
                            />
                        </span>
                    </li>
                </ul>
            </div>
            <div v-if="filteredOfflineMembers.length > 0">
                <div
                    class="sticky top-0 z-10 border-b border-sem-border/50 bg-sem-canvas/95 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-sem-fg-muted backdrop-blur"
                >
                    {{ $t("relay_chat.members_offline") }} ({{ filteredOfflineMembers.length }})
                </div>
                <ul class="p-1.5">
                    <li
                        v-for="m in filteredOfflineMembers"
                        :key="m.hash"
                        class="group/member flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 opacity-60 transition-all hover:bg-sem-surface/60 hover:opacity-100 dark:hover:bg-sem-surface/30"
                        :title="m.hash"
                        @click="insertMention(m.name)"
                        @contextmenu="onMemberContextMenu($event, m)"
                    >
                        <span
                            class="flex size-7 shrink-0 items-center justify-center rounded-full bg-sem-surface-muted text-[11px] font-bold uppercase text-sem-fg-muted"
                        >
                            {{ memberInitial(m.name) }}
                        </span>
                        <span class="min-w-0 flex-1 truncate text-sm">{{ m.name }}</span>
                        <span class="flex items-center gap-1 shrink-0">
                            <MaterialDesignIcon
                                v-if="memberDmLoadingHash === m.hash"
                                icon-name="loading"
                                class="size-3.5 animate-spin text-sem-accent"
                            />
                            <button
                                v-else
                                type="button"
                                class="flex items-center rounded p-0.5 text-sem-fg-muted opacity-0 transition-opacity hover:text-sem-accent focus-ring-sem group-hover/member:opacity-70 max-sm:opacity-60"
                                :title="$t('relay_chat.dm_member')"
                                @click.stop="openMemberDm(m)"
                            >
                                <MaterialDesignIcon icon-name="message-text-outline" class="size-3.5" />
                            </button>
                            <MaterialDesignIcon
                                icon-name="at"
                                class="size-3.5 text-sem-fg-muted opacity-0 transition-opacity group-hover/member:opacity-70"
                            />
                        </span>
                    </li>
                </ul>
            </div>
            <div
                v-if="membersSearch.trim() && filteredOnlineMembers.length === 0 && filteredOfflineMembers.length === 0"
                class="px-2 py-4 text-center text-xs text-sem-fg-muted"
            >
                {{ $t("relay_chat.members_search_no_results") }}
            </div>
            <div
                v-else-if="onlineMembers.length === 0 && offlineMembers.length === 0"
                class="px-2 py-4 text-center text-xs text-sem-fg-muted"
            >
                {{ $t("relay_chat.no_members") }}
            </div>
        </div>
    </div>
    <div
        v-if="showMembers && selectedRoom"
        class="absolute inset-0 z-30 bg-black/40 md:hidden"
        @click="$emit('update:showMembers', false)"
    ></div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";

const showMembers = defineModel("showMembers", { type: Boolean, default: false });
const membersSearch = defineModel("membersSearch", { type: String, default: "" });

defineProps({
    selectedRoom: { type: String, default: null },
    filteredOnlineMembers: { type: Array, required: true },
    filteredOfflineMembers: { type: Array, required: true },
    onlineMembers: { type: Array, required: true },
    offlineMembers: { type: Array, required: true },
    memberDmLoadingHash: { type: [String, null], default: null },
    insertMention: { type: Function, required: true },
    onMemberContextMenu: { type: Function, required: true },
    memberAvatarStyle: { type: Function, required: true },
    memberInitial: { type: Function, required: true },
    colorForHash: { type: Function, required: true },
    openMemberDm: { type: Function, required: true },
});

defineEmits(["update:showMembers"]);
</script>
