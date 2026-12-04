<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <transition name="slide-down">
        <div
            v-if="isOpen"
            class="fixed inset-x-0 top-0 z-200 flex items-start justify-center p-4 pt-[max(0.5rem,env(safe-area-inset-top))] pointer-events-none"
        >
            <div
                v-click-outside="close"
                class="w-full max-w-2xl bg-sem-surface dark:bg-sem-surface backdrop-blur-md rounded-2xl shadow-2xl border border-sem-border overflow-hidden flex flex-col max-h-[min(70dvh,70vh)] pointer-events-auto mt-2 sm:mt-8"
                role="dialog"
                aria-modal="true"
                :aria-label="$t('command_palette.dialog_label')"
            >
                <!-- search input -->
                <div class="relative flex items-center p-4 border-b border-sem-border">
                    <MaterialDesignIcon icon-name="magnify" class="size-6 text-sem-fg-muted mr-3" />
                    <input
                        ref="input"
                        v-model="query"
                        type="text"
                        class="w-full bg-transparent border-none focus:ring-0 text-sem-fg placeholder-gray-400 text-lg"
                        :placeholder="$t('command_palette.search_placeholder')"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-expanded="true"
                        aria-controls="command-palette-listbox"
                        :aria-activedescendant="activeDescendantId"
                        @keydown.down.prevent="moveHighlight(1)"
                        @keydown.up.prevent="moveHighlight(-1)"
                        @keydown.home.prevent="highlightedId = filteredResults[0] ? filteredResults[0].id : null"
                        @keydown.end.prevent="
                            highlightedId = filteredResults[filteredResults.length - 1]
                                ? filteredResults[filteredResults.length - 1].id
                                : null
                        "
                        @keydown.enter="executeAction"
                        @keydown.esc="close"
                    />
                    <div class="flex items-center gap-1 ml-2">
                        <kbd
                            class="px-2 py-1 text-xs font-semibold text-sem-fg-muted bg-sem-surface-muted border border-sem-border rounded-lg shadow-xs"
                            >ESC</kbd
                        >
                    </div>
                </div>

                <!-- results -->
                <div id="command-palette-listbox" class="flex-1 overflow-y-auto p-2 min-h-0" role="listbox">
                    <div v-if="filteredResults.length === 0" class="p-8 text-center text-sem-fg-muted">
                        {{ $t("command_palette.no_results", { query: query }) }}
                    </div>
                    <div v-else class="space-y-1">
                        <div v-for="(group, groupName) in groupedResults" :key="groupName" role="group">
                            <div
                                class="px-3 py-2 text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest"
                                role="presentation"
                            >
                                {{ $t(`command_palette.${groupName}`) }}
                            </div>
                            <button
                                v-for="result in group"
                                :id="`palette-item-${result.id}`"
                                :key="result.id"
                                type="button"
                                role="option"
                                :aria-selected="highlightedId === result.id"
                                class="w-full flex items-center gap-3 p-3 rounded-xl transition-all text-left group"
                                :class="[
                                    highlightedId === result.id
                                        ? 'bg-sem-surface-muted text-sem-accent'
                                        : 'hover:bg-sem-surface-muted/50 text-sem-fg-muted',
                                ]"
                                @click="executeResult(result)"
                                @mousemove="highlightedId = result.id"
                            >
                                <div
                                    class="size-10 rounded-xl flex items-center justify-center shrink-0 border transition-colors"
                                    :class="[
                                        highlightedId === result.id
                                            ? 'bg-sem-info/15 border-sem-info dark:border-sem-info'
                                            : 'bg-sem-surface-muted border-sem-border',
                                    ]"
                                >
                                    <LxmfUserIcon
                                        v-if="result.type === 'contact' || result.type === 'peer'"
                                        :custom-image="result.type === 'contact' ? result.contact.custom_image : ''"
                                        :icon-name="result.icon"
                                        :icon-foreground-colour="result.iconForeground"
                                        :icon-background-colour="result.iconBackground"
                                        icon-class="size-5"
                                    />
                                    <MaterialDesignIcon v-else :icon-name="result.icon" class="size-5" />
                                </div>
                                <div class="min-w-0 flex-1">
                                    <div class="font-bold truncate">{{ result.title }}</div>
                                    <div class="text-xs opacity-60 truncate">{{ result.description }}</div>
                                </div>
                                <MaterialDesignIcon
                                    v-if="highlightedId === result.id"
                                    icon-name="arrow-right"
                                    class="size-4 animate-in slide-in-from-left-2"
                                />
                            </button>
                        </div>
                    </div>
                </div>

                <!-- footer -->
                <div
                    class="p-3 bg-sem-surface-muted/80 dark:bg-sem-surface border-t border-sem-border flex justify-center gap-6 text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest"
                >
                    <div class="flex items-center gap-1.5">
                        <kbd class="px-1.5 py-0.5 bg-sem-surface border border-sem-border rounded-sm shadow-xs">↑↓</kbd>
                        <span>{{ $t("command_palette.footer_navigate") }}</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                        <kbd class="px-1.5 py-0.5 bg-sem-surface border border-sem-border rounded-sm shadow-xs"
                            >Enter</kbd
                        >
                        <span>{{ $t("command_palette.footer_select") }}</span>
                    </div>
                </div>
            </div>
        </div>
    </transition>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import MaterialDesignIcon from "./MaterialDesignIcon.vue";
