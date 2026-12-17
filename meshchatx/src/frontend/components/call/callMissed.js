// SPDX-License-Identifier: 0BSD
import { useUnreadStore } from "../../js/stores/unreadStore";
import { apiPath } from "../../js/constants";

async function markMissedCallsViewed() {
    try {
        await window.api.post(apiPath("/telephone/missed-calls/mark-viewed"));
        useUnreadStore().missedCallsCount = 0;
    } catch (e) {
        console.error(e);
    }
}

export { markMissedCallsViewed };
