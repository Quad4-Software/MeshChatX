// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { apiPath } from "../../js/constants";
import * as rrcApi from "../../js/api/rrc.js";
import Utils from "../../js/Utils";
import MarkdownRenderer from "../../js/MarkdownRenderer.js";
import { hasRelayMicron, renderRelayMicronHtml, stripRelayMicron } from "../../js/relay/relayMicron.js";
import ToastUtils from "../../js/ToastUtils";
import {
    mergeRelayMessages,
    relayMessageKey,
    RELAY_MESSAGES_INITIAL_PAGE_SIZE,
} from "../../js/relayMessageTimeline.js";
import { _relayDraftKey, roomTrackKey } from "../../js/relay/relayChatPageFormat.js";
const NAME_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];
import { isOwnRelayMessage } from "./relayIdentity.js";
import { encodeRoom } from "./relayComposer.js";
import { loadRelayLayout, saveRelayLayout } from "../../js/relayLayoutStore.js";
import { applyRelayShareLink, parseRelayUri } from "../../js/relayLinkUtils.js";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import {
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
} from "../../js/translation/messageTranslationCache.js";
import { nextTick } from "vue";
import {
    invokeRelayChatExposedMethod,
    relayChatExposedProxy as exposedSetupState,
    relayChatInternal,
} from "./relayChatExposedBridge.js";
import { useRelayTranslationMembers } from "./useRelayTranslationMembers.js";

