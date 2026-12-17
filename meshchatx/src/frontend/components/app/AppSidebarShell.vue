<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- sidebar -->
    <div
        class="absolute inset-y-0 left-0 z-70 transform transition-all duration-300 ease-in-out sm:relative sm:inset-auto sm:z-0 sm:flex sm:translate-x-0"
        :class="[
            isSidebarOpen ? 'translate-x-0' : '-translate-x-full',
            isSidebarCollapsed ? 'w-14' : 'w-80 md:max-lg:w-64 lg:w-80',
        ]"
    >
        <div class="flex h-full w-full flex-col overflow-y-auto border-r border-sem-border bg-sem-canvas">
            <AppSidebarCollapseToggle
                v-model:is-sidebar-collapsed="isSidebarCollapsed"
                :is-sidebar-nav-editing="isSidebarNavEditing"
                :save-sidebar-nav-layout="saveSidebarNavLayout"
            />

            <!-- mobile-only quick settings row (theme + language) -->
            <div class="sm:hidden flex items-center justify-between gap-2 px-3 py-2 border-b border-sem-border">
                <button
                    type="button"
                    class="flex items-center gap-2 flex-1 rounded-lg px-2 py-1.5 text-sm font-medium text-sem-fg hover:bg-sem-surface-muted transition-colors"
                    :title="themeToggleTitle"
                    @click="toggleTheme"
                >
                    <MaterialDesignIcon :icon-name="themeToggleIcon" class="w-5 h-5 shrink-0" />
                    <span class="truncate">{{ themeToggleTitle }}</span>
                </button>
                <LanguageSelector @language-change="onLanguageChange" />
            </div>

            <template v-if="useGroupedAppSidebar">
                <AppSidebarNav
                    :primary-nav-groups="primaryNavGroups"
                    :more-nav-items="moreNavItems"
                    :is-collapsed="isSidebarCollapsed"
                    :is-editing="isSidebarNavEditing"
                    :is-showing-more-nav="isShowingMoreNav"
                    :unread-conversations-count="unreadConversationsCount"
                    :relay-chat-unread-count="relayChatUnreadCount"
                    :missed-calls-count="missedCallsCount"
                    @more-toggle="onMoreNavToggle"
                    @edit-start="enterSidebarNavEdit"
                    @nav-reorder="onSidebarNavReorder"
                />
            </template>
            <AppSidebarClassicNav
                v-else
                :nav-items="visibleNavItems"
                :is-collapsed="isSidebarCollapsed"
                :is-editing="isSidebarNavEditing"
                :unread-conversations-count="unreadConversationsCount"
                :relay-chat-unread-count="relayChatUnreadCount"
                :missed-calls-count="missedCallsCount"
                @edit-start="enterSidebarNavEdit"
                @nav-reorder="onSidebarNavReorder"
            />

            <div>
                <AppSidebarAccountFooter
                    v-if="config && useGroupedAppSidebar"
                    :config="config"
                    :display-name="displayName"
                    :identity-label="identitySidebarLabel"
                    :last-announced-label="lastAnnouncedSidebarLabel"
                    :is-collapsed="isSidebarCollapsed"
                    @update:display-name="onDisplayNameUpdate"
                    @save-identity="flushIdentitySave"
                    @send-announce="sendAnnounce"
                    @announce-interval-change="onAnnounceIntervalChange"
                    @copy-value="copyValue"
                    @open-lxmf-qr="openLxmfQr"
                />
                <AppSidebarClassicFooter
                    v-else-if="config"
                    :config="config"
                    :display-name="displayName"
                    :identity-label="identitySidebarLabel"
                    :last-announced-label="lastAnnouncedSidebarLabel"
                    :is-collapsed="isSidebarCollapsed"
                    @update:display-name="onDisplayNameUpdate"
                    @save-identity="flushIdentitySave"
                    @send-announce="sendAnnounce"
                    @announce-interval-change="onAnnounceIntervalChange"
                    @copy-value="copyValue"
                    @open-lxmf-qr="openLxmfQr"
                />

                <div v-if="appInfo?.version" class="shrink-0 border-t border-sem-border bg-sem-canvas">
                    <RouterLink
                        :to="{ name: 'about' }"
                        class="flex items-center gap-2 py-2 text-[10px] font-mono text-sem-fg-muted transition-colors hover:text-sem-fg text-sem-fg-muted dark:hover:text-sem-fg-secondary focus-ring-inset"
                        :class="isSidebarCollapsed ? 'justify-center px-0' : 'justify-start px-3'"
                        data-testid="sidebar-app-version"
                        :title="sidebarVersionTitle"
                    >
                        <MaterialDesignIcon v-if="isSidebarCollapsed" icon-name="information-outline" class="size-4" />
                        <template v-else>
                            <span>{{ sidebarVersionLabel }}</span>
                            <span
                                v-if="sidebarChannelLabel"
                                class="inline-flex h-4 items-center rounded-xs px-1.5 text-[9px] font-black uppercase tracking-tighter"
                                :class="sidebarChannelBadgeClass"
                                data-testid="sidebar-channel-badge"
                            >
                                {{ sidebarChannelLabel }}
                            </span>
                        </template>
                    </RouterLink>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LanguageSelector from "../LanguageSelector.vue";
