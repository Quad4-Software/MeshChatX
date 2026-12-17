// SPDX-License-Identifier: 0BSD

import { _isPendingOutboundHash, _outboundPendingMatchKey } from "./conversationMessageHelpers.js";

export function _hideRedundantOutboundPendingItems(items) {
    const realKeys = new Set();
    for (const item of items) {
        if (!item.is_outbound) {
            continue;
        }
        const hash = item.lxmf_message?.hash;
        if (_isPendingOutboundHash(hash)) {
            continue;
        }
        const key = _outboundPendingMatchKey(item.lxmf_message);
        if (key) {
            realKeys.add(key);
        }
    }
    return items.filter((item) => {
        if (!item.is_outbound) {
            return true;
        }
        const hash = item.lxmf_message?.hash;
        if (!_isPendingOutboundHash(hash)) {
            return true;
        }
        const key = _outboundPendingMatchKey(item.lxmf_message);
        return !key || !realKeys.has(key);
    });
}
