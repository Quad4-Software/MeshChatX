<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div
        :class="{ dark: isDarkTheme }"
        class="h-dvh min-h-0 w-full flex flex-col transition-colors"
        :style="shellCanvasStyle"
    >
        <a v-if="showMainShell" href="#main-content" class="skip-link">{{ $t("app.skip_to_content") }}</a>
        <FatalErrorPage v-if="fatalError" :error="fatalError" />
        <AppShellBanners
            :show-emergency="Boolean(appInfo?.emergency)"
            :emergency-label="$t('app.emergency_mode_active')"
            :show-demo="authStore.demoMode"
            :demo-label="$t('app.demo_mode_active')"
            :show-ws-disconnected="showWsDisconnectedBanner"
            :ws-disconnected-label="backendOfflineBannerLabel"
            :show-backend-recovery-actions="showBackendRecoveryActions"
            :backend-restarting="backendRestarting"
            :restart-backend-label="$t('app.restart_backend')"
            :view-backend-logs-label="$t('app.view_backend_logs')"
            :show-ws-reconnected="wsReconnectedBanner"
            :ws-reconnected-label="$t('app.backend_reconnected')"
            :show-network-starting="showNetworkStartingBanner"
            :network-starting-label="$t('app.network_starting')"
            :show-lan-bind-no-auth="showLanBindNoAuthBanner"
            :lan-bind-no-auth-label="$t('app.lan_bind_no_auth_banner')"
            :dismiss-lan-bind-no-auth-label="$t('app.lan_bind_no_auth_dismiss')"
            :show-insecure-remote-access="showInsecureRemoteAccessBanner"
            :insecure-remote-access-label="$t('app.insecure_remote_access_banner')"
            :dismiss-insecure-remote-access-label="$t('app.lan_bind_no_auth_dismiss')"
            :show-network-degraded="showNetworkDegradedBanner"
            :network-degraded-label="networkDegradedBannerLabel"
            :network-recovering="networkRecovering"
            :recover-network-label="$t('app.recover_network')"
            :open-settings-label="$t('app.open_settings')"
            :show-open-backups="showDatabaseRecoveryActions"
            :open-backups-label="$t('app.open_backups')"
            :auto-recover-label="$t('common.auto_recover')"
            :auto-recovering="databaseAutoRecovering"
            :open-interfaces-label="$t('app.open_interfaces')"
            @restart-backend="onRestartBackend"
            @view-backend-logs="onViewBackendCrashReport"
            @recover-network="onRecoverNetwork"
            @open-settings="onOpenSettingsForRecovery"
            @dismiss-lan-bind-no-auth="onDismissLanBindNoAuthBanner"
            @dismiss-insecure-remote-access="onDismissInsecureRemoteAccessBanner"
            @open-backups="onOpenBackupsForRecovery"
            @auto-recover-database="onAutoRecoverDatabase"
            @open-interfaces="onOpenInterfacesForRecovery"
        />

        <main v-if="$route.name === 'auth'" id="main-content" role="main">
            <RouterView />
        </main>

        <template v-else-if="showMainShell">
            <main
                v-if="isPopoutMode"
                id="main-content"
                class="flex flex-1 h-full w-full overflow-hidden transition-colors"
                :style="shellCanvasStyle"
            >
                <RouterView class="flex-1" />
            </main>

            <template v-else>
                <header
                    class="z-100 flex shrink-0 bg-sem-surface border-sem-border border-b min-h-12 sm:min-h-14 shadow-xs transition-colors pt-[env(safe-area-inset-top,0px)]"
                >
                    <div
                        class="flex w-full min-h-12 sm:min-h-14 flex-wrap items-center gap-0 overflow-x-auto no-scrollbar pl-2 pr-2 sm:flex-nowrap sm:ps-0 sm:pe-3"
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
                                    <img
                                        class="h-9 w-9 max-h-full max-w-full object-contain sm:h-11 sm:w-11"
                                        :src="logoUrl"
                                        alt=""
                                    />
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
                        <div class="flex ml-auto shrink-0 items-center mr-0 sm:mr-2 space-x-1 sm:space-x-2">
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
                                                'text-sem-success':
                                                    !isSyncingPropagationNode && propagationSyncResult === 'success',
                                                'text-sem-danger':
                                                    !isSyncingPropagationNode && propagationSyncResult === 'error',
                                                'text-sem-fg-muted':
                                                    !isSyncingPropagationNode && propagationSyncResult == null,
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
                </header>

                <!-- middle -->
                <div
                    ref="middle"
                    class="relative flex flex-1 w-full overflow-hidden transition-colors"
                    :style="shellCanvasStyle"
                >
                    <!-- sidebar backdrop for mobile -->
                    <div
                        v-if="isSidebarOpen"
                        class="absolute inset-0 z-65 bg-black/20 backdrop-blur-xs sm:hidden"
                        @click="isSidebarOpen = false"
                    ></div>

                    <!-- sidebar -->
                    <div
                        class="absolute inset-y-0 left-0 z-70 transform transition-all duration-300 ease-in-out sm:relative sm:inset-auto sm:z-0 sm:flex sm:translate-x-0"
                        :class="[
                            isSidebarOpen ? 'translate-x-0' : '-translate-x-full',
                            isSidebarCollapsed ? 'w-14' : 'w-80 md:max-lg:w-64 lg:w-80',
                        ]"
                    >
                        <div
                            class="flex h-full w-full flex-col overflow-y-auto border-r border-sem-border bg-sem-canvas"
                        >
                            <!-- toggle button for desktop (h-10 aligns with Messages/Nomad collapse rows) -->
                            <div
                                class="h-10 shrink-0 items-center gap-1 border-b border-sem-border px-2"
                                :class="[
                                    isSidebarNavEditing && !isSidebarCollapsed ? 'flex' : 'hidden sm:flex',
                                    isSidebarCollapsed ? 'justify-center' : 'justify-end',
                                ]"
                            >
                                <button
                                    v-if="isSidebarNavEditing && !isSidebarCollapsed"
                                    type="button"
                                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted transition-colors"
                                    data-testid="sidebar-nav-layout-save"
                                    :title="$t('common.save')"
                                    :aria-label="$t('common.save')"
                                    @click="saveSidebarNavLayout"
                                >
                                    <MaterialDesignIcon icon-name="content-save" class="size-5" />
                                </button>
                                <button
                                    type="button"
                                    class="p-1.5 rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted transition-colors hidden sm:inline-flex"
                                    @click="isSidebarCollapsed = !isSidebarCollapsed"
                                >
                                    <MaterialDesignIcon
                                        :icon-name="isSidebarCollapsed ? 'chevron-right' : 'chevron-left'"
                                        class="size-5"
                                    />
                                </button>
                            </div>

                            <!-- mobile-only quick settings row (theme + language) -->
                            <div
                                class="sm:hidden flex items-center justify-between gap-2 px-3 py-2 border-b border-sem-border"
                            >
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
                                        <MaterialDesignIcon
                                            v-if="isSidebarCollapsed"
                                            icon-name="information-outline"
                                            class="size-4"
                                        />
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

                    <main id="main-content" class="flex flex-1 min-w-0 overflow-hidden">
                        <RouterView v-slot="{ Component, route }" class="flex-1 min-w-0 h-full bg-sem-canvas">
                            <template v-if="Component">
                                <KeepAlive>
                                    <component
                                        :is="Component"
                                        v-if="route.meta.keepAlive"
                                        :key="route.name"
                                        class="flex-1 min-w-0 h-full bg-sem-canvas"
                                    />
                                </KeepAlive>
                                <Transition name="route-view-fade" mode="out-in">
                                    <component
                                        :is="Component"
                                        v-if="!route.meta.keepAlive"
                                        :key="route.meta.stableKey ? route.name : route.fullPath"
                                        class="flex-1 min-w-0 h-full bg-sem-canvas"
                                    />
                                </Transition>
                            </template>
                        </RouterView>
                    </main>
                </div>
            </template>
        </template>
        <CallOverlay
            v-if="
                (activeCall || isCallEnded || wasDeclined || initiationStatus) &&
                !$route.meta.isPopout &&
                (!['call', 'call-popout'].includes($route.name) || activeCallTab !== 'phone') &&
                (!config?.desktop_open_calls_in_separate_window || !DesktopUtils.isDesktop())
            "
            :active-call="activeCall || lastCall"
            :is-ended="isCallEnded"
            :was-declined="wasDeclined"
            :voicemail-status="voicemailStatus"
            :initiation-status="initiationStatus"
            :initiation-target-hash="initiationTargetHash"
            :initiation-target-name="initiationTargetName"
            @hangup="onOverlayHangup"
            @toggle-mic="onToggleMic"
            @toggle-speaker="onToggleSpeaker"
        />
        <Toast />
        <ConfirmDialog />
        <PromptDialog />
        <CommandPalette ref="commandPalette" />
        <IntegrityWarningModal />
        <ChangelogModal ref="changelogModal" :app-version="appInfo?.version" />
        <ChannelPromptModal ref="channelPromptModal" />
        <TutorialModal ref="tutorialModal" />
        <AndroidStorageChoicePrompt
            ref="androidStorageUpgradePrompt"
            variant="upgrade"
            @completed="onAndroidStorageUpgradeCompleted"
        />
        <PostInstallPromptHost ref="postInstallPromptHost" />
        <ReticulumConfigChoicePrompt />

        <!-- LXMF QR modal -->
        <div
            v-if="showLxmfQr"
            class="fixed inset-0 z-190 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
            @click.self="showLxmfQr = false"
        >
            <div class="w-full max-w-sm bg-sem-surface rounded-2xl shadow-2xl overflow-hidden">
                <div class="px-4 py-3 border-b border-sem-border flex items-center justify-between">
                    <h3 class="text-sm font-semibold text-sem-fg">Identity QR (LXMA)</h3>
                    <button
                        type="button"
                        class="text-sem-fg-muted hover:text-sem-fg transition-colors"
                        @click="showLxmfQr = false"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-4 space-y-3">
                    <div class="flex justify-center">
                        <img
                            v-if="lxmfQrDataUrl"
                            :src="lxmfQrDataUrl"
                            alt="LXMF QR"
                            class="w-48 h-48 bg-sem-surface rounded-xl border border-sem-border"
                        />
                    </div>
                    <div
                        v-if="config?.lxmf_address_hash"
                        class="text-xs font-mono text-sem-fg-secondary text-center wrap-break-word"
                    >
                        {{ getMyIdentityUri() }}
                    </div>
                    <div class="flex justify-center">
                        <button
                            type="button"
                            class="px-3 py-1.5 text-xs font-semibold text-sem-accent hover:underline"
                            @click="copyIdentityUri"
                        >
                            {{ $t("common.copy") }}
                        </button>
                    </div>
                </div>
            </div>
        </div>

        <!-- identity switching overlay -->
        <AppIdentitySwitchOverlay :show="isSwitchingIdentity" :logo-url="logoUrl" />
    </div>
</template>