import LxmfUserIcon from "./LxmfUserIcon.vue";

import GlobalEmitter from "../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../js/constants";
import * as announcesApi from "../js/api/announces.js";
import ToastUtils from "../js/ToastUtils";
import { listCommands } from "../js/registries/commandRegistry";
import { useTranslateUi } from "../js/localeLoader.js";

defineOptions({ name: "CommandPalette" });

const MAX_VISIBLE_RESULTS = 50;

const t = useTranslateUi();
const route = useRoute();
const router = useRouter();

const isOpen = ref(false);
const query = ref("");
const highlightedId = ref<string | null>(null);
const peers = ref<any[]>([]);
const contacts = ref<any[]>([]);
const input = ref<HTMLInputElement | null>(null);

const actions = computed(() => listCommands());
const allResults = computed(() => {
    const results: any[] = actions.value.map((action) => ({
        ...action,
        title: t(`command_palette.${action.title}`),
        description: t(`command_palette.${action.description}`),
    }));

    if (Array.isArray(peers.value)) {
        for (const peer of peers.value) {
            if (!peer || !peer.destination_hash) continue;
            results.push({
                id: `peer-${peer.destination_hash}`,
                title: peer.custom_display_name ?? peer.display_name,
                description: peer.destination_hash,
                icon: peer.lxmf_user_icon?.icon_name ?? "account",
                iconForeground: peer.lxmf_user_icon?.foreground_colour,
                iconBackground: peer.lxmf_user_icon?.background_colour,
                type: "peer",
                peer: peer,
            });
        }
    }

    if (Array.isArray(contacts.value)) {
        for (const contact of contacts.value) {
            if (!contact) continue;
            results.push({
                id: `contact-${contact.id}`,
                title: contact.name,
                description: t("app.call") + ` ${contact.remote_identity_hash}`,
                icon: "phone",
                type: "contact",
                contact: contact,
            });
        }
    }

    return results;
});
const filteredResults = computed(() => {
    let results;
    if (!query.value) {
        results = allResults.value.filter((r) => r.type === "navigation" || r.type === "action");
    } else {
        const q = query.value.toLowerCase();
        results = allResults.value.filter(
            (r) =>
                String(r.title ?? "")
                    .toLowerCase()
                    .includes(q) ||
                String(r.description ?? "")
                    .toLowerCase()
                    .includes(q)
        );
    }
    return results.slice(0, MAX_VISIBLE_RESULTS);
});
const groupedResults = computed(() => {
    const groups: Record<string, any[]> = {};
    for (const result of filteredResults.value) {
        const groupName =
            result.type === "peer" ? "group_recent" : result.type === "contact" ? "group_contacts" : "group_actions";
        if (!groups[groupName]) groups[groupName] = [];
        groups[groupName].push(result);
    }
    return groups;
});
const activeDescendantId = computed(() => (highlightedId.value ? `palette-item-${highlightedId.value}` : null));

