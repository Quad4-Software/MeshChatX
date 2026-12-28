// SPDX-License-Identifier: 0BSD

import { useSettingsConfigPersistence } from "./useSettingsConfigPersistence.js";
import { useSettingsShellSearch } from "./useSettingsShellSearch.js";
import { useSettingsShellPlatform } from "./useSettingsShellPlatform.js";
import { useSettingsShellEvents } from "./useSettingsShellEvents.js";
import { useSettingsShellAppearance } from "./useSettingsShellAppearance.js";

export function useSettingsShellHandlers(options = {}) {
    const { loadBatteryInterfaceRows, loadReticulumInstanceSettings, loadStickerCount, loadGifCount } = options;

    const configApi = useSettingsConfigPersistence(options);
    const searchApi = useSettingsShellSearch(options);
    const platformApi = useSettingsShellPlatform(options);
    const eventsApi = useSettingsShellEvents({
        ...options,
        onConfigEvent: configApi.onConfigEvent,
    });
    const appearanceApi = useSettingsShellAppearance({
        ...options,
        updateConfig: configApi.updateConfig,
        queueConfigSave: configApi.queueConfigSave,
        cancelConfigSave: configApi.cancelConfigSave,
        getConfig: configApi.getConfig,
    });

    function onIdentitySwitched() {
        // Debounced saves read config at fire time. Letting them
        // run now would PATCH the new identity with the old one's
        // values.
        configApi.invalidateConfigLoads();
        configApi.cancelPendingConfigSaves();
        configApi.getConfig();
        configApi.getServerSecurity();
        platformApi.getTrustedTelemetryPeers();
        loadStickerCount();
        loadGifCount();
        loadBatteryInterfaceRows();
        loadReticulumInstanceSettings();
        platformApi.loadAndroidShellPrivacy();
    }

    return {
        saveTimeouts: configApi.saveTimeouts,
        onIdentitySwitched,
        ...configApi,
        ...searchApi,
        ...platformApi,
        ...eventsApi,
        ...appearanceApi,
    };
}
