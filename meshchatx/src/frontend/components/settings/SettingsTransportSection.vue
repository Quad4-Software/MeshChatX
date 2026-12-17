<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Transport / shared instance / hop obfuscation -->
    <section v-show="showSection('transport')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Reticulum</div>
                <h2>{{ $t("app.transport_mode") }}</h2>
                <p>{{ $t("app.transport_description") }}</p>
            </div>
        </header>
        <div class="settings-section__body space-y-3">
            <label class="setting-toggle">
                <Toggle
                    id="transport-enabled"
                    v-model="config.is_transport_enabled"
                    @update:model-value="onIsTransportEnabledChangeWrapper"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.enable_transport_mode") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.transport_toggle_description") }}</span>
                </span>
            </label>
            <p v-if="reticulumInstance.is_connected_to_shared_instance" class="text-xs text-sem-warning">
                {{ $t("app.transport_shared_instance_notice") }}
            </p>

            <label class="setting-toggle">
                <Toggle
                    id="share-reticulum-instance"
                    v-model="reticulumInstance.share_instance"
                    :disabled="reticulumInstanceSaving"
                    @update:model-value="onShareInstanceChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.share_reticulum_instance") }}</span>
                    <span class="setting-toggle__description">{{
                        $t("app.share_reticulum_instance_description")
                    }}</span>
                </span>
            </label>

            <label class="setting-toggle">
                <Toggle
                    id="respond-to-probes"
                    v-model="reticulumInstance.respond_to_probes"
                    :disabled="reticulumInstanceSaving"
                    @update:model-value="onRespondToProbesChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.respond_to_probes") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.respond_to_probes_description") }}</span>
                </span>
            </label>

            <label class="setting-toggle">
                <Toggle
                    id="enable-remote-management"
                    v-model="reticulumInstance.enable_remote_management"
                    :disabled="reticulumInstanceSaving"
                    @update:model-value="onEnableRemoteManagementChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.enable_remote_management") }}</span>
                    <span class="setting-toggle__description">{{
                        $t("app.enable_remote_management_description")
                    }}</span>
                </span>
            </label>

            <div
                v-if="reticulumInstance.enable_remote_management"
                class="space-y-2 rounded-xl border border-sem-border bg-sem-surface-muted/40 p-3"
            >
                <label class="block space-y-1">
                    <span class="text-sm font-medium text-sem-fg">{{ $t("app.remote_management_allowed") }}</span>
                    <textarea
                        v-model="remoteManagementAllowedText"
                        rows="3"
                        class="w-full rounded-xl border border-sem-border bg-sem-surface px-3 py-2 font-mono text-xs text-sem-fg"
                        :disabled="reticulumInstanceSaving"
                        :placeholder="$t('app.remote_management_allowed_placeholder')"
                    ></textarea>
                    <span class="text-xs text-sem-fg-muted">{{ $t("app.remote_management_allowed_description") }}</span>
                </label>
                <div class="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        class="primary-chip px-3 py-1.5 text-xs"
                        :disabled="reticulumInstanceSaving"
                        @click="saveRemoteManagementAllowed"
                    >
                        {{ $t("app.remote_management_allowed_save") }}
                    </button>
                    <ManagementIdentityPicker
                        v-model="settingsMgmtIdentityPath"
                        class="min-w-[16rem] flex-1"
                        default-name="mgmt"
                        @update:identity-hash="onSettingsMgmtIdentityHash"
                    />
                </div>
                <p v-if="settingsMgmtIdentityHash" class="text-xs text-sem-fg-muted">
                    {{ $t("remote_mgmt.management_identity") }}:
                    <span class="font-mono break-all wrap-break-word min-w-0">{{ settingsMgmtIdentityHash }}</span>
                </p>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
                <label class="block space-y-1">
                    <span class="text-sm font-medium text-sem-fg">{{ $t("app.shared_instance_type") }}</span>
                    <select
                        v-model="reticulumInstance.shared_instance_type"
                        class="w-full rounded-xl border border-sem-border bg-sem-surface px-3 py-2 text-sm text-sem-fg"
                        :disabled="reticulumInstanceSaving"
                        @change="onSharedInstanceTypeChange"
                    >
                        <option value="">{{ $t("app.shared_instance_type_default") }}</option>
                        <option value="unix">unix</option>
                        <option value="tcp">tcp</option>
                    </select>
                    <span class="text-xs text-sem-fg-muted">{{ $t("app.shared_instance_type_description") }}</span>
                </label>
                <label class="block space-y-1">
                    <span class="text-sm font-medium text-sem-fg">{{ $t("app.instance_name") }}</span>
                    <input
                        v-model="reticulumInstance.instance_name"
                        type="text"
                        maxlength="64"
                        class="w-full rounded-xl border border-sem-border bg-sem-surface px-3 py-2 text-sm text-sem-fg"
                        :disabled="reticulumInstanceSaving"
                        @change="onInstanceNameChange"
                    />
                    <span class="text-xs text-sem-fg-muted">{{ $t("app.instance_name_description") }}</span>
                </label>
            </div>

            <div class="rounded-xl border border-sem-border bg-sem-surface-muted/40 p-3 space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.rpc_config") }}
                </div>
                <p class="text-xs text-sem-fg-muted">
                    {{ $t("app.rpc_config_description") }}
                </p>
                <p v-if="reticulumInstance.is_connected_to_shared_instance" class="text-xs text-sem-warning">
                    {{ $t("app.connected_to_shared_instance") }}
                </p>
                <div class="relative rounded-lg border border-sem-border/70 bg-white/60 dark:bg-sem-surface">
                    <pre class="text-xs font-mono whitespace-pre-wrap break-all text-sem-fg p-2 pr-12">{{
                        displayedRpcConfigSnippet
                    }}</pre>
                    <button
                        v-if="reticulumInstance.rpc_config_snippet"
                        type="button"
                        class="absolute top-1.5 right-1.5 inline-flex items-center justify-center rounded-lg p-1.5 text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted"
                        :aria-label="rpcKeyVisible ? $t('app.rpc_key_hide') : $t('app.rpc_key_show')"
                        :title="rpcKeyVisible ? $t('app.rpc_key_hide') : $t('app.rpc_key_show')"
                        @click="rpcKeyVisible = !rpcKeyVisible"
                    >
                        <MaterialDesignIcon
                            :icon-name="rpcKeyVisible ? 'eye-off-outline' : 'eye-outline'"
                            class="w-4 h-4"
                        />
                    </button>
                </div>
                <button
                    type="button"
                    class="inline-flex items-center gap-2 rounded-xl bg-sem-action-primary hover:bg-sem-action-primary-hover disabled:opacity-50 text-sem-action-primary-text text-sm font-semibold px-3 py-2"
                    :disabled="!reticulumInstance.rpc_config_snippet"
                    @click="copyRpcConfigSnippet"
                >
                    <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                    {{ $t("app.copy_rpc_config") }}
                </button>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ManagementIdentityPicker from "../tools/ManagementIdentityPicker.vue";

const remoteManagementAllowedText = defineModel("remoteManagementAllowedText", { default: "" });
const settingsMgmtIdentityPath = defineModel("settingsMgmtIdentityPath", { default: "" });
const rpcKeyVisible = defineModel("rpcKeyVisible", { default: false });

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
    settingsMgmtIdentityHash: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    displayedRpcConfigSnippet: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    onIsTransportEnabledChangeWrapper: {
        type: Function,
        required: true,
    },
    onShareInstanceChange: {
        type: Function,
        required: true,
    },
    onRespondToProbesChange: {
        type: Function,
        required: true,
    },
    onEnableRemoteManagementChange: {
        type: Function,
        required: true,
    },
    saveRemoteManagementAllowed: {
        type: Function,
        required: true,
    },
    onSettingsMgmtIdentityHash: {
        type: Function,
        required: true,
    },
    onSharedInstanceTypeChange: {
        type: Function,
        required: true,
    },
    onInstanceNameChange: {
        type: Function,
        required: true,
    },
    copyRpcConfigSnippet: {
        type: Function,
        required: true,
    },
});
</script>
