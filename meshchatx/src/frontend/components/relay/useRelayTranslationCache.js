// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { apiPath, STORAGE_KEYS } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";
import { loadTranslationService } from "../../js/relay/relayChatPageFormat.js";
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

export function useRelayTranslationCache(options = {}) {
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
    function closeMessageMenu(...args) {
        return invokeRelayChatExposedMethod("closeMessageMenu", args);
    }
    function messageKey(...args) {
        return invokeRelayChatExposedMethod("messageKey", args);
    }
    function displayName(...args) {
        return invokeRelayChatExposedMethod("displayName", args);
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

    return {
        loadTranslationPacks,
        _relayTranslationCacheScope,
        _relayTranslatePrefsKey,
        _readRelayTranslatePrefs,
        _persistRelayTranslatePrefs,
        _persistTranslateTargetLang,
        hydrateRelayTranslationsFromCache,
        canTranslateRelayMessage,
        defaultRelayTranslatePair,
        closeRelayTranslateBar,
        onRelayTranslateBarClickOutside,
        openRelayTranslateFromMenu,
        toggleRelayComposeTranslate,
        confirmRelayTranslate,
        applyRelayComposeTranslation,
        translateRelayMessageFromMenu,
        applyRelayMessageTranslation,
        autoTranslateLoadedRelay,
        _maybeAutoTranslateRelay,
        onRelayOlderMessages,
        relayMessageTranslation,
        relayMessageDisplayText,
        toggleRelayMessageOriginal,
        sendModerationCommand,
        kickUserFromMenu,
        banUserFromMenu,
        insertMention,
    };
}
