// SPDX-License-Identifier: 0BSD

import { computed } from "vue";

import { compareMessageCursors, messageCursorForRow } from "./conversationMessageHelpers.js";

export function useConversationLateComputeds(options) {
    const {
        pendingSendAsCommandOrRequest,
        props,
        newMessageText,
        newMessageImages,
        newMessageAudio,
        newMessageFiles,
        newMessageTelemetry,
        isGeneratingPaperMessage,
        chatItems,
        translatorLanguages,
    } = options;

    const canSendMessage = computed(() => {
        if (pendingSendAsCommandOrRequest.value && props.selectedPeer) {
            return true;
        }
        // can send if message text is present
        const messageText = newMessageText.value.trim();
        const hasText = messageText != null && messageText !== "";

        // or if any attachments are present
        const hasAttachments =
            newMessageImages.value.length > 0 ||
            newMessageAudio.value != null ||
            newMessageFiles.value.length > 0 ||
            newMessageTelemetry.value != null;

        if (!hasText && !hasAttachments) {
            return false;
        }

        return true;
    });
    const canGeneratePaperMessage = computed(() => {
        // Paper URIs carry text content only. The backend drops empty
        // payloads, so require real text rather than canSendMessage
        // which also allows attachment-only compositions.
        return Boolean(props.selectedPeer) && Boolean(newMessageText.value.trim()) && !isGeneratingPaperMessage.value;
    });
    const oldestMessageCursor = computed(() => {
        if (!props.selectedPeer) {
            return null;
        }
        const peer = (props.selectedPeer.destination_hash || "").toLowerCase();
        let minCursor = null;
        for (const chatItem of chatItems.value) {
            if (chatItem.type !== "lxmf_message") {
                continue;
            }
            const m = chatItem.lxmf_message;
            const src = (m.source_hash || "").toLowerCase();
            const dst = (m.destination_hash || "").toLowerCase();
            if (src !== peer && dst !== peer) {
                continue;
            }
            const cursor = messageCursorForRow(m);
            if (cursor == null) {
                continue;
            }
            if (minCursor == null || compareMessageCursors(cursor, minCursor) < 0) {
                minCursor = cursor;
            }
        }
        return minCursor;
    });
    const oldestMessageId = computed(() => oldestMessageCursor.value?.id ?? null);
    const telemetryModalGradientSuffix = computed(() => {
        const h = props.selectedPeer?.destination_hash || "default";
        return h.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "default";
    });
    const translateTargetSelectOptions = computed(() => {
        const userLocale = (props.config?.locale || navigator.language || "en").slice(0, 2);
        let displayNames;
        try {
            displayNames = new Intl.DisplayNames([userLocale], { type: "language" });
        } catch {
            displayNames = { of: (code) => code };
        }
        const opts = (translatorLanguages.value || []).map((l) => {
            const pair = String(l.code || l.pair || "")
                .toLowerCase()
                .slice(0, 4);
            const fromName = displayNames.of(l.from || pair.slice(0, 2)) || l.from;
            const toName = displayNames.of(l.to || pair.slice(2, 4)) || l.to;
            return {
                value: pair,
                label: `${fromName} -> ${toName}`,
                from: l.from || pair.slice(0, 2),
                to: l.to || pair.slice(2, 4),
            };
        });
        return opts.sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
    });

    return {
        canSendMessage,
        canGeneratePaperMessage,
        oldestMessageCursor,
        oldestMessageId,
        telemetryModalGradientSuffix,
        translateTargetSelectOptions,
    };
}
