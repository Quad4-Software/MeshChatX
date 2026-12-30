<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Location (map & coordinates) -->
    <section
        v-show="showSection('location')"
        data-settings-section="location"
        class="settings-section break-inside-avoid"
    >
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">{{ $t("app.settings_map_eyebrow") }}</div>
                <h2>{{ $t("app.map_settings_title") }}</h2>
                <p>{{ $t("app.map_settings_desc") }}</p>
            </div>
        </header>
        <div class="settings-section__body space-y-4">
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.location_source") }}
                </div>
                <select
                    v-model="config.location_source"
                    class="input-field"
                    @change="updateConfig({ location_source: config.location_source }, 'location_source')"
                >
                    <option value="disabled">{{ $t("app.location_source_disabled") }}</option>
                    <option value="browser">{{ $t("app.location_source_browser") }}</option>
                    <option v-if="isAndroidLocationSourceAvailable" value="android">
                        {{ $t("app.location_source_android") }}
                    </option>
                    <option value="manual">{{ $t("app.location_source_manual") }}</option>
                </select>
                <div v-if="config.location_source === 'disabled'" class="text-xs text-sem-fg-muted">
                    {{ $t("app.location_source_disabled_desc") }}
                </div>
                <div v-if="config.location_source === 'browser'" class="text-xs text-sem-fg-muted">
                    {{ $t("app.location_source_browser_desc") }}
                </div>
                <div v-if="config.location_source === 'android'" class="text-xs text-sem-fg-muted">
                    {{ $t("app.location_source_android_desc") }}
                </div>
                <div v-if="config.location_source === 'manual'" class="text-xs text-sem-fg-muted">
                    {{ $t("app.location_source_manual_desc") }}
                </div>
            </div>

            <div v-if="config.location_source === 'manual'" class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.location_manual_lat") }}
                    </div>
                    <input
                        v-model="config.location_manual_lat"
                        type="text"
                        class="input-field"
                        placeholder="0.0"
                        @input="
                            updateConfig({ location_manual_lat: config.location_manual_lat }, 'location_manual_lat')
                        "
                    />
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.location_manual_lon") }}
                    </div>
                    <input
                        v-model="config.location_manual_lon"
                        type="text"
                        class="input-field"
                        placeholder="0.0"
                        @input="
                            updateConfig({ location_manual_lon: config.location_manual_lon }, 'location_manual_lon')
                        "
                    />
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.location_manual_alt") }}
                    </div>
                    <input
                        v-model="config.location_manual_alt"
                        type="text"
                        class="input-field"
                        placeholder="0.0"
                        @input="
                            updateConfig({ location_manual_alt: config.location_manual_alt }, 'location_manual_alt')
                        "
                    />
                </div>
            </div>

            <div class="space-y-2 border-t border-sem-border pt-4">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.map_defaults_heading") }}
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.map_default_lat") }}
                        </div>
                        <input
                            v-model="config.map_default_lat"
                            type="text"
                            class="input-field"
                            @input="updateConfig({ map_default_lat: config.map_default_lat }, 'map_default_lat')"
                        />
                    </div>
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.map_default_lon") }}
                        </div>
                        <input
                            v-model="config.map_default_lon"
                            type="text"
                            class="input-field"
                            @input="updateConfig({ map_default_lon: config.map_default_lon }, 'map_default_lon')"
                        />
                    </div>
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.map_default_zoom") }}
                        </div>
                        <input
                            v-model.number="config.map_default_zoom"
                            type="number"
                            class="input-field"
                            @input="updateConfig({ map_default_zoom: config.map_default_zoom }, 'map_default_zoom')"
                        />
                    </div>
                </div>
            </div>

            <div class="space-y-2 border-t border-sem-border pt-4">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.map_tiles_heading") }}
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.map_tile_server_url") }}
                    </div>
                    <input
                        v-model="config.map_tile_server_url"
                        type="text"
                        class="input-field"
                        @input="
                            updateConfig({ map_tile_server_url: config.map_tile_server_url }, 'map_tile_server_url')
                        "
                    />
                </div>
                <div class="space-y-2">
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.map_nominatim_api_url") }}
                    </div>
                    <input
                        v-model="config.map_nominatim_api_url"
                        type="text"
                        class="input-field"
                        @input="
                            updateConfig(
                                { map_nominatim_api_url: config.map_nominatim_api_url },
                                'map_nominatim_api_url'
                            )
                        "
                    />
                </div>
                <div>
                    <label class="setting-label">{{ $t("app.map_coordinate_format") }}</label>
                    <select
                        v-model="config.map_coordinate_format"
                        class="input-field"
                        @change="
                            updateConfig(
                                { map_coordinate_format: config.map_coordinate_format },
                                'map_coordinate_format'
                            )
                        "
                    >
                        <option value="wgs84">{{ $t("app.map_coordinate_format_wgs84") }}</option>
                        <option value="utm">{{ $t("app.map_coordinate_format_utm") }}</option>
                        <option value="mgrs">{{ $t("app.map_coordinate_format_mgrs") }}</option>
                        <option value="olc">{{ $t("app.map_coordinate_format_olc") }}</option>
                    </select>
                </div>
                <label class="setting-toggle">
                    <Toggle v-model="config.map_offline_enabled" @update:model-value="onMapOfflineToggle" />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.map_offline_enabled") }}</span>
                    </span>
                </label>
                <label class="setting-toggle">
                    <Toggle
                        v-model="config.map_tile_cache_enabled"
                        @update:model-value="
                            updateConfig(
                                { map_tile_cache_enabled: config.map_tile_cache_enabled },
                                'map_tile_cache_enabled'
                            )
                        "
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.map_tile_cache_enabled") }}</span>
                    </span>
                </label>
            </div>

            <div class="space-y-3 border-t border-sem-border pt-4">
                <div>
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.map_overlay_limits_heading") }}
                    </div>
                    <div class="text-xs text-sem-fg-muted">
                        {{ $t("app.map_overlay_limits_desc") }}
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div v-for="field in mapOverlayLimitFields" :key="field.key" class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t(field.labelKey) }}
                        </div>
                        <input
                            v-model.number="config[field.key]"
                            type="number"
                            class="input-field"
                            :min="field.min"
                            :max="field.max"
                            @change="onMapOverlayLimitChange(field.key)"
                        />
                        <div class="text-[10px] text-sem-fg-muted">{{ field.min }} .. {{ field.max }}</div>
                    </div>
                </div>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { getCurrentInstance } from "vue";