watch(
    filteredResults,
    (newResults) => {
        if (newResults.length > 0 && (!highlightedId.value || !newResults.find((r) => r.id === highlightedId.value))) {
            highlightedId.value = newResults[0].id;
        }
    },
    { immediate: true }
);

onMounted(() => {
    GlobalEmitter.on(EMITTER_EVENTS.OPEN_COMMAND_PALETTE, open);
});

onBeforeUnmount(() => {
    GlobalEmitter.off(EMITTER_EVENTS.OPEN_COMMAND_PALETTE, open);
});

async function toggle() {
    if (isOpen.value) {
        close();
    } else {
        await open();
    }
}

async function open() {
    query.value = "";
    isOpen.value = true;
    loadPeersAndContacts();
    nextTick(() => {
        input.value?.focus();
    });
}

function close() {
    isOpen.value = false;
}

async function loadPeersAndContacts() {
    try {
        const peerResponse = await announcesApi.listAnnounces({
            params: { aspect: "lxmf.delivery", limit: 20 },
        });
        peers.value = peerResponse.data.announces;

        const contactResponse = await window.api.get(apiPath("/telephone/contacts"), {
            params: { limit: 100 },
        });
        contacts.value =
            contactResponse.data?.contacts ?? (Array.isArray(contactResponse.data) ? contactResponse.data : []);
    } catch (e) {
        console.error("Failed to load command palette data:", e);
    }
}

function moveHighlight(step) {
    if (filteredResults.value.length === 0) return;
    const index = filteredResults.value.findIndex((r) => r.id === highlightedId.value);
    let nextIndex = index + step;
    if (nextIndex < 0) nextIndex = filteredResults.value.length - 1;
    if (nextIndex >= filteredResults.value.length) nextIndex = 0;
    highlightedId.value = filteredResults.value[nextIndex].id;
}

function executeAction() {
    const result = filteredResults.value.find((r) => r.id === highlightedId.value);
    if (result) {
        void executeResult(result);
    }
}

async function executeResult(result) {
    close();
    if (result.type === "navigation") {
        router.push(result.route);
    } else if (result.type === "peer") {
        router.push({ name: "messages", params: { destinationHash: result.peer.destination_hash } });
    } else if (result.type === "contact") {
        dialContact(result.contact.remote_identity_hash);
    } else if (result.type === "action") {
        if (result.action === "sync") {
            GlobalEmitter.emit(EMITTER_EVENTS.SYNC_PROPAGATION_NODE);
        } else if (result.action === "compose") {
            try {
                await router.push({ name: "messages" });
            } catch {
                // already on messages, or navigation aborted
            }
            GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE);
        } else if (result.action === "show-tutorial") {
            GlobalEmitter.emit(EMITTER_EVENTS.SHOW_TUTORIAL);
        } else if (result.action === "show-changelog") {
            GlobalEmitter.emit(EMITTER_EVENTS.SHOW_CHANGELOG);
        } else if (result.action === "toggle-sidebar") {
            GlobalEmitter.emit(EMITTER_EVENTS.KEYBOARD_SHORTCUT, "toggle_sidebar");
        }
    }
}

async function dialContact(hash) {
    try {
        await window.api.post(apiPath(`/telephone/call/${hash}`));
        if (route.name !== "call") {
            router.push({ name: "call" });
        }
    } catch (e: any) {
        ToastUtils.error(e.response?.data?.message || "Failed to initiate call");
    }
}

defineExpose({
    isOpen,
    query,
    highlightedId,
    peers,
    contacts,
    activeDescendantId,
    actions,
    allResults,
    filteredResults,
    groupedResults,
    toggle,
    open,
    close,
    loadPeersAndContacts,
    moveHighlight,
    executeAction,
    executeResult,
    dialContact,
});
</script>

<style scoped>
.slide-down-enter-active,
.slide-down-leave-active {
    transition: all 0.3s cubic-bezier(0.16, 1, 0.3, 1);
}

.slide-down-enter-from,
.slide-down-leave-to {
    opacity: 0;
    transform: translateY(-20px) scale(0.98);
}

kbd {
    font-family: inherit;
}
</style>
