// SPDX-License-Identifier: 0BSD

import Utils from "../../js/Utils";

export function extractComposeAddressFromScan(input) {
    const raw = (input || "").trim().toLowerCase();
    if (!raw) {
        return null;
    }
    // Accepts lxmf://, lxm://, lxma:// (identity+address payloads keep
    // the destination hash) and bare 32-char hex hashes.
    const isUri = /^lxm[af]?:\/\/[0-9a-f]{32}/.test(raw);
    const isRawHash = /^[0-9a-f]{32}$/.test(raw);
    if (!isUri && !isRawHash) {
        return null;
    }
    const hash = Utils.normalizeMeshchatHashHex(raw);
    return hash.length === 32 ? hash : null;
}
