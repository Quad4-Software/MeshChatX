<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- peer selected -->
    <div v-if="selectedPeer" class="flex flex-col h-full bg-sem-canvas overflow-hidden relative">
        <!-- banished overlay -->
        <div
            v-if="configStore.config?.banished_effect_enabled && isSelectedPeerBlocked"
            class="banished-overlay"
            :style="{ background: (configStore.config?.banished_color || '#dc2626') + '33' }"
        >
            <span
                class="banished-text opacity-100! text-sem-canvas! shadow-lg! bg-sem-danger! px-4! py-2! rounded-xl! border-2! tracking-widest!"
                :style="{
                    'background-color': configStore.config?.banished_color || '#dc2626',
                    'border-color': configStore.config?.banished_color || '#dc2626',
                }"
                >{{ configStore.config?.banished_text || "BANISHED" }}</span
            >
        </div>

        <ConversationPeerHeader
            ref="conversationPeerHeader"
            :selected-peer="selectedPeer"
            :compact-peer-actions="compactPeerActions"
            :has-failed-or-cancelled-messages="hasFailedOrCancelledMessages"
            :message-icon-style="messageIconStyle"
            :selected-peer-path="selectedPeerPath"
            :peer-path-snapshot="peerPathSnapshot"
            :peer-path-loading="peerPathLoading"
            :peer-path-warming="peerPathWarming"
            :selected-peer-signal-metrics="selectedPeerSignalMetrics"
            :selected-peer-lxmf-stamp-info="selectedPeerLxmfStampInfo"
            :pathfinder-in-progress="pathfinderInProgress"
            @edit-display-name="updateCustomDisplayName"
            @copy-hash="copyHash"
            @destination-path-click="onDestinationPathClick"
            @signal-metrics-click="onSignalMetricsClick"
            @stamp-info-click="onStampInfoClick"
            @path-finder-quick="runPathFinderQuickRequest"
            @path-finder-force="runPathFinderForceFind"
            @path-finder-drop="runPathFinderDropAndRequest"
            @conversation-deleted="onConversationDeleted"
            @popout="openConversationPopout"
            @retry-failed="retryAllFailedOrCancelledMessages"
            @open-telemetry-history="isTelemetryHistoryModalOpen = true"
            @start-call="onStartCall"
            @share-contact="openShareContactModal"
            @close="close"
        />

        <TelemetryHistoryModal
            v-model="isTelemetryHistoryModalOpen"
            v-model:show-telemetry-in-chat="showTelemetryInChat"
            :telemetry-items="selectedPeerTelemetryItems"
            :format-time-ago="formatTimeAgo"
            :gradient-id-suffix="telemetryModalGradientSuffix"
            @location-click="viewLocationOnMap"
        />

        <!-- Share Contact Modal -->
        <ShareContactModal
            :show="isShareContactModalOpen"
            :search="contactsSearch"
            :contacts="filteredContacts"
            :resolve-icon="lxmfContactResolvedIcon"
            :destination-hex="lxmfDeliveryDestinationHexFromContact"
            @update:search="contactsSearch = $event"
            @close="isShareContactModalOpen = false"
            @share="shareContact"
        />

        <div
            class="flex flex-col flex-1 min-h-0 min-w-0 relative"
            @dragover.prevent="onComposerImageDragOver"
            @dragleave="onComposerImageDragLeave"
            @drop.prevent="onComposerImageDrop"
        >
            <div
                v-show="composerImageDropActive"
                class="pointer-events-none absolute inset-0 z-5 border-2 border-dashed border-sem-accent/70 bg-sem-accent/5"
                aria-hidden="true"
            />

            <!-- stranger trust banner -->
            <div
                v-if="isStrangerPeer && !strangerBannerDismissed && showUnknownContactBanner"
                class="mx-3 mt-2 mb-0 px-3 py-2 bg-sem-warning/5 border border-sem-warning rounded-lg flex flex-col gap-2 text-xs sm:flex-row sm:items-center"
            >
                <div class="flex items-center gap-2 min-w-0 flex-1">
                    <MaterialDesignIcon icon-name="alert-circle-outline" class="w-4 h-4 text-sem-warning shrink-0" />
                    <span class="flex-1 text-sem-warning">
                        {{ $t("messages.stranger_banner_text") }}
                    </span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0 sm:justify-end">
                    <button
                        type="button"
                        class="min-h-[36px] sm:min-h-0 flex-1 sm:flex-none px-2.5 py-1 text-xs font-medium rounded-md bg-sem-action-warning hover:bg-sem-action-warning-hover text-sem-action-warning-text transition-colors"
                        @click="addStrangerAsContact"
                    >
                        {{ $t("messages.add_to_contacts") }}
                    </button>
                    <button
                        type="button"
                        class="min-h-[36px] sm:min-h-0 px-2.5 py-1 text-xs text-sem-warning hover:text-sem-warning dark:hover:text-sem-warning transition-colors"
                        @click="strangerBannerDismissed = true"
                    >
                        {{ $t("messages.dismiss") }}
                    </button>
                </div>
            </div>

            <ConversationChatItems
                ref="conversationChatItems"
                :use-virtual-message-list="useVirtualMessageList"
                :messages-viewport-ready="messagesViewportReady"
                :on-messages-scroll="onMessagesScroll"
                :selected-peer-chat-items="selectedPeerChatItems"
                :selected-peer="selectedPeer"
                :composer-content-pad="composerContentPad"
                :is-loading-previous="isLoadingPrevious"
                :has-more-previous="hasMorePrevious"
                :load-previous="loadPrevious"
                :selected-peer-chat-display-groups-oldest-first-augmented="
                    selectedPeerChatDisplayGroupsOldestFirstAugmented
                "
                :conversation-viewer-self="conversationViewerSelf"
                :fresh-inbound-flow-keys="freshInboundFlowKeys"
                :get-messages-scroll-element="getMessagesScrollElement"
            />

            <Transition name="scroll-fab">
                <div v-if="reactionPickerChatItem" class="absolute inset-0 z-40" @click.self="closeReactionPicker">
                    <div
                        ref="reactionPickerPanel"
                        class="absolute w-[min(24rem,calc(100%-1rem))] rounded-2xl overflow-hidden border border-sem-border shadow-2xl bg-sem-surface"
                        :style="reactionPickerStyle"
                    >
                        <div
                            class="flex items-center justify-between px-3 py-2 border-b border-sem-border cursor-grab active:cursor-grabbing select-none"
                            @mousedown.prevent="onReactionPickerDragStart"
                            @touchstart.prevent="onReactionPickerDragStart"
                        >
                            <span class="text-xs font-medium text-sem-fg-muted">{{ $t("messages.react") }}</span>
                            <button
                                type="button"
                                class="p-0.5 rounded-sm hover:bg-sem-surface-muted text-sem-fg-muted"
                                @click="closeReactionPicker"
                            >
                                <MaterialDesignIcon icon-name="close" class="size-4" />
                            </button>
                        </div>
                        <emoji-picker
                            :data-source="emojiPickerDataUrl"
                            :class="emojiPickerThemeClass"
                            class="reaction-emoji-picker"
                            @emoji-click="onReactionPickerEmojiClick"
                        />
                    </div>
                </div>
            </Transition>

            <Transition name="scroll-fab">
                <div
                    v-if="!autoScrollOnNewMessage && messagesViewportReady"
                    class="absolute inset-x-0 z-30 flex justify-center pointer-events-none"
                    :style="{ bottom: scrollFabBottom }"
                >
                    <button
                        type="button"
                        class="pointer-events-auto flex items-center justify-center size-10 min-h-[44px] min-w-[44px] rounded-full bg-transparent border border-sem-border shadow-sm text-sem-fg-muted hover:bg-sem-surface-muted hover:bg-sem-surface-muted hover:text-sem-fg hover:text-sem-fg transition-colors"
                        title="Scroll to bottom"
                        @click="scrollMessagesToBottom()"
                    >
                        <MaterialDesignIcon icon-name="chevron-down" class="size-5" />
                    </button>
                </div>
            </Transition>

            <ConversationComposer
                ref="conversationComposer"
                v-model:new-message-text="newMessageText"
                v-model:mobile-image-quality-open="mobileImageQualityOpen"
                v-model:emoji-sticker-tab="emojiStickerTab"
                v-model:active-sticker-pack-id="activeStickerPackId"
                v-model:translate-target-modal-value="translateTargetModalValue"
                v-model:new-message-delivery-method="newMessageDeliveryMethod"
                :composer-chrome-style="composerChromeStyle"
                :is-selected-peer-blocked="isSelectedPeerBlocked"
                :new-message-images="newMessageImages"
                :new-message-image-urls="newMessageImageUrls"
                :new-message-audio="newMessageAudio"
                :new-message-files="newMessageFiles"
                :format-bytes="formatBytes"
                :open-image="openImage"
                :remove-image-attachment="removeImageAttachment"
                :remove-audio-attachment="removeAudioAttachment"
                :remove-file-attachment="removeFileAttachment"
                :on-sticker-picker-click-outside="onStickerPickerClickOutside"
                :close-mobile-attachment-menu="closeMobileAttachmentMenu"
                :toggle-mobile-attachment-menu="toggleMobileAttachmentMenu"
                :show-mobile-attachment-menu="showMobileAttachmentMenu"
                :on-mobile-attach-image-quality="onMobileAttachImageQuality"
                :on-mobile-attach-video="onMobileAttachVideo"
                :on-mobile-share-location="onMobileShareLocation"
                :on-mobile-request-location="onMobileRequestLocation"
                :on-mobile-attach-files="onMobileAttachFiles"
                :on-mobile-translate="onMobileTranslate"
                :has-translator="hasTranslator"
                :is-translating-message="isTranslatingMessage"
                :compose-input-placeholder="composeInputPlaceholder"
                :on-enter-pressed="onEnterPressed"
                :on-shift-enter-pressed="onShiftEnterPressed"
                :on-message-paste="onMessagePaste"
                :is-recording-audio-attachment="isRecordingAudioAttachment"
                :start-recording-audio-attachment="startRecordingAudioAttachment"
                :stop-recording-audio-attachment="stopRecordingAudioAttachment"
                :audio-attachment-recording-duration="audioAttachmentRecordingDuration"
                :toggle-sticker-picker="toggleStickerPicker"
                :is-sticker-picker-open="isStickerPickerOpen"
                :sticker-drop-active="stickerDropActive"
                :gif-drop-active="gifDropActive"
                :emoji-picker-data-url="emojiPickerDataUrl"
                :emoji-picker-theme-class="emojiPickerThemeClass"
                :on-emoji-picker-click="onEmojiPickerClick"
                :on-sticker-panel-drag-over="onStickerPanelDragOver"
                :on-sticker-panel-drag-leave="onStickerPanelDragLeave"
                :on-sticker-panel-drop="onStickerPanelDrop"
                :on-sticker-upload-input-change="onStickerUploadInputChange"
                :user-sticker-packs="userStickerPacks"
                :visible-stickers="visibleStickers"
                :sticker-image-url="stickerImageUrl"
                :add-sticker-from-library="addStickerFromLibrary"
                :is-sticker-uploading="isStickerUploading"
                :trigger-sticker-upload-input="triggerStickerUploadInput"
                :on-gifs-tab-selected="onGifsTabSelected"
                :on-gif-panel-drag-over="onGifPanelDragOver"
                :on-gif-panel-drag-leave="onGifPanelDragLeave"
                :on-gif-panel-drop="onGifPanelDrop"
                :on-gif-upload-input-change="onGifUploadInputChange"
                :user-gifs="userGifs"
                :gif-image-url="gifImageUrl"
                :add-gif-from-library="addGifFromLibrary"
                :is-gif-uploading="isGifUploading"
                :trigger-gif-upload-input="triggerGifUploadInput"
                :can-send-message="canSendMessage"
                :selected-peer="selectedPeer"
                :can-generate-paper-message="canGeneratePaperMessage"
                :send-message-pathfinding-tooltip="sendMessagePathfindingTooltip"
                :on-composer-send-click="onComposerSendClick"
                :enable-next-send-as-command-or-request="enableNextSendAsCommandOrRequest"
                :generate-paper-message-from-composition="generatePaperMessageFromComposition"
                :replying-to="replyingTo"
                :cancel-reply="cancelReply"
                :translate-target-bar-open="translateTargetBarOpen"
                :translate-target-modal-context="translateTargetModalContext"
                :translate-target-select-options="translateTargetSelectOptions"
                :is-translate-target-modal-working="isTranslateTargetModalWorking"
                :confirm-translate-target-modal="confirmTranslateTargetModal"
                :close-translate-target-modal="closeTranslateTargetModal"
                :on-image-selected="onImageSelected"
            />
        </div>

        <!-- hidden file input for selecting files -->
        <input ref="fileInput" type="file" multiple style="display: none" @change="onFileInputChange" />
        <!-- hidden video input for the mobile attachments menu -->
        <input ref="videoInput" type="file" accept="video/*" style="display: none" @change="onFileInputChange" />

        <ConversationMessageContextMenu
            :message-context-menu="messageContextMenu"
            :has-translator="hasTranslator"
            :lxmf-reaction-emojis="lxmfReactionEmojis"
            :is-selected-peer-blocked="isSelectedPeerBlocked"
            :selected-peer="selectedPeer"
            :reply-to-message="replyToMessage"
            :copyable-message-plain-text="copyableMessagePlainText"
            :copy-message-from-context-menu="copyMessageFromContextMenu"
            :can-translate-message-bubble-from-menu="canTranslateMessageBubbleFromMenu"
            :open-bubble-translate-from-context-menu="openBubbleTranslateFromContextMenu"
            :send-reaction-emoji-from-menu="sendReactionEmojiFromMenu"
            :open-reaction-picker="openReactionPicker"
            :show-raw-message="showRawMessage"
            :download-message-image="downloadMessageImage"
            :copy-message-image-to-clipboard="copyMessageImageToClipboard"
            :save-message-image-to-stickers="saveMessageImageToStickers"
            :can-save-message-image-as-gif="canSaveMessageImageAsGif"
            :save-message-image-to-gifs="saveMessageImageToGifs"
            :can-cancel-outbound-send="canCancelOutboundSend"
            :cancel-sending-message="cancelSendingMessage"
            :is-outbound-resendable="isOutboundResendable"
            :retry-sending-message="retrySendingMessage"
            :lift-banishment-from-message-menu="liftBanishmentFromMessageMenu"
            :delete-chat-item="deleteChatItem"
        />
    </div>

    <ConversationNoPeer
        v-else
        ref="conversationNoPeer"
        v-model:compose-address="composeAddress"
        v-model:is-compose-input-focused="isComposeInputFocused"
        :focus-compose-input="focusComposeInput"
        :sync-propagation-node="syncPropagationNode"
        :propagation-sync-overlay-icon="propagationSyncOverlayIcon"
        :is-syncing-propagation-node="isSyncingPropagationNode"
        :propagation-sync-result="propagationSyncResult"
        :copy-my-address="copyMyAddress"
        :latest-conversations="latestConversations"
        :format-time-ago="formatTimeAgo"
        :is-translating-message="isTranslatingMessage"
        :on-compose-enter-pressed="onComposeEnterPressed"
        :handle-compose-input-up="handleComposeInputUp"
        :handle-compose-input-down="handleComposeInputDown"
        :on-compose-input-blur="onComposeInputBlur"
        :compose-suggestions="composeSuggestions"
        :selected-compose-suggestion-index="selectedComposeSuggestionIndex"
        :select-compose-suggestion="selectComposeSuggestion"
        :format-destination-hash="formatDestinationHash"
        @update:selected-peer="$emit('update:selectedPeer', $event)"
    />

    <ConversationImageModalHost
        ref="conversationImageModalHost"
        :image-modal-url="imageModalUrl"
        :image-modal-gallery="imageModalGallery"
        :image-modal-index="imageModalIndex"
        :close-image-modal="closeImageModal"
        :image-modal-navigate="imageModalNavigate"
        :download-image-modal-current="downloadImageModalCurrent"
        :on-image-modal-context-menu="onImageModalContextMenu"
    />

    <Teleport to="body">
        <ContextMenuPanel
            v-click-outside="{
                handler: () => {
                    imageModalContextMenu.show = false;
                },
                capture: true,
            }"
            :show="imageModalContextMenu.show"
            :x="imageModalContextMenu.x"
            :y="imageModalContextMenu.y"
            panel-class="z-200"
        >
            <ContextMenuItem @click="downloadImageModalCurrent">
                <MaterialDesignIcon icon-name="download" class="size-4 text-sem-accent" />
                {{ $t("messages.save_image_to_device") }}
            </ContextMenuItem>
            <ContextMenuItem @click="copyImageModalCurrentToClipboard">
                <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-accent" />
                {{ $t("messages.copy_image_to_clipboard") }}
            </ContextMenuItem>
        </ContextMenuPanel>
    </Teleport>

    <PaperMessageModal
        v-if="isPaperMessageModalOpen"
        :message-hash="paperMessageHash"
        :recipient-hash="selectedPeer?.destination_hash"
        @close="isPaperMessageModalOpen = false"
    />

    <PaperMessageModal
        v-if="isPaperMessageResultModalOpen"
        :initial-uri="generatedPaperMessageUri"
        :recipient-hash="selectedPeer?.destination_hash"
        @close="
            isPaperMessageResultModalOpen = false;
            generatedPaperMessageUri = null;
        "
    />

    <Teleport to="body">
        <Transition
            enter-active-class="transition duration-200 ease-out"
            enter-from-class="opacity-0 translate-y-2"
            enter-to-class="opacity-100 translate-y-0"
            leave-active-class="transition duration-150 ease-in"
            leave-from-class="opacity-100 translate-y-0"
            leave-to-class="opacity-0 translate-y-2"
        >
            <div
                v-show="translateTargetBarOpen && translateTargetModalContext?.type === 'bubble'"
                v-click-outside="{
                    handler: onTranslateTargetBarClickOutside,
                    capture: true,
                }"
                class="translate-bubble-bar fixed z-200 w-[min(calc(100%-1.25rem),24rem)] left-1/2 -translate-x-1/2 bottom-4 sm:bottom-5 pb-[max(0.25rem,env(safe-area-inset-bottom))] pointer-events-auto"
            >
                <div
                    class="flex flex-col gap-2 rounded-2xl border border-sem-info/20 bg-sem-surface/95 dark:bg-sem-surface/95 backdrop-blur-md shadow-xl shadow-sem-info/5 dark:shadow-black/30 px-3 py-2.5"
                >
                    <div class="flex items-center gap-1.5 text-sem-info">
                        <MaterialDesignIcon icon-name="translate" class="size-4 shrink-0" />
                        <span class="text-sm font-semibold leading-none">{{
                            $t("messages.translate_select_target")
                        }}</span>
                    </div>
                    <div class="flex flex-wrap sm:flex-nowrap items-stretch gap-2">
                        <select
                            v-model="translateTargetModalValue"
                            class="flex-1 min-w-0 min-h-[2.5rem] text-sm rounded-lg border border-sem-border/90 bg-sem-surface/90 px-2.5 py-1.5 text-sem-fg"
                            :aria-label="$t('messages.translate_select_target')"
                        >
                            <option
                                v-for="opt in translateTargetSelectOptions"
                                :key="`b-${opt.value}`"
                                :value="opt.value"
                            >
                                {{ opt.label }}
                            </option>
                        </select>
                        <div class="flex items-center gap-1.5 w-full sm:w-auto justify-end sm:justify-start">
                            <button
                                type="button"
                                class="primary-chip text-xs px-3.5 py-2"
                                :disabled="!translateTargetSelectOptions.length || isTranslateTargetModalWorking"
                                @click="confirmTranslateTargetModal"
                            >
                                <span
                                    v-if="isTranslateTargetModalWorking"
                                    class="inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin align-[-0.1em] mr-1.5"
                                ></span>
                                {{ $t("translator.translate") }}
                            </button>
                            <button
                                type="button"
                                class="p-2 rounded-lg text-sem-fg-muted hover:bg-sem-fg/5 dark:hover:bg-sem-canvas/10"
                                :title="$t('common.close')"
                                :disabled="isTranslateTargetModalWorking"
                                @click="closeTranslateTargetModal"
                            >
                                <MaterialDesignIcon icon-name="close" class="size-4" />
                            </button>
                        </div>
                    </div>
                    <label class="flex items-center gap-2 text-xs text-sem-fg-muted select-none">
                        <input
                            v-model="peerTranslateAuto"
                            type="checkbox"
                            class="h-3.5 w-3.5 rounded border-sem-border/90 accent-sem-info"
                        />
                        {{ $t("messages.translate_auto_conversation") }}
                    </label>
                    <p v-if="!translateTargetSelectOptions.length" class="text-xs text-sem-warning -mt-0.5">
                        {{ $t("messages.translate_no_languages") }}
                    </p>
                </div>
            </div>
        </Transition>
    </Teleport>

    <ConversationRawMessageModal
        v-model:is-raw-message-modal-open="isRawMessageModalOpen"
        :raw-message-data="rawMessageData"
        :raw-message-has-stored-path="rawMessageHasStoredPath"
        :is-raw-message-body-oversized="isRawMessageBodyOversized"
        :raw-message-body-char-count="rawMessageBodyCharCount"
        :raw-message-json-preview-pretty="rawMessageJsonPreviewPretty"
        :copy-hash="copyHash"
        :copy-raw-message-modal-content="copyRawMessageModalContent"
    />
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import ConversationPeerHeader from "./ConversationPeerHeader.vue";
import ConversationChatItems from "./ConversationChatItems.vue";
import ConversationNoPeer from "./ConversationNoPeer.vue";
import ConversationImageModalHost from "./ConversationImageModalHost.vue";
import ConversationComposer from "./ConversationComposer.vue";
import ConversationMessageContextMenu from "./ConversationMessageContextMenu.vue";
import ConversationRawMessageModal from "./ConversationRawMessageModal.vue";
import PaperMessageModal from "./modals/PaperMessageModal.vue";
import ShareContactModal from "./modals/ShareContactModal.vue";
import TelemetryHistoryModal from "./telemetry/TelemetryHistoryModal.vue";
import "emoji-picker-element";

