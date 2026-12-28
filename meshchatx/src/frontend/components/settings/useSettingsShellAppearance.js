// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import { applyAppearanceTheme } from "../../theme/themeEngine.js";
import { numOrNull } from "../../js/settings/settingsConfigService";

export function useSettingsShellAppearance(options = {}) {
    const { t, config, updateConfig, queueConfigSave, cancelConfigSave, getConfig } = options;

    async function onAnnounceLimitsChange() {
        const c = config;
        await updateConfig(
            {
                announce_max_stored_lxmf_delivery: numOrNull(c.announce_max_stored_lxmf_delivery),
                announce_max_stored_nomadnetwork_node: numOrNull(c.announce_max_stored_nomadnetwork_node),
                announce_max_stored_lxmf_propagation: numOrNull(c.announce_max_stored_lxmf_propagation),
                announce_max_stored_map_data: numOrNull(c.announce_max_stored_map_data),
                announce_fetch_limit_lxmf_delivery: numOrNull(c.announce_fetch_limit_lxmf_delivery),
                announce_fetch_limit_nomadnetwork_node: numOrNull(c.announce_fetch_limit_nomadnetwork_node),
                announce_fetch_limit_lxmf_propagation: numOrNull(c.announce_fetch_limit_lxmf_propagation),
                announce_fetch_limit_map_data: numOrNull(c.announce_fetch_limit_map_data),
                announce_search_max_fetch: numOrNull(c.announce_search_max_fetch),
                discovered_interfaces_max_return: numOrNull(c.discovered_interfaces_max_return),
            },
            "announce_limits"
        );
    }

    async function onAnnounceStoreToggle(key, value) {
        config[key] = value;
        await updateConfig({ [key]: value }, key);
    }

    async function onThemeChange() {
        applyAppearanceTheme(config);
        await updateConfig(
            {
                theme: config.theme,
            },
            "theme"
        );
    }

    async function onThemePresetChange() {
        applyAppearanceTheme(config);
        await updateConfig(
            {
                theme_preset: config.theme_preset,
            },
            "theme_preset"
        );
    }

    function onAccentColorChange() {
        queueConfigSave(
            "accent_color",
            async () => {
                applyAppearanceTheme(config);
                await updateConfig(
                    {
                        accent_color: config.accent_color,
                    },
                    "accent_color"
                );
            },
            600
        );
    }

    function onCustomCanvasColorChange() {
        queueConfigSave(
            "custom_canvas_color",
            async () => {
                applyAppearanceTheme(config);
                await updateConfig(
                    {
                        custom_canvas_color: config.custom_canvas_color,
                    },
                    "custom_canvas_color"
                );
            },
            600
        );
    }

    function onCustomSurfaceColorChange() {
        queueConfigSave(
            "custom_surface_color",
            async () => {
                applyAppearanceTheme(config);
                await updateConfig(
                    {
                        custom_surface_color: config.custom_surface_color,
                    },
                    "custom_surface_color"
                );
            },
            600
        );
    }

    async function onMessagesSidebarPositionChange() {
        const v = config.messages_sidebar_position === "right" ? "right" : "left";
        config.messages_sidebar_position = v;
        await updateConfig(
            {
                messages_sidebar_position: v,
            },
            "messages_sidebar_position"
        );
    }

    async function onAppSidebarLayoutChange() {
        const v = config.app_sidebar_layout === "classic" ? "classic" : "grouped";
        config.app_sidebar_layout = v;
        await updateConfig(
            {
                app_sidebar_layout: v,
            },
            "app_sidebar_layout"
        );
    }

    async function onMessageFontSizeChange() {
        queueConfigSave(
            "message_font_size",
            async () => {
                await updateConfig(
                    {
                        message_font_size: config.message_font_size,
                    },
                    "message_font_size"
                );
            },
            1000
        );
    }

    async function onDisplayNameChange() {
        if (!String(config.display_name ?? "").trim()) {
            // An empty field is a step towards typing a new name. Saving
            // it would bounce the saved name back into the field and
            // report a save that changed nothing.
            cancelConfigSave("display_name");
            return;
        }
        queueConfigSave(
            "display_name",
            async () => {
                await updateConfig(
                    {
                        display_name: config.display_name,
                    },
                    "display_name"
                );
            },
            600
        );
    }

    async function onDisplayNameBlur() {
        if (String(config.display_name ?? "").trim()) {
            return;
        }
        // Leaving the field empty restores the saved name and says so,
        // instead of silently reverting after a claimed save.
        await getConfig();
        ToastUtils.info(t("app.display_name_required"));
    }

    async function onMessageIconSizeChange() {
        queueConfigSave(
            "message_icon_size",
            async () => {
                await updateConfig(
                    {
                        message_icon_size: config.message_icon_size,
                    },
                    "message_icon_size"
                );
            },
            1000
        );
    }

    function onUiTransparencyChange() {
        queueConfigSave(
            "ui_transparency",
            async () => {
                const n = Number(config.ui_transparency);
                const v = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
                config.ui_transparency = v;
                await updateConfig(
                    {
                        ui_transparency: v,
                    },
                    "ui_transparency"
                );
            },
            400
        );
    }

    async function onUiGlassEnabledChange() {
        await updateConfig(
            {
                ui_glass_enabled: config.ui_glass_enabled,
            },
            "ui_glass_enabled"
        );
    }

    async function onMessagesMultiPaneEnabledChange() {
        await updateConfig(
            {
                messages_multi_pane_enabled: config.messages_multi_pane_enabled,
            },
            "messages_multi_pane_enabled"
        );
    }

    async function onNomadTabsEnabledChange() {
        await updateConfig(
            {
                nomad_tabs_enabled: config.nomad_tabs_enabled,
            },
            "nomad_tabs_enabled"
        );
    }

    async function onNomadPrivateTabsEnabledChange() {
        await updateConfig(
            {
                nomad_private_tabs_enabled: config.nomad_private_tabs_enabled,
            },
            "nomad_private_tabs_enabled"
        );
    }

    async function onNomadHistoryEnabledChange() {
        await updateConfig(
            {
                nomad_history_enabled: config.nomad_history_enabled,
            },
            "nomad_history_enabled"
        );
    }

    async function onUiFontFamilyChange() {
        await updateConfig(
            {
                ui_font_family: config.ui_font_family,
            },
            "ui_font_family"
        );
    }

    async function onUiCustomFontChange(payload) {
        if (!payload || typeof payload !== "object") return;
        const patch = {};
        if (typeof payload.ui_font_family === "string") patch.ui_font_family = payload.ui_font_family;
        if (typeof payload.ui_custom_font_name === "string") patch.ui_custom_font_name = payload.ui_custom_font_name;
        if (typeof payload.ui_custom_font_data === "string") patch.ui_custom_font_data = payload.ui_custom_font_data;
        if (Object.keys(patch).length) {
            Object.assign(config, patch);
            await updateConfig(patch, "ui_font_family");
        }
    }

    async function onRrcEnabledChange() {
        await updateConfig(
            {
                rrc_enabled: config.rrc_enabled,
            },
            "rrc_enabled"
        );
    }

    async function onRrcUnreadBadgesEnabledChange() {
        await updateConfig(
            {
                rrc_unread_badges_enabled: config.rrc_unread_badges_enabled,
            },
            "rrc_unread_badges_enabled"
        );
    }

    return {
        onAnnounceLimitsChange,
        onAnnounceStoreToggle,
        onThemeChange,
        onThemePresetChange,
        onAccentColorChange,
        onCustomCanvasColorChange,
        onCustomSurfaceColorChange,
        onMessagesSidebarPositionChange,
        onAppSidebarLayoutChange,
        onMessageFontSizeChange,
        onDisplayNameChange,
        onDisplayNameBlur,
        onMessageIconSizeChange,
        onUiTransparencyChange,
        onUiGlassEnabledChange,
        onMessagesMultiPaneEnabledChange,
        onNomadTabsEnabledChange,
        onNomadPrivateTabsEnabledChange,
        onNomadHistoryEnabledChange,
        onUiFontFamilyChange,
        onUiCustomFontChange,
        onRrcEnabledChange,
        onRrcUnreadBadgesEnabledChange,
    };
}
