<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Call History -->
    <div v-if="callHistory.length > 0 && !activeCall && !isCallEnded" class="space-y-4 max-w-3xl mx-auto w-full">
        <div class="w-full border-b border-sem-border p-0! overflow-hidden">
            <div class="px-5 py-4 border-b border-sem-border flex flex-col gap-4 bg-transparent">
                <div class="flex justify-between items-center">
                    <div class="flex items-center gap-2">
                        <div class="p-1.5 bg-sem-surface-muted/50 rounded-lg">
                            <MaterialDesignIcon icon-name="history" class="size-4 text-sem-fg-muted" />
                        </div>
                        <h3 class="text-xs font-bold text-sem-fg-muted uppercase tracking-widest">Call History</h3>
                    </div>
                    <button
                        type="button"
                        class="text-[10px] text-sem-fg-muted hover:text-sem-danger font-bold uppercase tracking-wider transition-colors bg-sem-surface px-2 py-1 rounded-md border border-sem-border"
                        @click="clearHistory"
                    >
                        {{ $t("app.clear_history") }}
                    </button>
                </div>
                <SearchInput
                    v-model="callHistorySearch"
                    compact
                    :placeholder="$t('call.search_history')"
                    @input="onCallHistorySearchInput"
                />
            </div>
            <ul class="divide-y divide-sem-border">
                <li
                    v-for="entry in callHistory"
                    :key="entry.id"
                    class="px-5 py-4 hover:bg-sem-info/10 transition-colors group"
                >
                    <div class="flex items-center space-x-4">
                        <div class="relative shrink-0">
                            <LxmfUserIcon
                                :custom-image="
                                    entry.contact_image || getContactByHash(entry.remote_identity_hash)?.custom_image
                                "
                                :icon-name="entry.remote_icon ? entry.remote_icon.icon_name : ''"
                                :icon-foreground-colour="entry.remote_icon ? entry.remote_icon.foreground_colour : ''"
                                :icon-background-colour="entry.remote_icon ? entry.remote_icon.background_colour : ''"
                                icon-class="size-10"
                            />
                            <div
                                class="absolute -bottom-1 -right-1 bg-sem-surface rounded-full p-0.5 shadow-xs border border-sem-border shrink-0 flex items-center justify-center size-5"
                            >
                                <MaterialDesignIcon
                                    :icon-name="entry.is_incoming ? 'phone-incoming' : 'phone-outgoing'"
                                    :class="entry.is_incoming ? 'text-sem-accent' : 'text-sem-success'"
                                    class="size-3"
                                />
                            </div>
                        </div>

                        <div class="flex-1 min-w-0">
                            <div class="flex items-center justify-between">
                                <div class="text-sm font-bold text-sem-fg truncate">
                                    {{ entry.remote_identity_name || $t("call.unknown") }}
                                </div>
                                <div class="text-[10px] text-sem-fg-muted font-mono shrink-0">
                                    {{ entry.timestamp ? formatDateTime(entry.timestamp * 1000) : "" }}
                                </div>
                            </div>

                            <div class="flex items-center justify-between mt-0.5">
                                <div class="min-w-0">
                                    <div class="flex items-center gap-2 text-[10px] text-sem-fg-muted">
                                        <span class="capitalize">{{ entry.status }}</span>
                                        <span v-if="entry.duration_seconds > 0" class="text-sem-fg-muted">•</span>
                                        <span v-if="entry.duration_seconds > 0">{{
                                            formatDuration(entry.duration_seconds)
                                        }}</span>
                                    </div>
                                    <div
                                        class="text-[10px] font-mono text-sem-fg-muted truncate mt-0.5 cursor-pointer hover:text-sem-accent transition-colors"
                                        :title="
                                            entry.remote_telephony_hash ||
                                            entry.remote_destination_hash ||
                                            entry.remote_identity_hash
                                        "
                                        @click.stop="
                                            copyHash(
                                                entry.remote_telephony_hash ||
                                                    entry.remote_destination_hash ||
                                                    entry.remote_identity_hash
                                            )
                                        "
                                    >
                                        {{
                                            formatDestinationHash(
                                                entry.remote_telephony_hash ||
                                                    entry.remote_destination_hash ||
                                                    entry.remote_identity_hash
                                            )
                                        }}
                                    </div>
                                </div>

                                <div
                                    class="flex items-center gap-1.5 opacity-100 transition-opacity shrink-0 ml-4 lg:opacity-0 lg:group-hover:opacity-100"
                                >
                                    <button
                                        v-if="!entry.is_contact"
                                        type="button"
                                        class="p-1.5 rounded-lg text-sem-fg-muted hover:text-sem-accent hover:bg-sem-info/10 transition-all shrink-0"
                                        title="Add to contacts"
                                        @click="addContactFromHistory(entry)"
                                    >
                                        <MaterialDesignIcon icon-name="account-plus" class="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        class="p-1.5 rounded-lg text-sem-fg-muted hover:text-sem-danger hover:bg-sem-danger/10 transition-all shrink-0"
                                        :title="$t('common.block')"
                                        @click="blockIdentity(entry.remote_identity_hash)"
                                    >
                                        <MaterialDesignIcon icon-name="account-remove" class="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        class="p-1.5 rounded-lg text-sem-fg-muted hover:text-sem-accent hover:bg-sem-info/10 transition-all shrink-0"
                                        :title="$t('contacts.send_message')"
                                        @click="openMessageFromHistory(entry)"
                                    >
                                        <MaterialDesignIcon icon-name="message-text-outline" class="size-4" />
                                    </button>
                                    <button
                                        type="button"
                                        class="flex items-center gap-1.5 px-3 py-1 bg-sem-action-primary text-sem-action-primary-text rounded-lg text-[10px] font-bold hover:bg-sem-action-primary-hover transition-all shadow-md shadow-sem-action-primary/10 shrink-0"
                                        @click="
                                            destinationHash =
                                                entry.remote_telephony_hash ||
                                                entry.remote_destination_hash ||
                                                entry.remote_identity_hash;
                                            activeTab = 'phone';
                                            $nextTick(() => call(destinationHash));
                                        "
                                    >
                                        <MaterialDesignIcon icon-name="phone" class="size-3" />
                                        {{ $t("call.call_back") }}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                </li>
            </ul>
            <div v-if="hasMoreCallHistory" class="p-4 border-t border-sem-border text-center bg-sem-surface-muted/30">
                <button
                    type="button"
                    class="text-xs font-bold text-sem-accent hover:underline uppercase tracking-wider"
                    @click="loadMoreCallHistory"
                >
                    {{ $t("call.load_more") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SearchInput from "../SearchInput.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";

const callHistorySearch = defineModel("callHistorySearch", {
    validator: (value) => value == null || typeof value === "string",
});
const destinationHash = defineModel("destinationHash", {
    validator: (value) => value == null || typeof value === "string",
});
const activeTab = defineModel("activeTab", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    callHistory: {
        type: Array,
        required: true,
    },
    activeCall: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
    isCallEnded: {
        type: Boolean,
        required: true,
    },
    hasMoreCallHistory: {
        type: Boolean,
        required: true,
    },
    clearHistory: {
        type: Function,
        required: true,
    },
    onCallHistorySearchInput: {
        type: Function,
        required: true,
    },
    getContactByHash: {
        type: Function,
        required: true,
    },
    formatDateTime: {
        type: Function,
        required: true,
    },
    formatDuration: {
        type: Function,
        required: true,
    },
    copyHash: {
        type: Function,
        required: true,
    },
    formatDestinationHash: {
        type: Function,
        required: true,
    },
    addContactFromHistory: {
        type: Function,
        required: true,
    },
    blockIdentity: {
        type: Function,
        required: true,
    },
    openMessageFromHistory: {
        type: Function,
        required: true,
    },
    loadMoreCallHistory: {
        type: Function,
        required: true,
    },
    call: {
        type: Function,
        required: true,
    },
});
</script>
