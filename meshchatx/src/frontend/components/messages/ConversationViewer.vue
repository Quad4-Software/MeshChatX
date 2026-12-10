<!-- SPDX-License-Identifier: 0BSD AND MIT -->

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

            <!-- chat items -->
            <div class="flex-1 min-h-0 min-w-0 relative flex flex-col">
                <div
                    id="messages"
                    ref="messagesScroll"
                    class="flex-1 min-h-0 overflow-y-auto bg-sem-canvas"
                    style="overflow-anchor: none; overscroll-behavior-y: contain"
                    :data-message-list-mode="useVirtualMessageList ? 'virtual' : 'flow'"
                    :aria-busy="!messagesViewportReady ? 'true' : undefined"
                    @scroll="onMessagesScroll"
                >
                    <div
                        v-if="selectedPeerChatItems.length > 0"
                        :key="selectedPeer ? selectedPeer.destination_hash : ''"
                        class="min-w-0 px-4 pt-6"
                        :style="{ paddingBottom: composerContentPad }"
                        :class="useVirtualMessageList ? 'relative flex flex-col' : 'flex flex-col'"
                    >
                        <template v-if="!useVirtualMessageList">
                            <button
                                v-show="!isLoadingPrevious && hasMorePrevious"
                                id="load-previous"
                                type="button"
                                class="flex items-center gap-2 mx-auto mb-4 bg-sem-surface border border-sem-border px-4 py-2 hover:bg-sem-surface-muted rounded-full shadow-xs text-sm font-medium text-sem-fg-muted transition-colors"
                                @click="loadPrevious"
                            >
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke-width="1.5"
                                    stroke="currentColor"
                                    class="w-4 h-4"
                                >
                                    <path
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                        d="m15 11.25-3-3m0 0-3 3m3-3v7.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                                    />
                                </svg>
                                <span>{{ $t("messages.load_previous") }}</span>
                            </button>
                            <div class="flex flex-col min-w-0 [overflow-anchor:none]">
                                <template
                                    v-for="entry in selectedPeerChatDisplayGroupsOldestFirstAugmented"
                                    :key="entry.key"
                                >
                                    <ConversationMessageEntry
                                        :entry="entry"
                                        :cv="conversationViewerSelf"
                                        :class="{ 'msg-enter-self': freshInboundFlowKeys.has(entry.key) }"
                                    />
                                </template>
                            </div>
                        </template>
                        <template v-else>
                            <button
                                v-show="!isLoadingPrevious && hasMorePrevious"
                                id="load-previous"
                                type="button"
                                class="absolute top-2 left-1/2 z-20 -translate-x-1/2 flex items-center gap-2 bg-sem-surface/95 dark:bg-sem-canvas/95 backdrop-blur-sm border border-sem-border px-4 py-2 hover:bg-sem-surface-muted rounded-full shadow-xs text-sm font-medium text-sem-fg-muted transition-colors"
                                @click="loadPrevious"
                            >
                                <svg
                                    xmlns="http://www.w3.org/2000/svg"
                                    fill="none"
                                    viewBox="0 0 24 24"
                                    stroke-width="1.5"
                                    stroke="currentColor"
                                    class="w-4 h-4"
                                >
                                    <path
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                        d="m15 11.25-3-3m0 0-3 3m3-3v7.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
                                    />
                                </svg>
                                <span>{{ $t("messages.load_previous") }}</span>
                            </button>
                            <ConversationMessageListVirtual
                                ref="messageListVirtual"
                                :groups="selectedPeerChatDisplayGroupsOldestFirstAugmented"
                                :list-key="selectedPeer ? selectedPeer.destination_hash : ''"
                                :get-scroll-element="getMessagesScrollElement"
                                :cv="conversationViewerSelf"
                            />
                        </template>
                    </div>
                </div>
                <div
                    v-if="!messagesViewportReady"
                    class="absolute inset-0 z-20 bg-sem-surface pointer-events-none select-none overflow-hidden px-4 py-6 space-y-5"
                    aria-hidden="true"
                >
                    <div
                        v-for="n in 8"
                        :key="'msg-skel-' + n"
                        class="flex"
                        :class="n % 2 === 0 ? 'justify-end' : 'justify-start'"
                    >
                        <div
                            class="flex flex-col gap-1.5"
                            :class="[n % 2 === 0 ? 'items-end' : 'items-start', n % 3 === 0 ? 'w-2/5' : 'w-3/5']"
                        >
                            <Skeleton
                                variant="line"
                                :root-class="n % 3 === 1 ? 'h-8 rounded-2xl' : 'h-6 rounded-2xl'"
                            />
                            <Skeleton variant="line" root-class="w-1/3 h-2" />
                        </div>
                    </div>
                </div>
            </div>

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

            <!-- send message: floating composer, transparent backdrop -->
            <div
                ref="composerOverlay"
                class="absolute inset-x-0 bottom-0 z-30 w-full px-3 sm:px-4 pt-1"
                :style="composerChromeStyle"
            >
                <div class="w-full">
                    <!-- banished user notification -->
                    <div
                        v-if="isSelectedPeerBlocked"
                        class="mb-3 p-3 bg-sem-warning/5 border border-sem-warning/20 rounded-lg flex items-center gap-2"
                    >
                        <svg
                            xmlns="http://www.w3.org/2000/svg"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke-width="2"
                            stroke="currentColor"
                            class="w-5 h-5 text-sem-warning shrink-0"
                        >
                            <path
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                            />
                        </svg>
                        <span class="text-sm text-sem-warning">{{ $t("messages.banished_peer_notice") }}</span>
                    </div>

                    <!-- message composer -->
                    <div>
                        <div class="space-y-2 mb-2">
                            <!-- image attachments (mosaic, separate from text field) -->
                            <div
                                v-if="newMessageImages.length > 0"
                                class="w-full max-w-[min(280px,100%)] rounded-xl overflow-hidden ring-1 ring-black/10 dark:ring-white/10 shadow-xs bg-black/5 dark:bg-sem-surface/5"
                            >
                                <div v-if="newMessageImages.length === 1" class="relative group">
                                    <button
                                        type="button"
                                        class="block w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                                        @click.stop="openImage(newMessageImageUrls[0], newMessageImageUrls)"
                                    >
                                        <img
                                            v-if="newMessageImageUrls[0]"
                                            :src="newMessageImageUrls[0]"
                                            class="max-h-52 w-full object-contain object-center bg-black/5 dark:bg-sem-surface/5"
                                        />
                                    </button>
                                    <button
                                        type="button"
                                        class="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-sem-surface border border-sem-border text-sem-fg-muted hover:bg-sem-danger/10 hover:text-sem-danger shadow-md"
                                        @click.stop="removeImageAttachment(0)"
                                    >
                                        <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <div v-else-if="newMessageImages.length === 2" class="grid grid-cols-2 gap-0.5">
                                    <div v-for="(image, index) in newMessageImages" :key="index" class="relative group">
                                        <button
                                            type="button"
                                            class="relative block aspect-square min-h-[88px] w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                                            @click.stop="openImage(newMessageImageUrls[index], newMessageImageUrls)"
                                        >
                                            <img
                                                v-if="newMessageImageUrls[index]"
                                                :src="newMessageImageUrls[index]"
                                                class="h-full w-full object-cover"
                                            />
                                        </button>
                                        <button
                                            type="button"
                                            class="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white hover:bg-black/70 shadow-md"
                                            @click.stop="removeImageAttachment(index)"
                                        >
                                            <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <div v-else-if="newMessageImages.length === 3" class="grid grid-cols-2 gap-0.5">
                                    <div v-for="index in [0, 1]" :key="index" class="relative group">
                                        <button
                                            type="button"
                                            class="relative block aspect-square min-h-[88px] w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                                            @click.stop="openImage(newMessageImageUrls[index], newMessageImageUrls)"
                                        >
                                            <img
                                                v-if="newMessageImageUrls[index]"
                                                :src="newMessageImageUrls[index]"
                                                class="h-full w-full object-cover"
                                            />
                                        </button>
                                        <button
                                            type="button"
                                            class="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white hover:bg-black/70 shadow-md"
                                            @click.stop="removeImageAttachment(index)"
                                        >
                                            <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                    <div class="relative group col-span-2">
                                        <button
                                            type="button"
                                            class="relative block aspect-2/1 max-h-44 w-full min-h-[72px] overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                                            @click.stop="openImage(newMessageImageUrls[2], newMessageImageUrls)"
                                        >
                                            <img
                                                v-if="newMessageImageUrls[2]"
                                                :src="newMessageImageUrls[2]"
                                                class="h-full w-full object-cover"
                                            />
                                        </button>
                                        <button
                                            type="button"
                                            class="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white hover:bg-black/70 shadow-md"
                                            @click.stop="removeImageAttachment(2)"
                                        >
                                            <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                                <div v-else class="grid grid-cols-2 gap-0.5">
                                    <div
                                        v-for="slot in Math.min(4, newMessageImages.length)"
                                        :key="'compose-mosaic-' + slot"
                                        class="relative group"
                                    >
                                        <button
                                            type="button"
                                            class="relative block aspect-square min-h-[88px] w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                                            @click.stop="openImage(newMessageImageUrls[slot - 1], newMessageImageUrls)"
                                        >
                                            <img
                                                v-if="newMessageImageUrls[slot - 1]"
                                                :src="newMessageImageUrls[slot - 1]"
                                                class="h-full w-full object-cover"
                                            />
                                            <div
                                                v-if="slot === 4 && newMessageImages.length > 4"
                                                class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55 text-2xl font-bold text-white"
                                            >
                                                +{{ newMessageImages.length - 4 }}
                                            </div>
                                        </button>
                                        <button
                                            type="button"
                                            class="absolute top-1 right-1 inline-flex items-center justify-center min-h-[44px] min-w-[44px] w-11 h-11 rounded-full text-white"
                                            @click.stop="removeImageAttachment(slot - 1)"
                                        >
                                            <span
                                                class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 hover:bg-black/70 shadow-md"
                                            >
                                                <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                                            </span>
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <!-- audio attachment -->
                            <div v-if="newMessageAudio" class="attachment-card">
                                <div class="attachment-card__body w-full">
                                    <div class="attachment-card__title">{{ $t("messages.voice_note") }}</div>
                                    <div class="attachment-card__meta mb-2">
                                        {{ formatBytes(newMessageAudio.audio_blob.size) }}
                                    </div>
                                    <AudioWaveformPlayer :src="newMessageAudio.audio_preview_url" :is-outbound="true" />
                                </div>
                                <button type="button" class="attachment-card__remove" @click="removeAudioAttachment">
                                    <MaterialDesignIcon icon-name="delete" class="w-4 h-4" />
                                </button>
                            </div>

                            <!-- file attachments -->
                            <div v-if="newMessageFiles.length > 0" class="flex flex-wrap gap-2">
                                <div
                                    v-for="file in newMessageFiles"
                                    :key="file.name + file.size"
                                    class="attachment-chip"
                                >
                                    <div class="flex items-center gap-2">
                                        <MaterialDesignIcon icon-name="paperclip" class="w-4 h-4 text-sem-fg-muted" />
                                        <div class="text-sm text-sem-fg truncate max-w-[160px]">
                                            {{ file.name }}
                                        </div>
                                        <span class="text-xs text-sem-fg-muted">{{ formatBytes(file.size) }}</span>
                                    </div>
                                    <button
                                        type="button"
                                        class="attachment-chip__remove"
                                        @click="removeFileAttachment(file)"
                                    >
                                        <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- text input + send: single pill containing paperclip,
                             textarea, emoji, mic. Round send sits outside. -->
                        <div class="flex items-end gap-2 min-w-0">
                            <div
                                v-click-outside="{ handler: onStickerPickerClickOutside, capture: true }"
                                class="composer-pill relative flex-1 min-w-0 flex items-end gap-0.5 rounded-2xl border border-sem-border bg-sem-surface/40 backdrop-blur-md pl-1.5 pr-1 transition-all focus-within:ring-2 focus-within:ring-sem-focus focus-within:border-sem-focus-border shadow-xs"
                            >
                                <!-- attachments button inside the pill, left side -->
                                <div v-click-outside="closeMobileAttachmentMenu" class="relative shrink-0 self-center">
                                    <button
                                        type="button"
                                        class="inline-flex items-center justify-center rounded-xl size-8 text-sem-fg-muted hover:bg-sem-surface-raised hover:text-sem-fg transition-colors"
                                        :title="$t('messages.attachments')"
                                        @click.stop="toggleMobileAttachmentMenu"
                                    >
                                        <MaterialDesignIcon icon-name="paperclip" class="w-5 h-5" />
                                    </button>
                                    <div
                                        v-if="showMobileAttachmentMenu"
                                        class="absolute left-0 bottom-full mb-2 z-50 min-w-[200px] rounded-xl border border-sem-border bg-sem-surface shadow-lg"
                                    >
                                        <div
                                            class="absolute -bottom-[5px] left-4 w-2.5 h-2.5 rotate-45 bg-sem-surface border-b border-r border-sem-border"
                                            aria-hidden="true"
                                        ></div>
                                        <div class="overflow-hidden rounded-xl">
                                            <div class="max-h-[70vh] overflow-y-auto">
                                                <button
                                                    type="button"
                                                    class="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-semibold text-sem-fg hover:bg-sem-surface-muted border-b border-sem-border/50"
                                                    @click="mobileImageQualityOpen = !mobileImageQualityOpen"
                                                >
                                                    <MaterialDesignIcon icon-name="image-plus" class="size-4" />
                                                    <span class="flex-1 text-left">{{ $t("messages.add_image") }}</span>
                                                    <MaterialDesignIcon
                                                        :icon-name="
                                                            mobileImageQualityOpen ? 'chevron-up' : 'chevron-down'
                                                        "
                                                        class="size-4 text-sem-fg-muted"
                                                    />
                                                </button>
                                                <div
                                                    v-if="mobileImageQualityOpen"
                                                    class="border-b border-sem-border/50"
                                                >
                                                    <button
                                                        v-for="quality in ['low', 'medium', 'high', 'original']"
                                                        :key="quality"
                                                        type="button"
                                                        class="w-full text-left pl-9 pr-3 py-2 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                                                        @click="onMobileAttachImageQuality(quality)"
                                                    >
                                                        {{ $t(`messages.image_quality_${quality}`) }}
                                                    </button>
                                                </div>
                                                <button
                                                    type="button"
                                                    class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                                                    @click="onMobileAttachVideo"
                                                >
                                                    <MaterialDesignIcon icon-name="video-plus" class="size-4" />
                                                    {{ $t("messages.add_video") }}
                                                </button>
                                                <button
                                                    type="button"
                                                    class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                                                    @click="onMobileShareLocation"
                                                >
                                                    <MaterialDesignIcon icon-name="map-marker" class="size-4" />
                                                    {{ $t("messages.share_location") }}
                                                </button>
                                                <button
                                                    type="button"
                                                    class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                                                    @click="onMobileRequestLocation"
                                                >
                                                    <MaterialDesignIcon
                                                        icon-name="map-marker-question"
                                                        class="size-4"
                                                    />
                                                    {{ $t("messages.request_location") }}
                                                </button>
                                                <button
                                                    type="button"
                                                    class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                                                    @click="onMobileAttachFiles"
                                                >
                                                    <MaterialDesignIcon icon-name="file-plus" class="size-4" />
                                                    {{ $t("messages.add_files") }}
                                                </button>
                                                <button
                                                    v-if="hasTranslator && newMessageText"
                                                    type="button"
                                                    class="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-sem-fg-secondary hover:bg-sem-surface-muted"
                                                    @click="onMobileTranslate"
                                                >
                                                    <MaterialDesignIcon icon-name="translate" class="size-4" />
                                                    {{ $t("translator.translate") }}
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <textarea
                                    id="message-input"
                                    ref="message-input"
                                    v-model="newMessageText"
                                    :readonly="isTranslatingMessage"
                                    class="composer-textarea bg-transparent border-0 text-sem-fg text-sm block flex-1 min-w-0 px-2 py-2.5 resize-none transition-all placeholder:text-sem-fg-muted min-h-[40px] max-h-[200px] overflow-y-auto leading-snug focus:outline-none focus:ring-0"
                                    rows="1"
                                    spellcheck="true"
                                    :placeholder="composeInputPlaceholder"
                                    @keydown.enter.exact.prevent="onEnterPressed"
                                    @keydown.enter.shift.exact.prevent="onShiftEnterPressed"
                                    @paste="onMessagePaste"
                                ></textarea>
                                <div class="shrink-0 self-center flex items-center gap-0">
                                    <AddAudioButton
                                        :is-recording-audio-attachment="isRecordingAudioAttachment"
                                        @start-recording="startRecordingAudioAttachment($event)"
                                        @stop-recording="stopRecordingAudioAttachment"
                                    >
                                        <span class="text-[10px] whitespace-nowrap">
                                            {{
                                                $t("messages.recording", {
                                                    duration: audioAttachmentRecordingDuration,
                                                })
                                            }}
                                        </span>
                                    </AddAudioButton>
                                    <button
                                        type="button"
                                        class="inline-flex shrink-0 items-center justify-center rounded-lg size-8 text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg transition-colors"
                                        :title="$t('stickers.picker_tooltip')"
                                        @click.stop="toggleStickerPicker"
                                    >
                                        <MaterialDesignIcon icon-name="emoticon-outline" class="w-5 h-5" />
                                    </button>
                                </div>
                                <div
                                    v-if="isStickerPickerOpen"
                                    class="dropdown-caret pointer-events-none absolute bottom-[calc(100%+3px)] right-5 z-50 border-b border-r border-sem-border"
                                    aria-hidden="true"
                                ></div>
                                <div
                                    v-if="isStickerPickerOpen"
                                    class="absolute bottom-full right-0 mb-2 z-50 w-[min(320px,85vw)] max-h-[min(420px,70vh)] flex flex-col rounded-2xl border border-sem-border bg-sem-surface shadow-xl overflow-hidden"
                                    :class="{
                                        'ring-2 ring-sem-focus/50 ring-offset-2 ring-offset-sem-surface':
                                            (stickerDropActive && emojiStickerTab === 'stickers') ||
                                            (gifDropActive && emojiStickerTab === 'gifs'),
                                    }"
                                    @click.stop
                                >
                                    <div class="flex shrink-0 border-b border-sem-border p-1 gap-0.5" role="tablist">
                                        <button
                                            type="button"
                                            role="tab"
                                            :aria-selected="emojiStickerTab === 'emoji'"
                                            class="flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors"
                                            :class="
                                                emojiStickerTab === 'emoji'
                                                    ? 'bg-sem-info/10 text-sem-info'
                                                    : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                                            "
                                            @click="emojiStickerTab = 'emoji'"
                                        >
                                            {{ $t("stickers.tab_emojis") }}
                                        </button>
                                        <button
                                            type="button"
                                            role="tab"
                                            :aria-selected="emojiStickerTab === 'stickers'"
                                            class="flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors"
                                            :class="
                                                emojiStickerTab === 'stickers'
                                                    ? 'bg-sem-info/10 text-sem-info'
                                                    : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                                            "
                                            @click="emojiStickerTab = 'stickers'"
                                        >
                                            {{ $t("stickers.tab_stickers") }}
                                        </button>
                                        <button
                                            type="button"
                                            role="tab"
                                            :aria-selected="emojiStickerTab === 'gifs'"
                                            class="flex-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors"
                                            :class="
                                                emojiStickerTab === 'gifs'
                                                    ? 'bg-sem-info/10 text-sem-info'
                                                    : 'text-sem-fg-muted hover:bg-sem-surface-muted'
                                            "
                                            @click="onGifsTabSelected"
                                        >
                                            {{ $t("gifs.tab_gifs") }}
                                        </button>
                                    </div>
                                    <div
                                        v-show="emojiStickerTab === 'emoji'"
                                        class="min-h-0 flex-1 flex flex-col overflow-hidden p-0"
                                        role="tabpanel"
                                    >
                                        <emoji-picker
                                            :data-source="emojiPickerDataUrl"
                                            :class="emojiPickerThemeClass"
                                            class="compose-emoji-picker"
                                            @emoji-click="onEmojiPickerClick"
                                        />
                                    </div>
                                    <div
                                        v-show="emojiStickerTab === 'stickers'"
                                        class="min-h-0 flex-1 overflow-y-auto p-2"
                                        role="tabpanel"
                                        @dragover.prevent.stop="onStickerPanelDragOver"
                                        @dragleave.prevent.stop="onStickerPanelDragLeave"
                                        @drop.prevent.stop="onStickerPanelDrop"
                                    >
                                        <input
                                            ref="sticker-upload-input"
                                            type="file"
                                            accept="image/png,image/jpeg,image/gif,image/webp,image/bmp,video/webm,application/x-tgsticker,.png,.jpg,.jpeg,.gif,.webp,.bmp,.webm,.tgs"
                                            multiple
                                            class="hidden"
                                            @change="onStickerUploadInputChange"
                                        />
                                        <div
                                            v-if="userStickerPacks.length > 0"
                                            class="flex shrink-0 gap-1 overflow-x-auto pb-2 mb-2 border-b border-sem-border"
                                        >
                                            <button
                                                type="button"
                                                class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium border"
                                                :class="
                                                    activeStickerPackId === null
                                                        ? 'bg-sem-info/10 border-sem-info text-sem-info'
                                                        : 'border-transparent text-sem-fg-muted hover:bg-sem-surface-muted'
                                                "
                                                @click="activeStickerPackId = null"
                                            >
                                                {{ $t("sticker_packs.all") }}
                                            </button>
                                            <button
                                                v-for="pack in userStickerPacks"
                                                :key="pack.id"
                                                type="button"
                                                class="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium border max-w-[120px] truncate"
                                                :class="
                                                    activeStickerPackId === pack.id
                                                        ? 'bg-sem-info/10 border-sem-info text-sem-info'
                                                        : 'border-transparent text-sem-fg-muted hover:bg-sem-surface-muted'
                                                "
                                                :title="pack.title"
                                                @click="activeStickerPackId = pack.id"
                                            >
                                                {{ pack.title }}
                                            </button>
                                        </div>
                                        <div v-if="visibleStickers.length > 0" class="grid grid-cols-4 gap-2 mb-2">
                                            <button
                                                v-for="s in visibleStickers"
                                                :key="s.id"
                                                type="button"
                                                class="aspect-square rounded-lg overflow-hidden border border-sem-border hover:ring-2 hover:ring-sem-focus/50 bg-sem-surface-muted"
                                                :title="s.name || s.emoji || 'Sticker'"
                                                @click="addStickerFromLibrary(s)"
                                            >
                                                <StickerView :src="stickerImageUrl(s.id)" :image-type="s.image_type" />
                                            </button>
                                        </div>
                                        <div
                                            v-if="visibleStickers.length === 0"
                                            class="text-center text-sm text-sem-fg-muted mb-2 px-1"
                                        >
                                            {{ $t("stickers.empty_library") }}
                                        </div>
                                        <button
                                            type="button"
                                            class="w-full rounded-xl border-2 border-dashed border-sem-border px-2 py-2 text-xs hover:border-sem-accent"
                                            :class="stickerDropActive ? 'border-sem-accent bg-sem-info/5' : ''"
                                            :disabled="isStickerUploading"
                                            @click="triggerStickerUploadInput"
                                        >
                                            <div class="flex items-center justify-center gap-1">
                                                <MaterialDesignIcon icon-name="upload" class="size-4 text-sem-accent" />
                                                {{ $t("stickers.upload_short") }}
                                            </div>
                                        </button>
                                    </div>
                                    <div
                                        v-show="emojiStickerTab === 'gifs'"
                                        class="min-h-0 flex-1 overflow-y-auto p-2"
                                        role="tabpanel"
                                        @dragover.prevent.stop="onGifPanelDragOver"
                                        @dragleave.prevent.stop="onGifPanelDragLeave"
                                        @drop.prevent.stop="onGifPanelDrop"
                                    >
                                        <input
                                            ref="gif-upload-input"
                                            type="file"
                                            accept="image/gif,image/webp,.gif,.webp"
                                            multiple
                                            class="hidden"
                                            @change="onGifUploadInputChange"
                                        />
                                        <div v-if="userGifs.length > 0" class="grid grid-cols-2 gap-2 mb-2">
                                            <button
                                                v-for="g in userGifs"
                                                :key="g.id"
                                                type="button"
                                                class="relative aspect-video rounded-lg overflow-hidden border border-sem-border hover:ring-2 hover:ring-sem-focus/50 group"
                                                :title="g.name || 'GIF'"
                                                @click="addGifFromLibrary(g)"
                                            >
                                                <InViewAnimatedImg
                                                    :src="gifImageUrl(g.id)"
                                                    fit-parent
                                                    img-class="w-full h-full object-contain bg-sem-surface-muted"
                                                />
                                                <span
                                                    v-if="g.usage_count > 0"
                                                    class="pointer-events-none absolute bottom-1 right-1 rounded-full bg-black/60 text-white text-[10px] px-1.5 py-0.5"
                                                >
                                                    {{ g.usage_count }}
                                                </span>
                                            </button>
                                        </div>
                                        <div
                                            v-if="userGifs.length === 0"
                                            class="text-center text-sm text-sem-fg-muted mb-2 px-1"
                                        >
                                            {{ $t("gifs.empty_library") }}
                                        </div>
                                        <button
                                            type="button"
                                            class="w-full rounded-xl border-2 border-dashed border-sem-border px-3 py-3 text-left transition-colors hover:border-sem-accent hover:hover:bg-sem-info/10"
                                            :class="gifDropActive ? 'border-sem-accent bg-sem-info/5' : ''"
                                            :disabled="isGifUploading"
                                            @click="triggerGifUploadInput"
                                        >
                                            <div class="flex items-start gap-2">
                                                <MaterialDesignIcon
                                                    icon-name="upload"
                                                    class="size-5 shrink-0 text-sem-accent mt-0.5"
                                                />
                                                <div class="min-w-0">
                                                    <div class="text-xs font-medium text-sem-fg">
                                                        {{
                                                            userGifs.length > 0
                                                                ? $t("gifs.add_more_hint")
                                                                : $t("gifs.drop_or_click_hint")
                                                        }}
                                                    </div>
                                                    <div v-if="isGifUploading" class="text-[11px] text-sem-accent mt-1">
                                                        {{ $t("common.loading") }}
                                                    </div>
                                                </div>
                                            </div>
                                        </button>
                                    </div>
                                </div>
                            </div>
                            <div class="shrink-0 flex items-center">
                                <SendMessageButton
                                    :is-sending-message="false"
                                    :can-send-message="canSendMessage"
                                    :can-open-send-menu="Boolean(selectedPeer)"
                                    :can-generate-paper="canGeneratePaperMessage"
                                    :delivery-method="newMessageDeliveryMethod"
                                    :compact="true"
                                    :sending-tooltip="sendMessagePathfindingTooltip"
                                    @send="onComposerSendClick"
                                    @delivery-method-changed="newMessageDeliveryMethod = $event"
                                    @send-command-or-request="enableNextSendAsCommandOrRequest"
                                    @send-paper-compose="generatePaperMessageFromComposition"
                                />
                            </div>
                        </div>

                        <!-- reply preview -->
                        <div
                            v-if="replyingTo"
                            class="mt-2 p-2 rounded-xl bg-sem-surface-muted/50 border border-sem-border/50 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200"
                        >
                            <div class="flex-1 min-w-0 border-l-2 border-sem-accent pl-3">
                                <div class="flex items-center gap-1 text-[11px] font-medium text-sem-accent mb-0.5">
                                    <MaterialDesignIcon icon-name="reply" class="size-3" />
                                    {{ $t("messages.replying_to") }}
                                </div>
                                <div class="text-xs text-sem-fg-muted truncate italic">
                                    {{ replyingTo.lxmf_message.content || $t("messages.attachment_placeholder") }}
                                </div>
                            </div>
                            <button
                                type="button"
                                class="p-1.5 hover:bg-sem-surface-muted hover:bg-sem-surface-muted rounded-lg transition-colors text-sem-fg-muted hover:text-sem-fg-muted hover:text-sem-fg"
                                @click="cancelReply"
                            >
                                <MaterialDesignIcon icon-name="close" class="w-4 h-4" />
                            </button>
                        </div>

                        <!-- inline translate: target language (compose) -->
                        <div
                            v-show="translateTargetBarOpen && translateTargetModalContext?.type === 'compose'"
                            class="mt-2 flex flex-wrap items-stretch sm:items-center gap-2 rounded-xl border border-sem-info/20 bg-sem-info/5 px-2.5 py-2"
                        >
                            <MaterialDesignIcon
                                icon-name="translate"
                                class="size-4 text-sem-info shrink-0 self-center"
                            />
                            <label class="text-xs font-semibold text-sem-info shrink-0 self-center">{{
                                $t("messages.translate_select_target")
                            }}</label>
                            <select
                                v-model="translateTargetModalValue"
                                class="flex-1 min-w-0 min-h-[2.25rem] sm:min-h-0 text-sm rounded-lg border border-sem-border/90 bg-sem-surface px-2.5 py-1.5 text-sem-fg"
                                :aria-label="$t('messages.translate_select_target')"
                            >
                                <option
                                    v-for="opt in translateTargetSelectOptions"
                                    :key="`c-${opt.value}`"
                                    :value="opt.value"
                                >
                                    {{ opt.label }}
                                </option>
                            </select>
                            <button
                                type="button"
                                class="primary-chip text-xs px-3.5 py-1.5 shrink-0"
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
                                class="p-1.5 shrink-0 rounded-lg text-sem-fg-muted hover:bg-sem-fg/5 dark:hover:bg-sem-canvas/10 self-center"
                                :title="$t('common.close')"
                                :disabled="isTranslateTargetModalWorking"
                                @click="closeTranslateTargetModal"
                            >
                                <MaterialDesignIcon icon-name="close" class="size-4" />
                            </button>
                            <p
                                v-if="!translateTargetSelectOptions.length"
                                class="w-full text-xs text-sem-warning -mt-0.5"
                            >
                                {{ $t("messages.translate_no_languages") }}
                            </p>
                        </div>

                        <!-- hidden AddImageButton keeps the addImage(quality) API the
                             paperclip menu calls; its own button is not shown. -->
                        <div class="hidden">
                            <AddImageButton ref="add-image-button" @add-image="onImageSelected" />
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <!-- hidden file input for selecting files -->
        <input ref="file-input" type="file" multiple style="display: none" @change="onFileInputChange" />
        <!-- hidden video input for the mobile attachments menu -->
        <input ref="video-input" type="file" accept="video/*" style="display: none" @change="onFileInputChange" />

        <!-- Message Context Menu (Teleport to body to avoid overflow clipping) -->
        <Teleport to="body">
            <ContextMenuPanel
                v-click-outside="{
                    handler: () => {
                        if (!messageContextMenu.justOpened) messageContextMenu.show = false;
                    },
                    capture: true,
                }"
                :show="messageContextMenu.show"
                :x="messageContextMenu.x"
                :y="messageContextMenu.y"
                panel-class="z-200"
            >
                <ContextMenuItem @click="replyToMessage(messageContextMenu.chatItem)">
                    <MaterialDesignIcon icon-name="reply" class="size-4 text-sem-info" />
                    {{ $t("messages.reply") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="messageContextMenu.openedFromBubble && copyableMessagePlainText(messageContextMenu.chatItem)"
                    @click="copyMessageFromContextMenu(messageContextMenu.chatItem)"
                >
                    <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-fg-muted" />
                    {{ $t("messages.copy_message") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="hasTranslator && canTranslateMessageBubbleFromMenu(messageContextMenu.chatItem)"
                    @click="openBubbleTranslateFromContextMenu"
                >
                    <MaterialDesignIcon icon-name="translate" class="size-4 text-sem-info" />
                    {{ $t("messages.translate_message") }}
                </ContextMenuItem>
                <div
                    v-if="messageContextMenu.chatItem && !messageContextMenu.chatItem.lxmf_message?.is_reaction"
                    class="px-3 py-2 border-t border-sem-border"
                >
                    <div class="text-[10px] font-semibold uppercase tracking-wide text-sem-fg-muted mb-1.5">
                        {{ $t("messages.react") }}
                    </div>
                    <div class="flex flex-wrap gap-1">
                        <button
                            v-for="(emo, emi) in lxmfReactionEmojis"
                            :key="emi"
                            type="button"
                            class="text-lg leading-none px-1.5 py-0.5 rounded-lg hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-colors"
                            :title="emo"
                            @click="sendReactionEmojiFromMenu(messageContextMenu.chatItem, emo)"
                        >
                            {{ emo }}
                        </button>
                        <button
                            type="button"
                            class="text-lg leading-none px-1.5 py-0.5 rounded-lg hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-colors text-sem-fg-muted"
                            :title="$t('messages.react')"
                            @click="
                                openReactionPicker(messageContextMenu.chatItem);
                                messageContextMenu.show = false;
                            "
                        >
                            <MaterialDesignIcon icon-name="emoticon-plus-outline" class="size-5" />
                        </button>
                    </div>
                </div>
                <ContextMenuItem
                    @click="
                        showRawMessage(messageContextMenu.chatItem);
                        messageContextMenu.show = false;
                    "
                >
                    <MaterialDesignIcon icon-name="code-json" class="size-4 text-sem-fg-muted" />
                    {{ $t("messages.view_raw_lxm") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="messageContextMenu.chatItem?.lxmf_message?.fields?.image"
                    @click="downloadMessageImage(messageContextMenu.chatItem)"
                >
                    <MaterialDesignIcon icon-name="download" class="size-4 text-sem-accent" />
                    {{ $t("messages.save_image_to_device") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="messageContextMenu.chatItem?.lxmf_message?.fields?.image"
                    @click="copyMessageImageToClipboard(messageContextMenu.chatItem)"
                >
                    <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-accent" />
                    {{ $t("messages.copy_image_to_clipboard") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="messageContextMenu.chatItem?.lxmf_message?.fields?.image"
                    @click="saveMessageImageToStickers(messageContextMenu.chatItem)"
                >
                    <MaterialDesignIcon icon-name="bookmark-plus-outline" class="size-4 text-sem-info" />
                    {{ $t("stickers.save_to_library") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="canSaveMessageImageAsGif(messageContextMenu.chatItem)"
                    @click="saveMessageImageToGifs(messageContextMenu.chatItem)"
                >
                    <MaterialDesignIcon icon-name="file-gif-box" class="size-4 text-sem-danger" />
                    {{ $t("gifs.save_to_library") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="canCancelOutboundSend(messageContextMenu.chatItem)"
                    item-class="text-sem-warning"
                    @click="cancelSendingMessage(messageContextMenu.chatItem)"
                >
                    <MaterialDesignIcon icon-name="close-circle-outline" class="size-4" />
                    {{ $t("messages.cancel_send") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="isOutboundResendable(messageContextMenu.chatItem)"
                    item-class="text-sem-warning"
                    @click="
                        retrySendingMessage(messageContextMenu.chatItem);
                        messageContextMenu.show = false;
                    "
                >
                    <MaterialDesignIcon icon-name="refresh" class="size-4" />
                    {{ $t("messages.retry") }}
                </ContextMenuItem>
                <ContextMenuItem
                    v-if="isSelectedPeerBlocked && selectedPeer"
                    item-class="text-sem-success"
                    @click="liftBanishmentFromMessageMenu"
                >
                    <MaterialDesignIcon icon-name="check-circle" class="size-4" />
                    {{ $t("banishment.lift_banishment") }}
                </ContextMenuItem>
                <ContextMenuDivider />
                <ContextMenuItem
                    item-class="text-sem-danger dark:text-sem-danger"
                    @click="
                        deleteChatItem(messageContextMenu.chatItem);
                        messageContextMenu.show = false;
                    "
                >
                    <MaterialDesignIcon icon-name="trash-can-outline" class="size-4" />
                    {{ $t("common.delete") }}
                </ContextMenuItem>
            </ContextMenuPanel>
        </Teleport>
    </div>

    <!-- no peer selected -->
    <div v-else class="flex flex-col h-full overflow-y-auto bg-sem-canvas/50">
        <div class="max-w-2xl mx-auto w-full px-4 py-8 sm:py-10 flex flex-col items-center">
            <div class="text-center mb-8">
                <div
                    class="inline-flex items-center justify-center size-12 rounded-2xl bg-sem-info/5 text-sem-accent mb-4"
                >
                    <MaterialDesignIcon icon-name="message-text-outline" class="size-6" />
                </div>
                <h1 class="text-xl font-semibold text-sem-fg mb-1">
                    {{ $t("messages.no_active_chat") }}
                </h1>
                <p class="text-sm text-sem-fg-muted max-w-sm mx-auto">
                    {{ $t("messages.select_peer_or_enter_address") }}
                </p>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 w-full mb-8">
                <button
                    type="button"
                    class="flex flex-col items-center gap-2 p-3 rounded-xl bg-sem-surface border border-sem-border hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors"
                    @click="focusComposeInput"
                >
                    <MaterialDesignIcon icon-name="plus" class="size-5 text-sem-accent" />
                    <span class="text-xs font-medium text-sem-fg">{{ $t("app.compose") }}</span>
                </button>

                <button
                    type="button"
                    class="flex flex-col items-center gap-2 p-3 rounded-xl bg-sem-surface border border-sem-border hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors"
                    @click="syncPropagationNode"
                >
                    <span class="relative inline-flex size-5 text-sem-accent">
                        <MaterialDesignIcon icon-name="email-outline" class="size-5" />
                        <MaterialDesignIcon
                            :icon-name="propagationSyncOverlayIcon"
                            class="absolute -top-1 -right-1.5 size-3 rounded-full bg-sem-surface"
                            :class="{
                                'animate-spin-reverse text-sem-info': isSyncingPropagationNode,
                                'text-sem-success': !isSyncingPropagationNode && propagationSyncResult === 'success',
                                'text-sem-danger': !isSyncingPropagationNode && propagationSyncResult === 'error',
                                'text-sem-fg-muted': !isSyncingPropagationNode && propagationSyncResult == null,
                            }"
                        />
                    </span>
                    <span class="text-xs font-medium text-sem-fg">{{
                        isSyncingPropagationNode ? $t("app.syncing") : $t("app.sync_now")
                    }}</span>
                </button>

                <button
                    type="button"
                    class="flex flex-col items-center gap-2 p-3 rounded-xl bg-sem-surface border border-sem-border hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors"
                    @click="copyMyAddress"
                >
                    <MaterialDesignIcon icon-name="content-copy" class="size-5 text-sem-accent" />
                    <span class="text-xs font-medium text-sem-fg">{{ $t("messages.my_address") }}</span>
                </button>

                <button
                    type="button"
                    class="flex flex-col items-center gap-2 p-3 rounded-xl bg-sem-surface border border-sem-border hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors"
                    @click="$router.push({ name: 'identities' })"
                >
                    <MaterialDesignIcon icon-name="account-multiple" class="size-5 text-sem-accent" />
                    <span class="text-xs font-medium text-sem-fg">{{ $t("app.identities") }}</span>
                </button>
            </div>

            <div v-if="latestConversations.length > 0" class="w-full mb-8">
                <h2 class="text-xs font-medium text-sem-fg-muted mb-2">
                    {{ $t("messages.latest_conversations") }}
                </h2>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div
                        v-for="chat in latestConversations"
                        :key="chat.destination_hash"
                        class="group cursor-pointer p-3 bg-sem-surface border border-sem-border rounded-xl hover:border-sem-accent/60 hover:bg-sem-surface-muted transition-colors flex items-center gap-3"
                        @click="$emit('update:selectedPeer', chat)"
                    >
                        <div class="shrink-0">
                            <LxmfUserIcon
                                :custom-image="chat.contact_image"
                                :icon-name="
                                    chat.lxmf_user_icon && chat.lxmf_user_icon.icon_name
                                        ? chat.lxmf_user_icon.icon_name
                                        : 'account'
                                "
                                :icon-foreground-colour="
                                    chat.lxmf_user_icon ? chat.lxmf_user_icon.foreground_colour : ''
                                "
                                :icon-background-colour="
                                    chat.lxmf_user_icon ? chat.lxmf_user_icon.background_colour : ''
                                "
                                icon-class="size-10"
                            />
                        </div>
                        <div class="flex-1 min-w-0">
                            <div class="flex items-center justify-between gap-2">
                                <div class="font-medium text-sm text-sem-fg truncate">
                                    {{ chat.custom_display_name ?? chat.display_name }}
                                </div>
                                <div class="text-[11px] text-sem-fg-muted whitespace-nowrap">
                                    {{ formatTimeAgo(chat.updated_at) }}
                                </div>
                            </div>
                            <div class="text-xs text-sem-fg-muted truncate mt-0.5">
                                {{
                                    chat.latest_message_preview ||
                                    chat.latest_message_title ||
                                    $t("messages.no_messages_yet")
                                }}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="w-full max-w-xl">
                <div class="relative group">
                    <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <MaterialDesignIcon
                            icon-name="at"
                            class="size-5 text-sem-fg-muted group-focus-within:text-sem-accent transition-colors"
                        />
                    </div>
                    <input
                        id="compose-input"
                        ref="compose-input"
                        v-model="composeAddress"
                        :readonly="isTranslatingMessage"
                        type="text"
                        class="w-full bg-sem-surface border border-sem-border text-sem-fg text-sm rounded-xl focus:ring-2 focus:ring-sem-focus/30 focus:border-sem-focus pl-10 pr-4 py-2.5 transition-colors placeholder:text-sem-fg-muted dark:placeholder:text-sem-fg-muted"
                        :placeholder="$t('messages.compose_address_placeholder')"
                        @keydown.enter.exact.prevent="onComposeEnterPressed"
                        @keydown.up.prevent="handleComposeInputUp"
                        @keydown.down.prevent="handleComposeInputDown"
                        @focus="isComposeInputFocused = true"
                        @blur="onComposeInputBlur"
                    />

                    <div
                        v-if="isComposeInputFocused && composeSuggestions.length > 0"
                        class="absolute z-50 left-0 right-0 bottom-full mb-2 bg-sem-surface border border-sem-border rounded-xl shadow-lg overflow-hidden"
                    >
                        <div class="p-1 space-y-0.5">
                            <div
                                v-for="(suggestion, index) in composeSuggestions"
                                :key="suggestion.hash"
                                class="px-3 py-2 flex items-center gap-3 cursor-pointer rounded-lg transition-colors"
                                :class="[
                                    index === selectedComposeSuggestionIndex
                                        ? 'bg-sem-action-primary text-sem-action-primary-text'
                                        : 'hover:bg-sem-surface-muted/50 text-sem-fg-muted',
                                ]"
                                @mousedown.prevent="selectComposeSuggestion(suggestion)"
                            >
                                <div
                                    class="shrink-0 size-8 rounded-lg flex items-center justify-center"
                                    :class="[
                                        index === selectedComposeSuggestionIndex
                                            ? 'bg-sem-surface/20'
                                            : suggestion.type === 'contact'
                                              ? 'bg-sem-info/15 text-sem-accent'
                                              : 'bg-sem-surface-muted text-sem-fg-muted',
                                    ]"
                                >
                                    <MaterialDesignIcon :icon-name="suggestion.icon" class="size-4" />
                                </div>
                                <div class="flex-1 min-w-0">
                                    <div class="text-sm font-medium truncate">
                                        {{ suggestion.name }}
                                    </div>
                                    <div class="text-[10px] font-mono opacity-60 truncate">
                                        {{ formatDestinationHash(suggestion.hash) }}
                                    </div>
                                </div>
                                <div
                                    v-if="suggestion.type === 'contact'"
                                    class="text-[10px] font-medium text-sem-fg-muted"
                                >
                                    {{ $t("messages.contact_badge") }}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- image modal -->
    <ConversationImageModal
        ref="imageModal"
        :url="imageModalUrl || ''"
        :gallery="imageModalGallery"
        :index="imageModalIndex"
        @close="closeImageModal"
        @navigate="imageModalNavigate"
        @download="downloadImageModalCurrent"
        @contextmenu="onImageModalContextMenu"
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

    <!-- Raw Message Modal -->
    <Transition
        enter-active-class="transition ease-out duration-200"
        enter-from-class="opacity-0 scale-95"
        enter-to-class="opacity-100 scale-100"
        leave-active-class="transition ease-in duration-150"
        leave-from-class="opacity-100 scale-100"
        leave-to-class="opacity-0 scale-95"
    >
        <div
            v-if="isRawMessageModalOpen"
            class="fixed inset-0 z-150 flex items-center justify-center p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] bg-black/60 backdrop-blur-xs"
            @click.self="isRawMessageModalOpen = false"
        >
            <div
                class="w-full max-w-2xl bg-sem-surface rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[min(90dvh,48rem)]"
            >
                <div class="px-6 py-4 border-b border-sem-border flex items-center justify-between shrink-0">
                    <h3 class="text-lg font-bold text-sem-fg">Raw LXMF Message</h3>
                    <button
                        type="button"
                        class="text-sem-fg-muted hover:text-sem-fg-muted transition-colors"
                        @click="isRawMessageModalOpen = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-6" />
                    </button>
                </div>
                <div class="p-0 overflow-y-auto bg-sem-surface-muted dark:bg-sem-canvas grow">
                    <div class="p-6 space-y-6">
                        <!-- header / status info -->
                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Message ID</label
                                >
                                <div class="text-sm font-mono text-sem-fg">
                                    {{ rawMessageData.id }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >State</label
                                >
                                <div class="flex items-center gap-2">
                                    <span
                                        class="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset"
                                        :class="
                                            rawMessageData.state === 'delivered'
                                                ? 'bg-sem-success/15 text-sem-success ring-green-600/20 dark:bg-sem-success/15 dark:text-sem-success'
                                                : 'bg-sem-info/5 text-sem-info ring-sem-info/10 dark:bg-sem-info/15'
                                        "
                                    >
                                        {{ rawMessageData.state }}
                                    </span>
                                    <span v-if="rawMessageData.is_incoming" class="text-[10px] text-sem-fg-muted"
                                        >Incoming</span
                                    >
                                    <span v-else class="text-[10px] text-sem-fg-muted">Outbound</span>
                                </div>
                            </div>
                        </div>

                        <div class="space-y-1">
                            <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                >Message Hash</label
                            >
                            <div
                                class="text-sm font-mono break-all text-sem-fg bg-sem-surface p-2 rounded-sm border border-sem-border"
                            >
                                {{ rawMessageData.hash }}
                            </div>
                        </div>

                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Source Hash</label
                                >
                                <div class="text-xs font-mono break-all text-sem-fg">
                                    {{ rawMessageData.source_hash }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Destination Hash</label
                                >
                                <div class="text-xs font-mono break-all text-sem-fg">
                                    {{ rawMessageData.destination_hash }}
                                </div>
                            </div>
                        </div>

                        <div v-if="rawMessageHasStoredPath" class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted">{{
                                    $t("messages.raw_path_interface_at_send")
                                }}</label>
                                <div class="text-sm text-sem-fg wrap-break-word">
                                    {{
                                        rawMessageData.path_interface_at_send != null &&
                                        rawMessageData.path_interface_at_send !== ""
                                            ? rawMessageData.path_interface_at_send
                                            : $t("messages.raw_path_value_unknown")
                                    }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted">{{
                                    $t("messages.raw_path_hops_at_send")
                                }}</label>
                                <div class="text-sm text-sem-fg">
                                    {{
                                        rawMessageData.path_hops_at_send != null
                                            ? rawMessageData.path_hops_at_send
                                            : $t("messages.raw_path_value_unknown")
                                    }}
                                </div>
                            </div>
                        </div>

                        <div
                            v-if="rawMessageData.path_finding_measure || rawMessageData.path_row_hash_hex"
                            class="grid grid-cols-1 sm:grid-cols-2 gap-4"
                        >
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted">{{
                                    $t("messages.raw_path_finding_measure")
                                }}</label>
                                <div class="text-sm font-mono text-sem-fg wrap-break-word">
                                    {{ rawMessageData.path_finding_measure || $t("messages.raw_path_value_unknown") }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted">{{
                                    $t("messages.raw_path_row_hash_rnpath")
                                }}</label>
                                <div class="flex flex-wrap items-center gap-2">
                                    <div class="text-xs font-mono break-all text-sem-fg">
                                        {{ rawMessageData.path_row_hash_hex || $t("messages.raw_path_value_unknown") }}
                                    </div>
                                    <button
                                        v-if="rawMessageData.path_row_hash_hex"
                                        type="button"
                                        class="text-xs text-sem-accent hover:underline shrink-0"
                                        @click="copyHash(rawMessageData.path_row_hash_hex)"
                                    >
                                        {{ $t("messages.copy_hash") }}
                                    </button>
                                </div>
                                <div class="text-[10px] text-sem-fg-muted">
                                    {{ $t("messages.raw_path_row_hash_rnpath_hint") }}
                                </div>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Method</label
                                >
                                <div class="text-sm text-sem-fg capitalize">
                                    {{ rawMessageData.method }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >RSSI</label
                                >
                                <div class="text-sm text-sem-fg">
                                    {{ rawMessageData.rssi || "N/A" }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >SNR</label
                                >
                                <div class="text-sm text-sem-fg">
                                    {{ rawMessageData.snr || "N/A" }}
                                </div>
                            </div>
                            <div class="space-y-1">
                                <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                    >Attempts</label
                                >
                                <div class="text-sm text-sem-fg">
                                    {{ rawMessageData.delivery_attempts }}
                                </div>
                            </div>
                        </div>

                        <div class="space-y-1">
                            <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                >Content / App Data</label
                            >
                            <div
                                v-if="!isRawMessageBodyOversized"
                                class="text-xs font-mono bg-sem-surface p-3 rounded-sm border border-sem-border whitespace-pre-wrap break-all text-sem-fg text-sem-fg-muted"
                            >
                                {{ rawMessageData.content }}
                            </div>
                            <div v-else class="rounded-lg border border-sem-warning/20 bg-sem-warning/5 p-3 space-y-2">
                                <p class="text-xs text-sem-warning leading-relaxed">
                                    {{
                                        $t("messages.oversized_body_notice", {
                                            count: rawMessageBodyCharCount,
                                        })
                                    }}
                                </p>
                                <button
                                    type="button"
                                    class="inline-flex items-center gap-2 rounded-lg bg-sem-action-warning hover:bg-sem-action-warning-hover px-3 py-2 text-xs font-semibold text-sem-action-warning-text transition-colors"
                                    @click="copyRawMessageModalContent"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="size-4 shrink-0" />
                                    {{ $t("messages.oversized_body_copy") }}
                                </button>
                            </div>
                        </div>

                        <div v-if="rawMessageData.raw_uri" class="space-y-1">
                            <label class="text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted"
                                >Raw LXMF URI</label
                            >
                            <div
                                class="text-[10px] font-mono bg-sem-surface p-2 rounded-sm border border-sem-border break-all text-sem-fg-muted"
                            >
                                {{ rawMessageData.raw_uri }}
                            </div>
                        </div>

                        <!-- JSON fallback for full detail -->
                        <details class="group">
                            <summary
                                class="flex items-center gap-2 cursor-pointer text-[10px] font-bold uppercase tracking-wider text-sem-fg-muted hover:text-sem-fg-muted transition-colors"
                            >
                                <MaterialDesignIcon
                                    icon-name="chevron-right"
                                    class="size-4 group-open:rotate-90 transition-transform"
                                />
                                View Full JSON Object
                            </summary>
                            <div class="mt-2 p-4 bg-black/5 dark:bg-black/20 rounded-lg overflow-x-auto">
                                <pre class="text-[10px] font-mono text-sem-fg-muted">{{
                                    rawMessageJsonPreviewPretty
                                }}</pre>
                            </div>
                        </details>
                    </div>
                </div>
                <div class="px-6 py-4 border-t border-sem-border flex justify-end shrink-0">
                    <button
                        type="button"
                        class="px-4 py-2 bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text rounded-lg text-sm font-bold transition-colors"
                        @click="isRawMessageModalOpen = false"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    </Transition>
</template>

<script>
import { getCurrentInstance } from "vue";
import { mapStores } from "pinia";
import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import Utils from "../../js/Utils";
import { copyTextToClipboard, copyImageBlobToClipboard, readTextFromClipboard } from "../../js/clipboardUtils.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import { MESSAGE_BODY_MAX_DISPLAY_CHARS, isStringTooLargeForInlineDisplay } from "../../js/messageDisplayLimits.js";
import {
    MAX_CODEC2_DECODED_RAW_BYTES,
    MAX_CODEC2_ENCODED_BYTES,
    MAX_CODEC2_WAV_BYTES,
    MAX_OPUS_ATTACHMENT_BYTES,
    assertByteLengthAtMost,
} from "../../js/codec2DecodeLimits.js";
import { buildTimestampGroupedOldestFirst } from "../../js/messageTimestampGrouping.js";
import DownloadUtils from "../../js/DownloadUtils";
import { clampFloatingToViewport } from "../../js/clampFloatingToViewport.js";
import {
    canTrustScrollNearBottomHeuristic,
    isNearBottom,
    resetMessagesScrollSurface,
    scrollContainerToBottom,
    shouldLoadPreviousMessages,
} from "./conversationScroll.js";
import {
    isTelemetryOnly as isTelemetryOnlyMessage,
    hasRenderableContent as messageHasRenderableContent,
    hasFileAttachments as messageHasFileAttachments,
    hasMessageBubble as computeHasMessageBubble,
    isFileOnlyMessage as computeIsFileOnlyMessage,
    isImageOnlyMessage as computeIsImageOnlyMessage,
    collectImageFilesFromDataTransfer as collectImagesFromDataTransfer,
    extractClipboardImageFiles,
} from "./conversationMessageHelpers.js";
import ConversationPeerHeader from "./ConversationPeerHeader.vue";
import ConversationMessageEntry from "./ConversationMessageEntry.vue";
import ConversationMessageListVirtual from "./ConversationMessageListVirtual.vue";
import Skeleton from "../Skeleton.vue";
import {
    clearConversationPrefetchCache,
    stashConversationFirstPage,
    takeConversationPrefetch,
} from "../../js/conversationPrefetch.js";
import { diffFreshInboundKeys, displayGroupsOldestFirst, MIN_VIRTUAL_DISPLAY_GROUPS } from "./messageListVirtual.js";
import {
    buildDisplayGroupsNewestFirst,
    prependDisplayGroupsNewestFirst,
    CONVERSATION_MESSAGES_PAGE_SIZE,
} from "./conversationDisplayGroups.js";
import DialogUtils from "../../js/DialogUtils";
import {
    fetchPeerPathSnapshot,
    normalizePathSnapshot,
    pathNeedsRefresh,
    runDestinationPathFinder,
    warmPathIfNeeded,
} from "../../js/reticulumPathfinding.js";
import WebSocketConnection from "../../js/WebSocketConnection";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import AddAudioButton from "./composer/AddAudioButton.vue";
import { fromNow } from "../../libs/datetime.js";

const SCROLL_SETTLE_MAX_PASSES = 24;
const OPEN_CONVERSATION_SCROLL_PIN_MS = 900;
// Bounds the in-memory window during deep scroll-back. Tail items are dropped
// and refetched when the user scrolls back to the newest edge.
const MAX_CHAT_ITEMS = 2000;

import SendMessageButton from "./composer/SendMessageButton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuDivider from "../contextmenu/ContextMenuDivider.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import AddImageButton from "./composer/AddImageButton.vue";
import AudioWaveformPlayer from "./AudioWaveformPlayer.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import GlobalEmitter from "../../js/GlobalEmitter";
import ToastUtils from "../../js/ToastUtils";
import { showDeliveryHelptips } from "../../js/HelptipUtils.js";
import { shouldShowDeliveryHelptips } from "../../js/helptipPolicy.js";
import NotificationUtils from "../../js/NotificationUtils";
import PaperMessageModal from "./modals/PaperMessageModal.vue";
import ShareContactModal from "./modals/ShareContactModal.vue";
import ConversationImageModal from "./modals/ConversationImageModal.vue";
import {
    lxmfContactResolvedIcon as lxmfContactResolvedIconHelper,
    lxmfDeliveryDestinationHexFromContact as lxmfDeliveryDestinationHexFromContactHelper,
} from "./lxmf/contactDisplay.js";
import {
    normalizeLxmfMessage as normalizeLxmfMessageHelper,
    normalizeSidebandCommandKey as normalizeSidebandCommandKeyHelper,
} from "./lxmf/normalize.js";
import MarkdownRenderer from "../../js/MarkdownRenderer";
import { handleRichHtmlLinkClick } from "../../js/NomadRichHtmlLinks.js";
import { findMapUriInContent, mapLinkKindFromMessage, parseMeshchatMapUri } from "../../js/mapLinkUtils.js";
import { getAndroidPosition, isAndroidLocationSupported } from "../../js/androidLocation.js";
import { applyRelayShareLink, findRelayUriInContent, parseRelayUri } from "../../js/relayLinkUtils.js";
import { LXMF_REACTION_EMOJIS, mergeLxmfReactionRowsIntoMessages } from "../../js/lxmfReactions";
import { createOutboundQueue } from "../../js/outboundSendQueue";
import { useImageModal } from "../../js/messages/useImageModal.js";
import { useAudioAttachment } from "../../js/messages/useAudioAttachment.js";
import { useMessageDrafts } from "../../js/messages/useMessageDrafts.js";
import { usePaperIngest } from "../../js/messages/usePaperIngest.js";
import {
    isOpportunisticDeferredDelivery as isOpportunisticDeferredDeliveryStatus,
    lxmfStateWouldRegress,
    outboundBubbleStatusIconName as resolveOutboundBubbleStatusIconName,
    outboundBubbleStatusTitleKey as resolveOutboundBubbleStatusTitleKey,
} from "../../js/outboundMessageStatus.js";
import emojiPickerEnDataUrl from "emoji-picker-element-data/en/emojibase/data.json?url";
import "emoji-picker-element";
import StickerView from "../stickers/StickerView.vue";
import InViewAnimatedImg from "./InViewAnimatedImg.vue";
import TelemetryHistoryModal from "./telemetry/TelemetryHistoryModal.vue";
import { uuidv4 } from "../../libs/uuid.js";
import * as TranslationService from "../../js/TranslationService.js";
import {
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
} from "../../js/translation/messageTranslationCache.js";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import * as gifsApi from "../../js/api/gifs.js";
import * as lxmfMessagesApi from "../../js/api/lxmfMessages.js";
import * as stickersApi from "../../js/api/stickers.js";

export default {
    name: "ConversationViewer",
    components: {
        AddImageButton,
        ContextMenuDivider,
        ContextMenuItem,
        ContextMenuPanel,
        ConversationPeerHeader,
        MaterialDesignIcon,
        SendMessageButton,
        AddAudioButton,
        AudioWaveformPlayer,
        PaperMessageModal,
        ShareContactModal,
        ConversationImageModal,
        LxmfUserIcon,
        ConversationMessageEntry,
        ConversationMessageListVirtual,
        Skeleton,
        StickerView,
        InViewAnimatedImg,
        TelemetryHistoryModal,
    },
    props: {
        config: {
            type: Object,
            required: false,
            default: null,
        },
        myLxmfAddressHash: {
            type: String,
            required: false,
            default: "",
        },
        selectedPeer: {
            default: null,
            validator(value) {
                return value == null || (typeof value === "object" && !Array.isArray(value));
            },
        },
        conversations: {
            type: Array,
            required: true,
        },
    },
    emits: [
        "close",
        "reload-conversations",
        "update:selectedPeer",
        "update-peer-tracking",
        "outbound-compose-enqueued",
    ],
    setup() {
        const inst = getCurrentInstance();
        return {
            ...useImageModal({
                onOpened: () => inst?.proxy.$refs.imageModal?.focusOverlay?.(),
                onDownload: (chatItem) => inst?.proxy.downloadMessageImage(chatItem),
                onCopyToClipboard: (chatItem) => inst?.proxy.copyMessageImageToClipboard(chatItem),
            }),
            ...useAudioAttachment({
                t: (key) => inst?.proxy.$t(key),
                isMeshChatXAndroid: () => inst?.proxy.isMeshChatXAndroid(),
                androidNativeWavAttachmentAllowed: () => inst?.proxy.androidNativeWavAttachmentAllowed(),
            }),
            ...useMessageDrafts({
                getIdentityKey: () => inst?.proxy._draftIdentityKey(),
                getNewMessageText: () => inst?.proxy.newMessageText ?? "",
                setDraftText: (text) => {
                    if (inst) {
                        inst.proxy.newMessageText = text;
                        inst.proxy.$nextTick(() => inst.proxy.adjustTextareaHeight());
                    }
                },
                onError: () => ToastUtils.warning(inst?.proxy.$t("app.sync_error_generic")),
            }),
            ...usePaperIngest({
                getIdentityKey: () => inst?.proxy._draftIdentityKey(),
                t: (key) => inst?.proxy.$t(key),
            }),
        };
    },
    data() {
        return {
            peerPathSnapshot: null,
            deliveryHelptipCache: {},
            peerPathLoading: false,
            peerPathWarming: false,
            peerPathRequestSequence: 0,
            selectedPeerLxmfStampInfo: null,
            selectedPeerSignalMetrics: null,
            pathfinderInProgress: false,

            lxmfMessagesRequestSequence: 0,
            chatItems: [],
            displayGroupsNewestFirst: null,
            displayGroupsCachePeerItemCount: -1,
            displayGroupsCacheSignature: "",

            isLoadingPrevious: false,
            loadPreviousInFlight: 0,
            hasMorePrevious: true,
            chatWindowTailTrimmed: false,
            freshInboundFlowKeys: new Set(),

            newMessageDeliveryMethod: null,
            newMessageText: "",
            newMessageImages: [],
            newMessageImageUrls: [],
            newMessageTelemetry: null,
            newMessageFiles: [],
            pendingSendAsCommandOrRequest: false,
            showLocationActionMenu: false,
            showMobileAttachmentMenu: false,
            mobileImageQualityOpen: false,
            isTranslatingMessage: false,
            autoScrollOnNewMessage: true,
            composeAddress: "",
            isComposeInputFocused: false,
            selectedComposeSuggestionIndex: -1,

            isShareContactModalOpen: false,
            contacts: [],
            contactsSearch: "",

            lxmfMessageAudioAttachmentCache: {},
            lxmfMessageAudioAttachmentOrder: [],
            isDownloadingAudio: {},
            expandedMessageInfo: null,
            isSelectedPeerBlocked: false,
            isStrangerPeer: false,
            strangerBannerDismissed: false,
            isGeneratingPaperMessage: false,
            paperGenerateTimeout: null,
            generatedPaperMessageUri: null,
            isPaperMessageResultModalOpen: false,
            lxmfAudioModeToCodec2ModeMap: {
                // https://github.com/markqvist/LXMF/blob/master/LXMF/LXMF.py#L21
                0x01: "450PWB", // AM_CODEC2_450PWB
                0x02: "450", // AM_CODEC2_450
                0x03: "700C", // AM_CODEC2_700C
                0x04: "1200", // AM_CODEC2_1200
                0x05: "1300", // AM_CODEC2_1300
                0x06: "1400", // AM_CODEC2_1400
                0x07: "1600", // AM_CODEC2_1600
                0x08: "2400", // AM_CODEC2_2400
                0x09: "3200", // AM_CODEC2_3200
            },
            isPaperMessageModalOpen: false,
            paperMessageHash: null,
            isRawMessageModalOpen: false,
            rawMessageData: null,
            hasTranslator: false,
            translatorLanguages: [],
            translateTargetBarOpen: false,
            peerTranslateAuto: false,
            translateTargetModalValue: "en",
            translateTargetModalContext: null,
            isTranslateTargetModalWorking: false,
            bubbleTranslateBarIgnoreOutsideUntil: 0,
            messageBubbleTranslation: {},
            propagationNodeStatus: null,
            propagationSyncResult: null,
            propagationSyncState: null,
            propagationStatusInterval: null,

            showTelemetryInChat: false,
            isTelemetryHistoryModalOpen: false,
            replyingTo: null,
            messageContextMenu: {
                show: false,
                x: 0,
                y: 0,
                chatItem: null,
                justOpened: false,
                openedFromBubble: false,
            },
            lxmfReactionEmojis: LXMF_REACTION_EMOJIS,
            reactionPickerChatItem: null,
            reactionPickerPos: null,
            reactionDragState: null,
            reactionDragCleanup: null,
            reactionSendInFlight: null,
            userStickers: [],
            userStickerPacks: [],
            activeStickerPackId: null,
            isStickerPickerOpen: false,
            emojiStickerTab: "emoji",
            emojiPickerDataUrl: emojiPickerEnDataUrl,
            stickerDropActive: false,
            composerImageDropActive: false,
            isStickerUploading: false,
            userGifs: [],
            gifDropActive: false,
            isGifUploading: false,
            now: Date.now(),
            updateTimer: null,
            sendStatusUiMs: Date.now(),
            sendStatusTickInterval: null,
            windowWidth: typeof window !== "undefined" ? window.innerWidth : 1024,
            keyboardInsetPx: 0,
            composerOverlayHeight: 72,
            peerHeaderCompact: false,
            peerHeaderResizeObserver: null,
            scrollBottomGen: 0,
            prevScrollWantedLoadPrevious: false,
            initialLoadActive: false,
            messagesViewportReady: true,
            openConversationScrollObserver: null,
            conversationOpenPinUntil: 0,
        };
    },
    computed: {
        ...mapStores(useConfigStore),
        visibleStickers() {
            if (this.activeStickerPackId === null) {
                return this.userStickers;
            }
            return this.userStickers.filter((s) => s.pack_id === this.activeStickerPackId);
        },
        compactPeerActions() {
            return this.windowWidth < 640 || this.peerHeaderCompact;
        },
        selectedPeerPath() {
            return this.peerPathSnapshot?.path ?? null;
        },
        compactSendLayout() {
            return this.windowWidth < 640 || this.peerHeaderCompact;
        },
        emojiPickerThemeClass() {
            void useConfigStore().config?.theme;
            return useConfigStore().config?.theme === "dark" ? "dark" : "light";
        },
        reactionPickerStyle() {
            if (this.reactionPickerPos) {
                return {
                    left: this.reactionPickerPos.x + "px",
                    top: this.reactionPickerPos.y + "px",
                    position: "fixed",
                };
            }
            return {
                bottom: "0.5rem",
                left: "50%",
                transform: "translateX(-50%)",
            };
        },
        isRawMessageBodyOversized() {
            return isStringTooLargeForInlineDisplay(this.rawMessageData?.content);
        },
        rawMessageBodyCharCount() {
            const c = this.rawMessageData?.content;
            return typeof c === "string" ? c.length : 0;
        },
        rawMessageJsonPreviewPretty() {
            if (!this.rawMessageData) {
                return "";
            }
            const d = { ...this.rawMessageData };
            const c = d.content;
            if (typeof c === "string" && c.length > MESSAGE_BODY_MAX_DISPLAY_CHARS) {
                d.content = `[Omitted ${c.length} characters. Use Copy full text above]`;
            }
            // Pending outbound placeholders can carry data: preview URLs in
            // fields. Cap the blob so a multi-MB string never hits the <pre>.
            const fieldsJson = JSON.stringify(d.fields ?? null);
            if (fieldsJson.length > MESSAGE_BODY_MAX_DISPLAY_CHARS) {
                d.fields = `[Omitted ${fieldsJson.length} characters of field data]`;
            }
            try {
                return JSON.stringify(d, null, 2);
            } catch {
                return "";
            }
        },
        rawMessageHasStoredPath() {
            const d = this.rawMessageData;
            if (!d) {
                return false;
            }
            const hops = d.path_hops_at_send;
            const iface = d.path_interface_at_send;
            return hops != null || (iface != null && iface !== "");
        },
        usesThemeOutboundBubbleColor() {
            const c = useConfigStore().config?.message_outbound_bubble_color;
            if (c == null || String(c).trim() === "") {
                return true;
            }
            return String(c).trim().toLowerCase() === "#4f46e5";
        },
        usesThemeFailedBubbleColor() {
            const c = useConfigStore().config?.message_failed_bubble_color;
            if (c == null || String(c).trim() === "") {
                return true;
            }
            const hex = String(c).trim().toLowerCase();
            return hex === "#ef4444" || hex === "#dc2626";
        },
        usesThemeWaitingBubbleColor() {
            const c = useConfigStore().config?.message_waiting_bubble_color;
            if (c == null || String(c).trim() === "") {
                return true;
            }
            const hex = String(c).trim().toLowerCase();
            return hex === "#e5e7eb" || hex === "#3f3f46";
        },
        bubbleStyles() {
            void useConfigStore().detailedOutboundSendStatus;
            void useConfigStore().messageTimestampGroupingEnabled;
            void this.sendStatusUiMs;
            void this.usesThemeOutboundBubbleColor;
            void this.usesThemeFailedBubbleColor;
            void this.usesThemeWaitingBubbleColor;
            void useConfigStore().config?.theme;
            const useThemeOutbound = this.usesThemeOutboundBubbleColor;
            return (chatItem) => {
                const styles = {};
                const cfg = useConfigStore().config;
                const m = chatItem.lxmf_message;
                const isFailed = ["cancelled", "failed"].includes(m.state);

                if (isFailed) {
                    if (this.usesThemeFailedBubbleColor) {
                        styles["background-color"] = "var(--mc-bubble-failed)";
                        styles["color"] = "var(--mc-bubble-failed-text)";
                    } else {
                        const color = cfg?.message_failed_bubble_color || "#ef4444";
                        styles["background-color"] = color;
                        styles["color"] = "#ffffff";
                    }
                } else if (chatItem.is_outbound) {
                    if (chatItem.lxmf_message?._pendingPathfinding) {
                        if (this.usesThemeWaitingBubbleColor) {
                            styles["background-color"] = "var(--mc-bubble-waiting)";
                            styles["color"] = "var(--mc-bubble-waiting-text)";
                            styles["border"] = "1px solid var(--mc-border)";
                            return styles;
                        }
                        const raw = cfg?.message_waiting_bubble_color;
                        let hex = raw != null && String(raw).trim() !== "" ? String(raw).trim() : "#e5e7eb";
                        if (cfg?.theme === "dark" && /^#e5e7eb$/i.test(hex)) {
                            hex = "#3f3f46";
                        }
                        styles["background-color"] = hex;
                        styles["color"] = this.pickTextColorForBubbleBackground(hex);
                        styles["border"] = this.waitingBubbleBorderForHex(hex);
                        return styles;
                    }
                    if (useThemeOutbound) {
                        return {};
                    }
                    const color = cfg?.message_outbound_bubble_color || "#4f46e5";
                    styles["background-color"] = color;
                    styles["color"] = "#ffffff";
                } else if (cfg?.message_inbound_bubble_color) {
                    styles["background-color"] = cfg.message_inbound_bubble_color;
                }

                return styles;
            };
        },
        messageIconStyle() {
            const size = Number(this.config?.message_icon_size) || 28;
            return {
                width: `${size}px`,
                height: `${size}px`,
                minWidth: `${size}px`,
                minHeight: `${size}px`,
            };
        },
        sendMessagePathfindingTooltip() {
            if (useConfigStore().detailedOutboundSendStatus) {
                return this.$t("messages.send_pathfinding_tooltip");
            }
            return this.$t("messages.sending_ellipsis");
        },
        composeInputPlaceholder() {
            void this.newMessageDeliveryMethod;
            const dm = this.newMessageDeliveryMethod;
            if (dm === "direct") {
                return this.$t("messages.compose_hint_direct");
            }
            if (dm === "propagated") {
                return this.$t("messages.compose_hint_propagated");
            }
            if (dm === "opportunistic") {
                return this.$t("messages.compose_hint_opportunistic");
            }
            return this.$t("messages.compose_hint_automatic");
        },
        composerChromeStyle() {
            const bottomPad = this.keyboardInsetPx > 0 ? Math.max(10, this.keyboardInsetPx) : null;
            if (bottomPad != null) {
                return { paddingBottom: `${bottomPad}px` };
            }
            return {
                paddingBottom: "max(0.625rem, env(safe-area-inset-bottom, 0px))",
            };
        },
        // The composer overlays the message list, so the list content gets
        // bottom padding matching the measured overlay height and the scroll
        // button floats just above it.
        composerContentPad() {
            return `${this.composerOverlayHeight + 8}px`;
        },
        scrollFabBottom() {
            return `${this.composerOverlayHeight + 10}px`;
        },
        propagationSyncOverlayIcon() {
            if (this.isSyncingPropagationNode) {
                return "sync";
            }
            if (this.propagationSyncResult === "success") {
                return "check-circle";
            }
            if (this.propagationSyncResult === "error") {
                return "alert-circle";
            }
            return "sync";
        },
        isSyncingPropagationNode() {
            return this.propagationSyncState === "syncing";
        },
        blockedDestinations() {
            return useIdentityStore().blockedDestinations;
        },
        showUnknownContactBanner() {
            return useConfigStore().config?.show_unknown_contact_banner !== false;
        },
        warnOnStrangerLinksEnabled() {
            return useConfigStore().config?.warn_on_stranger_links !== false;
        },
        filteredContacts() {
            if (!this.contactsSearch) return this.contacts;
            const s = this.contactsSearch.toLowerCase();
            return this.contacts.filter(
                (c) =>
                    (c?.name || "").toLowerCase().includes(s) ||
                    (c?.remote_identity_hash || "").toLowerCase().includes(s)
            );
        },
        isMobile() {
            return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        },
        latestConversations() {
            return this.conversations.slice(0, 4);
        },
        composeSuggestions() {
            if (!this.isComposeInputFocused) return [];

            const search = this.composeAddress.toLowerCase().trim();
            const suggestions = [];
            const seenHashes = new Set();

            // 1. Check contacts
            this.contacts.forEach((c) => {
                const hash = c?.remote_identity_hash;
                if (!hash || seenHashes.has(hash)) {
                    return;
                }
                const name = c?.name || "";
                if (!search || name.toLowerCase().includes(search) || String(hash).toLowerCase().includes(search)) {
                    suggestions.push({
                        name: name,
                        hash: hash,
                        type: "contact",
                        icon: "account",
                    });
                    seenHashes.add(hash);
                }
            });

            // 2. Check recent conversations
            this.conversations.forEach((c) => {
                const hash = c?.destination_hash;
                if (!hash || seenHashes.has(hash)) {
                    return;
                }
                const name = c?.custom_display_name ?? c?.display_name ?? "";
                if (
                    !search ||
                    String(name).toLowerCase().includes(search) ||
                    String(hash).toLowerCase().includes(search)
                ) {
                    suggestions.push({
                        name: name,
                        hash: hash,
                        type: "recent",
                        icon: "history",
                    });
                    seenHashes.add(hash);
                }
            });

            return suggestions.slice(0, 10);
        },
        canSendMessage() {
            if (this.pendingSendAsCommandOrRequest && this.selectedPeer) {
                return true;
            }
            // can send if message text is present
            const messageText = this.newMessageText.trim();
            const hasText = messageText != null && messageText !== "";

            // or if any attachments are present
            const hasAttachments =
                this.newMessageImages.length > 0 ||
                this.newMessageAudio != null ||
                this.newMessageFiles.length > 0 ||
                this.newMessageTelemetry != null;

            if (!hasText && !hasAttachments) {
                return false;
            }

            return true;
        },
        canGeneratePaperMessage() {
            // Paper URIs carry text content only. The backend drops empty
            // payloads, so require real text rather than canSendMessage
            // which also allows attachment-only compositions.
            return Boolean(this.selectedPeer) && Boolean(this.newMessageText.trim()) && !this.isGeneratingPaperMessage;
        },
        selectedPeerChatItems() {
            // get all chat items related to the selected peer
            if (this.selectedPeer) {
                const peer = (this.selectedPeer.destination_hash || "").toLowerCase();
                const items = this.chatItems.filter((chatItem) => {
                    if (chatItem.type === "lxmf_message") {
                        const src = (chatItem.lxmf_message.source_hash || "").toLowerCase();
                        const dst = (chatItem.lxmf_message.destination_hash || "").toLowerCase();
                        const isFromSelectedPeer = src === peer;
                        const isToSelectedPeer = dst === peer;

                        if (!(isFromSelectedPeer || isToSelectedPeer)) return false;

                        // filter telemetry if disabled
                        if (!this.showTelemetryInChat && this.isTelemetryOnly(chatItem.lxmf_message)) {
                            return false;
                        }

                        if (chatItem.lxmf_message.is_reaction) {
                            return false;
                        }

                        if (!this.hasRenderableContent(chatItem.lxmf_message)) {
                            return false;
                        }

                        return true;
                    }

                    return false;
                });
                return this._hideRedundantOutboundPendingItems(items);
            }

            // no peer, so no chat items!
            return [];
        },
        selectedPeerTelemetryItems() {
            if (!this.selectedPeer) return [];
            const peer = (this.selectedPeer.destination_hash || "").toLowerCase();
            return this.chatItems
                .filter((chatItem) => {
                    if (chatItem.type === "lxmf_message") {
                        const src = (chatItem.lxmf_message.source_hash || "").toLowerCase();
                        const dst = (chatItem.lxmf_message.destination_hash || "").toLowerCase();
                        const isFromSelectedPeer = src === peer;
                        const isToSelectedPeer = dst === peer;

                        if (!(isFromSelectedPeer || isToSelectedPeer)) return false;

                        return this.isTelemetryOnly(chatItem.lxmf_message);
                    }
                    return false;
                })
                .reverse();
        },
        selectedPeerChatDisplayGroups() {
            if (this.displayGroupsNewestFirst !== null) {
                return this.displayGroupsNewestFirst;
            }
            return this._buildDisplayGroupsNewestFirst(this.selectedPeerChatItems);
        },
        selectedPeerChatDisplayGroupsOldestFirst() {
            return displayGroupsOldestFirst(this.selectedPeerChatDisplayGroups);
        },
        selectedPeerChatDisplayGroupsOldestFirstAugmented() {
            void useConfigStore().messageTimestampGroupingEnabled;
            const base = this.selectedPeerChatDisplayGroupsOldestFirst;
            if (!useConfigStore().messageTimestampGroupingEnabled) {
                return buildTimestampGroupedOldestFirst(base, { groupingEnabled: false });
            }
            return buildTimestampGroupedOldestFirst(base);
        },
        selectedPeerChatDisplayGroupsNewestFirstAugmented() {
            const a = this.selectedPeerChatDisplayGroupsOldestFirstAugmented;
            if (!a?.length) {
                return [];
            }
            return a.slice().reverse();
        },
        conversationViewerSelf() {
            return this;
        },
        useVirtualMessageList() {
            const n = this.selectedPeerChatDisplayGroups.length;
            if (n < MIN_VIRTUAL_DISPLAY_GROUPS) {
                return false;
            }
            return useConfigStore().config?.message_list_virtualization !== false;
        },
        oldestMessageId() {
            if (!this.selectedPeer) {
                return null;
            }
            const peer = (this.selectedPeer.destination_hash || "").toLowerCase();
            let minId = null;
            for (const chatItem of this.chatItems) {
                if (chatItem.type !== "lxmf_message") {
                    continue;
                }
                const m = chatItem.lxmf_message;
                const src = (m.source_hash || "").toLowerCase();
                const dst = (m.destination_hash || "").toLowerCase();
                if (src !== peer && dst !== peer) {
                    continue;
                }
                const id = m.id;
                if (id == null) {
                    continue;
                }
                if (minId == null || id < minId) {
                    minId = id;
                }
            }
            return minId;
        },
        hasFailedOrCancelledMessages() {
            return this.selectedPeerChatItems.some(
                (item) => item.is_outbound && ["failed", "cancelled"].includes(item.lxmf_message?.state)
            );
        },
        telemetryModalGradientSuffix() {
            const h = this.selectedPeer?.destination_hash || "default";
            return h.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "default";
        },
        translateTargetSelectOptions() {
            const userLocale = (this.config?.locale || navigator.language || "en").slice(0, 2);
            let displayNames;
            try {
                displayNames = new Intl.DisplayNames([userLocale], { type: "language" });
            } catch {
                displayNames = { of: (code) => code };
            }
            const opts = (this.translatorLanguages || []).map((l) => {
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
        },
    },
    watch: {
        selectedPeer: {
            handler(newPeer, oldPeer) {
                this.messageBubbleTranslation = {};
                this.cancelAutoLoadAudioAttachments();
                if (oldPeer) {
                    this.saveDraft(oldPeer.destination_hash, this.lastDraftIdentityKey || this._draftIdentityKey());
                }
                this.teardownPeerHeaderResizeObserver();
                this.disconnectOpenConversationScrollObserver();
                this.scrollBottomGen += 1;
                // Invalidate in-flight page fetches for the old peer so a late
                // response cannot merge or stash under the new peer's hash.
                this.lxmfMessagesRequestSequence += 1;
                this.autoScrollOnNewMessage = true;
                this.messagesViewportReady = false;
                if (!newPeer) {
                    this.peerHeaderCompact = false;
                }
                this.checkIfSelectedPeerBlocked();
                this.strangerBannerDismissed = false;
                this.checkIfStrangerPeer();
                this.prevScrollWantedLoadPrevious = false;
                this.initialLoad();
                this.$nextTick(() => {
                    this.resetStaleConversationScrollSurface();
                    this.bindComposerOverlayObserver();
                });
                if (newPeer) {
                    this.loadDraft(newPeer.destination_hash);
                    this.$nextTick(() => this.setupPeerHeaderResizeObserver());
                }
            },
            immediate: true,
        },
        useVirtualMessageList: {
            handler(value) {
                if (!value && !this.initialLoadActive) {
                    this.messagesViewportReady = true;
                }
            },
        },
        // Flow-mode entrance animation for inbound messages appended while
        // the conversation is open. Switching peers re-primes the seen-key
        // set so existing history never animates. The virtual list does its
        // own tracking via the listKey prop.
        selectedPeerChatDisplayGroupsOldestFirstAugmented: {
            handler(groups) {
                const peerKey = this.selectedPeer ? this.selectedPeer.destination_hash : "";
                if (!this._flowMsgListState || this._flowMsgListState.peerKey !== peerKey) {
                    this._flowMsgListState = {
                        peerKey,
                        known: new Set((groups || []).map((g) => g.key)),
                    };
                    this.clearFreshInboundFlowTimers();
                    this.freshInboundFlowKeys = new Set();
                    return;
                }
                const { fresh, nextKeys } = diffFreshInboundKeys(groups, this._flowMsgListState.known);
                this._flowMsgListState.known = nextKeys;
                if (!fresh.length) {
                    return;
                }
                const merged = new Set(this.freshInboundFlowKeys);
                fresh.forEach((k) => merged.add(k));
                this.freshInboundFlowKeys = merged;
                const timer = setTimeout(() => {
                    this._freshInboundFlowTimers.delete(timer);
                    const pruned = new Set(this.freshInboundFlowKeys);
                    fresh.forEach((k) => pruned.delete(k));
                    this.freshInboundFlowKeys = pruned;
                }, 700);
                this._freshInboundFlowTimers.add(timer);
            },
        },
        showTelemetryInChat() {
            this._invalidateDisplayGroupsCache();
        },
        newMessageText() {
            this.$nextTick(() => {
                this.adjustTextareaHeight();
            });
        },
        config: {
            handler() {
                this.checkTranslator();
            },
            deep: true,
        },
        blockedDestinations: {
            handler() {
                this.checkIfSelectedPeerBlocked();
            },
            deep: true,
        },
        selectedPeerChatItems: {
            async handler(items) {
                const signature = this._displayGroupsCacheSignature(items);
                const changed =
                    this.displayGroupsNewestFirst === null || this.displayGroupsCacheSignature !== signature;
                if (changed) {
                    this.displayGroupsNewestFirst = this._buildDisplayGroupsNewestFirst(items);
                    this.displayGroupsCacheSignature = signature;
                    this.displayGroupsCachePeerItemCount = items.length;
                    await this.processAudioForSelectedPeerChatItems();
                }
                this.$nextTick(() => this._scheduleOutboundSendStatusTick());
            },
            deep: true,
        },
    },
    created() {
        this._outboundQueue = createOutboundQueue((job) => this._executeOutboundSendJob(job));
        this._outboundJobsByPendingHash = new Map();
        this._retryingPendingHashes = new Set();
        this._freshInboundFlowTimers = new Set();
        this.sendStatusUiMs = Date.now();
        this.lastDraftIdentityKey = this._draftIdentityKey();
    },
    mounted() {
        this.updateTimer = setInterval(() => {
            this.now = Date.now();
        }, 30000); // Update every 30 seconds

        // listen for websocket events
        onWsEvent(WS_EVENTS.ANNOUNCE, this.onAnnounceEvent);
        onWsEvent(WS_EVENTS.LXMF_DELIVERY, this.onLxmfDeliveryEvent);
        onWsEvent(WS_EVENTS.LXMF_MESSAGE_CREATED, this.onLxmfMessageCreatedEvent);
        onWsEvent(WS_EVENTS.LXMF_MESSAGE_STATE_UPDATED, this.onLxmfMessageStateUpdatedEvent);
        onWsEvent(WS_EVENTS.LXMF_MESSAGE_DELETED, this.onLxmfMessageDeletedEvent);
        onWsEvent(WS_EVENTS.LXM_GENERATE_PAPER_URI_RESULT, this.onGeneratePaperUriResultEvent);
        onWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, this.onLxmIngestUriResultEvent);

        // listen for compose new message event
        GlobalEmitter.on(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, this.onComposeNewMessageEvent);

        // listen for contact updates to refresh stranger banner
        GlobalEmitter.on(EMITTER_EVENTS.CONTACT_UPDATED, this.onContactUpdatedForBanner);

        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, this.onIdentitySwitched);

        GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.onWebsocketReconnected);

        GlobalEmitter.on(EMITTER_EVENTS.PROPAGATION_SYNC_STATE, this.onPropagationSyncState);

        this.reloadIngestedPaperMessageHashes();

        // Track the floating composer height so the message list keeps enough
        // bottom padding for it.
        if (typeof ResizeObserver !== "undefined") {
            this._composerOverlayObserver = new ResizeObserver((entries) => {
                const el = entries[0] && entries[0].target;
                if (el) {
                    this.composerOverlayHeight = el.offsetHeight;
                }
            });
            this.bindComposerOverlayObserver();
        }

        // check translator
        this.checkTranslator();

        // fetch contacts for suggestions
        this.fetchContacts();

        // Propagation sync chrome lives in App, and this page only triggers it.
        this.propagationStatusInterval = null;

        this._scheduleOutboundSendStatusTick();
        this.loadUserStickers();

        this._onWindowResize = () => {
            this.windowWidth = window.innerWidth;
            this.updateKeyboardInset();
        };
        window.addEventListener("resize", this._onWindowResize);
        this._visualViewport = typeof window !== "undefined" ? window.visualViewport : null;
        if (this._visualViewport) {
            this._visualViewport.addEventListener("resize", this._onWindowResize);
            this._visualViewport.addEventListener("scroll", this._onWindowResize);
        }
        this.updateKeyboardInset();
    },
    beforeUnmount() {
        this.scrollBottomGen += 1;
        if (this._composerOverlayObserver) {
            this._composerOverlayObserver.disconnect();
            this._composerOverlayObserver = null;
        }
        clearTimeout(this.paperGenerateTimeout);
        this.clearFreshInboundFlowTimers();
        this._cleanupReactionPickerDrag();
        this.closeReactionPicker();
        this.teardownPeerHeaderResizeObserver();
        if (this.selectedPeer) {
            this.saveDraft(this.selectedPeer.destination_hash, this.lastDraftIdentityKey || this._draftIdentityKey());
        }
        if (this._onWindowResize) {
            window.removeEventListener("resize", this._onWindowResize);
            if (this._visualViewport) {
                this._visualViewport.removeEventListener("resize", this._onWindowResize);
                this._visualViewport.removeEventListener("scroll", this._onWindowResize);
                this._visualViewport = null;
            }
            this._onWindowResize = null;
        }
        if (this.updateTimer) {
            clearInterval(this.updateTimer);
        }
        if (this.sendStatusTickInterval) {
            clearInterval(this.sendStatusTickInterval);
            this.sendStatusTickInterval = null;
        }
        // stop listening for websocket events
        offWsEvent(WS_EVENTS.ANNOUNCE, this.onAnnounceEvent);
        offWsEvent(WS_EVENTS.LXMF_DELIVERY, this.onLxmfDeliveryEvent);
        offWsEvent(WS_EVENTS.LXMF_MESSAGE_CREATED, this.onLxmfMessageCreatedEvent);
        offWsEvent(WS_EVENTS.LXMF_MESSAGE_STATE_UPDATED, this.onLxmfMessageStateUpdatedEvent);
        offWsEvent(WS_EVENTS.LXMF_MESSAGE_DELETED, this.onLxmfMessageDeletedEvent);
        offWsEvent(WS_EVENTS.LXM_GENERATE_PAPER_URI_RESULT, this.onGeneratePaperUriResultEvent);
        offWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, this.onLxmIngestUriResultEvent);
        GlobalEmitter.off(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, this.onComposeNewMessageEvent);
        GlobalEmitter.off(EMITTER_EVENTS.CONTACT_UPDATED, this.onContactUpdatedForBanner);
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, this.onIdentitySwitched);
        GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, this.onWebsocketReconnected);
        GlobalEmitter.off(EMITTER_EVENTS.PROPAGATION_SYNC_STATE, this.onPropagationSyncState);
        if (this.propagationStatusInterval) {
            clearInterval(this.propagationStatusInterval);
        }
        this.disconnectOpenConversationScrollObserver();
        this.cancelAutoLoadAudioAttachments();
        this._markReadTarget = null;
        this.clearAudioAttachmentCache();
        this.revokeNewMessageAudioPreview();
        this._unmounted = true;
        if (this._outboundJobsByPendingHash) {
            this._outboundJobsByPendingHash.clear();
        }
        this._outboundQueue?.clear();
        // Stop the recorder and release the mic. The resulting preview URL is
        // revoked once the stop settles, even when the stop itself fails.
        void Promise.resolve(this.stopRecordingAudioAttachment())
            .catch((e) => console.error(e))
            .finally(() => this.revokeNewMessageAudioPreview());
    },
    methods: {
        updateKeyboardInset() {
            const vv = this._visualViewport;
            if (!vv || typeof window === "undefined") {
                this.keyboardInsetPx = 0;
                return;
            }
            const inset = Math.round(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
            this.keyboardInsetPx = inset > 48 ? inset : 0;
        },
        clearAudioAttachmentCache() {
            const cache = this.lxmfMessageAudioAttachmentCache || {};
            for (const url of Object.values(cache)) {
                if (typeof url === "string" && url.startsWith("blob:")) {
                    try {
                        URL.revokeObjectURL(url);
                    } catch {
                        /* ignore */
                    }
                }
            }
            this.lxmfMessageAudioAttachmentCache = {};
            this.lxmfMessageAudioAttachmentOrder = [];
        },
        rememberAudioAttachment(hash, objectUrl) {
            if (!hash || !objectUrl) {
                return;
            }
            const maxEntries = 50;
            const cache = this.lxmfMessageAudioAttachmentCache;
            const order = this.lxmfMessageAudioAttachmentOrder;
            if (cache[hash] && cache[hash] !== objectUrl) {
                try {
                    URL.revokeObjectURL(cache[hash]);
                } catch {
                    /* ignore */
                }
            }
            cache[hash] = objectUrl;
            const existing = order.indexOf(hash);
            if (existing >= 0) {
                order.splice(existing, 1);
            }
            order.push(hash);
            while (order.length > maxEntries) {
                const evictHash = order.shift();
                const evictUrl = cache[evictHash];
                delete cache[evictHash];
                if (typeof evictUrl === "string" && evictUrl.startsWith("blob:")) {
                    try {
                        URL.revokeObjectURL(evictUrl);
                    } catch {
                        /* ignore */
                    }
                }
            }
        },
        isMeshChatXAndroid() {
            return (
                window.MeshChatXAndroid &&
                typeof window.MeshChatXAndroid.getPlatform === "function" &&
                window.MeshChatXAndroid.getPlatform() === "android"
            );
        },
        androidNativeWavAttachmentAllowed() {
            const b = window.MeshChatXAndroid;
            if (!b || typeof b.startNativeWavAttachment !== "function") {
                return false;
            }
            if (typeof b.isNativeWavAttachmentAvailable === "function") {
                return b.isNativeWavAttachmentAvailable() === true;
            }
            if (typeof b.isNativePcmAudioAvailable === "function") {
                return b.isNativePcmAudioAvailable() === true;
            }
            return true;
        },
        setupPeerHeaderResizeObserver() {
            this.teardownPeerHeaderResizeObserver();
            const root = this.$refs.conversationPeerHeader;
            const el = root && root.$el ? root.$el : root;
            if (!el || typeof ResizeObserver === "undefined") {
                return;
            }
            const threshold = 820;
            const apply = (width) => {
                this.peerHeaderCompact = width > 0 && width < threshold;
            };
            this.peerHeaderResizeObserver = new ResizeObserver((entries) => {
                const w = entries[0]?.contentRect?.width ?? 0;
                apply(w);
            });
            this.peerHeaderResizeObserver.observe(el);
            apply(el.clientWidth);
        },
        teardownPeerHeaderResizeObserver() {
            if (this.peerHeaderResizeObserver) {
                this.peerHeaderResizeObserver.disconnect();
                this.peerHeaderResizeObserver = null;
            }
        },
        bindComposerOverlayObserver() {
            const el = this.$refs.composerOverlay;
            if (!el || !this._composerOverlayObserver) {
                return;
            }
            this._composerOverlayObserver.disconnect();
            this._composerOverlayObserver.observe(el);
            this.composerOverlayHeight = el.offsetHeight || this.composerOverlayHeight;
        },
        renderMarkdown(text) {
            return MarkdownRenderer.render(text);
        },
        messageMarkdownSingleEmoji(chatItem) {
            const c = chatItem?.lxmf_message?.content;
            if (!c) {
                return false;
            }
            if (this.isMessageBodyTooLargeForDisplay(chatItem)) {
                return false;
            }
            if (this.getParsedItems(chatItem)?.isOnlyPaperMessage) {
                return false;
            }
            if (this.getParsedItems(chatItem)?.isOnlyMapLink) {
                return false;
            }
            if (this.getParsedItems(chatItem)?.isOnlyRelayLink) {
                return false;
            }
            if (this.shouldHideAutoImageCaption(chatItem)) {
                return false;
            }
            return MarkdownRenderer.isSingleEmojiMessage(c);
        },
        messageMarkdownFontSizePx(chatItem) {
            const base = Number(this.config?.message_font_size) || 14;
            if (this.messageMarkdownSingleEmoji(chatItem)) {
                return Math.round(base * 2.75);
            }
            return base;
        },
        async handleMessageClick(event) {
            const hex32 = /^[a-fA-F0-9]{32}$/;
            const routeName = this.$route.meta.isPopout ? "nomadnetwork-popout" : "nomadnetwork";
            handleRichHtmlLinkClick(event, {
                onNomadUrl: (url) => {
                    const [hash, ...pathParts] = url.split(":");
                    const path = pathParts.join(":");
                    if (!hex32.test(hash)) {
                        return;
                    }
                    this.$router.push({
                        name: routeName,
                        params: { destinationHash: hash },
                        query: { path: path },
                    });
                },
                onLxmfAddress: (address) => {
                    this.$router.push({
                        name: "messages",
                        params: { destinationHash: address },
                    });
                },
                openExternalHttp: async (safeHttp) => {
                    if (this.isStrangerPeer && this.warnOnStrangerLinksEnabled) {
                        const proceed = await DialogUtils.confirm(
                            this.$t("messages.stranger_link_open_confirm", { url: safeHttp })
                        );
                        if (!proceed) {
                            return;
                        }
                    }
                    window.open(safeHttp, "_blank", "noopener,noreferrer");
                },
                onGeo: (geoText) => {
                    this.openGeoOnMap(geoText);
                },
                onRrcUrl: (uri) => {
                    this.openRelayShareFromParsed(parseRelayUri(uri));
                },
            });
        },
        async openGeoOnMap(geoText) {
            try {
                const { resolveGeoText } = await import("../../js/geoLinkify.js");
                const point = await resolveGeoText(geoText);
                if (!point) {
                    ToastUtils.error(this.$t("map.geo_parse_failed"));
                    return;
                }
                this.$router.push({
                    name: "map",
                    query: {
                        lat: point.lat.toFixed(6),
                        lon: point.lon.toFixed(6),
                        zoom: "12",
                        label: String(geoText).trim(),
                    },
                });
            } catch {
                ToastUtils.error(this.$t("map.geo_parse_failed"));
            }
        },
        async updatePropagationNodeStatus() {
            try {
                const response = await window.api.get(apiPath("/lxmf/propagation-node/status"));
                this.propagationNodeStatus = response.data.propagation_node_status;
            } catch {
                // do nothing on error
            }
        },
        onPropagationSyncState(payload) {
            this.propagationSyncState = payload?.syncing ? "syncing" : null;
            this.propagationSyncResult = payload?.result ?? null;
        },
        async syncPropagationNode() {
            GlobalEmitter.emit(EMITTER_EVENTS.SYNC_PROPAGATION_NODE);
        },
        async copyMyAddress() {
            const ok = await copyTextToClipboard(this.myLxmfAddressHash);
            if (ok) {
                ToastUtils.success(this.$t("messages.address_copied"));
            } else {
                ToastUtils.error(this.$t("messages.clipboard_write_unavailable"));
            }
        },
        focusComposeInput() {
            this.$nextTick(() => {
                const input = document.getElementById("compose-input");
                if (input) {
                    input.focus();
                }
            });
        },
        async fetchContacts() {
            try {
                const response = await window.api.get(apiPath("/telephone/contacts"));
                this.contacts = response.data?.contacts ?? (Array.isArray(response.data) ? response.data : []);
            } catch (e) {
                console.log("Failed to fetch contacts:", e);
            }
        },
        async checkTranslator() {
            try {
                const packs = await TranslationService.listPacks();
                this.translatorLanguages = packs.map((p) => ({
                    code: p.pair,
                    from: p.from,
                    to: p.to,
                }));
                const hadTranslator = this.hasTranslator;
                this.hasTranslator = this.translatorLanguages.length > 0;
                if (!hadTranslator && this.hasTranslator && this.selectedPeer && !this.initialLoadActive) {
                    await this.hydrateBubbleTranslationsFromCache();
                    this.autoTranslateLoadedInbound();
                }
            } catch (e) {
                console.log("Failed to check translator:", e);
                this.hasTranslator = false;
                this.translatorLanguages = [];
            }
        },
        normalizedLocaleCode(loc) {
            if (loc == null) {
                return "en";
            }
            const s = String(loc);
            const t = s.split(/[-_]/)[0] || s;
            const c = t.toLowerCase();
            if (c.length < 2) {
                return "en";
            }
            return c.slice(0, 2);
        },
        composeSourceLangForTranslate() {
            return this.normalizedLocaleCode(this.config?.language || this.$i18n.locale) || "en";
        },
        _readSavedTranslateTargetLang() {
            let v;
            try {
                v =
                    localStorage.getItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG) ||
                    localStorage.getItem(STORAGE_KEYS.COMPOSE_TRANSLATE_TARGET_LANG);
            } catch {
                v = null;
            }
            if (!v) {
                return null;
            }
            return String(v).toLowerCase().slice(0, 8);
        },
        _persistTranslateTargetLang(targetLang) {
            const t = String(targetLang || "")
                .toLowerCase()
                .slice(0, 8);
            if (!t) {
                return;
            }
            try {
                localStorage.setItem(STORAGE_KEYS.TRANSLATE_TARGET_LANG, t);
                localStorage.setItem(STORAGE_KEYS.COMPOSE_TRANSLATE_TARGET_LANG, t);
            } catch {
                /* empty */
            }
        },
        _messageTranslationCacheScope() {
            const identity = this._draftIdentityKey();
            const peer = this.selectedPeer?.destination_hash;
            if (!peer) {
                return "";
            }
            return `${identity}|${String(peer).toLowerCase()}`;
        },
        async hydrateBubbleTranslationsFromCache(items = null) {
            const prefs = this._readPeerTranslatePrefs();
            const pair = prefs?.pair;
            if (!pair) {
                return;
            }
            const scope = this._messageTranslationCacheScope();
            if (!scope) {
                return;
            }
            const list = Array.isArray(items) ? items : this.chatItems;
            for (const item of list) {
                if (item.is_outbound || !this.canShowCachedBubbleTranslation(item)) {
                    continue;
                }
                const hash = item.lxmf_message?.hash;
                if (!hash || this.messageBubbleTranslation[hash]) {
                    continue;
                }
                const plain = this.copyableMessagePlainText(item);
                if (!plain) {
                    continue;
                }
                const contentFp = contentFingerprint(plain);
                const cached = await getCachedTranslation({
                    scope,
                    messageHash: hash,
                    pair,
                    contentFp,
                });
                if (!cached?.translatedText) {
                    continue;
                }
                const pairNorm = String(pair).toLowerCase().slice(0, 4);
                this.messageBubbleTranslation[hash] = {
                    loading: false,
                    showOriginal: false,
                    translatedText: cached.translatedText,
                    resolvedSourceLang: cached.resolvedSourceLang || pairNorm.slice(0, 2),
                    targetLang: cached.targetLang || pairNorm.slice(2, 4),
                    source: "",
                };
            }
        },
        _peerTranslatePrefsKey() {
            const h = this.selectedPeer?.destination_hash;
            return h ? STORAGE_KEYS.PEER_TRANSLATE_PREFS_PREFIX + String(h).toLowerCase() : null;
        },
        _readPeerTranslatePrefs() {
            const key = this._peerTranslatePrefsKey();
            if (!key) {
                return null;
            }
            try {
                const parsed = JSON.parse(localStorage.getItem(key) || "null");
                if (parsed && typeof parsed === "object") {
                    return {
                        pair:
                            String(parsed.pair || "")
                                .toLowerCase()
                                .slice(0, 4) || null,
                        auto: parsed.auto === true,
                    };
                }
            } catch {
                /* empty */
            }
            return null;
        },
        _persistPeerTranslatePrefs(pair, auto) {
            const key = this._peerTranslatePrefsKey();
            const pairNorm = String(pair || "")
                .toLowerCase()
                .slice(0, 4);
            if (!key || !pairNorm) {
                return;
            }
            try {
                localStorage.setItem(key, JSON.stringify({ pair: pairNorm, auto: auto === true }));
            } catch {
                /* empty */
            }
        },
        defaultTranslateTargetForModal() {
            const opts = this.translateTargetSelectOptions;
            if (!opts.length) {
                return "en";
            }
            const fromStorage = this._readSavedTranslateTargetLang();
            if (fromStorage && opts.some((o) => o.value === fromStorage)) {
                return fromStorage;
            }
            return opts[0].value;
        },
        defaultBubbleTranslateTargetForModal() {
            const opts = this.translateTargetSelectOptions;
            const prefs = this._readPeerTranslatePrefs();
            if (prefs?.pair && opts.some((o) => o.value === prefs.pair)) {
                return prefs.pair;
            }
            return this.defaultTranslateTargetForModal();
        },
        _maybeAutoTranslateIncoming(chatItem) {
            const prefs = this._readPeerTranslatePrefs();
            if (!prefs?.auto || !prefs.pair || !this.hasTranslator) {
                return;
            }
            if (!this.canTranslateMessageBubbleFromMenu(chatItem)) {
                return;
            }
            void this.applyBubbleMessageTranslation(chatItem, prefs.pair, { silent: true });
        },
        autoTranslateLoadedInbound() {
            const prefs = this._readPeerTranslatePrefs();
            if (!prefs?.auto || !prefs.pair || !this.hasTranslator) {
                return;
            }
            // Bounded burst: translate the newest inbound bubbles only so a
            // long history does not queue hundreds of pack requests on open.
            const pending = this.chatItems
                .filter(
                    (i) =>
                        !i.is_outbound &&
                        this.canTranslateMessageBubbleFromMenu(i) &&
                        !this.messageBubbleTranslation[i.lxmf_message?.hash]
                )
                .slice(-15);
            for (const item of pending) {
                void this.applyBubbleMessageTranslation(item, prefs.pair, { silent: true });
            }
        },
        _bubbleTranslateSourcePreview() {
            return this.normalizedLocaleCode(this.config?.language || this.$i18n.locale) || "en";
        },
        onTranslateTargetBarClickOutside() {
            if (this.isTranslateTargetModalWorking) {
                return;
            }
            const now = typeof performance !== "undefined" ? performance.now() : Date.now();
            if (now < this.bubbleTranslateBarIgnoreOutsideUntil) {
                return;
            }
            if (this.translateTargetModalContext?.type === "bubble") {
                this.closeTranslateTargetModal();
            }
        },
        async toggleComposeTranslateTargetBar() {
            if (this.translateTargetBarOpen && this.translateTargetModalContext?.type === "compose") {
                this.closeTranslateTargetModal();
                return;
            }
            if (!this.newMessageText?.trim() || this.isTranslatingMessage) {
                return;
            }
            if (!this.translatorLanguages || this.translatorLanguages.length === 0) {
                await this.checkTranslator();
            }
            this.translateTargetModalContext = { type: "compose" };
            this.translateTargetModalValue = this.defaultTranslateTargetForModal();
            this.translateTargetBarOpen = true;
        },
        openBubbleTranslateFromContextMenu() {
            const chatItem = this.messageContextMenu.chatItem;
            this.messageContextMenu.show = false;
            if (!chatItem || !this.canTranslateMessageBubbleFromMenu(chatItem)) {
                return;
            }
            const doOpen = async () => {
                if (!this.translatorLanguages || this.translatorLanguages.length === 0) {
                    await this.checkTranslator();
                }
                if (!this.canTranslateMessageBubbleFromMenu(chatItem)) {
                    return;
                }
                const t = typeof performance !== "undefined" ? performance.now() : Date.now();
                this.bubbleTranslateBarIgnoreOutsideUntil = t + 500;
                this.translateTargetModalContext = { type: "bubble", chatItem };
                this.translateTargetModalValue = this.defaultBubbleTranslateTargetForModal();
                this.peerTranslateAuto = this._readPeerTranslatePrefs()?.auto === true;
                this.translateTargetBarOpen = true;
            };
            queueMicrotask(() => {
                void doOpen();
            });
        },
        closeTranslateTargetModal() {
            if (this.isTranslateTargetModalWorking) {
                return;
            }
            this.translateTargetBarOpen = false;
            this.translateTargetModalContext = null;
        },
        async confirmTranslateTargetModal() {
            if (this.isTranslateTargetModalWorking || !this.translateTargetSelectOptions.length) {
                return;
            }
            const targetLang = this.translateTargetModalValue;
            const ctx = this.translateTargetModalContext;
            if (!ctx) {
                return;
            }
            this.isTranslateTargetModalWorking = true;
            try {
                this._persistTranslateTargetLang(targetLang);
                if (ctx.type === "compose") {
                    await this.applyComposeTranslation(targetLang);
                } else if (ctx.type === "bubble" && ctx.chatItem) {
                    await this.applyBubbleMessageTranslation(ctx.chatItem, targetLang);
                    this._persistPeerTranslatePrefs(targetLang, this.peerTranslateAuto);
                    if (this.peerTranslateAuto) {
                        this.autoTranslateLoadedInbound();
                    }
                }
                this.translateTargetBarOpen = false;
                this.translateTargetModalContext = null;
            } catch (e) {
                console.error(e);
            } finally {
                this.isTranslateTargetModalWorking = false;
            }
        },
        canShowCachedBubbleTranslation(chatItem) {
            if (!chatItem || chatItem.lxmf_message?.is_reaction) {
                return false;
            }
            const t = this.copyableMessagePlainText(chatItem);
            if (!t) {
                return false;
            }
            if (this.isMessageBodyTooLargeForDisplay(chatItem)) {
                return false;
            }
            return true;
        },
        canTranslateMessageBubbleFromMenu(chatItem) {
            return this.hasTranslator && this.canShowCachedBubbleTranslation(chatItem);
        },
        async applyComposeTranslation(targetPair) {
            if (!this.newMessageText?.trim()) {
                return;
            }
            if (!this.hasTranslator) {
                return;
            }
            const pair = String(targetPair).toLowerCase().slice(0, 4);
            const source = pair.slice(0, 2);
            const target = pair.slice(2, 4);
            this.isTranslatingMessage = true;
            try {
                const result = await TranslationService.translate({
                    from: source,
                    to: target,
                    text: this.newMessageText,
                });
                if (result?.target?.text) {
                    this.newMessageText = result.target.text;
                    this.$nextTick(() => {
                        this.adjustTextareaHeight();
                    });
                }
            } catch (e) {
                console.error("Translation failed:", e);
                ToastUtils.error(this.$t("messages.translation_failed"));
                throw e;
            } finally {
                this.isTranslatingMessage = false;
            }
        },
        async applyBubbleMessageTranslation(chatItem, targetPair, options = {}) {
            const hash = chatItem?.lxmf_message?.hash;
            const text = this.copyableMessagePlainText(chatItem);
            if (!hash || !text) {
                return;
            }
            if (!this.hasTranslator) {
                return;
            }
            const pair = String(targetPair).toLowerCase().slice(0, 4);
            const source = pair.slice(0, 2);
            const target = pair.slice(2, 4);
            const scope = this._messageTranslationCacheScope();
            const contentFp = contentFingerprint(text);
            if (scope) {
                const cached = await getCachedTranslation({
                    scope,
                    messageHash: hash,
                    pair,
                    contentFp,
                });
                if (cached?.translatedText) {
                    this.messageBubbleTranslation[hash] = {
                        loading: false,
                        showOriginal: false,
                        translatedText: cached.translatedText,
                        resolvedSourceLang: cached.resolvedSourceLang || source,
                        targetLang: cached.targetLang || target,
                        source: "",
                    };
                    return;
                }
            }
            this.messageBubbleTranslation[hash] = {
                loading: true,
                showOriginal: false,
                translatedText: "",
                resolvedSourceLang: source,
                targetLang: target,
                source: "",
            };
            try {
                const result = await TranslationService.translate({
                    from: source,
                    to: target,
                    text,
                });
                const translatedText = result?.target?.text || "";
                this.messageBubbleTranslation[hash] = {
                    loading: false,
                    showOriginal: false,
                    translatedText,
                    resolvedSourceLang: source,
                    targetLang: target,
                    source: "",
                };
                if (scope && translatedText) {
                    await putCachedTranslation({
                        scope,
                        messageHash: hash,
                        pair,
                        contentFp,
                        translatedText,
                        targetLang: target,
                        resolvedSourceLang: source,
                    });
                }
            } catch (e) {
                delete this.messageBubbleTranslation[hash];
                console.error("Translation failed:", e);
                if (!options.silent) {
                    ToastUtils.error(this.$t("messages.translation_failed"));
                }
            }
        },
        setBubbleMessageShowOriginal(hash, show) {
            const t = this.messageBubbleTranslation[hash];
            if (!t || !t.translatedText) {
                return;
            }
            this.messageBubbleTranslation[hash] = {
                ...t,
                showOriginal: show,
            };
        },
        bubbleViewModel(chatItem) {
            const c = chatItem.lxmf_message?.content;
            if (!c) {
                return { kind: "html", textForRender: "", singleEmoji: false, showFooter: false };
            }
            const h = chatItem.lxmf_message.hash;
            const tr = this.messageBubbleTranslation[h];
            if (tr?.loading) {
                return { kind: "loading" };
            }
            const hasTr = tr && tr.translatedText;
            const showingTranslated = hasTr && !tr.showOriginal;
            const textForRender = showingTranslated ? tr.translatedText : c;
            let singleEmoji = this.messageMarkdownSingleEmoji(chatItem);
            if (showingTranslated) {
                singleEmoji =
                    !this.isMessageBodyTooLargeForDisplay(chatItem) &&
                    MarkdownRenderer.isSingleEmojiMessage(tr.translatedText);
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
        },
        bubbleMessageBodyFontSizePx(vm) {
            const base = Number(this.config?.message_font_size) || 14;
            if (vm && vm.singleEmoji) {
                return Math.round(base * 2.75);
            }
            return base;
        },
        async translateMessage() {
            this.translateTargetModalValue = this.defaultTranslateTargetForModal();
            await this.applyComposeTranslation(this.translateTargetModalValue);
        },
        adjustTextareaHeight() {
            const textarea = this.$refs["message-input"];
            if (textarea) {
                textarea.style.height = "auto";
                textarea.style.height = Math.min(textarea.scrollHeight, 200) + "px";
            }
        },
        checkIfSelectedPeerBlocked() {
            if (!this.selectedPeer) {
                this.isSelectedPeerBlocked = false;
                return;
            }
            this.isSelectedPeerBlocked = useIdentityStore().blockedDestinations.some(
                (b) => b.destination_hash === this.selectedPeer.destination_hash
            );
        },
        onContactUpdatedForBanner(data) {
            if (this.selectedPeer?.destination_hash === data?.remote_identity_hash) {
                this.isStrangerPeer = false;
                this.strangerBannerDismissed = true;
            }
        },
        async checkIfStrangerPeer() {
            if (!this.selectedPeer) {
                this.isStrangerPeer = false;
                return;
            }
            if (this.selectedPeer.is_contact || this.selectedPeer.contact_image) {
                this.isStrangerPeer = false;
                return;
            }
            const peerHash = this.selectedPeer.destination_hash;
            try {
                const response = await window.api.get(apiPath(`/telephone/contacts/check/${peerHash}`));
                // The peer can switch while the check is in flight.
                if (this.selectedPeer?.destination_hash !== peerHash) {
                    return;
                }
                this.isStrangerPeer = !response.data.is_contact;
            } catch {
                if (this.selectedPeer?.destination_hash === peerHash) {
                    this.isStrangerPeer = !this.selectedPeer.is_contact && !this.selectedPeer.contact_image;
                }
            }
        },
        async addStrangerAsContact() {
            if (!this.selectedPeer) return;
            const displayName = this.selectedPeer.custom_display_name ?? this.selectedPeer.display_name ?? "Unknown";
            const hash = this.selectedPeer.destination_hash;
            try {
                const checkResponse = await window.api.get(apiPath(`/telephone/contacts/check/${hash}`));
                if (checkResponse.data?.id) {
                    this.isStrangerPeer = false;
                    this.strangerBannerDismissed = true;
                    return;
                }

                await window.api.post(apiPath("/telephone/contacts"), {
                    name: displayName,
                    lxmf_address: hash,
                    remote_identity_hash: this.selectedPeer.identity_hash || undefined,
                });
                this.isStrangerPeer = false;
                this.strangerBannerDismissed = true;
                GlobalEmitter.emit(EMITTER_EVENTS.CONTACT_UPDATED, {
                    remote_identity_hash: this.selectedPeer.identity_hash || hash,
                });
                this.$emit("reload-conversations");
                ToastUtils.success(this.$t("contacts.contact_added"));
            } catch (e) {
                console.error("Failed to add contact:", e);
                ToastUtils.error(e.response?.data?.message || this.$t("messages.failed_add_contact"));
            }
        },
        _draftIdentityKey() {
            const hash = this.config?.identity_hash || this.myLxmfAddressHash || "";
            return typeof hash === "string" && hash ? hash : "_";
        },
        onIdentitySwitched(json) {
            const dest = this.selectedPeer?.destination_hash;
            const previousKey = this.lastDraftIdentityKey || this._draftIdentityKey();
            const nextKey =
                typeof json?.identity_hash === "string" && json.identity_hash
                    ? json.identity_hash
                    : this._draftIdentityKey();
            if (dest) {
                this.saveDraft(dest, previousKey);
            }
            this.lxmfMessagesRequestSequence += 1;
            // Queued sends were composed under the old identity. Dropping them
            // keeps a pending job from transmitting as the new identity.
            this._outboundQueue?.clear();
            this.chatItems = [];
            this.displayGroupsNewestFirst = null;
            this.messageBubbleTranslation = {};
            this.clearAudioAttachmentCache();
            clearConversationPrefetchCache();
            this.lastDraftIdentityKey = nextKey;
            this.pendingPaperIngestMessageHash = null;
            this.pendingPaperIngests = {};
            this.reloadIngestedPaperMessageHashes();
            if (this.selectedPeer) {
                this.loadDraft(dest, nextKey);
                this.initialLoad();
            }
        },
        close() {
            this.$emit("close");
        },
        _buildDisplayGroupsNewestFirst(items) {
            return buildDisplayGroupsNewestFirst(items, (item) => this.canMergeImageIntoImageStrip(item));
        },
        _displayGroupsCacheSignature(items) {
            if (!items?.length) {
                return "";
            }
            return items
                .map((item) => {
                    const m = item?.lxmf_message;
                    const hash = m?.hash || "";
                    const state = m?.state || "";
                    const outbound = item?.is_outbound ? "1" : "0";
                    const image = m?.fields?.image ? "1" : "0";
                    return `${hash}\u241f${state}\u241f${outbound}\u241f${image}`;
                })
                .join("\u241e");
        },
        _invalidateDisplayGroupsCache() {
            this.displayGroupsNewestFirst = null;
            this.displayGroupsCachePeerItemCount = -1;
            this.displayGroupsCacheSignature = "";
        },
        _rebuildDisplayGroupsCache() {
            const items = this.selectedPeerChatItems;
            this.displayGroupsNewestFirst = this._buildDisplayGroupsNewestFirst(items);
            this.displayGroupsCacheSignature = this._displayGroupsCacheSignature(items);
            this.displayGroupsCachePeerItemCount = items.length;
        },
        getMessagesScrollElement() {
            return this.$refs.messagesScroll ?? null;
        },
        onMessagesScroll(event) {
            const element = event.target;
            const nearBottom = isNearBottom(element);
            this.autoScrollOnNewMessage = nearBottom;
            if (!nearBottom) {
                // Cancel open-conversation settle/pin. Attachment image decode and paper-message
                // card growth fire ResizeObserver during the pin window and were yanking scroll
                // back to the newest edge (often an image) after the user left the bottom.
                this.cancelPendingScrollToBottom();
            }

            const wantLoad = shouldLoadPreviousMessages(element);
            if (wantLoad && !this.prevScrollWantedLoadPrevious) {
                this.loadPrevious();
            }
            this.prevScrollWantedLoadPrevious = wantLoad;

            // A trimmed tail means the loaded window no longer reaches the newest
            // message. Re-anchor on the latest page once the user scrolls back down.
            if (nearBottom && this.chatWindowTailTrimmed && !this.initialLoadActive && !this.isLoadingPrevious) {
                this.initialLoad();
            }
        },
        async initialLoad() {
            this.initialLoadActive = true;
            this.messagesViewportReady = false;
            this.chatItems = [];
            this.displayGroupsNewestFirst = null;
            this.messageBubbleTranslation = {};
            this.isDownloadingAudio = {};
            this.hasMorePrevious = true;
            this.chatWindowTailTrimmed = false;
            this.peerPathSnapshot = null;
            this.peerPathLoading = false;
            this.peerPathWarming = false;
            this.selectedPeerLxmfStampInfo = null;
            this.selectedPeerSignalMetrics = null;
            if (!this.selectedPeer) {
                this.initialLoadActive = false;
                this.messagesViewportReady = true;
                return;
            }

            await this.$nextTick();
            this.resetStaleConversationScrollSurface();

            this.refreshPeerPath({ warm: true });
            this.getPeerLxmfStampInfo();
            this.getPeerSignalMetrics();

            // Force mark on open. Restored pane peers are slim objects without is_unread,
            // so a non-force call skips and leaves the thread unread until re-click.
            this.markConversationAsRead(this.selectedPeer, { force: true });

            await this.loadPrevious();
            this.reconcileOutboundPendingPlaceholders();

            // A stashed or hover-prefetched first page can be older than the
            // server state (messages sent or received while the pane was
            // closed never reached this viewer). Merge anything newer now.
            if (this._paintedFirstPageFromCache) {
                this._paintedFirstPageFromCache = false;
                this.softResyncOpenConversation();
            }

            await this.$nextTick();
            await this.$nextTick();
            await new Promise((resolve) => {
                requestAnimationFrame(() => resolve());
            });

            this.initialLoadActive = false;
            this.scrollMessagesToBottom({ pinAfter: true });

            this.autoLoadAudioAttachments(this.chatItems);
            await this.hydrateBubbleTranslationsFromCache();
            this.autoTranslateLoadedInbound();
        },
        async loadPrevious() {
            // Pagination requests must not overlap. Initial page loads (empty thread) must still run
            // if a previous peer's fetch or a scroll load left isLoadingPrevious true, otherwise
            // initialLoad clears chatItems and loadPrevious returns without fetching (empty UI).
            if (this.isLoadingPrevious && this.oldestMessageId != null) {
                return;
            }
            if (!this.hasMorePrevious && this.chatItems.length > 0) {
                return;
            }

            // Pin the peer hash for this request: a peer switch mid-flight
            // must not read the new peer's composer or stash under its hash.
            const peerHash = this.selectedPeer?.destination_hash;
            if (!peerHash) {
                return;
            }

            this.loadPreviousInFlight += 1;
            this.isLoadingPrevious = true;

            try {
                const seq = ++this.lxmfMessagesRequestSequence;

                const pageSize = CONVERSATION_MESSAGES_PAGE_SIZE;
                // First page may have been warmed by a sidebar hover/focus prefetch.
                const prefetched = this.oldestMessageId == null ? takeConversationPrefetch(peerHash) : null;
                let response = prefetched ? await prefetched : null;
                const paintedFromCache = Boolean(prefetched && response);
                if (!response) {
                    response = await lxmfMessagesApi.getConversation(peerHash, {
                        params: {
                            count: pageSize,
                            order: "desc",
                            after_id: this.oldestMessageId,
                        },
                    });
                }

                if (seq !== this.lxmfMessagesRequestSequence) {
                    return;
                }

                // Keep the newest page warm so re-opening this peer paints
                // instantly. Live resync merges anything newer afterwards.
                // Cached pages are not restashed here: that would renew the
                // stale TTL. softResyncOpenConversation stashes the fresh page.
                if (this.oldestMessageId == null && !paintedFromCache) {
                    stashConversationFirstPage(peerHash, response.data);
                }
                if (paintedFromCache) {
                    this._paintedFirstPageFromCache = true;
                }

                const chatItems = [];
                const rawList = response.data?.lxmf_messages;
                const lxmfMessages = mergeLxmfReactionRowsIntoMessages(
                    Array.isArray(rawList) ? rawList : [],
                    this.chatItems.map((c) => c?.lxmf_message)
                );
                const myHash = (this.myLxmfAddressHash || "").toLowerCase();
                for (const lxmfMessage of lxmfMessages) {
                    const src = (lxmfMessage.source_hash || "").toLowerCase();
                    chatItems.push({
                        type: "lxmf_message",
                        is_outbound: myHash !== "" && myHash === src,
                        lxmf_message: lxmfMessage,
                    });
                }

                const scrollEl = this.$refs.messagesScroll;
                const paging = this.chatItems.length > 0;
                const needsAnchor = scrollEl && paging && this.oldestMessageId != null;

                if (needsAnchor) {
                    scrollEl.style.overflowY = "hidden";
                }

                const prevScrollHeight = scrollEl ? scrollEl.scrollHeight : 0;
                const prevScrollTop = scrollEl ? scrollEl.scrollTop : 0;

                const seenHashes = new Set(
                    this.chatItems.map((c) => c.lxmf_message?.hash).filter((h) => h != null && h !== "")
                );
                const toPrepend = [];
                for (const chatItem of chatItems) {
                    const h = chatItem.lxmf_message?.hash;
                    if (h && seenHashes.has(h)) {
                        continue;
                    }
                    if (h) {
                        seenHashes.add(h);
                    }
                    toPrepend.push(chatItem);
                }

                if (toPrepend.length > 0) {
                    toPrepend.reverse();
                    const prevPeerItems = this.selectedPeerChatItems.slice();
                    this.chatItems = toPrepend.concat(this.chatItems);
                    const allPeerItems = this.selectedPeerChatItems;
                    const newPeerItems = allPeerItems.slice(0, allPeerItems.length - prevPeerItems.length);
                    if (this.displayGroupsNewestFirst !== null && prevPeerItems.length > 0) {
                        this.displayGroupsNewestFirst = prependDisplayGroupsNewestFirst(
                            this.displayGroupsNewestFirst,
                            newPeerItems,
                            (item) => this.canMergeImageIntoImageStrip(item)
                        );
                        this.displayGroupsCachePeerItemCount = allPeerItems.length;
                        this.displayGroupsCacheSignature = this._displayGroupsCacheSignature(allPeerItems);
                    } else {
                        this._rebuildDisplayGroupsCache();
                    }
                }

                if (paging && toPrepend.length > 0) {
                    await this.hydrateBubbleTranslationsFromCache(toPrepend);
                }

                if (needsAnchor) {
                    this.$nextTick(() => {
                        const newScrollHeight = scrollEl.scrollHeight;
                        const delta = newScrollHeight - prevScrollHeight;
                        scrollEl.scrollTop = prevScrollTop + delta;
                        scrollEl.style.overflowY = "";
                        this._trimChatWindowTail();
                    });
                } else {
                    this.$nextTick(() => this._trimChatWindowTail());
                }

                if (chatItems.length < pageSize) {
                    this.hasMorePrevious = false;
                } else if (toPrepend.length === 0 && chatItems.length > 0) {
                    // API returned a full page but every row was already in the UI (hash dedupe).
                    // Continuing would repeat the same request forever.
                    this.hasMorePrevious = false;
                }

                this.autoLoadAudioAttachments(toPrepend);
            } catch {
                this.hasMorePrevious = false;
            } finally {
                this.loadPreviousInFlight = Math.max(0, this.loadPreviousInFlight - 1);
                this.isLoadingPrevious = this.loadPreviousInFlight > 0;
            }
        },
        // Live/optimistic append path. Keeps the window bounded for busy
        // threads: oldest loaded entries drop past the cap and are refetched
        // by loadPrevious. Scroll is re-anchored for readers in history.
        _pushChatItem(chatItem) {
            this.chatItems.push(chatItem);
            if (this.chatItems.length <= MAX_CHAT_ITEMS || this._chatHeadTrimQueued) {
                return;
            }
            this._chatHeadTrimQueued = true;
            const scrollEl = this.$refs.messagesScroll;
            const trimNow = () => {
                this._chatHeadTrimQueued = false;
                // Compute the drop live: pushes landing in the same tick must
                // not each schedule a splice against a stale length, or a
                // burst removes far more than the overflow.
                const drop = this.chatItems.length - MAX_CHAT_ITEMS;
                if (drop <= 0) {
                    return;
                }
                if (!scrollEl) {
                    this.chatItems.splice(0, drop);
                    this._invalidateDisplayGroupsCache();
                    return;
                }
                const prevScrollHeight = scrollEl.scrollHeight;
                const prevScrollTop = scrollEl.scrollTop;
                this.chatItems.splice(0, drop);
                this._invalidateDisplayGroupsCache();
                this.$nextTick(() => {
                    scrollEl.scrollTop = Math.max(0, prevScrollTop - (prevScrollHeight - scrollEl.scrollHeight));
                });
            };
            if (!scrollEl) {
                trimNow();
                return;
            }
            this.$nextTick(trimNow);
        },
        // Keeps the loaded window bounded during deep scroll-back. Dropped tail
        // items are below the viewport, so scrollTop is unaffected. The next
        // near-bottom scroll reloads the latest page via initialLoad.
        _trimChatWindowTail() {
            if (this.chatItems.length <= MAX_CHAT_ITEMS) {
                return;
            }
            this.chatItems.splice(MAX_CHAT_ITEMS);
            this.chatWindowTailTrimmed = true;
            this._invalidateDisplayGroupsCache();
        },
        getParsedItems(chatItem) {
            const content = chatItem.lxmf_message.content;
            if (!content) return null;

            const items = {
                contact: null,
                paperMessage: null,
                mapLink: null,
            };

            // Parse contact: Contact: ivan <ca314c30b27eacec5f6ca6ac504e94c9> [LXMF: ...] [LXST: ...]
            const contactMatch = content.match(
                // eslint-disable-next-line security/detect-unsafe-regex -- bounded pattern, single-line contact header
                /^Contact:\s+(.+?)\s+<([a-fA-F0-9]{32})>(?:\s+\[LXMF:\s+([a-fA-F0-9]{32})\])?(?:\s+\[LXST:\s+([a-fA-F0-9]{32})\])?(?:\s+\[ICON:\s*([a-zA-Z0-9_-]+)(?:;(#?[0-9a-fA-F]{3,8}))?(?:;(#?[0-9a-fA-F]{3,8}))?\])?/i
            );
            if (contactMatch) {
                const contactHash = contactMatch[2];
                const lxmfAddress = contactMatch[3];
                const lxstAddress = contactMatch[4];
                const embeddedIcon = contactMatch[5]
                    ? {
                          icon_name: contactMatch[5],
                          foreground_colour: contactMatch[6] || "",
                          background_colour: contactMatch[7] || "",
                      }
                    : null;

                // try to find enriched info from existing conversations/peers
                const existing = this.conversations.find(
                    (c) =>
                        c.destination_hash === contactHash ||
                        c.destination_hash === lxmfAddress ||
                        c.destination_hash === lxstAddress
                );

                items.contact = {
                    name: contactMatch[1],
                    hash: contactHash,
                    lxmf_address: lxmfAddress,
                    lxst_address: lxstAddress,
                    custom_image: existing?.contact_image,
                    lxmf_user_icon: existing?.lxmf_user_icon || embeddedIcon,
                };
                // if the message is only the contact payload, hide the raw text
                // so it does not render above the contact card.
                if (content.trim() === contactMatch[0].trim()) {
                    items.isOnlyContact = true;
                }
            }

            // Parse paper message link
            const paperMatch = content.match(/(lxm|lxmf):\/\/[a-zA-Z0-9+/=._-]+/i);
            if (paperMatch) {
                items.paperMessage = paperMatch[0];
                // if content is only the paper message, or it already contains the detected text,
                // we'll hide the raw content div to avoid double rendering.
                const trimmedContent = content.trim();
                if (trimmedContent === items.paperMessage || trimmedContent.includes("Paper Message detected")) {
                    items.isOnlyPaperMessage = true;
                }
            }

            const mapUri = findMapUriInContent(content);
            if (mapUri && !items.paperMessage) {
                const parsed = parseMeshchatMapUri(mapUri);
                if (parsed) {
                    const kind = mapLinkKindFromMessage(content, parsed);
                    let t = content.trim().replace(mapUri, "").trim();
                    t = t
                        .replace(/^MeshChatX\s+map\s+ping:\s*/i, "")
                        .replace(/^MeshChatX\s+map:\s*/i, "")
                        .trim();
                    items.mapLink = { uri: mapUri, parsed, kind };
                    if (t === "") {
                        items.isOnlyMapLink = true;
                    }
                }
            }

            const relayUri = findRelayUriInContent(content);
            if (relayUri && !items.paperMessage && !items.mapLink) {
                const parsed = parseRelayUri(relayUri);
                if (parsed) {
                    let t = content.trim().replace(relayUri, "").trim();
                    t = t
                        .replace(/^MeshChatX\s+relay\s+room:\s*/i, "")
                        .replace(/^MeshChatX\s+relay:\s*/i, "")
                        .trim();
                    items.relayLink = { uri: relayUri, parsed };
                    if (t === "") {
                        items.isOnlyRelayLink = true;
                    }
                }
            }

            return items;
        },
        async addContact(name, hash, lxmf_address = null, lxst_address = null, icon = null) {
            try {
                // Check if contact already exists
                const checkResponse = await window.api.get(apiPath(`/telephone/contacts/check/${hash}`));
                if (checkResponse.data?.id) {
                    ToastUtils.info(`${name} is already in your contacts`);
                    return;
                }

                await window.api.post(apiPath("/telephone/contacts"), {
                    name: name,
                    remote_identity_hash: hash,
                    lxmf_address: lxmf_address,
                    lxst_address: lxst_address,
                    icon: icon,
                });
                ToastUtils.success(`Added ${name} to contacts`);
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("messages.failed_add_contact"));
            }
        },
        async generatePaperMessageFromComposition() {
            if (!this.canGeneratePaperMessage) return;

            this.isGeneratingPaperMessage = true;
            const sent = WebSocketConnection.send(
                JSON.stringify({
                    type: "lxm.generate_paper_uri",
                    destination_hash: this.selectedPeer.destination_hash,
                    content: this.newMessageText,
                })
            );
            if (!sent) {
                this.isGeneratingPaperMessage = false;
                ToastUtils.error(this.$t("messages.failed_generate_paper_uri"));
                return;
            }
            // The backend sends no result for invalid requests, so do not
            // leave the flag set forever if the reply never arrives.
            clearTimeout(this.paperGenerateTimeout);
            this.paperGenerateTimeout = setTimeout(() => {
                this.isGeneratingPaperMessage = false;
            }, 30000);
        },
        async onAnnounceEvent(json) {
            // update stamp info and signal metrics if an announce is received from the selected peer
            if (json.announce.destination_hash === this.selectedPeer?.destination_hash) {
                await this.refreshPeerPath({ warm: true });
                await this.getPeerLxmfStampInfo();
                await this.getPeerSignalMetrics();
            }
        },
        async onWebsocketReconnected() {
            if (!this.selectedPeer?.destination_hash) {
                return;
            }
            await this.softResyncOpenConversation();
            await this.refreshPeerPath({ warm: false });
            await this.getPeerSignalMetrics();
            await this.getPeerLxmfStampInfo();
        },
        async softResyncOpenConversation() {
            const peerHash = this.selectedPeer?.destination_hash;
            if (!peerHash) {
                return;
            }
            try {
                const seq = ++this.lxmfMessagesRequestSequence;
                const pageSize = CONVERSATION_MESSAGES_PAGE_SIZE;
                const response = await lxmfMessagesApi.getConversation(peerHash, {
                    params: {
                        count: pageSize,
                        order: "desc",
                    },
                });
                if (seq !== this.lxmfMessagesRequestSequence) {
                    return;
                }
                if (!this._hexEqual(this.selectedPeer?.destination_hash, peerHash)) {
                    return;
                }
                // Refresh the warm-start stash so the next open paints the
                // page we just merged rather than an older snapshot.
                stashConversationFirstPage(peerHash, response.data);
                const rawList = response.data?.lxmf_messages;
                const lxmfMessages = mergeLxmfReactionRowsIntoMessages(
                    Array.isArray(rawList) ? rawList : [],
                    this.chatItems.map((c) => c?.lxmf_message)
                );
                const myHash = (this.myLxmfAddressHash || "").toLowerCase();
                let added = false;
                // API returns newest-first. Apply oldest-first so append order stays chronological.
                for (let i = lxmfMessages.length - 1; i >= 0; i--) {
                    const lxmfMessage = lxmfMessages[i];
                    if (!lxmfMessage?.hash) {
                        continue;
                    }
                    if (lxmfMessage.is_reaction && lxmfMessage.reaction_to) {
                        this.applyIncomingReaction(lxmfMessage);
                        continue;
                    }
                    if (this.isLxmfMessageInUi(lxmfMessage.hash)) {
                        this.onLxmfMessageUpdated(lxmfMessage);
                        continue;
                    }
                    const src = (lxmfMessage.source_hash || "").toLowerCase();
                    const isOutbound = myHash !== "" && myHash === src;
                    if (isOutbound) {
                        this.onLxmfMessageCreated(lxmfMessage);
                    } else {
                        this.onLxmfMessageReceived(lxmfMessage);
                    }
                    added = true;
                }
                this.reconcileOutboundPendingPlaceholders();
                if (added && this.autoScrollOnNewMessage) {
                    this.scrollMessagesToBottom();
                }
            } catch {
                // REST resync is best-effort. Next delivery/WS event will catch up.
            }
        },
        async onLxmfDeliveryEvent(json) {
            this.onLxmfMessageReceived(json.lxmf_message);
            await this.refreshPeerPath({ warm: false });
            await this.getPeerSignalMetrics();
        },
        async onLxmfMessageCreatedEvent(json) {
            this.onLxmfMessageCreated(json.lxmf_message);
            await this.refreshPeerPath({ warm: false });
        },
        onLxmfMessageStateUpdatedEvent(json) {
            this.onLxmfMessageUpdated(json.lxmf_message);
        },
        onLxmfMessageDeletedEvent(json) {
            this.onLxmfMessageDeleted(json.hash);
        },
        onGeneratePaperUriResultEvent(json) {
            this.isGeneratingPaperMessage = false;
            clearTimeout(this.paperGenerateTimeout);
            if (json.status === "success") {
                this.generatedPaperMessageUri = json.uri;
                this.isPaperMessageResultModalOpen = true;
            } else {
                ToastUtils.error(json.message);
            }
        },
        openLXMFAddress() {
            GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE);
        },
        onComposeNewMessageEvent(destinationHash) {
            if (!this.selectedPeer && !destinationHash) {
                this.$nextTick(() => {
                    const composeInput = document.getElementById("compose-input");
                    if (composeInput) {
                        composeInput.focus();
                    }
                });
            }
        },
        async onComposeSubmit() {
            if (!this.composeAddress || this.composeAddress.trim() === "") {
                return;
            }
            let destinationHash = this.composeAddress.trim();
            this.composeAddress = "";
            await this.handleComposeAddress(destinationHash);
        },
        onComposeEnterPressed() {
            if (
                this.selectedComposeSuggestionIndex >= 0 &&
                this.selectedComposeSuggestionIndex < this.composeSuggestions.length
            ) {
                const suggestion = this.composeSuggestions[this.selectedComposeSuggestionIndex];
                this.selectComposeSuggestion(suggestion);
            } else {
                this.onComposeSubmit();
            }
        },
        handleComposeInputUp() {
            if (this.composeSuggestions.length > 0) {
                if (this.selectedComposeSuggestionIndex > 0) {
                    this.selectedComposeSuggestionIndex--;
                } else {
                    this.selectedComposeSuggestionIndex = this.composeSuggestions.length - 1;
                }
            }
        },
        handleComposeInputDown() {
            if (this.composeSuggestions.length > 0) {
                if (this.selectedComposeSuggestionIndex < this.composeSuggestions.length - 1) {
                    this.selectedComposeSuggestionIndex++;
                } else {
                    this.selectedComposeSuggestionIndex = 0;
                }
            }
        },
        selectComposeSuggestion(suggestion) {
            this.composeAddress = suggestion.hash;
            this.isComposeInputFocused = false;
            this.selectedComposeSuggestionIndex = -1;
            this.onComposeSubmit();
        },
        onComposeInputBlur() {
            // Delay blur to allow mousedown on suggestions
            setTimeout(() => {
                this.isComposeInputFocused = false;
                this.selectedComposeSuggestionIndex = -1;
            }, 200);
        },
        async handleComposeAddress(destinationHash) {
            destinationHash = Utils.normalizeMeshchatHashHex(destinationHash);
            if (destinationHash.length !== 32) {
                DialogUtils.alert(this.$t("common.invalid_address"));
                return;
            }
            GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE, destinationHash);
        },
        normalizeLxmfMessage(msg, isOutbound) {
            return normalizeLxmfMessageHelper(msg, isOutbound);
        },
        _hexEqual(a, b) {
            return (a || "").toLowerCase() === (b || "").toLowerCase();
        },
        onLxmfMessageReceived(lxmfMessage) {
            if (!this._hexEqual(lxmfMessage.source_hash, this.selectedPeer?.destination_hash)) {
                return;
            }

            if (lxmfMessage.is_reaction && lxmfMessage.reaction_to) {
                this.applyIncomingReaction(lxmfMessage);
                return;
            }

            // Delivery events and resync merges can repeat a message that is
            // already rendered. Pushing it again would duplicate the bubble.
            if (lxmfMessage.hash && this.isLxmfMessageInUi(lxmfMessage.hash)) {
                return;
            }

            const pushedItem = {
                type: "lxmf_message",
                is_outbound: false,
                lxmf_message: this.normalizeLxmfMessage(lxmfMessage, false),
            };
            this._pushChatItem(pushedItem);
            this._invalidateDisplayGroupsCache();
            this._maybeAutoTranslateIncoming(pushedItem);

            const conversation = this.findConversation(this.selectedPeer.destination_hash);
            const target = conversation || this.selectedPeer;
            if (target) {
                this._scheduleMarkSelectedPeerRead(target);
            }

            if (this.autoScrollOnNewMessage) {
                this.scrollMessagesToBottom();
            }

            this.autoLoadAudioAttachments();
        },
        _scheduleMarkSelectedPeerRead(target) {
            // Force mark even when local is_unread is still false. Delivery bumps the
            // nav badge from the server before the conversation list refreshes.
            // A resync merges messages in one synchronous pass, so queueing on a
            // microtask collapses the burst into a single POST.
            this._markReadTarget = target;
            if (this._markReadQueued) {
                return;
            }
            this._markReadQueued = true;
            void Promise.resolve().then(() => {
                this._markReadQueued = false;
                const pendingTarget = this._markReadTarget;
                this._markReadTarget = null;
                if (pendingTarget && !this._unmounted) {
                    this.markConversationAsRead(pendingTarget, { force: true });
                }
            });
        },
        onLxmfMessageCreated(lxmfMessage) {
            if (!this._hexEqual(lxmfMessage.destination_hash, this.selectedPeer?.destination_hash)) {
                return;
            }

            if (lxmfMessage?.is_reaction && lxmfMessage.reaction_to) {
                this.applyIncomingReaction(lxmfMessage);
                return;
            }

            this.removeAllPendingOutboundPlaceholdersForPeer(lxmfMessage.destination_hash, lxmfMessage);
            this.reconcileOutboundPendingPlaceholders(lxmfMessage);

            if (!this.isLxmfMessageInUi(lxmfMessage.hash)) {
                this._pushChatItem({
                    type: "lxmf_message",
                    lxmf_message: this.normalizeLxmfMessage(lxmfMessage, true),
                    is_outbound: true,
                });
                this._invalidateDisplayGroupsCache();
            }

            this.autoLoadAudioAttachments();
        },
        onLxmfMessageUpdated(lxmfMessage) {
            const lxmfMessageHash = lxmfMessage.hash;
            const chatItemIndex = this.chatItems.findIndex((chatItem) =>
                this._hexEqual(chatItem.lxmf_message?.hash, lxmfMessageHash)
            );
            if (chatItemIndex === -1) {
                return;
            }

            const chatItem = this.chatItems[chatItemIndex];
            const prev = chatItem.lxmf_message;
            const prevState = prev?.state;
            const merged = { ...prev, ...lxmfMessage };
            if (lxmfStateWouldRegress(prevState, merged.state)) {
                merged.state = prevState;
            }
            if (!Object.prototype.hasOwnProperty.call(lxmfMessage, "_pendingPathfinding")) {
                delete merged._pendingPathfinding;
            }
            this.chatItems[chatItemIndex] = {
                ...chatItem,
                lxmf_message: merged,
            };
            this._invalidateDisplayGroupsCache();

            if (merged.state === "failed" && prevState !== "failed" && !isOpportunisticDeferredDeliveryStatus(merged)) {
                const peerHash = merged.destination_hash || this.selectedPeer?.destination_hash;
                if (peerHash) {
                    this._maybeShowDeliveryHelptips(peerHash, "delivery_failed");
                }
            }
        },
        onLxmfMessageDeleted(hash) {
            if (hash) {
                this.chatItems = this.chatItems.filter((item) => {
                    return !this._hexEqual(item.lxmf_message?.hash, hash);
                });
                this._invalidateDisplayGroupsCache();
            }
        },
        applyPeerPathSnapshot(snapshot, hash) {
            if (!this._hexEqual(this.selectedPeer?.destination_hash, hash)) {
                return;
            }
            this.peerPathSnapshot = snapshot ?? normalizePathSnapshot(null);
        },
        async refreshPeerPath(options = {}) {
            const hash = options.hash ?? this.selectedPeer?.destination_hash;
            if (!hash) {
                return null;
            }

            const warm = options.warm === true;
            const seq = ++this.peerPathRequestSequence;
            this.peerPathLoading = true;

            try {
                let snapshot = await fetchPeerPathSnapshot(window.api, hash);
                if (seq !== this.peerPathRequestSequence) {
                    return null;
                }
                this.applyPeerPathSnapshot(snapshot, hash);

                if (warm) {
                    const { requested } = await warmPathIfNeeded(window.api, hash, snapshot);
                    if (requested) {
                        if (seq !== this.peerPathRequestSequence) {
                            return snapshot;
                        }
                        this.peerPathWarming = true;
                        snapshot = await fetchPeerPathSnapshot(window.api, hash);
                        if (seq === this.peerPathRequestSequence) {
                            this.applyPeerPathSnapshot(snapshot, hash);
                        }
                    }
                }

                return snapshot;
            } catch (e) {
                console.log(e);
                if (seq === this.peerPathRequestSequence) {
                    this.applyPeerPathSnapshot(null, hash);
                }
                return null;
            } finally {
                if (seq === this.peerPathRequestSequence) {
                    this.peerPathLoading = false;
                    this.peerPathWarming = false;
                }
            }
        },
        async getPeerPath() {
            await this.refreshPeerPath({ warm: false });
        },
        async getPeerLxmfStampInfo() {
            const peerHash = this.selectedPeer?.destination_hash;
            if (peerHash) {
                try {
                    // get lxmf stamp info
                    const response = await window.api.get(apiPath(`/destination/${peerHash}/lxmf-stamp-info`));
                    if (this.selectedPeer?.destination_hash !== peerHash) {
                        return;
                    }

                    // update ui
                    this.selectedPeerLxmfStampInfo = response.data.lxmf_stamp_info;
                } catch (e) {
                    console.log(e);
                    if (this.selectedPeer?.destination_hash !== peerHash) {
                        return;
                    }

                    // clear previous stamp info
                    this.selectedPeerLxmfStampInfo = null;
                }
            }
        },
        async getPeerSignalMetrics() {
            const peerHash = this.selectedPeer?.destination_hash;
            if (peerHash) {
                try {
                    // get signal metrics
                    const response = await window.api.get(apiPath(`/destination/${peerHash}/signal-metrics`));
                    if (this.selectedPeer?.destination_hash !== peerHash) {
                        return;
                    }

                    // update ui
                    this.selectedPeerSignalMetrics = response.data.signal_metrics;
                } catch (e) {
                    console.log(e);
                    if (this.selectedPeer?.destination_hash !== peerHash) {
                        return;
                    }

                    // clear previous signal metrics
                    this.selectedPeerSignalMetrics = null;
                }
            }
        },
        onDestinationPathClick(path) {
            const snapshot = this.peerPathSnapshot;
            const parts = [`${path.hops} ${path.hops === 1 ? "hop" : "hops"} away via ${path.next_hop_interface}`];
            if (snapshot?.path_stale) {
                parts.push(this.$t("messages.path_stale_hint"));
            }
            if (snapshot?.path_unresponsive) {
                parts.push(this.$t("messages.path_unresponsive_hint"));
            }
            DialogUtils.alert(parts.join("\n\n"));
        },
        onStampInfoClick(stampInfo) {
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
        },
        onSignalMetricsClick(signalMetrics) {
            DialogUtils.alert(
                [
                    `Signal Quality: ${signalMetrics.quality ?? "???"}%`,
                    `RSSI: ${signalMetrics.rssi ?? "???"}dBm`,
                    `SNR: ${signalMetrics.snr ?? "???"}dB`,
                ].join("\n")
            );
        },
        resetStaleConversationScrollSurface() {
            resetMessagesScrollSurface(this.$refs.messagesScroll ?? null);
        },

        clearFreshInboundFlowTimers() {
            for (const id of this._freshInboundFlowTimers) {
                clearTimeout(id);
            }
            this._freshInboundFlowTimers.clear();
        },

        disconnectOpenConversationScrollObserver() {
            if (this.openConversationScrollObserver) {
                try {
                    this.openConversationScrollObserver.disconnect();
                } catch {
                    /* ignore */
                }
                this.openConversationScrollObserver = null;
            }
            if (this._openConversationScrollPinTimer) {
                clearTimeout(this._openConversationScrollPinTimer);
                this._openConversationScrollPinTimer = null;
            }
            this.conversationOpenPinUntil = 0;
        },

        cancelPendingScrollToBottom() {
            this.scrollBottomGen += 1;
            this.disconnectOpenConversationScrollObserver();
        },

        _startOpenConversationScrollPin(gen, stale) {
            this.disconnectOpenConversationScrollObserver();
            if (!this.autoScrollOnNewMessage || stale()) {
                return;
            }
            const container = this.$refs.messagesScroll;
            const observed = container?.firstElementChild;
            if (!observed || typeof ResizeObserver === "undefined") {
                return;
            }
            this.conversationOpenPinUntil = Date.now() + OPEN_CONVERSATION_SCROLL_PIN_MS;
            const ro = new ResizeObserver(() => {
                if (stale() || Date.now() > this.conversationOpenPinUntil || !this.autoScrollOnNewMessage) {
                    this.disconnectOpenConversationScrollObserver();
                    return;
                }
                requestAnimationFrame(() => {
                    if (stale() || Date.now() > this.conversationOpenPinUntil || !this.autoScrollOnNewMessage) {
                        return;
                    }
                    const c = this.$refs.messagesScroll;
                    if (!c) {
                        return;
                    }
                    try {
                        if (this.useVirtualMessageList && this.$refs.messageListVirtual) {
                            this.$refs.messageListVirtual.scrollToBottom();
                        }
                        scrollContainerToBottom(c);
                    } catch (e) {
                        console.error(e);
                    }
                });
            });
            this.openConversationScrollObserver = ro;
            ro.observe(observed);
            this._openConversationScrollPinTimer = setTimeout(() => {
                this.disconnectOpenConversationScrollObserver();
            }, OPEN_CONVERSATION_SCROLL_PIN_MS + 80);
        },

        scrollMessagesToBottom: function (options) {
            const pinAfter = options && options.pinAfter === true;
            // Explicit bottom requests (open settle, send, FAB) re-enable follow mode.
            this.autoScrollOnNewMessage = true;
            this.scrollBottomGen += 1;
            const gen = this.scrollBottomGen;
            const stale = () => gen !== this.scrollBottomGen;
            const userLeftBottom = () => !this.autoScrollOnNewMessage;

            const pump = () => {
                if (stale() || userLeftBottom()) {
                    return;
                }
                const container = this.$refs.messagesScroll;
                if (!container) {
                    return;
                }
                try {
                    if (this.useVirtualMessageList && this.$refs.messageListVirtual) {
                        this.$refs.messageListVirtual.scrollToBottom();
                    }
                    scrollContainerToBottom(container);
                } catch (e) {
                    console.error(e);
                }
            };

            this.$nextTick(() => {
                if (stale() || userLeftBottom()) {
                    this.messagesViewportReady = true;
                    return;
                }
                this.$nextTick(() => {
                    if (stale() || userLeftBottom()) {
                        this.messagesViewportReady = true;
                        return;
                    }
                    const container = this.$refs.messagesScroll;
                    if (!container) {
                        this.messagesViewportReady = true;
                        return;
                    }
                    const hasItems = this.selectedPeerChatItems.length > 0;
                    if (!hasItems) {
                        pump();
                        requestAnimationFrame(() => {
                            if (stale() || userLeftBottom()) {
                                this.messagesViewportReady = true;
                                return;
                            }
                            this.messagesViewportReady = true;
                            if (pinAfter) {
                                this._startOpenConversationScrollPin(gen, stale);
                            }
                        });
                        return;
                    }

                    let passes = 0;
                    const settle = () => {
                        if (stale() || userLeftBottom()) {
                            this.messagesViewportReady = true;
                            return;
                        }
                        pump();
                        passes++;
                        const trustNear = canTrustScrollNearBottomHeuristic(container);
                        if ((trustNear && isNearBottom(container)) || passes >= SCROLL_SETTLE_MAX_PASSES) {
                            this.messagesViewportReady = true;
                            if (pinAfter && !userLeftBottom() && !stale()) {
                                this._startOpenConversationScrollPin(gen, stale);
                            }
                        } else {
                            requestAnimationFrame(settle);
                        }
                    };
                    pump();
                    requestAnimationFrame(settle);
                });
            });
        },

        isLxmfMessageInUi: function (hash) {
            return this.chatItems.findIndex((chatItem) => this._hexEqual(chatItem.lxmf_message?.hash, hash)) !== -1;
        },
        async getCustomDisplayName() {
            const peerHash = this.selectedPeer?.destination_hash;
            if (peerHash) {
                try {
                    // get custom display name
                    const response = await window.api.get(apiPath(`/destination/${peerHash}/custom-display-name`));
                    if (this.selectedPeer?.destination_hash !== peerHash) {
                        return;
                    }

                    // update ui
                    this.$emit("update:selectedPeer", {
                        ...this.selectedPeer,
                        custom_display_name: response.data.custom_display_name,
                    });
                } catch (error) {
                    console.log(error);
                }
            }
        },
        async updateCustomDisplayName() {
            if (!this.selectedPeer) {
                return;
            }

            const displayName = await DialogUtils.prompt(this.$t("messages.enter_display_name"));
            if (displayName == null) {
                return;
            }

            try {
                await window.api.post(
                    apiPath(`/destination/${this.selectedPeer.destination_hash}/custom-display-name/update`),
                    {
                        display_name: displayName,
                    }
                );

                if (displayName.length > 0) {
                    try {
                        const checkResp = await window.api.get(
                            apiPath(`/telephone/contacts/check/${this.selectedPeer.destination_hash}`)
                        );
                        const contactId = checkResp.data?.contact?.id;
                        if (contactId) {
                            await window.api.patch(apiPath(`/telephone/contacts/${contactId}`), { name: displayName });
                        }
                    } catch {
                        // non-critical
                    }
                }

                await this.getCustomDisplayName();
                this.$emit("reload-conversations");
            } catch (error) {
                console.log(error);
                DialogUtils.alert(this.$t("messages.failed_update_display_name"));
            }
        },
        onConversationDeleted() {
            this.$emit("reload-conversations");
            this.$emit("close");
        },
        async onBanishHeaderClick() {
            if (!this.selectedPeer) return;
            if (!(await DialogUtils.confirm(this.$t("messages.banish_confirm")))) {
                return;
            }
            try {
                await window.api.post(apiPath("/blocked-destinations"), {
                    destination_hash: this.selectedPeer.destination_hash,
                });
                GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
                DialogUtils.alert(this.$t("messages.user_banished"));
            } catch (e) {
                DialogUtils.alert(this.$t("messages.failed_banish_user"));
                console.error(e);
            }
        },
        async liftBanishmentFromMessageMenu() {
            if (!this.selectedPeer?.destination_hash) {
                this.messageContextMenu.show = false;
                return;
            }
            try {
                await window.api.delete(apiPath(`/blocked-destinations/${this.selectedPeer.destination_hash}`));
                GlobalEmitter.emit(EMITTER_EVENTS.BLOCK_STATUS_CHANGED);
                DialogUtils.alert(this.$t("banishment.banishment_lifted"));
            } catch (e) {
                DialogUtils.alert(this.$t("banishment.failed_lift_banishment"));
                console.error(e);
            }
            this.messageContextMenu.show = false;
        },
        onChatItemClick: function (chatItem) {
            if (!chatItem.is_actions_expanded) {
                chatItem.is_actions_expanded = true;
            } else {
                chatItem.is_actions_expanded = false;
            }
        },
        onOutboundImageClick(chatItem) {
            if (this.canCancelOutboundSend(chatItem)) {
                this.onChatItemClick(chatItem);
                return;
            }
            const src = this.pendingOutboundImageSrc(chatItem);
            if (src) {
                this.openImage(src, null, [chatItem]);
            }
        },
        copyableMessagePlainText(chatItem) {
            const raw = chatItem?.lxmf_message?.content;
            if (typeof raw !== "string") {
                return "";
            }
            const t = raw.trim();
            return t.length > 0 ? t : "";
        },
        async copyMessageFromContextMenu(chatItem) {
            const text = this.copyableMessagePlainText(chatItem);
            if (!text) {
                return;
            }
            const ok = await copyTextToClipboard(text);
            if (ok) {
                ToastUtils.success(this.$t("messages.message_copied"));
                this.messageContextMenu.show = false;
            } else {
                ToastUtils.error(this.$t("messages.clipboard_write_unavailable"));
            }
        },
        isMessageBodyTooLargeForDisplay(chatItem) {
            return isStringTooLargeForInlineDisplay(chatItem?.lxmf_message?.content);
        },
        messageBodyCharCount(chatItem) {
            const c = chatItem?.lxmf_message?.content;
            return typeof c === "string" ? c.length : 0;
        },
        async copyOversizedMessageBody(chatItem) {
            const text = this.copyableMessagePlainText(chatItem);
            if (!text) {
                return;
            }
            const ok = await copyTextToClipboard(text);
            if (ok) {
                ToastUtils.success(this.$t("messages.oversized_body_copied"));
            } else {
                ToastUtils.error(this.$t("messages.clipboard_write_unavailable"));
            }
        },
        async copyRawMessageModalContent() {
            const c = this.rawMessageData?.content;
            if (typeof c !== "string" || c.length === 0) {
                return;
            }
            const ok = await copyTextToClipboard(c);
            if (ok) {
                ToastUtils.success(this.$t("messages.oversized_body_copied"));
            } else {
                ToastUtils.error(this.$t("messages.clipboard_write_unavailable"));
            }
        },
        replyToMessage(chatItem) {
            this.replyingTo = chatItem;
            this.messageContextMenu.show = false;
            chatItem.is_actions_expanded = false;
            // focus the input
            this.$nextTick(() => {
                const textarea = this.$refs["message-input"];
                if (textarea) {
                    textarea.focus();
                }
            });
        },
        cancelReply() {
            this.replyingTo = null;
        },
        scrollToMessage(hash) {
            const index = this.chatItems.findIndex((item) => item.lxmf_message?.hash === hash);
            if (index === -1) {
                DialogUtils.alert(this.$t("messages.message_not_found_in_cache"));
                return;
            }
            const el = document.getElementById(`message-${hash}`);
            if (el) {
                el.scrollIntoView({ behavior: "smooth", block: "center" });
                el.classList.add("ring-2", "ring-sem-focus", "ring-offset-2");
                setTimeout(() => {
                    el.classList.remove("ring-2", "ring-sem-focus", "ring-offset-2");
                }, 2000);
                return;
            }
            if (this.useVirtualMessageList && this.$refs.messageListVirtual) {
                this.$refs.messageListVirtual.scrollToMessageHash(hash);
                this.$nextTick(() => {
                    requestAnimationFrame(() => {
                        const el2 = document.getElementById(`message-${hash}`);
                        if (el2) {
                            el2.classList.add("ring-2", "ring-sem-focus", "ring-offset-2");
                            setTimeout(() => {
                                el2.classList.remove("ring-2", "ring-sem-focus", "ring-offset-2");
                            }, 2000);
                        }
                    });
                });
                return;
            }
            DialogUtils.alert(this.$t("messages.message_not_found_in_cache"));
        },
        getRepliedMessage(hash) {
            const item = this.chatItems.find((i) => i.lxmf_message?.hash === hash);
            return item ? item.lxmf_message : null;
        },
        reactionReactorLabel(senderHex) {
            try {
                if (senderHex == null || senderHex === "") {
                    return "";
                }
                const hex = String(senderHex).toLowerCase();
                if (this.myLxmfAddressHash && hex === String(this.myLxmfAddressHash).toLowerCase()) {
                    return this.$t("messages.reaction_you");
                }
                if (
                    this.selectedPeer?.destination_hash &&
                    hex === String(this.selectedPeer.destination_hash).toLowerCase()
                ) {
                    return (
                        this.selectedPeer.custom_display_name ??
                        this.selectedPeer.display_name ??
                        this.formatDestinationHash(hex)
                    );
                }
                const conv = (this.conversations || []).find(
                    (c) => c?.destination_hash && String(c.destination_hash).toLowerCase() === hex
                );
                if (conv) {
                    return conv.custom_display_name ?? conv.display_name ?? this.formatDestinationHash(hex);
                }
                return this.formatDestinationHash(hex);
            } catch (e) {
                console.error(e);
                return "";
            }
        },
        applyIncomingReaction(lxmfMessage) {
            try {
                if (!lxmfMessage || typeof lxmfMessage !== "object") {
                    return;
                }
                const reactionTo = lxmfMessage.reaction_to;
                if (!reactionTo) {
                    return;
                }
                const target = this.chatItems.find((i) => this._hexEqual(i?.lxmf_message?.hash, reactionTo));
                if (!target?.lxmf_message) {
                    return;
                }
                if (!Array.isArray(target.lxmf_message.reactions)) {
                    target.lxmf_message.reactions = [];
                }
                const sender = String(lxmfMessage.reaction_sender || lxmfMessage.source_hash || "");
                const emoji = typeof lxmfMessage.reaction_emoji === "string" ? lxmfMessage.reaction_emoji : "";
                if (!emoji) {
                    return;
                }
                const senderKey = sender.toLowerCase();
                const dup = target.lxmf_message.reactions.some(
                    (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
                );
                if (dup) {
                    const existing = target.lxmf_message.reactions.find(
                        (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
                    );
                    if (existing && !existing.reactionHash && lxmfMessage.hash) {
                        existing.reactionHash = lxmfMessage.hash;
                    }
                    return;
                }
                target.lxmf_message.reactions.push({
                    emoji,
                    sender,
                    reactionHash: lxmfMessage.hash || null,
                });
            } catch (e) {
                console.error(e);
            }
        },
        openReactionPicker(chatItem) {
            if (!chatItem?.lxmf_message?.hash) {
                return;
            }
            this._cleanupReactionPickerDrag();
            this.reactionPickerPos = null;
            this.reactionPickerChatItem = chatItem;
        },
        closeReactionPicker() {
            this._cleanupReactionPickerDrag();
            this.reactionPickerChatItem = null;
            this.reactionPickerPos = null;
            this.reactionDragState = null;
        },
        _cleanupReactionPickerDrag() {
            if (typeof this.reactionDragCleanup === "function") {
                try {
                    this.reactionDragCleanup();
                } catch (e) {
                    console.error(e);
                }
            }
            this.reactionDragCleanup = null;
            this.reactionDragState = null;
        },
        onReactionPickerDragStart(e) {
            try {
                const evt = e?.touches?.[0] || e?.changedTouches?.[0] || e;
                const panel = this.$refs.reactionPickerPanel;
                if (!evt || !panel || typeof panel.getBoundingClientRect !== "function") {
                    return;
                }
                if (typeof evt.clientX !== "number" || typeof evt.clientY !== "number") {
                    return;
                }
                this._cleanupReactionPickerDrag();
                const rect = panel.getBoundingClientRect();
                const dragState = {
                    startX: evt.clientX,
                    startY: evt.clientY,
                    originX: rect.left,
                    originY: rect.top,
                };
                this.reactionDragState = dragState;
                const onMove = (me) => {
                    try {
                        if (!this.reactionDragState) {
                            return;
                        }
                        const mv = me?.touches?.[0] || me?.changedTouches?.[0] || me;
                        if (!mv || typeof mv.clientX !== "number" || typeof mv.clientY !== "number") {
                            return;
                        }
                        const dx = mv.clientX - this.reactionDragState.startX;
                        const dy = mv.clientY - this.reactionDragState.startY;
                        const panelEl = this.$refs.reactionPickerPanel;
                        if (!panelEl || typeof panelEl.getBoundingClientRect !== "function") {
                            return;
                        }
                        const pr = panelEl.getBoundingClientRect();
                        const nx = this.reactionDragState.originX + dx;
                        const ny = this.reactionDragState.originY + dy;
                        const { left, top } = clampFloatingToViewport(nx, ny, pr.width, pr.height);
                        this.reactionPickerPos = { x: left, y: top };
                        if (me?.cancelable && typeof me.preventDefault === "function") {
                            me.preventDefault();
                        }
                    } catch (moveErr) {
                        console.error(moveErr);
                    }
                };
                const onUp = () => {
                    this._cleanupReactionPickerDrag();
                };
                document.addEventListener("mousemove", onMove);
                document.addEventListener("mouseup", onUp);
                document.addEventListener("touchmove", onMove, { passive: false });
                document.addEventListener("touchend", onUp);
                document.addEventListener("touchcancel", onUp);
                this.reactionDragCleanup = () => {
                    document.removeEventListener("mousemove", onMove);
                    document.removeEventListener("mouseup", onUp);
                    document.removeEventListener("touchmove", onMove);
                    document.removeEventListener("touchend", onUp);
                    document.removeEventListener("touchcancel", onUp);
                    this.reactionDragState = null;
                    this.reactionDragCleanup = null;
                };
            } catch (e) {
                console.error(e);
                this._cleanupReactionPickerDrag();
            }
        },
        onReactionPickerEmojiClick(event) {
            try {
                const emoji = event?.detail?.unicode;
                if (!emoji || typeof emoji !== "string" || !this.reactionPickerChatItem) {
                    return;
                }
                const chatItem = this.reactionPickerChatItem;
                this.closeReactionPicker();
                void this.sendReactionEmojiFromMenu(chatItem, emoji);
            } catch (e) {
                console.error(e);
                this.closeReactionPicker();
            }
        },
        async sendReactionEmojiFromMenu(chatItem, emoji) {
            try {
                this.messageContextMenu.show = false;
                this.closeReactionPicker();
                if (!chatItem?.lxmf_message || typeof emoji !== "string" || !emoji) {
                    return;
                }
                const hash = chatItem.lxmf_message.hash;
                const destinationHash = this.selectedPeer?.destination_hash;
                if (!hash || !destinationHash) {
                    return;
                }
                const flightKey = `${String(hash).toLowerCase()}:${emoji}`;
                if (this.reactionSendInFlight === flightKey) {
                    return;
                }
                this.reactionSendInFlight = flightKey;
                try {
                    const response = await window.api.post(apiPath("/lxmf-messages/reactions"), {
                        destination_hash: destinationHash,
                        target_message_hash: hash,
                        emoji,
                    });
                    const sender = this.myLxmfAddressHash || "";
                    if (!Array.isArray(chatItem.lxmf_message.reactions)) {
                        chatItem.lxmf_message.reactions = [];
                    }
                    const senderKey = String(sender).toLowerCase();
                    const existing = chatItem.lxmf_message.reactions.find(
                        (r) => String(r?.sender || "").toLowerCase() === senderKey && r?.emoji === emoji
                    );
                    const reactionHash = response?.data?.lxmf_message?.hash || null;
                    if (existing) {
                        if (!existing.reactionHash && reactionHash) {
                            existing.reactionHash = reactionHash;
                        }
                    } else {
                        chatItem.lxmf_message.reactions.push({
                            emoji,
                            sender,
                            reactionHash,
                        });
                    }
                    if (response?.data?.lxmf_message?.is_reaction) {
                        this.applyIncomingReaction(response.data.lxmf_message);
                    }
                } finally {
                    if (this.reactionSendInFlight === flightKey) {
                        this.reactionSendInFlight = null;
                    }
                }
            } catch (e) {
                console.error(e);
                try {
                    ToastUtils.error(this.$t("messages.reaction_send_failed"));
                } catch (toastErr) {
                    console.error(toastErr);
                }
            }
        },
        onMessageContextMenu(event, chatItem, openedFromBubble = false) {
            // Long-press text selection on Android fires contextmenu after the
            // word is highlighted. Do not steal Copy for the app message menu.
            if (event && !shouldOpenCustomContextMenu(event)) {
                return;
            }
            if (event && typeof event.preventDefault === "function") {
                event.preventDefault();
            }
            if (event && typeof event.stopPropagation === "function") {
                event.stopPropagation();
            }

            this.messageContextMenu.chatItem = chatItem;
            this.messageContextMenu.openedFromBubble = openedFromBubble;
            this.messageContextMenu.justOpened = true;
            this.messageContextMenu.show = true;

            this.$nextTick(() => {
                const menuWidth = 200;
                const menuHeight = 280;

                let x = event?.clientX ?? 0;
                let y = event?.clientY ?? 0;

                if (x + menuWidth > window.innerWidth) {
                    x = window.innerWidth - menuWidth - 10;
                }
                if (y + menuHeight > window.innerHeight) {
                    y = window.innerHeight - menuHeight - 10;
                }

                this.messageContextMenu.x = x;
                this.messageContextMenu.y = y;
                setTimeout(() => {
                    this.messageContextMenu.justOpened = false;
                }, 50);
            });
        },
        async showRawMessage(chatItem) {
            const lxmfMessage = chatItem?.lxmf_message;
            if (!lxmfMessage) {
                return;
            }
            const base = { ...lxmfMessage };
            // Open immediately with local data. The paper URI is optional and
            // must not block the modal behind a retried/slow request.
            this.rawMessageData = { ...base };
            this.isRawMessageModalOpen = true;
            const hash = lxmfMessage.hash;
            // Paper URIs sign as the sender, so inbound messages can never
            // produce one. The flag is unreliable on event payloads, so also
            // bail when the chat item or source hash says the peer sent it.
            const src = (lxmfMessage.source_hash || "").toLowerCase();
            const mine = (this.myLxmfAddressHash || "").toLowerCase();
            if (
                !hash ||
                this._isPendingOutboundHash(hash) ||
                lxmfMessage.is_incoming ||
                chatItem.is_outbound === false ||
                (src && mine && src !== mine)
            ) {
                return;
            }
            try {
                const r = await window.api.get(apiPath(`/lxmf-messages/${hash}/uri`));
                const rawUri = r.data?.uri ?? null;
                if (rawUri && this.isRawMessageModalOpen && this.rawMessageData?.hash === hash) {
                    this.rawMessageData = { ...this.rawMessageData, raw_uri: rawUri };
                }
            } catch {
                // URI stays absent. Raw view still works without it.
            }
        },
        async downloadAndDecodeAudio(chatItem) {
            if (this.isDownloadingAudio[chatItem.lxmf_message.hash]) return;

            this.isDownloadingAudio[chatItem.lxmf_message.hash] = true;
            try {
                // fetch audio bytes from api
                const response = await lxmfMessagesApi.getAttachmentAudio(chatItem.lxmf_message.hash, {
                    responseType: "arraybuffer",
                });
                const audioBytes = response.data; // this will be an ArrayBuffer

                // ensure we have the bytes
                if (!audioBytes) {
                    throw new Error("No audio bytes received");
                }

                // decode audio to blob url
                // note: decodeLxmfAudioFieldToBlobUrl expects a field object with audio_mode and audio_bytes
                const audioField = {
                    audio_mode: chatItem.lxmf_message.fields.audio.audio_mode,
                    audio_bytes: audioBytes,
                };

                const objectUrl = await this.decodeLxmfAudioFieldToBlobUrl(audioField);
                if (objectUrl) {
                    this.rememberAudioAttachment(chatItem.lxmf_message.hash, objectUrl);
                }
            } catch (e) {
                console.error("Failed to download or decode audio:", e);
                DialogUtils.alert(this.$t("messages.failed_load_audio"));
            } finally {
                delete this.isDownloadingAudio[chatItem.lxmf_message.hash];
            }
        },
        autoLoadAudioAttachments(items = null) {
            const scanItems = Array.isArray(items) ? items : this.chatItems;
            const pending = scanItems.filter(
                (chatItem) =>
                    chatItem.lxmf_message.fields?.audio &&
                    !this.lxmfMessageAudioAttachmentCache[chatItem.lxmf_message.hash] &&
                    !this.isDownloadingAudio[chatItem.lxmf_message.hash]
            );
            // Fetch and decode in small idle chunks so opening a thread does not
            // burst a full page of audio downloads onto the main thread/network.
            this.cancelAutoLoadAudioAttachments();
            const runChunk = () => {
                this._audioLoadTimer = null;
                const chunk = pending.splice(0, 2);
                for (const chatItem of chunk) {
                    this.downloadAndDecodeAudio(chatItem);
                }
                if (pending.length > 0) {
                    schedule();
                }
            };
            const schedule = () => {
                if (typeof requestIdleCallback === "function") {
                    this._audioLoadIdle = requestIdleCallback(runChunk, { timeout: 1500 });
                    this._audioLoadTimer = "idle";
                } else {
                    this._audioLoadTimer = setTimeout(runChunk, 60);
                }
            };
            if (pending.length > 0) {
                schedule();
            }
        },
        cancelAutoLoadAudioAttachments() {
            if (this._audioLoadTimer === "idle" && typeof cancelIdleCallback === "function") {
                cancelIdleCallback(this._audioLoadIdle);
            } else if (typeof this._audioLoadTimer === "number") {
                clearTimeout(this._audioLoadTimer);
            }
            this._audioLoadTimer = null;
            this._audioLoadIdle = null;
        },
        formatAttachmentSize(attachment, type) {
            if (attachment[`${type}_size`] !== undefined && attachment[`${type}_size`] !== null) {
                return this.formatBytes(attachment[`${type}_size`]);
            }
            if (attachment[`${type}_bytes`]) {
                return this.formatBase64Bytes(attachment[`${type}_bytes`]);
            }
            return "0 B";
        },
        canMergeImageIntoImageStrip(chatItem) {
            const m = chatItem.lxmf_message;
            if (m.is_spam) return false;
            if (["cancelled", "failed", "rejected"].includes(m.state)) return false;
            if (!m.fields?.image) return false;
            if (m.reply_to_hash) return false;
            const c = (m.content || "").trim();
            if (c && !this.isLikelyMultiImagePlaceholderCaption(c)) return false;
            if (m.fields?.audio) return false;
            if (m.fields?.file_attachments?.length) return false;
            if (m.fields?.telemetry) return false;
            if (m.fields?.telemetry_stream) return false;
            if (m.fields?.commands?.length) return false;
            return true;
        },
        isLikelyMultiImagePlaceholderCaption(text) {
            if (!text || text.includes("\n") || text.includes("\r")) return false;
            if (text.length > 240) return false;
            if (/[\\/]/.test(text)) return false;
            if (/[<>[\]{}]/.test(text)) return false;
            return /^[\w.\- ()#@%&!+,;=']+\.(png|jpe?g|gif|webp|bmp|heif|heic|avif|svg|ico)$/i.test(text.trim());
        },
        shouldHideAutoImageCaption(chatItem) {
            const m = chatItem.lxmf_message;
            if (!m.fields?.image) return false;
            return this.isLikelyMultiImagePlaceholderCaption((m.content || "").trim());
        },
        imageGroupSortedChron(items) {
            return [...items].sort((a, b) => {
                const ta = a.lxmf_message.timestamp ?? 0;
                const tb = b.lxmf_message.timestamp ?? 0;
                return ta - tb;
            });
        },
        lxmfImageUrl(hash) {
            return apiPath(`/lxmf-messages/attachment/${hash}/image`);
        },
        lxmfDataUrlFromOutboundJobImage(img) {
            if (!img?.image_bytes || typeof img.image_bytes !== "string") {
                return null;
            }
            const raw = (img.image_type || "png").toLowerCase().replace(/^image\//, "");
            let mime;
            if (raw === "jpg" || raw === "jpeg") {
                mime = "image/jpeg";
            } else if (raw === "png" || raw === "gif" || raw === "webp" || raw === "bmp") {
                mime = `image/${raw}`;
            } else if (raw === "webm") {
                mime = "video/webm";
            } else {
                return null;
            }
            return `data:${mime};base64,${img.image_bytes}`;
        },
        pendingOutboundImageSrc(chatItem) {
            const prev = chatItem.lxmf_message?.fields?.image?._preview_url;
            if (prev) {
                return prev;
            }
            const h = chatItem.lxmf_message?.hash;
            if (typeof h === "string" && h.startsWith("pending-")) {
                return "";
            }
            return this.lxmfImageUrl(h);
        },
        _isPendingOutboundHash(hash) {
            return typeof hash === "string" && hash.startsWith("pending-");
        },
        _outboundPendingMatchKey(lxmfMessage) {
            if (!lxmfMessage) {
                return null;
            }
            const dest = (lxmfMessage.destination_hash || "").toLowerCase();
            const content = (lxmfMessage.content || "").trim();
            const reply = (lxmfMessage.reply_to_hash || "").toLowerCase();
            const image = lxmfMessage.fields?.image;
            let media = "";
            if (image && typeof image === "object") {
                media = `img:${image.image_type || ""}:${image.image_size || 0}`;
            }
            return `${dest}|${reply}|${content}|${media}`;
        },
        _outboundPendingAlreadySatisfied(pendingMessage) {
            const pendingKey = this._outboundPendingMatchKey(pendingMessage);
            if (!pendingKey) {
                return false;
            }
            return this.chatItems.some((item) => {
                if (!item.is_outbound) {
                    return false;
                }
                const hash = item.lxmf_message?.hash;
                if (this._isPendingOutboundHash(hash)) {
                    return false;
                }
                return this._outboundPendingMatchKey(item.lxmf_message) === pendingKey;
            });
        },
        _hideRedundantOutboundPendingItems(items) {
            const realKeys = new Set();
            for (const item of items) {
                if (!item.is_outbound) {
                    continue;
                }
                const hash = item.lxmf_message?.hash;
                if (this._isPendingOutboundHash(hash)) {
                    continue;
                }
                const key = this._outboundPendingMatchKey(item.lxmf_message);
                if (key) {
                    realKeys.add(key);
                }
            }
            return items.filter((item) => {
                if (!item.is_outbound) {
                    return true;
                }
                const hash = item.lxmf_message?.hash;
                if (!this._isPendingOutboundHash(hash)) {
                    return true;
                }
                const key = this._outboundPendingMatchKey(item.lxmf_message);
                return !key || !realKeys.has(key);
            });
        },
        reconcileOutboundPendingPlaceholders(knownRealMessage) {
            const realKeys = new Set();
            if (knownRealMessage) {
                const key = this._outboundPendingMatchKey(knownRealMessage);
                if (key) {
                    realKeys.add(key);
                }
            }
            for (const item of this.chatItems) {
                if (!item.is_outbound) {
                    continue;
                }
                const hash = item.lxmf_message?.hash;
                if (this._isPendingOutboundHash(hash)) {
                    continue;
                }
                const key = this._outboundPendingMatchKey(item.lxmf_message);
                if (key) {
                    realKeys.add(key);
                }
            }
            if (realKeys.size === 0) {
                return;
            }
            this.chatItems = this.chatItems.filter((item) => {
                if (!item.is_outbound) {
                    return true;
                }
                const hash = item.lxmf_message?.hash;
                if (!this._isPendingOutboundHash(hash)) {
                    return true;
                }
                const key = this._outboundPendingMatchKey(item.lxmf_message);
                return !key || !realKeys.has(key);
            });
            this._invalidateDisplayGroupsCache();
        },
        removePendingOutboundPlaceholder(hash) {
            if (!hash) {
                return;
            }
            this._outboundJobsByPendingHash.delete(hash);
            this.chatItems = this.chatItems.filter((item) => !this._hexEqual(item.lxmf_message?.hash, hash));
            this._invalidateDisplayGroupsCache();
        },
        _failPendingOutboundPlaceholder(job, error) {
            let hash = job?.pendingHash;
            if (!job) {
                return;
            }
            const item = hash
                ? this.chatItems.find(
                      (chatItem) => chatItem.is_outbound && this._hexEqual(chatItem.lxmf_message?.hash, hash)
                  )
                : null;
            if (!item?.lxmf_message) {
                if (hash) {
                    // The bubble existed but is gone, for example the user
                    // deleted it mid-send. Respect that and drop the job.
                    this.removePendingOutboundPlaceholder(hash);
                    return;
                }
                // Non-optimistic jobs (multi image, audio, files) never had a
                // sending bubble. Create the failed bubble now so the send is
                // not silently lost and retry can re-run the stored job.
                hash = `pending-${uuidv4()}`;
                job.pendingHash = hash;
                this._outboundJobsByPendingHash.set(hash, job);
                const pendingFields = {};
                if (job.images?.length > 0) {
                    const previewUrl = job.imagePreviewUrls?.[0] || this.lxmfDataUrlFromOutboundJobImage(job.images[0]);
                    pendingFields.image = {
                        image_type: job.images[0].image_type,
                        image_size: job.images[0].image_size,
                        _preview_url: previewUrl,
                    };
                }
                const failedMessage = {
                    hash,
                    content: job.text,
                    state: "failed",
                    progress: 0,
                    created_at: new Date().toISOString(),
                    destination_hash: job.destinationHash,
                    source_hash: job.myLxmfAddressHash,
                    method: job.deliveryMethod || "unknown",
                    fields: Object.keys(pendingFields).length > 0 ? pendingFields : undefined,
                    reply_to_hash: job.replyToHash,
                    _pendingPathfinding: false,
                };
                const detail = error?.response?.data?.message || error?.message;
                if (detail) {
                    failedMessage._send_error = String(detail);
                }
                this._pushChatItem({
                    type: "lxmf_message",
                    lxmf_message: failedMessage,
                    is_outbound: true,
                });
                this._invalidateDisplayGroupsCache();
                this.$nextTick(() => {
                    this.scrollMessagesToBottom();
                });
                return;
            }
            const method = job?.deliveryMethod || item.lxmf_message.method || "unknown";
            item.lxmf_message.state = "failed";
            item.lxmf_message.method = method;
            item.lxmf_message.progress = 0;
            item.lxmf_message._pendingPathfinding = false;
            const detail = error?.response?.data?.message || error?.message;
            if (detail) {
                item.lxmf_message._send_error = String(detail);
            }
            this._invalidateDisplayGroupsCache();
        },
        removeAllPendingOutboundPlaceholdersForPeer(destinationHash, matchMessage = null) {
            if (!destinationHash) {
                return;
            }
            // When a real message is given only its own placeholder is removed.
            // Other in-flight sends for this peer must keep their bubble so a
            // later failure can still mark it failed and offer retry.
            const matchKey = matchMessage ? this._outboundPendingMatchKey(matchMessage) : null;
            this.chatItems = this.chatItems.filter((item) => {
                const h = item.lxmf_message?.hash;
                if (
                    item.is_outbound &&
                    this._isPendingOutboundHash(h) &&
                    this._hexEqual(item.lxmf_message?.destination_hash, destinationHash)
                ) {
                    if (matchMessage) {
                        const key = this._outboundPendingMatchKey(item.lxmf_message);
                        if (!key || key !== matchKey) {
                            return true;
                        }
                    }
                    this._outboundJobsByPendingHash.delete(h);
                    return false;
                }
                return true;
            });
            this._invalidateDisplayGroupsCache();
        },
        removeFirstPendingOutboundPlaceholderForPeer(destinationHash) {
            this.removeAllPendingOutboundPlaceholdersForPeer(destinationHash);
        },
        _absorbOutboundSendResponse(job, lxmfMessage) {
            this.removePendingOutboundPlaceholder(job?.pendingHash);
            if (job?.destinationHash && lxmfMessage) {
                this.removeAllPendingOutboundPlaceholdersForPeer(job.destinationHash, lxmfMessage);
            }
            this.reconcileOutboundPendingPlaceholders(lxmfMessage);
            if (lxmfMessage?.hash && !this.isLxmfMessageInUi(lxmfMessage.hash)) {
                this._pushChatItem({
                    type: "lxmf_message",
                    lxmf_message: this.normalizeLxmfMessage(lxmfMessage, true),
                    is_outbound: true,
                });
                this._invalidateDisplayGroupsCache();
            }
        },
        showOutboundTransferProgress(lxmfMessage) {
            if (!useConfigStore().outboundTransferProgressEnabled) {
                return false;
            }
            return this.outboundTransferProgressPercent(lxmfMessage) !== null;
        },
        outboundTransferProgressPercent(lxmfMessage) {
            if (!lxmfMessage || lxmfMessage._pendingPathfinding) {
                return null;
            }
            const progress = Number(lxmfMessage.progress ?? 0);
            const state = lxmfMessage.state;
            if (state === "sending") {
                return Math.min(100, Math.max(0, Math.round(progress)));
            }
            if (progress > 0 && ["outbound", "generating"].includes(state)) {
                return Math.min(100, Math.max(0, Math.round(progress)));
            }
            return null;
        },
        outboundSendingProgressLabel(lxmfMessage) {
            const pct = this.outboundTransferProgressPercent(lxmfMessage);
            return pct === null ? null : `${pct}%`;
        },
        outboundTransferElapsedSeconds(lxmfMessage, chatItem) {
            void this.sendStatusUiMs;
            const createdAt = chatItem?.created_at || lxmfMessage?.created_at;
            if (!createdAt) {
                return 0;
            }
            const createdMs = new Date(createdAt).getTime();
            if (!createdMs) {
                return 0;
            }
            return Math.max(0, Math.floor((this.sendStatusUiMs - createdMs) / 1000));
        },
        outboundTransferSpeedBytesPerSecond(lxmfMessage, chatItem) {
            const progress = Number(lxmfMessage?.progress ?? 0);
            const totalBytes = Utils.lxmfMessageTransferTotalBytes(lxmfMessage, (value) =>
                this.base64ByteLength(value)
            );
            const elapsedSeconds = this.outboundTransferElapsedSeconds(lxmfMessage, chatItem);
            if (totalBytes <= 0 || progress <= 0 || elapsedSeconds <= 0) {
                return 0;
            }
            const transferredBytes = (progress / 100) * totalBytes;
            return transferredBytes / elapsedSeconds;
        },
        outboundTransferHopsLabel(lxmfMessage) {
            const hops = lxmfMessage?.path_hops_at_send;
            if (hops == null) {
                return null;
            }
            const count = Number(hops);
            if (!Number.isFinite(count)) {
                return null;
            }
            if (count === 1) {
                return this.$t("messages.transfer_progress_hop_one");
            }
            return this.$t("messages.transfer_progress_hops", { count });
        },
        outboundTransferStatsLabel(lxmfMessage, chatItem) {
            void useConfigStore().outboundTransferProgressEnabled;
            if (!this.showOutboundTransferProgress(lxmfMessage)) {
                return null;
            }
            const bytesPerSecond = this.outboundTransferSpeedBytesPerSecond(lxmfMessage, chatItem);
            const parts = [Utils.formatBytesPerSecond(bytesPerSecond)];
            const hopsLabel = this.outboundTransferHopsLabel(lxmfMessage);
            if (hopsLabel) {
                parts.push(hopsLabel);
            }
            parts.push(Utils.formatCountupDuration(this.outboundTransferElapsedSeconds(lxmfMessage, chatItem)));
            return parts.join(" · ");
        },
        outboundSendingStatusTooltip(lxmfMessage) {
            if (!lxmfMessage) {
                return "";
            }
            const synthetic = { is_outbound: true, lxmf_message: lxmfMessage };
            if (!this.showRichOutboundPendingUi(synthetic)) {
                return this.$t("messages.sending_ellipsis");
            }
            if (lxmfMessage._pendingPathfinding) {
                return this.$t("messages.outbound_pathfinding_tooltip");
            }
            if (lxmfMessage.solving_stamps) {
                return this.$t("messages.outbound_solving_stamps");
            }
            if (lxmfMessage.method === "propagated") {
                if (lxmfMessage.state === "sending" && (lxmfMessage.progress ?? 0) > 0) {
                    return this.$t("messages.outbound_pending_propagation_with_progress", {
                        progress: Number(lxmfMessage.progress).toFixed(0),
                    });
                }
                if (["sending", "outbound", "generating"].includes(lxmfMessage.state)) {
                    return this.$t("messages.outbound_pending_propagation");
                }
            }
            if (lxmfMessage.state === "generating") {
                return this.$t("messages.outbound_preparing_message");
            }
            if (lxmfMessage.state === "sending" && (lxmfMessage.progress ?? 0) > 0) {
                return this.$t("messages.outbound_sending_with_progress", {
                    progress: Number(lxmfMessage.progress).toFixed(0),
                });
            }
            if (lxmfMessage.state === "sending") {
                return this.$t("messages.sending_ellipsis");
            }
            return this.$t("messages.outbound_pending");
        },
        outboundSentStatusTitle(lxmfMessage) {
            return this.outboundBubbleStatusTitle(lxmfMessage);
        },
        outboundBubbleStatusIconName(lxmfMessage) {
            return resolveOutboundBubbleStatusIconName(lxmfMessage);
        },
        outboundBubbleStatusTitle(lxmfMessage) {
            const key = resolveOutboundBubbleStatusTitleKey(lxmfMessage);
            return key ? this.$t(key) : "";
        },
        isOutboundWaitingBubble(chatItem) {
            return Boolean(chatItem?.is_outbound && chatItem?.lxmf_message?._pendingPathfinding);
        },
        _hexToRgb(hex) {
            const s = String(hex ?? "")
                .trim()
                .replace(/^#/, "");
            if (s.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(s)) {
                return null;
            }
            return {
                r: parseInt(s.slice(0, 2), 16),
                g: parseInt(s.slice(2, 4), 16),
                b: parseInt(s.slice(4, 6), 16),
            };
        },
        _hexRelativeLuminance(hex) {
            const rgb = this._hexToRgb(hex);
            if (!rgb) {
                return null;
            }
            const toLinear = (c) => {
                const x = c / 255;
                return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
            };
            const R = toLinear(rgb.r);
            const G = toLinear(rgb.g);
            const B = toLinear(rgb.b);
            return 0.2126 * R + 0.7152 * G + 0.0722 * B;
        },
        pickTextColorForBubbleBackground(hex) {
            const lum = this._hexRelativeLuminance(hex);
            if (lum == null) {
                return "#111827";
            }
            return lum > 0.45 ? "#111827" : "#ffffff";
        },
        waitingBubbleBorderForHex(hex) {
            const lum = this._hexRelativeLuminance(hex);
            if (lum == null) {
                return "1px solid rgba(15, 23, 42, 0.12)";
            }
            return lum > 0.45 ? "1px solid rgba(15, 23, 42, 0.12)" : "1px solid rgba(255, 255, 255, 0.14)";
        },
        isOutboundSendingBusy(chatItem) {
            const m = chatItem?.lxmf_message;
            if (!chatItem?.is_outbound || !m) {
                return false;
            }
            return ["outbound", "sending", "generating"].includes(m.state);
        },
        isOutboundPendingForUi(chatItem) {
            const m = chatItem?.lxmf_message;
            if (!chatItem?.is_outbound || !m) {
                return false;
            }
            if (m._pendingPathfinding) {
                return true;
            }
            return ["outbound", "sending", "generating"].includes(m.state);
        },
        canCancelOutboundSend(chatItem) {
            if (!chatItem?.is_outbound || !chatItem.lxmf_message?.hash) {
                return false;
            }
            if (this._isPendingOutboundHash(chatItem.lxmf_message.hash)) {
                return true;
            }
            return this.isOutboundPendingForUi(chatItem);
        },
        isOutboundResendable(chatItem) {
            const m = chatItem?.lxmf_message;
            if (!chatItem?.is_outbound || !m) {
                return false;
            }
            const state = m.state;
            if (["delivered", "rejected"].includes(state)) {
                return false;
            }
            if (["failed", "cancelled"].includes(state)) {
                return true;
            }
            // Undelivered rows that stopped moving: live objects get retried
            // by LXMF, but a dead row (lost receipt, restarted backend, or a
            // demoted state) sits in a progress state forever with no
            // recourse. Show retry once the message is old enough to be stale.
            const ts = typeof m.timestamp === "number" ? m.timestamp * 1000 : Date.parse(m.created_at ?? "");
            return ts > 0 && Date.now() - ts > 5 * 60 * 1000;
        },
        isOutboundSendEscalated(chatItem) {
            const m = chatItem?.lxmf_message;
            if (!chatItem?.is_outbound || !m) {
                return false;
            }
            if (!this.isOutboundPendingForUi(chatItem)) {
                return false;
            }
            const created = m.created_at ? new Date(m.created_at).getTime() : 0;
            if (!created) {
                return false;
            }
            return this.sendStatusUiMs - created >= 3000;
        },
        showRichOutboundPendingUi(chatItem) {
            if (useConfigStore().detailedOutboundSendStatus) {
                return true;
            }
            return this.isOutboundSendEscalated(chatItem);
        },
        _shouldTickOutboundSendStatusUi() {
            return this.selectedPeerChatItems.some((item) => this.isOutboundPendingForUi(item));
        },
        _scheduleOutboundSendStatusTick() {
            if (this.sendStatusTickInterval) {
                clearInterval(this.sendStatusTickInterval);
                this.sendStatusTickInterval = null;
            }
            if (!this._shouldTickOutboundSendStatusUi()) {
                return;
            }
            this.sendStatusUiMs = Date.now();
            this.sendStatusTickInterval = setInterval(() => {
                this.sendStatusUiMs = Date.now();
            }, 1000);
        },
        isThemeOutboundBubble(chatItem) {
            if (!chatItem?.is_outbound) {
                return false;
            }
            const st = chatItem.lxmf_message?.state;
            if (["cancelled", "failed"].includes(st)) {
                return false;
            }
            return this.usesThemeOutboundBubbleColor;
        },
        outboundBubbleSurfaceClass(chatItem) {
            if (!chatItem?.is_outbound) {
                return "";
            }
            if (["cancelled", "failed"].includes(chatItem.lxmf_message.state)) {
                return "";
            }
            if (chatItem.lxmf_message.is_spam) {
                return "";
            }
            if (chatItem.lxmf_message?._pendingPathfinding) {
                return "";
            }
            if (!this.usesThemeOutboundBubbleColor) {
                return "shadow-xs";
            }
            return "shadow-xs bg-sem-bubble-outbound/10 text-sem-fg border border-sem-bubble-outbound/25 dark:bg-sem-bubble-outbound/15";
        },
        outboundBubbleFooterTimeClass(chatItem) {
            if (!chatItem.is_outbound) {
                return "text-sem-fg-muted";
            }
            if (this.isOutboundWaitingBubble(chatItem)) {
                return "text-sem-fg-muted";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound";
            }
            return "text-white";
        },
        outboundSendingStatusIconClass(chatItem) {
            if (this.isOutboundWaitingBubble(chatItem)) {
                return "text-sem-fg-muted";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound";
            }
            return "text-white";
        },
        outboundReplySnippetTitleClass(chatItem) {
            if (!chatItem.is_outbound) {
                return "text-sem-info/80";
            }
            if (this.isOutboundWaitingBubble(chatItem)) {
                return "text-sem-fg";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound";
            }
            return "text-white/80";
        },
        outboundAttachmentCaptionClass(chatItem) {
            if (!chatItem.is_outbound) {
                return "text-sem-fg-muted";
            }
            if (this.isOutboundWaitingBubble(chatItem)) {
                return "text-sem-fg-muted";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound";
            }
            return "text-white";
        },
        outboundBubbleDeliveredIconClass(chatItem) {
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound";
            }
            return "text-white/85";
        },
        outboundBubbleSentCheckIconClass(chatItem) {
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound";
            }
            return "text-white";
        },
        outboundBubblePendingCheckIconClass(chatItem) {
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound opacity-50";
            }
            return "text-white opacity-50";
        },
        outboundEmbeddedCardClass(chatItem) {
            if (!chatItem?.is_outbound) {
                return "";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "bg-sem-bubble-outbound/10 text-sem-fg border-sem-bubble-outbound/30 hover:bg-sem-bubble-outbound/15";
            }
            return "bg-sem-surface/20 text-white border-white/20 hover:bg-sem-surface/30";
        },
        outboundEmbeddedSecondaryTextClass(chatItem) {
            if (!chatItem?.is_outbound) {
                return "";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound/75";
            }
            return "text-white/60";
        },
        outboundExpandedActionsShellClass(chatItem) {
            if (!chatItem?.is_outbound) {
                return "border-sem-border bg-sem-surface-muted";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "border-sem-bubble-outbound/20 bg-sem-bubble-outbound/5";
            }
            return "border-white/20 bg-sem-surface/10";
        },
        outboundMessageMenuButtonClass(chatItem) {
            if (!chatItem?.is_outbound) {
                return "text-sem-fg-muted hover:text-sem-fg";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "text-sem-bubble-outbound";
            }
            return "text-white/90 hover:text-white";
        },
        outboundMessageMenuButtonHoverClass(chatItem) {
            if (!chatItem?.is_outbound) {
                return "hover:bg-sem-surface-muted hover:bg-sem-surface-muted";
            }
            if (this.isThemeOutboundBubble(chatItem)) {
                return "hover:bg-sem-bubble-outbound/10";
            }
            return "hover:bg-sem-surface/20";
        },
        outboundBubbleStatusHoverTitle(lxmfMessage) {
            if (!lxmfMessage) {
                return "";
            }
            const synthetic = { is_outbound: true, lxmf_message: lxmfMessage };
            if (!this.showRichOutboundPendingUi(synthetic)) {
                return this.$t("messages.sending_ellipsis");
            }
            if (lxmfMessage._pendingPathfinding) {
                return this.$t("messages.outbound_pathfinding_short");
            }
            if (lxmfMessage.solving_stamps) {
                return this.$t("messages.outbound_solving_stamps_short");
            }
            if (lxmfMessage.state === "generating") {
                return this.$t("messages.outbound_preparing_message_short");
            }
            if (lxmfMessage.state === "sending" && (lxmfMessage.progress ?? 0) > 0) {
                return this.$t("messages.outbound_sending_with_progress", {
                    progress: Number(lxmfMessage.progress).toFixed(0),
                });
            }
            if (lxmfMessage.state === "sending") {
                return this.$t("messages.outbound_sending_short");
            }
            if (lxmfMessage.state === "outbound") {
                if (lxmfMessage.method === "propagated") {
                    return this.$t("messages.outbound_pending_propagation");
                }
                return this.$t("messages.outbound_outbound_short");
            }
            return this.outboundSendingStatusTooltip(lxmfMessage);
        },
        outboundBubbleFailedTitle(lxmfMessage) {
            if (!lxmfMessage) {
                return "";
            }
            if (lxmfMessage.state === "rejected") {
                return "Rejected";
            }
            if (lxmfMessage.state === "cancelled") {
                return "Cancelled";
            }
            if (lxmfMessage.method === "opportunistic") {
                return this.$t("messages.opportunistic_deferred_tooltip");
            }
            const peerHash = lxmfMessage?.destination_hash || this.selectedPeer?.destination_hash;
            const cached = peerHash ? this.deliveryHelptipCache[(peerHash || "").toLowerCase()] : null;
            if (cached?.firstTipLine) {
                return cached.firstTipLine;
            }
            return this.$t("messages.failed_waiting_announce_tooltip");
        },
        async _maybeShowDeliveryHelptips(peerHash, failureKind, options = {}) {
            const cfg = this.config ?? useConfigStore().config;
            if (!shouldShowDeliveryHelptips(cfg)) {
                return;
            }
            try {
                const result = await showDeliveryHelptips({
                    api: window.api,
                    peerHash,
                    failureKind,
                    diagnostics: options.diagnostics,
                    status: options.status,
                    message: options.message,
                    config: cfg,
                    i18n: (key, params) => this.$t(key, params),
                });
                if (result?.firstTipLine && peerHash) {
                    this.deliveryHelptipCache = {
                        ...this.deliveryHelptipCache,
                        [peerHash.toLowerCase()]: result,
                    };
                }
            } catch (e) {
                console.log(e);
            }
        },
        isOpportunisticDeferredDelivery(lxmfMessage) {
            return isOpportunisticDeferredDeliveryStatus(lxmfMessage);
        },
        async warmPathToPeer() {
            await this.refreshPeerPath({ warm: true });
        },
        async runPathFinderQuickRequest() {
            const hash = this.selectedPeer?.destination_hash;
            if (!hash || this.pathfinderInProgress) {
                return;
            }
            this.pathfinderInProgress = true;
            try {
                let snapshot = this.peerPathSnapshot;
                if (!snapshot) {
                    snapshot = await fetchPeerPathSnapshot(window.api, hash);
                    this.applyPeerPathSnapshot(snapshot, hash);
                }
                if (!pathNeedsRefresh(snapshot)) {
                    ToastUtils.info(this.$t("messages.path_already_available"));
                    return;
                }
                await runDestinationPathFinder(window.api, hash, "quick");
                ToastUtils.success(this.$t("nomadnet.path_finder_request_sent"));
                await this.refreshPeerPath({ warm: false });
            } catch (e) {
                console.error("path finder quick request failed", e);
                ToastUtils.error(this.$t("nomadnet.path_finder_failed"));
            } finally {
                this.pathfinderInProgress = false;
            }
        },
        async runPathFinderForceFind() {
            const hash = this.selectedPeer?.destination_hash;
            if (!hash || this.pathfinderInProgress) {
                return;
            }
            this.pathfinderInProgress = true;
            try {
                const { path } = await runDestinationPathFinder(window.api, hash, "force", {
                    forceTimeout: 15,
                });
                if (path) {
                    ToastUtils.success(this.$t("nomadnet.path_finder_found"));
                    this.applyPeerPathSnapshot(
                        normalizePathSnapshot({ path, path_stale: false, path_unresponsive: false }),
                        hash
                    );
                } else {
                    ToastUtils.error(this.$t("nomadnet.path_finder_not_found"));
                    await this.refreshPeerPath({ warm: false });
                }
            } catch (e) {
                console.error("path finder force find failed", e);
                ToastUtils.error(this.$t("nomadnet.path_finder_failed"));
            } finally {
                this.pathfinderInProgress = false;
            }
        },
        async runPathFinderDropAndRequest() {
            const hash = this.selectedPeer?.destination_hash;
            if (!hash || this.pathfinderInProgress) {
                return;
            }
            this.pathfinderInProgress = true;
            try {
                await runDestinationPathFinder(window.api, hash, "drop_then_request", {
                    onDropPathError: (e) => console.warn("drop-path failed (continuing)", e),
                });
                ToastUtils.success(this.$t("nomadnet.path_finder_dropped_and_requested"));
                await this.refreshPeerPath({ warm: false });
            } catch (e) {
                console.error("path finder drop+request failed", e);
                ToastUtils.error(this.$t("nomadnet.path_finder_failed"));
            } finally {
                this.pathfinderInProgress = false;
            }
        },
        imageGroupGalleryUrls(items) {
            return this.imageGroupSortedChron(items).map((it) => this.lxmfImageUrl(it.lxmf_message.hash));
        },
        downloadFileFromBase64: async function (fileName, fileBytesBase64) {
            DownloadUtils.downloadFromBase64(fileName, fileBytesBase64);
        },
        async downloadLxmfFileAttachment(chatItem, fileIndex) {
            const msg = chatItem?.lxmf_message;
            const attachments = msg?.fields?.file_attachments;
            if (!msg?.hash || !Array.isArray(attachments) || fileIndex < 0 || fileIndex >= attachments.length) {
                return;
            }
            const attachment = attachments[fileIndex];
            const fileName = attachment.file_name || "download";
            try {
                const response = await lxmfMessagesApi.getAttachmentFile(msg.hash, {
                    params: { file_index: fileIndex },
                    responseType: "arraybuffer",
                });
                await DownloadUtils.downloadFromApiResponse(response, fileName);
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("common.error"));
            }
        },
        notifyImageSaved(fileName, saved) {
            const path = saved && typeof saved.path === "string" ? saved.path : "";
            const message = path
                ? this.$t("messages.image_saved_to", { name: fileName, path })
                : this.$t("messages.image_saved", { name: fileName });
            const action =
                path && typeof window.desktop?.showPathInFolder === "function"
                    ? {
                          label: this.$t("rncp.show_in_folder"),
                          handler: () => {
                              window.desktop.showPathInFolder(path);
                          },
                      }
                    : null;
            ToastUtils.show(message, "success", 8000, null, action);
        },
        async downloadMessageImage(chatItem) {
            this.messageContextMenu.show = false;
            const msg = chatItem?.lxmf_message;
            const img = msg?.fields?.image;
            if (!msg?.hash || !img) {
                return;
            }
            const rawType = String(img.image_type || "png")
                .replace(/^image\//, "")
                .toLowerCase();
            const ext = rawType === "jpeg" ? "jpg" : rawType || "png";
            const fileName = `image-${msg.hash.slice(0, 8)}.${ext}`;
            try {
                let saved;
                if (img.image_bytes) {
                    saved = await DownloadUtils.downloadFromBase64(fileName, img.image_bytes);
                } else {
                    const response = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
                        responseType: "arraybuffer",
                    });
                    saved = await DownloadUtils.downloadFromApiResponse(response, fileName);
                }
                this.notifyImageSaved(fileName, saved);
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("common.error"));
            }
        },
        async resolveMessageImageBlob(chatItem) {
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
                const bytes = this.base64ToArrayBuffer(img.image_bytes);
                return new Blob([bytes], { type: mime });
            }
            const response = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
                responseType: "arraybuffer",
            });
            const headerType = response?.headers?.["content-type"] || response?.headers?.["Content-Type"];
            const type =
                typeof headerType === "string" && headerType.startsWith("image/") ? headerType.split(";")[0] : mime;
            return new Blob([response.data], { type });
        },
        async copyMessageImageToClipboard(chatItem) {
            this.messageContextMenu.show = false;
            try {
                const blob = await this.resolveMessageImageBlob(chatItem);
                if (!blob) {
                    return;
                }
                const ok = await copyImageBlobToClipboard(blob);
                if (!ok) {
                    ToastUtils.error(this.$t("messages.clipboard_write_unavailable"));
                    return;
                }
                ToastUtils.success(this.$t("messages.image_copied_to_clipboard"));
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("common.error"));
            }
        },
        async processAudioForSelectedPeerChatItems() {
            if (!this._audioDecodeInFlight) {
                this._audioDecodeInFlight = new Set();
            }
            for (const chatItem of this.selectedPeerChatItems) {
                const hash = chatItem.lxmf_message?.hash;
                // skip if no audio, or if audio bytes are missing (must be downloaded manually)
                if (!chatItem.lxmf_message?.fields?.audio || !chatItem.lxmf_message.fields.audio.audio_bytes) {
                    continue;
                }

                // skip if audio already cached or another run is decoding it
                if (this.lxmfMessageAudioAttachmentCache[hash] || this._audioDecodeInFlight.has(hash)) {
                    continue;
                }

                // decode audio to blob url
                this._audioDecodeInFlight.add(hash);
                try {
                    const objectUrl = await this.decodeLxmfAudioFieldToBlobUrl(chatItem.lxmf_message.fields.audio);
                    if (!objectUrl) {
                        continue;
                    }

                    this.rememberAudioAttachment(hash, objectUrl);
                } finally {
                    this._audioDecodeInFlight.delete(hash);
                }
            }
        },
        async decodeLxmfAudioFieldToBlobUrl(audioField) {
            try {
                // get audio mode and audio bytes from audio field
                const audioMode = audioField.audio_mode;
                const audioBytes = audioField.audio_bytes;

                // handle opus: AM_OPUS_OGG
                if (audioMode === 0x10) {
                    return this.decodeOpusAudioToBlobUrl(audioField.audio_bytes);
                }

                // determine codec2 mode, or skip if unknown
                const codecMode = this.lxmfAudioModeToCodec2ModeMap[audioMode];
                if (!codecMode) {
                    console.log("unsupported audio mode: " + audioMode);
                    return null;
                }

                // convert to uint8 array
                let encoded;
                if (typeof audioBytes === "string") {
                    encoded = this.base64ToArrayBuffer(audioBytes);
                } else {
                    encoded = new Uint8Array(audioBytes);
                }
                encoded = assertByteLengthAtMost(encoded, MAX_CODEC2_ENCODED_BYTES);

                // decode codec2 audio
                const decoded = assertByteLengthAtMost(
                    await Codec2Lib.runDecode(codecMode, encoded),
                    MAX_CODEC2_DECODED_RAW_BYTES
                );

                // convert decoded codec2 to wav audio
                const wavAudio = assertByteLengthAtMost(await Codec2Lib.rawToWav(decoded), MAX_CODEC2_WAV_BYTES);

                // create blob from wav audio
                const blob = new Blob([wavAudio], {
                    type: "audio/wav",
                });

                // create object url for blob
                return URL.createObjectURL(blob);
            } catch (e) {
                // failed to decode lxmf audio field
                console.log(e);
                return null;
            }
        },
        async decodeOpusAudioToBlobUrl(audioBytes) {
            try {
                // convert to uint8 array
                let opusAudioBytes;
                if (typeof audioBytes === "string") {
                    opusAudioBytes = this.base64ToArrayBuffer(audioBytes);
                } else {
                    opusAudioBytes = new Uint8Array(audioBytes);
                }
                opusAudioBytes = assertByteLengthAtMost(opusAudioBytes, MAX_OPUS_ATTACHMENT_BYTES);

                // create blob from opus audio
                const blob = new Blob([opusAudioBytes], {
                    type: "audio/opus",
                });

                // create object url for blob
                return URL.createObjectURL(blob);
            } catch (e) {
                // failed to decode opus audio
                console.log(e);
                return null;
            }
        },
        base64ToArrayBuffer: function (base64) {
            return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        },
        async deleteChatItem(chatItem, shouldConfirm = true) {
            try {
                // ask user to confirm deleting message
                if (shouldConfirm && !(await DialogUtils.confirm(this.$t("messages.delete_message_confirm")))) {
                    return;
                }

                // make sure it's an lxmf message
                if (chatItem.type !== "lxmf_message") {
                    return;
                }

                // delete lxmf message from server
                const hash = chatItem.lxmf_message.hash;
                if (!this._isPendingOutboundHash(hash)) {
                    await window.api.delete(apiPath(`/lxmf-messages/${hash}`));
                }

                this._outboundJobsByPendingHash.delete(hash);
                // remove lxmf message from chat items using hash, as other pending items might not have an id yet
                this.chatItems = this.chatItems.filter((item) => {
                    return !this._hexEqual(item.lxmf_message?.hash, hash);
                });
                this._invalidateDisplayGroupsCache();
            } catch {
                // do nothing if failed to delete message
            }
        },
        async openShareContactModal() {
            try {
                const response = await window.api.get(apiPath("/telephone/contacts"));
                this.contacts = response.data?.contacts ?? (Array.isArray(response.data) ? response.data : []);

                if (this.contacts.length === 0) {
                    ToastUtils.info(this.$t("messages.no_contacts_telephone"));
                    return;
                }

                this.isShareContactModalOpen = true;
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("messages.failed_load_contacts"));
            }
        },
        shareContact(contact) {
            let sharedString = `Contact: ${contact.name} <${contact.remote_identity_hash}>`;
            if (contact.lxmf_address) sharedString += ` [LXMF: ${contact.lxmf_address}]`;
            if (contact.lxst_address) sharedString += ` [LXST: ${contact.lxst_address}]`;
            const icon = this.lxmfContactResolvedIcon(contact);
            if (icon.iconName) {
                // Hex colours only. Anything else is dropped rather than sent.
                const hex = (v) => (/^#[0-9a-f]{3,8}$/i.test(String(v || "").trim()) ? String(v).trim() : "");
                const fg = hex(icon.foreground);
                const bg = hex(icon.background);
                sharedString += ` [ICON: ${icon.iconName}${fg ? `;${fg}` : ""}${bg ? `;${bg}` : ""}]`;
            }
            this.newMessageText = sharedString;
            this.isShareContactModalOpen = false;
            this.sendMessage();
        },
        lxmfDeliveryDestinationHexFromContact(contact) {
            return lxmfDeliveryDestinationHexFromContactHelper(contact);
        },
        lxmfContactResolvedIcon(contact) {
            return lxmfContactResolvedIconHelper(contact, this.conversations);
        },
        shareAsPaperMessage(chatItem) {
            this.paperMessageHash = chatItem.lxmf_message.hash;
            this.isPaperMessageModalOpen = true;
        },
        clearComposeAfterEnqueue() {
            this.newMessageText = "";
            if (this.selectedPeer) {
                this.saveDraft(
                    this.selectedPeer.destination_hash,
                    this.lastDraftIdentityKey || this._draftIdentityKey()
                );
            }
            this.newMessageImages = [];
            this.newMessageImageUrls = [];
            this.revokeNewMessageAudioPreview();
            this.newMessageAudio = null;
            this.newMessageTelemetry = null;
            this.newMessageFiles = [];
            this.clearFileInput();
            this.replyingTo = null;
        },
        async buildOutboundJobSnapshot() {
            const destinationHash = this.selectedPeer.destination_hash;
            const deliveryMethod = this.newMessageDeliveryMethod;
            const text = this.newMessageText;
            const replyToHash = this.replyingTo?.lxmf_message?.hash || null;
            const replyQuotedContent =
                (this.replyingTo && this.getRepliedMessage(this.replyingTo.lxmf_message?.hash)?.content) || null;

            const fields = {};

            if (this.newMessageTelemetry) {
                fields["telemetry"] = this.newMessageTelemetry;
            }

            let fileAttachmentsTotalSize = 0;
            if (this.newMessageFiles.length > 0) {
                const fileAttachments = [];
                for (const file of this.newMessageFiles) {
                    fileAttachmentsTotalSize += file.size;
                    fileAttachments.push({
                        file_name: file.name,
                        file_size: file.size,
                        file_bytes: Utils.arrayBufferToBase64(await file.arrayBuffer()),
                    });
                }
                fields["file_attachments"] = fileAttachments;
            }

            let imageTotalSize = 0;
            const images = [];
            if (this.newMessageImages.length > 0) {
                for (const image of this.newMessageImages) {
                    imageTotalSize += image.size;
                    images.push({
                        image_type: image.type.replace("image/", ""),
                        image_size: image.size,
                        image_bytes: Utils.arrayBufferToBase64(await image.arrayBuffer()),
                        name: image.name,
                    });
                }
            }

            let audioTotalSize = 0;
            if (this.newMessageAudio) {
                audioTotalSize = this.newMessageAudio.audio_blob?.size ?? 0;
                fields["audio"] = {
                    audio_mode: this.newMessageAudio.audio_mode,
                    audio_size: this.newMessageAudio.audio_blob?.size ?? 0,
                    audio_bytes: Utils.arrayBufferToBase64(await this.newMessageAudio.audio_blob.arrayBuffer()),
                };
            }

            const contentSize = text.length;
            const totalMessageSize = contentSize + fileAttachmentsTotalSize + imageTotalSize + audioTotalSize;

            if (totalMessageSize > 1000 * 900) {
                if (
                    !(await DialogUtils.confirm(
                        this.$t("messages.send_oversized_confirm", { size: this.formatBytes(totalMessageSize) })
                    ))
                ) {
                    return null;
                }
            }

            const canOptimisticPending =
                this.newMessageFiles.length === 0 &&
                this.newMessageAudio == null &&
                this.newMessageTelemetry == null &&
                this.newMessageImages.length <= 1;

            return {
                destinationHash,
                deliveryMethod,
                text,
                fields,
                images,
                imagePreviewUrls: [...this.newMessageImageUrls],
                replyToHash,
                replyQuotedContent,
                myLxmfAddressHash: this.myLxmfAddressHash,
                canOptimisticPending,
                cancelKey: this._outboundPendingMatchKey({
                    destination_hash: destinationHash,
                    content: text,
                    reply_to_hash: replyToHash,
                    fields,
                }),
            };
        },
        async sendMessage() {
            if (!this.canSendMessage) {
                return;
            }
            if (!this.selectedPeer) {
                return;
            }
            // Pin the peer this send was started for. A queued click must not
            // snapshot a cleared composer or a different peer's restored draft.
            const composePeerHash = this.selectedPeer.destination_hash;
            this._sendMessageChain = (this._sendMessageChain || Promise.resolve()).then(() =>
                this._enqueueOutboundFromCompose(composePeerHash)
            );
            await this._sendMessageChain;
        },
        isSelfLxmfDestination(peerHash) {
            if (!peerHash || typeof peerHash !== "string") {
                return false;
            }
            const mine = (this.myLxmfAddressHash || "").toLowerCase();
            const identity = (this.config?.identity_hash || "").toLowerCase();
            const peer = peerHash.toLowerCase();
            return (mine && peer === mine) || (identity && peer === identity);
        },
        async _enqueueOutboundFromCompose(composePeerHash) {
            try {
                // Silently drop queued sends whose composer was cleared or
                // whose peer changed while they waited behind an earlier send.
                if (
                    !composePeerHash ||
                    !this._hexEqual(this.selectedPeer?.destination_hash, composePeerHash) ||
                    !this.canSendMessage
                ) {
                    return;
                }
                const job = await this.buildOutboundJobSnapshot();
                if (!job) {
                    return;
                }
                // The snapshot awaits file/image/audio reads. Bail if the peer
                // changed while they were in flight so jobs never mix peers.
                if (!this._hexEqual(this.selectedPeer?.destination_hash, composePeerHash)) {
                    return;
                }
                this._outboundQueue.enqueue(job);
                if (this.isSelfLxmfDestination(job.destinationHash)) {
                    ToastUtils.info(this.$t("messages.self_notes_toast"));
                }
                this.$emit("outbound-compose-enqueued", {
                    peerHash: job.destinationHash,
                    previewText: job.text,
                    title: "",
                    fields: job.fields || {},
                    pendingHash: job.pendingHash,
                });
                this.clearComposeAfterEnqueue();
                this.$nextTick(() => {
                    this.adjustTextareaHeight();
                    this.scrollMessagesToBottom();
                });
            } catch (e) {
                console.error(e);
                const msg = e?.response?.data?.message ?? e?.message ?? "failed to prepare message";
                DialogUtils.alert(msg);
            }
        },
        async _executeOutboundSendJob(job) {
            try {
                if (job.cancelled || job.dropped || this._unmounted) {
                    return;
                }
                job.pendingHash = null;
                if (job.canOptimisticPending) {
                    const pendingHash = `pending-${uuidv4()}`;
                    job.pendingHash = pendingHash;
                    this._outboundJobsByPendingHash.set(pendingHash, job);
                    const pendingFields = {};
                    if (job.images.length > 0) {
                        const previewUrl =
                            job.imagePreviewUrls[0] || this.lxmfDataUrlFromOutboundJobImage(job.images[0]);
                        pendingFields.image = {
                            image_type: job.images[0].image_type,
                            image_size: job.images[0].image_size,
                            _preview_url: previewUrl,
                        };
                    }
                    const needsPathfinding = pathNeedsRefresh(this.peerPathSnapshot);
                    const pendingMessage = {
                        hash: pendingHash,
                        content: job.text,
                        state: "sending",
                        progress: 0,
                        created_at: new Date().toISOString(),
                        destination_hash: job.destinationHash,
                        source_hash: job.myLxmfAddressHash,
                        fields: Object.keys(pendingFields).length > 0 ? pendingFields : undefined,
                        reply_to_hash: job.replyToHash,
                        _pendingPathfinding: needsPathfinding,
                    };
                    if (!this._outboundPendingAlreadySatisfied(pendingMessage)) {
                        this._pushChatItem({
                            type: "lxmf_message",
                            lxmf_message: pendingMessage,
                            is_outbound: true,
                        });
                        this._invalidateDisplayGroupsCache();
                    }
                    this.$nextTick(() => {
                        this.scrollMessagesToBottom();
                    });
                }

                if (job.cancelled || job.dropped) {
                    this.removePendingOutboundPlaceholder(job.pendingHash);
                    return;
                }

                // Warm a stale/missing path before the blocking backend path wait.
                // Propagated delivery needs the preferred propagation node path.
                if (job.deliveryMethod === "propagated") {
                    const propHash = useConfigStore().config?.lxmf_preferred_propagation_node_destination_hash;
                    if (propHash && typeof propHash === "string" && propHash.length === 32) {
                        try {
                            await warmPathIfNeeded(window.api, propHash, null);
                        } catch (pathError) {
                            console.error(pathError);
                        }
                    }
                } else {
                    try {
                        await warmPathIfNeeded(window.api, job.destinationHash, this.peerPathSnapshot);
                        await this.refreshPeerPath({ warm: false });
                    } catch (pathError) {
                        console.error(pathError);
                    }
                }

                if (job.images.length === 0) {
                    const response = await window.api.post(apiPath("/lxmf-messages/send"), {
                        delivery_method: job.deliveryMethod,
                        lxmf_message: {
                            destination_hash: job.destinationHash,
                            content: job.text,
                            reply_to_hash: job.replyToHash,
                            reply_quoted_content: job.replyQuotedContent || null,
                            fields: job.fields,
                        },
                    });

                    if (job.cancelled) {
                        await this._cancelOutboundByHash(response.data.lxmf_message.hash);
                        this.removePendingOutboundPlaceholder(job.pendingHash);
                        return;
                    }
                    if (job.dropped || this._unmounted) {
                        // The view went away mid-send. The backend already
                        // accepted the message so it must not be cancelled.
                        return;
                    }
                    job.messageHash = response.data.lxmf_message.hash;
                    this._absorbOutboundSendResponse(job, response.data.lxmf_message);
                } else {
                    const firstImage = job.images[0];
                    const firstFields = {
                        ...job.fields,
                        image: { image_type: firstImage.image_type, image_bytes: firstImage.image_bytes },
                    };

                    const response = await window.api.post(apiPath("/lxmf-messages/send"), {
                        delivery_method: job.deliveryMethod,
                        lxmf_message: {
                            destination_hash: job.destinationHash,
                            content: job.text,
                            reply_to_hash: job.replyToHash,
                            reply_quoted_content: job.replyQuotedContent || null,
                            fields: firstFields,
                        },
                    });

                    if (job.cancelled) {
                        await this._cancelOutboundByHash(response.data.lxmf_message.hash);
                        this.removePendingOutboundPlaceholder(job.pendingHash);
                        return;
                    }
                    if (job.dropped || this._unmounted) {
                        // Accepted by the backend. Leave it sent.
                        return;
                    }
                    job.messageHash = response.data.lxmf_message.hash;
                    this._absorbOutboundSendResponse(job, response.data.lxmf_message);

                    for (let i = 1; i < job.images.length; i++) {
                        if (job.cancelled || job.dropped) {
                            break;
                        }
                        const image = job.images[i];
                        const subsequentFields = {
                            image: { image_type: image.image_type, image_bytes: image.image_bytes },
                        };

                        try {
                            const subResponse = await window.api.post(apiPath("/lxmf-messages/send"), {
                                delivery_method: job.deliveryMethod,
                                lxmf_message: {
                                    destination_hash: job.destinationHash,
                                    content: "",
                                    fields: subsequentFields,
                                },
                            });

                            if (!this.isLxmfMessageInUi(subResponse.data.lxmf_message.hash)) {
                                this._pushChatItem({
                                    type: "lxmf_message",
                                    lxmf_message: this.normalizeLxmfMessage(subResponse.data.lxmf_message, true),
                                    is_outbound: true,
                                });
                                this._invalidateDisplayGroupsCache();
                            }
                        } catch (subError) {
                            console.error(`Failed to send image ${i + 1}:`, subError);
                            // Surface the lost image as a retryable failed
                            // bubble instead of a toast that forgets it. The
                            // synthetic single image job carries the bytes so
                            // retry can re-send them.
                            const failedImageJob = {
                                destinationHash: job.destinationHash,
                                deliveryMethod: job.deliveryMethod,
                                text: "",
                                fields: {},
                                images: [{ ...image }],
                                imagePreviewUrls: job.imagePreviewUrls?.[i] ? [job.imagePreviewUrls[i]] : [],
                                replyToHash: null,
                                replyQuotedContent: null,
                                myLxmfAddressHash: job.myLxmfAddressHash,
                                canOptimisticPending: false,
                                cancelKey: null,
                                cancelled: false,
                                dropped: false,
                                messageHash: null,
                                pendingHash: null,
                            };
                            this._failPendingOutboundPlaceholder(failedImageJob, subError);
                        }
                    }
                }

                this.scrollMessagesToBottom();
                this.refreshPeerPath({ warm: false });
            } catch (e) {
                this._failPendingOutboundPlaceholder(job, e);
                const message = e.response?.data?.message ?? "failed to send message";
                DialogUtils.alert(message);
                await this._maybeShowDeliveryHelptips(job.destinationHash, "send_failed", {
                    diagnostics: e.response?.data?.diagnostics,
                    status: e.response?.status,
                    message,
                });
                console.log(e);
            }
        },
        async _cancelOutboundByHash(messageHash) {
            if (!messageHash || this._isPendingOutboundHash(messageHash)) {
                return;
            }
            try {
                const response = await window.api.post(apiPath(`/lxmf-messages/${messageHash}/cancel`));
                const lxmfMessage = response.data.lxmf_message;
                if (lxmfMessage) {
                    this.onLxmfMessageUpdated(lxmfMessage);
                }
            } catch (e) {
                console.error(e);
            }
        },
        async cancelSendingMessage(chatItem) {
            const lxmfMessage = chatItem?.lxmf_message;
            const lxmfMessageHash = lxmfMessage?.hash;
            if (!lxmfMessageHash) {
                return;
            }

            chatItem.is_actions_expanded = false;
            this.messageContextMenu.show = false;

            const cancelMatch = {
                pendingHash: this._isPendingOutboundHash(lxmfMessageHash) ? lxmfMessageHash : null,
                messageHash: !this._isPendingOutboundHash(lxmfMessageHash) ? lxmfMessageHash : null,
                cancelKey: this._outboundPendingMatchKey(lxmfMessage),
            };
            this._outboundQueue.cancelJob(cancelMatch);

            if (this._isPendingOutboundHash(lxmfMessageHash)) {
                this.removePendingOutboundPlaceholder(lxmfMessageHash);
                return;
            }

            if (!this.canCancelOutboundSend(chatItem)) {
                return;
            }

            try {
                const response = await window.api.post(apiPath(`/lxmf-messages/${lxmfMessageHash}/cancel`));
                const updated = response.data.lxmf_message;
                if (updated) {
                    this.onLxmfMessageUpdated(updated);
                }
            } catch (e) {
                const message = e.response?.data?.message ?? "failed to cancel message";
                DialogUtils.alert(message);
                console.log(e);
            }
        },
        async retrySendingMessage(chatItem) {
            const hash = chatItem.lxmf_message.hash;

            if (!this._isPendingOutboundHash(hash)) {
                // server-backed items: attachments were stripped from the
                // stored fields blob sent to the UI, so the backend must
                // rebuild them from the original message row
                try {
                    const response = await window.api.post(apiPath(`/lxmf-messages/${hash}/resend`));
                    this.chatItems = this.chatItems.filter((item) => {
                        return !this._hexEqual(item.lxmf_message?.hash, hash);
                    });
                    if (!this.isLxmfMessageInUi(response.data.lxmf_message.hash)) {
                        this._pushChatItem({
                            type: "lxmf_message",
                            lxmf_message: this.normalizeLxmfMessage(response.data.lxmf_message, true),
                            is_outbound: true,
                        });
                    }
                    this._invalidateDisplayGroupsCache();
                    this.scrollMessagesToBottom();
                } catch (e) {
                    const message = e.response?.data?.message ?? "failed to send message";
                    DialogUtils.alert(message);
                    console.log(e);
                }
                return;
            }

            const storedJob = this._outboundJobsByPendingHash.get(hash);
            if (!storedJob) {
                // The placeholder only carries preview fields, never the real
                // attachment bytes. Without the original job there is nothing
                // honest to resend, so keep the bubble and explain.
                DialogUtils.alert(this.$t("messages.retry_unavailable"));
                return;
            }
            if (this._retryingPendingHashes.has(hash)) {
                return;
            }
            this._retryingPendingHashes.add(hash);
            try {
                const retryJob = {
                    destinationHash: storedJob.destinationHash,
                    deliveryMethod: storedJob.deliveryMethod,
                    text: storedJob.text,
                    fields: { ...(storedJob.fields || {}) },
                    images: (storedJob.images || []).map((image) => ({ ...image })),
                    imagePreviewUrls: [...(storedJob.imagePreviewUrls || [])],
                    replyToHash: storedJob.replyToHash,
                    replyQuotedContent: storedJob.replyQuotedContent,
                    myLxmfAddressHash: storedJob.myLxmfAddressHash,
                    canOptimisticPending: storedJob.canOptimisticPending,
                    cancelKey: storedJob.cancelKey,
                    cancelled: false,
                    dropped: false,
                    messageHash: null,
                    pendingHash: null,
                };
                this._outboundQueue.enqueue(retryJob);
                // The replacement is queued, so the failed bubble can go.
                this._outboundJobsByPendingHash.delete(hash);
                await this.deleteChatItem(chatItem, false);
                this.scrollMessagesToBottom();
            } finally {
                this._retryingPendingHashes.delete(hash);
            }
        },
        async retryAllFailedOrCancelledMessages() {
            const failedItems = this.selectedPeerChatItems.filter(
                (item) => item.is_outbound && ["failed", "cancelled"].includes(item.lxmf_message?.state)
            );
            if (failedItems.length === 0) return;

            if (!(await DialogUtils.confirm(this.$t("messages.retry_failed_confirm", { count: failedItems.length })))) {
                return;
            }

            for (const item of failedItems) {
                await this.retrySendingMessage(item);
            }
        },
        locationSettingsToastAction() {
            return {
                label: this.$t("common.configure"),
                handler: () => this.$router.push({ name: "settings", query: { section: "location" } }),
            };
        },
        async shareLocation() {
            const toastKey = "location_share";
            try {
                if (this.config?.location_source === "disabled") {
                    ToastUtils.show(this.$t("messages.location_disabled"), "error", 8000, toastKey, {
                        label: this.$t("common.configure"),
                        handler: () => this.$router.push({ name: "settings", query: { section: "location" } }),
                    });
                    return;
                }

                if (this.config?.location_source === "manual") {
                    const lat = parseFloat(this.config.location_manual_lat);
                    const lon = parseFloat(this.config.location_manual_lon);
                    const alt = parseFloat(this.config.location_manual_alt);

                    if (isNaN(lat) || isNaN(lon)) {
                        ToastUtils.error("Invalid manual coordinates in settings", 5000, toastKey);
                        return;
                    }

                    this.newMessageTelemetry = {
                        latitude: lat,
                        longitude: lon,
                        altitude: isNaN(alt) ? 0 : alt,
                        speed: 0,
                        bearing: 0,
                        accuracy: 0,
                        last_update: Math.floor(Date.now() / 1000),
                    };
                    this.sendMessage();
                    ToastUtils.success(this.$t("messages.location_sent"), 3000, toastKey);
                    return;
                }

                if (this.config?.location_source === "android") {
                    if (!isAndroidLocationSupported()) {
                        ToastUtils.show(
                            this.$t("messages.location_android_unavailable"),
                            "error",
                            8000,
                            toastKey,
                            this.locationSettingsToastAction()
                        );
                        return;
                    }
                    ToastUtils.loading(this.$t("messages.fetching_location"), 0, toastKey);
                    try {
                        const pos = await getAndroidPosition();
                        this.newMessageTelemetry = {
                            latitude: pos.latitude,
                            longitude: pos.longitude,
                            altitude: pos.altitude || 0,
                            speed: (pos.speed || 0) * 3.6, // m/s to km/h
                            bearing: pos.bearing || 0,
                            accuracy: pos.accuracy || 0,
                            last_update: Math.floor(pos.time ? pos.time / 1000 : Date.now() / 1000),
                        };
                        this.sendMessage();
                        ToastUtils.success(this.$t("messages.location_sent"), 3000, toastKey);
                    } catch (err) {
                        const key =
                            err?.code === "permission_denied"
                                ? "messages.location_permission_denied"
                                : err?.code === "location_disabled"
                                  ? "messages.location_service_off"
                                  : "messages.location_failed";
                        ToastUtils.show(this.$t(key), "error", 8000, toastKey, this.locationSettingsToastAction());
                    }
                    return;
                }

                if (!navigator.geolocation) {
                    DialogUtils.alert(this.$t("map.geolocation_not_supported"));
                    return;
                }

                ToastUtils.loading(this.$t("messages.fetching_location"), 0, toastKey);

                navigator.geolocation.getCurrentPosition(
                    (position) => {
                        this.newMessageTelemetry = {
                            latitude: position.coords.latitude,
                            longitude: position.coords.longitude,
                            altitude: position.coords.altitude || 0,
                            speed: (position.coords.speed || 0) * 3.6, // m/s to km/h
                            bearing: position.coords.heading || 0,
                            accuracy: position.coords.accuracy || 0,
                            last_update: Math.floor(Date.now() / 1000),
                        };
                        this.sendMessage();
                        ToastUtils.success(this.$t("messages.location_sent"), 3000, toastKey);
                    },
                    () => {
                        ToastUtils.show(
                            this.$t("messages.location_failed"),
                            "error",
                            8000,
                            toastKey,
                            this.locationSettingsToastAction()
                        );
                    },
                    {
                        enableHighAccuracy: true,
                        timeout: 30000,
                        maximumAge: 0,
                    }
                );
            } catch (e) {
                console.log(e);
                ToastUtils.error(`Error: ${e.message}`, 5000, toastKey);
            }
        },
        async requestLocation() {
            try {
                if (!this.selectedPeer) return;

                // Send a telemetry request command
                await window.api.post(apiPath("/lxmf-messages/send"), {
                    lxmf_message: {
                        destination_hash: this.selectedPeer.destination_hash,
                        content: "",
                        fields: {
                            commands: [{ "0x01": Math.floor(Date.now() / 1000) }],
                        },
                    },
                });

                ToastUtils.success(this.$t("messages.location_request_sent"));
            } catch (e) {
                console.log(e);
                ToastUtils.error(this.$t("messages.failed_send_location_request"));
            }
        },
        normalizeSidebandCommandKey(key) {
            return normalizeSidebandCommandKeyHelper(key);
        },
        parseCommandOrRequestText(text) {
            const trimmed = String(text || "").trim();
            const nowTs = Math.floor(Date.now() / 1000);

            if (!trimmed) {
                // Keep old behavior for empty input: telemetry/location request.
                return [{ "0x01": nowTs }];
            }

            if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
                const parsed = JSON.parse(trimmed);
                const list = Array.isArray(parsed) ? parsed : [parsed];
                const out = [];
                for (const cmd of list) {
                    if (!cmd || typeof cmd !== "object" || Array.isArray(cmd)) {
                        continue;
                    }
                    const mapped = {};
                    for (const [k, v] of Object.entries(cmd)) {
                        const normalized = this.normalizeSidebandCommandKey(k);
                        if (!normalized) {
                            continue;
                        }
                        mapped[normalized] = v;
                    }
                    if (Object.keys(mapped).length > 0) {
                        out.push(mapped);
                    }
                }
                if (out.length === 0) {
                    throw new Error("No valid command keys found");
                }
                return out;
            }

            const firstSpace = trimmed.search(/\s/);
            const keyToken = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
            const arg = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();
            const key = this.normalizeSidebandCommandKey(keyToken);
            if (!key) {
                return [{ "0x00": trimmed }];
            }

            if (key === "0x01") {
                // request/location_request/telemetry_request
                return [{ "0x01": arg ? Number.parseInt(arg, 10) || nowTs : nowTs }];
            }
            if (key === "0x02" || key === "0x04") {
                return [{ [key]: arg ? arg.toLowerCase() !== "false" : true }];
            }
            if (key === "0x03") {
                return [{ "0x03": arg || "ping" }];
            }
            if (key === "0x00") {
                return [{ "0x00": arg || trimmed }];
            }
            return [{ [key]: arg || true }];
        },
        onComposerSendClick() {
            if (this.pendingSendAsCommandOrRequest) {
                void this.sendCommandOrRequest();
                return;
            }
            void this.sendMessage();
        },
        toggleLocationActionMenu() {
            this.showLocationActionMenu = !this.showLocationActionMenu;
        },
        closeLocationActionMenu() {
            this.showLocationActionMenu = false;
        },
        toggleMobileAttachmentMenu() {
            this.showMobileAttachmentMenu = !this.showMobileAttachmentMenu;
            if (!this.showMobileAttachmentMenu) {
                this.mobileImageQualityOpen = false;
            }
        },
        closeMobileAttachmentMenu() {
            this.showMobileAttachmentMenu = false;
            this.mobileImageQualityOpen = false;
        },
        onMobileAttachImageQuality(quality) {
            this.closeMobileAttachmentMenu();
            this.$refs["add-image-button"].addImage(quality);
        },
        onMobileAttachVideo() {
            this.closeMobileAttachmentMenu();
            this.$refs["video-input"].click();
        },
        onMobileAttachFiles() {
            this.closeMobileAttachmentMenu();
            this.addFilesToMessage();
        },
        onMobileShareLocation() {
            this.closeMobileAttachmentMenu();
            this.selectSendLocation();
        },
        onMobileRequestLocation() {
            this.closeMobileAttachmentMenu();
            this.selectRequestLocation();
        },
        onMobileTranslate() {
            this.closeMobileAttachmentMenu();
            this.toggleComposeTranslateTargetBar();
        },
        async selectSendLocation() {
            this.closeLocationActionMenu();
            await this.shareLocation();
        },
        async selectRequestLocation() {
            this.closeLocationActionMenu();
            await this.requestLocation();
        },
        enableNextSendAsCommandOrRequest() {
            this.pendingSendAsCommandOrRequest = true;
        },
        async sendCommandOrRequest() {
            try {
                if (!this.selectedPeer) return;
                const commands = this.parseCommandOrRequestText(this.newMessageText);
                await window.api.post(apiPath("/lxmf-messages/send"), {
                    lxmf_message: {
                        destination_hash: this.selectedPeer.destination_hash,
                        content: "",
                        fields: { commands },
                    },
                });
                this.newMessageText = "";
                this.pendingSendAsCommandOrRequest = false;
                ToastUtils.success("Command or request sent");
            } catch (e) {
                console.log(e);
                ToastUtils.error(`Failed to send command/request: ${e.message}`);
            }
        },
        viewLocationOnMap(location) {
            // navigate to map and center on location
            this.$router.push({
                name: "map",
                query: {
                    lat: location.latitude,
                    lon: location.longitude,
                    zoom: 15,
                },
            });
        },
        openMapShareFromParsed(parsed) {
            if (!parsed) {
                return;
            }
            const query = {
                lat: String(parsed.lat),
                lon: String(parsed.lon),
                zoom: String(parsed.zoom),
            };
            if (parsed.layers) {
                query.layers = parsed.layers;
            }
            if (parsed.label) {
                query.label = parsed.label;
            }
            this.$router.push({
                name: "map",
                query,
            });
        },
        async copyMapShareUri(uri) {
            if (!uri) {
                return;
            }
            const ok = await copyTextToClipboard(uri);
            if (ok) {
                ToastUtils.success(this.$t("messages.map_link_copied"));
            } else {
                ToastUtils.error(this.$t("messages.clipboard_write_unavailable"));
            }
        },
        async openRelayShareFromParsed(parsed) {
            if (!parsed) {
                return;
            }
            if (useConfigStore().config?.rrc_enabled === false) {
                ToastUtils.warning(this.$t("messages.relay_link_disabled"));
                return;
            }
            try {
                const result = await applyRelayShareLink(parsed);
                await this.$router.push({
                    name: "relay-chat",
                    query: {
                        hub: result.hub_hash,
                        ...(result.room ? { room: result.room } : {}),
                    },
                });
                ToastUtils.success(this.$t("messages.relay_link_opened"));
            } catch (e) {
                ToastUtils.error(e.response?.data?.message || this.$t("messages.relay_link_failed"));
            }
        },
        async copyRelayShareUri(uri) {
            if (!uri) {
                return;
            }
            const ok = await copyTextToClipboard(uri);
            if (ok) {
                ToastUtils.success(this.$t("messages.relay_link_copied"));
            } else {
                ToastUtils.error(this.$t("messages.clipboard_write_unavailable"));
            }
        },
        isTelemetryOnly(msg) {
            return isTelemetryOnlyMessage(msg);
        },
        hasRenderableContent(msg) {
            return messageHasRenderableContent(msg);
        },
        hasFileAttachments(msg) {
            return messageHasFileAttachments(msg);
        },
        hasMessageBubble(chatItem) {
            return computeHasMessageBubble(chatItem, (item) => this.shouldHideAutoImageCaption(item));
        },
        isFileOnlyMessage(chatItem) {
            return computeIsFileOnlyMessage(chatItem, (item) => this.shouldHideAutoImageCaption(item));
        },
        isImageOnlyMessage(chatItem) {
            return computeIsImageOnlyMessage(chatItem, (item) => this.shouldHideAutoImageCaption(item));
        },
        async toggleTracking() {
            if (!this.selectedPeer) return;
            const hash = this.selectedPeer.destination_hash;
            try {
                const response = await window.api.post(apiPath(`/telemetry/tracking/${hash}/toggle`), {
                    is_tracking: !this.selectedPeer.is_tracking,
                });
                // Emit event to parent to update peer status
                this.$emit("update-peer-tracking", {
                    destination_hash: hash,
                    is_tracking: response.data.is_tracking,
                });
                ToastUtils.success(
                    response.data.is_tracking ? this.$t("map.tracking_enabled") : this.$t("map.tracking_disabled")
                );
            } catch (e) {
                console.error("Failed to toggle tracking", e);
                ToastUtils.error(this.$t("map.failed_update_tracking"));
            }
        },
        formatTimeAgo: function (datetimeString) {
            // Using this.now ensures the computed value updates when the timer ticks
            return this.now ? Utils.formatTimeAgo(datetimeString) : Utils.formatTimeAgo(datetimeString);
        },
        formatDateDividerLabel(dayKey) {
            if (!dayKey || typeof dayKey !== "string") {
                return "";
            }
            const p = dayKey.split("-").map((x) => parseInt(x, 10));
            if (p.length !== 3 || p.some((n) => Number.isNaN(n))) {
                return dayKey;
            }
            const d = new Date(p[0], p[1] - 1, p[2]);
            if (Number.isNaN(d.getTime())) {
                return dayKey;
            }
            const startOf = (dt) => {
                const x = new Date(dt);
                x.setHours(0, 0, 0, 0);
                return x.getTime();
            };
            const today = new Date();
            if (startOf(d) === startOf(today)) {
                return this.$t("messages.date_divider_today");
            }
            const y = new Date(today);
            y.setDate(y.getDate() - 1);
            if (startOf(d) === startOf(y)) {
                return this.$t("messages.date_divider_yesterday");
            }
            try {
                const loc = typeof this.$i18n?.locale === "string" ? this.$i18n.locale : "en";
                return new Intl.DateTimeFormat(loc, {
                    weekday: "long",
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                }).format(d);
            } catch {
                return dayKey;
            }
        },
        formatDestinationHash(hash) {
            return Utils.formatDestinationHash(hash);
        },
        async copyHash(hash) {
            const ok = await copyTextToClipboard(hash);
            if (ok) {
                ToastUtils.success(this.$t("messages.hash_copied"));
            } else {
                ToastUtils.error(this.$t("messages.clipboard_write_unavailable"));
            }
        },
        formatBytes: function (bytes) {
            return Utils.formatBytes(bytes);
        },
        base64ByteLength(base64String) {
            if (!base64String) {
                return 0;
            }
            const padding = (base64String.match(/=+$/) || [""])[0].length;
            return Math.floor((base64String.length * 3) / 4) - padding;
        },
        formatBase64Bytes(base64String) {
            return this.formatBytes(this.base64ByteLength(base64String));
        },
        openConversationPopout() {
            if (!this.selectedPeer) return;
            const destinationHash = this.selectedPeer.destination_hash || "";
            const encodedHash = encodeURIComponent(destinationHash);
            const url = `${window.location.origin}${window.location.pathname}#/popout/messages/${encodedHash}`;
            window.open(url, "_blank", "width=960,height=720,noopener");
        },
        async onStartCall() {
            try {
                await window.api.post(apiPath(`/telephone/call/${this.selectedPeer.destination_hash}`));
            } catch (e) {
                const message = e.response?.data?.message ?? this.$t("call.failed_to_initiate_call");
                DialogUtils.alert(message);
            }
        },
        collectImageFilesFromDataTransfer(dt) {
            return collectImagesFromDataTransfer(dt);
        },
        attachPastedOrDroppedImageFiles(imageBlobs, idPrefix) {
            const t = Date.now();
            imageBlobs.forEach((file, idx) => {
                let f = file;
                const ext = (file.type.split("/")[1] || "png").replace("jpeg", "jpg");
                if (!file.name || file.name === "image.png" || file.name === "image.jpeg") {
                    f = new File([file], `${idPrefix}-${t}-${idx}.${ext}`, { type: file.type });
                }
                this.onImageSelected(f);
            });
        },
        onMessagePaste(event) {
            const imageBlobs = extractClipboardImageFiles(event);
            if (imageBlobs.length === 0) {
                return;
            }
            event.preventDefault();
            this.attachPastedOrDroppedImageFiles(imageBlobs, "paste");
        },
        onComposerImageDragOver(event) {
            event.preventDefault();
            if (this.isTranslatingMessage) {
                return;
            }
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = "copy";
            }
            this.composerImageDropActive = true;
        },
        onComposerImageDragLeave(event) {
            const el = event.currentTarget;
            if (el && event.relatedTarget && el.contains(event.relatedTarget)) {
                return;
            }
            this.composerImageDropActive = false;
        },
        onComposerImageDrop(event) {
            this.composerImageDropActive = false;
            if (this.isTranslatingMessage) {
                return;
            }
            const dt = event.dataTransfer;
            const imageFiles = this.collectImageFilesFromDataTransfer(dt);
            if (imageFiles.length === 0) {
                return;
            }
            this.attachPastedOrDroppedImageFiles(imageFiles, "drop");
        },
        async pasteFromClipboard() {
            const result = await readTextFromClipboard();
            if (!result.ok) {
                if (result.code === "insecure_context") {
                    ToastUtils.error(this.$t("messages.clipboard_read_requires_secure_context"));
                } else {
                    ToastUtils.error(this.$t("messages.failed_read_clipboard"));
                }
                return;
            }
            const text = result.text;
            if (!text) {
                return;
            }
            const input = this.$refs["message-input"];
            if (!input) {
                return;
            }
            const start = input.selectionStart;
            const end = input.selectionEnd;
            const currentText = this.newMessageText || "";
            this.newMessageText = currentText.substring(0, start) + text + currentText.substring(end);

            this.$nextTick(() => {
                input.focus();
                const newCursorPos = start + text.length;
                input.setSelectionRange(newCursorPos, newCursorPos);
                input.style.height = "auto";
                input.style.height = Math.min(input.scrollHeight, 200) + "px";
            });
        },
        onFileInputChange: function (event) {
            const selectedFiles = Array.from(event.target.files || []);
            for (const file of selectedFiles) {
                const looksLikeImage =
                    file?.type?.startsWith("image/") ||
                    /\.(png|jpe?g|gif|webp|bmp|svg|avif|heic|heif)$/i.test(file?.name || "");
                if (looksLikeImage) {
                    this.onImageSelected(file);
                } else {
                    this.newMessageFiles.push(file);
                }
            }
            event.target.value = null;
        },
        clearFileInput: function () {
            this.$refs["file-input"].value = null;
        },
        async removeImageAttachment(index) {
            // remove image
            this.newMessageImages.splice(index, 1);
            this.newMessageImageUrls.splice(index, 1);
        },
        onImageSelected: function (imageBlob) {
            // update selected file
            const index = this.newMessageImages.length;
            this.newMessageImages.push(imageBlob);

            // update image url when file is read
            const fileReader = new FileReader();
            fileReader.onload = (event) => {
                this.newMessageImageUrls[index] = event.target.result;
            };

            // convert image to data url
            fileReader.readAsDataURL(imageBlob);
        },
        onStickerPickerClickOutside() {
            this.isStickerPickerOpen = false;
            this.stickerDropActive = false;
            this.gifDropActive = false;
        },
        toggleStickerPicker() {
            if (!this.isStickerPickerOpen) {
                this.loadUserStickers();
                this.emojiStickerTab = "emoji";
            }
            this.isStickerPickerOpen = !this.isStickerPickerOpen;
        },
        onEmojiPickerClick(event) {
            const unicode = event?.detail?.unicode;
            if (unicode) {
                this.insertEmojiAtCaret(unicode);
            }
        },
        insertEmojiAtCaret(emoji) {
            const ta = this.$refs["message-input"];
            const text = this.newMessageText ?? "";
            if (!ta || typeof ta.selectionStart !== "number") {
                this.newMessageText = text + emoji;
                return;
            }
            const start = ta.selectionStart;
            const end = ta.selectionEnd ?? start;
            this.newMessageText = text.slice(0, start) + emoji + text.slice(end);
            this.$nextTick(() => {
                const el = this.$refs["message-input"];
                if (!el) {
                    return;
                }
                el.focus();
                const pos = start + emoji.length;
                el.setSelectionRange(pos, pos);
            });
        },
        async loadUserStickers() {
            try {
                const r = await window.api.get(apiPath("/stickers"));
                this.userStickers = r.data?.stickers ?? [];
            } catch {
                this.userStickers = [];
            }
            try {
                const r = await window.api.get(apiPath("/sticker-packs"));
                this.userStickerPacks = r.data?.packs ?? [];
            } catch {
                this.userStickerPacks = [];
            }
        },
        stickerImageUrl(stickerId) {
            return apiPath(`/stickers/${stickerId}/image`);
        },
        onStickerPanelDragOver(event) {
            event.preventDefault();
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = "copy";
            }
            this.stickerDropActive = true;
        },
        onStickerPanelDragLeave(event) {
            const el = event.currentTarget;
            if (el && event.relatedTarget && el.contains(event.relatedTarget)) {
                return;
            }
            this.stickerDropActive = false;
        },
        onStickerPanelDrop(event) {
            event.preventDefault();
            this.stickerDropActive = false;
            const files = event.dataTransfer?.files;
            if (files?.length) {
                this.uploadStickerImageFiles(files);
            }
        },
        triggerStickerUploadInput() {
            const input = this.$refs["sticker-upload-input"];
            if (input) input.click();
        },
        onStickerUploadInputChange(event) {
            const files = event.target.files;
            if (files?.length) {
                this.uploadStickerImageFiles(files);
            }
            event.target.value = "";
        },
        mimeToStickerType(mime, name = "") {
            const m = (mime || "").toLowerCase().split(";")[0].trim();
            const map = {
                "image/png": "png",
                "image/jpeg": "jpeg",
                "image/jpg": "jpeg",
                "image/gif": "gif",
                "image/webp": "webp",
                "image/bmp": "bmp",
                "image/x-ms-bmp": "bmp",
                "video/webm": "webm",
                "application/x-tgsticker": "tgs",
            };
            if (map[m]) {
                return map[m];
            }
            const ext = (name.split(".").pop() || "").toLowerCase();
            const extMap = {
                png: "png",
                jpg: "jpeg",
                jpeg: "jpeg",
                gif: "gif",
                webp: "webp",
                bmp: "bmp",
                webm: "webm",
                tgs: "tgs",
            };
            return extMap[ext] || null;
        },
        stickerTypeMaxBytes(type) {
            if (type === "tgs") return 64 * 1024;
            if (type === "webm") return 256 * 1024;
            return 512 * 1024;
        },
        async uploadStickerImageFiles(fileList) {
            const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
            if (files.length === 0) {
                return;
            }
            this.isStickerUploading = true;
            let added = 0;
            let dup = 0;
            let failed = 0;
            try {
                for (const file of files) {
                    const imageType = this.mimeToStickerType(file.type, file.name);
                    if (!imageType) {
                        ToastUtils.error(this.$t("stickers.unsupported_type"));
                        failed++;
                        continue;
                    }
                    if (file.size > this.stickerTypeMaxBytes(imageType)) {
                        ToastUtils.error(this.$t("stickers.file_too_large"));
                        failed++;
                        continue;
                    }
                    try {
                        const buf = await file.arrayBuffer();
                        const imageBytes = Utils.arrayBufferToBase64(buf);
                        const payload = {
                            image_bytes: imageBytes,
                            image_type: imageType,
                            name: null,
                        };
                        if (imageType === "tgs" || imageType === "webm") {
                            payload.strict = true;
                        }
                        if (this.activeStickerPackId !== null) {
                            payload.pack_id = this.activeStickerPackId;
                        }
                        await window.api.post(apiPath("/stickers"), payload);
                        added++;
                    } catch (e) {
                        const err = e?.response?.data?.error;
                        if (err === "duplicate_sticker") {
                            dup++;
                        } else {
                            failed++;
                            console.error(e);
                        }
                    }
                }
                await this.loadUserStickers();
                if (added > 0) {
                    ToastUtils.success(this.$t("stickers.uploaded_count", { count: added }));
                }
                if (dup > 0 && added === 0 && failed === 0) {
                    ToastUtils.info(this.$t("stickers.duplicate"));
                } else if (dup > 0 && added > 0) {
                    ToastUtils.info(this.$t("stickers.duplicate"));
                }
                if (failed > 0 && added === 0 && dup === 0) {
                    ToastUtils.error(this.$t("stickers.save_failed"));
                }
            } finally {
                this.isStickerUploading = false;
            }
        },
        async addStickerFromLibrary(sticker) {
            try {
                const res = await stickersApi.getImage(sticker.id, {
                    responseType: "blob",
                });
                const blob = res.data;
                const ext = sticker.image_type === "jpeg" ? "jpg" : sticker.image_type;
                const mime = blob.type || `image/${sticker.image_type}`;
                const file = new File([blob], `sticker-${sticker.id}.${ext}`, { type: mime });
                this.onImageSelected(file);
                this.isStickerPickerOpen = false;
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("stickers.save_failed"));
            }
        },
        async saveMessageImageToStickers(chatItem) {
            this.messageContextMenu.show = false;
            const msg = chatItem.lxmf_message;
            const img = msg.fields?.image;
            if (!img) {
                return;
            }
            let b64 = img.image_bytes;
            if (!b64) {
                try {
                    const res = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
                        responseType: "arraybuffer",
                    });
                    b64 = Utils.arrayBufferToBase64(res.data);
                } catch (e) {
                    console.error(e);
                    ToastUtils.error(this.$t("stickers.save_failed"));
                    return;
                }
            }
            const imageType = String(img.image_type || "png").replace(/^image\//, "");
            try {
                await window.api.post(apiPath("/stickers"), {
                    image_bytes: b64,
                    image_type: imageType,
                    source_message_hash: msg.hash,
                    name: null,
                });
                ToastUtils.success(this.$t("stickers.saved"));
                await this.loadUserStickers();
            } catch (e) {
                const err = e?.response?.data?.error;
                if (err === "duplicate_sticker") {
                    ToastUtils.info(this.$t("stickers.duplicate"));
                } else {
                    ToastUtils.error(this.$t("stickers.save_failed"));
                }
            }
        },
        onGifsTabSelected() {
            this.emojiStickerTab = "gifs";
            this.loadUserGifs();
        },
        async loadUserGifs() {
            try {
                const r = await window.api.get(apiPath("/gifs"));
                this.userGifs = r.data?.gifs ?? [];
            } catch {
                this.userGifs = [];
            }
        },
        gifImageUrl(gifId) {
            return apiPath(`/gifs/${gifId}/image`);
        },
        onGifPanelDragOver(event) {
            event.preventDefault();
            if (event.dataTransfer) {
                event.dataTransfer.dropEffect = "copy";
            }
            this.gifDropActive = true;
        },
        onGifPanelDragLeave(event) {
            const el = event.currentTarget;
            if (el && event.relatedTarget && el.contains(event.relatedTarget)) {
                return;
            }
            this.gifDropActive = false;
        },
        onGifPanelDrop(event) {
            event.preventDefault();
            this.gifDropActive = false;
            const files = event.dataTransfer?.files;
            if (files?.length) {
                this.uploadGifFiles(files);
            }
        },
        triggerGifUploadInput() {
            const input = this.$refs["gif-upload-input"];
            if (input) input.click();
        },
        onGifUploadInputChange(event) {
            const files = event.target.files;
            if (files?.length) {
                this.uploadGifFiles(files);
            }
            event.target.value = "";
        },
        mimeToGifType(mime, name = "") {
            const m = (mime || "").toLowerCase().split(";")[0].trim();
            const map = {
                "image/gif": "gif",
                "image/webp": "webp",
            };
            if (map[m]) {
                return map[m];
            }
            const ext = (name.split(".").pop() || "").toLowerCase();
            const extMap = { gif: "gif", webp: "webp" };
            return extMap[ext] || null;
        },
        async uploadGifFiles(fileList) {
            const maxBytes = 5 * 1024 * 1024;
            const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
            if (files.length === 0) {
                return;
            }
            this.isGifUploading = true;
            let added = 0;
            let dup = 0;
            let failed = 0;
            try {
                for (const file of files) {
                    if (file.size > maxBytes) {
                        ToastUtils.error(this.$t("gifs.file_too_large"));
                        failed++;
                        continue;
                    }
                    const imageType = this.mimeToGifType(file.type, file.name);
                    if (!imageType) {
                        ToastUtils.error(this.$t("gifs.unsupported_type"));
                        failed++;
                        continue;
                    }
                    try {
                        const buf = await file.arrayBuffer();
                        const imageBytes = Utils.arrayBufferToBase64(buf);
                        await window.api.post(apiPath("/gifs"), {
                            image_bytes: imageBytes,
                            image_type: imageType,
                            name: null,
                        });
                        added++;
                    } catch (e) {
                        const err = e?.response?.data?.error;
                        if (err === "duplicate_gif") {
                            dup++;
                        } else {
                            failed++;
                            console.error(e);
                        }
                    }
                }
                await this.loadUserGifs();
                if (added > 0) {
                    ToastUtils.success(this.$t("gifs.uploaded_count", { count: added }));
                }
                if (dup > 0 && added === 0 && failed === 0) {
                    ToastUtils.info(this.$t("gifs.duplicate"));
                } else if (dup > 0 && added > 0) {
                    ToastUtils.info(this.$t("gifs.duplicate"));
                }
                if (failed > 0 && added === 0 && dup === 0) {
                    ToastUtils.error(this.$t("gifs.save_failed"));
                }
            } finally {
                this.isGifUploading = false;
            }
        },
        async addGifFromLibrary(gif) {
            try {
                const res = await gifsApi.getImage(gif.id, {
                    responseType: "blob",
                });
                const blob = res.data;
                const ext = gif.image_type;
                const mime = blob.type || `image/${gif.image_type}`;
                const file = new File([blob], `gif-${gif.id}.${ext}`, { type: mime });
                this.onImageSelected(file);
                this.isStickerPickerOpen = false;
                window.api.post(apiPath(`/gifs/${gif.id}/use`)).catch(() => {});
                const idx = this.userGifs.findIndex((g) => g.id === gif.id);
                if (idx >= 0) {
                    const updated = { ...this.userGifs[idx], usage_count: (this.userGifs[idx].usage_count || 0) + 1 };
                    this.userGifs.splice(idx, 1);
                    let inserted = false;
                    for (let i = 0; i < this.userGifs.length; i++) {
                        if ((this.userGifs[i].usage_count || 0) <= updated.usage_count) {
                            this.userGifs.splice(i, 0, updated);
                            inserted = true;
                            break;
                        }
                    }
                    if (!inserted) this.userGifs.push(updated);
                }
            } catch (e) {
                console.error(e);
                ToastUtils.error(this.$t("gifs.save_failed"));
            }
        },
        canSaveMessageImageAsGif(chatItem) {
            const img = chatItem?.lxmf_message?.fields?.image;
            if (!img) return false;
            const t = String(img.image_type || "")
                .toLowerCase()
                .replace(/^image\//, "");
            return t === "gif" || t === "webp";
        },
        async saveMessageImageToGifs(chatItem) {
            this.messageContextMenu.show = false;
            const msg = chatItem.lxmf_message;
            const img = msg.fields?.image;
            if (!img) {
                return;
            }
            let b64 = img.image_bytes;
            if (!b64) {
                try {
                    const res = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
                        responseType: "arraybuffer",
                    });
                    b64 = Utils.arrayBufferToBase64(res.data);
                } catch (e) {
                    console.error(e);
                    ToastUtils.error(this.$t("gifs.save_failed"));
                    return;
                }
            }
            const imageType = String(img.image_type || "gif").replace(/^image\//, "");
            try {
                await window.api.post(apiPath("/gifs"), {
                    image_bytes: b64,
                    image_type: imageType,
                    source_message_hash: msg.hash,
                    name: null,
                });
                ToastUtils.success(this.$t("gifs.saved"));
                await this.loadUserGifs();
            } catch (e) {
                const err = e?.response?.data?.error;
                if (err === "duplicate_gif") {
                    ToastUtils.info(this.$t("gifs.duplicate"));
                } else {
                    ToastUtils.error(this.$t("gifs.save_failed"));
                }
            }
        },
        removeFileAttachment: function (file) {
            this.newMessageFiles = this.newMessageFiles.filter((newMessageFile) => {
                return newMessageFile !== file;
            });
        },
        addNewLine: function () {
            // get cursor position for message input
            const input = this.$refs["message-input"];
            const cursorPosition = input.selectionStart;

            // insert a newline character after the cursor position
            const text = this.newMessageText;
            this.newMessageText = text.slice(0, cursorPosition) + "\n" + text.slice(cursorPosition);

            // move cursor to the position after the added newline
            const newCursorPosition = cursorPosition + 1;
            this.$nextTick(() => {
                input.selectionStart = newCursorPosition;
                input.selectionEnd = newCursorPosition;
            });
        },
        onEnterPressed: function () {
            // add new line on mobile
            if (this.isMobile) {
                this.addNewLine();
                return;
            }

            // send message on desktop
            this.sendMessage();
        },
        onShiftEnterPressed: function () {
            this.addNewLine();
        },
        addFilesToMessage: function () {
            this.$refs["file-input"].click();
        },
        findConversation: function (destinationHash) {
            return this.conversations.find((conversation) => {
                return conversation.destination_hash === destinationHash;
            });
        },
        async markConversationAsRead(conversation, { force = false } = {}) {
            if (!conversation?.destination_hash) {
                return;
            }

            const wasUnread = conversation.is_unread === true;
            if (!wasUnread && !force) {
                return;
            }

            // Optimistic UI update, and roll back if the server call fails.
            conversation.is_unread = false;

            try {
                await window.api.post(apiPath(`/lxmf/conversations/${conversation.destination_hash}/mark-as-read`));
                GlobalEmitter.emit(EMITTER_EVENTS.NOTIFICATIONS_CHANGED);
                NotificationUtils.clearMessageNotifications(conversation.destination_hash);
                if (wasUnread && useUnreadStore().unreadConversationsCount > 0) {
                    useUnreadStore().unreadConversationsCount -= 1;
                }
            } catch (e) {
                conversation.is_unread = wasUnread;
                console.log(e);
            }
        },
        toggleSentMessageInfo: function (messageHash) {
            if (this.expandedMessageInfo === messageHash) {
                this.expandedMessageInfo = null;
            } else {
                this.expandedMessageInfo = messageHash;
            }
        },
        toggleReceivedMessageInfo: function (messageHash) {
            if (this.expandedMessageInfo === messageHash) {
                this.expandedMessageInfo = null;
            } else {
                this.expandedMessageInfo = messageHash;
            }
        },
        getMessageInfoLines: function (lxmfMessage, isOutbound) {
            const lines = [];

            if (isOutbound) {
                lines.push(`Created: ${Utils.convertUnixMillisToLocalDateTimeString(lxmfMessage.timestamp * 1000)}`);
            } else {
                lines.push(`Sent: ${Utils.convertUnixMillisToLocalDateTimeString(lxmfMessage.timestamp * 1000)}`);
                lines.push(`Received: ${Utils.convertDateTimeToLocalDateTimeString(new Date(lxmfMessage.created_at))}`);
            }

            lines.push(`Method: ${lxmfMessage.method ?? "unknown"}`);

            if (lxmfMessage.fields?.audio) {
                let audioSize = lxmfMessage.fields.audio.audio_size ?? 0;
                if (!audioSize && lxmfMessage.fields.audio.audio_bytes) {
                    try {
                        audioSize = atob(lxmfMessage.fields.audio.audio_bytes).length;
                    } catch {
                        audioSize = 0;
                    }
                }
                if (audioSize > 0) lines.push(`Audio Attachment: ${this.formatBytes(audioSize)}`);
            }

            if (lxmfMessage.fields?.image) {
                let imageSize = lxmfMessage.fields.image.image_size ?? 0;
                if (!imageSize && lxmfMessage.fields.image.image_bytes) {
                    try {
                        imageSize = atob(lxmfMessage.fields.image.image_bytes).length;
                    } catch {
                        imageSize = 0;
                    }
                }
                if (imageSize > 0) lines.push(`Image Attachment: ${this.formatBytes(imageSize)}`);
            }

            if (lxmfMessage.fields?.file_attachments) {
                let filesLength = 0;
                const fileAttachments = lxmfMessage.fields.file_attachments;
                if (Array.isArray(fileAttachments)) {
                    for (const fileAttachment of fileAttachments) {
                        let fileBytesLength = fileAttachment?.file_size ?? null;
                        if (fileBytesLength == null) {
                            fileBytesLength = 0;
                            if (fileAttachment?.file_bytes) {
                                try {
                                    fileBytesLength = atob(fileAttachment.file_bytes).length;
                                } catch {
                                    fileBytesLength = 0;
                                }
                            }
                        }
                        const size = Number(fileBytesLength);
                        filesLength += Number.isFinite(size) ? size : 0;
                    }
                }
                if (filesLength > 0) lines.push(`File Attachments: ${this.formatBytes(filesLength)}`);
            }

            if (!isOutbound) {
                if (lxmfMessage.quality != null) {
                    lines.push(`Signal Quality: ${lxmfMessage.quality}%`);
                }
                if (lxmfMessage.rssi != null) {
                    lines.push(`RSSI: ${lxmfMessage.rssi}dBm`);
                }
                if (lxmfMessage.snr != null) {
                    lines.push(`SNR: ${lxmfMessage.snr}dB`);
                }
            }

            return lines;
        },
    },
};
</script>