<script>
import { mapStores } from "pinia";
import { useAuthStore } from "../js/stores/authStore";
import { useNetworkStore } from "../js/stores/networkStore";
import { useConfigStore } from "../js/stores/configStore";
import { useInterfaceChangesStore } from "../js/stores/interfaceChangesStore.js";
import { useUnreadStore } from "../js/stores/unreadStore";
import { useIdentityStore } from "../js/stores/identityStore";
import { getCurrentInstance, watch } from "vue";
import { prewarmEmojiPicker } from "../js/emojiPickerPrewarm.js";
import SidebarLink from "./SidebarLink.vue";
import DialogUtils from "../js/DialogUtils";
import LiveTransport from "../js/liveTransport.js";
import { installWsLiveSync } from "../js/wsLiveSync.js";
import { useWsDisconnectBanner } from "../js/app/useWsDisconnectBanner.js";
import { applyAuthStatusToStores, fetchAuthStatus } from "../js/authSessionSync.js";
import { countRelayMentions } from "../js/relayMentionCount.js";
import { isRetryableHttpError } from "../js/httpRetry.js";
import Utils from "../js/Utils";
import GlobalEmitter from "../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../js/constants";
import * as notificationsApi from "../js/api/notifications.js";
import NotificationUtils from "../js/NotificationUtils";
import NotificationSoundUtils from "../js/NotificationSoundUtils";
import {
    deliverySourceHash,
    isUserFacingLxmfDeliveryMessage,
    shouldPlayMessageSound,
    shouldShowOsMessageNotification,
} from "../js/notificationPolicy.js";
import { listOpenDestinationHashes, subscribeOpenDestinationHashes } from "../js/activeConversationStore.js";
import LxmfUserIcon from "./LxmfUserIcon.vue";
import Toast from "./Toast.vue";
import ConfirmDialog from "./ConfirmDialog.vue";
import PromptDialog from "./PromptDialog.vue";
import ToastUtils from "../js/ToastUtils";
import {
    CLIENT_HEAP_SAMPLE_INTERVAL_MS,
    MEMORY_WARNING_TOAST_KEY,
    evaluateClientHeapSample,
    handleHealthWarningPayload,
    markMemoryWarningDismissed,
    showMemoryWarningToastIfNeeded,
} from "../js/healthMemoryWarning.js";
import { showDatabaseHealthIssuesToastIfNeeded, resetDatabaseHealthWarningState } from "../js/databaseHealthWarning.js";
import MaterialDesignIcon from "./MaterialDesignIcon.vue";
import QRCode from "qrcode";
import LanguageSelector from "./LanguageSelector.vue";
import CallOverlay from "./call/CallOverlay.vue";
import CommandPalette from "./CommandPalette.vue";
import IntegrityWarningModal from "./IntegrityWarningModal.vue";
import ChangelogModal from "./ChangelogModal.vue";
import ChannelPromptModal from "./ChannelPromptModal.vue";
import TutorialModal from "./TutorialModal.vue";
import {
    channelBadgeClass,
    channelLabelKey,
    normalizeReleaseChannel,
    shouldShowChannelPrompt,
} from "../js/releaseChannel.js";
import AndroidStorageChoicePrompt from "./AndroidStorageChoicePrompt.vue";
import ReticulumConfigChoicePrompt from "./ReticulumConfigChoicePrompt.vue";
import PostInstallPromptHost from "./PostInstallPromptHost.vue";
import AppShellBanners from "./layout/AppShellBanners.vue";
import AppIdentitySwitchOverlay from "./layout/AppIdentitySwitchOverlay.vue";
import AppSidebarAccountFooter from "./layout/AppSidebarAccountFooter.vue";
import AppSidebarNav from "./layout/AppSidebarNav.vue";
import AppSidebarClassicNav from "./layout/AppSidebarClassicNav.vue";
import AppSidebarClassicFooter from "./layout/AppSidebarClassicFooter.vue";
import FatalErrorPage from "./FatalErrorPage.vue";
import fatalErrorState from "../js/fatalErrorState.js";
import KeyboardShortcuts from "../js/KeyboardShortcuts";
import DesktopUtils from "../js/DesktopUtils";
import {
    shouldShowLanBindNoAuthBanner,
    dismissLanBindNoAuthBanner,
    isLanBindNoAuthBannerDismissed,
    shouldShowInsecureRemoteAccessBanner,
    dismissInsecureRemoteAccessBanner,
    isInsecureRemoteAccessBannerDismissed,
} from "../js/lanBindWarning.js";
import { isMeshChatXAndroid } from "../js/webAudioMicPermission.js";
import { postRequestPath } from "../js/reticulumPathfinding.js";
import { fetchCsrfToken } from "../js/csrfToken.js";
import ToneGenerator from "../js/ToneGenerator";
import { listNavItems } from "../js/registries/navRegistry";
import { orderedTopNavItems, topNavLayoutState } from "../js/appTopNavLayout";
import { onWsEvent, offWsEvent } from "../js/registries/wsEventRegistry";
import { shouldShowMultiSessionToast } from "../js/activeSessions.js";
import { isDatabaseRecoveryError, recoveryLocationForNetworkError } from "../js/networkRecovery.js";
import { handleLxmIngestUriResult } from "../js/ingestUriResultNavigation.js";
import { applyRelayShareLink, parseRelayUri } from "../js/relayLinkUtils.js";
import logoUrl from "../assets/images/logo.png";
import { loadFeatureSidebarCollapsed, saveFeatureSidebarCollapsed, clearMessagePanes } from "../js/browserLayoutStore";
import { micronStorage } from "../js/MicronStorage";
import {
    applyNavLayout,
    captureNavLayout,
    cloneNavLayout,
    loadAppSidebarNavLayout,
    moveNavGroup,
    moveNavGroupByOffset,
    moveNavItem,
    moveNavItemByOffset,
    orderItemsByLayout,
    saveAppSidebarNavLayout,
} from "../js/appSidebarNavLayout.js";
import {
    applyBackgroundPollInterval,
    BATTERY_SAVER_CHANGED_EVENT,
    loadBatterySaverPrefs,
} from "../js/settings/batterySaverPrefs.js";
import { normalizeUiLocaleCode, setLocale } from "../js/localeLoader.js";
import { patchServerConfig } from "../js/settings/settingsConfigService.js";
import {
    applyAppearanceTheme,
    resolveEffectiveTheme,
    shellCanvasBackgroundStyle,
    subscribeSystemTheme,
    systemPrefersDark,
} from "../theme/themeEngine.js";
import { applyFontConfig } from "../js/fontLoader.js";

const IDENTITY_SAVE_DEBOUNCE_MS = 500;

