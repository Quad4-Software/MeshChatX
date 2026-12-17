// SPDX-License-Identifier: 0BSD

import { computed } from "vue";
import { useConfigStore } from "../../js/stores/configStore";
import { DEFAULT_RRC_HUB_ICON, normalizeMdiIconName } from "../../js/mdiIconNames.js";
import { filterRelayMembers } from "../../js/relayMessageSearch.js";
import { MIN_VIRTUAL_RELAY_ENTRIES } from "./relayMessageListVirtual.js";

export function useRelayPageComputeds(options) {
    const {
        tabOrder,
        tabs,
        composerOverlayHeight,
        resolveRoute,
        serverHubs,
        hubs,
        selectedHubHash,
        relaySidebarCollapsed,
        smUp,
        settingsHubHash,
        settingsForm,
        hostModeration,
        createHubForm,
        createAnnounceIntervalDraft,
        hostHubSettingsForm,
        hostAnnounceIntervalDraft,
        translationPacks,
        messageTimeline,
        members,
        membersSearch,
        showMembers,
        messages,
        secondsToAnnounceMinutes,
        announceMinutesToSliderPos,
        formatAnnounceIntervalMinutes,
    } = options;

    const orderedTabs = computed(() => {
        if (!Array.isArray(tabOrder.value) || tabOrder.value.length === 0) {
            return tabs.value;
        }
        const byId = new Map(tabs.value.map((t) => [t.id, t]));
        const ordered = [];
        for (const id of tabOrder.value) {
            const tab = byId.get(id);
            if (tab) {
                ordered.push(tab);
                byId.delete(id);
            }
        }
        for (const tab of byId.values()) {
            ordered.push(tab);
        }
        return ordered;
    });
    const rrcEnabled = computed(() => {
        return useConfigStore().config?.rrc_enabled !== false;
    });
    const composerByteLimit = computed(() => {
        return selectedHub.value?.max_msg_body_bytes || 350;
    });
    const composerChromeStyle = computed(() => {
        return {
            paddingBottom: "max(0.625rem, env(safe-area-inset-bottom, 0px))",
        };
    });
    const composerContentPad = computed(() => {
        return `${composerOverlayHeight.value + 8}px`;
    });
    const scrollFabBottom = computed(() => {
        return `${composerOverlayHeight.value + 10}px`;
    });
    const showUnreadBadges = computed(() => {
        return useConfigStore().config?.rrc_unread_badges_enabled !== false;
    });
    const isPopoutMode = computed(() => {
        return Boolean(resolveRoute()?.meta?.isPopout);
    });
    const canModerateSelectedHub = computed(() => {
        if (!selectedHub.value) {
            return false;
        }
        return serverHubs.value.some((s) => s.running && s.dest_hash === selectedHub.value.hub_hash);
    });
    const botsKnownHubs = computed(() => {
        const seen = new Set();
        const out = [];
        for (const h of serverHubs.value) {
            if (h.dest_hash && !seen.has(h.dest_hash)) {
                seen.add(h.dest_hash);
                out.push({ hash: h.dest_hash, name: h.name });
            }
        }
        for (const h of hubs.value) {
            if (h.hub_hash && !seen.has(h.hub_hash)) {
                seen.add(h.hub_hash);
                out.push({ hash: h.hub_hash, name: h.hub_name });
            }
        }
        return out;
    });
    const effectiveSidebarCollapsed = computed(() => {
        return relaySidebarCollapsed.value && smUp.value && !isPopoutMode.value;
    });
    const selectedHub = computed(() => {
        return hubs.value.find((hub) => hub.hub_hash === selectedHubHash.value) || null;
    });
    const settingsHub = computed(() => {
        if (!settingsHubHash.value) {
            return null;
        }
        return hubs.value.find((hub) => hub.hub_hash === settingsHubHash.value) || null;
    });
    const hostModerationHub = computed(() => {
        const current = hostModeration.value.hub;
        if (!current) {
            return null;
        }
        // fetchServers swaps the serverHubs objects. Re-resolve by id
        // so the moderation page sees live running/uptime/clients.
        return serverHubs.value.find((s) => s.id === current.id) || current;
    });
    const settingsHubIconPreview = computed(() => {
        return normalizeMdiIconName(settingsForm.value.hub_icon) || DEFAULT_RRC_HUB_ICON;
    });
    const createAnnounceIntervalMinutes = computed(() => {
        return secondsToAnnounceMinutes(createHubForm.value.announce_interval_seconds);
    });
    const createAnnounceIntervalSliderPos = computed(() => {
        return announceMinutesToSliderPos(createAnnounceIntervalMinutes.value);
    });
    const createAnnounceIntervalMinutesShown = computed(() => {
        if (createAnnounceIntervalDraft.value != null) {
            return createAnnounceIntervalDraft.value;
        }
        return formatAnnounceIntervalMinutes(createAnnounceIntervalMinutes.value);
    });
    const createAnnounceIntervalLabel = computed(() => {
        return formatAnnounceIntervalMinutes(createAnnounceIntervalMinutes.value);
    });
    const hostAnnounceIntervalMinutes = computed(() => {
        return secondsToAnnounceMinutes(hostHubSettingsForm.value.announce_interval_seconds);
    });
    const hostAnnounceIntervalSliderPos = computed(() => {
        return announceMinutesToSliderPos(hostAnnounceIntervalMinutes.value);
    });
    const hostAnnounceIntervalMinutesShown = computed(() => {
        if (hostAnnounceIntervalDraft.value != null) {
            return hostAnnounceIntervalDraft.value;
        }
        return formatAnnounceIntervalMinutes(hostAnnounceIntervalMinutes.value);
    });
    const hostAnnounceIntervalLabel = computed(() => {
        return formatAnnounceIntervalMinutes(hostAnnounceIntervalMinutes.value);
    });
    const translateTargetSelectOptions = computed(() => {
        const userLocale = (useConfigStore().config?.locale || navigator.language || "en").slice(0, 2);
        let displayNames;
        try {
            displayNames = new Intl.DisplayNames([userLocale], { type: "language" });
        } catch {
            displayNames = { of: (code) => code };
        }
        const opts = (translationPacks.value || []).map((pack) => {
            const pair = String(pack.pair || "")
                .toLowerCase()
                .slice(0, 4);
            const from = pack.from || pair.slice(0, 2);
            const to = pack.to || pair.slice(2, 4);
            const fromName = displayNames.of(from) || from;
            const toName = displayNames.of(to) || to;
            return {
                value: pair,
                label: `${fromName} -> ${toName}`,
            };
        });
        return opts
            .filter((opt) => opt.value.length === 4)
            .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));
    });
    const useVirtualMessageList = computed(() => {
        if (messageTimeline.value.length < MIN_VIRTUAL_RELAY_ENTRIES) {
            return false;
        }
        return useConfigStore().config?.message_list_virtualization !== false;
    });
    const filteredOnlineMembers = computed(() => {
        return filterRelayMembers(members.value, membersSearch.value);
    });
    const filteredOfflineMembers = computed(() => {
        return filterRelayMembers(offlineMembers.value, membersSearch.value);
    });
    const onlineMembers = computed(() => {
        return members.value;
    });
    const offlineMembers = computed(() => {
        if (!showMembers.value) {
            return [];
        }
        const onlineHashes = new Set(members.value.map((m) => m.hash));
        const seen = new Map();
        for (const msg of messages.value) {
            if (!msg.src || onlineHashes.has(msg.src) || seen.has(msg.src)) {
                continue;
            }
            seen.set(msg.src, { hash: msg.src, name: msg.nick || msg.src.slice(0, 12) });
        }
        return Array.from(seen.values()).sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    });

    return {
        orderedTabs,
        rrcEnabled,
        composerByteLimit,
        composerChromeStyle,
        composerContentPad,
        scrollFabBottom,
        showUnreadBadges,
        isPopoutMode,
        canModerateSelectedHub,
        botsKnownHubs,
        effectiveSidebarCollapsed,
        selectedHub,
        settingsHub,
        hostModerationHub,
        settingsHubIconPreview,
        createAnnounceIntervalMinutes,
        createAnnounceIntervalSliderPos,
        createAnnounceIntervalMinutesShown,
        createAnnounceIntervalLabel,
        hostAnnounceIntervalMinutes,
        hostAnnounceIntervalSliderPos,
        hostAnnounceIntervalMinutesShown,
        hostAnnounceIntervalLabel,
        translateTargetSelectOptions,
        useVirtualMessageList,
        filteredOnlineMembers,
        filteredOfflineMembers,
        onlineMembers,
        offlineMembers,
    };
}
