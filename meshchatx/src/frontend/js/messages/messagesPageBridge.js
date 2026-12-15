// SPDX-License-Identifier: 0BSD

export const messagesPageMethodImpl = {
    dismissUnreadForVisiblePanes() {},
    dismissUnreadForOpenDestination() {},
    syncUnreadCount() {},
    onComposeNewMessage() {},
    getConversations() {},
};
export const messagesPageStaticMethods = {
    dismissUnreadForVisiblePanes(...args) {
        return messagesPageMethodImpl.dismissUnreadForVisiblePanes(...args);
    },
    dismissUnreadForOpenDestination(...args) {
        return messagesPageMethodImpl.dismissUnreadForOpenDestination(...args);
    },
    syncUnreadCount(...args) {
        return messagesPageMethodImpl.syncUnreadCount(...args);
    },
    onComposeNewMessage(...args) {
        return messagesPageMethodImpl.onComposeNewMessage(...args);
    },
    getConversations(...args) {
        return messagesPageMethodImpl.getConversations(...args);
    },
};