import AppSidebarCollapseToggle from "./AppSidebarCollapseToggle.vue";
import AppSidebarAccountFooter from "../layout/AppSidebarAccountFooter.vue";
import AppSidebarNav from "../layout/AppSidebarNav.vue";
import AppSidebarClassicNav from "../layout/AppSidebarClassicNav.vue";
import AppSidebarClassicFooter from "../layout/AppSidebarClassicFooter.vue";

defineProps({
    isSidebarOpen: {
        type: Boolean,
        required: true,
    },
    isSidebarNavEditing: {
        type: Boolean,
        required: true,
    },
    saveSidebarNavLayout: {
        type: Function,
        required: true,
    },
    themeToggleTitle: {
        type: String,
        required: true,
    },
    themeToggleIcon: {
        type: String,
        required: true,
    },
    toggleTheme: {
        type: Function,
        required: true,
    },
    onLanguageChange: {
        type: Function,
        required: true,
    },
    useGroupedAppSidebar: {
        type: Boolean,
        required: true,
    },
    primaryNavGroups: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    moreNavItems: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    isShowingMoreNav: {
        type: Boolean,
        required: true,
    },
    unreadConversationsCount: {
        type: Number,
        required: true,
    },
    relayChatUnreadCount: {
        type: Number,
        required: true,
    },
    missedCallsCount: {
        type: Number,
        required: true,
    },
    onMoreNavToggle: {
        type: Function,
        required: true,
    },
    enterSidebarNavEdit: {
        type: Function,
        required: true,
    },
    onSidebarNavReorder: {
        type: Function,
        required: true,
    },
    visibleNavItems: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    config: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    displayName: {
        validator: (value) => value == null || typeof value === "string",
    },
    identitySidebarLabel: {
        type: String,
        required: true,
    },
    lastAnnouncedSidebarLabel: {
        type: String,
        required: true,
    },
    onDisplayNameUpdate: {
        type: Function,
        required: true,
    },
    flushIdentitySave: {
        type: Function,
        required: true,
    },
    sendAnnounce: {
        type: Function,
        required: true,
    },
    onAnnounceIntervalChange: {
        type: Function,
        required: true,
    },
    copyValue: {
        type: Function,
        required: true,
    },
    openLxmfQr: {
        type: Function,
        required: true,
    },
    appInfo: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    sidebarVersionTitle: {
        type: String,
        required: true,
    },
    sidebarVersionLabel: {
        type: String,
        required: true,
    },
    sidebarChannelLabel: {
        type: String,
        required: true,
    },
    sidebarChannelBadgeClass: {
        type: String,
        required: true,
    },
});

const isSidebarCollapsed = defineModel("isSidebarCollapsed", {
    type: Boolean,
    required: true,
});
</script>
