<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 min-w-0 h-full bg-sem-canvas text-sem-fg">
        <div
            v-if="!relayPage.rrcEnabled"
            class="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sem-fg-muted"
        >
            <MaterialDesignIcon icon-name="forum-off-outline" class="size-12 opacity-40" />
            <p class="max-w-md text-sm">{{ $t("relay_chat.disabled_message") }}</p>
        </div>

        <template v-else>
            <!-- view tabs -->
            <div
                v-if="!relayPage.isPopoutMode"
                class="flex items-stretch h-9 shrink-0 border-b border-sem-border bg-sem-surface-muted overflow-x-auto"
                role="tablist"
            >
                <button
                    v-for="(tab, tabIndex) in relayPage.orderedTabs"
                    :key="tab.id"
                    type="button"
                    role="tab"
                    :aria-selected="relayPage.view === tab.id"
                    :aria-label="ICON_ONLY_TAB_IDS.has(tab.id) ? $t(tab.label) : undefined"
                    :title="ICON_ONLY_TAB_IDS.has(tab.id) ? $t(tab.label) : undefined"
                    draggable="true"
                    class="inline-flex items-center gap-1.5 px-2 sm:px-4 border-r border-sem-border text-sm transition-colors shrink-0"
                    :class="[
                        relayPage.view === tab.id
                            ? 'bg-sem-canvas text-sem-fg font-medium'
                            : 'text-sem-fg-muted hover:bg-sem-surface/80 dark:hover:bg-sem-surface/30',
                        relayPage.dragTabIndex === tabIndex ? 'opacity-50' : '',
                        relayPage.dragOverTabIndex === tabIndex && relayPage.dragTabIndex !== tabIndex
                            ? 'border-l-2 border-sem-accent'
                            : '',
                    ]"
                    @click="relayPage.selectView(tab.id)"
                    @dragstart="relayPage.onTabDragStart(tabIndex, $event)"
                    @dragover.prevent="relayPage.onTabDragOver(tabIndex)"
                    @drop.prevent="relayPage.onTabDrop(tabIndex)"
                    @dragend="relayPage.onTabDragEnd"
                >
                    <MaterialDesignIcon :icon-name="tab.icon" class="size-4 shrink-0 opacity-70" />
                    <span :class="{ 'hidden md:inline': ICON_ONLY_TAB_IDS.has(tab.id) }">{{ $t(tab.label) }}</span>
                </button>
            </div>

            <!-- connect view -->
            <div v-show="relayPage.view === 'chat'" class="flex flex-1 min-w-0 overflow-hidden">
                <RelayHubSidebar
                    v-if="!relayPage.isPopoutMode"
                    v-model:relay-sidebar-collapsed="relayPage.relaySidebarCollapsed"
                    v-model:drag-hub-index="relayPage.dragHubIndex"
                    :session="relayPageApi"
                />
                <RelayConversationPane
                    ref="relayConversationPaneRef"
                    v-model:composer="relayPage.composer"
                    v-model:members-search="relayPage.membersSearch"
                    v-model:message-search="relayPage.messageSearch"
                    v-model:translate-target-modal-value="relayPage.translateTargetModalValue"
                    v-model:show-members="relayPage.showMembers"
                    v-model:show-search="relayPage.showSearch"
                    v-model:reply-target="relayPage.replyTarget"
                    :session="relayPageApi"
                />
            </div>

            <!-- discovery view -->
            <RelayDiscoveryView
                v-show="relayPage.view === 'discovery'"
                v-model:discovery-search="relayPage.discoverySearch"
                class="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4"
                :session="relayPageApi"
            />

            <RelayHostView v-show="relayPage.view === 'host'" :session="relayPageApi" />
            <!-- bots view -->
            <div v-show="relayPage.view === 'bots'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
                <RelayBotsPage v-if="relayPage.view === 'bots'" :known-hubs="relayPage.botsKnownHubs" />
            </div>

            <!-- search view -->
            <div v-show="relayPage.view === 'search'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
                <RelaySearchPage v-if="relayPage.view === 'search'" @open-room="relayPage.openSearchResult" />
            </div>

            <RelayHubDialogs
                v-model:show-create-hub="relayPage.showCreateHub"
                v-model:show-host-hub-settings="relayPage.showHostHubSettings"
                v-model:show-add-hub="relayPage.showAddHub"
                v-model:show-settings="relayPage.showSettings"
                v-model:show-chat-prefs="relayPage.showChatPrefs"
                v-model:add-hub-advanced-open="relayPage.addHubAdvancedOpen"
                v-model:create-hub-form="relayPage.createHubForm"
                v-model:host-hub-settings-form="relayPage.hostHubSettingsForm"
                v-model:add-hub-form="relayPage.addHubForm"
                v-model:settings-form="relayPage.settingsForm"
                v-model:highlight-word-draft="relayPage.highlightWordDraft"
                :session="relayDialogSession"
            />
            <MdiIconPickerModal
                :open="relayPage.showIconPicker"
                :selected-icon="relayPage.settingsForm.hub_icon"
                :preview-icon-class="relayPage.settingsHubStatusIconClass"
                @close="relayPage.showIconPicker = false"
                @select="relayPage.onHubIconPicked"
            />

            <RelayPageOverlays
                v-model:translate-target-modal-value="relayPage.translateTargetModalValue"
                v-model:relay-translate-auto="relayPage.relayTranslateAuto"
                :session="relayPageApi"
            />
        </template>
    </div>
</template>

<script setup>
import { proxyRefs } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import MdiIconPickerModal from "../MdiIconPickerModal.vue";
import RelayBotsPage from "./RelayBotsPage.vue";
import RelaySearchPage from "./RelaySearchPage.vue";
import RelayHubSidebar from "./RelayHubSidebar.vue";
import RelayConversationPane from "./RelayConversationPane.vue";
import RelayHostView from "./RelayHostView.vue";
import RelayDiscoveryView from "./RelayDiscoveryView.vue";
import RelayHubDialogs from "./RelayHubDialogs.vue";
import RelayPageOverlays from "./RelayPageOverlays.vue";

import { buildRelayChatPageExpose } from "./relayChatPageExpose.js";
import { relayChatInternal } from "./relayChatExposedBridge.js";
import {
    ICON_ONLY_TAB_IDS,
    RELAY_HOST_MODAL_OVERLAY,
    RELAY_HOST_MODAL_PANEL_COMPACT,
} from "./relayChatPageConstants.js";

import { useRelayChatPage } from "./useRelayChatPage.js";

defineOptions({ name: "RelayChatPage" });
const props = defineProps({
    hubHash: { type: String, default: null },
    room: { type: String, default: null },
});

const relayPageApi = useRelayChatPage(props);
const relayPage = proxyRefs(relayPageApi);
const { relayConversationPaneRef } = relayPageApi;
const relayDialogSession = {
    ...relayPageApi,
    RELAY_HOST_MODAL_OVERLAY,
    RELAY_HOST_MODAL_PANEL_COMPACT,
};

defineExpose({
    ...buildRelayChatPageExpose(relayPageApi.__relayBindings, {
        RELAY_HOST_MODAL_OVERLAY,
        RELAY_HOST_MODAL_PANEL_COMPACT,
        ...relayPageApi,
    }),
    get _suppressRelayLayoutPersist() {
        return relayChatInternal._suppressRelayLayoutPersist;
    },
});
</script>
