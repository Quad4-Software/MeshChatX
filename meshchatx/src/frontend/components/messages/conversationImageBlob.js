// SPDX-License-Identifier: 0BSD

import { base64ToArrayBuffer } from "./conversationMessageInfo.js";
import * as lxmfMessagesApi from "../../js/api/lxmfMessages.js";

export async function resolveMessageImageBlob(chatItem) {
    const msg = chatItem?.lxmf_message;
    const img = msg?.fields?.image;
    if (!msg?.hash || !img) {
        return null;
    }
    const rawType = String(img.image_type || "png")
        .replace(/^image\//, "")
        .toLowerCase();
    const mimeExt = rawType === "jpg" ? "jpeg" : rawType || "png";
    const mime = `image/${mimeExt}`;
    if (img.image_bytes) {
        const bytes = base64ToArrayBuffer(img.image_bytes);
        return new Blob([bytes], { type: mime });
    }
    const response = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
        responseType: "arraybuffer",
    });
    const headerType = response?.headers?.["content-type"] || response?.headers?.["Content-Type"];
    const type = typeof headerType === "string" && headerType.startsWith("image/") ? headerType.split(";")[0] : mime;
    return new Blob([response.data], { type });
}
