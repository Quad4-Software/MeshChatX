// SPDX-License-Identifier: 0BSD

import { getCurrentInstance, nextTick } from "vue";
import { STORAGE_KEYS } from "../../js/constants";
import { matchesSettingSearch, normalizeSearchString } from "../../js/settingsSearchUtils";
import {
    getSettingsTab,
    isAdvancedSettingsSection,
    normalizeSettingsTabId,
    SETTINGS_TABS,
    settingsSectionBelongsToTab,
    settingsSectionSearchExtras,
    settingsTabHasVisibleSections,
} from "../../js/settings/settingsTabs.js";
import { sectionAvailable } from "../../js/settings/settingsPageFormat.js";

export function useSettingsShellSearch(options = {}) {
    const {
        ownerInstance,
        resolveRoute,
        t,
        searchQuery,
        searchTabFilter,
        settingsMode,
        activeSettingsTab,
        sectionKeywords,
        settingsSearchActive,
        settingsSearchMatchedKeys,
        settingsSearchMatchCounts,
        effectiveSettingsTab,
    } = options;

    function onSettingsSearchInput(e) {
        const el = e?.target;
        if (!el || el.tagName !== "INPUT") return;
        searchQuery.value = el.value;
        if (!normalizeSearchString(searchQuery.value)) {
            searchTabFilter.value = null;
        }
    }

    function onSettingsSearchCompositionEnd(e) {
        const el = e?.target;
        if (!el || el.tagName !== "INPUT") return;
        searchQuery.value = el.value;
    }

    function clearSettingsSearch() {
        searchQuery.value = "";
        searchTabFilter.value = null;
    }

    function onSettingsSearchHotkey(e) {
        if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
        const active = document.activeElement;
        const inField =
            active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable);
        if (inField) return;
        e.preventDefault();
        const input = (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.settingsSearchInput;
        if (input && typeof input.focus === "function") {
            input.focus();
            if (typeof input.select === "function") {
                input.select();
            }
        }
    }

    function onSettingsNavSelect(tabId) {
        if (settingsSearchActive.value) {
            searchTabFilter.value = searchTabFilter.value === tabId ? null : tabId;
            return;
        }
        selectSettingsTab(tabId);
    }

    function sectionSearchTexts(sectionKey) {
        const keywords = sectionKeywords.value[sectionKey] || [];
        return [...keywords, ...settingsSectionSearchExtras(sectionKey)];
    }

    function sectionMatchesQuery(sectionKey) {
        if (!sectionAvailable(sectionKey)) return false;
        const matched = settingsSearchMatchedKeys.value;
        if (!matched) return true;
        return matched.has(sectionKey);
    }

    function matchesSearch(...texts) {
        return matchesSettingSearch(texts, (k) => t(k), searchQuery.value);
    }

    function showSection(sectionKey) {
        if (!sectionAvailable(sectionKey)) {
            return false;
        }
        if (settingsSearchActive.value) {
            if (!sectionMatchesQuery(sectionKey)) {
                return false;
            }
            const filter = searchTabFilter.value;
            if (filter && settingsSearchMatchCounts.value[filter] > 0) {
                return settingsSectionBelongsToTab(sectionKey, filter);
            }
            return true;
        }
        if (settingsMode.value === "simple" && isAdvancedSettingsSection(sectionKey)) {
            return false;
        }
        const tab = SETTINGS_TABS.find((entry) => entry.id === effectiveSettingsTab.value);
        return Boolean(tab && tab.sections.includes(sectionKey));
    }

    function applyRouteTarget() {
        const requestedSection = resolveRoute()?.query?.section;
        const requestedTab = resolveRoute()?.query?.tab;
        if (typeof requestedSection === "string" && requestedSection) {
            const tab = SETTINGS_TABS.find((entry) => entry.sections.includes(requestedSection));
            if (tab) {
                selectSettingsTab(tab.id);
            }
            nextTick(() => {
                const el = document.querySelector(`[data-settings-section="${requestedSection}"]`);
                if (el && typeof el.scrollIntoView === "function") {
                    el.scrollIntoView({ behavior: "smooth", block: "start" });
                }
            });
            return;
        }
        if (typeof requestedTab === "string" && requestedTab) {
            selectSettingsTab(requestedTab);
        }
    }

    function selectSettingsTab(tabId) {
        const normalized = normalizeSettingsTabId(tabId);
        // Programmatic selection of an all-advanced tab while in simple
        // mode promotes to advanced so the request is not silently dropped.
        if (
            settingsMode.value === "simple" &&
            !settingsSearchActive.value &&
            !settingsTabHasVisibleSections(getSettingsTab(normalized), "simple")
        ) {
            onSettingsModeChange("advanced");
        }
        activeSettingsTab.value = normalized;
    }

    function onSettingsModeChange(mode) {
        settingsMode.value = mode === "simple" ? "simple" : "advanced";
        try {
            localStorage.setItem(STORAGE_KEYS.SETTINGS_MODE, settingsMode.value);
        } catch {
            /* ignore */
        }
    }

    return {
        onSettingsSearchInput,
        onSettingsSearchCompositionEnd,
        clearSettingsSearch,
        onSettingsSearchHotkey,
        onSettingsNavSelect,
        sectionSearchTexts,
        sectionMatchesQuery,
        matchesSearch,
        showSection,
        applyRouteTarget,
        selectSettingsTab,
        onSettingsModeChange,
    };
}
