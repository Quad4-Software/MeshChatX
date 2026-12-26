<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 min-w-0 h-full bg-sem-canvas text-sem-fg">
        <div
            v-if="!rrcEnabled"
            class="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center text-sem-fg-muted"
        >
            <MaterialDesignIcon icon-name="forum-off-outline" class="size-12 opacity-40" />
            <p class="max-w-md text-sm">{{ $t("relay_chat.disabled_message") }}</p>
        </div>

        <template v-else>
            <!-- view tabs -->
            <div
                v-if="!isPopoutMode"
                class="flex items-stretch h-9 shrink-0 border-b border-sem-border bg-sem-surface-muted overflow-x-auto"
                role="tablist"
            >
                <button
                    v-for="(tab, tabIndex) in orderedTabs"
                    :key="tab.id"
                    type="button"
                    role="tab"
                    :aria-selected="view === tab.id"
                    :aria-label="ICON_ONLY_TAB_IDS.has(tab.id) ? $t(tab.label) : undefined"
                    :title="ICON_ONLY_TAB_IDS.has(tab.id) ? $t(tab.label) : undefined"
                    draggable="true"
                    class="inline-flex items-center gap-1.5 px-2 sm:px-4 border-r border-sem-border text-sm transition-colors shrink-0"
                    :class="[
                        view === tab.id
                            ? 'bg-sem-canvas text-sem-fg font-medium'
                            : 'text-sem-fg-muted hover:bg-sem-surface/80 dark:hover:bg-sem-surface/30',
                        dragTabIndex === tabIndex ? 'opacity-50' : '',
                        dragOverTabIndex === tabIndex && dragTabIndex !== tabIndex
                            ? 'border-l-2 border-sem-accent'
                            : '',
                    ]"
                    @click="selectView(tab.id)"
                    @dragstart="onTabDragStart(tabIndex, $event)"
                    @dragover.prevent="onTabDragOver(tabIndex)"
                    @drop.prevent="onTabDrop(tabIndex)"
                    @dragend="onTabDragEnd"
                >
                    <MaterialDesignIcon :icon-name="tab.icon" class="size-4 shrink-0 opacity-70" />
                    <span :class="{ 'hidden md:inline': ICON_ONLY_TAB_IDS.has(tab.id) }">{{ $t(tab.label) }}</span>
                </button>
            </div>

            <!-- connect view -->
            <div v-show="view === 'chat'" class="flex flex-1 min-w-0 overflow-hidden">
                <RelayHubSidebar
                    v-if="!isPopoutMode"
                    v-model:relay-sidebar-collapsed="relaySidebarCollapsed"
                    v-model:drag-hub-index="dragHubIndex"
                    :is-popout-mode="isPopoutMode"
                    :selected-room="selectedRoom"
                    :effective-sidebar-collapsed="effectiveSidebarCollapsed"
                    :relay-sidebar-width-px="relaySidebarWidthPx"
                    :sm-up="smUp"
                    :relay-sidebar-dragging="relaySidebarDragging"
                    :show-unread-badges="showUnreadBadges"
                    :hubs="hubs"
                    :selected-hub-hash="selectedHubHash"
                    :drag-room-hub-hash="dragRoomHubHash"
                    :drag-room-index="dragRoomIndex"
                    :btn-icon-sm="btnIconSm"
                    :btn-danger-sm="btnDangerSm"
                    :on-sidebar-resize-start="onSidebarResizeStart"
                    :open-add-hub="openAddHub"
                    :hub-display-name="hubDisplayName"
                    :on-collapsed-hub-click="onCollapsedHubClick"
                    :hub-icon-name="hubIconName"
                    :status-icon-color="statusIconColor"
                    :hub-total-unread="hubTotalUnread"
                    :format-unread-badge="formatUnreadBadge"
                    :open-sidebar-context-menu="openSidebarContextMenu"
                    :on-hub-drag-start="onHubDragStart"
                    :on-hub-drag-over="onHubDragOver"
                    :on-hub-drop="onHubDrop"
                    :toggle-hub="toggleHub"
                    :is-expanded="isExpanded"
                    :has-capability="hasCapability"
                    :status-text-color="statusTextColor"
                    :status-label="statusLabel"
                    :copy-hash="copyHash"
                    :format-hash="formatHash"
                    :connect-hub="connectHub"
                    :disconnect-hub="disconnectHub"
                    :open-settings="openSettings"
                    :remove-hub="removeHub"
                    :ordered-rooms-for="orderedRoomsFor"
                    :on-room-drag-start="onRoomDragStart"
                    :on-room-drag-over="onRoomDragOver"
                    :on-room-drop="onRoomDrop"
                    :on-room-drag-end="onRoomDragEnd"
                    :select-room="selectRoom"
                    :room-unread-count="roomUnreadCount"
                    :available-rooms-for="availableRoomsFor"
                    :toggle-available-rooms="toggleAvailableRooms"
                    :is-available-rooms-expanded="isAvailableRoomsExpanded"
                    :is-refreshing-available-rooms="isRefreshingAvailableRooms"
                    :refresh-available-rooms="refreshAvailableRooms"
                    :join-available-room="joinAvailableRoom"
                    :join-room="joinRoom"
                    :join-room-form="joinRoomForm"
                />
                <RelayConversationPane
                    ref="relayConversationPaneRef"
                    v-model:composer="composer"
                    v-model:members-search="membersSearch"
                    v-model:message-search="messageSearch"
                    v-model:translate-target-modal-value="translateTargetModalValue"
                    v-model:show-members="showMembers"
                    v-model:show-search="showSearch"
                    v-model:reply-target="replyTarget"
                    :selected-room="selectedRoom"
                    :selected-hub="selectedHub"
                    :hub-display-name="hubDisplayName"
                    :on-back-from-room="onBackFromRoom"
                    :online-members="onlineMembers"
                    :offline-members="offlineMembers"
                    :btn-icon="btnIcon"
                    :btn-danger="btnDanger"
                    :btn-primary="btnPrimary"
                    :sm-up="smUp"
                    :popout-channel="popoutChannel"
                    :clear-messages="clearMessages"
                    :leave-room="leaveRoom"
                    :open-chat-prefs="openChatPrefs"
                    :on-messages-scroll="onMessagesScroll"
                    :is-loading-previous="isLoadingPrevious"
                    :has-more-previous="hasMorePrevious"
                    :load-previous-messages="loadPreviousMessages"
                    :message-timeline="messageTimeline"
                    :use-virtual-message-list="useVirtualMessageList"
                    :composer-content-pad="composerContentPad"
                    :timeline-entry-key="timelineEntryKey"
                    :relay-chat-page-self="relayChatPageSelf"
                    :get-messages-scroll-element="getMessagesScrollElement"
                    :relay-at-bottom="relayAtBottom"
                    :scroll-fab-bottom="scrollFabBottom"
                    :scroll-to-bottom="scrollToBottom"
                    :new-messages-below="newMessagesBelow"
                    :composer-chrome-style="composerChromeStyle"
                    :translate-target-bar-open="translateTargetBarOpen"
                    :translate-target-modal-context="translateTargetModalContext"
                    :translate-target-select-options="translateTargetSelectOptions"
                    :is-translate-target-modal-working="isTranslateTargetModalWorking"
                    :confirm-relay-translate="confirmRelayTranslate"
                    :close-relay-translate-bar="closeRelayTranslateBar"
                    :send-message="sendMessage"
                    :on-composer-keydown="onComposerKeydown"
                    :is-translating-composer="isTranslatingComposer"
                    :translation-packs="translationPacks"
                    :toggle-relay-compose-translate="toggleRelayComposeTranslate"
                    :sending="sending"
                    :filtered-online-members="filteredOnlineMembers"
                    :filtered-offline-members="filteredOfflineMembers"
                    :member-dm-loading-hash="memberDmLoadingHash"
                    :insert-mention="insertMention"
                    :on-member-context-menu="onMemberContextMenu"
                    :open-member-dm="openMemberDm"
                    :member-avatar-style="memberAvatarStyle"
                    :member-initial="memberInitial"
                    :color-for-hash="colorForHash"
                    :search-results="searchResults"
                    :message-key="messageKey"
                    :display-name="displayName"
                    :name-style="nameStyle"
                    :format-time="formatTime"
                    :scroll-to-message="scrollToMessage"
                />
            </div>

            <!-- discovery view -->
            <RelayDiscoveryView
                v-show="view === 'discovery'"
                class="flex-1 overflow-y-auto custom-scrollbar p-3 sm:p-4"
                v-model:discovery-search="discoverySearch"
                :btn-secondary="btnSecondary"
                :btn-primary="btnPrimary"
                :discovery-loading="discoveryLoading"
                :discovered="discovered"
                :refresh-discovered="refreshDiscovered"
                :on-discovery-search="onDiscoverySearch"
                :node-name="nodeName"
                :copy-hash="copyHash"
                :format-hash="formatHash"
                :time-ago="timeAgo"
                :is-hub-added="isHubAdded"
                :open-discovered="openDiscovered"
                :add-from-discovery="addFromDiscovery"
            />

            <RelayHostView
                v-show="view === 'host'"
                :view="view"
                :host-moderation="hostModeration"
                :host-moderation-hub="hostModerationHub"
                :btn-primary="btnPrimary"
                :btn-secondary="btnSecondary"
                :btn-icon="btnIcon"
                :btn-danger="btnDanger"
                :server-hubs="serverHubs"
                :close-host-moderation="closeHostModeration"
                :fetch-servers="fetchServers"
                :open-create-hub="openCreateHub"
                :is-hub-added="isHubAdded"
                :join-hosted-as-client="joinHostedAsClient"
                :leave-hosted-as-client="leaveHostedAsClient"
                :share-hub-link="shareHubLink"
                :start-server-hub="startServerHub"
                :stop-server-hub="stopServerHub"
                :open-host-hub-settings="openHostHubSettings"
                :announce-server-hub="announceServerHub"
                :delete-server-hub="deleteServerHub"
                :copy-hash="copyHash"
                :format-hash="formatHash"
                :hosted-hub-uptime-seconds="hostedHubUptimeSeconds"
                :format-uptime="formatUptime"
                :open-host-moderation="openHostModeration"
            />
            <!-- bots view -->
            <div v-show="view === 'bots'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
                <RelayBotsPage v-if="view === 'bots'" :known-hubs="botsKnownHubs" />
            </div>

            <!-- search view -->
            <div v-show="view === 'search'" class="flex min-h-0 flex-1 flex-col overflow-hidden">
                <RelaySearchPage v-if="view === 'search'" @open-room="openSearchResult" />
            </div>

            <RelayHubDialogs
                v-model:show-create-hub="showCreateHub"
                v-model:show-host-hub-settings="showHostHubSettings"
                v-model:show-add-hub="showAddHub"
                v-model:show-settings="showSettings"
                v-model:show-chat-prefs="showChatPrefs"
                v-model:add-hub-advanced-open="addHubAdvancedOpen"
                v-model:create-hub-form="createHubForm"
                v-model:host-hub-settings-form="hostHubSettingsForm"
                v-model:add-hub-form="addHubForm"
                v-model:settings-form="settingsForm"
                v-model:highlight-word-draft="highlightWordDraft"
                :RELAY_HOST_MODAL_OVERLAY="RELAY_HOST_MODAL_OVERLAY"
                :RELAY_HOST_MODAL_PANEL_COMPACT="RELAY_HOST_MODAL_PANEL_COMPACT"
                :btn-secondary="btnSecondary"
                :btn-primary="btnPrimary"
                :create-announce-interval-minutes-shown="createAnnounceIntervalMinutesShown"
                :announce-slider-pos-max="announceSliderPosMax"
                :create-announce-interval-slider-pos="createAnnounceIntervalSliderPos"
                :create-announce-interval-label="createAnnounceIntervalLabel"
                :create-server-hub="createServerHub"
                :on-create-announce-interval-focus="onCreateAnnounceIntervalFocus"
                :on-create-announce-interval-input="onCreateAnnounceIntervalInput"
                :on-create-announce-interval-blur="onCreateAnnounceIntervalBlur"
                :on-create-announce-interval-slider="onCreateAnnounceIntervalSlider"
                :host-announce-interval-minutes-shown="hostAnnounceIntervalMinutesShown"
                :host-announce-interval-slider-pos="hostAnnounceIntervalSliderPos"
                :host-announce-interval-label="hostAnnounceIntervalLabel"
                :save-host-hub-settings="saveHostHubSettings"
                :on-host-announce-interval-focus="onHostAnnounceIntervalFocus"
                :on-host-announce-interval-input="onHostAnnounceIntervalInput"
                :on-host-announce-interval-blur="onHostAnnounceIntervalBlur"
                :on-host-announce-interval-slider="onHostAnnounceIntervalSlider"
                :add-hub="addHub"
                :settings-hub-icon-preview="settingsHubIconPreview"
                :settings-hub-status-icon-class="settingsHubStatusIconClass"
                :save-settings="saveSettings"
                :open-icon-picker="openIconPicker"
                :apply-options-to-all-hubs="applyOptionsToAllHubs"
                :applying-options-to-all-hubs="applyingOptionsToAllHubs"
                :hide-join-part="hideJoinPart"
                :show-duplicate-count="showDuplicateCount"
                :highlight-words="highlightWords"
                :ignored-peers="ignoredPeers"
                :set-hide-join-part="setHideJoinPart"
                :set-show-duplicate-count="setShowDuplicateCount"
                :add-highlight-word="addHighlightWord"
                :remove-highlight-word="removeHighlightWord"
                :remove-ignored-peer="removeIgnoredPeer"
            />
            <MdiIconPickerModal
                :open="showIconPicker"
                :selected-icon="settingsForm.hub_icon"
                :preview-icon-class="settingsHubStatusIconClass"
                @close="showIconPicker = false"
                @select="onHubIconPicked"
            />

            <RelayPageOverlays
                v-model:translate-target-modal-value="translateTargetModalValue"
                v-model:relay-translate-auto="relayTranslateAuto"
                :sidebar-menu="sidebarMenu"
                :close-sidebar-menu="closeSidebarMenu"
                :open-add-hub-from-menu="openAddHubFromMenu"
                :focus-join-room-from-menu="focusJoinRoomFromMenu"
                :connect-hub-from-menu="connectHubFromMenu"
                :disconnect-hub-from-menu="disconnectHubFromMenu"
                :copy-hub-address-from-menu="copyHubAddressFromMenu"
                :share-hub-from-menu="shareHubFromMenu"
                :open-settings-from-menu="openSettingsFromMenu"
                :leave-room-from-menu="leaveRoomFromMenu"
                :remove-hub-from-menu="removeHubFromMenu"
                :message-menu="messageMenu"
                :close-message-menu="closeMessageMenu"
                :can-quote-message="canQuoteMessage"
                :reply-with-quote-from-menu="replyWithQuoteFromMenu"
                :can-mention-message-author="canMentionMessageAuthor"
                :mention-user-from-menu="mentionUserFromMenu"
                :can-dm-message-author="canDmMessageAuthor"
                :dm-user-from-menu="dmUserFromMenu"
                :copy-message-from-menu="copyMessageFromMenu"
                :copy-author-hash-from-menu="copyAuthorHashFromMenu"
                :can-ignore-message-author="canIgnoreMessageAuthor"
                :toggle-ignore-from-menu="toggleIgnoreFromMenu"
                :is-ignored-author="isIgnoredAuthor"
                :can-translate-relay-message="canTranslateRelayMessage"
                :open-relay-translate-from-menu="openRelayTranslateFromMenu"
                :can-moderate-selected-hub="canModerateSelectedHub"
                :kick-user-from-menu="kickUserFromMenu"
                :ban-user-from-menu="banUserFromMenu"
                :translate-target-bar-open="translateTargetBarOpen"
                :translate-target-modal-context="translateTargetModalContext"
                :on-relay-translate-bar-click-outside="onRelayTranslateBarClickOutside"
                :translate-target-select-options="translateTargetSelectOptions"
                :is-translate-target-modal-working="isTranslateTargetModalWorking"
                :confirm-relay-translate="confirmRelayTranslate"
                :close-relay-translate-bar="closeRelayTranslateBar"
            />
        </template>
    </div>
