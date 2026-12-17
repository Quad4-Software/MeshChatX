// SPDX-License-Identifier: 0BSD

import { useAuthStore } from "../stores/authStore";
import { normalizeNomadFavouritesLayout } from "../nomadFavouritesLayoutStore.js";
import WebSocketConnection from "../WebSocketConnection";

const UPDATE_SYSTEM_ROLLOUT = false;

function sectionAvailable(sectionKey) {
    if (sectionKey === "plugins" && useAuthStore().pluginsEnabled === false) {
        return false;
    }
    if (sectionKey === "updates" && !UPDATE_SYSTEM_ROLLOUT) {
        return false;
    }
    return true;
}

function normalizeNomadnetFavouritesLayoutShape(layout) {
    return normalizeNomadFavouritesLayout(layout);
}

function parseNomadnetFavouritesImportData(data) {
    if (!data || typeof data !== "object") {
        return null;
    }
    if (data.format === "meshchatx/nomadnet_favourites/v1" && data.layout && typeof data.layout === "object") {
        const layout = normalizeNomadnetFavouritesLayoutShape(data.layout);
        return layout ? { kind: "full", layout } : null;
    }
    if (data.format === "meshchatx/nomadnet_favourites_section/v1") {
        const sec = data.section;
        if (!sec || typeof sec.id !== "string") {
            return null;
        }
        return { kind: "section", payload: data };
    }
    const layout = normalizeNomadnetFavouritesLayoutShape(data);
    return layout ? { kind: "full", layout } : null;
}

function getKeyboardShortcuts() {
    WebSocketConnection.send(
        JSON.stringify({
            type: "keyboard_shortcuts.get",
        })
    );
}

export {
    UPDATE_SYSTEM_ROLLOUT,
    sectionAvailable,
    normalizeNomadnetFavouritesLayoutShape,
    parseNomadnetFavouritesImportData,
    getKeyboardShortcuts,
};
