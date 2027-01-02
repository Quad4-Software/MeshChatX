// SPDX-License-Identifier: 0BSD

import { computed } from "vue";
import { useAuthStore } from "../../js/stores/authStore";
import { useNetworkStore } from "../../js/stores/networkStore";
import { useConfigStore } from "../../js/stores/configStore";
import { useUnreadStore } from "../../js/stores/unreadStore";
import { getHashPopoutValue } from "../../js/app/shellHashPopout.js";
import fatalErrorState from "../../js/fatalErrorState.js";
import DesktopUtils from "../../js/DesktopUtils";
import { shouldShowLanBindNoAuthBanner, shouldShowInsecureRemoteAccessBanner } from "../../js/lanBindWarning.js";
import { isMeshChatXAndroid } from "../../js/webAudioMicPermission.js";
import { listNavItems } from "../../js/registries/navRegistry";
import { orderedTopNavItems, topNavLayoutState } from "../../js/appTopNavLayout";
import { isDatabaseRecoveryError } from "../../js/networkRecovery.js";
import {
    applyNavLayout,
    captureNavLayout,
    cloneNavLayout,
    moveNavGroup,
    moveNavGroupByOffset,
    moveNavItem,
    moveNavItemByOffset,
    orderItemsByLayout,
    saveAppSidebarNavLayout,
} from "../../js/appSidebarNavLayout.js";
import ToastUtils from "../../js/ToastUtils";
import { channelBadgeClass, channelLabelKey, normalizeReleaseChannel } from "../../js/releaseChannel.js";
import { formatSecondsAgo } from "./appFormat.js";
import { resolveEffectiveTheme, shellCanvasBackgroundStyle } from "../../theme/themeEngine.js";

