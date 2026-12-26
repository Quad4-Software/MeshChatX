// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { apiPath, STORAGE_KEYS } from "../../js/constants";
import * as rrcApi from "../../js/api/rrc.js";
import Utils from "../../js/Utils";
import MarkdownRenderer from "../../js/MarkdownRenderer.js";
import { hasRelayMicron, renderRelayMicronHtml, stripRelayMicron } from "../../js/relay/relayMicron.js";
import ToastUtils from "../../js/ToastUtils";
import { copyTextToClipboard } from "../../js/clipboardUtils.js";
import {
    mergeRelayMessages,
    relayMessageKey,
    RELAY_MESSAGES_INITIAL_PAGE_SIZE,
} from "../../js/relayMessageTimeline.js";
import {
    loadTranslationService,
    _relayDraftKey,
    orderedRoomsFor,
    _persistTranslateTargetLang,
    roomTrackKey,
} from "../../js/relay/relayChatPageFormat.js";
const NAME_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];
import { messageKey } from "./relayMessageText.js";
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

export function useRelayTranslation(options = {}) {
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

    function canMentionMessageAuthor(msg) {
        if (!msg || !selectedHub.value) {
            return false;
        }
        const name = (exposedSetupState?.displayName ?? displayName)(msg);
        return Boolean(name && msg.kind === "msg");
    }
    function replyWithQuoteFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        if (!msg) {
            return;
        }
        replyTarget.value = {
            author: (exposedSetupState?.displayName ?? displayName)(msg),
            text: String(msg.text || ""),
        };
        nextTick(() => composerInput.value?.focus?.());
    }
    function mentionUserFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        if (msg) {
            (exposedSetupState?.insertMention ?? insertMention)((exposedSetupState?.displayName ?? displayName)(msg));
        }
    }
    function copyMessageFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        if (!msg?.text) {
            return;
        }
        try {
            navigator.clipboard.writeText(msg.text);
            ToastUtils.success(t("common.copied"));
        } catch {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
    function canDmMessageAuthor(msg) {
        const own = useConfigStore().config?.identity_hash || "";
        return Boolean(msg && msg.src && msg.kind !== "system" && msg.src !== own);
    }
    async function dmUserFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        if (msg?.src) {
            await (exposedSetupState?.openMemberDm ?? openMemberDm)({ hash: msg.src });
        }
    }
    function copyAuthorHashFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        if (!msg?.src) {
            return;
        }
        try {
            navigator.clipboard.writeText(msg.src);
            ToastUtils.success(t("common.copied"));
        } catch {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
    async function loadTranslationPacks() {
        try {
            const TranslationService = await loadTranslationService();
            translationPacks.value = await TranslationService.listPacks();
        } catch (e) {
            console.error("Failed to load translation packs:", e);
            translationPacks.value = [];
        }
        if (messages.value.length) {
            await (exposedSetupState?.hydrateRelayTranslationsFromCache ?? hydrateRelayTranslationsFromCache)();
        }
    }
    function _relayTranslationCacheScope() {
        const hub = selectedHubHash.value;
        const room = selectedRoom.value;
        if (!hub || !room) {
            return "";
        }
        return `relay:${String(hub).toLowerCase()}:${room}`;
    }
    function _relayTranslatePrefsKey() {
        const hub = selectedHubHash.value;
        const room = selectedRoom.value;
        if (!hub || !room) {
            return null;
        }
        return STORAGE_KEYS.RELAY_TRANSLATE_PREFS_PREFIX + String(hub).toLowerCase() + "." + encodeURIComponent(room);
    }
    function _readRelayTranslatePrefs() {
        const key = (exposedSetupState?._relayTranslatePrefsKey ?? _relayTranslatePrefsKey)();
        if (!key) {
            return null;
        }
        try {
            const parsed = JSON.parse(localStorage.getItem(key) || "null");
            if (parsed && typeof parsed === "object") {
                return {
                    pair:
                        String(parsed.pair || "")
                            .toLowerCase()
                            .slice(0, 4) || null,
                    auto: parsed.auto === true,
                };
            }
        } catch {
            /* empty */
        }
        return null;
    }
    function _persistRelayTranslatePrefs(pair, auto) {
        const key = (exposedSetupState?._relayTranslatePrefsKey ?? _relayTranslatePrefsKey)();
        const pairNorm = String(pair || "")
            .toLowerCase()
            .slice(0, 4);
        if (!key || pairNorm.length < 4) {
            return;
        }
        try {
            localStorage.setItem(key, JSON.stringify({ pair: pairNorm, auto: auto === true }));
        } catch {
            /* empty */
        }
    }
    function _persistTranslateTargetLang(pair) {
        const pairNorm = String(pair || "")
            .toLowerCase()
            .slice(0, 4);
        if (pairNorm.length < 4) {
            return;
        }
        try {
            localStorage.setItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG, pairNorm);
        } catch {
            /* empty */
        }
    }
    async function hydrateRelayTranslationsFromCache(onlyMessages) {
        const prefs = (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)();
        let pair = prefs?.pair || "";
        if (!pair) {
            try {
                const saved = localStorage.getItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG);
                if (saved && /^[a-zA-Z]{4}$/.test(saved)) {
                    pair = saved.toLowerCase();
                }
            } catch {
                /* empty */
            }
        }
        if (!pair) {
            pair = (exposedSetupState?.defaultRelayTranslatePair ?? defaultRelayTranslatePair)();
        }
        if (!pair || pair.length < 4) {
            return;
        }
        const scope = (exposedSetupState?._relayTranslationCacheScope ?? _relayTranslationCacheScope)();
        if (!scope) {
            return;
        }
        const pairNorm = pair.slice(0, 4);
        const source = pairNorm.slice(0, 2);
        const target = pairNorm.slice(2, 4);
        const list = onlyMessages || messages.value;
        const seq = roomSelectSequence.value;
        const identityHash = useConfigStore().config?.identity_hash || "";
        const hub = selectedHubHash.value;
        const room = selectedRoom.value;
        for (const msg of list) {
            if (!msg || msg.kind !== "msg" || !msg.text) {
                continue;
            }
            const key = (exposedSetupState?.messageKey ?? messageKey)(msg);
            if (!key || messageTranslations.value[key]) {
                continue;
            }
            const contentFp = contentFingerprint(msg.text);
            const cached = await getCachedTranslation({
                scope,
                messageHash: key,
                pair: pairNorm,
                contentFp,
            });
            if (
                seq !== roomSelectSequence.value ||
                (useConfigStore().config?.identity_hash || "") !== identityHash ||
                selectedHubHash.value !== hub ||
                selectedRoom.value !== room
            ) {
                return;
            }
            if (!cached?.translatedText) {
                continue;
            }
            messageTranslations.value[key] = {
                loading: false,
                text: cached.translatedText,
                from: cached.resolvedSourceLang || source,
                to: cached.targetLang || target,
                showOriginal: false,
            };
        }
    }
    function canTranslateRelayMessage(msg) {
        return translationPacks.value.length > 0 && Boolean(msg?.text) && msg.kind === "msg";
    }
    function defaultRelayTranslatePair() {
        const packPairs = (translationPacks.value || []).map((p) => String(p.pair || "").toLowerCase());
        const prefs = (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)();
        if (prefs?.pair && packPairs.includes(prefs.pair)) {
            return prefs.pair;
        }
        try {
            const saved = String(localStorage.getItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG) || "").toLowerCase();
            if (saved && packPairs.includes(saved)) {
                return saved;
            }
        } catch {
            /* empty */
        }
        return packPairs[0] || "";
    }
    function closeRelayTranslateBar(force = false) {
        if (!force && isTranslateTargetModalWorking.value) {
            return;
        }
        translateTargetBarOpen.value = false;
        translateTargetModalContext.value = null;
    }
    function onRelayTranslateBarClickOutside() {
        if (isTranslateTargetModalWorking.value) {
            return;
        }
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        if (now < bubbleTranslateBarIgnoreOutsideUntil.value) {
            return;
        }
        if (translateTargetModalContext.value?.type === "bubble") {
            (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)();
        }
    }
    function openRelayTranslateFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        if (!msg || !(exposedSetupState?.canTranslateRelayMessage ?? canTranslateRelayMessage)(msg)) {
            return;
        }
        const open = async () => {
            if (!translationPacks.value.length) {
                await (exposedSetupState?.loadTranslationPacks ?? loadTranslationPacks)();
            }
            if (!(exposedSetupState?.canTranslateRelayMessage ?? canTranslateRelayMessage)(msg)) {
                return;
            }
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            bubbleTranslateBarIgnoreOutsideUntil.value = now + 500;
            translateTargetModalContext.value = { type: "bubble", msg };
            translateTargetModalValue.value = (
                exposedSetupState?.defaultRelayTranslatePair ?? defaultRelayTranslatePair
            )();
            relayTranslateAuto.value =
                (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)()?.auto === true;
            translateTargetBarOpen.value = true;
        };
        queueMicrotask(() => {
            void open();
        });
    }
    async function toggleRelayComposeTranslate() {
        if (translateTargetBarOpen.value && translateTargetModalContext.value?.type === "compose") {
            (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)();
            return;
        }
        if (!composer.value.trim() || isTranslatingComposer.value) {
            return;
        }
        if (!translationPacks.value.length) {
            await (exposedSetupState?.loadTranslationPacks ?? loadTranslationPacks)();
        }
        translateTargetModalContext.value = { type: "compose" };
        translateTargetModalValue.value = (exposedSetupState?.defaultRelayTranslatePair ?? defaultRelayTranslatePair)();
        translateTargetBarOpen.value = true;
    }
    async function confirmRelayTranslate() {
        if (isTranslateTargetModalWorking.value || !translateTargetSelectOptions.value.length) {
            return;
        }
        const targetLang = translateTargetModalValue.value;
        const ctx = translateTargetModalContext.value;
        if (!ctx) {
            return;
        }
        isTranslateTargetModalWorking.value = true;
        try {
            (exposedSetupState?._persistTranslateTargetLang ?? _persistTranslateTargetLang)(targetLang);
            if (ctx.type === "compose") {
                await (exposedSetupState?.applyRelayComposeTranslation ?? applyRelayComposeTranslation)(targetLang);
            } else if (ctx.type === "bubble" && ctx.msg) {
                await (exposedSetupState?.applyRelayMessageTranslation ?? applyRelayMessageTranslation)(
                    ctx.msg,
                    targetLang
                );
                (exposedSetupState?._persistRelayTranslatePrefs ?? _persistRelayTranslatePrefs)(
                    targetLang,
                    relayTranslateAuto.value
                );
                if (relayTranslateAuto.value) {
                    (exposedSetupState?.autoTranslateLoadedRelay ?? autoTranslateLoadedRelay)();
                }
            }
            (exposedSetupState?.closeRelayTranslateBar ?? closeRelayTranslateBar)(true);
        } catch (e) {
            console.error(e);
        } finally {
            isTranslateTargetModalWorking.value = false;
        }
    }
    async function applyRelayComposeTranslation(targetPair) {
        if (!composer.value.trim()) {
            return;
        }
        const pair = String(targetPair || "")
            .toLowerCase()
            .slice(0, 4);
        if (pair.length < 4) {
            return;
        }
        isTranslatingComposer.value = true;
        const sourceText = composer.value;
        const hub = selectedHubHash.value;
        const room = selectedRoom.value;
        const identityHash = useConfigStore().config?.identity_hash || "";
        const seq = roomSelectSequence.value;
        try {
            const TranslationService = await loadTranslationService();
            const result = await TranslationService.translate({
                from: pair.slice(0, 2),
                to: pair.slice(2, 4),
                text: sourceText,
            });
            if (
                result?.target?.text &&
                composer.value === sourceText &&
                selectedHubHash.value === hub &&
                selectedRoom.value === room &&
                (useConfigStore().config?.identity_hash || "") === identityHash &&
                seq === roomSelectSequence.value
            ) {
                composer.value = result.target.text;
            }
        } catch (e) {
            console.error("Relay compose translation failed:", e);
            ToastUtils.error(t("messages.translation_failed"));
            throw e;
        } finally {
            isTranslatingComposer.value = false;
        }
    }
    async function translateRelayMessageFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        await (exposedSetupState?.applyRelayMessageTranslation ?? applyRelayMessageTranslation)(
            msg,
            (exposedSetupState?.defaultRelayTranslatePair ?? defaultRelayTranslatePair)()
        );
    }
    async function applyRelayMessageTranslation(msg, targetPair, options = {}) {
        if (!msg?.text) {
            return;
        }
        const pairNorm = String(targetPair || "")
            .toLowerCase()
            .slice(0, 4);
        if (pairNorm.length < 4) {
            return;
        }
        const source = pairNorm.slice(0, 2);
        const target = pairNorm.slice(2, 4);
        const key = (exposedSetupState?.messageKey ?? messageKey)(msg);
        const scope = (exposedSetupState?._relayTranslationCacheScope ?? _relayTranslationCacheScope)();
        const contentFp = contentFingerprint(msg.text);
        if (scope) {
            const cached = await getCachedTranslation({
                scope,
                messageHash: key,
                pair: pairNorm,
                contentFp,
            });
            if (cached?.translatedText) {
                messageTranslations.value[key] = {
                    loading: false,
                    text: cached.translatedText,
                    from: cached.resolvedSourceLang || source,
                    to: cached.targetLang || target,
                    showOriginal: false,
                };
                return;
            }
        }
        messageTranslations.value[key] = {
            loading: true,
            text: "",
            from: source,
            to: target,
            showOriginal: false,
        };
        try {
            const TranslationService = await loadTranslationService();
            const result = await TranslationService.translate({
                from: source,
                to: target,
                text: msg.text,
            });
            const translatedText = result?.target?.text || "";
            messageTranslations.value[key] = {
                loading: false,
                text: translatedText,
                from: source,
                to: target,
                showOriginal: false,
            };
            if (scope && translatedText) {
                await putCachedTranslation({
                    scope,
                    messageHash: key,
                    pair: pairNorm,
                    contentFp,
                    translatedText,
                    targetLang: target,
                    resolvedSourceLang: source,
                });
            }
        } catch (e) {
            console.error("Relay translation failed:", e);
            delete messageTranslations.value[key];
            if (!options.silent) {
                ToastUtils.error(t("messages.translation_failed"));
            }
        }
    }
    function autoTranslateLoadedRelay() {
        const prefs = (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)();
        if (!prefs?.auto || !prefs.pair || !translationPacks.value.length) {
            return;
        }
        const pending = messages.value
            .filter(
                (msg) =>
                    msg?.kind === "msg" &&
                    msg.text &&
                    !(exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg) &&
                    !messageTranslations.value[(exposedSetupState?.messageKey ?? messageKey)(msg)]
            )
            .slice(-15);
        for (const msg of pending) {
            void (exposedSetupState?.applyRelayMessageTranslation ?? applyRelayMessageTranslation)(msg, prefs.pair, {
                silent: true,
            });
        }
    }
    function _maybeAutoTranslateRelay(msg) {
        const prefs = (exposedSetupState?._readRelayTranslatePrefs ?? _readRelayTranslatePrefs)();
        if (!prefs?.auto || !prefs.pair || !translationPacks.value.length) {
            return;
        }
        if (
            !msg ||
            msg.kind !== "msg" ||
            !msg.text ||
            (exposedSetupState?.isOwnRelayMessage ?? isOwnRelayMessage)(msg)
        ) {
            return;
        }
        if (messageTranslations.value[(exposedSetupState?.messageKey ?? messageKey)(msg)]) {
            return;
        }
        void (exposedSetupState?.applyRelayMessageTranslation ?? applyRelayMessageTranslation)(msg, prefs.pair, {
            silent: true,
        });
    }
    function onRelayOlderMessages(msgs) {
        void (exposedSetupState?.hydrateRelayTranslationsFromCache ?? hydrateRelayTranslationsFromCache)(msgs);
    }
    function relayMessageTranslation(msg) {
        return messageTranslations.value[(exposedSetupState?.messageKey ?? messageKey)(msg)] || null;
    }
    function relayMessageDisplayText(msg) {
        const tr = (exposedSetupState?.relayMessageTranslation ?? relayMessageTranslation)(msg);
        if (tr && tr.text && !tr.showOriginal && !tr.loading) {
            return tr.text;
        }
        return msg.text;
    }
    function toggleRelayMessageOriginal(msg) {
        const key = (exposedSetupState?.messageKey ?? messageKey)(msg);
        const tr = messageTranslations.value[key];
        if (tr) {
            tr.showOriginal = !tr.showOriginal;
        }
    }
    async function sendModerationCommand(template, msg) {
        if (!selectedHub.value || !selectedRoom.value || !msg) {
            return;
        }
        // Prefer identity hash so spaced/ambiguous nicks cannot mis-target.
        const target =
            typeof msg.src === "string" && /^[a-fA-F0-9]{8,64}$/.test(msg.src.trim())
                ? msg.src.trim().toLowerCase()
                : (exposedSetupState?.displayName ?? displayName)(msg);
        // A nick containing whitespace cannot fill {target} without
        // splitting into extra command args. Refuse rather than
        // mis-target.
        if (!target || /\s/.test(target)) {
            ToastUtils.error(t("relay_chat.action_failed"));
            return;
        }
        const room = selectedRoom.value;
        const text = template.replace("{room}", room).replace("{target}", target);
        try {
            await window.api.post(apiPath(`/rrc/hubs/${selectedHubHash.value}/command`), {
                text,
                room,
            });
            ToastUtils.success(t("common.success"));
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }
    function kickUserFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        (exposedSetupState?.sendModerationCommand ?? sendModerationCommand)("/kick {room} {target}", msg);
    }
    function banUserFromMenu() {
        const msg = messageMenu.value.msg;
        (exposedSetupState?.closeMessageMenu ?? closeMessageMenu)();
        (exposedSetupState?.sendModerationCommand ?? sendModerationCommand)("/ban {room} add {target}", msg);
    }
    function insertMention(name) {
        if (!name) {
            return;
        }
        const mention = "@" + name.replace(/\s/g, "") + " ";
        const cur = composer.value || "";
        composer.value = cur + (cur && !cur.endsWith(" ") ? " " : "") + mention;
        nextTick(() => {
            const el = composerInput.value;
            if (el && typeof el.focus === "function") {
                el.focus();
            }
        });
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
    function displayName(msg) {
        if (msg.nick) {
            return msg.nick;
        }
        if (msg.src) {
            return msg.src.slice(0, 12);
        }
        return t("relay_chat.system");
    }
    function colorForHash(hash) {
        if (!hash) {
            return "inherit";
        }
        let sum = 0;
        for (let i = 0; i < hash.length; i++) {
            sum = (sum + hash.charCodeAt(i)) % NAME_COLORS.length;
        }
        return NAME_COLORS[sum];
    }
    function nameStyle(msg) {
        return { color: (exposedSetupState?.colorForHash ?? colorForHash)(msg.src) };
    }
    function memberInitial(name) {
        const ch = String(name || "")
            .trim()
            .match(/[a-zA-Z0-9]/);
        return ch ? ch[0].toUpperCase() : "?";
    }
    function memberAvatarStyle(hash) {
        const color = (exposedSetupState?.colorForHash ?? colorForHash)(hash);
        return { backgroundColor: `${color}26`, color };
    }
    function onMemberContextMenu(event, member) {
        if (!shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        (exposedSetupState?.copyMemberHash ?? copyMemberHash)(member);
    }
    async function copyMemberHash(member) {
        if (!member?.hash) {
            return;
        }
        const ok = await copyTextToClipboard(member.hash);
        if (ok) {
            ToastUtils.success(t("relay_chat.copy_hash"));
        } else {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
    async function openMemberDm(member) {
        const hash = member?.hash;
        if (!hash || memberDmLoadingHash.value) {
            return;
        }
        const router = resolveRouter();
        memberDmLoadingHash.value = hash;
        try {
            const res = await window.api.get(apiPath(`/identity/${hash}/lxmf-address`));
            const lxmf = res?.data?.lxmf_destination_hash;
            if (!lxmf) {
                throw new Error(t("relay_chat.dm_no_lxmf"));
            }
            if (!res.data.has_path) {
                try {
                    await window.api.post(apiPath(`/destination/${lxmf}/path`));
                } catch {
                    // path request best-effort. The messages page retries on send
                }
            }
            router?.push({
                name: "messages",
                params: { destinationHash: lxmf },
            });
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || e.message || t("relay_chat.dm_failed"));
        } finally {
            memberDmLoadingHash.value = null;
        }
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
        onRelayOlderMessages,
        relayMessageTranslation,
        relayMessageDisplayText,
        toggleRelayMessageOriginal,
        kickUserFromMenu,
        banUserFromMenu,
        insertMention,
        popoutChannel,
        applyPopoutRoute,
        applyRouteQuery,
        messageKey,
        formatDateDividerLabel,
        scrollToMessage,
        displayName,
        colorForHash,
        nameStyle,
        memberInitial,
        memberAvatarStyle,
        onMemberContextMenu,
        formatTime,
        renderMessageHtml,
        handleMessageHtmlClick,
        formatHash,
        timeAgo,
        encodeRoom,
        scheduleHubRefresh,
        scheduleRoomReadMark,
        selectHub,
        openSearchResult,
        onBackFromRoom,
        restoreViewAfterRoomClose,
        dmUserFromMenu,
        loadTranslationPacks,
        hydrateRelayTranslationsFromCache,
        toggleRelayComposeTranslate,
        confirmRelayTranslate,
        applyRelayComposeTranslation,
        translateRelayMessageFromMenu,
        applyRelayMessageTranslation,
        sendModerationCommand,
        copyMemberHash,
        openMemberDm,
        openRelayRoomLink,
        openGeoOnMap,
        fetchHubs,
        selectRoom,
    };
}
