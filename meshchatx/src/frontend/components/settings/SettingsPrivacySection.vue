<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <SettingsSectionBlock
        v-show="showSection('privacyData')"
        :eyebrow="$t('app.privacy_eyebrow')"
        :title="$t('app.privacy_data_title')"
        :description="$t('app.privacy_data_description')"
        body-class="space-y-4"
    >
        <div class="space-y-3">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                {{ $t("app.privacy_subsection_device") }}
            </div>
            <label class="setting-toggle">
                <Toggle
                    id="local-message-auto-delete"
                    v-model="config.local_message_auto_delete_enabled"
                    @update:model-value="onLocalMessageAutoDeleteEnabledChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.local_message_auto_delete_title") }}</span>
                    <span class="setting-toggle__description">{{
                        $t("app.local_message_auto_delete_description")
                    }}</span>
                </span>
            </label>
            <div
                v-if="config.local_message_auto_delete_enabled"
                class="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-0 sm:pl-1"
            >
                <div class="space-y-1">
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.local_message_auto_delete_age") }}
                    </div>
                    <div class="flex flex-wrap items-center gap-2">
                        <input
                            v-model.number="config.local_message_auto_delete_value"
                            type="number"
                            min="1"
                            :max="config.local_message_auto_delete_unit === 'months' ? 120 : 10000"
                            class="input-field w-24"
                            :aria-label="$t('app.local_message_auto_delete_age')"
                            @input="onLocalMessageAutoDeleteParamsChange"
                        />
                        <select
                            v-model="config.local_message_auto_delete_unit"
                            class="input-field min-w-[7rem]"
                            :aria-label="$t('app.local_message_auto_delete_unit_aria')"
                            @change="onLocalMessageAutoDeleteParamsChange"
                        >
                            <option value="days">
                                {{ $t("app.local_message_auto_delete_unit_days") }}
                            </option>
                            <option value="months">
                                {{ $t("app.local_message_auto_delete_unit_months") }}
                            </option>
                        </select>
                    </div>
                    <div class="text-xs text-sem-fg-muted">
                        {{ $t("app.local_message_auto_delete_month_note") }}
                    </div>
                </div>
            </div>
        </div>

        <div class="border-t border-sem-border pt-4 space-y-3">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                {{ $t("app.privacy_eyebrow") }}
            </div>
            <div
                v-if="showWindowsScreenSecurity"
                class="p-4 rounded-2xl border border-sem-warning dark:border-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 space-y-3"
            >
                <div class="text-xs font-semibold uppercase tracking-wider text-sem-warning dark:text-sem-warning">
                    {{ $t("app.screen_security_drm_eyebrow") }}
                </div>
                <label class="setting-toggle">
                    <Toggle
                        id="screen-security-enabled"
                        v-model="screenSecurityEnabled"
                        :disabled="screenSecuritySaving"
                        @update:model-value="onScreenSecurityChange"
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.screen_security_enabled") }}</span>
                        <span class="setting-toggle__description">{{ $t("app.screen_security_description") }}</span>
                    </span>
                </label>
                <p class="text-xs text-amber-900/80 dark:text-amber-100/80">
                    {{ $t("app.screen_security_drm_note") }}
                </p>
            </div>
            <label class="setting-toggle">
                <Toggle
                    id="privacy-mode-enabled"
                    v-model="config.privacy_mode_enabled"
                    @update:model-value="onPrivacyModeChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.privacy_mode_enabled") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.privacy_mode_description") }}</span>
                </span>
            </label>

            <label class="setting-toggle">
                <Toggle
                    id="multi-session-warning-enabled"
                    v-model="config.multi_session_warning_enabled"
                    @update:model-value="onMultiSessionWarningChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.multi_session_warning_enabled") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.multi_session_warning_description") }}</span>
                </span>
            </label>

            <label class="setting-toggle">
                <Toggle
                    id="obfuscate-hops"
                    v-model="reticulumInstance.local_hops_delta"
                    :disabled="reticulumInstanceSaving"
                    @update:model-value="onLocalHopsDeltaChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.obfuscate_hops") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.obfuscate_hops_description") }}</span>
                </span>
            </label>

            <div class="border-t border-sem-border pt-4 space-y-4">
                <div class="text-[11px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                    {{ $t("app.rns_tuning_subsection") }}
                </div>
                <p class="text-xs text-sem-fg-muted">
                    {{ $t("app.rns_tuning_description") }}
                </p>

                <label class="setting-toggle">
                    <Toggle
                        id="rns-filter-required-only"
                        :model-value="!!reticulumInstance.tuning.filter.required_only"
                        :disabled="reticulumInstanceSaving"
                        @update:model-value="onTuningChange('filter', 'required_only', $event)"
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.rns_filter_required_only") }}</span>
                        <span class="setting-toggle__description">{{
                            $t("app.rns_filter_required_only_description")
                        }}</span>
                    </span>
                </label>

                <div class="space-y-1">
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.rns_filter_hop_limiter") }}
                    </div>
                    <input
                        type="number"
                        min="0"
                        max="128"
                        step="1"
                        class="input-field"
                        :disabled="reticulumInstanceSaving"
                        :value="reticulumInstance.tuning.filter.hop_limiter ?? ''"
                        :placeholder="String(reticulumInstance.tuning.filter.hop_limiter ?? '')"
                        @change="onTuningChange('filter', 'hop_limiter', $event.target.value)"
                    />
                    <div class="text-xs text-sem-fg-muted">
                        {{ $t("app.rns_filter_hop_limiter_description") }}
                    </div>
                </div>

                <label class="setting-toggle">
                    <Toggle
                        id="rns-stamp-destinations"
                        :model-value="!!reticulumInstance.tuning.stamps.stamp_destinations"
                        :disabled="reticulumInstanceSaving"
                        @update:model-value="onTuningChange('stamps', 'stamp_destinations', $event)"
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.rns_stamp_destinations") }}</span>
                        <span class="setting-toggle__description">{{
                            $t("app.rns_stamp_destinations_description")
                        }}</span>
                    </span>
                </label>

                <label class="setting-toggle">
                    <Toggle
                        id="rns-stamp-prs"
                        :model-value="!!reticulumInstance.tuning.stamps.stamp_prs"
                        :disabled="reticulumInstanceSaving"
                        @update:model-value="onTuningChange('stamps', 'stamp_prs', $event)"
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.rns_stamp_prs") }}</span>
                        <span class="setting-toggle__description">{{ $t("app.rns_stamp_prs_description") }}</span>
                    </span>
                </label>

                <label class="setting-toggle">
                    <Toggle
                        id="rns-always-stamp-lrs"
                        :model-value="!!reticulumInstance.tuning.stamps.always_stamp_lrs"
                        :disabled="reticulumInstanceSaving"
                        @update:model-value="onTuningChange('stamps', 'always_stamp_lrs', $event)"
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.rns_always_stamp_lrs") }}</span>
                        <span class="setting-toggle__description">{{
                            $t("app.rns_always_stamp_lrs_description")
                        }}</span>
                    </span>
                </label>

                <label class="setting-toggle">
                    <Toggle
                        id="rns-enforce-stamps"
                        :model-value="!!reticulumInstance.tuning.stamps.enforce_stamps"
                        :disabled="reticulumInstanceSaving"
                        @update:model-value="onTuningChange('stamps', 'enforce_stamps', $event)"
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.rns_enforce_stamps") }}</span>
                        <span class="setting-toggle__description">{{ $t("app.rns_enforce_stamps_description") }}</span>
                    </span>
                </label>

                <div class="grid grid-cols-2 gap-2">
                    <div
                        v-for="field in [
                            'destination_cost',
                            'destination_value',
                            'pr_cost',
                            'pr_value',
                            'lr_cost',
                            'lr_stamp_timeout',
                            'pr_stamp_timeout',
                            'max_workers',
                            'worker_niceness',
                        ]"
                        :key="field"
                        class="space-y-1"
                    >
                        <div class="text-xs font-medium text-sem-fg">{{ field }}</div>
                        <input
                            type="number"
                            step="any"
                            min="0"
                            class="input-field"
                            :disabled="reticulumInstanceSaving"
                            :value="reticulumInstance.tuning.stamps[field] ?? ''"
                            @change="onTuningChange('stamps', field, $event.target.value)"
                        />
                    </div>
                </div>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.rns_stamp_costs_description") }}
                </div>

                <div class="space-y-1 border-t border-sem-border pt-3">
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.rns_identity_stamp_value") }}
                    </div>
                    <input
                        v-model.number="config.rns_identity_stamp_value"
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0"
                        class="input-field"
                        @change="
                            updateConfig(
                                {
                                    rns_identity_stamp_value: config.rns_identity_stamp_value,
                                },
                                'rns_identity_stamp_value'
                            )
                        "
                    />
                    <div class="text-xs text-sem-fg-muted">
                        {{ $t("app.rns_identity_stamp_value_description") }}
                    </div>
                </div>
            </div>
        </div>

        <div class="border-t border-sem-border pt-4 space-y-4">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                {{ $t("app.privacy_subsection_telemetry") }}
            </div>
            <label class="setting-toggle">
                <Toggle
                    id="telemetry-enabled"
                    v-model="config.telemetry_enabled"
                    @update:model-value="
                        updateConfig({ telemetry_enabled: config.telemetry_enabled }, 'telemetry_enabled')
                    "
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.telemetry_enabled") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.telemetry_description") }}</span>
                </span>
            </label>
            <div v-if="config.telemetry_enabled" class="space-y-4">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.telemetry_trusted_peers") }}
                </div>
                <div v-if="trustedTelemetryPeers.length === 0" class="text-xs text-sem-fg-muted italic">
                    {{ $t("app.telemetry_no_trusted_peers") }}
                </div>
                <div v-else class="space-y-2">
                    <div
                        v-for="peer in trustedTelemetryPeers"
                        :key="peer.id"
                        class="flex items-center justify-between p-2 rounded-xl bg-sem-surface-muted border border-sem-border"
                    >
                        <div class="flex items-center gap-3">
                            <div
                                class="size-8 rounded-full bg-sem-surface-muted text-sem-accent flex items-center justify-center"
                            >
                                <MaterialDesignIcon icon-name="account" class="size-5" />
                            </div>
                            <div class="min-w-0">
                                <div class="text-sm font-bold text-sem-fg truncate">
                                    {{ peer.name }}
                                </div>
                                <div class="text-[10px] text-sem-fg-muted font-mono truncate">
                                    {{ peer.remote_identity_hash }}
                                </div>
                            </div>
                        </div>
                        <button
                            class="p-2 text-sem-fg-muted hover:text-sem-danger transition-colors"
                            :title="$t('app.telemetry_revoke_trust')"
                            @click="revokeTelemetryTrust(peer)"
                        >
                            <MaterialDesignIcon icon-name="shield-off-outline" class="size-5" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </SettingsSectionBlock>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SettingsSectionBlock from "./SettingsSectionBlock.vue";

