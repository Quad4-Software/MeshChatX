<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <div
            class="flex-1 overflow-y-auto overflow-x-hidden w-full min-w-0 px-3 sm:px-5 md:px-5 lg:px-8 py-4 sm:py-6 text-sem-fg"
        >
            <div class="space-y-0 w-full max-w-4xl mx-auto pb-16 sm:pb-24 min-w-0">
                <div v-if="!appInfo" class="about-section h-[51rem] animate-pulse" aria-hidden="true" />
                <div v-if="appInfo" class="about-section">
                    <div class="flex flex-col gap-8 lg:flex-row lg:items-center">
                        <!-- Logo & Title -->
                        <div class="flex items-center gap-4 sm:gap-6">
                            <img :src="logoUrl" class="h-16 w-16 shrink-0 object-contain sm:h-20 sm:w-20" alt="" />
                            <div class="space-y-1">
                                <div class="text-4xl font-black text-sem-fg leading-none tracking-tight">
                                    {{ $t("about.app_name") }}
                                </div>
                                <div
                                    class="flex flex-col gap-0.5 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-3 sm:gap-y-0"
                                >
                                    <div class="flex flex-wrap items-center gap-2">
                                        <div
                                            class="text-sm font-black uppercase tracking-[0.2em] text-sem-accent opacity-80"
                                        >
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

                        <div
                            class="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-1 sm:flex-wrap sm:justify-end sm:gap-3"
                        >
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
                            <button
                                v-if="isDesktop"
                                type="button"
                                class="about-action-btn primary-chip"
                                @click="relaunch"
                            >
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
                                <span class="truncate">{{
                                    reloadingRns ? $t("app.reloading_rns") : $t("app.restart_rns")
                                }}</span>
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
                            <p
                                v-if="aboutBugReportTarget.value"
                                class="break-all font-mono text-xs text-sem-fg-secondary"
                            >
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
                                        <MaterialDesignIcon
                                            icon-name="card-account-details-outline"
                                            class="size-[22px]"
                                        />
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
                                                    @click="
                                                        copyValue(developerLxmfPrimary, 'about.contact_lxmf_address')
                                                    "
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
                                                    @click="
                                                        copyValue(developerLxmfAlternate, 'about.contact_alternate')
                                                    "
                                                >
                                                    <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                                                </button>
                                            </div>
                                        </div>
                                        <div
                                            class="text-xs text-sem-fg-muted bg-sem-surface-muted/40 p-3 rounded-xl border border-sem-border flex items-start gap-2"
                                        >
                                            <MaterialDesignIcon
                                                icon-name="information-outline"
                                                class="size-4 shrink-0 mt-0.5"
                                            />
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
                                            <div
                                                class="text-xs font-semibold text-sem-fg-muted uppercase tracking-wide mb-1.5"
                                            >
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
                                                <MaterialDesignIcon
                                                    icon-name="coffee"
                                                    class="size-[18px] text-sem-fg-muted"
                                                />
                                                {{ $t("about.donate_kofi") }}
                                            </a>
                                            <a
                                                href="https://buymeacoffee.com/quad4"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                class="inline-flex flex-1 items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-sem-border bg-sem-surface-muted/40 hover:bg-sem-surface-muted text-sem-fg text-xs font-semibold transition-colors"
                                            >
                                                <MaterialDesignIcon
                                                    icon-name="cup"
                                                    class="size-[18px] text-sem-fg-muted"
                                                />
                                                {{ $t("about.donate_buymeacoffee") }}
                                            </a>
                                        </div>
                                    </div>
                                </div>
                            </transition>
                        </div>

                        <div class="flex items-center gap-6 shrink-0">
                            <div class="text-right">
                                <div
                                    class="text-[10px] font-black text-sem-fg-muted uppercase tracking-[0.2em] leading-none mb-1"
                                >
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
                </div>

                <div class="space-y-6">
                    <!-- Security & Integrity -->
                    <div
                        v-if="!appInfo"
                        class="about-section hidden sm:block h-[38rem] animate-pulse"
                        aria-hidden="true"
                    />
                    <div v-if="appInfo" class="about-section hidden sm:block">
                        <div
                            class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] flex items-center gap-2 mb-6"
                        >
                            <MaterialDesignIcon icon-name="shield-search" class="size-3.5" />
                            {{ $t("about.security_integrity") }}
                        </div>

                        <div class="mb-6 pb-6 border-b border-sem-border/60 space-y-4">
                            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <div class="text-[10px] font-black text-sem-fg uppercase tracking-[0.2em] mb-2">
                                        {{ $t("about.integrity_monitoring_title") }}
                                    </div>
                                    <p class="text-[11px] leading-relaxed text-sem-fg-muted">
                                        {{ $t("about.security_integrity_description") }}
                                    </p>
                                </div>
                                <div
                                    v-if="Array.isArray(appInfo.integrity_issues)"
                                    class="flex flex-wrap gap-2 shrink-0"
                                >
                                    <span
                                        :class="statusPillClass(appInfo.integrity_issues.length === 0)"
                                        class="font-black px-3 py-1 text-[11px]"
                                    >
                                        <MaterialDesignIcon
                                            :icon-name="
                                                appInfo.integrity_issues.length === 0 ? 'shield-check' : 'shield-alert'
                                            "
                                            class="size-3.5 shrink-0"
                                            :class="appInfo.integrity_issues.length === 0 ? 'text-sem-success' : ''"
                                        />
                                        {{
                                            appInfo.integrity_issues.length === 0
                                                ? $t("about.secured")
                                                : $t("about.tampering_detected")
                                        }}
                                    </span>
                                    <button
                                        v-if="appInfo.integrity_issues.length > 0"
                                        type="button"
                                        class="secondary-chip px-3 py-1 text-[11px] font-black"
                                        @click="acknowledgeIntegrity"
                                    >
                                        <MaterialDesignIcon icon-name="check-circle" class="size-3.5 shrink-0" />
                                        {{ $t("common.acknowledge_reset") }}
                                    </button>
                                </div>
                            </div>

                            <div
                                v-if="Array.isArray(appInfo.integrity_issues) && appInfo.integrity_issues.length > 0"
                                class="p-4 bg-sem-warning/15 dark:bg-sem-warning/15 border border-sem-warning dark:border-sem-warning rounded-xl"
                            >
                                <div
                                    class="text-xs font-black text-sem-warning mb-3 uppercase tracking-wider flex items-center gap-2"
                                >
                                    <MaterialDesignIcon icon-name="alert" class="size-4" />
                                    {{ $t("about.technical_issues_detected") }}
                                </div>
                                <ul class="text-[11px] text-sem-warning space-y-2 list-none font-mono">
                                    <li
                                        v-for="(issue, index) in appInfo.integrity_issues"
                                        :key="index"
                                        class="flex gap-2"
                                    >
                                        <span class="opacity-50">•</span>
                                        <span>{{ issue }}</span>
                                    </li>
                                </ul>
                            </div>
                            <div
                                v-else
                                class="text-sm text-sem-fg text-sem-success flex items-center gap-3 bg-sem-warning/15 dark:bg-sem-success/15 p-4 rounded-xl border border-sem-success dark:border-sem-success"
                            >
                                <MaterialDesignIcon
                                    icon-name="check-decagram"
                                    class="size-5 text-sem-success shrink-0"
                                />
                                <span class="font-bold tracking-tight">{{ $t("about.no_integrity_violations") }}</span>
                            </div>
                        </div>

                        <div class="space-y-4">
                            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <div>
                                    <div class="text-[10px] font-black text-sem-fg uppercase tracking-[0.2em] mb-2">
                                        {{ $t("about.sandbox_title") }}
                                    </div>
                                    <p class="text-[11px] leading-relaxed text-sem-fg-muted">
                                        {{ $t("about.sandbox_description") }}
                                    </p>
                                </div>
                                <span
                                    :class="statusPillClass(sandboxSummaryActive)"
                                    class="font-black px-3 py-1 text-[11px] shrink-0"
                                >
                                    <MaterialDesignIcon
                                        :icon-name="sandboxSummaryActive ? 'shield-check' : 'shield-off'"
                                        class="size-3.5 shrink-0"
                                        :class="sandboxSummaryActive ? 'text-sem-success' : ''"
                                    />
                                    {{ $t(sandboxSummaryTypeKey) }}
                                </span>
                            </div>

                            <div class="grid grid-cols-1 gap-3 min-w-0">
                                <div
                                    v-for="card in sandboxFeatureCards"
                                    :key="card.id"
                                    class="rounded-xl border p-3 min-w-0"
                                    :class="sandboxCardClass(card)"
                                >
                                    <div class="flex items-center gap-3 flex-wrap min-w-0">
                                        <span
                                            class="inline-flex items-center justify-center size-9 rounded-full border shrink-0"
                                            :class="sandboxIconClass(card)"
                                        >
                                            <MaterialDesignIcon
                                                :icon-name="card.active ? 'shield-check' : 'shield-off'"
                                                class="size-4"
                                            />
                                        </span>
                                        <div class="flex-1 min-w-0">
                                            <div class="text-sm font-bold text-sem-fg">
                                                {{ $t(card.titleKey) }}
                                            </div>
                                            <div
                                                v-if="card.abi"
                                                class="text-[10px] font-semibold uppercase tracking-wider text-sem-fg-muted"
                                            >
                                                {{ $t("about.sandbox_abi", { abi: card.abi }) }}
                                            </div>
                                        </div>
                                        <span
                                            class="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider shrink-0"
                                            :class="sandboxBadgeClass(card)"
                                        >
                                            {{ $t(card.badgeKey) }}
                                        </span>
                                    </div>
                                    <p
                                        class="text-[11px] leading-relaxed text-sem-fg-muted mt-2"
                                        :class="card.active ? 'text-sem-success' : ''"
                                    >
                                        {{ $t(card.noteKey) }}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Active sessions -->
                    <div class="about-section">
                        <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
                            <div
                                class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] flex items-center gap-2"
                            >
                                <MaterialDesignIcon icon-name="monitor-multiple" class="size-3.5" />
                                {{ $t("about.active_sessions") }}
                            </div>
                            <span class="text-[11px] font-black uppercase tracking-wider text-sem-fg-muted">
                                {{ $t("about.active_sessions_count", { count: activeSessionCount }) }}
                            </span>
                        </div>
                        <p class="text-[11px] leading-relaxed text-sem-fg-muted mb-4">
                            {{ $t("about.active_sessions_description") }}
                        </p>
                        <div v-if="!activeSessions.length" class="text-sm text-sem-fg-muted">
                            {{ $t("about.active_sessions_empty") }}
                        </div>
                        <ul v-else class="space-y-3 list-none">
                            <li
                                v-for="session in activeSessions"
                                :key="session.id"
                                class="rounded-xl border border-sem-border bg-sem-surface-muted/70 dark:bg-sem-surface p-3 min-w-0"
                            >
                                <div class="grid gap-2 text-[11px] sm:grid-cols-2">
                                    <div class="min-w-0">
                                        <div
                                            class="text-[10px] font-black uppercase tracking-wider text-sem-fg-muted mb-1"
                                        >
                                            {{ $t("about.active_session_ip") }}
                                        </div>
                                        <div class="font-mono text-sem-fg break-all">
                                            {{ session.ip || "unknown" }}
                                        </div>
                                    </div>
                                    <div class="min-w-0">
                                        <div
                                            class="text-[10px] font-black uppercase tracking-wider text-sem-fg-muted mb-1"
                                        >
                                            {{ $t("about.active_session_connected") }}
                                        </div>
                                        <div class="text-sem-fg">
                                            {{ formatSessionConnectedAt(session.connected_at) }}
                                        </div>
                                    </div>
                                    <div class="min-w-0 sm:col-span-2">
                                        <div
                                            class="text-[10px] font-black uppercase tracking-wider text-sem-fg-muted mb-1"
                                        >
                                            {{ $t("about.active_session_user_agent") }}
                                        </div>
                                        <div class="font-mono text-sem-fg-secondary break-all">
                                            {{ session.user_agent || "unknown" }}
                                        </div>
                                    </div>
                                </div>
                            </li>
                        </ul>
                    </div>

                    <!-- Advanced Tech Info -->
                    <div v-if="!appInfo" class="about-section h-[42rem] animate-pulse" aria-hidden="true" />
                    <div v-if="appInfo" class="about-section">
                        <div
                            class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] mb-6 flex items-center gap-2"
                        >
                            <MaterialDesignIcon icon-name="server" class="size-3.5" />
                            {{ $t("about.environment_information") }}
                        </div>
                        <div class="grid gap-8 sm:grid-cols-2 text-sm min-w-0">
                            <div>
                                <div class="glass-label text-[10px]! mb-2 opacity-50">
                                    {{ $t("about.reticulum_config") }}
                                </div>
                                <div
                                    class="monospace-field bg-sem-surface-muted! dark:bg-sem-surface! break-all text-[11px] p-3! rounded-xl border border-sem-border"
                                >
                                    {{ appInfo.reticulum_config_path || $t("about.path_unknown") }}
                                </div>
                                <button
                                    v-if="isDesktop"
                                    type="button"
                                    class="secondary-chip mt-3 px-3! py-1! text-[10px]!"
                                    @click="showReticulumConfigFile"
                                >
                                    <MaterialDesignIcon icon-name="folder-open" class="size-3.5 shrink-0" />
                                    {{ $t("about.reveal_config_file") }}
                                </button>
                            </div>
                            <div>
                                <div class="glass-label text-[10px]! mb-2 opacity-50">
                                    {{ $t("about.database_path") }}
                                </div>
                                <div
                                    class="monospace-field bg-sem-surface-muted! dark:bg-sem-surface! break-all text-[11px] p-3! rounded-xl border border-sem-border"
                                >
                                    {{ appInfo.database_path || $t("about.path_unknown") }}
                                </div>
                                <button
                                    v-if="isDesktop"
                                    type="button"
                                    class="secondary-chip mt-3 px-3! py-1! text-[10px]!"
                                    @click="showDatabaseFile"
                                >
                                    <MaterialDesignIcon icon-name="database-search" class="size-3.5 shrink-0" />
                                    {{ $t("about.reveal_database_file") }}
                                </button>
                            </div>
                        </div>
                    </div>

                    <!-- Usage and battery -->
                    <div
                        v-if="
                            appInfo &&
                            (appInfo.memory_usage || appInfo.battery_usage || showHostBattery || batterySaverPrefs)
                        "
                        class="about-section"
                    >
                        <div
                            class="text-xs font-black text-sem-info uppercase tracking-[0.2em] mb-6 flex items-center gap-2"
                        >
                            <MaterialDesignIcon icon-name="gauge" class="size-3.5" />
                            {{ $t("about.usage_insights") }}
                        </div>
                        <div
                            class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm min-w-0 rounded-xl border border-sem-border/60 p-4 sm:bg-black/2 dark:sm:bg-white/2"
                        >
                            <div class="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.battery_saver")
                                }}</span>
                                <span
                                    class="font-mono text-xs font-bold tabular-nums shrink-0"
                                    :class="batterySaverPrefs.enabled ? 'text-sem-success' : 'opacity-70'"
                                >
                                    {{
                                        batterySaverPrefs.enabled
                                            ? $t("about.battery_saver_on")
                                            : $t("about.battery_saver_off")
                                    }}
                                </span>
                            </div>
                            <div
                                v-if="batterySaverActiveMeasures.length"
                                class="sm:col-span-2 lg:col-span-3 space-y-1.5"
                            >
                                <div class="text-[10px] font-semibold uppercase tracking-wider opacity-70">
                                    {{ $t("about.battery_saver_measures") }}
                                </div>
                                <ul
                                    class="text-xs grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 list-disc list-inside opacity-90"
                                >
                                    <li v-for="measure in batterySaverActiveMeasures" :key="measure">
                                        {{ $t(`about.battery_saver_measure.${measure}`) }}
                                    </li>
                                </ul>
                            </div>
                            <div v-if="topMemoryConsumerLabel" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.top_memory_consumer")
                                }}</span>
                                <span
                                    class="font-mono text-xs font-bold tabular-nums text-right shrink-0 max-w-[70%]"
                                    :title="topMemoryConsumerLabel"
                                >
                                    {{ topMemoryConsumerLabel }}
                                </span>
                            </div>
                            <div v-if="topCpuConsumerLabel" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.top_cpu_consumer")
                                }}</span>
                                <span
                                    class="font-mono text-xs font-bold tabular-nums text-right shrink-0 max-w-[70%]"
                                    :title="topCpuConsumerLabel"
                                >
                                    {{ topCpuConsumerLabel }}
                                </span>
                            </div>
                            <div v-if="batteryUsageLabel" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.app_battery_use")
                                }}</span>
                                <span
                                    class="font-mono text-xs font-bold tabular-nums shrink-0"
                                    :class="batteryUsageToneClass"
                                    :title="$t('about.app_battery_use_hint')"
                                >
                                    {{ batteryUsageLabel }}
                                </span>
                            </div>
                            <div v-if="batteryUsageShareLabel" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.app_battery_share")
                                }}</span>
                                <span class="font-mono text-xs font-bold tabular-nums">{{
                                    batteryUsageShareLabel
                                }}</span>
                            </div>
                            <div v-if="appInfo.memory_usage" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.memory_rss")
                                }}</span>
                                <span class="font-mono text-xs font-bold tabular-nums">{{
                                    formatBytes(appInfo.memory_usage.rss || 0)
                                }}</span>
                            </div>
                            <div v-if="appInfo.memory_usage" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.virtual_memory")
                                }}</span>
                                <span class="font-mono text-xs font-bold tabular-nums">{{
                                    appInfo.memory_usage.vms != null ? formatBytes(appInfo.memory_usage.vms) : "N/A"
                                }}</span>
                            </div>
                            <div
                                v-if="appInfo.memory_usage && appInfo.memory_usage.cpu_percent != null"
                                class="flex items-center justify-between gap-3"
                            >
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.process_cpu")
                                }}</span>
                                <span class="font-mono text-xs font-bold tabular-nums">{{
                                    formatCpuPercent(appInfo.memory_usage.cpu_percent)
                                }}</span>
                            </div>
                            <div
                                v-if="appInfo.memory_usage && appInfo.memory_usage.num_threads != null"
                                class="flex items-center justify-between gap-3"
                            >
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.process_threads")
                                }}</span>
                                <span class="font-mono text-xs font-bold tabular-nums">{{
                                    appInfo.memory_usage.num_threads
                                }}</span>
                            </div>
                            <div v-if="processUptimeLabel" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.process_uptime")
                                }}</span>
                                <span class="font-mono text-xs font-bold tabular-nums">{{ processUptimeLabel }}</span>
                            </div>
                            <div v-if="pathTableSizeLabel" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.path_table")
                                }}</span>
                                <span class="font-mono text-xs font-bold tabular-nums">{{ pathTableSizeLabel }}</span>
                            </div>
                            <div v-if="memoryPressureLabel" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.memory_pressure")
                                }}</span>
                                <span
                                    class="font-mono text-xs font-bold tabular-nums"
                                    :class="memoryPressureToneClass"
                                    >{{ memoryPressureLabel }}</span
                                >
                            </div>
                            <div v-if="showHostBattery" class="flex items-center justify-between gap-3">
                                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                                    $t("about.env_host_battery")
                                }}</span>
                                <span
                                    class="font-mono text-xs font-bold shrink-0 inline-flex items-center gap-1"
                                    :class="batteryStatusToneClass"
                                >
                                    <MaterialDesignIcon :icon-name="batteryStatusIcon" class="size-3.5" />
                                    {{ batteryStatusLabel }}
                                </span>
                            </div>
                        </div>
                    </div>

                    <!-- Dependency Chain -->
                    <div v-if="appInfo" class="about-section">
                        <div
                            class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] mb-8 flex items-center gap-2"
                        >
                            <MaterialDesignIcon icon-name="link-variant" class="size-3.5" />
                            {{ $t("about.dependency_chain") }}
                        </div>
                        <div class="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 relative min-w-0">
                            <div class="flex flex-col space-y-8 min-w-0">
                                <div class="flex items-center gap-5">
                                    <div
                                        class="w-12 h-12 rounded-2xl bg-sem-accent/10 flex items-center justify-center border border-sem-accent/20 shadow-xs"
                                    >
                                        <img :src="logoUrl" class="w-7 h-7 object-contain" />
                                    </div>
                                    <div>
                                        <div class="text-sm font-black text-sem-fg">
                                            {{ $t("about.app_name") }}
                                        </div>
                                        <div class="text-xs font-mono font-bold text-sem-fg-muted">
                                            v{{ aboutDisplayVersion }}
                                        </div>
                                    </div>
                                </div>
                                <div class="flex items-center gap-5 pl-5 border-l-2 border-sem-border ml-6 relative">
                                    <div
                                        class="absolute left-[-2px] top-0 bottom-0 w-[2px] bg-linear-to-b from-blue-500 to-emerald-500"
                                    ></div>
                                    <div
                                        class="w-12 h-12 rounded-2xl bg-sem-warning/15 flex items-center justify-center border border-sem-success text-sem-success shadow-xs"
                                    >
                                        <MaterialDesignIcon icon-name="robot" class="size-6" />
                                    </div>
                                    <div>
                                        <div class="text-sm font-black text-sem-fg leading-tight">LXMFy</div>
                                        <div class="text-xs font-mono font-bold text-sem-fg-muted mt-1">
                                            v{{ (appInfo.dependencies && appInfo.dependencies.lxmfy) || "unknown" }}
                                        </div>
                                    </div>
                                </div>
                                <div class="flex items-center gap-5 pl-5 border-l-2 border-sem-border ml-6 relative">
                                    <div
                                        class="absolute left-[-2px] top-0 bottom-0 w-[2px] bg-linear-to-b from-emerald-500 to-purple-500"
                                    ></div>
                                    <div
                                        class="w-12 h-12 rounded-2xl bg-purple-500/10 flex items-center justify-center border border-purple-500/20 text-sem-info shadow-xs"
                                    >
                                        <MaterialDesignIcon icon-name="message-text" class="size-6" />
                                    </div>
                                    <div>
                                        <div class="text-sm font-black text-sem-fg leading-tight">LXMF</div>
                                        <div class="text-xs font-mono font-bold text-sem-fg-muted mt-1">
                                            v{{ appInfo.lxmf_version }}
                                        </div>
                                    </div>
                                </div>
                                <div
                                    v-if="appInfo.lxst_version"
                                    class="flex items-center gap-5 pl-5 border-l-2 border-sem-border ml-6 relative"
                                >
                                    <div
                                        class="absolute left-[-2px] top-0 bottom-0 w-[2px] bg-linear-to-b from-purple-500 to-rose-500"
                                    ></div>
                                    <div
                                        class="w-12 h-12 rounded-2xl bg-rose-500/10 flex items-center justify-center border border-rose-500/20 text-sem-info shadow-xs"
                                    >
                                        <MaterialDesignIcon icon-name="phone" class="size-6" />
                                    </div>
                                    <div>
                                        <div class="text-sm font-black text-sem-fg leading-tight">LXST</div>
                                        <div class="text-xs font-mono font-bold text-sem-fg-muted mt-1">
                                            v{{ appInfo.lxst_version }}
                                        </div>
                                    </div>
                                </div>
                                <div class="flex items-center gap-5 pl-5 border-l-2 border-sem-border ml-6 relative">
                                    <div
                                        class="absolute left-[-2px] top-0 bottom-0 w-[2px] bg-linear-to-b from-rose-500 to-indigo-500"
                                    ></div>
                                    <div
                                        class="w-12 h-12 rounded-2xl bg-sem-warning/15 flex items-center justify-center border border-indigo-500/20 text-sem-info shadow-xs"
                                    >
                                        <MaterialDesignIcon icon-name="lan" class="size-6" />
                                    </div>
                                    <div>
                                        <div class="text-sm font-black text-sem-fg leading-tight">RNS</div>
                                        <div class="flex flex-wrap items-center gap-2 mt-1 min-w-0">
                                            <div class="text-xs font-mono font-bold text-sem-fg-muted shrink-0">
                                                v{{ appInfo.rns_version }}
                                            </div>
                                            <div
                                                :class="[
                                                    appInfo.is_connected_to_shared_instance
                                                        ? 'bg-sem-accent/10 text-sem-accent border-sem-accent/20'
                                                        : 'bg-sem-warning/15 text-sem-success border-sem-success',
                                                ]"
                                                class="text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded-sm border max-w-full wrap-break-word"
                                            >
                                                {{
                                                    appInfo.is_connected_to_shared_instance
                                                        ? $t("about.shared_instance_badge", {
                                                              address:
                                                                  appInfo.shared_instance_address ||
                                                                  $t("about.path_unknown"),
                                                          })
                                                        : $t("about.main_instance_badge")
                                                }}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="space-y-8 min-w-0">
                                <div
                                    v-if="runtimeInfo"
                                    class="py-4 sm:p-5 border-t border-sem-border/60 sm:border sm:rounded-2xl sm:bg-black/2 dark:sm:bg-white/2 min-w-0"
                                >
                                    <div
                                        class="text-[10px] font-black text-black dark:text-white uppercase tracking-[0.2em] mb-4"
                                    >
                                        {{ $t("about.core_runtime") }}
                                    </div>
                                    <div class="grid grid-cols-2 gap-x-6 gap-y-4">
                                        <div v-if="runtimeInfo.shell" class="flex flex-col">
                                            <span
                                                class="text-[9px] font-black text-black dark:text-white uppercase leading-none"
                                                >{{ $t("about.shell_runtime") }}</span
                                            >
                                            <span
                                                class="text-[11px] font-mono font-bold mt-1.5 text-black dark:text-white tracking-tight"
                                                >{{ runtimeInfo.shell }} v{{ runtimeInfo.wailsVersion }}</span
                                            >
                                        </div>
                                        <div v-if="runtimeInfo.webview" class="flex flex-col">
                                            <span
                                                class="text-[9px] font-black text-black dark:text-white uppercase leading-none"
                                                >{{ $t("about.webview_runtime") }}</span
                                            >
                                            <span
                                                class="text-[11px] font-mono font-bold mt-1.5 text-black dark:text-white tracking-tight"
                                                >{{ runtimeInfo.webview }}</span
                                            >
                                        </div>
                                        <div v-if="runtimeInfo.os" class="flex flex-col">
                                            <span
                                                class="text-[9px] font-black text-black dark:text-white uppercase leading-none"
                                                >{{ $t("about.platform_runtime") }}</span
                                            >
                                            <span
                                                class="text-[11px] font-mono font-bold mt-1.5 text-black dark:text-white tracking-tight"
                                                >{{ runtimeInfo.os }}/{{ runtimeInfo.arch }}</span
                                            >
                                        </div>
                                    </div>
                                </div>

                                <div v-if="appInfo.dependencies" class="pt-2">
                                    <div
                                        class="text-[10px] font-black text-black dark:text-white uppercase tracking-[0.2em] mb-4"
                                    >
                                        {{ $t("about.backend_stack") }}
                                    </div>
                                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4">
                                        <div
                                            v-for="(version, name) in appInfo.dependencies"
                                            :key="name"
                                            class="flex flex-col"
                                        >
                                            <span
                                                class="text-[9px] font-black text-black dark:text-white uppercase truncate leading-none"
                                                >{{ name.replace("_", " ") }}</span
                                            >
                                            <span
                                                class="text-[10px] font-mono font-bold mt-1.5 text-black dark:text-white tracking-tight"
                                                >v{{ version }}</span
                                            >
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Database Health -->
                    <div class="about-section">
                        <div class="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between mb-8">
                            <div
                                class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] flex items-center gap-2"
                            >
                                <MaterialDesignIcon icon-name="database-cog" class="size-3.5" />
                                {{ $t("about.database_health_maintenance") }}
                            </div>
                            <div class="flex flex-wrap gap-2 w-full md:w-auto">
                                <button
                                    type="button"
                                    class="secondary-chip px-4! py-1.5! text-xs! min-h-[44px] sm:min-h-0"
                                    :disabled="databaseActionInProgress || healthLoading"
                                    @click="getDatabaseHealth(true)"
                                >
                                    <MaterialDesignIcon icon-name="refresh" class="size-3.5 shrink-0" />
                                    <span v-if="healthLoading">{{ $t("common.loading") }}</span>
                                    <span v-else>{{ $t("common.refresh") }}</span>
                                </button>
                                <button
                                    type="button"
                                    class="primary-chip px-4! py-1.5! text-xs!"
                                    :disabled="databaseActionInProgress"
                                    @click="vacuumDatabase"
                                >
                                    <MaterialDesignIcon icon-name="broom" class="size-3.5 shrink-0" />
                                    {{ $t("common.vacuum") }}
                                </button>
                                <button
                                    type="button"
                                    class="primary-chip px-4! py-1.5! text-xs!"
                                    :disabled="databaseActionInProgress"
                                    @click="runAutoRecover"
                                >
                                    <MaterialDesignIcon icon-name="auto-fix" class="size-3.5 shrink-0" />
                                    {{ $t("common.auto_recover") }}
                                </button>
                                <button
                                    type="button"
                                    class="danger-chip px-4! py-1.5! text-xs!"
                                    :disabled="databaseActionInProgress"
                                    @click="runRecovery"
                                >
                                    <MaterialDesignIcon icon-name="medical-bag" class="size-3.5 shrink-0" />
                                    {{ $t("about.recovery") }}
                                </button>
                            </div>
                        </div>

                        <div v-if="databaseHealth" class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6 lg:gap-8 mb-8">
                            <div class="py-3 px-2 sm:p-4 border-b border-sem-border/60 md:border md:rounded-xl">
                                <div
                                    class="text-[9px] font-black text-sem-fg-muted dark:text-sem-fg-secondary uppercase tracking-[0.2em] mb-2 leading-none"
                                >
                                    {{ $t("about.integrity") }}
                                </div>
                                <div
                                    :class="[
                                        databaseHealth.quick_check === 'ok' ? 'text-sem-success' : 'text-sem-danger',
                                    ]"
                                    class="text-lg font-black uppercase tracking-tight"
                                >
                                    {{ databaseHealth.quick_check }}
                                </div>
                            </div>
                            <div class="py-3 px-2 sm:p-4 border-b border-sem-border/60 md:border md:rounded-xl">
                                <div
                                    class="text-[9px] font-black text-sem-fg-muted dark:text-sem-fg-secondary uppercase tracking-[0.2em] mb-2 leading-none"
                                >
                                    {{ $t("about.journal_short") }}
                                </div>
                                <div class="text-lg font-black uppercase text-sem-accent tracking-tight">
                                    {{ databaseHealth.journal_mode }}
                                </div>
                            </div>
                            <div class="py-3 px-2 sm:p-4 border-b border-sem-border/60 md:border md:rounded-xl">
                                <div
                                    class="text-[9px] font-black text-sem-fg-muted dark:text-sem-fg-secondary uppercase tracking-[0.2em] mb-2 leading-none"
                                >
                                    {{ $t("about.page_count_label") }}
                                </div>
                                <div class="text-lg font-black font-mono tracking-tight tabular-nums">
                                    {{ databaseHealth.page_count }}
                                </div>
                            </div>
                            <div class="py-3 px-2 sm:p-4 border-b border-sem-border/60 md:border md:rounded-xl">
                                <div
                                    class="text-[9px] font-black text-sem-fg-muted dark:text-sem-fg-secondary uppercase tracking-[0.2em] mb-2 leading-none"
                                >
                                    {{ $t("about.free_space") }}
                                </div>
                                <div class="text-lg font-black text-sem-warning tracking-tight tabular-nums">
                                    {{ formatBytes(databaseHealth.estimated_free_bytes) }}
                                </div>
                            </div>
                        </div>

                        <div id="about-database-backups" class="border-t border-sem-border pt-8 space-y-8">
                            <!-- Backups -->
                            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                                <div class="space-y-1">
                                    <div class="font-black text-sem-fg text-sm tracking-tight flex items-center gap-2">
                                        <MaterialDesignIcon
                                            icon-name="content-save-all"
                                            class="size-4 text-sem-accent"
                                        />
                                        {{ $t("about.database_backups_title") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("about.database_backups_desc") }}
                                    </div>
                                </div>
                                <div class="flex flex-col sm:flex-row gap-2 shrink-0">
                                    <button
                                        type="button"
                                        class="primary-chip px-5! py-2.5! text-sm"
                                        :disabled="backupInProgress"
                                        @click="backupDatabase"
                                    >
                                        <MaterialDesignIcon icon-name="download" class="size-4 shrink-0" />
                                        <span v-if="backupInProgress">{{ $t("about.downloading") }}</span>
                                        <span v-else>{{ $t("about.download_backup") }}</span>
                                    </button>
                                    <button
                                        type="button"
                                        class="secondary-chip px-5! py-2.5! text-sm"
                                        :disabled="restoreInProgress"
                                        @click="$refs.restoreFileInput?.click()"
                                    >
                                        <MaterialDesignIcon icon-name="upload" class="size-4 shrink-0" />
                                        <span v-if="restoreInProgress">{{ $t("about.restoring") }}</span>
                                        <span v-else>{{ $t("about.restore_from_file") }}</span>
                                    </button>
                                    <input
                                        ref="restoreFileInput"
                                        type="file"
                                        accept=".zip,application/zip"
                                        class="hidden"
                                        @change="onRestoreFileChange"
                                    />
                                </div>
                            </div>

                            <!-- Snapshots -->
                            <div class="space-y-6">
                                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                    <div class="space-y-1">
                                        <div
                                            class="font-black text-sem-fg text-sm tracking-tight flex items-center gap-2"
                                        >
                                            <MaterialDesignIcon icon-name="camera" class="size-4 text-sem-info" />
                                            {{ $t("about.local_snapshots_title") }}
                                        </div>
                                        <div class="text-xs text-sem-fg-muted">
                                            {{ $t("about.local_snapshots_desc") }}
                                        </div>
                                    </div>
                                    <div class="flex gap-2 w-full md:w-auto">
                                        <input
                                            v-model="snapshotName"
                                            type="text"
                                            :placeholder="$t('about.snapshot_placeholder')"
                                            class="bg-sem-surface-muted px-4 py-2 rounded-xl text-sm border border-sem-border focus:outline-hidden focus:ring-2 focus:ring-sem-focus/20 flex-1 min-w-0 md:min-w-[200px]"
                                        />
                                        <button
                                            type="button"
                                            class="primary-chip px-6!"
                                            :disabled="snapshotInProgress"
                                            @click="createSnapshot"
                                        >
                                            <span v-if="snapshotInProgress">{{ $t("about.creating") }}</span>
                                            <span v-else>{{ $t("about.snapshot_create") }}</span>
                                        </button>
                                    </div>
                                </div>

                                <div v-if="snapshots && snapshots.length > 0" class="space-y-4">
                                    <div class="grid gap-3 sm:grid-cols-2">
                                        <div
                                            v-for="snapshot in snapshots"
                                            :key="snapshot.path"
                                            class="flex items-center justify-between gap-2 py-3 sm:p-4 border-b border-sem-border/60 last:border-0 sm:border sm:rounded-lg sm:bg-black/2 dark:sm:bg-white/2 transition-colors"
                                        >
                                            <div class="flex flex-col min-w-0">
                                                <span class="font-black text-sem-fg text-xs truncate">{{
                                                    snapshot.name
                                                }}</span>
                                                <span class="text-[10px] font-bold text-sem-fg-muted mt-1 tabular-nums"
                                                    >{{ formatBytes(snapshot.size) }} •
                                                    {{ Utils.formatTimeAgo(snapshot.created_at) }}</span
                                                >
                                            </div>
                                            <div class="flex gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    class="primary-chip px-3! py-1! text-[10px]!"
                                                    @click="downloadSnapshot(snapshot.name)"
                                                >
                                                    <MaterialDesignIcon icon-name="download" class="size-3 shrink-0" />
                                                    {{ $t("about.snapshot_download") }}
                                                </button>
                                                <button
                                                    type="button"
                                                    class="secondary-chip px-3! py-1! text-[10px]!"
                                                    @click="restoreFromSnapshot(snapshot.path)"
                                                >
                                                    {{ $t("about.snapshot_restore") }}
                                                </button>
                                                <button
                                                    type="button"
                                                    class="danger-chip px-3! py-1! text-[10px]!"
                                                    @click="deleteSnapshot(snapshot.name)"
                                                >
                                                    <MaterialDesignIcon icon-name="delete" class="size-3" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <!-- Snapshots Pagination -->
                                    <div
                                        v-if="snapshotsTotal > snapshotsLimit"
                                        class="flex items-center justify-between px-2"
                                    >
                                        <div class="text-[10px] font-black text-sem-fg-muted uppercase tracking-widest">
                                            {{
                                                $t("about.pagination_page_of", {
                                                    current: Math.floor(snapshotsOffset / snapshotsLimit) + 1,
                                                    total: Math.ceil(snapshotsTotal / snapshotsLimit),
                                                })
                                            }}
                                        </div>
                                        <div class="flex gap-2">
                                            <button
                                                class="secondary-chip p-1.5! disabled:opacity-30"
                                                :disabled="snapshotsOffset === 0"
                                                @click="prevSnapshots"
                                            >
                                                <MaterialDesignIcon icon-name="chevron-left" class="size-4" />
                                            </button>
                                            <button
                                                class="secondary-chip p-1.5! disabled:opacity-30"
                                                :disabled="snapshotsOffset + snapshotsLimit >= snapshotsTotal"
                                                @click="nextSnapshots"
                                            >
                                                <MaterialDesignIcon icon-name="chevron-right" class="size-4" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- Auto Backups -->
                            <div class="space-y-6">
                                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                    <div class="space-y-1">
                                        <div
                                            class="font-black text-sem-fg text-sm tracking-tight flex items-center gap-2"
                                        >
                                            <MaterialDesignIcon icon-name="history" class="size-4 text-sem-accent" />
                                            {{ $t("about.automatic_backups_title") }}
                                        </div>
                                        <div class="text-xs text-sem-fg-muted">
                                            {{ $t("about.automatic_backups_desc") }}
                                        </div>
                                    </div>
                                </div>

                                <div v-if="autoBackups && autoBackups.length > 0" class="space-y-4">
                                    <div class="grid gap-3 sm:grid-cols-2">
                                        <div
                                            v-for="backup in autoBackups"
                                            :key="backup.path"
                                            class="flex items-center justify-between gap-2 py-3 sm:p-4 border-b border-sem-border/60 last:border-0 sm:border sm:rounded-lg sm:bg-black/2 dark:sm:bg-white/2 transition-colors"
                                        >
                                            <div class="flex flex-col min-w-0">
                                                <span class="font-black text-sem-fg text-xs truncate">{{
                                                    backup.name
                                                }}</span>
                                                <span class="text-[10px] font-bold text-sem-fg-muted mt-1 tabular-nums"
                                                    >{{ formatBytes(backup.size) }} •
                                                    {{ Utils.formatTimeAgo(backup.created_at) }}</span
                                                >
                                            </div>
                                            <div class="flex gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    class="primary-chip p-1.5!"
                                                    :aria-label="$t('about.snapshot_download')"
                                                    :title="$t('about.snapshot_download')"
                                                    @click="downloadBackupFile(backup.name)"
                                                >
                                                    <MaterialDesignIcon icon-name="download" class="size-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    class="secondary-chip px-3! py-1! text-[10px]!"
                                                    @click="restoreFromSnapshot(backup.path)"
                                                >
                                                    {{ $t("about.snapshot_restore") }}
                                                </button>
                                                <button
                                                    type="button"
                                                    class="danger-chip px-3! py-1! text-[10px]!"
                                                    @click="deleteBackup(backup.name)"
                                                >
                                                    <MaterialDesignIcon icon-name="delete" class="size-3" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <div
                                        v-if="autoBackups.some((b) => b.name.includes('SUSPICIOUS'))"
                                        class="mt-4 p-3 rounded-xl bg-sem-warning/15 dark:bg-sem-warning/15 border border-sem-warning dark:border-sem-warning text-xs text-sem-warning flex items-start gap-2"
                                    >
                                        <MaterialDesignIcon icon-name="alert" class="size-4 shrink-0 mt-0.5" />
                                        <span
                                            >Suspicious backups are created when the database size or message count
                                            drops unexpectedly compared to the last known baseline, usually after a
                                            crash, corruption, or deletion. They are kept automatically so you can
                                            inspect or restore from them.</span
                                        >
                                    </div>

                                    <!-- Backups Pagination -->
                                    <div
                                        v-if="autoBackupsTotal > autoBackupsLimit"
                                        class="flex items-center justify-between px-2"
                                    >
                                        <div class="text-[10px] font-black text-sem-fg-muted uppercase tracking-widest">
                                            {{
                                                $t("about.pagination_page_of", {
                                                    current: Math.floor(autoBackupsOffset / autoBackupsLimit) + 1,
                                                    total: Math.ceil(autoBackupsTotal / autoBackupsLimit),
                                                })
                                            }}
                                        </div>
                                        <div class="flex gap-2">
                                            <button
                                                class="secondary-chip p-1.5! disabled:opacity-30"
                                                :disabled="autoBackupsOffset === 0"
                                                @click="prevBackups"
                                            >
                                                <MaterialDesignIcon icon-name="chevron-left" class="size-4" />
                                            </button>
                                            <button
                                                class="secondary-chip p-1.5! disabled:opacity-30"
                                                :disabled="autoBackupsOffset + autoBackupsLimit >= autoBackupsTotal"
                                                @click="nextBackups"
                                            >
                                                <MaterialDesignIcon icon-name="chevron-right" class="size-4" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                                <div
                                    v-else
                                    class="rounded-xl border border-dashed border-sem-border px-4 py-6 text-center text-xs text-sem-fg-muted"
                                >
                                    {{ $t("about.automatic_backups_empty") }}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="shutdownInProgress"
            class="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
            role="alertdialog"
            aria-modal="true"
            :aria-label="$t('common.shutting_down')"
        >
            <div class="flex flex-col items-center gap-3 rounded-2xl bg-sem-surface px-8 py-6 shadow-xl">
                <div class="size-8 animate-spin rounded-full border-2 border-sem-border border-t-sem-accent"></div>
                <div class="text-sm font-medium text-sem-fg">{{ $t("common.shutting_down") }}</div>
            </div>
        </div>
    </div>
