<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Content Security Policy (CSP) -->
    <section v-show="showSection('csp')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Security</div>
                <h2>{{ $t("app.csp_settings") }}</h2>
                <p>{{ $t("app.csp_description") }}</p>
            </div>
        </header>
        <div class="settings-section__body space-y-4">
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.csp_extra_connect_src") }}
                </div>
                <input
                    v-model="config.csp_extra_connect_src"
                    type="text"
                    class="input-field font-mono text-xs"
                    placeholder="https://api.example.com, wss://socket.example.com"
                    @input="onCspConfigChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.csp_extra_connect_src_description") }}
                </div>
            </div>

            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.csp_extra_img_src") }}
                </div>
                <input
                    v-model="config.csp_extra_img_src"
                    type="text"
                    class="input-field font-mono text-xs"
                    placeholder="https://tiles.example.com, https://cdn.example.com"
                    @input="onCspConfigChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.csp_extra_img_src_description") }}
                </div>
            </div>

            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.csp_extra_frame_src") }}
                </div>
                <input
                    v-model="config.csp_extra_frame_src"
                    type="text"
                    class="input-field font-mono text-xs"
                    placeholder="https://video.example.com"
                    @input="onCspConfigChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.csp_extra_frame_src_description") }}
                </div>
            </div>

            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.csp_extra_script_src") }}
                </div>
                <input
                    v-model="config.csp_extra_script_src"
                    type="text"
                    class="input-field font-mono text-xs"
                    placeholder="https://scripts.example.com"
                    @input="onCspConfigChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.csp_extra_script_src_description") }}
                </div>
            </div>

            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("app.csp_extra_style_src") }}
                </div>
                <input
                    v-model="config.csp_extra_style_src"
                    type="text"
                    class="input-field font-mono text-xs"
                    placeholder="https://fonts.example.com"
                    @input="onCspConfigChange"
                />
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("app.csp_extra_style_src_description") }}
                </div>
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
    onCspConfigChange: {
        type: Function,
        required: true,
    },
});
</script>
