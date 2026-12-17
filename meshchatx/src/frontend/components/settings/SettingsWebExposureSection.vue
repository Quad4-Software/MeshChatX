<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <section v-show="showSection('webExposure')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Security</div>
                <h2>{{ $t("app.web_exposure_title") }}</h2>
                <p>{{ $t("app.web_exposure_description") }}</p>
            </div>
        </header>
        <div class="settings-section__body space-y-4">
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                    <div class="text-sem-fg-muted">
                        {{ $t("app.web_listen_address") }}
                    </div>
                    <div class="font-mono text-sem-fg">
                        {{ serverSecurity.listen_host || "-" }}:{{ serverSecurity.listen_port ?? "-" }}
                    </div>
                </div>
                <div>
                    <div class="text-sem-fg-muted">
                        {{ $t("app.web_listen_https") }}
                    </div>
                    <div class="text-sem-fg">
                        {{ serverSecurity.https_enabled ? $t("app.enabled") : $t("app.disabled") }}
                    </div>
                </div>
            </div>
            <div v-if="serverSecurity.landlock_requested !== undefined" class="text-xs text-sem-fg-muted">
                {{ $t("app.landlock_status") }}:
                {{
                    serverSecurity.landlock_active
                        ? serverSecurity.landlock_auto_enabled
                            ? $t("app.landlock_auto_enabled")
                            : $t("app.landlock_active")
                        : serverSecurity.landlock_kernel_supported === false
                          ? $t("app.landlock_kernel_unsupported")
                          : serverSecurity.landlock_disabled_by_env
                            ? $t("app.landlock_disabled_by_env")
                            : $t("app.landlock_inactive")
                }}
            </div>
            <div v-if="serverSecurity.appcontainer_requested !== undefined" class="text-xs text-sem-fg-muted">
                {{ $t("app.appcontainer_status") }}:
                {{
                    serverSecurity.appcontainer_active
                        ? serverSecurity.appcontainer_auto_enabled
                            ? $t("app.appcontainer_auto_enabled")
                            : $t("app.appcontainer_active")
                        : serverSecurity.appcontainer_supported === false
                          ? $t("app.appcontainer_unsupported")
                          : serverSecurity.appcontainer_disabled_by_env
                            ? $t("app.appcontainer_disabled_by_env")
                            : $t("app.appcontainer_inactive")
                }}
            </div>
            <div v-if="serverSecurity.seccomp_requested !== undefined" class="text-xs text-sem-fg-muted">
                {{ $t("app.seccomp_status") }}:
                {{
                    serverSecurity.seccomp_active
                        ? serverSecurity.seccomp_auto_enabled
                            ? $t("app.seccomp_auto_enabled")
                            : $t("app.seccomp_active")
                        : serverSecurity.seccomp_kernel_supported === false
                          ? $t("app.seccomp_kernel_unsupported")
                          : serverSecurity.seccomp_disabled_by_env
                            ? $t("app.seccomp_disabled_by_env")
                            : $t("app.seccomp_inactive")
                }}
            </div>
            <div
                v-if="serverSecurity.is_loopback_bind === false"
                class="rounded-md border border-amber-500/40 bg-sem-warning/15 p-4 space-y-3"
            >
                <div class="text-sm font-semibold text-sem-warning dark:text-sem-warning">
                    {{ $t("app.web_exposure_warning_title") }}
                </div>
                <p class="text-sm text-sem-warning dark:text-amber-100/90">
                    {{ $t("app.web_exposure_warning_body") }}
                </p>
                <ul class="space-y-2 text-sm">
                    <li class="flex items-start gap-2">
                        <MaterialDesignIcon
                            :icon-name="serverSecurity.auth_enabled ? 'check-circle' : 'alert-circle'"
                            class="size-4 mt-0.5 shrink-0"
                            :class="serverSecurity.auth_enabled ? 'text-sem-success' : 'text-sem-warning'"
                        />
                        <span>{{
                            serverSecurity.auth_enabled
                                ? $t("app.web_exposure_check_auth")
                                : $t("app.web_exposure_check_auth_off")
                        }}</span>
                    </li>
                    <li>
                        <label class="flex items-start gap-2 cursor-pointer">
                            <input
                                v-model="exposureAckFirewall"
                                type="checkbox"
                                class="rounded-sm mt-1"
                                @change="persistExposureAcknowledgements"
                            />
                            <span>{{ $t("app.web_exposure_check_firewall") }}</span>
                        </label>
                    </li>
                    <li>
                        <label class="flex items-start gap-2 cursor-pointer">
                            <input
                                v-model="exposureAckVpn"
                                type="checkbox"
                                class="rounded-sm mt-1"
                                @change="persistExposureAcknowledgements"
                            />
                            <span>{{ $t("app.web_exposure_check_vpn") }}</span>
                        </label>
                    </li>
                </ul>
            </div>
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.web_ui_ip_allowlist") }}
                </div>
                <input
                    v-model="serverSecurity.web_ui_ip_allowlist"
                    type="text"
                    class="input-field font-mono text-xs"
                    :placeholder="$t('app.web_ui_ip_allowlist_placeholder')"
                    @input="onWebUiAllowlistChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.web_ui_ip_allowlist_description") }}
                </div>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const exposureAckFirewall = defineModel("exposureAckFirewall", { default: false });
const exposureAckVpn = defineModel("exposureAckVpn", { default: false });

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    serverSecurity: {
        validator: (value) => value == null || typeof value === "object",
        default: null,
    },
    persistExposureAcknowledgements: {
        type: Function,
        required: true,
    },
    onWebUiAllowlistChange: {
        type: Function,
        required: true,
    },
});
</script>
