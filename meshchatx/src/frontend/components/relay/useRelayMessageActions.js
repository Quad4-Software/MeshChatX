// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import ToastUtils from "../../js/ToastUtils";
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

export function useRelayMessageActions(options = {}) {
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
    function insertMention(...args) {
        return invokeRelayChatExposedMethod("insertMention", args);
    }
    function displayName(...args) {
        return invokeRelayChatExposedMethod("displayName", args);
    }
    function openMemberDm(...args) {
        return invokeRelayChatExposedMethod("openMemberDm", args);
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

    return {
        canMentionMessageAuthor,
        replyWithQuoteFromMenu,
        mentionUserFromMenu,
        copyMessageFromMenu,
        canDmMessageAuthor,
        dmUserFromMenu,
        copyAuthorHashFromMenu,
    };
}