defineOptions({ name: "ConversationViewerLayout" });

const emit = defineEmits(["update:selectedPeer"]);

const isTelemetryHistoryModalOpen = defineModel("isTelemetryHistoryModalOpen");
const showTelemetryInChat = defineModel("showTelemetryInChat");
const contactsSearch = defineModel("contactsSearch");
const isShareContactModalOpen = defineModel("isShareContactModalOpen");
const strangerBannerDismissed = defineModel("strangerBannerDismissed");
const newMessageText = defineModel("newMessageText");
const mobileImageQualityOpen = defineModel("mobileImageQualityOpen");
const emojiStickerTab = defineModel("emojiStickerTab");
const activeStickerPackId = defineModel("activeStickerPackId");
const translateTargetModalValue = defineModel("translateTargetModalValue");
const newMessageDeliveryMethod = defineModel("newMessageDeliveryMethod");
const composeAddress = defineModel("composeAddress");
const isComposeInputFocused = defineModel("isComposeInputFocused");
const peerTranslateAuto = defineModel("peerTranslateAuto");
const isPaperMessageModalOpen = defineModel("isPaperMessageModalOpen");
const isPaperMessageResultModalOpen = defineModel("isPaperMessageResultModalOpen");
const generatedPaperMessageUri = defineModel("generatedPaperMessageUri");
const isRawMessageModalOpen = defineModel("isRawMessageModalOpen");

