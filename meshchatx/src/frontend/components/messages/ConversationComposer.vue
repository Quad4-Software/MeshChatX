<!-- SPDX-License-Identifier: 0BSD -->

<template>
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
                        <div v-for="file in newMessageFiles" :key="file.name + file.size" class="attachment-chip">
                            <div class="flex items-center gap-2">
                                <MaterialDesignIcon icon-name="paperclip" class="w-4 h-4 text-sem-fg-muted" />
                                <div class="text-sm text-sem-fg truncate max-w-[160px]">
                                    {{ file.name }}
                                </div>
                                <span class="text-xs text-sem-fg-muted">{{ formatBytes(file.size) }}</span>
                            </div>
                            <button type="button" class="attachment-chip__remove" @click="removeFileAttachment(file)">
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
                                                :icon-name="mobileImageQualityOpen ? 'chevron-up' : 'chevron-down'"
                                                class="size-4 text-sem-fg-muted"
                                            />
                                        </button>
                                        <div v-if="mobileImageQualityOpen" class="border-b border-sem-border/50">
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
                                            <MaterialDesignIcon icon-name="map-marker-question" class="size-4" />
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
                            ref="messageInput"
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
                                    ref="stickerUploadInput"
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
                                    ref="gifUploadInput"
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
                    <MaterialDesignIcon icon-name="translate" class="size-4 text-sem-info shrink-0 self-center" />
                    <label class="text-xs font-semibold text-sem-info shrink-0 self-center">{{
                        $t("messages.translate_select_target")
                    }}</label>
                    <select
                        v-model="translateTargetModalValue"
                        class="flex-1 min-w-0 min-h-[2.25rem] sm:min-h-0 text-sm rounded-lg border border-sem-border/90 bg-sem-surface px-2.5 py-1.5 text-sem-fg"
                        :aria-label="$t('messages.translate_select_target')"
                    >
                        <option v-for="opt in translateTargetSelectOptions" :key="`c-${opt.value}`" :value="opt.value">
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
                    <p v-if="!translateTargetSelectOptions.length" class="w-full text-xs text-sem-warning -mt-0.5">
                        {{ $t("messages.translate_no_languages") }}
                    </p>
                </div>

                <!-- hidden AddImageButton keeps the addImage(quality) API the
                             paperclip menu calls; its own button is not shown. -->
                <div class="hidden">
                    <AddImageButton ref="addImageButton" @add-image="onImageSelected" />
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import AddAudioButton from "./composer/AddAudioButton.vue";
import SendMessageButton from "./composer/SendMessageButton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import AddImageButton from "./composer/AddImageButton.vue";
import AudioWaveformPlayer from "./AudioWaveformPlayer.vue";
import StickerView from "../stickers/StickerView.vue";
import InViewAnimatedImg from "./InViewAnimatedImg.vue";
import "emoji-picker-element";