const screenSecurityEnabled = defineModel("screenSecurityEnabled", { default: false });

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    config: {
        validator: (value) => value == null || typeof value === "object",
        default: null,
    },
    reticulumInstance: {
        validator: (value) => value == null || typeof value === "object",
        default: null,
    },
    reticulumInstanceSaving: {
        type: Boolean,
        required: true,
    },
    showWindowsScreenSecurity: {
        type: Boolean,
        required: true,
    },
    screenSecuritySaving: {
        type: Boolean,
        required: true,
    },
    trustedTelemetryPeers: {
        type: Array,
        required: true,
    },
    onLocalMessageAutoDeleteEnabledChange: {
        type: Function,
        required: true,
    },
    onLocalMessageAutoDeleteParamsChange: {
        type: Function,
        required: true,
    },
    onScreenSecurityChange: {
        type: Function,
        required: true,
    },
    onPrivacyModeChange: {
        type: Function,
        required: true,
    },
    onMultiSessionWarningChange: {
        type: Function,
        required: true,
    },
    onLocalHopsDeltaChange: {
        type: Function,
        required: true,
    },
    onTuningChange: {
        type: Function,
        required: true,
    },
    updateConfig: {
        type: Function,
        required: true,
    },
    revokeTelemetryTrust: {
        type: Function,
        required: true,
    },
});
</script>
