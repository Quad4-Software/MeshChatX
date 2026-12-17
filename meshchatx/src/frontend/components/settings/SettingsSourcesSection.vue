<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Sources & Infrastructure -->
    <section v-show="showSection('infrastructure')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Infrastructure</div>
                <h2>Sources & Mirroring</h2>
                <p>Customize URLs for documentation and external resources.</p>
            </div>
        </header>
        <div class="settings-section__body space-y-4">
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">Gitea Base URL</div>
                <input
                    v-model="config.gitea_base_url"
                    type="text"
                    placeholder="https://github.com/example-org"
                    class="input-field"
                    @input="onGiteaConfigChange"
                />
                <div class="text-xs text-sem-fg-muted">The base URL for your preferred Gitea instance.</div>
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
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        default: null,
    },
    onGiteaConfigChange: {
        type: Function,
        required: true,
    },
});
</script>