import Toggle from "../forms/Toggle.vue";
import { confirmInternetAccess } from "../../js/internetAccessConfirm.js";
import { PLANET_PM_TILES_URL } from "../../js/mapTileProviders.js";

const instance = getCurrentInstance();
const t = (key, params) => {
    const translate = instance?.proxy?.$t;
    return typeof translate === "function" ? translate(key, params) : key;
};

const props = defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    config: {
        validator: (value) => value == null || typeof value === "object",
        default: null,
    },
    updateConfig: {
        type: Function,
        required: true,
    },
    isAndroidLocationSourceAvailable: {
        type: Boolean,
        required: true,
    },
    mapOverlayLimitFields: {
        type: Array,
        required: true,
    },
    onMapOverlayLimitChange: {
        type: Function,
        required: true,
    },
});

async function onMapOfflineToggle(enabled) {
    if (enabled === false) {
        const confirmed = await confirmInternetAccess({
            t,
            action: t("internet_confirm.action_map_online"),
            url: props.config?.map_tile_server_url || PLANET_PM_TILES_URL,
        });
        if (!confirmed) {
            // eslint-disable-next-line vue/no-mutating-props
            props.config.map_offline_enabled = true;
            return;
        }
    }
    props.updateConfig({ map_offline_enabled: enabled }, "map_offline_enabled");
}
</script>
