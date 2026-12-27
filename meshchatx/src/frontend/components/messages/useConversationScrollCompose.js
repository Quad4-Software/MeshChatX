// SPDX-License-Identifier: 0BSD

import GlobalEmitter from "../../js/GlobalEmitter";
import Utils from "../../js/Utils";
import DialogUtils from "../../js/DialogUtils";
import { nextTick } from "vue";
import { EMITTER_EVENTS } from "../../js/constants";

export function useConversationScrollCompose(options = {}) {
    const {
        conversationLive,
        composeAddress,
        composeSuggestions,
        isComposeInputFocused,
        props,
        selectedComposeSuggestionIndex,
        t,
    } = options;

    function openLXMFAddress() {
        GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE);
    }

    function onComposeNewMessageEvent(destinationHash) {
        if (!props.selectedPeer && !destinationHash) {
            nextTick(() => {
                const composeInput = document.getElementById("compose-input");
                if (composeInput) {
                    composeInput.focus();
                }
            });
        }
    }

    async function onComposeSubmit() {
        if (!composeAddress.value || composeAddress.value.trim() === "") {
            return;
        }
        let destinationHash = composeAddress.value.trim();
        composeAddress.value = "";
        await handleComposeAddress(destinationHash);
    }

    function onComposeEnterPressed() {
        if (
            selectedComposeSuggestionIndex.value >= 0 &&
            selectedComposeSuggestionIndex.value < composeSuggestions.value.length
        ) {
            const suggestion = composeSuggestions.value[selectedComposeSuggestionIndex.value];
            selectComposeSuggestion(suggestion);
        } else {
            onComposeSubmit();
        }
    }

    function handleComposeInputUp() {
        if (composeSuggestions.value.length > 0) {
            if (selectedComposeSuggestionIndex.value > 0) {
                selectedComposeSuggestionIndex.value--;
            } else {
                selectedComposeSuggestionIndex.value = composeSuggestions.value.length - 1;
            }
        }
    }

    function handleComposeInputDown() {
        if (composeSuggestions.value.length > 0) {
            if (selectedComposeSuggestionIndex.value < composeSuggestions.value.length - 1) {
                selectedComposeSuggestionIndex.value++;
            } else {
                selectedComposeSuggestionIndex.value = 0;
            }
        }
    }

    function selectComposeSuggestion(suggestion) {
        composeAddress.value = suggestion.hash;
        isComposeInputFocused.value = false;
        selectedComposeSuggestionIndex.value = -1;
        onComposeSubmit();
    }

    function onComposeInputBlur() {
        // Delay blur to allow mousedown on suggestions
        clearTimeout(conversationLive._composeBlurTimeout);
        conversationLive._composeBlurTimeout = setTimeout(() => {
            conversationLive._composeBlurTimeout = null;
            isComposeInputFocused.value = false;
            selectedComposeSuggestionIndex.value = -1;
        }, 200);
    }

    async function handleComposeAddress(destinationHash) {
        destinationHash = Utils.normalizeMeshchatHashHex(destinationHash);
        if (destinationHash.length !== 32) {
            DialogUtils.alert(t("common.invalid_address"));
            return;
        }
        GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, destinationHash);
    }

    return {
        openLXMFAddress,
        onComposeNewMessageEvent,
        onComposeSubmit,
        onComposeEnterPressed,
        handleComposeInputUp,
        handleComposeInputDown,
        selectComposeSuggestion,
        onComposeInputBlur,
        handleComposeAddress,
    };
}