defineProps({
    selectedPeer: {
        default: null,
        validator(value) {
            return value == null || (typeof value === "object" && !Array.isArray(value));
        },
    },
    configStore: { required: true },
    isSelectedPeerBlocked: { type: Boolean, required: true },
    compactPeerActions: { required: true },
    hasFailedOrCancelledMessages: { type: Boolean, required: true },
    messageIconStyle: { required: true },
    selectedPeerPath: { required: true },
    peerPathSnapshot: { required: true },
    peerPathLoading: { required: true },
    peerPathWarming: { required: true },
    selectedPeerSignalMetrics: { required: true },
    selectedPeerLxmfStampInfo: { required: true },
    pathfinderInProgress: { type: Boolean, required: true },
    updateCustomDisplayName: { required: true },
    copyHash: { required: true },
    onDestinationPathClick: { required: true },
    onSignalMetricsClick: { required: true },
    onStampInfoClick: { required: true },
    runPathFinderQuickRequest: { required: true },
    runPathFinderForceFind: { required: true },
    runPathFinderDropAndRequest: { required: true },
    onConversationDeleted: { required: true },
    openConversationPopout: { required: true },
    retryAllFailedOrCancelledMessages: { required: true },
    onStartCall: { required: true },
    openShareContactModal: { required: true },
    close: { required: true },
    selectedPeerTelemetryItems: { type: Array, required: true },
    formatTimeAgo: { required: true },
    telemetryModalGradientSuffix: { required: true },
    viewLocationOnMap: { required: true },
    filteredContacts: { type: Array, required: true },
    lxmfContactResolvedIcon: { required: true },
    lxmfDeliveryDestinationHexFromContact: { required: true },
    shareContact: { required: true },
    composerImageDropActive: { type: Boolean, required: true },
    onComposerImageDragOver: { required: true },
    onComposerImageDragLeave: { required: true },
    onComposerImageDrop: { required: true },
    isStrangerPeer: { type: Boolean, required: true },
    showUnknownContactBanner: { type: Boolean, required: true },
    addStrangerAsContact: { required: true },
    useVirtualMessageList: { type: Boolean, required: true },
    messagesViewportReady: { type: Boolean, required: true },
    onMessagesScroll: { required: true },
    selectedPeerChatItems: { type: Array, required: true },
    composerContentPad: { required: true },
    isLoadingPrevious: { type: Boolean, required: true },
    hasMorePrevious: { type: Boolean, required: true },
    loadPrevious: { required: true },
    selectedPeerChatDisplayGroupsOldestFirstAugmented: { required: true },
    conversationViewerSelf: { required: true },
    freshInboundFlowKeys: { required: true },
    getMessagesScrollElement: { required: true },
    reactionPickerChatItem: {
        default: null,
        validator(value) {
            return value == null || typeof value === "object";
        },
    },
    closeReactionPicker: { required: true },
    reactionPickerStyle: { required: true },
    onReactionPickerDragStart: { required: true },
    emojiPickerDataUrl: { required: true },
    emojiPickerThemeClass: { required: true },
    onReactionPickerEmojiClick: { required: true },
    autoScrollOnNewMessage: { type: Boolean, required: true },
    scrollFabBottom: { required: true },
    scrollMessagesToBottom: { required: true },
    composerChromeStyle: { required: true },
    newMessageImages: { required: true },
    newMessageImageUrls: { required: true },
    newMessageAudio: { required: true },
    newMessageFiles: { required: true },
    formatBytes: { required: true },
    openImage: { required: true },
    removeImageAttachment: { required: true },
    removeAudioAttachment: { required: true },
    removeFileAttachment: { required: true },
    onStickerPickerClickOutside: { required: true },
    closeMobileAttachmentMenu: { required: true },
    toggleMobileAttachmentMenu: { required: true },
    showMobileAttachmentMenu: { type: Boolean, required: true },
    onMobileAttachImageQuality: { required: true },
    onMobileAttachVideo: { required: true },
    onMobileShareLocation: { required: true },
    onMobileRequestLocation: { required: true },
    onMobileAttachFiles: { required: true },
    onMobileTranslate: { required: true },
    hasTranslator: { type: Boolean, required: true },
    isTranslatingMessage: { type: Boolean, required: true },
    composeInputPlaceholder: { required: true },
    onEnterPressed: { required: true },
    onShiftEnterPressed: { required: true },
    onMessagePaste: { required: true },
    isRecordingAudioAttachment: { type: Boolean, required: true },
    startRecordingAudioAttachment: { required: true },
    stopRecordingAudioAttachment: { required: true },
    audioAttachmentRecordingDuration: { required: true },
    toggleStickerPicker: { required: true },
    isStickerPickerOpen: { type: Boolean, required: true },
    stickerDropActive: { type: Boolean, required: true },
    gifDropActive: { type: Boolean, required: true },
    onEmojiPickerClick: { required: true },
    onStickerPanelDragOver: { required: true },
    onStickerPanelDragLeave: { required: true },
    onStickerPanelDrop: { required: true },
    onStickerUploadInputChange: { required: true },
    userStickerPacks: { type: Array, required: true },
    visibleStickers: { type: Array, required: true },
    stickerImageUrl: { required: true },
    addStickerFromLibrary: { required: true },
    isStickerUploading: { type: Boolean, required: true },
    triggerStickerUploadInput: { required: true },
    onGifsTabSelected: { required: true },
    onGifPanelDragOver: { required: true },
    onGifPanelDragLeave: { required: true },
    onGifPanelDrop: { required: true },
    onGifUploadInputChange: { required: true },
    userGifs: { type: Array, required: true },
    gifImageUrl: { required: true },
    addGifFromLibrary: { required: true },
    isGifUploading: { type: Boolean, required: true },
    triggerGifUploadInput: { required: true },
    canSendMessage: { type: Boolean, required: true },
    canGeneratePaperMessage: { type: Boolean, required: true },
    sendMessagePathfindingTooltip: { required: true },
    onComposerSendClick: { required: true },
    enableNextSendAsCommandOrRequest: { required: true },
    generatePaperMessageFromComposition: { required: true },
    replyingTo: {
        default: null,
        validator(value) {
            return value == null || typeof value === "object";
        },
    },
    cancelReply: { required: true },
    translateTargetBarOpen: { type: Boolean, required: true },
    translateTargetModalContext: {
        default: null,
        validator(value) {
            return value == null || typeof value === "object";
        },
    },
    translateTargetSelectOptions: { type: Array, required: true },
    isTranslateTargetModalWorking: { type: Boolean, required: true },
    confirmTranslateTargetModal: { required: true },
    closeTranslateTargetModal: { required: true },
    onImageSelected: { required: true },
    onFileInputChange: { required: true },
    messageContextMenu: { required: true },
    lxmfReactionEmojis: { required: true },
    replyToMessage: { required: true },
    copyableMessagePlainText: { required: true },
    copyMessageFromContextMenu: { required: true },
    canTranslateMessageBubbleFromMenu: { required: true },
    openBubbleTranslateFromContextMenu: { required: true },
    sendReactionEmojiFromMenu: { required: true },
    openReactionPicker: { required: true },
    showRawMessage: { required: true },
    downloadMessageImage: { required: true },
    copyMessageImageToClipboard: { required: true },
    saveMessageImageToStickers: { required: true },
    canSaveMessageImageAsGif: { required: true },
    saveMessageImageToGifs: { required: true },
    canCancelOutboundSend: { required: true },
    cancelSendingMessage: { required: true },
    isOutboundResendable: { required: true },
    retrySendingMessage: { required: true },
    liftBanishmentFromMessageMenu: { required: true },
    deleteChatItem: { required: true },
    focusComposeInput: { required: true },
    syncPropagationNode: { required: true },
    propagationSyncOverlayIcon: { required: true },
    isSyncingPropagationNode: { type: Boolean, required: true },
    propagationSyncResult: { required: true },
    copyMyAddress: { required: true },
    latestConversations: { type: Array, required: true },
    onComposeEnterPressed: { required: true },
    handleComposeInputUp: { required: true },
    handleComposeInputDown: { required: true },
    onComposeInputBlur: { required: true },
    composeSuggestions: { type: Array, required: true },
    selectedComposeSuggestionIndex: { required: true },
    selectComposeSuggestion: { required: true },
    formatDestinationHash: { required: true },
    imageModalUrl: { required: true },
    imageModalGallery: { required: true },
    imageModalIndex: { required: true },
    closeImageModal: { required: true },
    imageModalNavigate: { required: true },
    downloadImageModalCurrent: { required: true },
    onImageModalContextMenu: { required: true },
    imageModalContextMenu: { required: true },
    copyImageModalCurrentToClipboard: { required: true },
    paperMessageHash: {
        default: null,
        validator(value) {
            return value == null || typeof value === "string";
        },
    },
    onTranslateTargetBarClickOutside: { required: true },
    rawMessageData: {
        default: null,
        validator(value) {
            return value == null || typeof value === "object";
        },
    },
    rawMessageHasStoredPath: { required: true },
    isRawMessageBodyOversized: { type: Boolean, required: true },
    rawMessageBodyCharCount: { required: true },
    rawMessageJsonPreviewPretty: { required: true },
    copyRawMessageModalContent: { required: true },
});

const conversationPeerHeader = ref(null);
const conversationChatItems = ref(null);
const reactionPickerPanel = ref(null);
const conversationComposer = ref(null);
const fileInput = ref(null);
const videoInput = ref(null);
const conversationNoPeer = ref(null);
const conversationImageModalHost = ref(null);

defineExpose({
    conversationPeerHeader,
    conversationChatItems,
    reactionPickerPanel,
    conversationComposer,
    fileInput,
    videoInput,
    conversationNoPeer,
    conversationImageModalHost,
});
</script>

<style scoped src="./conversationViewer.css"></style>