export function useRelayRoomRouting(options = {}) {
    const {
        props,
        t,
        instance,
        resolveRoute,
        resolveRouter,
        composerInput,
        messageList,
        messageListVirtual,
        messages,
        messageTranslations,
        translationPacks,
        translateTargetBarOpen,
        translateTargetModalValue,
        translateTargetModalContext,
        isTranslateTargetModalWorking,
        isTranslatingComposer,
        relayTranslateAuto,
        bubbleTranslateBarIgnoreOutsideUntil,
        composer,
        replyTarget,
        messageMenu,
        selectedHub,
        selectedHubHash,
        selectedRoom,
        members,
        memberDmLoadingHash,
        showSearch,
        useVirtualMessageList,
        hubs,
        hubsLoaded,
        removedHubHashes,
        removedRoomKeys,
        roomSelectSequence,
        hasMorePrevious,
        expandedPresenceGroups,
        expandedHubs,
        view,
        nickCycle,
        relayAtBottom,
        newMessagesBelow,
        unreadDividerSeq,
        translateTargetSelectOptions,
        highlightWords,
        loadDraft,
        pushLiveMessage,
    } = options;
    function _invalidateMessageTimelineCache(...args) {
        return invokeRelayChatExposedMethod("_invalidateMessageTimelineCache", args);
    }
    function _rebuildMessageTimelineCache(...args) {
        return invokeRelayChatExposedMethod("_rebuildMessageTimelineCache", args);
    }
    function _setSelectedHub(...args) {
        return invokeRelayChatExposedMethod("_setSelectedHub", args);
    }
    function applyLocalHighlightFlags(...args) {
        return invokeRelayChatExposedMethod("applyLocalHighlightFlags", args);
    }
    function applyLocalMentionRooms(...args) {
        return invokeRelayChatExposedMethod("applyLocalMentionRooms", args);
    }
    function clearLocalRoomUnread(...args) {
        return invokeRelayChatExposedMethod("clearLocalRoomUnread", args);
    }
    function closeMessageMenu(...args) {
        return invokeRelayChatExposedMethod("closeMessageMenu", args);
    }
    function closeSidebarMenu(...args) {
        return invokeRelayChatExposedMethod("closeSidebarMenu", args);
    }
    function isIgnoredMsg(...args) {
        return invokeRelayChatExposedMethod("isIgnoredMsg", args);
    }
    function isRoomGone(...args) {
        return invokeRelayChatExposedMethod("isRoomGone", args);
    }
    function markRoomRead(...args) {
        return invokeRelayChatExposedMethod("markRoomRead", args);
    }
    function persistRelayLayout(...args) {
        return invokeRelayChatExposedMethod("persistRelayLayout", args);
    }
    function saveCurrentRoomDraft(...args) {
        return invokeRelayChatExposedMethod("saveCurrentRoomDraft", args);
    }
    function scrollToBottom(...args) {
        return invokeRelayChatExposedMethod("scrollToBottom", args);
    }
    function updateUnreadBadge(...args) {
        return invokeRelayChatExposedMethod("updateUnreadBadge", args);
    }
    function hydrateRelayTranslationsFromCache(...args) {
        return invokeRelayChatExposedMethod("hydrateRelayTranslationsFromCache", args);
    }
    function autoTranslateLoadedRelay(...args) {
        return invokeRelayChatExposedMethod("autoTranslateLoadedRelay", args);
    }

    function popoutChannel() {
        if (!selectedHubHash.value || !selectedRoom.value) {
            return;
        }
        const hub = encodeURIComponent(selectedHubHash.value);
        const roomPath = encodeURIComponent(selectedRoom.value);
        const url = `${window.location.origin}${window.location.pathname}#/popout/relay-chat/${hub}/${roomPath}`;
        window.open(url, "_blank", "width=900,height=700,noopener");
    }
    function applyPopoutRoute() {
        const hubHash = props.hubHash || resolveRoute()?.params?.hubHash;
        const routeRoom = props.room || resolveRoute()?.params?.room;
        if (!hubHash) {
            return;
        }
        view.value = "chat";
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(decodeURIComponent(hubHash));
        expandedHubs.value[selectedHubHash.value] = true;
        if (routeRoom) {
            (exposedSetupState?.selectRoom ?? selectRoom)(selectedHubHash.value, decodeURIComponent(routeRoom));
        }
    }
    function applyRouteQuery() {
        const hubHash = resolveRoute()?.query?.hub;
        const routeRoom = resolveRoute()?.query?.room;
        if (!hubHash || typeof hubHash !== "string") {
            return;
        }
        view.value = "chat";
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubHash);
        expandedHubs.value[hubHash] = true;
        if (routeRoom && typeof routeRoom === "string") {
            (exposedSetupState?.selectRoom ?? selectRoom)(hubHash, routeRoom);
        }
    }
    function messageKey(msg) {
        return relayMessageKey(msg);
    }
    function formatDateDividerLabel(dayKey) {
        if (!dayKey || typeof dayKey !== "string") {
            return "";
        }
        const p = dayKey.split("-").map((x) => parseInt(x, 10));
        if (p.length !== 3 || p.some((n) => Number.isNaN(n))) {
            return dayKey;
        }
        const d = new Date(p[0], p[1] - 1, p[2]);
        if (Number.isNaN(d.getTime())) {
            return dayKey;
        }
        const startOf = (dt) => {
            const x = new Date(dt);
            x.setHours(0, 0, 0, 0);
            return x.getTime();
        };
        const today = new Date();
        if (startOf(d) === startOf(today)) {
            return t("messages.date_divider_today");
        }
        const y = new Date(today);
        y.setDate(y.getDate() - 1);
        if (startOf(d) === startOf(y)) {
            return t("messages.date_divider_yesterday");
        }
        try {
            const rawLocale = instance?.proxy?.$i18n?.locale;
            const loc = typeof rawLocale === "string" ? rawLocale : (rawLocale?.value ?? "en");
            return new Intl.DateTimeFormat(loc, {
                weekday: "long",
                year: "numeric",
                month: "long",
                day: "numeric",
            }).format(d);
        } catch {
            return dayKey;
        }
    }
    function scrollToMessage(msg) {
        if (!msg) {
            return;
        }
        showSearch.value = false;
        const key = (exposedSetupState?.messageKey ?? messageKey)(msg);
        if (useVirtualMessageList.value) {
            nextTick(() => messageListVirtual.value?.scrollToMessageKey(key));
            return;
        }
        nextTick(() => {
            const el = messageList.value?.querySelector(`[data-msg-key="${key}"]`);
            el?.scrollIntoView({ block: "center", behavior: "smooth" });
        });
    }
    function formatTime(ts) {
        if (!ts) {
            return "";
        }
        try {
            return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        } catch {
            return "";
        }
    }
    function renderMessageHtml(text, { stripMicron = false } = {}) {
        // Bodies carrying NomadNet's ¦-form Micron tags render as Micron,
        // like NomadNet does; everything else keeps the Markdown path.
        if (hasRelayMicron(text)) {
            if (stripMicron) {
                return MarkdownRenderer.renderBasic(stripRelayMicron(text));
            }
            return renderRelayMicronHtml(text);
        }
        return MarkdownRenderer.renderBasic(text);
    }
    function handleMessageHtmlClick(event) {
        const hex32 = /^[a-fA-F0-9]{32}$/;
        const routeName = resolveRoute()?.meta?.isPopout ? "nomadnetwork-popout" : "nomadnetwork";
        handleRichHtmlLinkClick(event, {
            onNomadUrl: (url) => {
                const [hash, ...pathParts] = url.split(":");
                const path = pathParts.join(":");
                if (!hex32.test(hash)) {
                    return;
                }
                resolveRouter().push({
                    name: routeName,
                    params: { destinationHash: hash },
                    query: { path },
                });
            },
            onLxmfAddress: (address) => {
                resolveRouter().push({
                    name: "messages",
                    params: { destinationHash: address },
                });
            },
            onGeo: (geoText) => {
                (exposedSetupState?.openGeoOnMap ?? openGeoOnMap)(geoText);
            },
            onRrcUrl: (uri) => {
                (exposedSetupState?.openRelayRoomLink ?? openRelayRoomLink)(uri);
            },
        });
    }
    async function openRelayRoomLink(uri) {
        const parsed = parseRelayUri(uri);
        if (!parsed) {
            ToastUtils.error(t("messages.relay_link_invalid"));
            return;
        }
        if (useConfigStore().config?.rrc_enabled === false) {
            ToastUtils.warning(t("messages.relay_link_disabled"));
            return;
        }
        try {
            const result = await applyRelayShareLink(parsed);
            await (exposedSetupState?.fetchHubs ?? fetchHubs)();
            view.value = "chat";
            expandedHubs.value[result.hub_hash] = true;
            if (result.room) {
                await (exposedSetupState?.selectRoom ?? selectRoom)(result.hub_hash, result.room);
            } else {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(result.hub_hash);
            }
            ToastUtils.success(t("messages.relay_link_opened"));
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("messages.relay_link_failed"));
        }
    }
    async function openGeoOnMap(geoText) {
        try {
            const { resolveGeoText } = await import("../../js/geoLinkify.js");
            const point = await resolveGeoText(geoText);
            if (!point) {
                ToastUtils.error(t("map.geo_parse_failed"));
                return;
            }
            resolveRouter().push({
                name: "map",
                query: {
                    lat: point.lat.toFixed(6),
                    lon: point.lon.toFixed(6),
                    zoom: "12",
                    label: String(geoText).trim(),
                },
            });
        } catch {
            ToastUtils.error(t("map.geo_parse_failed"));
        }
    }
    function formatHash(hash) {
        if (!hash) {
            return "-";
        }
        return Utils.formatDestinationHash(hash);
    }
    function timeAgo(datetime) {
        return Utils.formatTimeAgoForI18n(datetime);
    }
    function encodeRoom(room) {
        return encodeURIComponent(room);
    }
    function scheduleHubRefresh() {
        // Off-room RRC messages arrive per-room; a busy relay would
        // otherwise fire one REST request per message. Throttle to at
        // most one hubs fetch per window; the timer is not reset, so
        // continuous traffic still refreshes every window.
        if (relayChatInternal._hubRefreshTimer) {
            return;
        }
        relayChatInternal._hubRefreshTimer = setTimeout(() => {
            relayChatInternal._hubRefreshTimer = null;
            (exposedSetupState?.fetchHubs ?? fetchHubs)();
        }, 500);
    }
    function scheduleRoomReadMark(hubHash, room) {
        // Same throttling for the per-message read POST: collapse a
        // burst into one request per window per room.
        if (!hubHash || !room) {
            return;
        }
        (exposedSetupState?.clearLocalRoomUnread ?? clearLocalRoomUnread)(hubHash, room);
        const key = (exposedSetupState?.roomTrackKey ?? roomTrackKey)(hubHash, room);
        if (!relayChatInternal._readMarkTimers) {
            relayChatInternal._readMarkTimers = new Map();
        }
        if (relayChatInternal._readMarkTimers.has(key)) {
            return;
        }
        const timer = setTimeout(() => {
            relayChatInternal._readMarkTimers.delete(key);
            if (!(exposedSetupState?.isRoomGone ?? isRoomGone)(hubHash, room) && window.api) {
                window.api
                    .post(
                        apiPath(
                            `/rrc/hubs/${hubHash}/rooms/${(exposedSetupState?.encodeRoom ?? encodeRoom)(room)}/read`
                        )
                    )
                    .catch(() => {});
            }
            (exposedSetupState?.updateUnreadBadge ?? updateUnreadBadge)();
        }, 800);
        relayChatInternal._readMarkTimers.set(key, timer);
    }
    async function fetchHubs() {
        const seq = ++relayChatInternal._hubsFetchSeq;
        const identityHash = useConfigStore().config?.identity_hash || "";
        try {
            const response = await window.api.get(apiPath("/rrc/hubs"));
            if (seq !== relayChatInternal._hubsFetchSeq) {
                return;
            }
            const currentIdentity = useConfigStore().config?.identity_hash || "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            hubs.value = response.data?.hubs || [];
            hubsLoaded.value = true;
            // Tombstones only bridge the in-flight delete window. Once a
            // hub or room shows up in a fresh listing it is live again.
            for (const hub of hubs.value) {
                delete removedHubHashes.value[hub.hub_hash];
                for (const room of hub.known_rooms || []) {
                    delete removedRoomKeys.value[(exposedSetupState?.roomTrackKey ?? roomTrackKey)(hub.hub_hash, room)];
                }
            }
            // A hub deleted elsewhere leaves a stale selection behind,
            // every message/read call for it would 404 until cleared.
            if (selectedHubHash.value && !hubs.value.some((h) => h.hub_hash === selectedHubHash.value)) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(null);
            }
            if (!selectedHubHash.value && hubs.value.length > 0) {
                (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubs.value[0].hub_hash);
                expandedHubs.value[hubs.value[0].hub_hash] = true;
            }
            (exposedSetupState?.applyLocalMentionRooms ?? applyLocalMentionRooms)();
        } catch {
            // relay chat may be unavailable for this identity
        }
    }
    function selectHub(hubHash) {
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubHash);
    }
    function openSearchResult({ hubHash, room }) {
        if (!hubHash || !room) {
            return;
        }
        // Capture before the switch so backing out returns to Search.
        relayChatInternal._viewBeforeRoomOpen = view.value;
        view.value = "chat";
        (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        (exposedSetupState?.selectRoom ?? selectRoom)(hubHash, room);
    }
    function onBackFromRoom() {
        (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
        selectedRoom.value = null;
        unreadDividerSeq.value = null;
        composer.value = "";
        nickCycle.value = null;
        relayAtBottom.value = true;
        newMessagesBelow.value = 0;
        (exposedSetupState?.restoreViewAfterRoomClose ?? restoreViewAfterRoomClose)();
    }
    function restoreViewAfterRoomClose() {
        if (relayChatInternal._viewBeforeRoomOpen && relayChatInternal._viewBeforeRoomOpen !== view.value) {
            view.value = relayChatInternal._viewBeforeRoomOpen;
        }
        relayChatInternal._viewBeforeRoomOpen = null;
    }
    async function selectRoom(hubHash, room) {
        if (selectedRoom.value === null && relayChatInternal._viewBeforeRoomOpen == null) {
            relayChatInternal._viewBeforeRoomOpen = view.value;
        }
        // Menus anchor to a specific message or hub row. A room switch
        // leaves them pointing at stale state.
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        (exposedSetupState?.closeSidebarMenu ?? closeSidebarMenu)();
        // _setSelectedHub saves the draft under the old hub/room before
        // rebinding, so the composer text never lands in the new key.
        (exposedSetupState?.saveCurrentRoomDraft ?? saveCurrentRoomDraft)();
        (exposedSetupState?._setSelectedHub ?? _setSelectedHub)(hubHash);
        // Snapshot the unread count before markRoomRead clears it: the
        // divider sits above the first unread message once loaded.
        const hubBefore = hubs.value.find((h) => h.hub_hash === hubHash);
        const pendingUnread = hubBefore?.unread_counts?.[room] || 0;
        selectedRoom.value = room;
        expandedHubs.value[hubHash] = true;
        hasMorePrevious.value = false;
        unreadDividerSeq.value = null;
        expandedPresenceGroups.value = {};
        (exposedSetupState?._invalidateMessageTimelineCache ?? _invalidateMessageTimelineCache)();
        // Clear before fetch so only websocket arrivals during the request are merged back.
        messages.value = [];
        members.value = [];
        nickCycle.value = null;
        replyTarget.value = null;
        relayAtBottom.value = true;
        newMessagesBelow.value = 0;
        loadDraft((exposedSetupState?._relayDraftKey ?? _relayDraftKey)(hubHash, room));
        const seq = ++roomSelectSequence.value;
        try {
            const response = await rrcApi.getHubsRoomsMessages(
                hubHash,
                (exposedSetupState?.encodeRoom ?? encodeRoom)(room),
                {
                    params: { limit: RELAY_MESSAGES_INITIAL_PAGE_SIZE },
                }
            );
            if (seq !== roomSelectSequence.value) {
                return;
            }
            const loaded = (response.data?.messages || []).filter(
                (m) => !(exposedSetupState?.isIgnoredMsg ?? isIgnoredMsg)(m)
            );
            messages.value = mergeRelayMessages(loaded, messages.value);
            // Index into the fetched page only: websocket arrivals merged
            // during the request have newer seqs and must not shift the
            // unread boundary later than it really is.
            if (pendingUnread > 0 && loaded.length > 0) {
                // More unread than the loaded page: the boundary extends
                // above it, so the divider anchors on the first loaded row.
                const firstUnread = loaded[Math.max(0, loaded.length - pendingUnread)];
                unreadDividerSeq.value = typeof firstUnread?.seq === "number" ? firstUnread.seq : null;
            } else {
                unreadDividerSeq.value = null;
            }
            (exposedSetupState?.applyLocalHighlightFlags ?? applyLocalHighlightFlags)(messages.value);
            (exposedSetupState?._rebuildMessageTimelineCache ?? _rebuildMessageTimelineCache)();
            members.value = response.data?.members || [];
            hasMorePrevious.value = Boolean(response.data?.has_more);
            await (exposedSetupState?.hydrateRelayTranslationsFromCache ?? hydrateRelayTranslationsFromCache)();
            (exposedSetupState?.autoTranslateLoadedRelay ?? autoTranslateLoadedRelay)();
            (exposedSetupState?.scrollToBottom ?? scrollToBottom)();
            // Always dismiss unread for the opened room (including layout restore /
            // page navigation when the room was already selected).
            await (exposedSetupState?.markRoomRead ?? markRoomRead)(hubHash, room, { refreshHubs: true });
            (exposedSetupState?.persistRelayLayout ?? persistRelayLayout)();
        } catch {
            if (seq !== roomSelectSequence.value) {
                return;
            }
            hasMorePrevious.value = false;
        }
    }

    return {
        popoutChannel,
        applyPopoutRoute,
        applyRouteQuery,
        messageKey,
        formatDateDividerLabel,
        scrollToMessage,
        formatTime,
        renderMessageHtml,
        handleMessageHtmlClick,
        openRelayRoomLink,
        openGeoOnMap,
        formatHash,
        timeAgo,
        encodeRoom,
        scheduleHubRefresh,
        scheduleRoomReadMark,
        fetchHubs,
        selectHub,
        openSearchResult,
        onBackFromRoom,
        restoreViewAfterRoomClose,
        selectRoom,
    };
}