</template>

<script setup>
import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import * as announcesApi from "../../js/api/announces.js";
import * as rrcApi from "../../js/api/rrc.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import Utils from "../../js/Utils";
import { countRelayMentions } from "../../js/relayMentionCount.js";
import { unjoinedAvailableRooms } from "../../js/rrcAvailableRooms.js";
import { filterRelayMessages } from "../../js/relayMessageSearch.js";
import { copyTextToClipboard } from "../../js/clipboardUtils.js";
import {
    buildRelayMessageTimeline,
    isRelayPeerJoinPartMessage,
    mergeRelayMessages,
    relayMessageKey,
    prependRelayMessageTimeline,
    relayMessageTimelineSignature,
    RELAY_MESSAGES_INITIAL_PAGE_SIZE,
} from "../../js/relayMessageTimeline.js";
import { createRelayChatPageSelfProxy } from "../../js/relay/relayChatPageSelfProxy.js";
import { useRelayMessageTimeline } from "../../js/relay/useRelayMessageTimeline.js";
import { useMessageDrafts } from "../../js/messages/useMessageDrafts.js";
import { relayNickCompletionStep } from "../../js/relay/relayNickCompletion.js";
import {
    isIgnoredRelayMessage,
    loadRelayPrefs as loadRelayPrefsFromStore,
    relayPrefsEqualIgnored,
    saveRelayPrefs,
    setRelayPrefsErrorHandler,
} from "../../js/relay/relayPrefsStore.js";
import { normalizeHighlightWordInput, relayTextMatchesWords } from "../../js/relay/relayHighlights.js";
import { loadRelayLayout, saveRelayLayout } from "../../js/relayLayoutStore.js";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed } from "../../js/browserLayoutStore.js";
import { RELAY_HOST_MODAL_OVERLAY, RELAY_HOST_MODAL_PANEL_COMPACT } from "../../js/relayHostModalClasses.js";
import { applyRelayShareLink, buildRelayShareMessage, parseRelayUri } from "../../js/relayLinkUtils.js";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import MarkdownRenderer from "../../js/MarkdownRenderer.js";
import { hasRelayMicron, renderRelayMicronHtml, stripRelayMicron } from "../../js/relay/relayMicron.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import {
    ANNOUNCE_SLIDER_POS_MAX,
    announceMinutesToSliderPos,
    announceSliderPosToMinutes,
    formatAnnounceIntervalMinutes,
    parseAnnounceIntervalMinutes,
} from "../../js/announceIntervalSliderMap.js";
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
import {
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
} from "../../js/translation/messageTranslationCache.js";
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick, onBeforeMount, getCurrentInstance } from "vue";

