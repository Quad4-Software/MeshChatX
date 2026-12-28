// SPDX-License-Identifier: 0BSD

import { relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";
import { useRelayTranslationMembers } from "./useRelayTranslationMembers.js";
import { useRelayMessageActions } from "./useRelayMessageActions.js";
import { useRelayTranslationCache } from "./useRelayTranslationCache.js";
import { useRelayRoomRouting } from "./useRelayRoomRouting.js";

export function useRelayTranslation(options = {}) {
    const actions = useRelayMessageActions(options);
    const cache = useRelayTranslationCache(options);
    const routing = useRelayRoomRouting(options);
    const members = useRelayTranslationMembers({
        ...options,
        getExposedSetupState: () => exposedSetupState,
    });

    return {
        canMentionMessageAuthor: actions.canMentionMessageAuthor,
        replyWithQuoteFromMenu: actions.replyWithQuoteFromMenu,
        mentionUserFromMenu: actions.mentionUserFromMenu,
        copyMessageFromMenu: actions.copyMessageFromMenu,
        canDmMessageAuthor: actions.canDmMessageAuthor,
        copyAuthorHashFromMenu: actions.copyAuthorHashFromMenu,
        _relayTranslationCacheScope: cache._relayTranslationCacheScope,
        _relayTranslatePrefsKey: cache._relayTranslatePrefsKey,
        _readRelayTranslatePrefs: cache._readRelayTranslatePrefs,
        _persistRelayTranslatePrefs: cache._persistRelayTranslatePrefs,
        _persistTranslateTargetLang: cache._persistTranslateTargetLang,
        canTranslateRelayMessage: cache.canTranslateRelayMessage,
        defaultRelayTranslatePair: cache.defaultRelayTranslatePair,
        closeRelayTranslateBar: cache.closeRelayTranslateBar,
        onRelayTranslateBarClickOutside: cache.onRelayTranslateBarClickOutside,
        openRelayTranslateFromMenu: cache.openRelayTranslateFromMenu,
        autoTranslateLoadedRelay: cache.autoTranslateLoadedRelay,
        _maybeAutoTranslateRelay: cache._maybeAutoTranslateRelay,
        onRelayOlderMessages: cache.onRelayOlderMessages,
        relayMessageTranslation: cache.relayMessageTranslation,
        relayMessageDisplayText: cache.relayMessageDisplayText,
        toggleRelayMessageOriginal: cache.toggleRelayMessageOriginal,
        kickUserFromMenu: cache.kickUserFromMenu,
        banUserFromMenu: cache.banUserFromMenu,
        insertMention: cache.insertMention,
        popoutChannel: routing.popoutChannel,
        applyPopoutRoute: routing.applyPopoutRoute,
        applyRouteQuery: routing.applyRouteQuery,
        messageKey: routing.messageKey,
        formatDateDividerLabel: routing.formatDateDividerLabel,
        scrollToMessage: routing.scrollToMessage,
        displayName: members.displayName,
        colorForHash: members.colorForHash,
        nameStyle: members.nameStyle,
        memberInitial: members.memberInitial,
        memberAvatarStyle: members.memberAvatarStyle,
        onMemberContextMenu: members.onMemberContextMenu,
        formatTime: routing.formatTime,
        renderMessageHtml: routing.renderMessageHtml,
        handleMessageHtmlClick: routing.handleMessageHtmlClick,
        formatHash: routing.formatHash,
        timeAgo: routing.timeAgo,
        encodeRoom: routing.encodeRoom,
        scheduleHubRefresh: routing.scheduleHubRefresh,
        scheduleRoomReadMark: routing.scheduleRoomReadMark,
        selectHub: routing.selectHub,
        openSearchResult: routing.openSearchResult,
        onBackFromRoom: routing.onBackFromRoom,
        restoreViewAfterRoomClose: routing.restoreViewAfterRoomClose,
        dmUserFromMenu: actions.dmUserFromMenu,
        loadTranslationPacks: cache.loadTranslationPacks,
        hydrateRelayTranslationsFromCache: cache.hydrateRelayTranslationsFromCache,
        toggleRelayComposeTranslate: cache.toggleRelayComposeTranslate,
        confirmRelayTranslate: cache.confirmRelayTranslate,
        applyRelayComposeTranslation: cache.applyRelayComposeTranslation,
        translateRelayMessageFromMenu: cache.translateRelayMessageFromMenu,
        applyRelayMessageTranslation: cache.applyRelayMessageTranslation,
        sendModerationCommand: cache.sendModerationCommand,
        copyMemberHash: members.copyMemberHash,
        openMemberDm: members.openMemberDm,
        openRelayRoomLink: routing.openRelayRoomLink,
        openGeoOnMap: routing.openGeoOnMap,
        fetchHubs: routing.fetchHubs,
        selectRoom: routing.selectRoom,
    };
}