</template>

<script>
export const aboutPageMethodImpl = {
    scheduleRestoreRelaunch() {},
    restoreFromSnapshot() {},
};
export const aboutPageStaticMethods = {
    scheduleRestoreRelaunch(...args) {
        return aboutPageMethodImpl.scheduleRestoreRelaunch(...args);
    },
    restoreFromSnapshot(...args) {
        return aboutPageMethodImpl.restoreFromSnapshot(...args);
    },
};
export default { methods: aboutPageStaticMethods };
</script>

<script setup>
import { computed, getCurrentInstance, ref, watch, onMounted, onBeforeUnmount, nextTick } from "vue";
import { useRoute } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import Utils from "../../js/Utils";
import DesktopUtils from "../../js/DesktopUtils";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";
import * as databaseApi from "../../js/api/database.js";
import {
    appBatteryUsageToneClass,
    batteryStatusIconName,
    formatAppBatteryShareLabel,
    formatAppBatteryUsageLabel,
    formatProcessUptime,
    getDeviceBatteryStatus,
    isNativeBatteryStatus,
} from "../../js/deviceBattery.js";
import {
    activeBatterySaverMeasures,
    applyBackgroundPollInterval,
    BATTERY_SAVER_CHANGED_EVENT,
    loadBatterySaverPrefs,
} from "../../js/settings/batterySaverPrefs.js";
import {
    ABOUT_HEALTH_MS,
    ABOUT_INFO_MS,
    documentIsHidden,
    noteVisibilityEdge,
    takeVisibleResume,
} from "../../js/idlePower.js";
import { mergeResourceBreakdown, topResourceByCpu, topResourceByRss } from "../../js/resourceBreakdown.js";
import {
    listSandboxFeatures,
    sandboxSummaryActive as computeSandboxSummaryActive,
    sandboxSummaryType,
} from "../../js/sandboxStatus.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { useDatabaseBackups } from "../../js/about/useDatabaseBackups.js";
import logoUrl from "../../assets/images/logo.png";
import {
    channelBadgeClass,
    channelBugReportTarget,
    channelLabelKey,
    normalizeReleaseChannel,
} from "../../js/releaseChannel.js";
import {
    aboutPageStaticMethods as aboutStaticMethodsBridge,
    aboutPageMethodImpl as aboutMethodImplBridge,
} from "./AboutPage.vue";