const newMessageText = defineModel("newMessageText", {
    validator: (value) => value == null || typeof value === "string",
});
const mobileImageQualityOpen = defineModel("mobileImageQualityOpen", {
    validator: (value) => value == null || typeof value === "boolean",
});
const emojiStickerTab = defineModel("emojiStickerTab", {
    validator: (value) => value == null || typeof value === "string",
});
const activeStickerPackId = defineModel("activeStickerPackId", {
    validator: (value) => value == null || typeof value === "number" || typeof value === "string",
});
const translateTargetModalValue = defineModel("translateTargetModalValue", {
    validator: (value) => value == null || typeof value === "string",
});
const newMessageDeliveryMethod = defineModel("newMessageDeliveryMethod", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    composerChromeStyle: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isSelectedPeerBlocked: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    newMessageImages: {
        validator: (value) => Array.isArray(value),
    },
    newMessageImageUrls: {
        validator: (value) => Array.isArray(value),
    },
    newMessageAudio: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    newMessageFiles: {
        validator: (value) => Array.isArray(value),
    },
    formatBytes: {
        validator: (value) => typeof value === "function",
    },
    openImage: { validator: (value) => typeof value === "function" },
    removeImageAttachment: { validator: (value) => typeof value === "function" },
    removeAudioAttachment: { validator: (value) => typeof value === "function" },
    removeFileAttachment: { validator: (value) => typeof value === "function" },
    onStickerPickerClickOutside: { validator: (value) => typeof value === "function" },
    closeMobileAttachmentMenu: { validator: (value) => typeof value === "function" },
    toggleMobileAttachmentMenu: { validator: (value) => typeof value === "function" },
    showMobileAttachmentMenu: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    onMobileAttachImageQuality: { validator: (value) => typeof value === "function" },
    onMobileAttachVideo: { validator: (value) => typeof value === "function" },
    onMobileShareLocation: { validator: (value) => typeof value === "function" },
    onMobileRequestLocation: { validator: (value) => typeof value === "function" },
    onMobileAttachFiles: { validator: (value) => typeof value === "function" },
    onMobileTranslate: { validator: (value) => typeof value === "function" },
    hasTranslator: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    isTranslatingMessage: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    composeInputPlaceholder: {
        validator: (value) => value == null || typeof value === "string",
    },
    onEnterPressed: { validator: (value) => typeof value === "function" },
    onShiftEnterPressed: { validator: (value) => typeof value === "function" },
    onMessagePaste: { validator: (value) => typeof value === "function" },
    isRecordingAudioAttachment: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    startRecordingAudioAttachment: { validator: (value) => typeof value === "function" },
    stopRecordingAudioAttachment: { validator: (value) => typeof value === "function" },
    audioAttachmentRecordingDuration: {
        validator: (value) => value == null || typeof value === "number",
    },
    toggleStickerPicker: { validator: (value) => typeof value === "function" },
    isStickerPickerOpen: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    stickerDropActive: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    gifDropActive: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    emojiPickerDataUrl: {
        validator: (value) => value == null || typeof value === "string",
    },
    emojiPickerThemeClass: {
        validator: (value) => value == null || typeof value === "string",
    },
    onEmojiPickerClick: { validator: (value) => typeof value === "function" },
    onStickerPanelDragOver: { validator: (value) => typeof value === "function" },
    onStickerPanelDragLeave: { validator: (value) => typeof value === "function" },
    onStickerPanelDrop: { validator: (value) => typeof value === "function" },
    onStickerUploadInputChange: { validator: (value) => typeof value === "function" },
    userStickerPacks: {
        validator: (value) => Array.isArray(value),
    },
    visibleStickers: {
        validator: (value) => Array.isArray(value),
    },
    stickerImageUrl: { validator: (value) => typeof value === "function" },
    addStickerFromLibrary: { validator: (value) => typeof value === "function" },
    isStickerUploading: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    triggerStickerUploadInput: { validator: (value) => typeof value === "function" },
    onGifsTabSelected: { validator: (value) => typeof value === "function" },
    onGifPanelDragOver: { validator: (value) => typeof value === "function" },
    onGifPanelDragLeave: { validator: (value) => typeof value === "function" },
    onGifPanelDrop: { validator: (value) => typeof value === "function" },
    onGifUploadInputChange: { validator: (value) => typeof value === "function" },
    userGifs: {
        validator: (value) => Array.isArray(value),
    },
    gifImageUrl: { validator: (value) => typeof value === "function" },
    addGifFromLibrary: { validator: (value) => typeof value === "function" },
    isGifUploading: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    triggerGifUploadInput: { validator: (value) => typeof value === "function" },
    canSendMessage: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    selectedPeer: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    canGeneratePaperMessage: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    sendMessagePathfindingTooltip: {
        validator: (value) => value == null || typeof value === "string",
    },
    onComposerSendClick: { validator: (value) => typeof value === "function" },
    enableNextSendAsCommandOrRequest: { validator: (value) => typeof value === "function" },
    generatePaperMessageFromComposition: { validator: (value) => typeof value === "function" },
    replyingTo: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    cancelReply: { validator: (value) => typeof value === "function" },
    translateTargetBarOpen: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    translateTargetModalContext: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    translateTargetSelectOptions: {
        validator: (value) => Array.isArray(value),
    },
    isTranslateTargetModalWorking: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    confirmTranslateTargetModal: { validator: (value) => typeof value === "function" },
    closeTranslateTargetModal: { validator: (value) => typeof value === "function" },
    onImageSelected: { validator: (value) => typeof value === "function" },
});

const messageInput = ref(null);
const composerOverlay = ref(null);
const stickerUploadInput = ref(null);
const gifUploadInput = ref(null);
const addImageButton = ref(null);

defineExpose({
    messageInput,
    composerOverlay,
    stickerUploadInput,
    gifUploadInput,
    addImageButton,
});
</script>
