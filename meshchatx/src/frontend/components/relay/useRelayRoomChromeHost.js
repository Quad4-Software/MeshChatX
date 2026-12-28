// SPDX-License-Identifier: 0BSD

import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";
import {
    clampAnnounceIntervalMinutes,
    clampHostRateLimit,
    resolveAnnounceIntervalSeconds,
} from "../../js/relay/relayChatPageHostLimits.js";
import {
    announceSliderPosToMinutes,
    formatAnnounceIntervalMinutes,
    parseAnnounceIntervalMinutes,
} from "../../js/announceIntervalSliderMap.js";
import { invokeRelayChatExposedMethod, relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";

export function useRelayRoomChromeHost(options = {}) {
    const {
        props,
        t,
        instance,
        resolveRoute,
        resolveRouter,
        messages,
        messageTimelineCache,
        messageTimelineCacheSignature,
        hasMorePrevious,
        roomSelectSequence,
        expandedPresenceGroups,
        lastDraftIdentityKey,
        saveDraft,
        identityScope,
        ignoredPeers,
        highlightWords,
        hideJoinPart,
        showDuplicateCount,
        relayPrefsLoadedKey,
        localMentionRooms,
        hubs,
        selectedHubHash,
        selectedRoom,
        members,
        composer,
        nickCycle,
        relayAtBottom,
        newMessagesBelow,
        expandedHubs,
        availableRoomsExpanded,
        availableRoomsRefreshing,
        sidebarMenu,
        messageMenu,
        joinRoomForms,
        removedHubHashes,
        removedRoomKeys,
        hubsLoaded,
        badKeyPromptInFlight,
        roomForms,
        showMembers,
        showSearch,
        membersSearch,
        messageSearch,
        showAddHub,
        showCreateHub,
        showHostHubSettings,
        hostHubSettingsId,
        showSettings,
        settingsHubHash,
        showChatPrefs,
        showIconPicker,
        hostModeration,
        view,
        tabOrder,
        relaySidebarCollapsed,
        relaySidebarWidthPx,
        dragTabIndex,
        dragOverTabIndex,
        orderedTabs,
        discovered,
        serverHubs,
        createHubForm,
        createAnnounceIntervalDraft,
        hostHubSettingsForm,
        hostAnnounceIntervalDraft,
        dragHubIndex,
        dragRoomHubHash,
        dragRoomIndex,
        smMq,
        smUp,
        relaySidebarDragging,
        settingsForm,
        addHubForm,
        hostUptimeTick,
        hostUptimeAnchorMs,
        createAnnounceIntervalMinutes,
        hostAnnounceIntervalMinutes,
        highlightWordDraft,
        messageTranslations,
        unreadDividerSeq,
        isPopoutMode,
    } = options;
    function fetchServers(...args) {
        return invokeRelayChatExposedMethod("fetchServers", args);
    }

    function hostedHubUptimeSeconds(hub) {
        void hostUptimeTick.value;
        if (!hub?.running) {
            return 0;
        }
        const base = Number(hub.uptime_seconds);
        if (!Number.isFinite(base) || base < 0) {
            return 0;
        }
        if (!hostUptimeAnchorMs.value) {
            return Math.floor(base);
        }
        return Math.floor(base + (Date.now() - hostUptimeAnchorMs.value) / 1000);
    }
    function formatUptime(seconds) {
        if (seconds == null || seconds < 0) {
            return "-";
        }
        let s = Math.floor(seconds);
        if (s < 60) {
            return `${s}s`;
        }
        if (s < 3600) {
            return `${Math.floor(s / 60)}m`;
        }
        if (s < 86400) {
            return `${Math.floor(s / 3600)}h`;
        }
        if (s < 30 * 86400) {
            return `${Math.floor(s / 86400)}d`;
        }
        const yearSec = 365 * 86400;
        const monthSec = 30 * 86400;
        const years = Math.floor(s / yearSec);
        s -= years * yearSec;
        const months = Math.floor(s / monthSec);
        s -= months * monthSec;
        const days = Math.floor(s / 86400);
        const parts = [];
        if (years) {
            parts.push(`${years}y`);
        }
        if (months) {
            parts.push(`${months}mo`);
        }
        if (days) {
            parts.push(`${days}d`);
        }
        return parts.length ? parts.join(" ") : "0d";
    }
    function onCreateAnnounceIntervalSlider(event) {
        const minutes = announceSliderPosToMinutes(event?.target?.value);
        createHubForm.value.announce_interval_seconds = minutes * 60;
        createAnnounceIntervalDraft.value = null;
    }
    function onCreateAnnounceIntervalFocus() {
        createAnnounceIntervalDraft.value = formatAnnounceIntervalMinutes(createAnnounceIntervalMinutes.value);
    }
    function onCreateAnnounceIntervalInput(event) {
        const raw = String(event?.target?.value ?? "");
        createAnnounceIntervalDraft.value = raw;
        if (raw.trim() === "") {
            return;
        }
        const minutes = parseAnnounceIntervalMinutes(raw);
        if (minutes != null) {
            createHubForm.value.announce_interval_seconds = clampAnnounceIntervalMinutes(minutes) * 60;
        }
    }
    function onCreateAnnounceIntervalBlur() {
        const parsed = parseAnnounceIntervalMinutes(createAnnounceIntervalDraft.value);
        const minutes = clampAnnounceIntervalMinutes(parsed ?? createAnnounceIntervalMinutes.value);
        createHubForm.value.announce_interval_seconds = minutes * 60;
        createAnnounceIntervalDraft.value = null;
    }
    function onHostAnnounceIntervalSlider(event) {
        const minutes = announceSliderPosToMinutes(event?.target?.value);
        hostHubSettingsForm.value.announce_interval_seconds = minutes * 60;
        hostAnnounceIntervalDraft.value = null;
    }
    function onHostAnnounceIntervalFocus() {
        hostAnnounceIntervalDraft.value = formatAnnounceIntervalMinutes(hostAnnounceIntervalMinutes.value);
    }
    function onHostAnnounceIntervalInput(event) {
        const raw = String(event?.target?.value ?? "");
        hostAnnounceIntervalDraft.value = raw;
        if (raw.trim() === "") {
            return;
        }
        const minutes = parseAnnounceIntervalMinutes(raw);
        if (minutes != null) {
            hostHubSettingsForm.value.announce_interval_seconds = clampAnnounceIntervalMinutes(minutes) * 60;
        }
    }
    function onHostAnnounceIntervalBlur() {
        const parsed = parseAnnounceIntervalMinutes(hostAnnounceIntervalDraft.value);
        const minutes = clampAnnounceIntervalMinutes(parsed ?? hostAnnounceIntervalMinutes.value);
        hostHubSettingsForm.value.announce_interval_seconds = minutes * 60;
        hostAnnounceIntervalDraft.value = null;
    }
    function openHostHubSettings(hub) {
        hostHubSettingsId.value = hub.id;
        hostHubSettingsForm.value = {
            name: hub.name || "",
            announce: hub.announce !== false,
            announce_interval_seconds: resolveAnnounceIntervalSeconds(hub.announce_interval_seconds),
            rate_limit_msgs_per_minute: clampHostRateLimit(hub.rate_limit_msgs_per_minute),
        };
        hostAnnounceIntervalDraft.value = null;
        showHostHubSettings.value = true;
    }
    async function saveHostHubSettings() {
        if (!hostHubSettingsId.value) {
            return;
        }
        try {
            await window.api.patch(apiPath(`/rrc/servers/${hostHubSettingsId.value}`), {
                name: hostHubSettingsForm.value.name.trim() || undefined,
                announce: hostHubSettingsForm.value.announce,
                announce_interval_seconds: hostHubSettingsForm.value.announce_interval_seconds,
                rate_limit_msgs_per_minute: clampHostRateLimit(hostHubSettingsForm.value.rate_limit_msgs_per_minute),
            });
            showHostHubSettings.value = false;
            ToastUtils.success(t("relay_chat.settings_saved"));
            await (exposedSetupState?.fetchServers ?? fetchServers)();
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || t("relay_chat.action_failed"));
        }
    }

    return {
        hostedHubUptimeSeconds,
        formatUptime,
        onCreateAnnounceIntervalSlider,
        onCreateAnnounceIntervalFocus,
        onCreateAnnounceIntervalInput,
        onCreateAnnounceIntervalBlur,
        onHostAnnounceIntervalSlider,
        onHostAnnounceIntervalFocus,
        onHostAnnounceIntervalInput,
        onHostAnnounceIntervalBlur,
        openHostHubSettings,
        saveHostHubSettings,
    };
}