defineOptions({ name: "AboutPage" });

const setupInstance = getCurrentInstance();
let injectedRoute = null;
try {
    injectedRoute = useRoute();
} catch {
    // unit tests may provide $router mocks
}
const t = useTranslateUi();

function resolveRoute() {
    return setupInstance?.proxy?.$route ?? injectedRoute;
}

const {
    snapshotName,
    snapshots,
    snapshotsTotal,
    snapshotsOffset,
    snapshotsLimit,
    snapshotInProgress,
    autoBackups,
    autoBackupsTotal,
    autoBackupsOffset,
    autoBackupsLimit,
    listSnapshots,
    listAutoBackups,
    downloadSnapshot,
    downloadBackupFile,
    deleteSnapshot,
    deleteBackup,
    nextSnapshots,
    prevSnapshots,
    nextBackups,
    prevBackups,
    createSnapshot,
} = useDatabaseBackups({
    t: (key, params) => t(key, params),
});

const appInfo = ref(null);
let updateInterval = null;
let healthInterval = null;
const databaseHealth = ref(null);
const databaseRecoveryActions = ref([]);
const databaseActionMessage = ref("");
const databaseActionError = ref("");
const databaseActionInProgress = ref(false);
const healthLoading = ref(false);
const desktopMemoryUsage = ref(null);
const batteryStatus = ref(null);
const batterySaverPrefs = ref(loadBatterySaverPrefs());
const backupInProgress = ref(false);
const backupMessage = ref("");
const backupError = ref("");
const restoreInProgress = ref(false);
const restoreMessage = ref("");
const restoreError = ref("");
const restoreFileName = ref("");
const restoreFile = ref(null);
const reloadingRns = ref(false);
const shutdownInProgress = ref(false);
const runtimeInfo = ref(null);
const showContactSupport = ref(false);
const developerLxmfPrimary = "f489752fbef161c64d65e385a4e9fc74";
const developerLxmfAlternate = "43d3309adf27fc446556121b553b56a6";
const moneroDonateAddress =
    "85PCX2jZRpUhzwicwmB2t2ZWfNH1YR8gY3TtCPyv8b65i1nGSahDTp3BnkEkLax74qTfD1ZZk6Swk9vLmjmpCghW3kd18gi";