export default {
    name: "App",
    components: {
        LxmfUserIcon,
        SidebarLink,
        Toast,
        ConfirmDialog,
        PromptDialog,
        MaterialDesignIcon,
        LanguageSelector,
        CallOverlay,
        CommandPalette,
        IntegrityWarningModal,
        ChangelogModal,
        ChannelPromptModal,
        TutorialModal,
        AndroidStorageChoicePrompt,
        ReticulumConfigChoicePrompt,
        PostInstallPromptHost,
        AppShellBanners,
        AppIdentitySwitchOverlay,
        AppSidebarAccountFooter,
        AppSidebarNav,
        AppSidebarClassicNav,
        AppSidebarClassicFooter,
        FatalErrorPage,
    },
    setup() {
        const inst = getCurrentInstance();
        return {
            ...useWsDisconnectBanner({
                isShellRunning: () => Boolean(inst?.proxy.shellRunning),
                onTransportDown: () => {
                    if (inst?.proxy) {
                        inst.proxy.liveTransportReady = false;
                        useNetworkStore().liveTransportReady = false;
                        inst.proxy.startShellPollIntervals();
                    }
                },
                onReconnect: () => inst?.proxy.resyncShellAfterWebsocketReconnect(),
            }),
        };
    },
    data() {
        return {
            logoUrl,
            DesktopUtils,
            reloadInterval: null,
            appInfoInterval: null,
            unreadCountInterval: null,
            liveTransportReady: false,
            wsLiveSyncHandle: null,
            lastAnnouncedTick: 0,

            isSidebarOpen: false,
            isSidebarCollapsed: false,
            isShowingMoreNav: false,
            isSidebarNavEditing: false,
            sidebarNavLayoutSaved: null,
            sidebarNavLayoutDraft: null,

            isSwitchingIdentity: false,
            shellRunning: false,

            displayName: "Anonymous Peer",
            identitySaveTimer: null,
            config: null,
            appInfo: null,
            bootVersionSignature: null,
            hasCheckedForModals: false,
            skipChangelogAfterTutorial: false,
            lanBindNoAuthBannerDismissed: isLanBindNoAuthBannerDismissed(),
            insecureRemoteAccessBannerDismissed: isInsecureRemoteAccessBannerDismissed(),

            showLxmfQr: false,
            lxmfQrDataUrl: null,

            activeCall: null,
            propagationNodeStatus: null,
            // null | "success" | "error" - transient result badge on the sync icon
            propagationSyncResult: null,
            isCallEnded: false,
            wasDeclined: false,
            lastCall: null,
            voicemailStatus: null,
            isMicMuting: false,
            isSpeakerMuting: false,
            endedTimeout: null,
            ringtonePlayer: null,
            ringtoneAutoplayBlocked: false,
            toneGenerator: new ToneGenerator(),
            isFetchingRingtone: false,
            initiationStatus: null,
            initiationTargetHash: null,
            initiationTargetName: null,
            isCallWindowOpen: false,

            backendRestarting: false,
            networkRecovering: false,
            databaseAutoRecovering: false,
            userInitiatedPropagationSync: false,

            identitySwitchDedupeHash: null,
            identitySwitchDedupeAt: 0,
            shellWsHandlerCleanups: [],
            multiSessionWarningActive: false,
            systemPrefersDark: systemPrefersDark(),
            unsubscribeSystemTheme: null,
        };
    },
    computed: {
        ...mapStores(useAuthStore),
        showMainShell() {
            if (!useAuthStore().authSessionResolved) {
                return false;
            }
            if (this.$route?.name === "auth") {
                return false;
            }
            if (!useAuthStore().authEnabled) {
                return true;
            }
            return useAuthStore().authenticated;
        },
        fatalError() {
            return fatalErrorState.active;
        },
        currentPopoutType() {
            if (this.$route?.meta?.popoutType) {
                return this.$route.meta.popoutType;
            }
            return this.$route?.query?.popout ?? this.getHashPopoutValue();
        },
        isPopoutMode() {
            return this.currentPopoutType != null;
        },
        sidebarDisplayVersion() {
            const info = this.appInfo || {};
            if (info.display_version) {
                return info.display_version;
            }
            const base = info.version || "";
            if (info.is_dev_build && base && !String(base).endsWith("-dev")) {
                return `${base}-dev`;
            }
            return base;
        },
        sidebarVersionLabel() {
            const version = this.sidebarDisplayVersion;
            if (!version) {
                return "";
            }
            const label = this.$t("about.version", { version });
            const short =
                this.appInfo?.git_commit_short ||
                (this.appInfo?.git_commit ? String(this.appInfo.git_commit).slice(0, 7) : "");
            if (this.appInfo?.is_dev_build && short) {
                return `${label} ${short}`;
            }
            return label;
        },
        sidebarChannel() {
            return normalizeReleaseChannel(this.appInfo?.build_channel);
        },
        sidebarChannelLabel() {
            if (!this.appInfo?.version) {
                return "";
            }
            return this.$t(channelLabelKey(this.sidebarChannel));
        },
        sidebarChannelBadgeClass() {
            return channelBadgeClass(this.sidebarChannel);
        },
        sidebarVersionTitle() {
            const base = this.sidebarVersionLabel;
            const channel = this.sidebarChannelLabel;
            if (base && channel) {
                return `${base} (${channel})`;
            }
            return base;
        },
        unreadConversationsCount() {
            return useUnreadStore().unreadConversationsCount;
        },
        relayChatUnreadCount() {
            return useUnreadStore().relayChatUnreadCount;
        },
        missedCallsCount() {
            return useUnreadStore().missedCallsCount;
        },
        rrcEnabled() {
            return useConfigStore().config?.rrc_enabled !== false;
        },
        rawVisibleNavItems() {
            return listNavItems().filter((item) => !item.action && this.isNavItemVisible(item));
        },
        rawTopNavItems() {
            return listNavItems().filter((item) => this.isNavItemVisible(item));
        },
        topNavItems() {
            void topNavLayoutState.itemIds;
            return orderedTopNavItems(this.rawTopNavItems, topNavLayoutState.itemIds);
        },
        activeNavLayout() {
            if (this.isSidebarNavEditing && this.sidebarNavLayoutDraft) {
                return this.sidebarNavLayoutDraft;
            }
            return this.sidebarNavLayoutSaved;
        },
        navLayoutView() {
            return applyNavLayout(this.rawVisibleNavItems, this.activeNavLayout, {
                includeEmptyGroups: this.isSidebarNavEditing && this.useGroupedAppSidebar,
            });
        },
        visibleNavItems() {
            if (!this.useGroupedAppSidebar) {
                return orderItemsByLayout(this.rawVisibleNavItems, this.activeNavLayout);
            }
            const view = this.navLayoutView;
            return [...view.primaryGroups.flatMap((group) => group.items), ...view.moreItems];
        },
        moreNavItems() {
            return this.navLayoutView.moreItems;
        },
        primaryNavGroups() {
            return this.navLayoutView.primaryGroups;
        },
        useGroupedAppSidebar() {
            const layout = this.config?.app_sidebar_layout;
            return layout !== "classic";
        },
        commandPaletteTitle() {
            return this.$t("command_palette.open_hint");
        },
        lastAnnouncedSidebarLabel() {
            if (!this.config?.last_announced_at) {
                return "";
            }
            void this.lastAnnouncedTick;
            return this.formatSecondsAgo(this.config.last_announced_at);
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
            // Only treat sync as "running" in the chrome when the user started it.
            // Background auto-sync must not keep the header spinner forever.
            if (!this.userInitiatedPropagationSync) {
                return false;
            }
            return [
                "path_requested",
                "link_establishing",
                "link_established",
                "request_sent",
                "receiving",
                "response_received",
            ].includes(this.propagationNodeStatus?.state);
        },
        inboundDeliveryCount() {
            const count = this.propagationNodeStatus?.inbound_delivery_count;
            return Number.isFinite(Number(count)) ? Math.max(0, Number(count)) : 0;
        },
        activeCallTab() {
            return useConfigStore().activeCallTab;
        },
        showWsDisconnectedBanner() {
            return this.shellRunning && this.wsDisconnected && this.$route?.name !== "auth";
        },
        backendOfflineBannerLabel() {
            const duration = this.wsDisconnectedDurationText;
            const durationSuffix = duration ? ` · ${duration}` : "";
            if (this.backendProcessExited) {
                const code =
                    this.backendExitCode != null && this.backendExitCode !== "" ? ` (${this.backendExitCode})` : "";
                return `${this.$t("app.backend_process_stopped")}${code}${durationSuffix}`;
            }
            return `${this.$t("app.backend_disconnected")}${durationSuffix}`;
        },
        showBackendRecoveryActions() {
            return (
                this.showWsDisconnectedBanner &&
                this.backendProcessExited &&
                DesktopUtils.isDesktop() &&
                typeof window.desktop?.restartBackend === "function"
            );
        },
        showNetworkDegradedBanner() {
            return Boolean(useNetworkStore().networkDegraded) && this.$route?.name !== "auth";
        },
        showNetworkStartingBanner() {
            return (
                Boolean(useNetworkStore().networkStarting) &&
                !useNetworkStore().networkDegraded &&
                !useNetworkStore().networkReady &&
                this.$route?.name !== "auth"
            );
        },
        showLanBindNoAuthBanner() {
            return shouldShowLanBindNoAuthBanner({
                dismissed: this.lanBindNoAuthBannerDismissed,
                isDesktop: DesktopUtils.isDesktop(),
                isAndroid: isMeshChatXAndroid(),
                authEnabled: useAuthStore().authEnabled,
                isLoopbackBind: useAuthStore().isLoopbackBind,
                routeName: this.$route?.name,
            });
        },
        showInsecureRemoteAccessBanner() {
            return shouldShowInsecureRemoteAccessBanner({
                dismissed: this.insecureRemoteAccessBannerDismissed,
                appInfo: this.appInfo,
                routeName: this.$route?.name,
            });
        },
        networkDegradedBannerLabel() {
            const detail = useNetworkStore().networkDegradedError;
            if (detail && String(detail).trim()) {
                return String(detail).trim();
            }
            return this.$t("app.network_degraded");
        },
        showDatabaseRecoveryActions() {
            return isDatabaseRecoveryError(useNetworkStore().networkDegradedError);
        },
        identitySidebarLabel() {
            const raw = this.displayName;
            const name = raw != null && String(raw).trim() !== "" ? String(raw).trim() : "";
            return name || this.$t("app.my_identity");
        },
        shellCanvasStyle() {
            if (!this.config) {
                return {};
            }
            return {
                backgroundColor: shellCanvasBackgroundStyle(this.config, this.effectiveThemeMode),
            };
        },
        effectiveThemeMode() {
            return resolveEffectiveTheme(this.config?.theme, this.systemPrefersDark);
        },
        isDarkTheme() {
            return this.effectiveThemeMode === "dark";
        },
        themeToggleIcon() {
            if (this.config?.theme === "system") {
                return "theme-light-dark";
            }
            return this.isDarkTheme ? "brightness-6" : "brightness-4";
        },
        themeToggleTitle() {
            if (this.config?.theme === "system") {
                return this.$t("app.system_theme");
            }
            return this.isDarkTheme ? this.$t("app.light_theme") : this.$t("app.dark_theme");
        },
    },
    watch: {
        $route(to, from) {
            this.isSidebarOpen = false;
            // Close tutorial modal if it's open and we navigate away
            if (from && from.name && this.$refs.tutorialModal && this.$refs.tutorialModal.visible) {
                this.$refs.tutorialModal.visible = false;
            }
        },
        config: {
            handler(newConfig) {
                if (newConfig && newConfig.language) {
                    void this.applyLocale(newConfig.language);
                }
                if (newConfig && newConfig.custom_ringtone_enabled !== undefined) {
                    this.updateRingtonePlayer();
                }
                if (newConfig) {
                    this.applyAppearanceThemeFromConfig(newConfig);
                }
                this.applyShellAppearance();
                NotificationUtils.syncAndroidNotificationContext(
                    listOpenDestinationHashes(),
                    Boolean(newConfig?.do_not_disturb_enabled)
                );
            },
            deep: true,
        },
        isSidebarCollapsed(collapsed) {
            saveFeatureSidebarCollapsed("app", collapsed);
            if (collapsed) {
                this.discardSidebarNavEdit();
            }
        },
    },
    beforeUnmount() {
        if (this.identitySaveTimer != null) {
            clearTimeout(this.identitySaveTimer);
            this.identitySaveTimer = null;
        }
        if (typeof this._shellAuthWatchStop === "function") {
            this._shellAuthWatchStop();
            this._shellAuthWatchStop = null;
        }
        if (this._propagationSyncPollTimer != null) {
            clearInterval(this._propagationSyncPollTimer);
            this._propagationSyncPollTimer = null;
        }
        // Clear polling guard flag on unmount
        this._isPropagationSyncPolling = false;
        this.stopShell();
        this.clearWsShellUiTimers();
        if (this.endedTimeout) clearTimeout(this.endedTimeout);
        this.stopRingtone();
        this.toneGenerator.stop();
        window.removeEventListener("meshchatx-intent-uri", this.onAndroidIntentUri);
        window.removeEventListener("pointerdown", this.onRingtoneUnlockGesture, true);
        window.removeEventListener("keydown", this.onRingtoneUnlockGesture, true);
        if (typeof this._unsubOpenConversations === "function") {
            this._unsubOpenConversations();
            this._unsubOpenConversations = null;
        }
        if (typeof this._networkDegradedRecoveryWatchStop === "function") {
            this._networkDegradedRecoveryWatchStop();
            this._networkDegradedRecoveryWatchStop = null;
        }
        if (typeof this.unsubscribeSystemTheme === "function") {
            this.unsubscribeSystemTheme();
            this.unsubscribeSystemTheme = null;
        }
    },
    mounted() {
        try {
            prewarmEmojiPicker();
            const savedSidebarCollapsed = loadFeatureSidebarCollapsed("app");
            if (savedSidebarCollapsed !== null) {
                this.isSidebarCollapsed = savedSidebarCollapsed;
            }
            this.sidebarNavLayoutSaved = loadAppSidebarNavLayout();
            const v = localStorage.getItem(STORAGE_KEYS.DETAILED_OUTBOUND_SEND_STATUS);
            if (v === "true" || v === "false") {
                useConfigStore().detailedOutboundSendStatus = v === "true";
            }
            const tg = localStorage.getItem(STORAGE_KEYS.MESSAGE_TIMESTAMP_GROUPING_ENABLED);
            if (tg === "true" || tg === "false") {
                useConfigStore().messageTimestampGroupingEnabled = tg === "true";
            }
            const tp = localStorage.getItem(STORAGE_KEYS.OUTBOUND_TRANSFER_PROGRESS_ENABLED);
            if (tp === "true" || tp === "false") {
                useConfigStore().outboundTransferProgressEnabled = tp === "true";
            }
        } catch {
            // ignore
        }
        this.startShellAuthWatch();
        this._networkDegradedRecoveryWatchStop = watch(
            () => [useNetworkStore().networkDegraded, useNetworkStore().networkDegradedError],
            () => {
                this.maybeNavigateNetworkRecovery();
            }
        );
        this.maybeNavigateNetworkRecovery();
        this.unsubscribeSystemTheme = subscribeSystemTheme(window, (prefersDark) => {
            this.systemPrefersDark = prefersDark;
            if (this.config?.theme === "system") {
                this.applyAppearanceThemeFromConfig(this.config);
            }
        });
        this.applyShellAppearance();
        if (DesktopUtils.isDesktop()) {
            if (typeof window.desktop.onBackendProcessExited === "function") {
                window.desktop.onBackendProcessExited((payload) => {
                    this.onBackendProcessExited(payload);
                });
            }
            window.desktop.onProtocolLink((url) => {
                this.handleProtocolLink(url);
            });
        }
        window.addEventListener("meshchatx-intent-uri", this.onAndroidIntentUri);
        window.addEventListener("pointerdown", this.onRingtoneUnlockGesture, true);
        window.addEventListener("keydown", this.onRingtoneUnlockGesture, true);
        this._unsubOpenConversations = subscribeOpenDestinationHashes((hashes) => {
            NotificationUtils.syncAndroidNotificationContext(hashes, Boolean(this.config?.do_not_disturb_enabled));
        });
        NotificationUtils.syncAndroidNotificationContext(
            listOpenDestinationHashes(),
            Boolean(this.config?.do_not_disturb_enabled)
        );
    },
    methods: {
        isNavItemVisible(item) {
            if (!item) {
                return false;
            }
            if (item.visibleWhen === "rrcEnabled") {
                return this.rrcEnabled;
            }
            return true;
        },
        navBadgeCount(item) {
            const source = item?.badge?.source;
            if (source === "unreadConversationsCount") {
                return this.unreadConversationsCount;
            }
            if (source === "relayChatUnreadCount") {
                return this.relayChatUnreadCount;
            }
            if (source === "missedCallsCount") {
                return this.missedCallsCount;
            }
            return 0;
        },
        navBadgeText(item) {
            const count = this.navBadgeCount(item);
            const cap = item?.badge?.cap ?? 99;
            return count > cap ? `${cap}+` : String(count);
        },
        onNavItemClick(item) {
            if (item.action === "syncMessages") {
                this.syncPropagationNode();
            } else if (item.action === "toggleTheme") {
                this.toggleTheme();
            } else if (item.route) {
                this.$router.push(item.route);
            }
        },
        enterSidebarNavEdit() {
            if (this.isSidebarCollapsed || this.isSidebarNavEditing) {
                return;
            }
            const view = applyNavLayout(this.rawVisibleNavItems, this.sidebarNavLayoutSaved, {
                includeEmptyGroups: this.useGroupedAppSidebar,
            });
            this.sidebarNavLayoutDraft = captureNavLayout(view.primaryGroups, view.moreItems);
            this.isSidebarNavEditing = true;
            if (this.useGroupedAppSidebar) {
                this.isShowingMoreNav = true;
            }
        },
        discardSidebarNavEdit() {
            this.isSidebarNavEditing = false;
            this.sidebarNavLayoutDraft = null;
        },
        saveSidebarNavLayout() {
            if (this.isSidebarCollapsed || !this.isSidebarNavEditing) {
                return;
            }
            const layout = this.sidebarNavLayoutDraft;
            if (!layout) {
                this.discardSidebarNavEdit();
                return;
            }
            saveAppSidebarNavLayout(layout);
            this.sidebarNavLayoutSaved = cloneNavLayout(layout);
            this.discardSidebarNavEdit();
            ToastUtils.success(this.$t("app.nav_layout_saved"));
        },
        onSidebarNavReorder(op) {
            if (!this.isSidebarNavEditing || this.isSidebarCollapsed || !op) {
                return;
            }
            const preservePlacement = !this.useGroupedAppSidebar;
            const items = this.rawVisibleNavItems;
            let layout = this.sidebarNavLayoutDraft;
            if (!layout) {
                return;
            }
            if (op.kind === "item") {
                layout = moveNavItem(layout, op.itemId, op.target, items, { preservePlacement });
            } else if (op.kind === "group") {
                layout = moveNavGroup(layout, op.groupId, op.beforeGroupId);
            } else if (op.kind === "item-offset") {
                layout = moveNavItemByOffset(layout, op.itemId, op.delta, items, { preservePlacement });
            } else if (op.kind === "group-offset") {
                layout = moveNavGroupByOffset(layout, op.groupId, op.delta);
            }
            this.sidebarNavLayoutDraft = layout;
        },
        onMoreNavToggle() {
            if (this.isSidebarCollapsed) {
                this.$router.push({ name: "about" });
                return;
            }
            this.isShowingMoreNav = !this.isShowingMoreNav;
        },
        openCommandPalette() {
            const palette = this.$refs.commandPalette;
            if (palette && typeof palette.open === "function") {
                void palette.open();
            }
        },
        onRingtoneUnlockGesture() {
            NotificationSoundUtils.unlockAutoplay();
            if (!this.ringtoneAutoplayBlocked) {
                return;
            }
            this.ringtoneAutoplayBlocked = false;
            if (this.activeCall?.status === 4 && this.activeCall?.is_incoming) {
                this.playRingtone();
            }
        },
        startShellAuthWatch() {
            if (typeof this._shellAuthWatchStop === "function") {
                this._shellAuthWatchStop();
            }
            this._shellAuthWatchStop = watch(
                () => [
                    useAuthStore().authSessionResolved,
                    useAuthStore().authEnabled,
                    useAuthStore().authenticated,
                    this.$route?.name,
                ],
                () => this.applyShellAuthState(),
                { immediate: true }
            );
        },
        applyShellAuthState() {
            if (!useAuthStore().authSessionResolved) {
                return;
            }
            const needShell =
                !useAuthStore().authEnabled || (useAuthStore().authenticated && this.$route.name !== "auth");
            if (needShell && !this.shellRunning) {
                if (
                    useNetworkStore().networkStarting &&
                    !useNetworkStore().networkReady &&
                    !useNetworkStore().networkDegraded
                ) {
                    this.waitForMeshThenStartShell();
                    return;
                }
                this.startShell();
            } else if (!needShell && this.shellRunning) {
                this.stopShell();
            }
        },
        waitForMeshThenStartShell() {
            if (this._meshWaitStarted) {
                return;
            }
            this._meshWaitStarted = true;
            const stopWatch = watch(
                () => [
                    useNetworkStore().networkReady,
                    useNetworkStore().networkDegraded,
                    useNetworkStore().networkStarting,
                ],
                () => {
                    if (
                        useNetworkStore().networkReady ||
                        useNetworkStore().networkDegraded ||
                        !useNetworkStore().networkStarting
                    ) {
                        stopWatch();
                        this._meshWaitStarted = false;
                        if (!this.shellRunning) {
                            this.applyShellAuthState();
                        }
                    }
                },
                { immediate: true }
            );
        },
        startShell() {
            if (this.shellRunning) {
                return;
            }
            this.shellRunning = true;
            this.wsLiveSyncHandle = installWsLiveSync({
                connection: LiveTransport,
                onNeedsResync: async () => {
                    await this.resyncShellAfterWebsocketReconnect();
                },
            });
            LiveTransport.on("disconnected", this.onWsShellDisconnected);
            LiveTransport.on("connected", this.onWsShellConnected);
            LiveTransport.on("ready", this.onLiveTransportReady);
            LiveTransport.on("queue_expired", this.onLiveQueueExpired);
            LiveTransport.on("transport_fallback", this.onTransportFallback);
            void this.bootstrapLiveTransport();
            this.registerShellWsHandlers();
            this.startClientHeapMemoryWatch();
            GlobalEmitter.on(EMITTER_EVENTS.TOAST_DISMISSED, this.onToastDismissedShell);
            GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHING_START, this.onIdentitySwitchingStartShell);
            GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT, this.onIdentitySwitchingAbortShell);
            GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED_APPLY, this.onIdentitySwitchedApplyShell);
            GlobalEmitter.on(EMITTER_EVENTS.SYNC_PROPAGATION_NODE, this.onSyncPropagationNodeShell);
            GlobalEmitter.on(EMITTER_EVENTS.CONFIG_UPDATED, this.onConfigUpdatedExternally);
            GlobalEmitter.on(EMITTER_EVENTS.KEYBOARD_SHORTCUT, this.onKeyboardShortcutShell);
            GlobalEmitter.on(EMITTER_EVENTS.BLOCK_STATUS_CHANGED, this.onBlockStatusChangedShell);
            GlobalEmitter.on(EMITTER_EVENTS.SHOW_CHANGELOG, this.onShowChangelogShell);
            GlobalEmitter.on(EMITTER_EVENTS.SHOW_TUTORIAL, this.onShowTutorialShell);
            GlobalEmitter.on(EMITTER_EVENTS.TUTORIAL_FINISHED, this.onTutorialFinishedShell);
            GlobalEmitter.on(EMITTER_EVENTS.CHANGELOG_CLOSED, this.onChangelogClosedShell);
            GlobalEmitter.on(EMITTER_EVENTS.NOTIFICATIONS_CHANGED, this.updateUnreadConversationsCount);
            GlobalEmitter.on("open-lxmf-qr", this.openLxmfQr);
            GlobalEmitter.on("send-announce", this.sendAnnounce);

            this.getAppInfo();
            this.getConfig();
            this.getBlockedDestinations();
            this.getKeyboardShortcuts();
            this.updateRingtonePlayer();
            this.updateTelephoneStatus();
            this.updatePropagationNodeStatus();

            GlobalEmitter.on(BATTERY_SAVER_CHANGED_EVENT, this.onBatterySaverPrefsChangedShell);
            this.startShellPollIntervals();
            this.updateUnreadConversationsCount();
            this.updateRelayChatUnreadCount();
        },
        async bootstrapLiveTransport() {
            try {
                const status = await window.api.get(apiPath("/status"));
                const wt = status?.data?.webtransport || {};
                const mode = this.config?.live_transport_mode || "auto";
                LiveTransport.configure({ mode, webtransport: wt });
            } catch {
                LiveTransport.configure({
                    mode: this.config?.live_transport_mode || "auto",
                    webtransport: { server_available: false },
                });
            }
            await LiveTransport.connect();
        },
        onLiveTransportReady() {
            this.liveTransportReady = true;
            useNetworkStore().liveTransportReady = true;
            this.startShellPollIntervals();
            this.onWsShellReady();
        },
        onLiveQueueExpired() {
            ToastUtils.warning(this.$t("app.live_queue_expired"));
        },
        onTransportFallback() {
            ToastUtils.warning(this.$t("app.live_transport_fallback_websocket"));
        },
        startShellPollIntervals() {
            clearInterval(this.reloadInterval);
            clearInterval(this.appInfoInterval);
            clearInterval(this.unreadCountInterval);
            this.reloadInterval = null;
            this.appInfoInterval = null;
            this.unreadCountInterval = null;
            if (!this.shellRunning) {
                return;
            }
            const prefs = loadBatterySaverPrefs();
            const ready = this.liveTransportReady === true;
            const telephoneMs = ready ? 15000 : 1000;
            const unreadMs = ready ? 30000 : 5000;
            const appInfoMs = 15000;
            this.reloadInterval = setInterval(
                () => {
                    this.updateTelephoneStatus();
                    this.updatePropagationNodeStatus();
                    this.lastAnnouncedTick += 1;
                },
                applyBackgroundPollInterval(telephoneMs, prefs)
            );
            this.appInfoInterval = setInterval(
                () => {
                    this.getAppInfo();
                },
                applyBackgroundPollInterval(appInfoMs, prefs)
            );
            this.unreadCountInterval = setInterval(
                () => {
                    this.updateUnreadConversationsCount();
                    this.updateRelayChatUnreadCount();
                },
                applyBackgroundPollInterval(unreadMs, prefs)
            );
        },
        onBatterySaverPrefsChangedShell() {
            if (this.shellRunning) {
                this.startShellPollIntervals();
            }
        },
        onToastDismissedShell({ key }) {
            if (key === MEMORY_WARNING_TOAST_KEY) {
                markMemoryWarningDismissed();
            }
        },
        startClientHeapMemoryWatch() {
            this.stopClientHeapMemoryWatch();
            this._clientHeapMemoryTimer = setInterval(() => {
                this.sampleClientHeapMemory();
            }, CLIENT_HEAP_SAMPLE_INTERVAL_MS);
            this.sampleClientHeapMemory();
        },
        stopClientHeapMemoryWatch() {
            if (this._clientHeapMemoryTimer != null) {
                clearInterval(this._clientHeapMemoryTimer);
                this._clientHeapMemoryTimer = null;
            }
        },
        sampleClientHeapMemory() {
            let memoryInfo;
            try {
                memoryInfo = performance?.memory ?? null;
            } catch {
                memoryInfo = null;
            }
            const result = evaluateClientHeapSample(memoryInfo);
            if (result.shouldWarn) {
                showMemoryWarningToastIfNeeded(ToastUtils, { fromClientHeap: true });
            }
        },
        stopShell() {
            if (!this.shellRunning) {
                return;
            }
            this.shellRunning = false;
            this.stopClientHeapMemoryWatch();
            GlobalEmitter.off(EMITTER_EVENTS.TOAST_DISMISSED, this.onToastDismissedShell);
            clearInterval(this.reloadInterval);
            this.reloadInterval = null;
            clearInterval(this.appInfoInterval);
            this.appInfoInterval = null;
            clearInterval(this.unreadCountInterval);
            this.unreadCountInterval = null;
            GlobalEmitter.off(BATTERY_SAVER_CHANGED_EVENT, this.onBatterySaverPrefsChangedShell);
            LiveTransport.off("disconnected", this.onWsShellDisconnected);
            LiveTransport.off("connected", this.onWsShellConnected);
            LiveTransport.off("ready", this.onLiveTransportReady);
            LiveTransport.off("queue_expired", this.onLiveQueueExpired);
            LiveTransport.off("transport_fallback", this.onTransportFallback);
            if (this.wsLiveSyncHandle) {
                this.wsLiveSyncHandle.dispose();
                this.wsLiveSyncHandle = null;
            }
            this.unregisterShellWsHandlers();
            GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHING_START, this.onIdentitySwitchingStartShell);
            GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT, this.onIdentitySwitchingAbortShell);
            GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED_APPLY, this.onIdentitySwitchedApplyShell);
            GlobalEmitter.off(EMITTER_EVENTS.SYNC_PROPAGATION_NODE, this.onSyncPropagationNodeShell);
            GlobalEmitter.off(EMITTER_EVENTS.CONFIG_UPDATED, this.onConfigUpdatedExternally);
            GlobalEmitter.off(EMITTER_EVENTS.KEYBOARD_SHORTCUT, this.onKeyboardShortcutShell);
            GlobalEmitter.off(EMITTER_EVENTS.BLOCK_STATUS_CHANGED, this.onBlockStatusChangedShell);
            GlobalEmitter.off(EMITTER_EVENTS.SHOW_CHANGELOG, this.onShowChangelogShell);
            GlobalEmitter.off(EMITTER_EVENTS.SHOW_TUTORIAL, this.onShowTutorialShell);
            GlobalEmitter.off(EMITTER_EVENTS.TUTORIAL_FINISHED, this.onTutorialFinishedShell);
            GlobalEmitter.off(EMITTER_EVENTS.CHANGELOG_CLOSED, this.onChangelogClosedShell);
            GlobalEmitter.off(EMITTER_EVENTS.NOTIFICATIONS_CHANGED, this.updateUnreadConversationsCount);
            GlobalEmitter.off("open-lxmf-qr", this.openLxmfQr);
            GlobalEmitter.off("send-announce", this.sendAnnounce);
            this.resetWsDisconnectBanner();
            this.backendRestarting = false;
            this.liveTransportReady = false;
            useNetworkStore().liveTransportReady = false;
            LiveTransport.destroy();
        },
        async onRestartBackend() {
            if (!window.desktop?.restartBackend) {
                return;
            }
            this.backendRestarting = true;
            try {
                const result = await window.desktop.restartBackend();
                if (!result?.ok) {
                    ToastUtils.error(result?.error || this.$t("app.restart_backend_failed"));
                    return;
                }
                ToastUtils.info(this.$t("app.restart_backend_started"));
            } catch {
                ToastUtils.error(this.$t("app.restart_backend_failed"));
            } finally {
                this.backendRestarting = false;
            }
        },
        onOpenInterfacesForRecovery() {
            this.$router.push({ name: "interfaces" });
        },
        onOpenSettingsForRecovery() {
            this.$router.push({ name: "settings" });
        },
        onDismissLanBindNoAuthBanner() {
            dismissLanBindNoAuthBanner();
            this.lanBindNoAuthBannerDismissed = true;
        },
        onDismissInsecureRemoteAccessBanner() {
            dismissInsecureRemoteAccessBanner();
            this.insecureRemoteAccessBannerDismissed = true;
        },
        onOpenBackupsForRecovery() {
            this.$router.push({ name: "about", hash: "#about-database-backups" });
        },
        async onAutoRecoverDatabase() {
            if (this.databaseAutoRecovering) {
                return;
            }
            if (!(await DialogUtils.confirm(this.$t("about.auto_recover_confirm")))) {
                return;
            }
            this.databaseAutoRecovering = true;
            try {
                const response = await window.api.post(apiPath("/database/auto-recover"), {
                    relaunch: true,
                });
                const strategy = response.data?.strategy;
                const msg = response.data?.message;
                if (strategy === "restore_backup") {
                    ToastUtils.success(msg || this.$t("about.auto_recover_backup"));
                    if (response.data?.requires_relaunch) {
                        return;
                    }
                } else if (strategy === "sqlite_recovery") {
                    ToastUtils.success(msg || this.$t("about.recovery_complete"));
                    await this.onRecoverNetwork();
                } else {
                    ToastUtils.error(msg || this.$t("about.auto_recover_failed"));
                }
            } catch (e) {
                const err =
                    e.response?.data?.message || e.response?.data?.error || this.$t("about.auto_recover_failed");
                ToastUtils.error(err);
            } finally {
                this.databaseAutoRecovering = false;
            }
        },
        maybeNavigateNetworkRecovery() {
            if (!useNetworkStore().networkDegraded || this.$route?.name === "auth") {
                return;
            }
            const loc = recoveryLocationForNetworkError(useNetworkStore().networkDegradedError);
            if (!loc) {
                return;
            }
            if (
                loc.name === "about" &&
                this.$route?.name === "about" &&
                this.$route?.hash === "#about-database-backups"
            ) {
                return;
            }
            this.$router.push(loc).catch(() => {});
        },
        async onRecoverNetwork() {
            if (this.networkRecovering) {
                return;
            }
            this.networkRecovering = true;
            try {
                const response = await window.api.post(apiPath("/reticulum/recover"), {});
                if (response.data?.status?.network_ready) {
                    useNetworkStore().networkDegraded = false;
                    useNetworkStore().networkDegradedError = null;
                    ToastUtils.success(response.data.message || this.$t("app.network_recovered"));
                    return;
                }
                const err = response.data?.error || response.data?.message || this.$t("app.network_recover_failed");
                useNetworkStore().networkDegradedError = err;
                ToastUtils.error(err);
            } catch (e) {
                const err =
                    e.response?.data?.error || e.response?.data?.message || this.$t("app.network_recover_failed");
                useNetworkStore().networkDegradedError = err;
                ToastUtils.error(err);
            } finally {
                this.networkRecovering = false;
            }
        },
        async onViewBackendCrashReport() {
            if (!window.desktop?.openBackendCrashReport) {
                return;
            }
            try {
                const result = await window.desktop.openBackendCrashReport();
                if (!result?.ok) {
                    ToastUtils.error(result?.error || this.$t("app.view_backend_logs_failed"));
                }
            } catch {
                ToastUtils.error(this.$t("app.view_backend_logs_failed"));
            }
        },

        async resyncShellAfterWebsocketReconnect() {
            const failed = [];
            const step = async (name, fn) => {
                try {
                    await fn();
                } catch {
                    failed.push(name);
                }
            };
            await step("authStatus", async () => {
                const status = await fetchAuthStatus(window.api);
                applyAuthStatusToStores(status);
            });
            await step("csrfToken", () => fetchCsrfToken(window.api));
            await step("appInfo", () => this.getAppInfo());
            await step("config", () => this.getConfig());
            await step("blockedDestinations", () => this.getBlockedDestinations());
            await step("keyboardShortcuts", () => this.getKeyboardShortcuts());
            await step("ringtone", () => this.updateRingtonePlayer());
            await step("telephoneStatus", () => this.updateTelephoneStatus());
            await step("propagationStatus", () => this.updatePropagationNodeStatus());
            if (failed.length) {
                console.warn(`resync after websocket reconnect: failed steps: ${failed.join(", ")}`);
            }
            GlobalEmitter.emit(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, { degraded: failed.length > 0, failed });
        },
        onIdentitySwitchingStartShell() {
            this.isSwitchingIdentity = true;
            setTimeout(() => {
                if (this.isSwitchingIdentity) {
                    this.isSwitchingIdentity = false;
                }
            }, 45000);
        },
        onIdentitySwitchingAbortShell() {
            this.isSwitchingIdentity = false;
        },
        onIdentitySwitchedApplyShell(payload) {
            this.applyIdentitySwitched(payload).catch(() => {});
        },
        async applyIdentitySwitched(json) {
            const hash = json?.identity_hash;
            const endSwitchUi = (aborted = false) => {
                this.isSwitchingIdentity = false;
                if (aborted) {
                    GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHING_ABORT);
                }
            };
            if (hash == null || hash === "") {
                endSwitchUi(true);
                return;
            }
            const now = Date.now();
            if (this.identitySwitchDedupeHash === hash && now - this.identitySwitchDedupeAt < 10000) {
                endSwitchUi(false);
                return;
            }
            this.identitySwitchDedupeHash = hash;
            this.identitySwitchDedupeAt = now;

            try {
                if (json?.requires_reauth && useAuthStore().authEnabled) {
                    ToastUtils.info(this.$t("identities.sign_in_after_switch"));
                    useAuthStore().authenticated = false;
                    try {
                        await fetchCsrfToken(window.api);
                    } catch {
                        // Next mutating request will refresh CSRF when auth completes.
                    }
                    if (this.$route?.name !== "auth") {
                        this.$router.push("/auth");
                    }
                    endSwitchUi(true);
                    return;
                }

                ToastUtils.success(this.$t("identities.switched"));
                resetDatabaseHealthWarningState();
                if (this.wsLiveSyncHandle) {
                    this.wsLiveSyncHandle.clearCursor();
                }

                useUnreadStore().unreadConversationsCount = 0;
                useUnreadStore().missedCallsCount = 0;
                useUnreadStore().relayChatUnreadCount = 0;
                useIdentityStore().blockedDestinations = [];
                // Config merges keep stale keys from the old identity, and a
                // pending interface-reload banner belongs to the old one too.
                useConfigStore().resetConfig();
                useInterfaceChangesStore().$reset();

                // Drop device-global UI caches that must not follow the new identity.
                clearMessagePanes();
                try {
                    if (typeof window !== "undefined" && window.localStorage) {
                        window.localStorage.removeItem(STORAGE_KEYS.MICRON_EDITOR_CONTENT);
                    }
                } catch {
                    // ignore
                }
                try {
                    await micronStorage.clearAll();
                } catch {
                    // ignore
                }

                await this.getConfig();
                await this.updateRingtonePlayer();
                await this.getAppInfo();
                await this.getBlockedDestinations();
                this.updateTelephoneStatus();
                this.updateUnreadConversationsCount();
                this.updateRelayChatUnreadCount();

                GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, json);
            } catch (e) {
                console.error("applyIdentitySwitched failed", e);
                ToastUtils.error(this.$t("identities.failed_switch"));
                endSwitchUi(true);
                return;
            }
            endSwitchUi(false);
        },
        onSyncPropagationNodeShell() {
            this.syncPropagationNode();
        },
        onKeyboardShortcutShell(action) {
            this.handleKeyboardShortcut(action);
        },
        onBlockStatusChangedShell() {
            this.getBlockedDestinations();
        },
        onShowChangelogShell() {
            this.$refs.changelogModal?.show();
        },
        onShowTutorialShell() {
            this.skipChangelogAfterTutorial = false;
            this.$refs.tutorialModal?.show();
        },
        onTutorialFinishedShell() {
            this.skipChangelogAfterTutorial = true;
        },
        onChangelogClosedShell() {
            this.maybeShowChannelPrompt();
        },
        maybeShowAndroidStorageUpgrade() {
            const prompt = this.$refs.androidStorageUpgradePrompt;
            if (!prompt || typeof prompt.showUpgrade !== "function") {
                return false;
            }
            return prompt.showUpgrade();
        },
        async maybeShowPostInstallPrompt() {
            const host = this.$refs.postInstallPromptHost;
            if (!host || typeof host.showNext !== "function") {
                return false;
            }
            return host.showNext();
        },
        onAndroidStorageUpgradeCompleted() {
            // prompt handles restart when user copies to external storage
        },
        updateUnreadConversationsCount() {
            if (this._unreadCountTimeout) {
                clearTimeout(this._unreadCountTimeout);
            }
            this._unreadCountTimeout = setTimeout(async () => {
                try {
                    const response = await notificationsApi.listNotifications({
                        params: { unread: true, limit: 1 },
                    });
                    useUnreadStore().unreadConversationsCount = response.data?.lxmf_total_unread_count ?? 0;
                } catch (e) {
                    if (!isRetryableHttpError(e)) {
                        console.error("Failed to update unread conversations count", e);
                    }
                }
            }, 300);
        },
        updateRelayChatUnreadCount() {
            if (!this.rrcEnabled) {
                useUnreadStore().relayChatUnreadCount = 0;
                return;
            }
            if (this._relayUnreadCountTimeout) {
                clearTimeout(this._relayUnreadCountTimeout);
            }
            this._relayUnreadCountTimeout = setTimeout(async () => {
                try {
                    const response = await window.api.get(apiPath("/rrc/hubs"));
                    const hubs = response.data?.hubs || [];
                    useUnreadStore().relayChatUnreadCount = countRelayMentions(hubs);
                } catch (e) {
                    if (!isRetryableHttpError(e)) {
                        console.error("Failed to update relay chat mention count", e);
                    }
                }
            }, 300);
        },
        onConfigUpdatedExternally(newConfig) {
            if (!newConfig || typeof newConfig !== "object") {
                return;
            }
            useConfigStore().mergeConfig(newConfig);
            this.config = newConfig;
            this.displayName = newConfig.display_name;
        },
        applyAppearanceThemeFromConfig(config) {
            applyAppearanceTheme(config, {
                prefersDark: this.systemPrefersDark,
            });
            applyFontConfig(config);
        },
        applyShellAppearance() {
            if (typeof document === "undefined") {
                return;
            }
            const glassOn = this.config?.ui_glass_enabled !== false;
            document.documentElement.dataset.uiGlass = glassOn ? "1" : "0";
        },
        getHashPopoutValue() {
            const hash = window.location.hash || "";
            const match = hash.match(/popout=([^&]+)/);
            return match ? decodeURIComponent(match[1]) : null;
        },
        registerShellWsHandlers() {
            this.unregisterShellWsHandlers();
            const handlers = this.getShellWsHandlers();
            for (const [type, handler] of Object.entries(handlers)) {
                const bound = (payload) => handler(payload);
                onWsEvent(type, bound);
                this.shellWsHandlerCleanups.push(() => offWsEvent(type, bound));
            }
        },
        handleActiveSessionsUpdated(json) {
            const count = Number(json?.count ?? 0);
            const warningEnabled =
                json?.warning_enabled !== undefined
                    ? json.warning_enabled !== false
                    : this.config?.multi_session_warning_enabled !== false;
            const decision = shouldShowMultiSessionToast(
                count,
                warningEnabled,
                this.multiSessionWarningActive,
                json?.sessions
            );
            this.multiSessionWarningActive = decision.warned;
            if (decision.show) {
                ToastUtils.warning(this.$t("app.multi_session_warning", { count }));
            }
        },
        unregisterShellWsHandlers() {
            for (const cleanup of this.shellWsHandlerCleanups) {
                cleanup();
            }
            this.shellWsHandlerCleanups = [];
        },
        getShellWsHandlers() {
            return {
                error: (json) => {
                    const code = json?.code;
                    if (code === "auth_required") {
                        useAuthStore().authenticated = false;
                        if (this.$route?.name !== "auth") {
                            this.$router.push("/auth");
                        }
                        ToastUtils.error(this.$t("app.live_auth_required"));
                        return;
                    }
                    if (code === "rate_limited") {
                        ToastUtils.warning(json?.message || this.$t("app.live_rate_limited"));
                        return;
                    }
                    if (code === "config_set_failed") {
                        ToastUtils.error(this.$t("common.save_failed"));
                        return;
                    }
                    if (json?.message) {
                        ToastUtils.warning(String(json.message));
                    }
                },
                "config.set": (json) => {
                    if (json?.status === "success" && json?.request_id && this._pendingConfigSet) {
                        const pending = this._pendingConfigSet;
                        if (pending.requestId === json.request_id) {
                            pending.resolve(true);
                            this._pendingConfigSet = null;
                        }
                    }
                },
                [WS_EVENTS.CONFIG]: (json) => {
                    const next = json?.config;
                    if (next && typeof next === "object") {
                        useConfigStore().mergeConfig(next);
                        this.config = next;
                        this.displayName = next.display_name;
                        LiveTransport.configure({
                            mode: next.live_transport_mode || "auto",
                        });
                    }
                },
                [WS_EVENTS.APP_SESSIONS_UPDATED]: (json) => {
                    this.handleActiveSessionsUpdated(json);
                },
                [WS_EVENTS.KEYBOARD_SHORTCUTS]: (json) => {
                    KeyboardShortcuts.setShortcuts(json.shortcuts);
                },
                announced: (json) => {
                    this.applyAnnouncedEvent(json);
                },
                telephone_ringing: (json) => {
                    if (this.config?.do_not_disturb_enabled) {
                        return;
                    }
                    if (
                        (this.config?.telephone_allow_calls_from_contacts_only ||
                            this.config?.block_all_from_strangers) &&
                        !json.is_contact
                    ) {
                        return;
                    }
                    if (this.initiationStatus) {
                        return;
                    }
                    NotificationUtils.showIncomingCallNotification(
                        json.remote_identity_name || json.remote_identity_hash
                    );
                    this.updateTelephoneStatus();
                    this.playRingtone();
                },
                telephone_missed_call: (json) => {
                    NotificationUtils.showMissedCallNotification(
                        json.remote_identity_name || json.remote_identity_hash
                    );
                    this.updateTelephoneStatus();
                },
                telephone_initiation_status: (json) => {
                    this.initiationStatus = json.status;
                    this.initiationTargetHash = json.target_hash;
                    this.initiationTargetName = json.target_name;

                    if (this.initiationStatus === "Ringing...") {
                        if (this.config?.telephone_tone_generator_enabled) {
                            this.toneGenerator.setVolume(this.config.telephone_tone_generator_volume);
                            this.toneGenerator.playRingback();
                        }
                    } else if (this.initiationStatus === null) {
                        this.toneGenerator.stop();
                    }
                },
                new_voicemail: (json) => {
                    NotificationUtils.showNewVoicemailNotification(
                        json.remote_identity_name || json.remote_identity_hash
                    );
                    this.updateTelephoneStatus();
                },
                telephone_call_established: () => {
                    this.stopRingtone();
                    this.ringtonePlayer = null;
                    this.toneGenerator.stop();
                    NotificationUtils.cancelIncomingCallNotification();
                    this.updateTelephoneStatus();
                    // Ensure CallPage is mounted so Android native audio / web
                    // audio can attach after answer from overlay or notification.
                    if (this.$route?.name !== "call" || this.$route?.query?.tab !== "phone") {
                        this.$router.push({ name: "call", query: { tab: "phone" } });
                    }
                },
                telephone_call_ended: async () => {
                    this.stopRingtone();
                    NotificationUtils.cancelIncomingCallNotification();
                    this.ringtonePlayer = null;
                    if (this.config?.telephone_tone_generator_enabled) {
                        this.toneGenerator.setVolume(this.config.telephone_tone_generator_volume);
                        this.toneGenerator.playBusyTone();
                    }
                    await this.updateTelephoneStatus({ forceHistoryRefresh: true });
                },
                blocked_destinations: (json) => {
                    useIdentityStore().blockedDestinations = json.blocked_destinations || [];
                },
                [WS_EVENTS.RRC_MESSAGE]: (json) => {
                    if (json.mention || json.message?.mention) {
                        this.updateRelayChatUnreadCount();
                    }
                },
                [WS_EVENTS.RRC_CHANGE]: () => {
                    this.updateRelayChatUnreadCount();
                },
                [WS_EVENTS.LXMF_DELIVERY]: async (json) => {
                    if (json.sieve_suppress_notifications) {
                        return;
                    }
                    const lxmfMessage = json.lxmf_message;
                    const isIncoming = lxmfMessage?.is_incoming === true;
                    const userFacing = isUserFacingLxmfDeliveryMessage(lxmfMessage);
                    const sourceHash = deliverySourceHash(json);
                    const openHashes = listOpenDestinationHashes();
                    const sourceOpen = openHashes.includes(String(sourceHash || "").toLowerCase());
                    // Minimized desktop windows often keep hasFocus true while
                    // visibilityState is hidden. Require both for "in foreground".
                    const hasFocus =
                        typeof document !== "undefined"
                            ? document.visibilityState !== "hidden" && document.hasFocus()
                            : true;
                    const policyBase = {
                        isIncoming,
                        sieveSuppress: Boolean(json.sieve_suppress_notifications),
                        dnd: Boolean(this.config?.do_not_disturb_enabled),
                        hasFocus,
                        openDestinationHashes: openHashes,
                        sourceHash,
                        userFacing,
                    };

                    // DND suppresses OS notifications and sound only. Unread badge must
                    // still refresh so the Messages nav does not freeze while DND is on.
                    if (isIncoming && userFacing && !sourceOpen) {
                        this.updateUnreadConversationsCount();
                    }

                    let playedNotificationSound = false;
                    if (shouldPlayMessageSound(policyBase)) {
                        playedNotificationSound = await NotificationSoundUtils.play(this.config);
                    }
                    if (shouldShowOsMessageNotification(policyBase)) {
                        NotificationUtils.showNewMessageNotification(
                            json.remote_identity_name,
                            lxmfMessage?.content || lxmfMessage?.title || "",
                            playedNotificationSound,
                            sourceHash
                        );
                    }
                },
                [WS_EVENTS.LXM_INGEST_URI_RESULT]: async (json) => {
                    const handled = await handleLxmIngestUriResult(json, {
                        router: this.$router,
                        toast: ToastUtils,
                    });
                    if (handled) {
                        return;
                    }
                    if (json.status === "success") {
                        ToastUtils.success(json.message);
                    } else if (json.status === "error") {
                        ToastUtils.error(json.message);
                    } else if (json.status === "warning") {
                        ToastUtils.warning(json.message);
                    } else {
                        ToastUtils.info(json.message);
                    }
                },
                database_health_warning: (json) => {
                    showDatabaseHealthIssuesToastIfNeeded(json.issues, ToastUtils);
                },
                health_warning: (json) => {
                    handleHealthWarningPayload(json, ToastUtils);
                },
                identity_switched: async (json) => {
                    await this.applyIdentitySwitched(json);
                },
                [WS_EVENTS.RNCP_RECEIVE_COMPLETED]: (json) => {
                    if (this.$route?.name !== "rncp") {
                        const detail =
                            json.status === "completed" && json.saved_path
                                ? json.saved_path
                                : json.error || json.status || "";
                        if (json.status === "completed") {
                            ToastUtils.success(`${this.$t("rncp.received_file")}${detail ? ": " + detail : ""}`);
                            if (DesktopUtils.isDesktop()) {
                                DesktopUtils.showNotification(this.$t("rncp.received_file"), detail || "");
                            }
                        } else {
                            ToastUtils.error(`${this.$t("rncp.receive_failed")}${detail ? ": " + detail : ""}`);
                        }
                    }
                },
            };
        },
        async getAppInfo() {
            try {
                const response = await window.api.get(apiPath("/app/info"));
                const info = response.data.app_info;
                // A backend restart into a different build leaves cached shell
                // assets stale. Reload once rather than run a mixed-version UI.
                const signature = info ? `${info.version || ""}|${info.git_commit || ""}` : "";
                if (signature && this.bootVersionSignature == null) {
                    this.bootVersionSignature = signature;
                } else if (signature && signature !== this.bootVersionSignature) {
                    if (!sessionStorage.getItem("meshchatx.version_reload")) {
                        sessionStorage.setItem("meshchatx.version_reload", "1");
                        window.location.reload();
                        return;
                    }
                }
                this.appInfo = info;

                // Gate features that need a newer backend - hide/disable UI
                // for capabilities absent from older backends.
                if (info) {
                    useConfigStore().backendCapabilities = info.capabilities || {};
                    useConfigStore().backendApiVersion = info.api_version ?? 1;
                }

                showDatabaseHealthIssuesToastIfNeeded(this.appInfo.database_health_issues, ToastUtils);

                // check URL params for modal triggers
                const urlParams = new URLSearchParams(window.location.search);
                if (urlParams.has("show-guide")) {
                    this.$refs.tutorialModal.show();
                    // remove param from URL
                    urlParams.delete("show-guide");
                    const newUrl = window.location.pathname + (urlParams.toString() ? `?${urlParams.toString()}` : "");
                    window.history.replaceState({}, "", newUrl);
                } else if (urlParams.has("changelog")) {
                    if (!this.$refs.tutorialModal?.visible) {
                        this.$refs.changelogModal.show();
                    }
                    // remove param from URL
                    urlParams.delete("changelog");
                    const newUrl = window.location.pathname + (urlParams.toString() ? `?${urlParams.toString()}` : "");
                    window.history.replaceState({}, "", newUrl);
                } else if (!this.hasCheckedForModals) {
                    // check if we should show tutorial or changelog (only on first load)
                    this.hasCheckedForModals = true;
                    if (this.appInfo && !this.appInfo.tutorial_seen) {
                        this.$refs.tutorialModal.show();
                    } else if (this.maybeShowAndroidStorageUpgrade()) {
                        // upgrade prompt for existing internal-storage installs
                    } else if (await this.maybeShowPostInstallPrompt()) {
                        // registry prompts for existing users (bump revision to re-show)
                    } else if (
                        this.appInfo &&
                        !this.skipChangelogAfterTutorial &&
                        this.appInfo.changelog_seen_version !== "999.999.999" &&
                        this.appInfo.changelog_seen_version !== this.appInfo.version
                    ) {
                        // never stack the changelog over a tutorial that is
                        // already on screen. It wins the next check instead
                        if (this.$refs.tutorialModal?.visible) {
                            return;
                        }
                        // show changelog if version changed and not silenced forever
                        this.$refs.changelogModal.show();
                    } else if (this.maybeShowChannelPrompt()) {
                        // Testing/Beta one-time prompt after changelog
                    }
                }
            } catch (e) {
                // do nothing if failed to load app info
                console.log(e);
            }
        },
        maybeShowChannelPrompt() {
            if (!shouldShowChannelPrompt(this.appInfo)) {
                return false;
            }
            const modal = this.$refs.channelPromptModal;
            if (!modal || typeof modal.show !== "function") {
                return false;
            }
            return modal.show(this.appInfo) === true;
        },
        async getConfig() {
            try {
                const response = await window.api.get(apiPath("/config"));
                const next = response.data?.config;
                if (next && typeof next === "object") {
                    useConfigStore().mergeConfig(next);
                    this.config = next;
                    this.displayName = next.display_name;
                }
            } catch (e) {
                // do nothing if failed to load config
                console.log(e);
            }
        },
        applyAnnouncedEvent(json) {
            const identityHash = typeof json?.identity_hash === "string" ? json.identity_hash : "";
            if (identityHash && this.config?.identity_hash && identityHash !== this.config.identity_hash) {
                return;
            }
            const raw = json?.last_announced_at;
            if (raw != null && raw !== "") {
                const ts = Number(raw);
                if (this.config && Number.isFinite(ts)) {
                    useConfigStore().mergeConfig({ last_announced_at: ts });
                    this.config = { ...this.config, last_announced_at: ts };
                    return;
                }
            }
            this.getConfig();
        },
        async getBlockedDestinations() {
            try {
                const response = await window.api.get(apiPath("/blocked-destinations"));
                useIdentityStore().blockedDestinations = response.data.blocked_destinations || [];
            } catch (e) {
                console.log("Failed to load blocked destinations:", e);
            }
        },
        async getKeyboardShortcuts() {
            LiveTransport.send(
                JSON.stringify({
                    type: "keyboard_shortcuts.get",
                })
            );
        },
        async sendAnnounce() {
            try {
                await window.api.post(apiPath("/announce"));
                ToastUtils.success(this.$t("app.announce_sent"));
            } catch (e) {
                ToastUtils.error(this.$t("app.failed_announce"));
                console.log(e);
            }

            await this.getConfig();
        },
        async copyValue(value, label) {
            if (!value) return;
            try {
                await navigator.clipboard.writeText(value);
                ToastUtils.success(`${label} copied`);
            } catch {
                ToastUtils.success(value);
            }
        },
        async openLxmfQr() {
            if (!this.config?.lxmf_address_hash) return;
            try {
                const uri = this.getMyIdentityUri();
                this.lxmfQrDataUrl = await QRCode.toDataURL(uri, { margin: 1, scale: 6 });
                this.showLxmfQr = true;
            } catch {
                ToastUtils.error(this.$t("common.error"));
            }
        },
        getMyIdentityUri() {
            if (!this.config?.lxmf_address_hash) return null;
            const publicKey = this.config?.identity_public_key;
            // Bare hash when the pubkey is unknown: lxmf:// is not accepted
            // by every LXMF client, while the 32-hex form is.
            return publicKey ? `lxma://${this.config.lxmf_address_hash}:${publicKey}` : this.config.lxmf_address_hash;
        },
        async copyIdentityUri() {
            const uri = this.getMyIdentityUri();
            if (!uri) return;
            await this.copyValue(uri, "Identity URI");
        },
        async updateConfig(config, label = null) {
            try {
                if (window.api?.patch) {
                    const next = await patchServerConfig(config, window.api);
                    useConfigStore().mergeConfig(next);
                    this.config = { ...this.config, ...next };
                } else {
                    const requestId = `cfg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                    const ok = await new Promise((resolve) => {
                        const timer = setTimeout(() => {
                            if (this._pendingConfigSet?.requestId === requestId) {
                                this._pendingConfigSet = null;
                            }
                            resolve(false);
                        }, 8000);
                        this._pendingConfigSet = {
                            requestId,
                            resolve: (value) => {
                                clearTimeout(timer);
                                resolve(value);
                            },
                        };
                        LiveTransport.sendQueued(
                            JSON.stringify({
                                type: "config.set",
                                config: config,
                                request_id: requestId,
                            })
                        );
                    });
                    if (!ok) {
                        throw new Error("config.set failed or timed out");
                    }
                    useConfigStore().mergeConfig(config);
                    this.config = { ...this.config, ...config };
                }
                if (label) {
                    ToastUtils.success(
                        this.$t("app.setting_auto_saved", {
                            label: this.$t(`app.${label.toLowerCase().replace(/ /g, "_")}`),
                        })
                    );
                }
            } catch (e) {
                console.error(e);
                if (label) {
                    ToastUtils.error(this.$t("common.save_failed"));
                }
            }
        },
        onDisplayNameUpdate(value) {
            this.displayName = value;
            if (!String(value ?? "").trim()) {
                // An empty field is a step towards typing a new name. Saving
                // it would report a save that changed nothing.
                if (this.identitySaveTimer != null) {
                    clearTimeout(this.identitySaveTimer);
                    this.identitySaveTimer = null;
                }
                return;
            }
            this.scheduleIdentitySave();
        },
        scheduleIdentitySave() {
            if (this.identitySaveTimer != null) {
                clearTimeout(this.identitySaveTimer);
            }
            this.identitySaveTimer = setTimeout(() => {
                this.identitySaveTimer = null;
                void this.saveIdentitySettings();
            }, IDENTITY_SAVE_DEBOUNCE_MS);
        },
        flushIdentitySave() {
            if (this.identitySaveTimer != null) {
                clearTimeout(this.identitySaveTimer);
                this.identitySaveTimer = null;
            }
            if (!String(this.displayName ?? "").trim()) {
                // Leaving the field empty restores the saved name and says
                // so, instead of silently reverting after a claimed save.
                this.displayName = this.config?.display_name ?? "";
                ToastUtils.info(this.$t("app.display_name_required"));
                return;
            }
            void this.saveIdentitySettings();
        },
        async saveIdentitySettings() {
            const nextName = this.displayName;
            const currentName = this.config?.display_name ?? "";
            if (String(nextName) === String(currentName)) {
                return;
            }
            if (!String(nextName ?? "").trim()) {
                return;
            }
            await this.updateConfig(
                {
                    display_name: nextName,
                },
                "display_name_placeholder"
            );
        },
        async onAnnounceIntervalSecondsChange() {
            await this.updateConfig(
                {
                    auto_announce_interval_seconds: this.config.auto_announce_interval_seconds,
                },
                "announce_interval"
            );
        },
        async onAnnounceIntervalChange(seconds) {
            if (!this.config) {
                return;
            }
            this.config.auto_announce_interval_seconds = seconds;
            await this.onAnnounceIntervalSecondsChange();
        },
        async toggleTheme() {
            if (!this.config) {
                return;
            }
            const nextTheme = this.isDarkTheme ? "light" : "dark";
            this.config.theme = nextTheme;
            await this.updateConfig(
                {
                    theme: nextTheme,
                },
                "theme"
            );
        },
        async applyLocale(langCode) {
            if (!langCode) {
                return;
            }
            const ok = await setLocale(this.$i18n, langCode);
            if (!ok) {
                await setLocale(this.$i18n, "en");
            }
        },
        async onLanguageChange(langCode) {
            const code = normalizeUiLocaleCode(langCode);
            // Switch UI first so a slow or failed PATCH cannot leave the shell stuck on English.
            await this.applyLocale(code);
            await this.updateConfig(
                {
                    language: code,
                },
                "language"
            );
        },
        async composeNewMessage() {
            // go to messages route
            await this.$router.push({ name: "messages" });

            // emit global event handled by MessagesPage
            GlobalEmitter.emit(EMITTER_EVENTS.COMPOSE_NEW_MESSAGE);
        },
        emitPropagationSyncState() {
            GlobalEmitter.emit(EMITTER_EVENTS.PROPAGATION_SYNC_STATE, {
                syncing: this.isSyncingPropagationNode,
                result: this.propagationSyncResult,
            });
        },
        markPropagationSyncResult(result) {
            this.propagationSyncResult = result;
            if (this.propagationSyncResultTimer != null) {
                clearTimeout(this.propagationSyncResultTimer);
            }
            this.propagationSyncResultTimer = setTimeout(() => {
                this.propagationSyncResult = null;
                this.propagationSyncResultTimer = null;
                this.emitPropagationSyncState();
            }, 8000);
            this.emitPropagationSyncState();
        },
        async syncPropagationNode() {
            const propagationSyncToastKey = "propagation-sync-status";
            // ask to stop syncing if already syncing
            if (this.isSyncingPropagationNode) {
                if (await DialogUtils.confirm(this.$t("app.stop_sync_confirm"))) {
                    await this.stopSyncingPropagationNode();
                }
                return;
            }

            this.userInitiatedPropagationSync = true;

            // request sync
            try {
                const preferredHash = this.config?.lxmf_preferred_propagation_node_destination_hash;
                if (preferredHash) {
                    // Best-effort path priming. /sync also requests a path.
                    // Do not abort sync if this POST fails (stale CSRF / brief offline
                    // after a backgrounded web tab).
                    try {
                        await postRequestPath(window.api, preferredHash);
                    } catch {
                        // continue to sync
                    }
                }
                await window.api.post(apiPath("/lxmf/propagation-node/sync"));
            } catch (e) {
                this.userInitiatedPropagationSync = false;
                this.markPropagationSyncResult("error");
                const errorMessage =
                    e.response?.data?.message ?? e.response?.data?.error ?? this.$t("app.sync_error_generic");
                if (e.response?.data?.code === "propagation_node_not_configured") {
                    ToastUtils.show(errorMessage, "error", 8000, "propagation-node-not-configured", {
                        label: this.$t("common.configure"),
                        handler: () => this.$router.push({ name: "propagation-nodes" }),
                    });
                } else {
                    ToastUtils.error(errorMessage);
                }
                return;
            }

            await this.updatePropagationNodeStatus();

            // Guard to prevent overlapping poll calls
            this._isPropagationSyncPolling = false;
            const pollStartedAt = Date.now();
            const propagationSyncPollTimeoutMs = 120000;

            const poll = async () => {
                if (this._isPropagationSyncPolling) return;
                this._isPropagationSyncPolling = true;
                try {
                    await this.updatePropagationNodeStatus();
                    if (this.isSyncingPropagationNode) {
                        if (Date.now() - pollStartedAt > propagationSyncPollTimeoutMs) {
                            if (this._propagationSyncPollTimer != null) {
                                clearInterval(this._propagationSyncPollTimer);
                                this._propagationSyncPollTimer = null;
                            }
                            await this.stopSyncingPropagationNode();
                            this.userInitiatedPropagationSync = false;
                            this.markPropagationSyncResult("error");
                            ToastUtils.error(
                                this.$t("app.sync_error", {
                                    status: this.propagationSyncStatusLabel("path_timeout"),
                                })
                            );
                            return;
                        }
                        ToastUtils.loading(this.propagationSyncLiveToastMessage(), 0, propagationSyncToastKey);
                        return;
                    }
                    if (this._propagationSyncPollTimer != null) {
                        clearInterval(this._propagationSyncPollTimer);
                        this._propagationSyncPollTimer = null;
                    }
                    this.userInitiatedPropagationSync = false;
                    ToastUtils.dismiss(propagationSyncToastKey);
                    const status = this.propagationNodeStatus?.state;
                    const messagesReceived = this.propagationNodeStatus?.messages_received ?? 0;
                    const messagesStored = this.propagationNodeStatus?.messages_stored ?? 0;
                    const deliveryConfirmations = this.propagationNodeStatus?.delivery_confirmations ?? 0;
                    const messagesHidden = this.propagationNodeStatus?.messages_hidden ?? 0;
                    if (status === "complete" || status === "idle") {
                        this.markPropagationSyncResult("success");
                        const base = this.$t("app.sync_complete", { count: messagesReceived });
                        const details = `${messagesStored} stored, ${deliveryConfirmations} confirmations, ${messagesHidden} hidden`;
                        ToastUtils.success(`${base} (${details})`);
                    } else {
                        this.markPropagationSyncResult("error");
                        ToastUtils.error(
                            this.$t("app.sync_error", {
                                status: this.propagationSyncStatusLabel(status),
                            })
                        );
                    }
                } finally {
                    this._isPropagationSyncPolling = false;
                }
            };

            if (this.isSyncingPropagationNode) {
                ToastUtils.loading(this.propagationSyncLiveToastMessage(), 0, propagationSyncToastKey);
                this.emitPropagationSyncState();
                this._propagationSyncPollTimer = setInterval(poll, 500);
            } else {
                this.userInitiatedPropagationSync = false;
            }
            await poll();
        },
        propagationSyncStatusLabel(state) {
            if (state == null || state === "") {
                return this.$t("app.propagation_sync_state.unknown");
            }
            const key = `app.propagation_sync_state.${state}`;
            const translated = this.$t(key);
            return translated !== key ? translated : this.$t("app.propagation_sync_state.unknown");
        },
        propagationSyncLiveToastMessage() {
            const status = this.propagationNodeStatus?.state ?? "unknown";
            const progress = Math.round(this.propagationNodeStatus?.progress ?? 0);
            return this.$t("app.propagation_sync_live", {
                status: this.propagationSyncStatusLabel(status),
                progress,
            });
        },
        async stopSyncingPropagationNode() {
            const propagationSyncToastKey = "propagation-sync-status";
            try {
                await window.api.post(apiPath("/lxmf/propagation-node/stop-sync"));
            } catch {
                // do nothing on error
            }
            if (this._propagationSyncPollTimer != null) {
                clearInterval(this._propagationSyncPollTimer);
                this._propagationSyncPollTimer = null;
            }
            // Clear the polling guard flag
            this._isPropagationSyncPolling = false;
            this.userInitiatedPropagationSync = false;
            ToastUtils.dismiss(propagationSyncToastKey);
            await this.updatePropagationNodeStatus();
        },
        async cancelInboundDeliveries() {
            const count = this.inboundDeliveryCount;
            if (count <= 0) {
                return;
            }
            if (!(await DialogUtils.confirm(this.$t("app.cancel_inbound_confirm", { count })))) {
                return;
            }
            try {
                const response = await window.api.post(apiPath("/lxmf/propagation-node/cancel-inbound"), {});
                const cancelled = response?.data?.cancelled ?? 0;
                ToastUtils.success(this.$t("app.cancel_inbound_done", { count: cancelled }));
                if (response?.data?.inbound_deliveries) {
                    this.propagationNodeStatus = {
                        ...(this.propagationNodeStatus || {}),
                        inbound_delivery_count: response.data.inbound_delivery_count ?? 0,
                        inbound_deliveries: response.data.inbound_deliveries,
                    };
                } else {
                    await this.updatePropagationNodeStatus();
                }
            } catch (e) {
                ToastUtils.error(e.response?.data?.message ?? this.$t("app.cancel_inbound_failed"));
            }
        },
        async updatePropagationNodeStatus() {
            try {
                const response = await window.api.get(apiPath("/lxmf/propagation-node/status"));
                this.propagationNodeStatus = response.data.propagation_node_status;
                const state = this.propagationNodeStatus?.state;
                if (
                    this.userInitiatedPropagationSync &&
                    state &&
                    ![
                        "path_requested",
                        "link_establishing",
                        "link_established",
                        "request_sent",
                        "receiving",
                        "response_received",
                    ].includes(state)
                ) {
                    this.userInitiatedPropagationSync = false;
                }
            } catch {
                // do nothing on error
            }
        },
        formatSecondsAgo: function (seconds) {
            return Utils.formatSecondsAgo(seconds);
        },
        async updateRingtonePlayer() {
            // Stop current player if any
            if (this.ringtonePlayer) {
                this.ringtonePlayer.pause();
                this.ringtonePlayer = null;
            }

            if (this.config?.custom_ringtone_enabled) {
                try {
                    const response = await window.api.get(apiPath("/telephone/ringtones/status"));
                    const status = response.data;
                    if (status.has_custom_ringtone && status.id) {
                        this.ringtonePlayer = new Audio(apiPath(`/telephone/ringtones/${status.id}/audio`));
                        this.ringtonePlayer.loop = true;
                        if (status.volume !== undefined) {
                            this.ringtonePlayer.volume = status.volume;
                        }
                    }
                } catch (e) {
                    console.error("Failed to update ringtone player:", e);
                }
            }
        },
        playRingtone() {
            if (!this.ringtonePlayer || this.ringtoneAutoplayBlocked) {
                return;
            }
            if (this.ringtonePlayer.paused) {
                this.ringtonePlayer.play().catch((e) => {
                    if (e?.name === "NotAllowedError") {
                        // Browser autoplay policy blocked playback until user gesture.
                        // Stop retry spam. We retry once user interacts again.
                        this.ringtoneAutoplayBlocked = true;
                        return;
                    }
                    console.warn("Failed to play custom ringtone:", e);
                });
            }
        },
        stopRingtone() {
            if (this.ringtonePlayer) {
                try {
                    this.ringtonePlayer.pause();
                    this.ringtonePlayer.currentTime = 0;
                } catch {
                    // ignore errors during pause
                }
            }
        },
        async updateTelephoneStatus(options = {}) {
            try {
                // fetch status
                const response = await window.api.get(apiPath("/telephone/status"));
                const oldCall = this.activeCall;
                const newCall = response.data.active_call;

                // update ui
                this.activeCall = newCall;
                if (this.activeCall) {
                    this.toneGenerator.stop();
                }
                this.voicemailStatus = response.data.voicemail;
                this.initiationStatus = response.data.initiation_status;
                this.initiationTargetHash = response.data.initiation_target_hash;
                this.initiationTargetName = response.data.initiation_target_name;
                useUnreadStore().missedCallsCount = response.data?.missed_calls_unread_count ?? 0;

                // Update call ended state if needed
                const justEnded = oldCall != null && this.activeCall == null;
                const forceHistory = options.forceHistoryRefresh === true;
                if (justEnded || forceHistory) {
                    if (justEnded) {
                        this.lastCall = oldCall;
                        if (this.config?.telephone_tone_generator_enabled) {
                            this.toneGenerator.setVolume(this.config.telephone_tone_generator_volume);
                            this.toneGenerator.playBusyTone();
                        }
                    }

                    // Trigger history refresh
                    GlobalEmitter.emit(EMITTER_EVENTS.TELEPHONE_HISTORY_UPDATED);

                    if (justEnded && !this.wasDeclined) {
                        this.isCallEnded = true;
                    }

                    if (justEnded) {
                        if (this.endedTimeout) clearTimeout(this.endedTimeout);
                        this.endedTimeout = setTimeout(() => {
                            this.isCallEnded = false;
                            this.wasDeclined = false;
                            this.lastCall = null;
                        }, 5000);
                    }
                }

                // Handle outgoing ringback tone
                if (this.initiationStatus === "Ringing...") {
                    if (this.config?.telephone_tone_generator_enabled) {
                        this.toneGenerator.setVolume(this.config.telephone_tone_generator_volume);
                        this.toneGenerator.playRingback();
                    }
                } else if (!this.initiationStatus && !this.activeCall && !this.isCallEnded) {
                    // Only stop if we're not ringing, in a call, or just finished a call (busy tone playing)
                    this.toneGenerator.stop();
                }

                // Handle power management for calls
                if (DesktopUtils.isDesktop()) {
                    if (this.activeCall) {
                        window.desktop.setPowerSaveBlocker(true);
                    } else if (!this.initiationStatus) {
                        window.desktop.setPowerSaveBlocker(false);
                    }
                }

                // Handle opening call in separate window if enabled
                if (
                    (this.activeCall || this.initiationStatus) &&
                    this.config?.desktop_open_calls_in_separate_window &&
                    DesktopUtils.isDesktop()
                ) {
                    if (!this.isCallWindowOpen && !this.$route.meta.isPopout) {
                        this.isCallWindowOpen = true;
                        window.open("/call.html", "MeshChatXCallWindow", "width=600,height=800,noopener");
                    }
                } else {
                    this.isCallWindowOpen = false;
                }

                // Handle ringtone (only for incoming ringing)
                if (this.activeCall?.status === 4 && this.activeCall?.is_incoming) {
                    // Call is ringing
                    if (!this.ringtonePlayer && this.config?.custom_ringtone_enabled && !this.isFetchingRingtone) {
                        this.isFetchingRingtone = true;
                        try {
                            const caller_hash = this.activeCall.remote_identity_hash;
                            const ringResponse = await window.api.get(
                                apiPath(`/telephone/ringtones/status?caller_hash=${caller_hash}`)
                            );
                            const status = ringResponse.data;
                            if (status.has_custom_ringtone && status.id) {
                                // Double check if we still need to play it (call might have ended during await)
                                if (this.activeCall?.status === 4) {
                                    // Stop any existing player just in case
                                    this.stopRingtone();

                                    this.ringtonePlayer = new Audio(apiPath(`/telephone/ringtones/${status.id}/audio`));
                                    this.ringtonePlayer.loop = true;
                                    if (status.volume !== undefined) {
                                        this.ringtonePlayer.volume = status.volume;
                                    }
                                    this.playRingtone();
                                }
                            }
                        } finally {
                            this.isFetchingRingtone = false;
                        }
                    } else if (this.ringtonePlayer && this.activeCall?.status === 4) {
                        this.playRingtone();
                    }
                } else {
                    // Not ringing
                    if (this.ringtonePlayer) {
                        this.stopRingtone();
                        this.ringtonePlayer = null;
                    }
                }

                // Preserve local mute state if we're currently toggling
                if (newCall && oldCall) {
                    newCall.is_mic_muted = oldCall.is_mic_muted;
                    newCall.is_speaker_muted = oldCall.is_speaker_muted;
                }

                // If call just ended, show ended state for a few seconds
                if (justEnded) {
                    // Handled above
                } else if (this.activeCall != null) {
                    // if a new call starts, clear ended state
                    this.isCallEnded = false;
                    this.wasDeclined = false;
                    this.lastCall = null;
                    if (this.endedTimeout) clearTimeout(this.endedTimeout);
                } else if (!this.endedTimeout) {
                    // If no call and no ended state timeout active, ensure everything is reset
                    this.isCallEnded = false;
                    this.wasDeclined = false;
                    this.lastCall = null;
                }
            } catch {
                // do nothing on error
            }
        },
        onOverlayHangup() {
            if (this.activeCall && this.activeCall.is_incoming && this.activeCall.status === 4) {
                this.wasDeclined = true;
            }
        },
        onToggleMic(isMuted) {
            this.isMicMuting = true;
            if (this.activeCall) {
                this.activeCall.is_mic_muted = isMuted;
            }
            setTimeout(() => {
                this.isMicMuting = false;
            }, 2000);
        },
        onToggleSpeaker(isMuted) {
            this.isSpeakerMuting = true;
            if (this.activeCall) {
                this.activeCall.is_speaker_muted = isMuted;
            }
            setTimeout(() => {
                this.isSpeakerMuting = false;
            }, 2000);
        },
        onAppNameClick() {
            // user may be on mobile, and is unable to scroll back to sidebar, so let them tap app name to do it
            this.$refs["middle"]?.scrollTo({
                top: 0,
                left: 0,
                behavior: "smooth",
            });
            this.$router.push("/messages");
        },
        onAndroidIntentUri(event) {
            const uri = event?.detail;
            if (typeof uri !== "string" || uri.trim() === "") {
                return;
            }
            this.handleProtocolLink(uri.trim());
        },
        handleProtocolLink(url) {
            try {
                const normalizedUrl = String(url || "").trim();
                if (!normalizedUrl) {
                    return;
                }
                if (/^meshchatx:\/\/app\/messages\/?/i.test(normalizedUrl)) {
                    this.$router.push({ name: "messages" });
                    return;
                }
                if (/^meshchatx:\/\/app\/call\/?/i.test(normalizedUrl)) {
                    this.$router.push({ name: "call", query: { tab: "phone" } });
                    return;
                }
                try {
                    const u = new URL(normalizedUrl);
                    const proto = u.protocol.toLowerCase();
                    const host = u.hostname.toLowerCase();
                    if ((proto === "meshchatx:" || proto === "meshchat:") && host === "docs") {
                        let rel = u.searchParams.get("reticulum") ?? u.searchParams.get("path") ?? "";
                        rel = String(rel).trim();
                        if (!rel && u.pathname && u.pathname !== "/") {
                            try {
                                rel = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
                            } catch {
                                rel = u.pathname.replace(/^\/+/, "");
                            }
                        }
                        if (rel) {
                            this.$router.push({
                                name: "documentation",
                                query: { reticulum: encodeURIComponent(rel) },
                            });
                        } else {
                            this.$router.push({ name: "documentation" });
                        }
                        return;
                    }
                } catch {
                    /* not a valid URL, continue */
                }
                if (/^(meshchatx|meshchat):\/\/map\b/i.test(normalizedUrl)) {
                    this.confirmProtocolLinkIngest(normalizedUrl, true);
                    return;
                }
                if (/^(meshchatx|meshchat):\/\/relay\b/i.test(normalizedUrl)) {
                    this.openRelayShareLink(normalizedUrl);
                    return;
                }
                if (/^(meshchatx|meshchat):\/\//i.test(normalizedUrl)) {
                    try {
                        const u = new URL(normalizedUrl);
                        const host = (u.hostname || "").toLowerCase();
                        if (host && !["map", "docs", "relay", "app"].includes(host)) {
                            ToastUtils.error(this.$t("messages.unknown_meshchatx_link", { host }));
                            return;
                        }
                    } catch {
                        ToastUtils.error(this.$t("messages.unknown_meshchatx_link_generic"));
                        return;
                    }
                }
                if (/^lxm(a|f)?:\/\//i.test(normalizedUrl) && !/^lxmf:\/\/[0-9a-f]{32}\/?$/i.test(normalizedUrl)) {
                    this.confirmProtocolLinkIngest(normalizedUrl, false);
                }

                // lxma://<hash>:<pubkey> or lxmf://<hash> or rns://<hash>
                const cleanUrl = normalizedUrl
                    .replace(/^lxma:\/\//i, "")
                    .replace(/^lxmf:\/\//i, "")
                    .replace(/^rns:\/\//i, "");
                const hash = cleanUrl.split(":")[0].split("/")[0].replace("/", "");
                if (hash && hash.length === 32) {
                    this.$router.push({
                        name: "messages",
                        params: { destinationHash: hash },
                    });
                }
            } catch (e) {
                console.error("Failed to handle protocol link:", e);
            }
        },
        confirmProtocolLinkIngest(uri, isMap) {
            const scheme = isMap
                ? ""
                : (String(uri).match(/^lxm[af]?:\/\//i) || [""])[0].replace(/:\/\/$/i, "") || "lxm";
            const message = isMap
                ? this.$t("app.confirm_ingest_map_link")
                : this.$t("app.confirm_ingest_message_link", {
                      scheme,
                      size: Math.max(1, Math.round(String(uri).length / 1024)),
                  });
            DialogUtils.confirm(message).then((confirmed) => {
                if (!confirmed) {
                    return;
                }
                LiveTransport.send(
                    JSON.stringify({
                        type: "lxm.ingest_uri",
                        uri,
                    })
                );
            });
        },
        async openRelayShareLink(uri) {
            const parsed = parseRelayUri(uri);
            if (!parsed) {
                ToastUtils.error(this.$t("messages.relay_link_invalid"));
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
        handleKeyboardShortcut(action) {
            switch (action) {
                case "nav_messages":
                    this.$router.push({ name: "messages" });
                    break;
                case "nav_nomad":
                    this.$router.push({ name: "nomadnetwork" });
                    break;
                case "nav_map":
                    this.$router.push({ name: "map" });
                    break;
                case "nav_paper":
                    this.$router.push({ name: "paper-message" });
                    break;
                case "nav_archives":
                    this.$router.push({ name: "archives" });
                    break;
                case "nav_calls":
                    this.$router.push({ name: "call" });
                    break;
                case "nav_settings":
                    this.$router.push({ name: "settings" });
                    break;
                case "compose_message":
                    this.composeNewMessage();
                    break;
                case "sync_messages":
                    this.syncPropagationNode();
                    break;
                case "command_palette":
                    this.$refs.commandPalette?.toggle();
                    break;
                case "toggle_sidebar":
                    this.isSidebarCollapsed = !this.isSidebarCollapsed;
                    break;
            }
        },
    },
};
</script>

<style>
@reference "../style.css";
.banished-overlay {
    @apply absolute inset-0 z-100 flex items-center justify-center overflow-hidden pointer-events-none rounded-[inherit];
    background: rgba(220, 38, 38, 0.12);
    backdrop-filter: blur(3px) saturate(180%);
}

.banished-text {
    @apply font-black tracking-[0.3em] uppercase pointer-events-none opacity-40;
    font-size: clamp(1.5rem, 8vw, 6rem);
    color: #dc2626;
    transform: rotate(-12deg);
    text-shadow: 0 0 15px rgba(220, 38, 38, 0.4);
    border: 0.2em solid #dc2626;
    padding: 0.15em 0.4em;
    border-radius: 0.15em;
    background: rgba(255, 255, 255, 0.05);
}

.fade-blur-enter-active,
.fade-blur-leave-active {
    transition: all 0.5s ease;
}

.fade-blur-enter-from,
.fade-blur-leave-to {
    opacity: 0;
    backdrop-filter: blur(0);
}
</style>