let translationServiceModulePromise = null;
function loadTranslationService() {
    if (!translationServiceModulePromise) {
        translationServiceModulePromise = import("../../js/TranslationService.js").catch((err) => {
            translationServiceModulePromise = null;
            throw err;
        });
    }
    return translationServiceModulePromise;
}

const BTN_PRIMARY =
    "inline-flex items-center justify-center gap-1.5 rounded-lg bg-sem-action-primary px-3 py-2 text-sm font-semibold text-sem-action-primary-text transition hover:bg-sem-action-primary-hover disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_SECONDARY =
    "inline-flex items-center justify-center gap-1.5 rounded-lg border border-sem-border bg-sem-surface-muted px-3 py-2 text-sm font-medium text-sem-fg transition hover:bg-sem-surface-raised disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_ICON =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-2 text-sem-fg transition hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30 disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_ICON_SM =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-1.5 text-sem-fg transition hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30";
const BTN_DANGER =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-2 text-sem-fg transition hover:border-sem-danger hover:text-sem-danger hover:bg-sem-danger/10 disabled:opacity-50 disabled:cursor-not-allowed";
const BTN_DANGER_SM =
    "inline-flex items-center justify-center rounded-lg border border-sem-border bg-sem-canvas p-1.5 text-sem-fg transition hover:border-sem-danger hover:text-sem-danger hover:bg-sem-danger/10";