const activeSessions = ref([]);
const activeSessionCount = ref(0);
let sessionsWsHandler = null;
const showAdvanced = ref(false);
const electronMemoryUsage = desktopMemoryUsage;
let _batterySaverPrefsHandler = null;
let _aboutVisibilityHandler = null;
let _aboutVis = { hidden: documentIsHidden() };
let _aboutResume = { last: null };

const isDesktop = computed(() => {
    return DesktopUtils.isDesktop();
});

const aboutDisplayVersion = computed(() => {
    const info = appInfo.value || {};
    if (info.display_version) {
        return info.display_version;
    }
    const base = info.version || "unknown";
    if (info.is_dev_build && !String(base).endsWith("-dev")) {
        return `${base}-dev`;
    }
    return base;
});

const aboutChannel = computed(() => {
    return normalizeReleaseChannel(appInfo.value?.build_channel);
});

const aboutChannelLabel = computed(() => {
    if (!appInfo.value) {
        return "";
    }
    return t(channelLabelKey(aboutChannel.value));
});

const aboutChannelBadgeClass = computed(() => {
    return channelBadgeClass(aboutChannel.value);
});

const aboutShowChannelPromptDetails = computed(() => {
    return aboutChannel.value === "testing" || aboutChannel.value === "beta";
});

