// SPDX-License-Identifier: 0BSD

import { MEMORY_WARNING_TOAST_KEY, markMemoryWarningDismissed } from "../../js/healthMemoryWarning.js";
import { useIdentityStore } from "../../js/stores/identityStore";
import { apiPath } from "../../js/constants";

function onToastDismissedShell({ key }) {
    if (key === MEMORY_WARNING_TOAST_KEY) {
        markMemoryWarningDismissed();
    }
}

async function getBlockedDestinations() {
    try {
        const response = await window.api.get(apiPath("/blocked-destinations"));
        useIdentityStore().blockedDestinations = response.data.blocked_destinations || [];
    } catch (e) {
        console.log("Failed to load blocked destinations:", e);
    }
}

export { onToastDismissedShell, getBlockedDestinations };