export function useAppShellChrome(options) {
    const {
        route,
        router,
        t,
        config,
        appInfo,
        displayName,
        lastAnnouncedTick,
        lanBindNoAuthBannerDismissed,
        insecureRemoteAccessBannerDismissed,
        userInitiatedPropagationSync,
        propagationNodeStatus,
        propagationSyncResult,
        shellRunning,
        wsDisconnected,
        wsDisconnectedDurationText,
        backendProcessExited,
        backendExitCode,
        isSidebarCollapsed,
        isSidebarNavEditing,
        sidebarNavLayoutSaved,
        sidebarNavLayoutDraft,
        isShowingMoreNav,
        systemPrefersDark,
        getSyncPropagationNode,
        getToggleTheme,
    } = options;

    function syncPropagationNode(...args) {
        return getSyncPropagationNode()(...args);
    }

    function toggleTheme(...args) {
        return getToggleTheme()(...args);
    }

    function isNavItemVisible(item) {
        if (!item) {
            return false;
        }
        if (item.visibleWhen === "rrcEnabled") {
            return rrcEnabled.value;
        }
        return true;
    }

    function navBadgeCount(item) {
        const source = item?.badge?.source;
        if (source === "unreadConversationsCount") {
            return unreadConversationsCount.value;
        }
        if (source === "relayChatUnreadCount") {
            return relayChatUnreadCount.value;
        }
        if (source === "missedCallsCount") {
            return missedCallsCount.value;
        }
        return 0;
    }

    function navBadgeText(item) {
        const count = navBadgeCount(item);
        const cap = item?.badge?.cap ?? 99;
        return count > cap ? `${cap}+` : String(count);
    }

    function onNavItemClick(item) {
        if (item.action === "syncMessages") {
            syncPropagationNode();
        } else if (item.action === "toggleTheme") {
            toggleTheme();
        } else if (item.route) {
            router.push(item.route);
        }
    }

    function enterSidebarNavEdit() {
        if (isSidebarCollapsed.value || isSidebarNavEditing.value) {
            return;
        }
        const view = applyNavLayout(rawVisibleNavItems.value, sidebarNavLayoutSaved.value, {
            includeEmptyGroups: useGroupedAppSidebar.value,
        });
        sidebarNavLayoutDraft.value = captureNavLayout(view.primaryGroups, view.moreItems);
        isSidebarNavEditing.value = true;
        if (useGroupedAppSidebar.value) {
            isShowingMoreNav.value = true;
        }
    }

    function discardSidebarNavEdit() {
        isSidebarNavEditing.value = false;
        sidebarNavLayoutDraft.value = null;
    }

    function saveSidebarNavLayout() {
        if (isSidebarCollapsed.value || !isSidebarNavEditing.value) {
            return;
        }
        const layout = sidebarNavLayoutDraft.value;
        if (!layout) {
            discardSidebarNavEdit();
            return;
        }
        saveAppSidebarNavLayout(layout);
        sidebarNavLayoutSaved.value = cloneNavLayout(layout);
        discardSidebarNavEdit();
        ToastUtils.success(t("app.nav_layout_saved"));
    }

    function onSidebarNavReorder(op) {
        if (!isSidebarNavEditing.value || isSidebarCollapsed.value || !op) {
            return;
        }
        const preservePlacement = !useGroupedAppSidebar.value;
        const items = rawVisibleNavItems.value;
        let layout = sidebarNavLayoutDraft.value;
        if (!layout) {
            return;
        }
        if (op.kind === "item") {
            layout = moveNavItem(layout, op.itemId, op.target, items, {
                preservePlacement,
            });
        } else if (op.kind === "group") {
            layout = moveNavGroup(layout, op.groupId, op.beforeGroupId);
        } else if (op.kind === "item-offset") {
            layout = moveNavItemByOffset(layout, op.itemId, op.delta, items, {
                preservePlacement,
            });
        } else if (op.kind === "group-offset") {
            layout = moveNavGroupByOffset(layout, op.groupId, op.delta);
        }
        sidebarNavLayoutDraft.value = layout;
    }

    function onMoreNavToggle() {
        if (isSidebarCollapsed.value) {
            router.push({
                name: "about",
            });
            return;
        }
        isShowingMoreNav.value = !isShowingMoreNav.value;
    }

    const showMainShell = computed(() => {
        if (!useAuthStore().authSessionResolved) {
            return false;
        }
        if (route?.name === "auth") {
            return false;
        }
        if (!useAuthStore().authEnabled) {
            return true;
        }
        return useAuthStore().authenticated;
    });

    const fatalError = computed(() => {
        return fatalErrorState.active;
    });

    const currentPopoutType = computed(() => {
        if (route?.meta?.popoutType) {
            return route.meta.popoutType;
        }
        return route?.query?.popout ?? getHashPopoutValue();
    });

    const isPopoutMode = computed(() => {
        return currentPopoutType.value != null;
    });

    const sidebarDisplayVersion = computed(() => {
        const info = appInfo.value || {};
        if (info.display_version) {
            return info.display_version;
        }
        const base = info.version || "";
        if (info.is_dev_build && base && !String(base).endsWith("-dev")) {
            return `${base}-dev`;
        }
        return base;
    });

    const sidebarVersionLabel = computed(() => {
        const version = sidebarDisplayVersion.value;
        if (!version) {
            return "";
        }
        const label = t("about.version", {
            version,
        });
        const short =
            appInfo.value?.git_commit_short ||
            (appInfo.value?.git_commit ? String(appInfo.value.git_commit).slice(0, 7) : "");
        if (appInfo.value?.is_dev_build && short) {
            return `${label} ${short}`;
        }
        return label;
    });

    const sidebarChannel = computed(() => {
        return normalizeReleaseChannel(appInfo.value?.build_channel);
    });

    const sidebarChannelLabel = computed(() => {
        if (!appInfo.value?.version) {
            return "";
        }
        return t(channelLabelKey(sidebarChannel.value));
    });

    const sidebarChannelBadgeClass = computed(() => {
        return channelBadgeClass(sidebarChannel.value);
    });

    const sidebarVersionTitle = computed(() => {
        const base = sidebarVersionLabel.value;
        const channel = sidebarChannelLabel.value;
        if (base && channel) {
            return `${base} (${channel})`;
        }
        return base;
    });

    const unreadConversationsCount = computed(() => {
        return useUnreadStore().unreadConversationsCount;
    });

    const relayChatUnreadCount = computed(() => {
        return useUnreadStore().relayChatUnreadCount;
    });

    const missedCallsCount = computed(() => {
        return useUnreadStore().missedCallsCount;
    });

    const rrcEnabled = computed(() => {
        return useConfigStore().config?.rrc_enabled !== false;
    });

    const rawVisibleNavItems = computed(() => {
        return listNavItems().filter((item) => !item.action && isNavItemVisible(item));
    });

    const rawTopNavItems = computed(() => {
        return listNavItems().filter((item) => isNavItemVisible(item));
    });

    const topNavItems = computed(() => {
        void topNavLayoutState.itemIds;
        return orderedTopNavItems(rawTopNavItems.value, topNavLayoutState.itemIds);
    });

    const activeNavLayout = computed(() => {
        if (isSidebarNavEditing.value && sidebarNavLayoutDraft.value) {
            return sidebarNavLayoutDraft.value;
        }
        return sidebarNavLayoutSaved.value;
    });

    const navLayoutView = computed(() => {
        return applyNavLayout(rawVisibleNavItems.value, activeNavLayout.value, {
            includeEmptyGroups: isSidebarNavEditing.value && useGroupedAppSidebar.value,
        });
    });

    const visibleNavItems = computed(() => {
        if (!useGroupedAppSidebar.value) {
            return orderItemsByLayout(rawVisibleNavItems.value, activeNavLayout.value);
        }
        const view = navLayoutView.value;
        return [...view.primaryGroups.flatMap((group) => group.items), ...view.moreItems];
    });

    const moreNavItems = computed(() => {
        return navLayoutView.value.moreItems;
    });

    const primaryNavGroups = computed(() => {
        return navLayoutView.value.primaryGroups;
    });

    const useGroupedAppSidebar = computed(() => {
        const layout = config.value?.app_sidebar_layout;
        return layout !== "classic";
    });

    const commandPaletteTitle = computed(() => {
        return t("command_palette.open_hint");
    });

    const lastAnnouncedSidebarLabel = computed(() => {
        if (!config.value?.last_announced_at) {
            return "";
        }
        void lastAnnouncedTick.value;
        return formatSecondsAgo(config.value.last_announced_at);
    });

    const propagationSyncOverlayIcon = computed(() => {
        if (isSyncingPropagationNode.value) {
            return "sync";
        }
        if (propagationSyncResult.value === "success") {
            return "check-circle";
        }
        if (propagationSyncResult.value === "error") {
            return "alert-circle";
        }
        return "sync";
    });

    const isSyncingPropagationNode = computed(() => {
        // Only treat sync as "running" in the chrome when the user started it.
        // Background auto-sync must not keep the header spinner forever.
        if (!userInitiatedPropagationSync.value) {
            return false;
        }
        return [
            "path_requested",
            "link_establishing",
            "link_established",
            "request_sent",
            "receiving",
            "response_received",
        ].includes(propagationNodeStatus.value?.state);
    });

    const inboundDeliveryCount = computed(() => {
        const count = propagationNodeStatus.value?.inbound_delivery_count;
        return Number.isFinite(Number(count)) ? Math.max(0, Number(count)) : 0;
    });

    const activeCallTab = computed(() => {
        return useConfigStore().activeCallTab;
    });

    const showWsDisconnectedBanner = computed(() => {
        return shellRunning.value && wsDisconnected.value && route?.name !== "auth";
    });

    const backendOfflineBannerLabel = computed(() => {
        const duration = wsDisconnectedDurationText.value;
        const durationSuffix = duration ? ` · ${duration}` : "";
        if (backendProcessExited.value) {
            const code =
                backendExitCode.value != null && backendExitCode.value !== "" ? ` (${backendExitCode.value})` : "";
            return `${t("app.backend_process_stopped")}${code}${durationSuffix}`;
        }
        return `${t("app.backend_disconnected")}${durationSuffix}`;
    });

    const showBackendRecoveryActions = computed(() => {
        return (
            showWsDisconnectedBanner.value &&
            backendProcessExited.value &&
            DesktopUtils.isDesktop() &&
            typeof window.desktop?.restartBackend === "function"
        );
    });

    const showNetworkDegradedBanner = computed(() => {
        return Boolean(useNetworkStore().networkDegraded) && route?.name !== "auth";
    });

    const showNetworkStartingBanner = computed(() => {
        return (
            Boolean(useNetworkStore().networkStarting) &&
            !useNetworkStore().networkDegraded &&
            !useNetworkStore().networkReady &&
            route?.name !== "auth"
        );
    });

    const showLanBindNoAuthBanner = computed(() => {
        return shouldShowLanBindNoAuthBanner({
            dismissed: lanBindNoAuthBannerDismissed.value,
            isDesktop: DesktopUtils.isDesktop(),
            isAndroid: isMeshChatXAndroid(),
            authEnabled: useAuthStore().authEnabled,
            isLoopbackBind: useAuthStore().isLoopbackBind,
            routeName: route?.name,
        });
    });

    const showInsecureRemoteAccessBanner = computed(() => {
        return shouldShowInsecureRemoteAccessBanner({
            dismissed: insecureRemoteAccessBannerDismissed.value,
            appInfo: appInfo.value,
            routeName: route?.name,
        });
    });

    const networkDegradedBannerLabel = computed(() => {
        const detail = useNetworkStore().networkDegradedError;
        if (detail && String(detail).trim()) {
            return String(detail).trim();
        }
        return t("app.network_degraded");
    });

    const showDatabaseRecoveryActions = computed(() => {
        return isDatabaseRecoveryError(useNetworkStore().networkDegradedError);
    });

    const identitySidebarLabel = computed(() => {
        const raw = displayName.value;
        const name = raw != null && String(raw).trim() !== "" ? String(raw).trim() : "";
        return name || t("app.my_identity");
    });

    const shellCanvasStyle = computed(() => {
        if (!config.value) {
            return {};
        }
        return {
            backgroundColor: shellCanvasBackgroundStyle(config.value, effectiveThemeMode.value),
        };
    });

    const effectiveThemeMode = computed(() => {
        return resolveEffectiveTheme(config.value?.theme, systemPrefersDark.value);
    });

    const isDarkTheme = computed(() => {
        return effectiveThemeMode.value === "dark";
    });

    const themeToggleIcon = computed(() => {
        if (config.value?.theme === "system") {
            return "theme-light-dark";
        }
        return isDarkTheme.value ? "brightness-6" : "brightness-4";
    });

    const themeToggleTitle = computed(() => {
        if (config.value?.theme === "system") {
            return t("app.system_theme");
        }
        return isDarkTheme.value ? t("app.light_theme") : t("app.dark_theme");
    });

    const isFirstStartup = computed(() => Boolean(useNetworkStore().firstStartup));

    return {
        isFirstStartup,
        isNavItemVisible,
        navBadgeCount,
        navBadgeText,
        onNavItemClick,
        enterSidebarNavEdit,
        discardSidebarNavEdit,
        saveSidebarNavLayout,
        onSidebarNavReorder,
        onMoreNavToggle,
        showMainShell,
        fatalError,
        currentPopoutType,
        isPopoutMode,
        sidebarDisplayVersion,
        sidebarVersionLabel,
        sidebarChannel,
        sidebarChannelLabel,
        sidebarChannelBadgeClass,
        sidebarVersionTitle,
        unreadConversationsCount,
        relayChatUnreadCount,
        missedCallsCount,
        rrcEnabled,
        rawVisibleNavItems,
        rawTopNavItems,
        topNavItems,
        activeNavLayout,
        navLayoutView,
        visibleNavItems,
        moreNavItems,
        primaryNavGroups,
        useGroupedAppSidebar,
        commandPaletteTitle,
        lastAnnouncedSidebarLabel,
        propagationSyncOverlayIcon,
        isSyncingPropagationNode,
        inboundDeliveryCount,
        activeCallTab,
        showWsDisconnectedBanner,
        backendOfflineBannerLabel,
        showBackendRecoveryActions,
        showNetworkDegradedBanner,
        showNetworkStartingBanner,
        showLanBindNoAuthBanner,
        showInsecureRemoteAccessBanner,
        networkDegradedBannerLabel,
        showDatabaseRecoveryActions,
        identitySidebarLabel,
        shellCanvasStyle,
        effectiveThemeMode,
        isDarkTheme,
        themeToggleIcon,
        themeToggleTitle,
    };
}
