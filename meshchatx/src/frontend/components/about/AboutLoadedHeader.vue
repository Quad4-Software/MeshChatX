<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="about-section">
        <div class="flex flex-col gap-8 lg:flex-row lg:items-center">
            <!-- Logo & Title -->
            <div class="flex items-center gap-4 sm:gap-6">
                <img :src="logoUrl" class="h-16 w-16 shrink-0 object-contain sm:h-20 sm:w-20" alt="" />
                <div class="space-y-1">
                    <div class="text-4xl font-black text-sem-fg leading-none tracking-tight">
                        {{ $t("about.app_name") }}
                    </div>
                    <div class="flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-3 sm:gap-y-0">
                        <div class="flex flex-wrap items-center gap-2">
                            <div class="text-sm font-black uppercase tracking-[0.2em] text-sem-accent opacity-80">
                                {{ $t("about.version", { version: aboutDisplayVersion }) }}
                            </div>
                            <span
                                v-if="aboutChannelLabel"
                                class="inline-flex h-5 items-center rounded-xs px-2 text-[10px] font-black uppercase tracking-tighter"
                                :class="aboutChannelBadgeClass"
                                data-testid="about-channel-badge"
                            >
                                {{ aboutChannelLabel }}
                            </span>
                        </div>
                        <div
                            v-if="appInfo.git_commit_short || appInfo.git_commit"
                            class="text-xs font-medium normal-case tracking-normal font-mono text-sem-fg-muted"
                            :title="appInfo.git_commit || appInfo.git_commit_short"
                        >
                            {{
                                $t("about.git_commit", {
                                    commit: appInfo.git_commit_short || appInfo.git_commit,
                                })
                            }}
                        </div>
                        <div
                            v-if="formattedUiBuildDate"
                            class="text-xs font-medium normal-case tracking-normal text-sem-fg-muted"
                        >
                            {{ $t("about.ui_build", { date: formattedUiBuildDate }) }}
                        </div>
                    </div>
                </div>
            </div>

            <div class="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-1 sm:flex-wrap sm:justify-end sm:gap-3">
                <button type="button" class="about-action-btn secondary-chip" @click="showTutorial">
                    <MaterialDesignIcon icon-name="help-circle" class="size-5 mr-2 shrink-0" />
                    <span class="truncate">{{ $t("app.tutorial_title") }}</span>
                </button>
                <button type="button" class="about-action-btn secondary-chip" @click="showChangelog">
                    <MaterialDesignIcon icon-name="history" class="size-5 mr-2 shrink-0" />
                    <span class="truncate">{{ $t("app.changelog_title") }}</span>
                </button>
                <router-link
                    :to="{ name: 'licenses' }"
                    class="about-action-btn secondary-chip inline-flex items-center no-underline"
                >
                    <MaterialDesignIcon icon-name="license" class="size-5 mr-2 shrink-0" />
                    <span class="truncate">{{ $t("about.third_party_licenses") }}</span>
                </router-link>
                <button v-if="isDesktop" type="button" class="about-action-btn primary-chip" @click="relaunch">
                    <MaterialDesignIcon icon-name="restart" class="size-5 mr-2 shrink-0" />
                    <span class="truncate">{{ $t("common.restart_app") }}</span>
                </button>
                <button
                    type="button"
                    class="about-action-btn secondary-chip"
                    :disabled="reloadingRns"
                    @click="restartRns"
                >
                    <MaterialDesignIcon icon-name="restart-alert" class="size-5 mr-2 shrink-0" />
                    <span class="truncate">{{ reloadingRns ? $t("app.reloading_rns") : $t("app.restart_rns") }}</span>
                </button>
                <button type="button" class="about-action-btn danger-chip" @click="shutdown">
                    <MaterialDesignIcon icon-name="power" class="size-5 mr-2 shrink-0" />
                    <span class="truncate">{{ $t("common.shutdown") }}</span>
                </button>
            </div>
        </div>

        <div
            v-if="aboutShowChannelPromptDetails"
            class="mt-8 rounded-xl border border-sem-border bg-sem-surface px-4 py-4 space-y-4"
            data-testid="about-channel-prompt"
        >
            <p v-if="aboutChannelNotes" class="text-sm text-sem-fg">{{ aboutChannelNotes }}</p>
            <div v-if="aboutFocusAreas.length" class="space-y-2">
                <div class="text-xs font-semibold uppercase tracking-wide text-sem-fg">
                    {{ $t("about.channel_focus_title") }}
                </div>
                <ul class="list-disc space-y-1 pl-5 text-sm text-sem-fg-muted">
                    <li v-for="(area, idx) in aboutFocusAreas" :key="`about-focus-${idx}`">
                        {{ area }}
                    </li>
                </ul>
            </div>
            <div class="space-y-2">
                <div class="text-xs font-semibold uppercase tracking-wide text-sem-fg">
                    {{ $t("about.channel_bug_report_title") }}
                </div>
                <ol class="list-decimal space-y-1 pl-5 text-sm text-sem-fg-muted">
                    <li v-for="(step, idx) in aboutBugReportSteps" :key="`about-step-${idx}`">
                        {{ step }}
                    </li>
                </ol>
                <p v-if="aboutBugReportTarget.value" class="break-all font-mono text-xs text-sem-fg-secondary">
                    <span v-if="aboutBugReportTarget.kind === 'lxmf'">
                        {{ $t("channel_prompt.lxmf_label") }}
                    </span>
                    {{ aboutBugReportTarget.value }}
                </p>
                <button
                    v-if="aboutBugReportTarget.value"
                    type="button"
                    class="about-action-btn secondary-chip"
                    @click="onAboutBugReportAction"
                >
                    {{
                        aboutBugReportTarget.kind === "lxmf"
                            ? $t("channel_prompt.copy_lxmf")
                            : $t("channel_prompt.copy_url")
                    }}
                </button>
            </div>
        </div>

        <AboutContactSupportSection
            v-model:show-contact-support="showContactSupport"
            :app-info="appInfo"
            :copy-value="copyValue"
            :developer-lxmf-primary="developerLxmfPrimary"
            :developer-lxmf-alternate="developerLxmfAlternate"
            :monero-donate-address="moneroDonateAddress"
            :format-bytes="formatBytes"
        />
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import AboutContactSupportSection from "./AboutContactSupportSection.vue";

const showContactSupport = defineModel("showContactSupport", {
    validator: (value) => value == null || typeof value === "boolean",
});

defineProps({
    appInfo: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    logoUrl: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    aboutDisplayVersion: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    aboutChannelLabel: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    aboutChannelBadgeClass: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    formattedUiBuildDate: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    isDesktop: {
        type: Boolean,
        required: true,
    },
    reloadingRns: {
        type: Boolean,
        required: true,
    },
    aboutShowChannelPromptDetails: {
        type: Boolean,
        required: true,
    },
    aboutChannelNotes: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    aboutFocusAreas: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    aboutBugReportSteps: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
    aboutBugReportTarget: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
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
    showTutorial: {
        type: Function,
        required: true,
    },
    showChangelog: {
        type: Function,
        required: true,
    },
    relaunch: {
        type: Function,
        required: true,
    },
    restartRns: {
        type: Function,
        required: true,
    },
    shutdown: {
        type: Function,
        required: true,
    },
    onAboutBugReportAction: {
        type: Function,
        required: true,
    },
    copyValue: {
        type: Function,
        required: true,
    },
    formatBytes: {
        type: Function,
        required: true,
    },
});
</script>
