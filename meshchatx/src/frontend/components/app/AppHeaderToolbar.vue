<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <div
        class="flex w-full min-h-12 sm:min-h-14 flex-wrap items-center gap-0 overflow-x-hidden no-scrollbar pl-2 pr-2 sm:flex-nowrap sm:overflow-x-auto sm:ps-0 sm:pe-3"
    >
        <button
            type="button"
            class="sm:hidden shrink-0 mr-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-sem-fg-muted hover:text-sem-fg"
            @click="isSidebarOpen = !isSidebarOpen"
        >
            <MaterialDesignIcon :icon-name="isSidebarOpen ? 'close' : 'menu'" class="size-6" />
        </button>
        <div class="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial sm:gap-3">
            <div class="hidden shrink-0 justify-start sm:flex sm:w-12 sm:justify-center">
                <div
                    class="flex h-10 w-10 cursor-pointer items-center justify-center overflow-hidden rounded-xl sm:h-12 sm:w-12"
                    @click="onAppNameClick"
                >
                    <img class="h-9 w-9 max-h-full max-w-full object-contain sm:h-11 sm:w-11" :src="logoUrl" alt="" />
                </div>
            </div>
            <div class="hidden min-w-0 leading-tight sm:block">
                <div
                    class="font-semibold cursor-pointer text-sem-fg hover:text-sem-accent transition-colors tracking-tight text-base"
                    @click="onAppNameClick"
                >
                    {{ $t("app.name") }}
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.tagline") }}
                </div>
            </div>
        </div>
        <div class="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1 mr-0 sm:mr-2">
            <button
                type="button"
                class="relative hidden sm:inline-flex rounded-full p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                :title="themeToggleTitle"
                @click="toggleTheme"
            >
                <MaterialDesignIcon :icon-name="themeToggleIcon" class="w-5 h-5" />
            </button>
            <LanguageSelector class="hidden sm:block" @language-change="onLanguageChange" />
            <button
                type="button"
                class="hidden sm:inline-flex rounded-full p-1.5 text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                :title="commandPaletteTitle"
                :aria-label="commandPaletteTitle"
                data-testid="header-command-palette"
                @click="openCommandPalette"
            >
                <MaterialDesignIcon icon-name="magnify" class="w-5 h-5" />
            </button>
            <template v-for="item in topNavItems" :key="item.id">
                <LanguageSelector
                    v-if="item.action === 'languageSelector'"
                    :data-testid="`header-nav-${item.id}`"
                    @language-change="onLanguageChange"
                />
                <button
                    v-else
                    type="button"
                    class="relative inline-flex rounded-full p-2 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:p-1.5 items-center justify-center text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                    :class="{ 'text-sem-accent': $route.name === item.route?.name }"
                    :title="
                        item.action === 'syncMessages'
                            ? isSyncingPropagationNode
                                ? $t('app.syncing')
                                : $t(item.labelKey)
                            : $t(item.labelKey)
                    "
                    :aria-label="
                        item.action === 'syncMessages'
                            ? isSyncingPropagationNode
                                ? $t('app.syncing')
                                : $t(item.labelKey)
                            : $t(item.labelKey)
                    "
                    :data-testid="`header-nav-${item.id}`"
                    @click="onNavItemClick(item)"
                >
                    <span v-if="item.action === 'syncMessages'" class="relative inline-flex size-5">
                        <MaterialDesignIcon icon-name="email-outline" class="size-5" />
                        <MaterialDesignIcon
                            :icon-name="propagationSyncOverlayIcon"
                            class="absolute -top-1 -right-1.5 size-3 rounded-full bg-sem-canvas"
                            :class="{
                                'animate-spin-reverse text-sem-info': isSyncingPropagationNode,
                                'text-sem-success': !isSyncingPropagationNode && propagationSyncResult === 'success',
                                'text-sem-danger': !isSyncingPropagationNode && propagationSyncResult === 'error',
                                'text-sem-fg-muted': !isSyncingPropagationNode && propagationSyncResult == null,
                            }"
                        />
                    </span>
                    <MaterialDesignIcon v-else :icon-name="item.icon" class="w-5 h-5" />
                    <span
                        v-if="navBadgeCount(item) > 0"
                        class="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-sem-action-danger px-1 text-[10px] font-bold leading-none text-sem-action-danger-text"
                    >
                        {{ navBadgeText(item) }}
                    </span>
                </button>
            </template>
            <button
                v-if="inboundDeliveryCount > 0"
                type="button"
                class="sm:hidden rounded-full p-2 min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-sem-warning hover:bg-sem-warning/15 dark:hover:bg-sem-warning/15 transition-colors"
                :title="$t('app.cancel_inbound_deliveries')"
                @click="cancelInboundDeliveries"
            >
                <MaterialDesignIcon icon-name="close-circle-outline" class="w-5 h-5" />
            </button>
            <button
                v-if="inboundDeliveryCount > 0"
                type="button"
                class="hidden sm:flex rounded-full"
                @click="cancelInboundDeliveries"
            >
                <span
                    class="flex items-center text-sem-warning dark:text-sem-warning bg-sem-warning/15 border border-sem-warning dark:border-sem-warning hover:border-sem-warning dark:hover:border-amber-500/60 px-2.5 py-1.5 rounded-full shadow-xs transition"
                >
                    <MaterialDesignIcon icon-name="close-circle-outline" class="size-5" />
                    <span class="hidden sm:inline-block my-auto mx-1 text-sm font-medium">{{
                        $t("app.cancel_inbound_deliveries_count", { count: inboundDeliveryCount })
                    }}</span>
                </span>
            </button>
            <button
                type="button"
                class="inline-flex rounded-full min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 items-center justify-center"
                :title="$t('app.compose')"
                :aria-label="$t('app.compose')"
                data-testid="header-compose"
                @click="composeNewMessage"
            >
                <span
                    class="flex items-center rounded-full border border-sem-action-primary bg-sem-action-primary px-2.5 py-1.5 text-sem-action-primary-text shadow-xs transition hover:bg-sem-action-primary-hover"
                >
                    <MaterialDesignIcon icon-name="email" class="size-5" />
                    <span class="hidden sm:inline-block my-auto mx-1 text-sm font-semibold">{{
                        $t("app.compose")
                    }}</span>
                </span>
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LanguageSelector from "../LanguageSelector.vue";

defineProps({
    logoUrl: {
        type: String,
        required: true,
    },
    onAppNameClick: {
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
    commandPaletteTitle: {
        type: String,
        required: true,
    },
    openCommandPalette: {
        type: Function,
        required: true,
    },
    topNavItems: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    isSyncingPropagationNode: {
        type: Boolean,
        required: true,
    },
    propagationSyncOverlayIcon: {
        type: String,
        required: true,
    },
    propagationSyncResult: {
        validator: (value) => value == null || typeof value === "string",
    },
    onNavItemClick: {
        type: Function,
        required: true,
    },
    navBadgeCount: {
        type: Function,
        required: true,
    },
    navBadgeText: {
        type: Function,
        required: true,
    },
    inboundDeliveryCount: {
        type: Number,
        required: true,
    },
    cancelInboundDeliveries: {
        type: Function,
        required: true,
    },
    composeNewMessage: {
        type: Function,
        required: true,
    },
});

const isSidebarOpen = defineModel("isSidebarOpen", {
    type: Boolean,
    required: true,
});
</script>
