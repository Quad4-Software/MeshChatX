<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col h-full overflow-y-auto bg-sem-canvas/50">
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
                        ref="composeInput"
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
                        class="absolute z-50 left-0 right-0 bottom-full mb-2 bg-sem-surface border border-sem-border rounded-xl shadow-lg"
                    >
                        <div
                            class="dropdown-caret absolute -bottom-[6px] left-5 border-b border-r border-sem-border"
                            aria-hidden="true"
                        ></div>
                        <div class="p-1 space-y-0.5 max-h-[50dvh] overflow-y-auto rounded-xl">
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";

defineEmits(["update:selectedPeer"]);

const composeAddress = defineModel("composeAddress", {
    validator: (value) => value == null || typeof value === "string",
});
const isComposeInputFocused = defineModel("isComposeInputFocused", {
    validator: (value) => value == null || typeof value === "boolean",
});

const composeInput = ref(null);

defineProps({
    focusComposeInput: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    syncPropagationNode: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    propagationSyncOverlayIcon: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    isSyncingPropagationNode: {
        required: true,
        validator: (value) => value == null || typeof value === "boolean",
    },
    propagationSyncResult: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    copyMyAddress: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    latestConversations: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    formatTimeAgo: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    isTranslatingMessage: {
        required: true,
        validator: (value) => value == null || typeof value === "boolean",
    },
    onComposeEnterPressed: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    handleComposeInputUp: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    handleComposeInputDown: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    onComposeInputBlur: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    composeSuggestions: {
        required: true,
        validator: (value) => value == null || Array.isArray(value),
    },
    selectedComposeSuggestionIndex: {
        required: true,
        validator: (value) => value == null || typeof value === "number",
    },
    selectComposeSuggestion: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
    formatDestinationHash: {
        required: true,
        validator: (value) => value == null || typeof value === "function",
    },
});

defineExpose({
    composeInput,
});
</script>