<style scoped>
@reference "../../style.css";
.attachment-card {
    @apply relative flex gap-3 border border-sem-border rounded-2xl p-3 shadow-sm;
    background-color: white;
}
.dark .attachment-card {
    background-color: rgb(24 24 27);
}
.attachment-card__preview {
    @apply w-24 h-24 overflow-hidden rounded-xl bg-sem-surface-muted cursor-pointer;
}
.attachment-card__body {
    @apply flex-1;
}
.attachment-card__title {
    @apply text-sm font-semibold text-sem-fg;
}
.attachment-card__meta {
    @apply text-xs text-sem-fg-muted;
}
.attachment-card__remove {
    @apply absolute top-2 right-2 inline-flex items-center justify-center w-6 h-6 rounded-full bg-sem-surface-muted dark:bg-sem-surface-muted text-sem-fg-muted  hover:bg-sem-danger/10 hover:text-sem-danger;
}
.attachment-chip {
    @apply flex items-center justify-between gap-2 border border-sem-border rounded-full px-3 py-1 text-xs shadow-sm;
    background-color: white;
}
.dark .attachment-chip {
    background-color: rgb(24 24 27);
}
.attachment-chip__remove {
    @apply inline-flex items-center justify-center text-sem-fg-muted hover:text-sem-danger;
}

