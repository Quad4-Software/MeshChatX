<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="mt-10 pt-8 border-t border-sem-border flex flex-col gap-6">
        <div class="text-sem-fg-muted max-w-xl text-lg leading-relaxed">
            {{ $t("about.tagline_lead") }}
            <a
                href="https://reticulum.network"
                target="_blank"
                rel="noopener noreferrer"
                class="text-sem-accent font-black hover:underline decoration-2 underline-offset-4"
                >{{ $t("about.tagline_link") }}</a>{{ $t("about.tagline_after") }}
        </div>

        <div class="mt-6 pt-6 border-t border-sem-border/70">
            <button
                type="button"
                class="about-action-btn secondary-chip w-full justify-between text-left"
                :aria-expanded="showContactSupport"
                @click="showContactSupport = !showContactSupport"
            >
                <div class="flex items-center gap-3 min-w-0">
                    <span
                        class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sem-surface-muted text-sem-fg-muted"
                    >
                        <MaterialDesignIcon icon-name="card-account-details-outline" class="size-[22px]" />
                    </span>
                    <span class="text-xs font-semibold uppercase tracking-wide text-sem-fg truncate">
                        {{ $t("about.contact_support_title") }}
                    </span>
                </div>
                <MaterialDesignIcon
                    :icon-name="showContactSupport ? 'chevron-up' : 'chevron-down'"
                    class="size-[22px] shrink-0 text-sem-fg-muted group-hover:text-sem-fg dark:group-hover:text-sem-fg transition-colors"
                />
            </button>

            <transition name="fade">
                <div v-if="showContactSupport" class="mt-6 flex flex-col gap-6">
                    <div class="flex flex-col gap-3">
                        <div
                            class="text-xs font-semibold text-sem-fg-muted uppercase tracking-wide flex items-center gap-2"
                        >
                            <MaterialDesignIcon icon-name="account-circle-outline" class="size-4" />
                            {{ $t("about.contact_developer") }}
                        </div>
                        <div class="flex flex-col gap-2">
                            <div
                                class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sem-surface-muted/40 border border-sem-border"
                            >
                                <router-link
                                    :to="{
                                        name: 'messages',
                                        params: { destinationHash: developerLxmfPrimary },
                                    }"
                                    class="flex-1 min-w-0 text-sm font-mono text-sem-fg-muted hover:text-sem-accent dark:hover:text-sem-info break-all leading-snug text-left"
                                    :title="$t('about.contact_open_messages')"
                                >
                                    {{ developerLxmfPrimary }}
                                </router-link>
                                <button
                                    type="button"
                                    class="shrink-0 rounded-lg p-1.5 text-sem-fg-muted hover:text-sem-accent text-sem-fg-muted dark:hover:text-sem-info hover:bg-sem-surface-muted transition-colors"
                                    :aria-label="$t('about.contact_copy_address')"
                                    @click="copyValue(developerLxmfPrimary, 'about.contact_lxmf_address')"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                                </button>
                            </div>
                            <div
                                class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sem-surface-muted/40 border border-sem-border"
                            >
                                <router-link
                                    :to="{
                                        name: 'messages',
                                        params: { destinationHash: developerLxmfAlternate },
                                    }"
                                    class="flex-1 min-w-0 text-sm font-mono text-sem-fg-muted hover:text-sem-accent dark:hover:text-sem-info break-all leading-snug text-left"
                                    :title="$t('about.contact_open_messages')"
                                >
                                    {{ developerLxmfAlternate }}
                                </router-link>
                                <button
                                    type="button"
                                    class="shrink-0 rounded-lg p-1.5 text-sem-fg-muted hover:text-sem-accent text-sem-fg-muted dark:hover:text-sem-info hover:bg-sem-surface-muted transition-colors"
                                    :aria-label="$t('about.contact_copy_address')"
                                    @click="copyValue(developerLxmfAlternate, 'about.contact_alternate')"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                                </button>
                            </div>
                        </div>
                        <div
                            class="text-xs text-sem-fg-muted bg-sem-surface-muted/40 p-3 rounded-xl border border-sem-border flex items-start gap-2"
                        >
                            <MaterialDesignIcon icon-name="information-outline" class="size-4 shrink-0 mt-0.5" />
                            <span>{{ $t("about.contact_propagation_hint") }}</span>
                        </div>
                    </div>

                    <div class="border-t border-sem-border/90"></div>

                    <div class="flex flex-col gap-3">
                        <div
                            class="text-xs font-semibold text-sem-fg-muted uppercase tracking-wide flex items-center gap-2"
                        >
                            <MaterialDesignIcon icon-name="hand-heart" class="size-4" />
                            {{ $t("about.donate_label") }}
                        </div>
                        <div>
                            <div class="text-xs font-semibold text-sem-fg-muted uppercase tracking-wide mb-1.5">
                                {{ $t("about.donate_monero_label") }}
                            </div>
                            <div
                                class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-sem-surface-muted/40 border border-sem-border"
                            >
                                <span
                                    class="flex-1 min-w-0 text-sm font-mono text-sem-fg-muted break-all leading-snug select-all"
                                    >{{ moneroDonateAddress }}</span
                                >
                                <button
                                    type="button"
                                    class="shrink-0 rounded-lg p-1.5 text-sem-fg-muted hover:text-sem-accent text-sem-fg-muted dark:hover:text-sem-info hover:bg-sem-surface-muted transition-colors"
                                    :aria-label="$t('about.donate_copy_monero')"
                                    @click="copyValue(moneroDonateAddress, 'about.donate_monero_label')"
                                >
                                    <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                                </button>
                            </div>
                        </div>

                        <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                            <a
                                href="https://ko-fi.com/quad4"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="inline-flex flex-1 items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-sem-border bg-sem-surface-muted/40 hover:bg-sem-surface-muted text-sem-fg text-xs font-semibold transition-colors"
                            >
                                <MaterialDesignIcon icon-name="coffee" class="size-[18px] text-sem-fg-muted" />
                                {{ $t("about.donate_kofi") }}
                            </a>
                            <a
                                href="https://buymeacoffee.com/quad4"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="inline-flex flex-1 items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-sem-border bg-sem-surface-muted/40 hover:bg-sem-surface-muted text-sem-fg text-xs font-semibold transition-colors"
                            >
                                <MaterialDesignIcon icon-name="cup" class="size-[18px] text-sem-fg-muted" />
                                {{ $t("about.donate_buymeacoffee") }}
                            </a>
                        </div>
                    </div>
                </div>
            </transition>
        </div>

        <div class="flex items-center gap-6 shrink-0">
            <div class="text-right">
                <div class="text-[10px] font-black text-sem-fg-muted uppercase tracking-[0.2em] leading-none mb-1">
                    {{ $t("about.database_size") }}
                </div>
                <div class="text-2xl font-black text-sem-fg tabular-nums">
                    {{
                        formatBytes(
                            (appInfo.database_files
                                ? appInfo.database_files.total_bytes
                                : appInfo.database_file_size) || 0
                        )
                    }}
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const showContactSupport = defineModel("showContactSupport", {
    validator: (value) => value == null || typeof value === "boolean",
});

defineProps({
    appInfo: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    copyValue: {
        type: Function,
        required: true,
    },
    developerLxmfPrimary: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    developerLxmfAlternate: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    moneroDonateAddress: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    formatBytes: {
        type: Function,
        required: true,
    },
});
</script>