const aboutChannelPrompt = computed(() => {
    const p = appInfo.value?.channel_prompt;
    return p && typeof p === "object" ? p : {};
});

const aboutFocusAreas = computed(() => {
    return Array.isArray(aboutChannelPrompt.value.focus_areas)
        ? aboutChannelPrompt.value.focus_areas.map((s) => String(s)).filter(Boolean)
        : [];
});

const aboutBugReportSteps = computed(() => {
    return Array.isArray(aboutChannelPrompt.value.bug_report_steps)
        ? aboutChannelPrompt.value.bug_report_steps.map((s) => String(s)).filter(Boolean)
        : [];
});

const aboutBugReportTarget = computed(() => {
    return channelBugReportTarget(aboutChannelPrompt.value);
});

const aboutChannelNotes = computed(() => {
    return typeof aboutChannelPrompt.value.notes === "string" ? aboutChannelPrompt.value.notes.trim() : "";
});

const formattedUiBuildDate = computed(() => {
    try {
        const raw = typeof __APP_BUILD_TIME__ !== "undefined" ? __APP_BUILD_TIME__ : "";
        if (!raw) {
            return "";
        }
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) {
            return raw;
        }
        return d.toLocaleDateString(undefined, {
            year: "numeric",
            month: "short",
            day: "numeric",
        });
    } catch {
        return "";
    }
});

