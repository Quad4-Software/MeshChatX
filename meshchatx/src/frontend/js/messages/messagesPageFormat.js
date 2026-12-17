// SPDX-License-Identifier: 0BSD

import Utils from "../Utils";
import { dropConversationPrefetch } from "../conversationPrefetch.js";

export function sameDestinationHash(a, b) {
    if (!a || !b) {
        return false;
    }
    if (a === b) {
        return true;
    }
    const left = Utils.normalizeMeshchatHashHex(a);
    const right = Utils.normalizeMeshchatHashHex(b);
    return Boolean(left) && left === right;
}

export function preferKnownDisplayName(current, incoming) {
    const incomingAnonymous = !incoming || incoming === "Anonymous Peer";
    const currentKnown = current && current !== "Anonymous Peer";
    if (incomingAnonymous && currentKnown) {
        return current;
    }
    return incoming || current || "Anonymous Peer";
}

export function dropCachedConversationFirstPage(msg) {
    // A stashed first page painted on re-open would be older than the
    // sidebar, which already reflects this event. Both directions are
    // dropped because is_incoming is not reliable on event payloads.
    if (!msg || typeof msg !== "object") {
        return;
    }
    dropConversationPrefetch(msg.source_hash);
    dropConversationPrefetch(msg.destination_hash);
}
