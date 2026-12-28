// SPDX-License-Identifier: 0BSD
package com.meshchatx;

/**
 * JS bridge notification methods.
 */
final class MeshChatBridgeNotifications {
    void showNotification(String title, String body) {
        AndroidNotificationBridge.showInboundMessage(title, body, null, null);
    }

    void showMessageNotification(String title, String body, String destinationHash) {
        AndroidNotificationBridge.showInboundMessage(title, body, null, destinationHash);
    }

    void cancelMessageNotifications(String destinationHash) {
        AndroidNotificationBridge.cancelMessageNotifications(destinationHash);
    }

    void cancelAllMessageNotifications() {
        AndroidNotificationBridge.cancelAllMessageNotifications();
    }

    void setOpenConversationHashes(String csv) {
        AndroidNotificationBridge.setOpenConversationHashes(csv);
    }

    void setDoNotDisturbEnabled(boolean enabled) {
        AndroidNotificationBridge.setDoNotDisturbEnabled(enabled);
    }

    void showIncomingCallNotification(String callerName) {
        AndroidNotificationBridge.showIncomingCall(callerName, null);
    }

    void showMissedCallNotification(String title, String body) {
        AndroidNotificationBridge.showMissedCall(title, body, null);
    }

    void cancelIncomingCallNotification() {
        AndroidNotificationBridge.cancelIncomingCallNotification();
    }
}
