// SPDX-License-Identifier: 0BSD

import MarkdownRenderer from "../../js/MarkdownRenderer";
import Utils from "../../js/Utils";
import { apiPath } from "../../js/constants";
import { lxmfImageUrl } from "./conversationAttachmentFormat.js";
import {
    isTelemetryOnly as isTelemetryOnlyMessage,
    hasRenderableContent as messageHasRenderableContent,
    hasFileAttachments as messageHasFileAttachments,
    hasMessageBubble as computeHasMessageBubble,
    isFileOnlyMessage as computeIsFileOnlyMessage,
    isImageOnlyMessage as computeIsImageOnlyMessage,
    shouldHideAutoImageCaption,
    imageGroupSortedChron,
} from "./conversationMessageHelpers.js";

export function renderMarkdown(text) {
    return MarkdownRenderer.render(text);
}

export function imageGroupGalleryUrls(items) {
    return imageGroupSortedChron(items).map((it) => lxmfImageUrl(it.lxmf_message.hash));
}

export function isTelemetryOnly(msg) {
    return isTelemetryOnlyMessage(msg);
}

export function hasRenderableContent(msg) {
    return messageHasRenderableContent(msg);
}

export function hasFileAttachments(msg) {
    return messageHasFileAttachments(msg);
}

export function hasMessageBubble(chatItem) {
    return computeHasMessageBubble(chatItem, (item) => shouldHideAutoImageCaption(item));
}

export function isFileOnlyMessage(chatItem) {
    return computeIsFileOnlyMessage(chatItem, (item) => shouldHideAutoImageCaption(item));
}

export function isImageOnlyMessage(chatItem) {
    return computeIsImageOnlyMessage(chatItem, (item) => shouldHideAutoImageCaption(item));
}

export function formatDestinationHash(hash) {
    return Utils.formatDestinationHash(hash);
}

export function stickerImageUrl(stickerId) {
    return apiPath(`/stickers/${stickerId}/image`);
}

export function gifImageUrl(gifId) {
    return apiPath(`/gifs/${gifId}/image`);
}