const batteryStatusIcon = computed(() => {
    return batteryStatusIconName(batteryStatus.value);
});

const showHostBattery = computed(() => {
    return isNativeBatteryStatus(batteryStatus.value);
});

const batteryUsageLabel = computed(() => {
    return formatAppBatteryUsageLabel(appInfo.value?.battery_usage, (key, values) => t(key, values));
});

const batteryUsageShareLabel = computed(() => {
    return formatAppBatteryShareLabel(appInfo.value?.battery_usage, (key, values) => t(key, values));
});

const batteryUsageToneClass = computed(() => {
    return appBatteryUsageToneClass(appInfo.value?.battery_usage);
});

const batterySaverActiveMeasures = computed(() => {
    return activeBatterySaverMeasures(batterySaverPrefs.value);
});

const resourceBreakdownRows = computed(() => {
    return mergeResourceBreakdown(appInfo.value?.resource_breakdown, desktopMemoryUsage.value);
});

const topMemoryConsumerLabel = computed(() => {
    const top = topResourceByRss(resourceBreakdownRows.value);
    if (!top) return "";
    return `${top.name} (${formatBytes(top.rss || 0)})`;
});

const topCpuConsumerLabel = computed(() => {
    const top = topResourceByCpu(resourceBreakdownRows.value);
    if (!top) return "";
    return `${top.name} (${formatCpuPercent(top.cpu_percent)})`;
});

const processUptimeLabel = computed(() => {
    return formatProcessUptime(appInfo.value?.memory_usage?.create_time);
});

const pathTableSizeLabel = computed(() => {
    const cleanup = appInfo.value?.reticulum_stats?.memory_cleanup;
    const total = appInfo.value?.reticulum_stats?.total_paths;
    const pathSize =
        cleanup && typeof cleanup === "object" && cleanup.path_table_size != null ? cleanup.path_table_size : total;
    if (pathSize == null) {
        return null;
    }
    return t("about.path_table_count", { count: pathSize });
});

const memoryPressureLabel = computed(() => {
    const cleanup = appInfo.value?.reticulum_stats?.memory_cleanup;
    if (!cleanup || typeof cleanup !== "object") {
        return t("about.memory_pressure_normal");
    }
    if (cleanup.sqlite_relaxed) {
        return t("about.memory_pressure_relaxed");
    }
    return t("about.memory_pressure_normal");
});

const memoryPressureToneClass = computed(() => {
    const cleanup = appInfo.value?.reticulum_stats?.memory_cleanup;
    if (cleanup && typeof cleanup === "object" && cleanup.sqlite_relaxed) {
        return "text-sem-warning";
    }
    return "opacity-70";
});

const batteryStatusLabel = computed(() => {
    if (!batteryStatus.value || !batteryStatus.value.supported) {
        return t("about.env_battery_unavailable");
    }
    const level = batteryStatus.value.level != null ? `${batteryStatus.value.level}%` : t("about.path_unknown");
    if (batteryStatus.value.charging === true) {
        return t("about.env_battery_charging", { percent: level });
    }
    if (batteryStatus.value.charging === false) {
        return t("about.env_battery_on_battery", { percent: level });
    }
    return level;
});

const sandboxFeatureCards = computed(() => {
    return listSandboxFeatures(appInfo.value);
});

const sandboxSummaryActive = computed(() => {
    return computeSandboxSummaryActive(appInfo.value);
});

const sandboxSummaryTypeKey = computed(() => {
    return sandboxSummaryType(appInfo.value);
});

const batteryStatusToneClass = computed(() => {
    if (!batteryStatus.value || !batteryStatus.value.supported) {
        return "opacity-70";
    }
    if (batteryStatus.value.charging) {
        return "text-sem-success";
    }
    const level = batteryStatus.value.level;
    if (level != null && level <= 15) {
        return "text-sem-danger dark:text-sem-danger";
    }
    if (level != null && level <= 30) {
        return "text-sem-warning";
    }
    return "";
});

function onIdentitySwitched() {
    getAppInfo();
    getActiveSessions();
    getDatabaseHealth();
    snapshotsOffset.value = 0;
    autoBackupsOffset.value = 0;
    listSnapshots();
    listAutoBackups();
}

function onWebsocketReconnected() {
    getAppInfo();
    getActiveSessions();
}

