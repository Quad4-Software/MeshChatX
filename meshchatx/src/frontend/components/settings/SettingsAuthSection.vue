<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Authentication -->
    <section v-show="showSection('auth')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Security</div>
                <h2>Authentication</h2>
                <p>Require a password to access the web interface.</p>
            </div>
        </header>
        <div class="settings-section__body space-y-3">
            <label class="setting-toggle">
                <Toggle
                    id="auth-enabled"
                    v-model="config.auth_enabled"
                    :disabled="!!config.auth_env_managed"
                    @update:model-value="onAuthEnabledChange"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">Enable Authentication</span>
                    <span class="setting-toggle__description">Protect your instance with a password.</span>
                </span>
            </label>
            <div v-if="config.auth_enabled" class="info-callout">
                <p class="text-sm">
                    Authentication is currently enabled. You will be asked for your password when accessing the web
                    interface.
                </p>
            </div>
            <div v-if="config.auth_env_managed" class="info-callout">
                <p class="text-sm">{{ $t("app.auth_env_managed") }}</p>
            </div>

            <div class="space-y-3 border-t border-sem-border pt-4">
                <div>
                    <div class="text-sm font-medium text-sem-fg">
                        {{ $t("app.oidc_title") }}
                    </div>
                    <p class="text-xs text-sem-fg-muted mt-1">
                        {{ $t("app.oidc_description") }}
                    </p>
                </div>
                <label class="setting-toggle">
                    <Toggle
                        id="oidc-enabled"
                        v-model="config.oidc_enabled"
                        :disabled="!!config.oidc_env_managed"
                        @update:model-value="onOidcEnabledChange"
                    />
                    <span class="setting-toggle__label">
                        <span class="setting-toggle__title">{{ $t("app.oidc_enable") }}</span>
                        <span class="setting-toggle__description">{{ $t("app.oidc_enable_description") }}</span>
                    </span>
                </label>
                <div v-if="config.oidc_env_managed" class="info-callout">
                    <p class="text-sm">{{ $t("app.oidc_env_managed") }}</p>
                </div>
                <template v-if="config.oidc_enabled">
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.oidc_issuer_url") }}
                        </div>
                        <input
                            v-model="config.oidc_issuer_url"
                            type="text"
                            class="input-field font-mono text-xs"
                            :disabled="!!config.oidc_env_managed"
                            :placeholder="$t('app.oidc_issuer_placeholder')"
                            @input="onOidcConfigChange"
                        />
                    </div>
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.oidc_client_id") }}
                        </div>
                        <input
                            v-model="config.oidc_client_id"
                            type="text"
                            class="input-field font-mono text-xs"
                            :disabled="!!config.oidc_env_managed"
                            @input="onOidcConfigChange"
                        />
                    </div>
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.oidc_client_secret") }}
                        </div>
                        <div class="flex gap-2">
                            <input
                                v-model="oidcClientSecret"
                                type="password"
                                class="input-field font-mono text-xs flex-1"
                                :disabled="!!config.oidc_env_managed"
                                :placeholder="
                                    config.oidc_client_secret_set ? $t('app.oidc_client_secret_configured') : ''
                                "
                                autocomplete="new-password"
                                @input="onOidcSecretChange"
                            />
                            <button
                                v-if="config.oidc_client_secret_set && !config.oidc_env_managed"
                                type="button"
                                class="px-2 py-1 text-xs rounded border border-sem-danger text-sem-danger hover:bg-sem-danger/15"
                                @click="clearOidcSecret"
                            >
                                {{ $t("app.oidc_client_secret_clear") }}
                            </button>
                        </div>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div class="space-y-2">
                            <div class="text-sm font-medium text-sem-fg">
                                {{ $t("app.oidc_display_name_label") }}
                            </div>
                            <input
                                v-model="config.oidc_display_name"
                                type="text"
                                class="input-field text-xs"
                                :disabled="!!config.oidc_env_managed"
                                placeholder="SSO"
                                @input="onOidcConfigChange"
                            />
                        </div>
                        <div class="space-y-2">
                            <div class="text-sm font-medium text-sem-fg">
                                {{ $t("app.oidc_scopes") }}
                            </div>
                            <input
                                v-model="config.oidc_scopes"
                                type="text"
                                class="input-field font-mono text-xs"
                                :disabled="!!config.oidc_env_managed"
                                placeholder="openid profile email"
                                @input="onOidcConfigChange"
                            />
                        </div>
                    </div>
                    <div class="space-y-2">
                        <div class="text-sm font-medium text-sem-fg">
                            {{ $t("app.oidc_redirect_uri") }}
                        </div>
                        <input
                            :value="oidcRedirectUri"
                            type="text"
                            readonly
                            class="input-field font-mono text-xs opacity-70"
                        />
                        <div class="text-xs text-sem-fg-muted">
                            {{ $t("app.oidc_redirect_hint") }}
                        </div>
                    </div>
                    <div class="text-xs text-sem-fg-muted">
                        {{ config.oidc_ready ? $t("app.oidc_status_ready") : $t("app.oidc_status_incomplete") }}
                    </div>
                </template>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";

const oidcClientSecret = defineModel("oidcClientSecret", { default: "" });

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    config: {
        type: Object,
        default: null,
    },
    oidcRedirectUri: {
        type: String,
        default: "",
    },
    onAuthEnabledChange: {
        type: Function,
        required: true,
    },
    onOidcEnabledChange: {
        type: Function,
        required: true,
    },
    onOidcConfigChange: {
        type: Function,
        required: true,
    },
    onOidcSecretChange: {
        type: Function,
        required: true,
    },
    clearOidcSecret: {
        type: Function,
        required: true,
    },
});
</script>
