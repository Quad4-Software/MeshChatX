<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Interfaces -->
    <section v-show="showSection('interfaces')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Adapters</div>
                <h2>{{ $t("app.interfaces") }}</h2>
                <p>Show curated community configs inside the interface wizard.</p>
            </div>
        </header>
        <div class="settings-section__body space-y-3">
            <label class="setting-toggle">
                <Toggle
                    id="show-community-interfaces"
                    v-model="config.show_suggested_community_interfaces"
                    @update:model-value="onShowSuggestedCommunityInterfacesChangeWrapper"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("app.show_community_interfaces") }}</span>
                    <span class="setting-toggle__description">{{ $t("app.community_interfaces_description") }}</span>
                </span>
            </label>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    config: {
        type: Object,
        default: null,
    },
    onShowSuggestedCommunityInterfacesChangeWrapper: {
        type: Function,
        required: true,
    },
});
</script>
