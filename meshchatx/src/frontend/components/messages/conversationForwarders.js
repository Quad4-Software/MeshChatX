// SPDX-License-Identifier: 0BSD

import { normalizeLxmfMessage as normalizeLxmfMessageHelper } from "./lxmf/normalize.js";
import {
    isOpportunisticDeferredDelivery as isOpportunisticDeferredDeliveryStatus,
    outboundBubbleStatusIconName as resolveOutboundBubbleStatusIconName,
} from "../../js/outboundMessageStatus.js";
import DownloadUtils from "../../js/DownloadUtils";
import { collectImageFilesFromDataTransfer as collectImagesFromDataTransfer } from "./conversationMessageHelpers.js";

function normalizeLxmfMessage(msg, isOutbound) {
    return normalizeLxmfMessageHelper(msg, isOutbound);
}

function outboundBubbleStatusIconName(lxmfMessage) {
    return resolveOutboundBubbleStatusIconName(lxmfMessage);
}

function isOpportunisticDeferredDelivery(lxmfMessage) {
    return isOpportunisticDeferredDeliveryStatus(lxmfMessage);
}

async function downloadFileFromBase64(fileName, fileBytesBase64) {
    DownloadUtils.downloadFromBase64(fileName, fileBytesBase64);
}

function collectImageFilesFromDataTransfer(dt) {
    return collectImagesFromDataTransfer(dt);
}

export {
    normalizeLxmfMessage,
    outboundBubbleStatusIconName,
    isOpportunisticDeferredDelivery,
    downloadFileFromBase64,
    collectImageFilesFromDataTransfer,
};
