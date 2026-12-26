<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="selectedHub && selectedRoom"
        class="flex items-center justify-between gap-3 px-2 py-2.5 border-b border-sem-border bg-sem-canvas sm:px-3"
    >
        <div class="flex min-w-0 items-center gap-2">
            <button
                type="button"
                class="md:hidden rounded-lg p-1.5 text-sem-fg-muted hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30"
                :title="$t('relay_chat.back')"
                @click="onBackFromRoom"
            >
                <MaterialDesignIcon icon-name="arrow-left" class="size-5" />
            </button>
            <MaterialDesignIcon icon-name="pound" class="size-5 shrink-0 text-sem-accent" />
            <div class="min-w-0 flex-1">
                <div class="min-w-0 font-semibold truncate leading-tight">{{ selectedRoom }}</div>
                <div
                    class="min-w-0 text-xs text-sem-fg-muted truncate"
                    :title="
                        selectedHub.motd
                            ? `${hubDisplayName(selectedHub)} - ${selectedHub.motd}`
                            : hubDisplayName(selectedHub)
                    "
                >
                    {{ hubDisplayName(selectedHub)
                    }}<template v-if="selectedHub.motd"> · {{ selectedHub.motd }}</template>
                </div>
            </div>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
            <button
                type="button"
                :title="showMembers ? $t('relay_chat.hide_members') : $t('relay_chat.show_members')"
                class="inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-sm font-medium transition"
                :class="
                    showMembers
                        ? 'border-sem-action-primary bg-sem-action-primary/15 text-sem-accent'
                        : 'border-sem-border bg-sem-canvas text-sem-fg hover:bg-sem-surface/60 dark:hover:bg-sem-surface/30'
                "
                @click="showMembers = !showMembers"
            >
                <MaterialDesignIcon icon-name="account-group" class="size-5" />
                <span class="text-xs font-semibold">{{ onlineMembers.length }}</span>
            </button>
            <div class="hidden md:contents">
                <button
                    type="button"
                    :class="btnIcon"
                    :title="$t('relay_chat.search_messages')"
                    @click="showSearch = !showSearch"
                >
                    <MaterialDesignIcon icon-name="magnify" class="size-5" />
                </button>
                <button type="button" :class="btnIcon" :title="$t('relay_chat.chat_prefs')" @click="openChatPrefs">
                    <MaterialDesignIcon icon-name="tune-variant" class="size-5" />
                </button>
                <button
                    v-if="smUp"
                    type="button"
                    data-testid="relay-popout"
                    :class="btnIcon"
                    :title="$t('relay_chat.popout_channel')"
                    @click="popoutChannel"
                >
                    <MaterialDesignIcon icon-name="open-in-new" class="size-5" />
                </button>
                <button type="button" :class="btnIcon" :title="$t('relay_chat.clear_messages')" @click="clearMessages">
                    <MaterialDesignIcon icon-name="broom" class="size-5" />
                </button>
                <button type="button" :class="btnDanger" :title="$t('relay_chat.leave_room')" @click="leaveRoom">
                    <MaterialDesignIcon icon-name="exit-to-app" class="size-5" />
                </button>
            </div>
            <DropDownMenu class="md:hidden shrink-0">
                <template #button>
                    <button
                        type="button"
                        :class="btnIcon"
                        :title="$t('messages.more_actions')"
                        :aria-label="$t('messages.more_actions')"
                    >
                        <MaterialDesignIcon icon-name="dots-horizontal" class="size-5" />
                    </button>
                </template>
                <template #items>
                    <DropDownMenuItem @click="showSearch = !showSearch">
                        <MaterialDesignIcon icon-name="magnify" class="size-5" />
                        <span>{{ $t("relay_chat.search_messages") }}</span>
                    </DropDownMenuItem>
                    <DropDownMenuItem @click="openChatPrefs">
                        <MaterialDesignIcon icon-name="tune-variant" class="size-5" />
                        <span>{{ $t("relay_chat.chat_prefs") }}</span>
                    </DropDownMenuItem>
                    <DropDownMenuItem @click="clearMessages">
                        <MaterialDesignIcon icon-name="broom" class="size-5" />
                        <span>{{ $t("relay_chat.clear_messages") }}</span>
                    </DropDownMenuItem>
                    <DropDownMenuItem @click="leaveRoom">
                        <MaterialDesignIcon icon-name="exit-to-app" class="size-5" />
                        <span>{{ $t("relay_chat.leave_room") }}</span>
                    </DropDownMenuItem>
                </template>
            </DropDownMenu>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";

const showMembers = defineModel("showMembers", { type: Boolean, default: false });
const showSearch = defineModel("showSearch", { type: Boolean, default: false });

defineProps({
    selectedHub: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    selectedRoom: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    onlineMembers: { type: Array, required: true },
    btnIcon: { type: [String, Object], default: null },
    btnDanger: { type: [String, Object], default: null },
    smUp: { type: Boolean, default: false },
    onBackFromRoom: { type: Function, required: true },
    hubDisplayName: { type: Function, required: true },
    openChatPrefs: { type: Function, required: true },
    popoutChannel: { type: Function, required: true },
    clearMessages: { type: Function, required: true },
    leaveRoom: { type: Function, required: true },
});
</script>