function scrollToDatabaseBackupsIfNeeded() {
    const hash = typeof resolveRoute()?.hash === "string" ? resolveRoute().hash : "";
    if (!hash.includes("about-database-backups")) {
        return;
    }
    const el = document.getElementById("about-database-backups");
    if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

function restartAboutPollIntervals() {
    if (updateInterval) {
        clearInterval(updateInterval);
        updateInterval = null;
    }
    if (healthInterval) {
        clearInterval(healthInterval);
        healthInterval = null;
    }
    if (documentIsHidden()) {
        return;
    }
    const prefs = batterySaverPrefs.value || loadBatterySaverPrefs();
    const infoMs = applyBackgroundPollInterval(ABOUT_INFO_MS, prefs);
    const healthMs = applyBackgroundPollInterval(ABOUT_HEALTH_MS, prefs);
    updateInterval = setInterval(() => {
        getAppInfo();
        getActiveSessions();
    }, infoMs);
    healthInterval = setInterval(() => {
        getDatabaseHealth();
    }, healthMs);
}

async function restoreFromSnapshot(path) {
    if (restoreInProgress.value) {
        return;
    }
    restoreInProgress.value = true;
    try {
        if (!(await DialogUtils.confirm(t("about.restore_snapshot_confirm")))) {
            return;
        }
        const response = await window.api.post(apiPath("/database/restore"), { path });
        if (response.data.status === "success") {
            ToastUtils.success(t("about.database_restored"));
            const kept = response.data.result?.pre_restore_copy;
            if (kept) {
                ToastUtils.info(t("about.database_prerestore_kept", { path: kept }));
            }
            aboutStaticMethodsBridge.scheduleRestoreRelaunch();
        }
    } catch {
        ToastUtils.error(t("about.failed_restore_snapshot"));
    } finally {
        restoreInProgress.value = false;
    }
}

function scheduleRestoreRelaunch() {
    if (isDesktop.value) {
        setTimeout(() => DesktopUtils.relaunch(), 2000);
        return;
    }
    setTimeout(() => {
        window.location.reload();
    }, 2000);
}

async function getAppInfo() {
    try {
        const response = await window.api.get(apiPath("/app/info"));
        appInfo.value = {
            ...(appInfo.value || {}),
            ...(response?.data?.app_info || {}),
        };

        if (isDesktop.value) {
            desktopMemoryUsage.value = await DesktopUtils.getMemoryUsage();
            if (typeof window.desktop?.runtimeInfo === "function") {
                runtimeInfo.value = await window.desktop.runtimeInfo();
            }
        }
        await refreshBatteryStatus();
    } catch (e) {
        console.log(e);
    }
}

function applyActiveSessionsPayload(payload) {
    const sessions = Array.isArray(payload?.sessions) ? payload.sessions : [];
    activeSessions.value = sessions;
    const count = Number(payload?.count);
    activeSessionCount.value = Number.isFinite(count) ? count : sessions.length;
}

async function getActiveSessions() {
    try {
        const response = await window.api.get(apiPath("/app/sessions"));
        applyActiveSessionsPayload(response?.data || {});
    } catch (e) {
        console.log(e);
    }
}

function formatSessionConnectedAt(value) {
    const ts = Number(value);
    if (!Number.isFinite(ts) || ts <= 0) {
        return "unknown";
    }
    try {
        return new Date(ts * 1000).toLocaleString();
    } catch {
        return "unknown";
    }
}

async function refreshBatteryStatus() {
    try {
        batteryStatus.value = await getDeviceBatteryStatus();
    } catch {
        batteryStatus.value = null;
    }
}

async function acknowledgeIntegrity() {
    if (await DialogUtils.confirm(t("about.integrity_acknowledge_confirm"))) {
        try {
            await window.api.post(apiPath("/app/integrity/acknowledge"));
            ToastUtils.success(t("about.integrity_acknowledged"));
            await getAppInfo();
        } catch {
            ToastUtils.error(t("about.failed_acknowledge_integrity"));
        }
    }
}

async function getDatabaseHealth(showMessage = false) {
    healthLoading.value = true;
    try {
        const response = await window.api.get(apiPath("/database/health"));
        databaseHealth.value = response.data.database;
        if (showMessage) {
            databaseActionMessage.value = "Database health refreshed";
        }
        databaseActionError.value = "";
    } catch {
        databaseActionError.value = "Failed to load database health";
    } finally {
        healthLoading.value = false;
    }
}

async function vacuumDatabase() {
    if (databaseActionInProgress.value) {
        return;
    }
    databaseActionInProgress.value = true;
    databaseActionMessage.value = "";
    databaseActionError.value = "";
    databaseRecoveryActions.value = [];
    try {
        const response = await window.api.post(apiPath("/database/vacuum"));
        if (response.data.database?.health) {
            databaseHealth.value = response.data.database.health;
        }
        const msg = response.data.message || t("about.vacuum_complete");
        databaseActionMessage.value = msg;
        ToastUtils.success(t("about.vacuum_complete"));
    } catch (e) {
        databaseActionError.value = t("about.vacuum_failed");
        const detail = e?.response?.data?.message;
        ToastUtils.error(detail || t("about.vacuum_failed"));
        console.log(e);
    } finally {
        databaseActionInProgress.value = false;
    }
}

async function backupDatabase() {
    if (backupInProgress.value) {
        return;
    }
    backupInProgress.value = true;
    backupMessage.value = "";
    backupError.value = "";
    try {
        const response = await databaseApi.downloadBackup(null, {
            responseType: "arraybuffer",
        });
        const filename =
            response.headers["content-disposition"]?.split("filename=")?.[1]?.replace(/"/g, "") ||
            "meshchatx-backup.zip";
        await DownloadUtils.downloadFromApiResponse(response, filename);
        backupMessage.value = "Backup downloaded";
        await getDatabaseHealth();
    } catch (e) {
        backupError.value = "Backup failed";
        console.log(e);
    } finally {
        backupInProgress.value = false;
    }
}

async function restoreDatabase() {
    if (restoreInProgress.value) {
        return;
    }
    if (!restoreFile.value) {
        restoreError.value = t("about.restore_select_file");
        return;
    }
    if (!(await DialogUtils.confirm(t("about.restore_file_confirm")))) {
        restoreFile.value = null;
        restoreFileName.value = "";
        return;
    }
    restoreInProgress.value = true;
    restoreMessage.value = "";
    restoreError.value = "";
    try {
        const formData = new FormData();
        formData.append("file", restoreFile.value);
        const response = await databaseApi.restoreDatabase(formData, {
            headers: { "Content-Type": "multipart/form-data" },
        });
        restoreMessage.value = response.data.message || t("about.database_restored");
        databaseHealth.value = response.data.database?.health || databaseHealth.value;
        databaseRecoveryActions.value = response.data.database?.actions || databaseRecoveryActions.value;
        ToastUtils.success(t("about.database_restored"));
        const kept = response.data.result?.pre_restore_copy;
        if (kept) {
            ToastUtils.info(t("about.database_prerestore_kept", { path: kept }));
        }
        aboutStaticMethodsBridge.scheduleRestoreRelaunch();
        await getDatabaseHealth();
    } catch (e) {
        restoreError.value = t("about.failed_restore_file");
        ToastUtils.error(t("about.failed_restore_file"));
        console.log(e);
    } finally {
        restoreInProgress.value = false;
        restoreFile.value = null;
        restoreFileName.value = "";
    }
}

async function runAutoRecover() {
    if (databaseActionInProgress.value) {
        return;
    }
    if (!(await DialogUtils.confirm(t("about.auto_recover_confirm")))) {
        return;
    }
    databaseActionInProgress.value = true;
    databaseActionMessage.value = "";
    databaseActionError.value = "";
    try {
        const response = await window.api.post(apiPath("/database/auto-recover"), { relaunch: true });
        const strategy = response.data?.strategy;
        const msg = response.data?.message;
        if (strategy === "restore_backup") {
            ToastUtils.success(msg || t("about.auto_recover_backup"));
            if (response.data?.requires_relaunch) {
                aboutStaticMethodsBridge.scheduleRestoreRelaunch();
            }
        } else if (strategy === "sqlite_recovery") {
            if (response.data.database?.health) {
                databaseHealth.value = response.data.database.health;
            }
            databaseRecoveryActions.value = response.data.database?.actions || [];
            ToastUtils.success(msg || t("about.recovery_complete"));
        } else {
            databaseActionError.value = msg || t("about.auto_recover_failed");
            ToastUtils.error(databaseActionError.value);
        }
    } catch (e) {
        databaseActionError.value = t("about.auto_recover_failed");
        const detail = e?.response?.data?.message || e?.response?.data?.error;
        ToastUtils.error(detail || databaseActionError.value);
        console.log(e);
    } finally {
        databaseActionInProgress.value = false;
    }
}

async function runRecovery() {
    if (databaseActionInProgress.value) {
        return;
    }
    if (!(await DialogUtils.confirm(t("about.recovery_confirm")))) {
        return;
    }
    databaseActionInProgress.value = true;
    databaseActionMessage.value = "";
    databaseActionError.value = "";
    try {
        const response = await window.api.post(apiPath("/database/recover"));
        if (response.data.database?.health) {
            databaseHealth.value = response.data.database.health;
        }
        databaseRecoveryActions.value = response.data.database?.actions || [];
        const msg = response.data.message || t("about.recovery_complete");
        databaseActionMessage.value = msg;
        ToastUtils.success(t("about.recovery_complete"));
    } catch (e) {
        databaseActionError.value = t("about.recovery_failed");
        const detail = e?.response?.data?.message;
        ToastUtils.error(detail || t("about.recovery_failed"));
        console.log(e);
    } finally {
        databaseActionInProgress.value = false;
    }
}

async function copyValue(value, labelKey) {
    if (!value) {
        return;
    }
    const label = t(labelKey);
    try {
        await navigator.clipboard.writeText(value);
        ToastUtils.success(t("about.copied_label_to_clipboard", { label }));
    } catch {
        ToastUtils.error(t("about.failed_to_copy_label", { label }));
    }
}

function relaunch() {
    DesktopUtils.relaunch();
}

async function restartRns() {
    if (reloadingRns.value) return;
    try {
        reloadingRns.value = true;
        ToastUtils.loading(t("app.reloading_rns"), 0, "about-rns-reload");
        const response = await window.api.post(apiPath("/reticulum/reload"));
        ToastUtils.success(response?.data?.message || t("app.reloaded_rns"));
        await getAppInfo();
    } catch (e) {
        ToastUtils.error(e.response?.data?.error || t("settings.failed_reload_reticulum"));
    } finally {
        ToastUtils.dismiss("about-rns-reload");
        reloadingRns.value = false;
    }
}

async function shutdown() {
    if (await DialogUtils.confirm(t("about.shutdown_confirm"))) {
        shutdownInProgress.value = true;
        // If the shutdown request failed silently the app keeps
        // running, so release the overlay on a timeout as a failsafe.
        setTimeout(() => {
            shutdownInProgress.value = false;
        }, 20000);
        try {
            // try to notify backend first
            await window.api.post(apiPath("/app/shutdown"));
        } catch {
            // ignore errors if backend is already stopping
        }

        if (isDesktop.value) {
            DesktopUtils.shutdown();
        } else if (typeof window !== "undefined" && window.MeshChatXAndroid?.exitApp) {
            try {
                window.MeshChatXAndroid.exitApp();
            } catch {
                ToastUtils.success(t("about.shutdown_sent"));
            }
        } else {
            ToastUtils.success(t("about.shutdown_sent"));
        }
    }
}

async function onAboutBugReportAction() {
    if (!aboutBugReportTarget.value.value) {
        return;
    }
    try {
        await navigator.clipboard.writeText(aboutBugReportTarget.value.value);
        ToastUtils.success(
            aboutBugReportTarget.value.kind === "lxmf"
                ? t("channel_prompt.lxmf_copied")
                : t("channel_prompt.url_copied")
        );
    } catch {
        ToastUtils.error(
            aboutBugReportTarget.value.kind === "lxmf"
                ? t("channel_prompt.lxmf_copy_failed")
                : t("channel_prompt.url_copy_failed")
        );
    }
}

function showChangelog() {
    GlobalEmitter.emit(EMITTER_EVENTS.SHOW_CHANGELOG);
}

function showTutorial() {
    GlobalEmitter.emit(EMITTER_EVENTS.SHOW_TUTORIAL);
}

async function showReticulumConfigFile() {
    const reticulumConfigPath = appInfo.value.reticulum_config_path;
    if (!reticulumConfigPath) {
        return;
    }
    const ok = await DesktopUtils.revealPathInFolderOrCopy(reticulumConfigPath, () =>
        ToastUtils.success(t("common.copied"))
    );
    if (!ok) {
        DialogUtils.alert(reticulumConfigPath);
    }
}

async function showDatabaseFile() {
    const databasePath = appInfo.value.database_path;
    if (!databasePath) {
        return;
    }
    const ok = await DesktopUtils.revealPathInFolderOrCopy(databasePath, () => ToastUtils.success(t("common.copied")));
    if (!ok) {
        DialogUtils.alert(databasePath);
    }
}

function formatBytes(bytes) {
    return Utils.formatBytes(bytes);
}

function formatCpuPercent(value) {
    const n = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(n)) {
        return t("about.path_unknown");
    }
    return `${n.toFixed(n >= 10 ? 0 : 1)}%`;
}

async function onRestoreFileChange(event) {
    const input = event.target;
    const files = input.files;
    if (files && files[0]) {
        restoreFile.value = files[0];
        restoreFileName.value = files[0].name;
        restoreError.value = "";
        restoreMessage.value = "";
        await restoreDatabase();
    }
    // allow re-selecting the same file later
    input.value = "";
}

function statusPillClass(isGood) {
    return isGood
        ? "inline-flex items-center gap-1 rounded-full bg-sem-success/15 text-sem-success dark:bg-sem-success/15 dark:text-sem-success px-3 py-1 text-xs font-semibold"
        : "inline-flex items-center gap-1 rounded-full bg-sem-warning/15 text-sem-warning dark:bg-sem-warning/15 dark:text-sem-warning px-3 py-1 text-xs font-semibold";
}

function sandboxCardClass(card) {
    if (card.active) {
        return "border-sem-success bg-sem-success/5 dark:bg-sem-success/15";
    }
    if (card.warn) {
        return "border-amber-500/35 bg-sem-warning/5 dark:bg-sem-warning/15";
    }
    return "border-sem-border/60";
}

function sandboxIconClass(card) {
    if (card.active) {
        return "text-sem-success border-sem-success bg-sem-warning/15";
    }
    if (card.unavailable) {
        return "text-sem-fg-muted border-sem-border/60 bg-sem-surface-muted/70 dark:bg-sem-surface";
    }
    return "text-sem-fg-muted border-sem-border/60";
}

function sandboxBadgeClass(card) {
    if (card.active) {
        return "bg-sem-success/15 text-sem-success dark:bg-sem-success/15 dark:text-sem-success";
    }
    if (card.unavailable) {
        return "bg-sem-surface-muted text-sem-fg-muted dark:bg-sem-surface-raised dark:text-sem-fg-secondary";
    }
    if (card.warn) {
        return "bg-sem-warning/15 text-sem-warning dark:bg-sem-warning/15 dark:text-sem-warning";
    }
    return "bg-sem-surface-muted text-sem-fg-muted dark:bg-sem-surface-raised dark:text-sem-fg-secondary";
}

watch(
    () => resolveRoute()?.hash,
    () => {
        nextTick(() => {
            scrollToDatabaseBackupsIfNeeded();
        });
    }
);

onMounted(() => {
    getAppInfo();
    getActiveSessions();
    getDatabaseHealth();
    listSnapshots();
    listAutoBackups();
    _batterySaverPrefsHandler = (prefs) => {
        batterySaverPrefs.value = prefs || loadBatterySaverPrefs();
        restartAboutPollIntervals();
    };
    GlobalEmitter.on(BATTERY_SAVER_CHANGED_EVENT, _batterySaverPrefsHandler);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    sessionsWsHandler = (payload) => {
        applyActiveSessionsPayload(payload);
    };
    onWsEvent(WS_EVENTS.APP_SESSIONS_UPDATED, sessionsWsHandler);
    _aboutVis = { hidden: documentIsHidden() };
    _aboutResume = { last: null };
    _aboutVisibilityHandler = () => {
        const edge = noteVisibilityEdge(_aboutVis, documentIsHidden());
        if (!edge.changed) {
            return;
        }
        restartAboutPollIntervals();
        if (!edge.becameVisible || !takeVisibleResume(_aboutResume)) {
            return;
        }
        getAppInfo();
        getActiveSessions();
        getDatabaseHealth();
    };
    if (typeof document !== "undefined") {
        document.addEventListener("visibilitychange", _aboutVisibilityHandler);
    }
    restartAboutPollIntervals();
    nextTick(() => {
        scrollToDatabaseBackupsIfNeeded();
    });
});

onBeforeUnmount(() => {
    if (updateInterval) {
        clearInterval(updateInterval);
    }
    if (healthInterval) {
        clearInterval(healthInterval);
    }
    if (_aboutVisibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", _aboutVisibilityHandler);
        _aboutVisibilityHandler = null;
    }
    if (_batterySaverPrefsHandler) {
        GlobalEmitter.off(BATTERY_SAVER_CHANGED_EVENT, _batterySaverPrefsHandler);
    }
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    if (sessionsWsHandler) {
        offWsEvent(WS_EVENTS.APP_SESSIONS_UPDATED, sessionsWsHandler);
        sessionsWsHandler = null;
    }
});

aboutMethodImplBridge.scheduleRestoreRelaunch = scheduleRestoreRelaunch;
aboutMethodImplBridge.restoreFromSnapshot = restoreFromSnapshot;

defineExpose({
    Utils,
    logoUrl,
    showAdvanced,
    electronMemoryUsage,
    appInfo,
    shutdownInProgress,
    restoreInProgress,
    databaseActionMessage,
    databaseActionError,
    databaseRecoveryActions,
    topMemoryConsumerLabel,
    topCpuConsumerLabel,
    batteryUsageLabel,
    processUptimeLabel,
    showHostBattery,
    batterySaverActiveMeasures,
    activeSessionCount,
    desktopMemoryUsage,
    getAppInfo,
    shutdown,
    restartRns,
    vacuumDatabase,
    runRecovery,
    runAutoRecover,
    scheduleRestoreRelaunch,
    restoreFromSnapshot,
    createSnapshot,
    listSnapshots,
    listAutoBackups,
    snapshotsOffset,
    autoBackupsOffset,
});
</script>

<style scoped>
@reference "../../style.css";
.about-section {
    @apply w-full border-b border-sem-border/60 py-6 sm:py-8 last:border-0;
}
:deep(.about-btn:focus-visible) {
    outline: 2px solid rgba(59, 130, 246, 0.35);
    outline-offset: 2px;
}
.about-action-btn {
    @apply min-w-0 min-h-[40px] justify-center whitespace-nowrap;
}
</style>
