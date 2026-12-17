// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";

function _draftIdentityKey() {
    const hash = useConfigStore().config?.identity_hash || "";
    return typeof hash === "string" && hash ? hash : "_";
}
function isOwnRelayMessage(msg) {
    const own = useConfigStore().config?.identity_hash;
    return Boolean(own && typeof msg?.src === "string" && msg.src.toLowerCase() === String(own).toLowerCase());
}
function canDmMessageAuthor(msg) {
    const own = useConfigStore().config?.identity_hash || "";
    return Boolean(msg && msg.src && msg.kind !== "system" && msg.src !== own);
}

export { _draftIdentityKey, isOwnRelayMessage, canDmMessageAuthor };
