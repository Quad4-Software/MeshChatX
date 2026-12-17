// SPDX-License-Identifier: 0BSD

import { nextTick } from "vue";
import { copyableMessagePlainText, isMessageBodyTooLargeForDisplay } from "./conversationMessageHelpers.js";
import { useUnreadStore } from "../../js/stores/unreadStore";
import GlobalEmitter from "../../js/GlobalEmitter";
import NotificationUtils from "../../js/NotificationUtils";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";

function isMeshChatXAndroid() {
    return (
        window.MeshChatXAndroid &&
        typeof window.MeshChatXAndroid.getPlatform === "function" &&
        window.MeshChatXAndroid.getPlatform() === "android"
    );
}

function focusComposeInput() {
    nextTick(() => {
        const input = document.getElementById("compose-input");
        if (input) {
            input.focus();
        }
    });
}

function canShowCachedBubbleTranslation(chatItem) {
    if (!chatItem || chatItem.lxmf_message?.is_reaction) {
        return false;
    }
    const t = copyableMessagePlainText(chatItem);
    if (!t) {
        return false;
    }
    if (isMessageBodyTooLargeForDisplay(chatItem)) {
        return false;
    }
    return true;
}

async function markConversationAsRead(conversation, { force = false } = {}) {
    if (!conversation?.destination_hash) {
        return;
    }

    const wasUnread = conversation.is_unread === true;
    if (!wasUnread && !force) {
        return;
    }

    // Optimistic UI update, and roll back if the server call fails.
    conversation.is_unread = false;

    try {
        await window.api.post(apiPath(`/lxmf/conversations/${conversation.destination_hash}/mark-as-read`));
        GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
        NotificationUtils.clearMessageNotifications(conversation.destination_hash);
        if (wasUnread && useUnreadStore().unreadConversationsCount > 0) {
            useUnreadStore().unreadConversationsCount -= 1;
        }
    } catch (e) {
        conversation.is_unread = wasUnread;
        console.log(e);
    }
}

export { isMeshChatXAndroid, focusComposeInput, canShowCachedBubbleTranslation, markConversationAsRead };
