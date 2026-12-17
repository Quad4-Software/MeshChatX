<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <div class="settings-section settings-section--hero">
        <div class="flex flex-col lg:flex-row lg:items-center gap-4">
            <div class="flex-1 space-y-1">
                <div class="text-xs uppercase tracking-wide text-sem-fg-muted">
                    {{ $t("app.profile") }}
                </div>
                <div class="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div class="flex-1 min-w-0">
                        <input
                            v-model="config.display_name"
                            type="text"
                            :placeholder="$t('app.display_name_placeholder')"
                            class="w-full rounded-xl border border-sem-border bg-sem-surface px-3 py-2 text-base font-semibold text-sem-fg focus:ring-2 focus:ring-sem-focus focus:border-sem-focus-border outline-hidden transition"
                            @input="onDisplayNameChange"
                            @blur="onDisplayNameBlur"
                        />
                    </div>
                    <div class="min-w-0 text-sm text-sem-fg-muted">
                        {{ $t("app.manage_identity") }}
                    </div>
                </div>
            </div>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-3 mt-4 text-sm text-sem-fg-muted">
            <div class="border border-sem-border py-3 px-3 sm:rounded-xl sm:bg-sem-surface-muted/40">
                <div class="text-xs uppercase tracking-wide">{{ $t("app.theme") }}</div>
                <div class="font-semibold text-sem-fg capitalize">
                    {{ $t("app.theme_mode", { mode: config.theme }) }}
                </div>
            </div>
            <div class="border border-sem-border py-3 px-3 sm:rounded-xl sm:bg-sem-surface-muted/40">
                <div class="text-xs uppercase tracking-wide">{{ $t("app.transport") }}</div>
                <div class="font-semibold text-sem-fg">
                    {{ config.is_transport_enabled ? $t("app.enabled") : $t("app.disabled") }}
                </div>
            </div>
            <div class="border border-sem-border py-3 px-3 sm:rounded-xl sm:bg-sem-surface-muted/40">
                <div class="text-xs uppercase tracking-wide">{{ $t("app.propagation") }}</div>
                <div class="font-semibold text-sem-fg">
                    {{
                        config.lxmf_local_propagation_node_enabled
                            ? $t("app.local_node_running")
                            : $t("app.client_only")
                    }}
                </div>
            </div>
        </div>
        <div class="grid gap-3 mt-4 text-sm text-sem-fg sm:grid-cols-2">
            <div class="address-card">
                <div class="address-card__label">{{ $t("app.identity_hash") }}</div>
                <div class="address-card__value monospace-field">{{ config.identity_hash }}</div>
                <button
                    type="button"
                    class="address-card__action"
                    @click="copyValue(config.identity_hash, $t('app.identity_hash'))"
                >
                    <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                    {{ $t("app.copy") }}
                </button>
            </div>
            <div class="address-card">
                <div class="address-card__label">{{ $t("app.lxmf_address") }}</div>
                <div class="address-card__value monospace-field">{{ config.lxmf_address_hash }}</div>
                <button
                    type="button"
                    class="address-card__action"
                    @click="copyValue(config.lxmf_address_hash, $t('app.lxmf_address'))"
                >
                    <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                    {{ $t("app.copy") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    config: {
        type: Object,
        required: true,
        validator: (value) => value != null && typeof value === "object" && !Array.isArray(value),
    },
    onDisplayNameChange: {
        type: Function,
        required: true,
    },
    onDisplayNameBlur: {
        type: Function,
        required: true,
    },
    copyValue: {
        type: Function,
        required: true,
    },
});
</script>
