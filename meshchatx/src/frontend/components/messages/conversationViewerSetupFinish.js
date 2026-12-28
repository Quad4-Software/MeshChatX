// SPDX-License-Identifier: 0BSD AND MIT

import { buildConversationViewerExpose, conversationViewerExposeExtras } from "./conversationViewerExpose.js";
import { createConversationViewerLayoutSessionComputed } from "./conversationViewerLayoutSession.js";

export function finishConversationViewerSetup(bindings) {
    const conversationLayoutSession = createConversationViewerLayoutSessionComputed(bindings);
    const exposed = buildConversationViewerExpose(
        bindings.conversationBridge,
        conversationViewerExposeExtras(bindings)
    );
    return {
        conversationViewerLayout: bindings.conversationViewerLayout,
        conversationLayoutSession,
        isTelemetryHistoryModalOpen: bindings.isTelemetryHistoryModalOpen,
        showTelemetryInChat: bindings.showTelemetryInChat,
        contactsSearch: bindings.contactsSearch,
        isShareContactModalOpen: bindings.isShareContactModalOpen,
        strangerBannerDismissed: bindings.strangerBannerDismissed,
        newMessageText: bindings.newMessageText,
        mobileImageQualityOpen: bindings.mobileImageQualityOpen,
        emojiStickerTab: bindings.emojiStickerTab,
        activeStickerPackId: bindings.activeStickerPackId,
        translateTargetModalValue: bindings.translateTargetModalValue,
        newMessageDeliveryMethod: bindings.newMessageDeliveryMethod,
        composeAddress: bindings.composeAddress,
        isComposeInputFocused: bindings.isComposeInputFocused,
        peerTranslateAuto: bindings.peerTranslateAuto,
        isPaperMessageModalOpen: bindings.isPaperMessageModalOpen,
        isPaperMessageResultModalOpen: bindings.isPaperMessageResultModalOpen,
        generatedPaperMessageUri: bindings.generatedPaperMessageUri,
        isRawMessageModalOpen: bindings.isRawMessageModalOpen,
        onReactionPickerDragStart: bindings.conversationBridge.onReactionPickerDragStart,
        rawMessageData: bindings.rawMessageData,
        showMobileAttachmentMenu: bindings.showMobileAttachmentMenu,
        chatItems: bindings.chatItems,
        messageBubbleTranslation: bindings.messageBubbleTranslation,
        lxmfMessageAudioAttachmentCache: bindings.lxmfMessageAudioAttachmentCache,
        updateKeyboardInset: bindings.conversationBridge.updateKeyboardInset,
        exposed,
    };
}
