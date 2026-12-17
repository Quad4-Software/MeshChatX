// SPDX-License-Identifier: 0BSD

import Utils from "../../js/Utils";
import { base64ByteLength } from "./conversationMessageInfo.js";
import { apiPath } from "../../js/constants";

function formatAttachmentSize(attachment, type) {
    if (attachment[`${type}_size`] !== undefined && attachment[`${type}_size`] !== null) {
        return formatBytes(attachment[`${type}_size`]);
    }
    if (attachment[`${type}_bytes`]) {
        return formatBase64Bytes(attachment[`${type}_bytes`]);
    }
    return "0 B";
}

function lxmfImageUrl(hash) {
    return apiPath(`/lxmf-messages/attachment/${hash}/image`);
}

function pendingOutboundImageSrc(chatItem) {
    const prev = chatItem.lxmf_message?.fields?.image?._preview_url;
    if (prev) {
        return prev;
    }
    const h = chatItem.lxmf_message?.hash;
    if (typeof h === "string" && h.startsWith("pending-")) {
        return "";
    }
    return lxmfImageUrl(h);
}

function formatBytes(bytes) {
    return Utils.formatBytes(bytes);
}

function formatBase64Bytes(base64String) {
    return formatBytes(base64ByteLength(base64String));
}

export { formatAttachmentSize, lxmfImageUrl, pendingOutboundImageSrc, formatBytes, formatBase64Bytes };
