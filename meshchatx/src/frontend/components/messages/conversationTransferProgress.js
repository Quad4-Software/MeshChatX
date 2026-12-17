// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { outboundTransferProgressPercent } from "./conversationMessageHelpers.js";

function showOutboundTransferProgress(lxmfMessage) {
    if (!useConfigStore().outboundTransferProgressEnabled) {
        return false;
    }
    return outboundTransferProgressPercent(lxmfMessage) !== null;
}

export { showOutboundTransferProgress };
