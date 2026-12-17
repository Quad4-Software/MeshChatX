// SPDX-License-Identifier: 0BSD

import { useConfigStore } from "../../js/stores/configStore";
import { STORAGE_KEYS } from "../../js/constants";

function onDetailedOutboundSendStatusChange(event) {
    const checked = event.target.checked;
    useConfigStore().detailedOutboundSendStatus = checked;
    try {
        localStorage.setItem(STORAGE_KEYS.DETAILED_OUTBOUND_SEND_STATUS, checked ? "true" : "false");
    } catch {
        // ignore
    }
}

function onOutboundTransferProgressEnabledChange(event) {
    const checked = event.target.checked;
    useConfigStore().outboundTransferProgressEnabled = checked;
    try {
        localStorage.setItem(STORAGE_KEYS.OUTBOUND_TRANSFER_PROGRESS_ENABLED, checked ? "true" : "false");
    } catch {
        // ignore
    }
}

function onMessageTimestampGroupingChange(event) {
    const checked = event.target.checked;
    useConfigStore().messageTimestampGroupingEnabled = checked;
    try {
        localStorage.setItem(STORAGE_KEYS.MESSAGE_TIMESTAMP_GROUPING_ENABLED, checked ? "true" : "false");
    } catch {
        // ignore
    }
}

export {
    onDetailedOutboundSendStatusChange,
    onOutboundTransferProgressEnabledChange,
    onMessageTimestampGroupingChange,
};
