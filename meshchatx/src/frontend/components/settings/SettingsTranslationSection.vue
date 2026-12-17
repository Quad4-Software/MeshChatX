<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Translation -->
    <section v-show="showSection('translation')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">{{ $t("app.translation_eyebrow") }}</div>
                <h2>{{ $t("app.translation_title") }}</h2>
                <p>{{ $t("app.translation_description") }}</p>
            </div>
            <RouterLink :to="{ name: 'translator' }" class="primary-chip">
                {{ $t("app.open_translator") }}
            </RouterLink>
        </header>
        <div class="settings-section__body space-y-4">
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.translation_models_url") }}
                </div>
                <p class="text-xs text-sem-fg-muted">
                    {{ $t("app.translation_models_url_description") }}
                </p>
                <input
                    v-model="config.translation_models_url"
                    type="text"
                    class="input-field max-w-xl"
                    spellcheck="false"
                    placeholder="https://s3.quad4.io/firefox-models"
                    @change="
                        updateConfig(
                            {
                                translation_models_url: (config.translation_models_url || '').trim(),
                            },
                            'translation_models_url'
                        )
                    "
                />
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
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
});
</script>
