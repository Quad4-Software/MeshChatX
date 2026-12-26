// SPDX-License-Identifier: 0BSD

const MAX_WEB_NOTIFICATIONS_PER_PEER = 20;

class NotificationUtils {
    /** @type {Map<string, { close: () => void }[]>} */
    static _webMessageNotifications = new Map();

    static _requestWebNotification(create) {
        if (
            typeof Notification === "undefined" ||
            typeof Notification.requestPermission !== "function" ||
            typeof window === "undefined" ||
            typeof window.Notification !== "function"
        ) {
            return;
        }
        Promise.resolve(Notification.requestPermission())
            .then((result) => {
                if (result === "granted") {
                    create();
                }
            })
            .catch(() => {
                // ignore denied or unsupported notification requests
            });
    }

    static _isAndroid() {
        return Boolean(
            typeof window !== "undefined" &&
            window.MeshChatXAndroid &&
            typeof window.MeshChatXAndroid.getPlatform === "function" &&
            window.MeshChatXAndroid.getPlatform() === "android"
        );
    }

    /**
     * Android OS message notifs are owned by the Python push bridge.
     * @returns {boolean}
     */
    static ownsOsMessageNotifications() {
        return !NotificationUtils._isAndroid();
    }

    static _normalizeHash(destinationHash) {
        if (destinationHash == null) {
            return "";
        }
        return String(destinationHash).trim().toLowerCase();
    }

    static _messageTag(destinationHash) {
        const h = NotificationUtils._normalizeHash(destinationHash);
        return h ? `lxmf-${h}` : "new_message";
    }

    static _trackWebNotification(destinationHash, notification) {
        const key = NotificationUtils._normalizeHash(destinationHash) || "__untagged__";
        let list = NotificationUtils._webMessageNotifications.get(key);
        if (!list) {
            list = [];
            NotificationUtils._webMessageNotifications.set(key, list);
        }
        list.push(notification);
        while (list.length > MAX_WEB_NOTIFICATIONS_PER_PEER) {
            const oldest = list.shift();
            try {
                oldest?.close?.();
            } catch {
                // ignore
            }
        }
    }

    static showIncomingCallNotification(callerName) {
        if (!NotificationUtils.ownsOsMessageNotifications()) {
            return;
        }
        if (window.desktop) {
            window.desktop.showNotification(
                "Incoming Call",
                callerName ? `${callerName} is calling you.` : "Someone is calling you."
            );
            return;
        }
        if (NotificationUtils._isAndroid()) {
            window.MeshChatXAndroid.showIncomingCallNotification(callerName || "Someone");
            return;
        }
        NotificationUtils._requestWebNotification(() => {
            new window.Notification("Incoming Call", {
                body: callerName ? `${callerName} is calling you.` : "Someone is calling you.",
                tag: "incoming_telephone_call",
            });
        });
    }

    static showMissedCallNotification(from) {
        if (!NotificationUtils.ownsOsMessageNotifications()) {
            return;
        }
        if (window.desktop) {
            window.desktop.showNotification("Missed Call", `You missed a call from ${from}.`);
            return;
        }
        if (NotificationUtils._isAndroid()) {
            window.MeshChatXAndroid.showMissedCallNotification("Missed Call", `You missed a call from ${from}.`);
            return;
        }
        NotificationUtils._requestWebNotification(() => {
            new window.Notification("Missed Call", {
                body: `You missed a call from ${from}.`,
                tag: "missed_call",
            });
        });
    }

    static showNewVoicemailNotification(from) {
        if (window.desktop) {
            window.desktop.showNotification("New Voicemail", `You have a new voicemail from ${from}.`);
            return;
        }
        if (NotificationUtils._isAndroid()) {
            window.MeshChatXAndroid.showNotification("New Voicemail", `You have a new voicemail from ${from}.`);
            return;
        }
        NotificationUtils._requestWebNotification(() => {
            new window.Notification("New Voicemail", {
                body: `You have a new voicemail from ${from}.`,
                tag: "new_voicemail",
            });
        });
    }