const NAME_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];
// Below md these render icon-only so the tab bar never scrolls
// horizontally on phones.
const ICON_ONLY_TAB_IDS = new Set(["bots", "search"]);
const DEFAULT_ANNOUNCE_INTERVAL_SECONDS = 21600;
const ANNOUNCE_INTERVAL_MIN_MINUTES = 15;
const ANNOUNCE_INTERVAL_MAX_MINUTES = 1440;
// Matches the conversations jump-to-bottom threshold: within this many pixels
// of the newest message the view still auto-follows live arrivals.
const RELAY_NEAR_BOTTOM_PX = 80;

function resolveAnnounceIntervalSeconds(seconds, defaultSeconds = DEFAULT_ANNOUNCE_INTERVAL_SECONDS) {
    if (seconds == null) {
        return defaultSeconds;
    }
    const n = Number(seconds);
    if (!Number.isFinite(n)) {
        return defaultSeconds;
    }
    return n;
}

function clampAnnounceIntervalMinutes(value) {
    const n = Number.parseInt(String(value ?? ""), 10);
    if (!Number.isFinite(n)) {
        return Math.round(DEFAULT_ANNOUNCE_INTERVAL_SECONDS / 60);
    }
    if (n === 0) {
        return 0;
    }
    return Math.max(ANNOUNCE_INTERVAL_MIN_MINUTES, Math.min(ANNOUNCE_INTERVAL_MAX_MINUTES, n));
}

function secondsToAnnounceMinutes(seconds) {
    const s = Number(seconds);
    if (Number.isFinite(s) && s === 0) {
        return 0;
    }
    if (!Number.isFinite(s) || s < 0) {
        return Math.round(DEFAULT_ANNOUNCE_INTERVAL_SECONDS / 60);
    }
    return clampAnnounceIntervalMinutes(Math.round(s / 60));
}

const HOST_RATE_LIMIT_MIN = 1;
const HOST_RATE_LIMIT_MAX = 10000;
const HOST_RATE_LIMIT_DEFAULT = 240;

function clampHostRateLimit(value) {
    const n = Number.parseInt(String(value ?? ""), 10);
    if (!Number.isFinite(n)) {
        return HOST_RATE_LIMIT_DEFAULT;
    }
    return Math.max(HOST_RATE_LIMIT_MIN, Math.min(HOST_RATE_LIMIT_MAX, n));
}

import { useTranslateUi } from "../../js/localeLoader.js";
import { onBeforeRouteLeave } from "vue-router";
import { relayChatInternal, setRelayChatExposedSetupState } from "./relayChatExposedBridge.js";
import { useRelayRoomChrome } from "./useRelayRoomChrome.js";
import { useRelayTranslation } from "./useRelayTranslation.js";
import { useRelayRoomSession } from "./useRelayRoomSession.js";
import { useRelayPageComputeds } from "./useRelayPageComputeds.js";
import { buildRelayChatPageExpose } from "./relayChatPageExpose.js";

defineOptions({ name: "RelayChatPage" });

const props = defineProps({
    hubHash: { type: String, default: null },
    room: { type: String, default: null },
});

const t = useTranslateUi();
const instance = getCurrentInstance();
function resolveRoute() {
    return instance?.proxy?.$route ?? { query: {}, meta: {}, name: undefined };
}
function resolveRouter() {
    return instance?.proxy?.$router;
}

let exposedSetupState = null;
let _suppressRelayLayoutPersist = true;

const relayConversationPaneRef = ref(null);
function relayConversationChildRef(name) {
    return computed(() => relayConversationPaneRef.value?.[name] ?? null);
}
const composerInput = relayConversationChildRef("composerInput");
const composerOverlay = relayConversationChildRef("composerOverlay");
const messageListVirtual = relayConversationChildRef("messageListVirtual");
const messageList = relayConversationChildRef("messageList");

const btnPrimary = ref(BTN_PRIMARY);
const btnSecondary = ref(BTN_SECONDARY);
const btnIcon = ref(BTN_ICON);
const btnIconSm = ref(BTN_ICON_SM);
const btnDanger = ref(BTN_DANGER);
const btnDangerSm = ref(BTN_DANGER_SM);
const tabs = ref([
    { id: "chat", label: "relay_chat.tab_connect", icon: "forum" },
    { id: "discovery", label: "relay_chat.tab_discovery", icon: "radar" },
    { id: "host", label: "relay_chat.tab_host", icon: "server-network" },
    { id: "bots", label: "relay_chat.tab_bots", icon: "robot" },
    { id: "search", label: "relay_chat.tab_search", icon: "magnify" },
]);
const view = ref("chat");
const tabOrder = ref(null);
const dragTabIndex = ref(null);
const dragOverTabIndex = ref(null);
const discovered = ref([]);
const discoverySearch = ref("");
const discoverySearchTimer = ref(null);
const discoveryLoading = ref(false);
const serverHubs = ref([]);
const roomForms = ref({});
const announceSliderPosMax = ref(ANNOUNCE_SLIDER_POS_MAX);
const showCreateHub = ref(false);
const createHubForm = ref({
    name: "",
    greeting: "",
    announce: true,
    announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
});
const createAnnounceIntervalDraft = ref(null);
const showHostHubSettings = ref(false);
const hostHubSettingsId = ref(null);
const hostHubSettingsForm = ref({
    name: "",
    announce: true,
    announce_interval_seconds: DEFAULT_ANNOUNCE_INTERVAL_SECONDS,
});
const hostAnnounceIntervalDraft = ref(null);
const hubs = ref([]);
const selectedHubHash = ref(null);
const selectedRoom = ref(null);
const expandedHubs = ref({});
const availableRoomsExpanded = ref({});
const availableRoomsRefreshing = ref({});
const hostUptimeTick = ref(0);
const hostUptimeAnchorMs = ref(0);
const hostUptimeTimer = ref(null);
const relaySidebarCollapsed = ref(loadFeatureSidebarCollapsed("relayChat") ?? false);
const relaySidebarWidthPx = ref(null);
const relaySidebarDragging = ref(false);
const smUp = ref(false);
const smMq = ref(null);
const showMembers = ref(false);
const showSearch = ref(false);
const messageSearch = ref("");
const membersSearch = ref("");
const memberDmLoadingHash = ref(null);
const dragHubIndex = ref(null);
const dragRoomHubHash = ref(null);
const dragRoomIndex = ref(null);
const sidebarMenu = ref({
    show: false,
    x: 0,
    y: 0,
    hub: null,
    room: null,
});
const messageMenu = ref({
    show: false,
    x: 0,
    y: 0,
    msg: null,
});
const translationPacks = ref([]);
const messageTranslations = ref({});
const translateTargetBarOpen = ref(false);
const translateTargetModalValue = ref("");
const translateTargetModalContext = ref(null);
const isTranslateTargetModalWorking = ref(false);
const isTranslatingComposer = ref(false);
const relayTranslateAuto = ref(false);
const bubbleTranslateBarIgnoreOutsideUntil = ref(0);
const members = ref([]);
const composer = ref("");
const replyTarget = ref(null);
const sending = ref(false);
const composerOverlayHeight = ref(72);
const relayAtBottom = ref(true);
const newMessagesBelow = ref(0);
const nickCycle = ref(null);
const deliveryFailToasted = ref(new Set());
const unreadDividerSeq = ref(null);
const ignoredPeers = ref([]);
const highlightWords = ref([]);
const hideJoinPart = ref(false);
const showDuplicateCount = ref(true);
const relayPrefsLoadedKey = ref("");
const unwatchRelayIdentity = ref(null);
const applyingOptionsToAllHubs = ref(false);
const localMentionRooms = ref(new Map());
const showChatPrefs = ref(false);
const highlightWordDraft = ref("");
const joinRoomForms = ref({});
const removedHubHashes = ref({});
const removedRoomKeys = ref({});
const hubsLoaded = ref(false);
const badKeyPromptInFlight = ref(null);
const showAddHub = ref(false);
const addHubAdvancedOpen = ref(false);
const addHubForm = ref({
    hub_hash: "",
    name: "",
    dest_name: "",
});
const showSettings = ref(false);
const showIconPicker = ref(false);
const settingsHubHash = ref(null);
const settingsForm = ref({
    auto_reconnect: true,
    auto_list: true,
    auto_who: false,
    nick: "",
    custom_name: "",
    default_name: "",
    has_custom_name: false,
    hub_icon: null,
});
const hostModeration = ref({
    hub: null,
    tab: "rooms",
    room: null,
});

