// SPDX-License-Identifier: 0BSD

import { useInterfaceChangesStore } from "../js/stores/interfaceChangesStore.js";
import { apiPath } from "../js/constants";

function clearPendingInterfaceChanges() {
    const store = useInterfaceChangesStore();
    store.hasPendingInterfaceChanges = false;
    if (store.modifiedInterfaceNames && store.modifiedInterfaceNames.clear) {
        store.modifiedInterfaceNames.clear();
    }
}

function noteDiscoveryPatchResult(response) {
    // PATCH /reticulum/discovery applies most options live. When it
    // reports reloaded=true the stack restart already applied every
    // pending interface edit, so finishTutorial must not reload again.
    if (response?.data?.discovery?.reloaded === true) {
        clearPendingInterfaceChanges();
    }
}

async function hasAutoInterface() {
    try {
        const response = await window.api.get(apiPath("/reticulum/interfaces"));
        const interfaces = response.data?.interfaces ?? {};
        return Object.values(interfaces).some((iface) => iface?.type === "AutoInterface");
    } catch (e) {
        console.error("Failed to check existing interfaces:", e);
        return false;
    }
}

export { clearPendingInterfaceChanges, noteDiscoveryPatchResult, hasAutoInterface };
