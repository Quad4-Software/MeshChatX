// SPDX-License-Identifier: 0BSD

import { relayMessageKey } from "../../js/relayMessageTimeline.js";

function messageKey(msg) {
    return relayMessageKey(msg);
}

function isBadKeyErrorText(text) {
    if (typeof text !== "string") {
        return false;
    }
    const lowered = text.trim().toLowerCase();
    // Match backend: require "bad key" so mode hints like "enable +k" do not wipe storage.
    return lowered.includes("bad key (+k)") || lowered.includes("bad key");
}

export { messageKey, isBadKeyErrorText };