let _invalidateMessageTimelineCache;
let _rebuildMessageTimelineCache;
let _prependMessageTimelineCache;
let _onMessagesScrollState;
let selectRoom;
let isIgnoredMsg;
let applyLocalHighlightFlags;
let onRelayOlderMessages;
let getMessagesScrollElement;

const {
    messages,
    messageTimelineCache,
    messageTimelineCacheSignature,
    hasMorePrevious,
    isLoadingPrevious,
    loadPreviousInFlight,
    roomSelectSequence,
    expandedPresenceGroups,
    tailTrimmed,
    reloadingLatest,
    messageTimeline,
    oldestLoadedSeq,
    loadPreviousMessages,
    pushLiveMessage,
    onMessagesScroll,
    timelineEntryKey,
    isPresenceGroupExpanded,
    togglePresenceGroup,
    formatPresenceGroupSummary,
} = useRelayMessageTimeline({
    getSelectedHubHash: () => selectedHubHash.value,
    getSelectedRoom: () => selectedRoom.value,
    getMessagesScrollElement: () => (exposedSetupState?.getMessagesScrollElement ?? getMessagesScrollElement)(),
    encodeRoom: (room) => (exposedSetupState?.encodeRoom ?? encodeRoom)(room),
    prependTimelineCache: (msgs) =>
        (exposedSetupState?._prependMessageTimelineCache ?? _prependMessageTimelineCache)(msgs),
    reloadLatest: () => (exposedSetupState?.selectRoom ?? selectRoom)(selectedHubHash.value, selectedRoom.value),
    excludeMessage: (msg) => (exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(msg),
    decorateMessages: (msgs) => (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(msgs),
    buildTimelineOptions: () => ({
        hideJoinPart: hideJoinPart.value === true,
        unreadBeforeSeq: unreadDividerSeq.value ?? null,
    }),
    onScrollState: (_el, distanceToBottom) =>
        (exposedSetupState?._onMessagesScrollState ?? _onMessagesScrollState)(distanceToBottom),
    onOlderPage: (msgs) => (exposedSetupState?.onRelayOlderMessages ?? onRelayOlderMessages)(msgs),
    t: (...args) => t(...args),
});

const { lastDraftIdentityKey, loadDraft, saveDraft, identityScope } = useMessageDrafts({
    getIdentityKey: () => (exposedSetupState?._draftIdentityKey ?? _draftIdentityKey)(),
    getNewMessageText: () => composer.value ?? "",
    setDraftText: (text) => {
        composer.value = text;
    },
    onError: () => ToastUtils.warning(t("app.sync_error_generic")),
});

const relayChatPageSelf = createRelayChatPageSelfProxy(
    () => exposedSetupState ?? instance?.setupState ?? null,
    () => instance?.exposed ?? null,
    () => instance?.proxy ?? null
);

const {
    orderedTabs,
    rrcEnabled,
    composerByteLimit,
    composerChromeStyle,
    composerContentPad,
    scrollFabBottom,
    showUnreadBadges,
    isPopoutMode,
    canModerateSelectedHub,
    botsKnownHubs,
    effectiveSidebarCollapsed,
    selectedHub,
    settingsHub,
    hostModerationHub,
    settingsHubIconPreview,
    createAnnounceIntervalMinutes,
    createAnnounceIntervalSliderPos,
    createAnnounceIntervalMinutesShown,
    createAnnounceIntervalLabel,
    hostAnnounceIntervalMinutes,
    hostAnnounceIntervalSliderPos,
    hostAnnounceIntervalMinutesShown,
    hostAnnounceIntervalLabel,
    translateTargetSelectOptions,
    useVirtualMessageList,
    filteredOnlineMembers,
    filteredOfflineMembers,
    onlineMembers,
    offlineMembers,
} = useRelayPageComputeds({
    tabOrder,
    tabs,
    composerOverlayHeight,
    resolveRoute,
    serverHubs,
    hubs,
    selectedHubHash,
    relaySidebarCollapsed,
    smUp,
    settingsHubHash,
    settingsForm,
    hostModeration,
    createHubForm,
    createAnnounceIntervalDraft,
    hostHubSettingsForm,
    hostAnnounceIntervalDraft,
    translationPacks,
    messageTimeline,
    members,
    membersSearch,
    showMembers,
    messages,
    secondsToAnnounceMinutes,
    announceMinutesToSliderPos,
    formatAnnounceIntervalMinutes,
});
const composerByteCount = computed(() => {
    return (exposedSetupState?.composerByteLength ?? composerByteLength)(composer.value);
});
const composerByteWarning = computed(() => {
    return composerByteCount.value > composerByteLimit.value * 0.8;
});
const settingsHubStatusIconClass = computed(() => {
    const status = settingsHub.value?.status ?? 0;
    return (exposedSetupState?.statusIconColor ?? statusIconColor)(status);
});
const searchResults = computed(() => {
    return filterRelayMessages(messages.value, messageSearch.value, (msg) =>
        (exposedSetupState?.displayName ?? displayName)(msg)
    );
});
function canQuoteMessage(msg) {
    return Boolean(msg && typeof msg.text === "string" && msg.text.trim());
}

const relayComposableOptions = {
    props,
    t,
    instance,
    resolveRoute,
    resolveRouter,
    composerInput,
    composerOverlay,
    messageListVirtual,
    messageList,
    btnPrimary,
    btnSecondary,
    btnIcon,
    btnIconSm,
    btnDanger,
    btnDangerSm,
    tabs,
    view,
    tabOrder,
    dragTabIndex,
    dragOverTabIndex,
    discovered,
    discoverySearch,
    discoverySearchTimer,
    discoveryLoading,
    serverHubs,
    roomForms,
    announceSliderPosMax,
    showCreateHub,
    createHubForm,
    createAnnounceIntervalDraft,
    showHostHubSettings,
    hostHubSettingsId,
    hostHubSettingsForm,
    hostAnnounceIntervalDraft,
    hubs,
    selectedHubHash,
    selectedRoom,
    expandedHubs,
    availableRoomsExpanded,
    availableRoomsRefreshing,
    hostUptimeTick,
    hostUptimeAnchorMs,
    hostUptimeTimer,
    relaySidebarCollapsed,
    relaySidebarWidthPx,
    relaySidebarDragging,
    smUp,
    smMq,
    showMembers,
    showSearch,
    messageSearch,
    membersSearch,
    memberDmLoadingHash,
    dragHubIndex,
    dragRoomHubHash,
    dragRoomIndex,
    sidebarMenu,
    messageMenu,
    translationPacks,
    messageTranslations,
    translateTargetBarOpen,
    translateTargetModalValue,
    translateTargetModalContext,
    isTranslateTargetModalWorking,
    isTranslatingComposer,
    relayTranslateAuto,
    bubbleTranslateBarIgnoreOutsideUntil,
    members,
    composer,
    replyTarget,
    sending,
    composerOverlayHeight,
    relayAtBottom,
    newMessagesBelow,
    nickCycle,
    deliveryFailToasted,
    unreadDividerSeq,
    ignoredPeers,
    highlightWords,
    hideJoinPart,
    showDuplicateCount,
    relayPrefsLoadedKey,
    unwatchRelayIdentity,
    applyingOptionsToAllHubs,
    localMentionRooms,
    showChatPrefs,
    highlightWordDraft,
    joinRoomForms,
    removedHubHashes,
    removedRoomKeys,
    hubsLoaded,
    badKeyPromptInFlight,
    showAddHub,
    addHubAdvancedOpen,
    addHubForm,
    showSettings,
    showIconPicker,
    settingsHubHash,
    settingsForm,
    settingsHub,
    hostModeration,
    messages,
    messageTimelineCache,
    messageTimelineCacheSignature,
    hasMorePrevious,
    isLoadingPrevious,
    loadPreviousInFlight,
    roomSelectSequence,
    expandedPresenceGroups,
    tailTrimmed,
    reloadingLatest,
    messageTimeline,
    oldestLoadedSeq,
    loadPreviousMessages,
    pushLiveMessage,
    onMessagesScroll,
    timelineEntryKey,
    isPresenceGroupExpanded,
    togglePresenceGroup,
    formatPresenceGroupSummary,
    lastDraftIdentityKey,
    loadDraft,
    saveDraft,
    identityScope,
    selectedHub,
    isPopoutMode,
    useVirtualMessageList,
    translateTargetSelectOptions,
    composerByteLimit,
};

const __relayBindings = {
    ...useRelayRoomChrome(relayComposableOptions),
    ...useRelayTranslation(relayComposableOptions),
    ...useRelayRoomSession(relayComposableOptions),
};

_invalidateMessageTimelineCache = __relayBindings._invalidateMessageTimelineCache;
_rebuildMessageTimelineCache = __relayBindings._rebuildMessageTimelineCache;
_prependMessageTimelineCache = __relayBindings._prependMessageTimelineCache;
_onMessagesScrollState = __relayBindings._onMessagesScrollState;
selectRoom = __relayBindings.selectRoom;
isIgnoredMsg = __relayBindings.isIgnoredMsg;
applyLocalHighlightFlags = __relayBindings.applyLocalHighlightFlags;
onRelayOlderMessages = __relayBindings.onRelayOlderMessages;
getMessagesScrollElement = __relayBindings.getMessagesScrollElement;
const {
    _draftIdentityKey,
    _relayDraftKey,
    _scopedIdentityKey,
    saveCurrentRoomDraft,
    loadRelayPrefs,
    persistRelayPrefs,
    setHideJoinPart,
    setShowDuplicateCount,
    isOwnRelayMessage,
    isIgnoredAuthor,
    canIgnoreMessageAuthor,
    purgeIgnoredMessages,
    openChatPrefs,
    addHighlightWord,
    removeHighlightWord,
    matchesHighlightWords,
    clearLocalHighlightFlags,
    refreshHighlightFlags,
    shouldBumpRoomMention,
    flagLocalRoomMention,
    applyLocalMentionRooms,
    clearLocalRoomMentionFlag,
    onIdentitySwitched,
    selectView,
    onTabDragStart,
    onTabDragOver,
    onTabDrop,
    onTabDragEnd,
    persistRelayLayout,
    restoreRelayLayout,
    selectDefaultRoom,
    orderedRoomsFor,
    availableRoomsFor,
    onCollapsedHubClick,
    _setSelectedHub,
    isExpanded,
    toggleHub,
    isAvailableRoomsExpanded,
    toggleAvailableRooms,
    isRefreshingAvailableRooms,
    hostedHubUptimeSeconds,
    formatUptime,
    onCreateAnnounceIntervalSlider,
    onCreateAnnounceIntervalFocus,
    onCreateAnnounceIntervalInput,
    onCreateAnnounceIntervalBlur,
    onHostAnnounceIntervalSlider,
    onHostAnnounceIntervalFocus,
    onHostAnnounceIntervalInput,
    onHostAnnounceIntervalBlur,
    openHostHubSettings,
    hasCapability,
    onSidebarResizeStart,
    statusLabel,
    statusTextColor,
    statusIconColor,
    hubIconName,
    hubDisplayName,
    formatUnreadBadge,
    hubTotalUnread,
    roomUnreadCount,
    updateUnreadBadge,
    onSmMqChange,
    onHubDragStart,
    onHubDragOver,
    onRoomDragStart,
    onRoomDragOver,
    onRoomDragEnd,
    openSidebarContextMenu,
    closeSidebarMenu,
    closeMessageMenu,
    openAddHubFromMenu,
    focusJoinRoomFromMenu,
    connectHubFromMenu,
    disconnectHubFromMenu,
    openSettingsFromMenu,
    copyHubAddressFromMenu,
    shareHubFromMenu,
    removeHubFromMenu,
    toggleIgnoreFromMenu,
    removeIgnoredPeerForMessage,
    removeIgnoredPeer,
    onWebsocketReconnected,
    softResyncOpenRoom,
    refreshAvailableRooms,
    saveHostHubSettings,
    onHubDrop,
    onRoomDrop,
    leaveRoomFromMenu,
    canMentionMessageAuthor,
    replyWithQuoteFromMenu,
    mentionUserFromMenu,
    copyMessageFromMenu,
    canDmMessageAuthor,
    copyAuthorHashFromMenu,
    _relayTranslationCacheScope,
    _relayTranslatePrefsKey,
    _readRelayTranslatePrefs,
    _persistRelayTranslatePrefs,
    _persistTranslateTargetLang,
    canTranslateRelayMessage,
    defaultRelayTranslatePair,
    closeRelayTranslateBar,
    onRelayTranslateBarClickOutside,
    openRelayTranslateFromMenu,
    autoTranslateLoadedRelay,
    _maybeAutoTranslateRelay,
    relayMessageTranslation,
    kickUserFromMenu,
    banUserFromMenu,
    insertMention,
    popoutChannel,
    applyPopoutRoute,
    applyRouteQuery,
    messageKey,
    scrollToMessage,
    displayName,
    colorForHash,
    nameStyle,
    memberInitial,
    memberAvatarStyle,
    onMemberContextMenu,
    formatTime,
    formatHash,
    timeAgo,
    encodeRoom,
    scheduleHubRefresh,
    scheduleRoomReadMark,
    openSearchResult,
    onBackFromRoom,
    restoreViewAfterRoomClose,
    dmUserFromMenu,
    loadTranslationPacks,
    hydrateRelayTranslationsFromCache,
    toggleRelayComposeTranslate,
    confirmRelayTranslate,
    applyRelayComposeTranslation,
    applyRelayMessageTranslation,
    sendModerationCommand,
    copyMemberHash,
    openMemberDm,
    openRelayRoomLink,
    openGeoOnMap,
    fetchHubs,
    clearLocalRoomUnread,
    roomTrackKey,
    isHubGone,
    isRoomGone,
    bindComposerOverlayObserver,
    scrollToBottom,
    composerByteLength,
    adjustComposerHeight,
    onComposerKeydown,
    buildQuotePrefix,
    truncateToBytes,
    joinRoomForm,
    isBadKeyErrorText,
    openAddHub,
    openSettings,
    openIconPicker,
    onHubIconPicked,
    isHubAdded,
    nodeName,
    onDiscoverySearch,
    upsertDiscovered,
    openDiscovered,
    openCreateHub,
    openHostModeration,
    closeHostModeration,
    copyHash,
    onRrcChange,
    onRrcMessage,
    onRrcServerChange,
    onAnnounceEvent,
    markRoomRead,
    refreshMembers,
    sendMessage,
    joinRoom,
    joinAvailableRoom,
    promptForRoomKey,
    handleBadKeyError,
    joinRoomByName,
    leaveRoom,
    clearMessages,
    connectHub,
    disconnectHub,
    addHub,
    removeHub,
    saveSettings,
    applyOptionsToAllHubs,
    fetchDiscovered,
    refreshDiscovered,
    addFromDiscovery,
    fetchServers,
    createServerHub,
    deleteServerHub,
    startServerHub,
    stopServerHub,
    announceServerHub,
    shareHubLink,
    joinHostedAsClient,
    leaveHostedAsClient,
} = __relayBindings;
watch(relaySidebarCollapsed, (collapsed) => {
    saveFeatureSidebarCollapsed("relayChat", collapsed);
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
});
watch(selectedHubHash, () => {
    messageTranslations.value = {};
    (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)(true);
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    nextTick(() => (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)());
});
watch(selectedRoom, () => {
    messageTranslations.value = {};
    (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)(true);
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    nextTick(() => (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)());
});
watch(view, () => {
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
});
watch(composer, () => {
    nextTick(() => (exposedSetupState?.adjustComposerHeight ?? adjustComposerHeight)());
});

onBeforeMount(() => {
    exposedSetupState = getCurrentInstance()?.setupState ?? null;
    setRelayChatExposedSetupState(relayChatPageSelf);
    // Holds layout writes until restoreRelayLayout has read the saved
    // layout. Without this, mount time auto-selection persists an empty
    // layout over the saved one before the restore reads it.
    _suppressRelayLayoutPersist = true;
    relayChatInternal._suppressRelayLayoutPersist = true;
    setRelayPrefsErrorHandler(() => ToastUtils.warning(t("app.sync_error_generic")));
});

onMounted(() => {
    exposedSetupState = getCurrentInstance()?.setupState ?? null;
    setRelayChatExposedSetupState(relayChatPageSelf);

    onWsEvent(WS_EVENTS.RRC_CHANGE, onRrcChange);
    onWsEvent(WS_EVENTS.RRC_MESSAGE, onRrcMessage);
    onWsEvent(WS_EVENTS.RRC_SERVER_CHANGE, onRrcServerChange);
    onWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    smMq.value = window.matchMedia("(min-width: 640px)");
    smUp.value = smMq.value.matches;
    smMq.value.addEventListener("change", onSmMqChange);
    hostUptimeAnchorMs.value = Date.now();
    hostUptimeTimer.value = window.setInterval(() => {
        if (view.value === "host" && serverHubs.value.some((h) => h.running)) {
            hostUptimeTick.value += 1;
        }
    }, 1000);
    if (typeof ResizeObserver !== "undefined") {
        relayChatInternal._composerOverlayObserver = new ResizeObserver((entries) => {
            const el = entries[0] && entries[0].target;
            if (el) {
                composerOverlayHeight.value = el.offsetHeight;
            }
        });
        (exposedSetupState?.bindComposerOverlayObserver ?? bindComposerOverlayObserver)();
    }
    fetchHubs()
        .then(() => {
            try {
                restoreRelayLayout();
            } finally {
                applyPopoutRoute();
                applyRouteQuery();
            }
        })
        .catch(() => {})
        .finally(() => {
            _suppressRelayLayoutPersist = false;
            relayChatInternal._suppressRelayLayoutPersist = false;
        });
    (exposedSetupState?.fetchServers ?? fetchServers)();
    if (!isPopoutMode.value) {
        (exposedSetupState?.fetchDiscovered ?? fetchDiscovered)();
    }
    (exposedSetupState?.loadTranslationPacks ?? loadTranslationPacks)();
    (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
    // Config (and its identity_hash) arrives after mount on slow loads.
    // Prefs loaded under the "_" fallback bucket must be re-read under the
    // real identity once it is known, or saved toggles never apply.
    unwatchRelayIdentity.value = watch(
        () => useConfigStore().config?.identity_hash || "",
        (hash) => {
            // Only re-scope when the initial load fell back to "_". A
            // mid-session hash change while scoped to a real identity is
            // handled by onIdentitySwitched. Re-beginning here would let a
            // deferred write jump buckets.
            if (!hash || relayPrefsLoadedKey.value !== "_") {
                return;
            }
            // Prefs toggled before the identity was known live under "_".
            // Carry them into the real bucket only when it has none yet,
            // so an existing identity's prefs are never overwritten.
            const fallback = loadRelayPrefsFromStore("_");
            const real = loadRelayPrefsFromStore(hash);
            const realEmpty =
                real.ignored.length === 0 &&
                real.highlightWords.length === 0 &&
                !real.hideJoinPart &&
                real.showDuplicateCount !== false;
            const fallbackHasPrefs =
                fallback.ignored.length > 0 ||
                fallback.highlightWords.length > 0 ||
                fallback.hideJoinPart ||
                fallback.showDuplicateCount === false;
            identityScope?.beginIdentity?.(hash);
            if (realEmpty && fallbackHasPrefs) {
                saveRelayPrefs(hash, fallback);
            }
            (exposedSetupState?.loadRelayPrefs ?? loadRelayPrefs)();
            // The real bucket can differ from what "_" loaded: purge
            // newly ignored peers and re-filter presence in any open room.
            (exposedSetupState?.purgeIgnoredMessages ?? purgeIgnoredMessages)();
            (exposedSetupState?.refreshHighlightFlags ?? refreshHighlightFlags)();
            (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
        }
    );
});

onBeforeUnmount(() => {
    (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
    if (relayChatInternal._composerOverlayObserver) {
        relayChatInternal._composerOverlayObserver.disconnect();
        relayChatInternal._composerOverlayObserver = null;
    }
    offWsEvent(WS_EVENTS.RRC_CHANGE, onRrcChange);
    offWsEvent(WS_EVENTS.RRC_MESSAGE, onRrcMessage);
    offWsEvent(WS_EVENTS.RRC_SERVER_CHANGE, onRrcServerChange);
    offWsEvent(WS_EVENTS.ANNOUNCE, onAnnounceEvent);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    if (discoverySearchTimer.value) {
        clearTimeout(discoverySearchTimer.value);
    }
    if (relayChatInternal._hubRefreshTimer) {
        clearTimeout(relayChatInternal._hubRefreshTimer);
        relayChatInternal._hubRefreshTimer = null;
    }
    if (relayChatInternal._readMarkTimers) {
        for (const timer of relayChatInternal._readMarkTimers.values()) {
            clearTimeout(timer);
        }
        relayChatInternal._readMarkTimers.clear();
    }
    if (hostUptimeTimer.value) {
        clearInterval(hostUptimeTimer.value);
        hostUptimeTimer.value = null;
    }
    if (smMq.value) {
        smMq.value.removeEventListener("change", onSmMqChange);
    }
    if (unwatchRelayIdentity.value) {
        unwatchRelayIdentity.value();
        unwatchRelayIdentity.value = null;
    }
    // Leaving the page must stop treating the last room as "viewed" so new
    // mentions while away can bump unread again.
    window.api.post(apiPath("/rrc/active/clear")).catch(() => {});
});
onBeforeRouteLeave((to, from, next) => {
    (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
    (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
    next();
});

defineExpose(
    buildRelayChatPageExpose(__relayBindings, {
        RELAY_HOST_MODAL_OVERLAY,
        RELAY_HOST_MODAL_PANEL_COMPACT,
        btnPrimary,
        btnSecondary,
        ICON_ONLY_TAB_IDS,
        btnIcon,
        btnIconSm,
        btnDanger,
        btnDangerSm,
        tabs,
        view,
        tabOrder,
        dragTabIndex,
        dragOverTabIndex,
        discovered,
        discoverySearch,
        discoverySearchTimer,
        discoveryLoading,
        serverHubs,
        roomForms,
        announceSliderPosMax,
        showCreateHub,
        createHubForm,
        createAnnounceIntervalDraft,
        showHostHubSettings,
        hostHubSettingsId,
        hostHubSettingsForm,
        hostAnnounceIntervalDraft,
        hubs,
        selectedHubHash,
        selectedRoom,
        expandedHubs,
        availableRoomsExpanded,
        availableRoomsRefreshing,
        hostUptimeTick,
        hostUptimeAnchorMs,
        hostUptimeTimer,
        relaySidebarCollapsed,
        relaySidebarWidthPx,
        relaySidebarDragging,
        smUp,
        smMq,
        showMembers,
        showSearch,
        messageSearch,
        membersSearch,
        memberDmLoadingHash,
        dragHubIndex,
        dragRoomHubHash,
        dragRoomIndex,
        sidebarMenu,
        messageMenu,
        translationPacks,
        messageTranslations,
        translateTargetBarOpen,
        translateTargetModalValue,
        translateTargetModalContext,
        isTranslateTargetModalWorking,
        isTranslatingComposer,
        relayTranslateAuto,
        bubbleTranslateBarIgnoreOutsideUntil,
        members,
        composer,
        replyTarget,
        sending,
        composerOverlayHeight,
        relayAtBottom,
        newMessagesBelow,
        nickCycle,
        deliveryFailToasted,
        unreadDividerSeq,
        ignoredPeers,
        highlightWords,
        hideJoinPart,
        showDuplicateCount,
        relayPrefsLoadedKey,
        unwatchRelayIdentity,
        applyingOptionsToAllHubs,
        localMentionRooms,
        showChatPrefs,
        highlightWordDraft,
        joinRoomForms,
        removedHubHashes,
        removedRoomKeys,
        hubsLoaded,
        badKeyPromptInFlight,
        showAddHub,
        addHubAdvancedOpen,
        addHubForm,
        showSettings,
        showIconPicker,
        settingsHubHash,
        settingsForm,
        hostModeration,
        orderedTabs,
        rrcEnabled,
        composerByteLimit,
        composerByteCount,
        composerByteWarning,
        composerChromeStyle,
        composerContentPad,
        scrollFabBottom,
        showUnreadBadges,
        isPopoutMode,
        canModerateSelectedHub,
        botsKnownHubs,
        effectiveSidebarCollapsed,
        selectedHub,
        settingsHub,
        hostModerationHub,
        settingsHubIconPreview,
        settingsHubStatusIconClass,
        createAnnounceIntervalMinutes,
        createAnnounceIntervalSliderPos,
        createAnnounceIntervalMinutesShown,
        createAnnounceIntervalLabel,
        hostAnnounceIntervalMinutes,
        hostAnnounceIntervalSliderPos,
        hostAnnounceIntervalMinutesShown,
        hostAnnounceIntervalLabel,
        translateTargetSelectOptions,
        useVirtualMessageList,
        searchResults,
        filteredOnlineMembers,
        filteredOfflineMembers,
        onlineMembers,
        offlineMembers,
        canQuoteMessage,
        saveDraft,
        loadDraft,
        pushLiveMessage,
        messages,
        messageTimeline,
        messageTimelineCache,
        messageTimelineCacheSignature,
        hasMorePrevious,
        isLoadingPrevious,
        loadPreviousInFlight,
        roomSelectSequence,
        expandedPresenceGroups,
        tailTrimmed,
        reloadingLatest,
        oldestLoadedSeq,
        loadPreviousMessages,
        onMessagesScroll,
        timelineEntryKey,
        isPresenceGroupExpanded,
        togglePresenceGroup,
        formatPresenceGroupSummary,
        lastDraftIdentityKey,
        identityScope,
    })
);
</script>