    /**
     * @param {string} from
     * @param {string} content
     * @param {boolean} [silent]
     * @param {string|null} [destinationHash]
     */
    static showNewMessageNotification(from, content, silent = false, destinationHash = null) {
        if (!NotificationUtils.ownsOsMessageNotifications()) {
            return;
        }
        const body = from ? `${from}: ${content || "Sent a message."}` : "Someone sent you a message.";
        const hash = NotificationUtils._normalizeHash(destinationHash);

        if (window.desktop) {
            if (typeof window.desktop.showNotification === "function") {
                window.desktop.showNotification("New Message", body, silent, hash || null);
            }
            return;
        }

        NotificationUtils._requestWebNotification(() => {
            const notification = new window.Notification("New Message", {
                body,
                tag: NotificationUtils._messageTag(hash),
                silent: Boolean(silent),
            });
            NotificationUtils._trackWebNotification(hash, notification);
            notification.onclose = () => {
                const key = hash || "__untagged__";
                const list = NotificationUtils._webMessageNotifications.get(key);
                if (!list) {
                    return;
                }
                const idx = list.indexOf(notification);
                if (idx >= 0) {
                    list.splice(idx, 1);
                }
                if (list.length === 0) {
                    NotificationUtils._webMessageNotifications.delete(key);
                }
            };
        });
    }

    /**
     * Clear OS message notifications for a peer, or all when hash is empty.
     * @param {string|null|undefined} [destinationHash]
     */
    static clearMessageNotifications(destinationHash) {
        const hash = NotificationUtils._normalizeHash(destinationHash);

        if (window.desktop && typeof window.desktop.closeMessageNotifications === "function") {
            window.desktop.closeMessageNotifications(hash || null);
        }

        if (NotificationUtils._isAndroid()) {
            if (hash && typeof window.MeshChatXAndroid.cancelMessageNotifications === "function") {
                window.MeshChatXAndroid.cancelMessageNotifications(hash);
            } else if (!hash && typeof window.MeshChatXAndroid.cancelAllMessageNotifications === "function") {
                window.MeshChatXAndroid.cancelAllMessageNotifications();
            }
        }

        if (hash) {
            const list = NotificationUtils._webMessageNotifications.get(hash) || [];
            for (const n of list.slice()) {
                try {
                    n.close();
                } catch {
                    // ignore
                }
            }
            NotificationUtils._webMessageNotifications.delete(hash);
            return;
        }

        for (const [, list] of NotificationUtils._webMessageNotifications) {
            for (const n of list.slice()) {
                try {
                    n.close();
                } catch {
                    // ignore
                }
            }
        }
        NotificationUtils._webMessageNotifications.clear();
    }

    static clearAllMessageNotifications() {
        NotificationUtils.clearMessageNotifications(null);
    }

    /**
     * Sync open peers + DND into the Android Python push bridge via Java.
     * @param {string[]} hashes
     * @param {boolean} [dndEnabled]
     */
    static syncAndroidNotificationContext(hashes, dndEnabled = false) {
        if (!NotificationUtils._isAndroid()) {
            return;
        }
        try {
            if (typeof window.MeshChatXAndroid.setOpenConversationHashes === "function") {
                const joined = (hashes || [])
                    .map((h) => NotificationUtils._normalizeHash(h))
                    .filter(Boolean)
                    .join(",");
                window.MeshChatXAndroid.setOpenConversationHashes(joined);
            }
            if (typeof window.MeshChatXAndroid.setDoNotDisturbEnabled === "function") {
                window.MeshChatXAndroid.setDoNotDisturbEnabled(Boolean(dndEnabled));
            }
        } catch (e) {
            console.error("Failed to sync Android notification context", e);
        }
    }

    static cancelIncomingCallNotification() {
        if (NotificationUtils._isAndroid()) {
            window.MeshChatXAndroid.cancelIncomingCallNotification();
        }
    }
}

export default NotificationUtils;
