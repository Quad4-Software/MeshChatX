<!-- SPDX-License-Identifier: 0BSD -->

<template>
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
                        :icon-foreground-colour="chat.lxmf_user_icon ? chat.lxmf_user_icon.foreground_colour : ''"
                        :icon-background-colour="chat.lxmf_user_icon ? chat.lxmf_user_icon.background_colour : ''"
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
                        {{ chat.latest_message_preview || chat.latest_message_title || $t("messages.no_messages_yet") }}
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import LxmfUserIcon from "../LxmfUserIcon.vue";

defineEmits(["update:selectedPeer"]);

defineProps({
    latestConversations: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    formatTimeAgo: { type: Function, required: true },
});
</script>
