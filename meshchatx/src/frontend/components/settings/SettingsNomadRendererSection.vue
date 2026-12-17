<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- NomadNet browser renderer -->
    <section v-show="showSection('nomadRenderer')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Browsing</div>
                <h2>NomadNet browser renderer</h2>
                <p>
                    Control how Micron, Markdown, HTML, and plain text pages are rendered in the Nomad browser and
                    archives. Set the default page path when opening a node without a path.
                </p>
            </div>
        </header>
        <div class="settings-section__body space-y-3">
            <label class="setting-toggle">
                <Toggle
                    id="nomad-render-markdown"
                    v-model="config.nomad_render_markdown_enabled"
                    @update:model-value="onNomadRendererMarkdownToggle"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">Render Markdown (.md) pages</span>
                    <span class="setting-toggle__description"
                        >When off, .md files are shown as escaped text instead of formatted Markdown.</span
                    >
                </span>
            </label>
            <label class="setting-toggle">
                <Toggle
                    id="nomad-render-html"
                    v-model="config.nomad_render_html_enabled"
                    @update:model-value="onNomadRendererHtmlToggle"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">Render HTML (.html) pages</span>
                    <span class="setting-toggle__description"
                        >When off, .html files are shown as escaped text instead of sanitized HTML.</span
                    >
                </span>
            </label>
            <label class="setting-toggle">
                <Toggle
                    id="nomad-render-plaintext"
                    v-model="config.nomad_render_plaintext_enabled"
                    @update:model-value="onNomadRendererPlaintextToggle"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">Render plain text (.txt) pages</span>
                    <span class="setting-toggle__description">When off, .txt files use a simpler escaped layout.</span>
                </span>
            </label>
            <label v-if="micronWasmBundledInBuild" class="setting-toggle">
                <Toggle
                    id="nomad-micron-wasm"
                    v-model="config.nomad_micron_wasm_enabled"
                    @update:model-value="onNomadMicronWasmToggle"
                />
                <span class="setting-toggle__label">
                    <span class="setting-toggle__title">{{ $t("settings.nomad_micron_wasm_title") }}</span>
                    <span class="setting-toggle__description">
                        {{ $t("settings.nomad_micron_wasm_desc_before_link") }}
                        <a
                            class="text-sem-accent hover:text-sem-info dark:hover:text-sem-info underline underline-offset-2"
                            href="https://github.com/Quad4-Software/micron-parser-go"
                            target="_blank"
                            rel="noopener noreferrer"
                            >{{ $t("settings.nomad_micron_wasm_link_label") }}</a>{{
                            $t("settings.nomad_micron_wasm_desc_after_link")
                        }}
                    </span>
                </span>
            </label>
            <div
                v-if="micronWasmBundledInBuild && config.nomad_micron_wasm_enabled"
                class="space-y-2 rounded-lg border border-sem-border bg-sem-surface-muted/80 p-3 dark:bg-sem-surface"
            >
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("settings.nomad_micron_default_engine_title") }}
                </div>
                <p class="text-xs text-sem-fg-muted">
                    {{ $t("settings.nomad_micron_default_engine_desc") }}
                </p>
                <select
                    :value="config.nomad_micron_default_engine === 'wasm' ? 'wasm' : 'js'"
                    class="input-field max-w-xl"
                    @change="onNomadMicronDefaultEngineSelect($event)"
                >
                    <option value="js">
                        {{ $t("settings.nomad_micron_default_engine_option_js") }}
                    </option>
                    <option value="wasm">
                        {{
                            micronWasmReleaseLabel
                                ? $t("settings.nomad_micron_default_engine_option_wasm_version", {
                                      version: micronWasmReleaseLabel,
                                  })
                                : $t("settings.nomad_micron_default_engine_option_wasm")
                        }}
                    </option>
                </select>
                <div v-if="micronWasmReleaseLabel" class="text-xs text-sem-fg-muted font-mono">
                    {{
                        $t("settings.micron_wasm_installed_version", {
                            version: micronWasmReleaseLabel,
                        })
                    }}
                    <span class="opacity-80">
                        ({{
                            micronWasmReleaseIsOverride
                                ? $t("settings.micron_wasm_version_source_override")
                                : $t("settings.micron_wasm_version_source_bundled")
                        }})
                    </span>
                </div>
            </div>
            <div v-if="micronWasmBundledInBuild" class="mt-2">
                <button type="button" class="primary-chip text-sm" @click="micronWasmUpdateModalOpen = true">
                    {{ $t("settings.micron_wasm_update_open_btn") }}
                </button>
            </div>
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">Default page path (no URL path)</div>
                <select
                    v-model="config.nomad_default_page_path"
                    class="input-field max-w-xl"
                    @change="onNomadDefaultPagePathChange"
                >
                    <option value="/page/index.mu">/page/index.mu (Micron)</option>
                    <option value="/page/index.html">/page/index.html (HTML)</option>
                    <option value="/page/index.md">/page/index.md (Markdown)</option>
                    <option value="/page/index.txt">/page/index.txt (plain text)</option>
                </select>
                <div class="text-xs text-sem-fg-muted">
                    Used when opening a Nomad node without a path, for hash-only links, and for the Smart Crawler
                    homepage fetch.
                </div>
            </div>
            <div class="space-y-2">
                <div class="text-sm font-medium text-sem-fg">
                    {{ $t("settings.nomad_image_loading_policy_title") }}
                </div>
                <select
                    v-model="config.nomad_image_loading_policy"
                    class="input-field max-w-xl"
                    @change="onNomadImageLoadingPolicyChange"
                >
                    <option value="never">
                        {{ $t("settings.nomad_image_loading_policy_never") }}
                    </option>
                    <option value="manual">
                        {{ $t("settings.nomad_image_loading_policy_manual") }}
                    </option>
                    <option value="auto">
                        {{ $t("settings.nomad_image_loading_policy_auto") }}
                    </option>
                    <option value="always">
                        {{ $t("settings.nomad_image_loading_policy_always") }}
                    </option>
                </select>
                <div class="text-xs text-sem-fg-muted">
                    {{ $t("settings.nomad_image_loading_policy_desc") }}
                </div>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import Toggle from "../forms/Toggle.vue";

const micronWasmUpdateModalOpen = defineModel("micronWasmUpdateModalOpen", { default: false });

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    config: {
        validator: (value) => value == null || typeof value === "object",
        default: null,
    },
    micronWasmBundledInBuild: {
        type: Boolean,
        required: true,
    },
    micronWasmReleaseLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    micronWasmReleaseIsOverride: {
        type: Boolean,
        required: true,
    },
    onNomadRendererMarkdownToggle: {
        type: Function,
        required: true,
    },
    onNomadRendererHtmlToggle: {
        type: Function,
        required: true,
    },
    onNomadRendererPlaintextToggle: {
        type: Function,
        required: true,
    },
    onNomadMicronWasmToggle: {
        type: Function,
        required: true,
    },
    onNomadMicronDefaultEngineSelect: {
        type: Function,
        required: true,
    },
    onNomadDefaultPagePathChange: {
        type: Function,
        required: true,
    },
    onNomadImageLoadingPolicyChange: {
        type: Function,
        required: true,
    },
});
</script>
