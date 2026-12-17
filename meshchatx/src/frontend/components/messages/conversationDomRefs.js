// SPDX-License-Identifier: 0BSD

import { watchEffect, nextTick } from "vue";

export function installConversationDomRefSync(options) {
    const {
        conversationViewerLayout,
        conversationPeerHeader,
        conversationComposer,
        conversationChatItems,
        conversationNoPeer,
        conversationImageModalHost,
        fileInput,
        videoInput,
        reactionPickerPanel,
        messagesScroll,
        messageListVirtual,
        composeInput,
        imageModal,
        messageInput,
        composerOverlay,
        stickerUploadInput,
        gifUploadInput,
        addImageButton,
    } = options;

    function syncConversationLayoutDomRefs() {
        const exposed = childExposedSurface(conversationViewerLayout);
        if (!exposed) {
            conversationPeerHeader.value = null;
            conversationChatItems.value = null;
            reactionPickerPanel.value = null;
            conversationComposer.value = null;
            fileInput.value = null;
            videoInput.value = null;
            conversationNoPeer.value = null;
            conversationImageModalHost.value = null;
            return;
        }
        conversationPeerHeader.value = unwrapExposedComposerRef(exposed.conversationPeerHeader);
        conversationChatItems.value = unwrapExposedComposerRef(exposed.conversationChatItems);
        reactionPickerPanel.value = unwrapExposedComposerRef(exposed.reactionPickerPanel);
        conversationComposer.value = unwrapExposedComposerRef(exposed.conversationComposer);
        fileInput.value = unwrapExposedComposerRef(exposed.fileInput);
        videoInput.value = unwrapExposedComposerRef(exposed.videoInput);
        conversationNoPeer.value = unwrapExposedComposerRef(exposed.conversationNoPeer);
        conversationImageModalHost.value = unwrapExposedComposerRef(exposed.conversationImageModalHost);
    }

    function childExposedSurface(childRef) {
        const child = childRef.value;
        if (!child) {
            return null;
        }
        return child.$?.exposed ?? child;
    }

    function syncChatItemsDomRefs() {
        syncConversationLayoutDomRefs();
        const exposed = childExposedSurface(conversationChatItems);
        if (!exposed) {
            messagesScroll.value = null;
            messageListVirtual.value = null;
            return;
        }
        messagesScroll.value = unwrapExposedComposerRef(exposed.messagesScroll);
        messageListVirtual.value = unwrapExposedComposerRef(exposed.messageListVirtual);
    }

    function syncNoPeerDomRefs() {
        syncConversationLayoutDomRefs();
        const exposed = childExposedSurface(conversationNoPeer);
        if (!exposed) {
            composeInput.value = null;
            return;
        }
        composeInput.value = unwrapExposedComposerRef(exposed.composeInput);
    }

    function syncImageModalDomRefs() {
        syncConversationLayoutDomRefs();
        const exposed = childExposedSurface(conversationImageModalHost);
        if (!exposed) {
            imageModal.value = null;
            return;
        }
        imageModal.value = unwrapExposedComposerRef(exposed.imageModal);
    }

    function unwrapExposedComposerRef(maybeRef) {
        if (maybeRef && typeof maybeRef === "object" && "value" in maybeRef) {
            return maybeRef.value;
        }
        return maybeRef ?? null;
    }

    function composerExposedSurface() {
        const composer = conversationComposer.value;
        if (!composer) {
            return null;
        }
        return composer.$?.exposed ?? composer;
    }

    function syncComposerDomRefs() {
        syncConversationLayoutDomRefs();
        const exposed = composerExposedSurface();
        if (!exposed) {
            messageInput.value = null;
            composerOverlay.value = null;
            stickerUploadInput.value = null;
            gifUploadInput.value = null;
            addImageButton.value = null;
            return;
        }
        messageInput.value = unwrapExposedComposerRef(exposed.messageInput);
        composerOverlay.value = unwrapExposedComposerRef(exposed.composerOverlay);
        stickerUploadInput.value = unwrapExposedComposerRef(exposed.stickerUploadInput);
        gifUploadInput.value = unwrapExposedComposerRef(exposed.gifUploadInput);
        addImageButton.value = unwrapExposedComposerRef(exposed.addImageButton);
    }

    watchEffect(() => {
        void conversationViewerLayout.value;
        syncConversationLayoutDomRefs();
        nextTick(syncConversationLayoutDomRefs);
    });

    watchEffect(() => {
        void conversationComposer.value;
        nextTick(syncComposerDomRefs);
    });

    watchEffect(() => {
        void conversationChatItems.value;
        nextTick(syncChatItemsDomRefs);
    });

    watchEffect(() => {
        void conversationNoPeer.value;
        nextTick(syncNoPeerDomRefs);
    });

    watchEffect(() => {
        void conversationImageModalHost.value;
        nextTick(syncImageModalDomRefs);
    });

    return {
        syncConversationLayoutDomRefs,
        syncComposerDomRefs,
        syncChatItemsDomRefs,
        syncNoPeerDomRefs,
        syncImageModalDomRefs,
    };
}
