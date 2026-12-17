// SPDX-License-Identifier: 0BSD

export function createConversationBubbleModel(deps) {
    const { messageBubbleTranslation, messageMarkdownSingleEmoji, isMessageBodyTooLargeForDisplay, MarkdownRenderer } =
        deps;

    function setBubbleMessageShowOriginal(hash, show) {
        const t = messageBubbleTranslation[hash];
        if (!t || !t.translatedText) {
            return;
        }
        messageBubbleTranslation[hash] = {
            ...t,
            showOriginal: show,
        };
    }

    function bubbleViewModel(chatItem) {
        const c = chatItem.lxmf_message?.content;
        if (!c) {
            return { kind: "html", textForRender: "", singleEmoji: false, showFooter: false };
        }
        const h = chatItem.lxmf_message.hash;
        const tr = messageBubbleTranslation[h];
        if (tr?.loading) {
            return { kind: "loading" };
        }
        const hasTr = tr && tr.translatedText;
        const showingTranslated = hasTr && !tr.showOriginal;
        const textForRender = showingTranslated ? tr.translatedText : c;
        let singleEmoji = messageMarkdownSingleEmoji(chatItem);
        if (showingTranslated) {
            singleEmoji =
                !isMessageBodyTooLargeForDisplay(chatItem) && MarkdownRenderer.isSingleEmojiMessage(tr.translatedText);
        }
        return {
            kind: "html",
            textForRender,
            isTranslatedView: showingTranslated,
            showFooter: Boolean(hasTr),
            showOriginalLink: hasTr && !tr.showOriginal,
            showTranslationLink: hasTr && tr.showOriginal,
            fromCode: (tr && tr.resolvedSourceLang) || "-",
            toCode: (tr && tr.targetLang) || "-",
            messageHash: h,
            singleEmoji,
        };
    }

    return { setBubbleMessageShowOriginal, bubbleViewModel };
}
