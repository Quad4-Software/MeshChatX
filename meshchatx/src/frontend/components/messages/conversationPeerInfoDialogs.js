// SPDX-License-Identifier: 0BSD

import DialogUtils from "../../js/DialogUtils";
import { fromNow } from "../../libs/datetime.js";

function onStampInfoClick(stampInfo) {
    const stampCost = stampInfo.stamp_cost;
    const outboundTicketExpiry = stampInfo.outbound_ticket_expiry;

    // determine estimated time to generate a stamp
    var estimatedTimeForStamp;
    if (stampCost >= 24) {
        estimatedTimeForStamp = "several hours";
    } else if (stampCost >= 20) {
        estimatedTimeForStamp = "more than an hour";
    } else if (stampCost >= 18) {
        estimatedTimeForStamp = "~5 minutes";
    } else if (stampCost >= 17) {
        estimatedTimeForStamp = "a few minutes";
    } else if (stampCost >= 16) {
        estimatedTimeForStamp = "~1 minute";
    } else if (stampCost >= 13) {
        estimatedTimeForStamp = "~30 seconds";
    } else if (stampCost >= 9) {
        estimatedTimeForStamp = "~10 seconds";
    } else if (stampCost >= 1) {
        estimatedTimeForStamp = "a few seconds";
    } else {
        estimatedTimeForStamp = "0 seconds";
    }

    // check if we have an outbound ticket available
    if (outboundTicketExpiry != null) {
        estimatedTimeForStamp = `instant (ticket expires ${fromNow(outboundTicketExpiry * 1000)})`;
    }

    DialogUtils.alert(
        `This peer has enabled stamp security.\n\nYour device must have a ticket, or solve an automated proof of work task each time you send them a message.\n\nTime per message: ${estimatedTimeForStamp}`
    );
}

function onSignalMetricsClick(signalMetrics) {
    DialogUtils.alert(
        [
            `Signal Quality: ${signalMetrics.quality ?? "???"}%`,
            `RSSI: ${signalMetrics.rssi ?? "???"}dBm`,
            `SNR: ${signalMetrics.snr ?? "???"}dB`,
        ].join("\n")
    );
}

export { onStampInfoClick, onSignalMetricsClick };
