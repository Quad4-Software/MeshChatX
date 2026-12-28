// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import KeyboardShortcuts from "../../js/KeyboardShortcuts";

export function useSettingsShellEvents(options = {}) {
    const { t, shortcuts, reloadingRns, reloadRnsStatusMessage, onConfigEvent } = options;

    function onKeyboardShortcutsEvent(json) {
        shortcuts.value = json.shortcuts;
    }

    function onReloadStatusEvent(json) {
        const message = json.message || t("app.reloading_rns");
        reloadRnsStatusMessage.value = message;
        reloadingRns.value = json.in_progress !== false;
        const toastKey = "settings-rns-reload";
        if (json.level === "error") {
            ToastUtils.dismiss(toastKey);
            ToastUtils.error(message, 7000);
        } else if (json.level === "success") {
            ToastUtils.dismiss(toastKey);
            ToastUtils.success(message, 5000);
        } else {
            ToastUtils.info(message, 2500, toastKey);
        }
    }

    function onWebsocketMessage(message) {
        let json;
        try {
            if (
                message &&
                typeof message === "object" &&
                typeof message.type === "string" &&
                message.data === undefined
            ) {
                json = message;
            } else {
                const raw = typeof message === "string" ? message : message?.data;
                json = typeof raw === "string" ? JSON.parse(raw) : message;
            }
        } catch {
            return;
        }
        if (!json || typeof json !== "object" || typeof json.type !== "string") {
            return;
        }
        switch (json.type) {
            case "config":
                return onConfigEvent(json);
            case "keyboard_shortcuts":
                return onKeyboardShortcutsEvent(json);
            case "reticulum_reload_status":
                return onReloadStatusEvent(json);
            default:
                break;
        }
    }

    function getShortcutKeys(action) {
        const shortcut = shortcuts.value.find((s) => s.action === action);
        if (shortcut) return shortcut.keys;

        // Fallback to default
        const def = KeyboardShortcuts.getDefaultShortcuts().find((s) => s.action === action);
        return def ? def.keys : [];
    }

    async function saveShortcut(action, keys) {
        await KeyboardShortcuts.saveShortcut(action, keys);
        ToastUtils.success(t("settings.shortcut_saved"));
    }

    async function deleteShortcut(action) {
        await KeyboardShortcuts.deleteShortcut(action);
        ToastUtils.success(t("settings.shortcut_deleted"));
    }

    return {
        onKeyboardShortcutsEvent,
        onReloadStatusEvent,
        onWebsocketMessage,
        getShortcutKeys,
        saveShortcut,
        deleteShortcut,
    };
}