.compose-emoji-picker {
    width: 100%;
    height: min(320px, 50vh);
    min-height: 220px;
    --border-radius: 0.75rem;
}

.audio-controls-light {
    filter: invert(1) hue-rotate(180deg);
}

.dark .audio-controls-light {
    filter: none;
}

.audio-controls-dark {
    filter: none;
}

.dark .audio-controls-dark {
    filter: invert(1) hue-rotate(180deg);
}
.markdown-content :deep(p) {
    margin: 0.5rem 0;
}

.markdown-content--single-emoji {
    line-height: 1;
}

.markdown-content--single-emoji :deep(p) {
    margin: 0;
    line-height: 1;
}

.markdown-content :deep(strong) {
    font-weight: 700;
}

.markdown-content :deep(em) {
    font-style: italic;
}

.markdown-content :deep(pre) {
    margin: 0.75rem 0;
}

.markdown-content :deep(code) {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}

.markdown-content :deep(h1),
.markdown-content :deep(h2),
.markdown-content :deep(h3) {
    line-height: 1.2;
}

.markdown-content :deep(a) {
    color: #0369a1;
    text-decoration: underline;
    text-underline-offset: 2px;
}

.dark .markdown-content :deep(a) {
    color: #7dd3fc;
}

.markdown-content--outbound-theme :deep(a) {
    color: #075985;
}

.dark .markdown-content--outbound-theme :deep(a) {
    color: #bae6fd;
}

.markdown-content--outbound-solid :deep(a) {
    color: #dbeafe;
}

.scroll-fab-enter-active,
.scroll-fab-leave-active {
    transition:
        opacity 0.15s ease,
        transform 0.15s ease;
}
.scroll-fab-enter-from,
.scroll-fab-leave-to {
    opacity: 0;
}

.reaction-emoji-picker {
    width: 100%;
    height: min(280px, 45vh);
    min-height: 200px;
    --border-radius: 0;
    --border-size: 0;
}
</style>
