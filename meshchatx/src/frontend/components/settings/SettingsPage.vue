<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div v-if="config" class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas text-sem-fg">
        <div
            class="flex-1 overflow-y-auto overflow-x-hidden w-full min-w-0 px-3 sm:px-5 md:px-5 lg:px-8 py-4 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="space-y-0 w-full max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto min-w-0">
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

                <!-- search bar: sticky, transparent so it blends into the page;
                     extra bottom gap keeps the divider off the sidebar -->
                <div class="sticky top-0 z-10 pt-3 pb-4 sm:pt-4 sm:pb-5 mb-4 border-b border-sem-border min-w-0">
                    <div class="relative w-full max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto min-w-0 px-0">
                        <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                            <MaterialDesignIcon icon-name="magnify" class="size-5 text-sem-fg-muted" />
                        </div>
                        <input
                            ref="settingsSearchInput"
                            :value="searchQuery"
                            type="search"
                            inputmode="search"
                            enterkeyhint="search"
                            autocomplete="off"
                            autocorrect="off"
                            autocapitalize="none"
                            spellcheck="false"
                            :aria-label="$t('settings.search_label')"
                            :class="[
                                'w-full bg-sem-surface border border-sem-border rounded-2xl py-3 pl-12 text-sm focus:ring-2 focus:ring-sem-focus focus:border-sem-focus-border outline-hidden transition-all shadow-xs',
                                settingsSearchActive ? 'pr-12' : 'pr-4',
                            ]"
                            :placeholder="$t('app.search_settings')"
                            @input="onSettingsSearchInput"
                            @change="onSettingsSearchInput"
                            @compositionend="onSettingsSearchCompositionEnd"
                            @keydown.esc.prevent="clearSettingsSearch"
                        />
                        <button
                            v-if="settingsSearchActive"
                            type="button"
                            class="absolute inset-y-0 right-0 pr-4 flex items-center text-sem-fg-muted hover:text-sem-fg"
                            :aria-label="$t('settings.search_clear')"
                            @click="clearSettingsSearch"
                        >
                            <MaterialDesignIcon icon-name="close-circle" class="size-5" />
                        </button>
                    </div>
                    <p
                        v-if="settingsSearchActive && hasSearchResults"
                        class="w-full max-w-6xl xl:max-w-7xl 2xl:max-w-360 mx-auto mt-2 px-1 text-xs text-sem-fg-muted"
                    >
                        {{ $t("settings.search_match_count", { n: settingsSearchMatchTotal }) }}
                    </p>
                </div>

                <!-- no results -->
                <EmptyState
                    v-if="settingsSearchActive && !hasSearchResults"
                    icon="magnify-close"
                    :title="$t('settings.search_no_results')"
                    :description="$t('settings.search_no_match', { query: settingsSearchDisplay })"
                    root-class="py-12"
                >
                    <template #action>
                        <button type="button" class="primary-chip focus-ring-sem" @click="clearSettingsSearch">
                            {{ $t("settings.search_clear") }}
                        </button>
                    </template>
                </EmptyState>

                <!-- settings panel -->
                <div v-show="hasSearchResults" class="settings-panel">
                    <SettingsNav
                        :active-tab="settingsNavActiveTab"
                        :match-counts="settingsSearchActive ? settingsSearchMatchCounts : null"
                        :mode="settingsMode"
                        @select="onSettingsNavSelect"
                        @update:mode="onSettingsModeChange"
                    />
                    <div class="settings-panel__content">
                        <StrangerProtectionSettingsSection
                            :visible="showSection('strangerProtection')"
                            :config="config"
                            @block-attachments-change="onStrangerAttachmentBlockChange"
                            @block-all-change="onBlockAllFromStrangersChange"
                            @unknown-banner-change="onShowUnknownContactBannerChange"
                            @warn-links-change="onWarnOnStrangerLinksChange"
                        />

                        <BanishmentSettingsSection
                            :visible="showSection('banishment')"
                            :config="config"
                            @enabled-change="onBanishedEffectEnabledChange"
                            @text-change="onBanishedTextChange"
                            @color-change="onBanishedColorChange"
                        />

                        <StickersSettingsSection
                            v-model:replace-duplicates="stickerImportReplaceDuplicates"
                            :visible="showSection('stickers')"
                            :sticker-count="stickerCount"
                            @export="exportStickers"
                            @import="importStickers"
                        />

                        <GifsSettingsSection
                            v-model:replace-duplicates="gifImportReplaceDuplicates"
                            :visible="showSection('gifs')"
                            :gif-count="gifCount"
                            @export="exportGifs"
                            @import="importGifs"
                        />

                        <!-- Maintenance & Data -->
                        <section v-show="showSection('maintenance')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">Maintenance</div>
                                    <h2>{{ $t("maintenance.title") }}</h2>
                                    <p>{{ $t("maintenance.description") }}</p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-4">
                                <div
                                    class="rounded-2xl border border-sem-warning dark:border-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 p-4 space-y-3"
                                >
                                    <div>
                                        <div class="text-sm font-bold text-sem-fg">
                                            {{ $t("maintenance.purge_old_title") }}
                                        </div>
                                        <div class="text-xs text-sem-fg-muted mt-1">
                                            {{ $t("maintenance.purge_old_desc") }}
                                        </div>
                                    </div>
                                    <div class="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition"
                                            :class="
                                                messageAgePurgeMode === 'days'
                                                    ? 'border-sem-warning bg-sem-warning/15 text-sem-warning dark:text-sem-warning'
                                                    : 'border-sem-border text-sem-fg-muted'
                                            "
                                            @click="messageAgePurgeMode = 'days'"
                                        >
                                            {{ $t("maintenance.purge_mode_days") }}
                                        </button>
                                        <button
                                            type="button"
                                            class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition"
                                            :class="
                                                messageAgePurgeMode === 'date'
                                                    ? 'border-sem-warning bg-sem-warning/15 text-sem-warning dark:text-sem-warning'
                                                    : 'border-sem-border text-sem-fg-muted'
                                            "
                                            @click="messageAgePurgeMode = 'date'"
                                        >
                                            {{ $t("maintenance.purge_mode_date") }}
                                        </button>
                                    </div>
                                    <div
                                        v-if="messageAgePurgeMode === 'days'"
                                        class="flex flex-wrap items-center gap-2"
                                    >
                                        <label class="text-sm text-sem-fg" for="purge-older-days">
                                            {{ $t("maintenance.purge_older_than_days") }}
                                        </label>
                                        <input
                                            id="purge-older-days"
                                            v-model.number="messageAgePurgeDays"
                                            type="number"
                                            min="1"
                                            max="10000"
                                            class="input-field w-24"
                                            :aria-label="$t('maintenance.purge_older_than_days')"
                                            @change="refreshMessageAgePurgePreview"
                                        />
                                    </div>
                                    <div v-else class="flex flex-wrap items-center gap-2">
                                        <label class="text-sm text-sem-fg" for="purge-before-date">
                                            {{ $t("maintenance.purge_before_date") }}
                                        </label>
                                        <input
                                            id="purge-before-date"
                                            v-model="messageAgePurgeBeforeDate"
                                            type="date"
                                            class="input-field"
                                            :aria-label="$t('maintenance.purge_before_date')"
                                            @change="refreshMessageAgePurgePreview"
                                        />
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        <span v-if="messageAgePurgePreviewLoading">{{
                                            $t("maintenance.purge_preview_loading")
                                        }}</span>
                                        <span v-else-if="messageAgePurgePreviewCount != null">{{
                                            $t("maintenance.purge_preview_count", {
                                                count: messageAgePurgePreviewCount,
                                            })
                                        }}</span>
                                        <span v-else>{{ $t("maintenance.purge_preview_hint") }}</span>
                                    </div>
                                    <div class="flex flex-wrap gap-2">
                                        <button
                                            type="button"
                                            class="px-3 py-2 rounded-xl text-sm font-semibold border border-sem-border bg-sem-surface hover:bg-sem-surface-muted disabled:opacity-60"
                                            :disabled="messageAgePurgeBusy"
                                            @click="refreshMessageAgePurgePreview"
                                        >
                                            {{ $t("maintenance.purge_preview") }}
                                        </button>
                                        <button
                                            type="button"
                                            class="px-3 py-2 rounded-xl text-sm font-semibold border border-sem-info dark:border-sem-info bg-sem-info/15 dark:bg-sem-info/15 text-sem-info hover:bg-sem-info/15 dark:hover:bg-sem-info/15 disabled:opacity-60"
                                            :disabled="messageAgePurgeBusy"
                                            @click="exportOldMessagesArchive"
                                        >
                                            {{ $t("maintenance.export_old_archive") }}
                                        </button>
                                        <button
                                            type="button"
                                            class="px-3 py-2 rounded-xl text-sm font-semibold border border-sem-danger dark:border-sem-danger bg-sem-action-danger text-sem-action-danger-text hover:bg-sem-danger disabled:opacity-60"
                                            :disabled="messageAgePurgeBusy"
                                            @click="purgeOldMessages"
                                        >
                                            {{ $t("maintenance.purge_old_confirm_btn") }}
                                        </button>
                                    </div>
                                </div>

                                <div
                                    class="divide-y divide-sem-border/60 rounded-xl border border-sem-border/60 overflow-hidden"
                                >
                                    <button
                                        v-for="action in maintenanceActions"
                                        :key="action.key"
                                        type="button"
                                        class="w-full flex items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sem-surface-muted/60"
                                        @click="action.handler"
                                    >
                                        <MaterialDesignIcon
                                            :icon-name="action.icon"
                                            class="size-5 shrink-0 text-sem-fg-muted"
                                        />
                                        <div class="flex-1 min-w-0">
                                            <div class="text-sm font-medium text-sem-fg">{{ $t(action.title) }}</div>
                                            <div class="text-xs text-sem-fg-muted mt-0.5">{{ $t(action.desc) }}</div>
                                        </div>
                                        <MaterialDesignIcon
                                            icon-name="chevron-right"
                                            class="size-4 shrink-0 text-sem-fg-muted/60"
                                        />
                                    </button>
                                </div>

                                <div class="space-y-2 pt-2 border-t border-sem-border">
                                    <div class="text-sm font-medium text-sem-fg">Automatic Backup Limit</div>
                                    <input
                                        v-model.number="config.backup_max_count"
                                        type="number"
                                        min="1"
                                        max="50"
                                        class="input-field"
                                        @input="onBackupConfigChange"
                                    />
                                    <div class="text-xs text-sem-fg-muted">Number of automatic backups to keep.</div>
                                </div>

                                <div class="grid grid-cols-2 gap-3 mt-4">
                                    <button
                                        type="button"
                                        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-info bg-sem-surface-muted/50 hover:border-sem-accent transition group"
                                        @click="exportMessages"
                                    >
                                        <MaterialDesignIcon
                                            icon-name="export"
                                            class="size-6 text-sem-accent group-hover:scale-110 transition"
                                        />
                                        <div class="text-sm font-bold">{{ $t("maintenance.export_messages") }}</div>
                                        <div class="text-xs opacity-70 text-center px-1">
                                            {{ $t("maintenance.export_messages_desc") }}
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-success bg-sem-surface-muted/50 hover:border-sem-success transition group"
                                        @click="triggerImport"
                                    >
                                        <MaterialDesignIcon
                                            icon-name="import"
                                            class="size-6 text-sem-success group-hover:scale-110 transition"
                                        />
                                        <div class="text-sm font-bold">{{ $t("maintenance.import_messages") }}</div>
                                        <div class="text-xs opacity-70 text-center px-1">
                                            {{ $t("maintenance.import_messages_desc") }}
                                        </div>
                                    </button>
                                    <input
                                        ref="importFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="importMessages"
                                    />
                                </div>

                                <div class="grid grid-cols-2 gap-3 mt-2 pt-4 border-t border-sem-border">
                                    <button
                                        type="button"
                                        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-purple-200 bg-sem-surface-muted/50 hover:border-purple-500 transition group"
                                        @click="exportFolders"
                                    >
                                        <MaterialDesignIcon
                                            icon-name="folder-download-outline"
                                            class="size-6 text-sem-info group-hover:scale-110 transition"
                                        />
                                        <div class="text-sm font-bold">Export Folders</div>
                                    </button>

                                    <button
                                        type="button"
                                        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-info bg-sem-surface-muted/50 hover:border-sem-info transition group"
                                        @click="triggerFolderImport"
                                    >
                                        <MaterialDesignIcon
                                            icon-name="folder-upload-outline"
                                            class="size-6 text-sem-info group-hover:scale-110 transition"
                                        />
                                        <div class="text-sm font-bold">Import Folders</div>
                                    </button>
                                    <input
                                        ref="importFolderFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="importFolders"
                                    />
                                </div>

                                <div class="grid grid-cols-2 gap-3 mt-2 pt-4 border-t border-sem-border">
                                    <button
                                        type="button"
                                        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-success bg-sem-surface-muted/50 hover:border-sem-success transition group"
                                        @click="exportNomadnetFavouritesLayout"
                                    >
                                        <MaterialDesignIcon
                                            icon-name="file-export"
                                            class="size-6 text-sem-success group-hover:scale-110 transition"
                                        />
                                        <div class="text-sm font-bold">
                                            {{ $t("maintenance.export_nomadnet_favourites") }}
                                        </div>
                                    </button>

                                    <button
                                        type="button"
                                        class="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl border border-sem-info bg-sem-surface-muted/50 hover:border-sem-info transition group"
                                        @click="triggerNomadnetFavouritesImport"
                                    >
                                        <MaterialDesignIcon
                                            icon-name="import"
                                            class="size-6 text-sem-info group-hover:scale-110 transition"
                                        />
                                        <div class="text-sm font-bold">
                                            {{ $t("maintenance.import_nomadnet_favourites") }}
                                        </div>
                                    </button>
                                    <input
                                        ref="nomadnetFavouritesImportFile"
                                        type="file"
                                        accept=".json"
                                        class="hidden"
                                        @change="importNomadnetFavouritesLayoutFile"
                                    />
                                </div>
                            </div>
                        </section>

                        <section v-show="showSection('selftest')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">Maintenance</div>
                                    <h2>{{ $t("selftest.title") }}</h2>
                                    <p>{{ $t("selftest.description") }}</p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-4">
                                <div class="flex items-center gap-3">
                                    <button
                                        type="button"
                                        class="px-4 py-2 text-sm font-semibold text-sem-action-primary-text bg-sem-action-primary hover:bg-sem-action-primary-hover disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition flex items-center gap-2"
                                        :disabled="selfTestRunning"
                                        @click="runSelfTest"
                                    >
                                        <MaterialDesignIcon
                                            v-if="selfTestRunning"
                                            icon-name="loading"
                                            class="animate-spin size-4"
                                        />
                                        <MaterialDesignIcon v-else icon-name="play-circle-outline" class="size-4" />
                                        {{ selfTestRunning ? $t("selftest.running") : $t("selftest.run_test_btn") }}
                                    </button>
                                </div>

                                <div v-if="selfTestResults" class="space-y-3 mt-4 border-t border-sem-border pt-4">
                                    <div
                                        v-for="check in selfTestChecks"
                                        :key="check.key"
                                        class="flex flex-col p-3 rounded-xl border bg-sem-surface"
                                        :class="
                                            check.passed
                                                ? 'border-sem-success dark:border-sem-success'
                                                : 'border-sem-danger dark:border-sem-danger'
                                        "
                                    >
                                        <div class="flex items-center justify-between gap-2">
                                            <div class="flex items-center gap-2 font-semibold text-sm min-w-0">
                                                <MaterialDesignIcon
                                                    :icon-name="
                                                        check.passed ? 'check-circle-outline' : 'alert-circle-outline'
                                                    "
                                                    :class="check.passed ? 'text-sem-success' : 'text-sem-danger'"
                                                    class="size-4 shrink-0"
                                                />
                                                <span class="truncate">{{ check.label }}</span>
                                            </div>
                                            <div class="flex items-center gap-1.5 shrink-0">
                                                <button
                                                    v-if="!check.passed && check.reason"
                                                    type="button"
                                                    class="inline-flex items-center justify-center rounded-lg p-1 text-sem-danger hover:bg-sem-danger/15 dark:text-sem-danger dark:hover:bg-red-950/40"
                                                    :aria-expanded="isSelfTestReasonExpanded(check.key)"
                                                    :aria-label="
                                                        isSelfTestReasonExpanded(check.key)
                                                            ? $t('selftest.collapse_reason')
                                                            : $t('selftest.expand_reason')
                                                    "
                                                    :title="
                                                        isSelfTestReasonExpanded(check.key)
                                                            ? $t('selftest.collapse_reason')
                                                            : $t('selftest.expand_reason')
                                                    "
                                                    @click="toggleSelfTestReason(check.key)"
                                                >
                                                    <MaterialDesignIcon
                                                        :icon-name="
                                                            isSelfTestReasonExpanded(check.key)
                                                                ? 'chevron-up'
                                                                : 'chevron-down'
                                                        "
                                                        class="size-4"
                                                    />
                                                </button>
                                                <span
                                                    class="px-2 py-0.5 text-xs font-bold rounded-md"
                                                    :class="
                                                        check.passed
                                                            ? 'bg-sem-success/15 dark:bg-sem-success/15 text-sem-success'
                                                            : 'bg-sem-danger/15 dark:bg-sem-danger/15 text-sem-danger'
                                                    "
                                                >
                                                    {{ check.passed ? $t("selftest.passed") : $t("selftest.failed") }}
                                                </span>
                                            </div>
                                        </div>
                                        <div
                                            v-if="!check.passed && check.reason && isSelfTestReasonExpanded(check.key)"
                                            class="text-xs text-sem-danger dark:text-sem-danger mt-2 pl-6 whitespace-pre-wrap wrap-break-word"
                                        >
                                            <span class="font-semibold">{{ $t("selftest.reason_label") }}:</span>
                                            {{ check.reason }}
                                        </div>
                                    </div>

                                    <div
                                        v-if="allSelfTestChecksPassed"
                                        class="text-xs text-sem-success font-semibold flex items-center gap-2 pl-2"
                                    >
                                        <MaterialDesignIcon icon-name="check" class="size-4" />
                                        {{ $t("selftest.checks_completed") }}
                                    </div>
                                </div>
                            </div>
                        </section>

                        <PluginsSettingsSection :visible="showSection('plugins')" />
                        <UpdatesSettingsSection v-if="UPDATE_SYSTEM_ROLLOUT" :visible="showSection('updates')" />

                        <TelephonySettingsSection
                            :visible="showSection('telephony')"
                            :config="config"
                            @enabled-change="onTelephoneEnabledChange"
                        />

                        <DesktopSettingsSection
                            :visible="showSection('desktop')"
                            :config="config"
                            :desktop-close-settings="desktopCloseSettings"
                            @hardware-acceleration-change="onDesktopHardwareAccelerationEnabledChange"
                            @tray-enabled-change="onDesktopTrayEnabledChange"
                            @close-behavior-change="onDesktopCloseBehaviorChange"
                        />

                        <AndroidSettingsSection
                            v-if="isMeshChatXAndroid"
                            :visible="showSection('android')"
                            :android-shell-privacy="androidShellPrivacy"
                            :remote-backend-url="androidRemoteBackendUrl"
                            :effective-backend-url="androidEffectiveBackendUrl"
                            :remote-backend-active="androidRemoteBackendActive"
                            @update:block-screenshots="
                                (v) => {
                                    androidShellPrivacy.blockScreenshots = v;
                                    saveAndroidBlockScreenshots();
                                }
                            "
                            @update:clear-clipboard-on-background="
                                (v) => {
                                    androidShellPrivacy.clearClipboardOnBackground = v;
                                    saveAndroidClearClipboardOnBackground();
                                }
                            "
                            @update:remote-backend-url="(v) => (androidRemoteBackendUrl = v)"
                            @apply-remote-backend="applyAndroidRemoteBackend"
                            @clear-remote-backend="clearAndroidRemoteBackend"
                            @share-apk="shareAndroidApk"
                        />

                        <ArchiverSettingsSection
                            :visible="showSection('archiver')"
                            :config="config"
                            @enabled-change="onPageArchiverEnabledChangeWrapper"
                            @config-change="
                                (patch) => {
                                    Object.assign(config, patch);
                                    onPageArchiverConfigChange();
                                }
                            "
                            @flush="flushArchivedPages"
                        />

                        <!-- NomadNet browser renderer -->
                        <section v-show="showSection('nomadRenderer')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">Browsing</div>
                                    <h2>NomadNet browser renderer</h2>
                                    <p>
                                        Control how Micron, Markdown, HTML, and plain text pages are rendered in the
                                        Nomad browser and archives. Set the default page path when opening a node
                                        without a path.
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
                                            >When off, .md files are shown as escaped text instead of formatted
                                            Markdown.</span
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
                                            >When off, .html files are shown as escaped text instead of sanitized
                                            HTML.</span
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
                                        <span class="setting-toggle__description"
                                            >When off, .txt files use a simpler escaped layout.</span
                                        >
                                    </span>
                                </label>
                                <label v-if="micronWasmBundledInBuild" class="setting-toggle">
                                    <Toggle
                                        id="nomad-micron-wasm"
                                        v-model="config.nomad_micron_wasm_enabled"
                                        @update:model-value="onNomadMicronWasmToggle"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("settings.nomad_micron_wasm_title")
                                        }}</span>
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
                                    <button
                                        type="button"
                                        class="primary-chip text-sm"
                                        @click="micronWasmUpdateModalOpen = true"
                                    >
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
                                        Used when opening a Nomad node without a path, for hash-only links, and for the
                                        Smart Crawler homepage fetch.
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

                        <!-- Smart Crawler -->
                        <section v-show="showSection('crawler')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">Discovery</div>
                                    <h2>Smart Crawler</h2>
                                    <p>
                                        Opt-in NomadNet indexer. Listens for announces, prefers nearby low-hop nodes,
                                        fetches at most one page per node per day, stays within a small hop and RTT
                                        budget, and only walks a couple of levels from the front page (hard cap 20 pages
                                        per node). Nodes can opt out forever with a
                                        <code class="text-xs"># nocrawl</code> line on their index page, or from the
                                        Archives viewer.
                                    </p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-4">
                                <label class="setting-toggle">
                                    <Toggle
                                        id="crawler-enabled"
                                        v-model="config.crawler_enabled"
                                        @update:model-value="onCrawlerEnabledChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">Enable Crawler</span>
                                        <span class="setting-toggle__description"
                                            >Off by default. When on, archives announced Nomad nodes under the limits
                                            below.</span
                                        >
                                    </span>
                                </label>

                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">Max hops</div>
                                        <input
                                            v-model.number="config.crawler_max_hops"
                                            type="number"
                                            min="1"
                                            max="16"
                                            class="input-field"
                                            @input="onCrawlerConfigChange"
                                        />
                                        <div class="text-xs text-sem-fg-muted">
                                            Skip nodes farther than this path length (default 4).
                                        </div>
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">Max link RTT (ms)</div>
                                        <input
                                            v-model.number="config.crawler_max_rtt_ms"
                                            type="number"
                                            min="100"
                                            max="60000"
                                            class="input-field"
                                            @input="onCrawlerConfigChange"
                                        />
                                        <div class="text-xs text-sem-fg-muted">
                                            Do not index nodes whose link RTT is above this (default 2500).
                                        </div>
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">Max depth</div>
                                        <input
                                            v-model.number="config.crawler_max_depth"
                                            type="number"
                                            min="0"
                                            max="2"
                                            class="input-field"
                                            @input="onCrawlerConfigChange"
                                        />
                                        <div class="text-xs text-sem-fg-muted">
                                            0 is front page only. 2 is front page plus two levels down.
                                        </div>
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">Max pages per node</div>
                                        <input
                                            v-model.number="config.crawler_max_pages_per_node"
                                            type="number"
                                            min="1"
                                            max="20"
                                            class="input-field"
                                            @input="onCrawlerConfigChange"
                                        />
                                        <div class="text-xs text-sem-fg-muted">
                                            Hard cap on indexed paths per destination (default 20).
                                        </div>
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">Requests per day per node</div>
                                        <input
                                            v-model.number="config.crawler_requests_per_day_per_node"
                                            type="number"
                                            min="1"
                                            max="3"
                                            class="input-field"
                                            @input="onCrawlerConfigChange"
                                        />
                                        <div class="text-xs text-sem-fg-muted">
                                            Default 1. Keeps scrape load trivial on constrained links.
                                        </div>
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">Homepage refresh (days)</div>
                                        <input
                                            v-model.number="config.crawler_refresh_days"
                                            type="number"
                                            min="1"
                                            max="365"
                                            class="input-field"
                                            @input="onCrawlerConfigChange"
                                        />
                                        <div class="text-xs text-sem-fg-muted">
                                            Re-queue a completed homepage after this many days (default 30).
                                        </div>
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">Max Retries</div>
                                        <input
                                            v-model.number="config.crawler_max_retries"
                                            type="number"
                                            min="1"
                                            max="10"
                                            class="input-field"
                                            @input="onCrawlerConfigChange"
                                        />
                                        <div class="text-xs text-sem-fg-muted">Attempts before giving up.</div>
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">Retry Delay (seconds)</div>
                                        <input
                                            v-model.number="config.crawler_retry_delay_seconds"
                                            type="number"
                                            min="60"
                                            class="input-field"
                                            @input="onCrawlerConfigChange"
                                        />
                                        <div class="text-xs text-sem-fg-muted">Wait time between attempts.</div>
                                    </div>
                                </div>

                                <div class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">Max Concurrent Crawls</div>
                                    <input
                                        v-model.number="config.crawler_max_concurrent"
                                        type="number"
                                        min="1"
                                        max="2"
                                        class="input-field"
                                        @input="onCrawlerConfigChange"
                                    />
                                    <div class="text-xs text-sem-fg-muted">
                                        Capped at 2. Prefer 1 on LoRa-class links.
                                    </div>
                                </div>
                            </div>
                        </section>

                        <!-- Appearance -->
                        <AppearanceSettingsSection
                            :visible="showSection('appearance')"
                            :config="config"
                            :detailed-outbound-send-status="configStore.detailedOutboundSendStatus"
                            :outbound-transfer-progress-enabled="configStore.outboundTransferProgressEnabled"
                            :message-timestamp-grouping-enabled="configStore.messageTimestampGroupingEnabled"
                            :message-icon-preview-style="messageIconPreviewStyle"
                            @update-field="
                                (p) => {
                                    config[p.key] = p.value;
                                }
                            "
                            @theme-change="onThemeChange"
                            @theme-preset-change="onThemePresetChange"
                            @accent-color-change="onAccentColorChange"
                            @custom-canvas-color-change="onCustomCanvasColorChange"
                            @custom-surface-color-change="onCustomSurfaceColorChange"
                            @messages-sidebar-position-change="onMessagesSidebarPositionChange"
                            @app-sidebar-layout-change="onAppSidebarLayoutChange"
                            @message-font-size-change="onMessageFontSizeChange"
                            @message-icon-size-change="onMessageIconSizeChange"
                            @ui-transparency-change="onUiTransparencyChange"
                            @ui-glass-enabled-change="onUiGlassEnabledChange"
                            @messages-multi-pane-enabled-change="onMessagesMultiPaneEnabledChange"
                            @nomad-tabs-enabled-change="onNomadTabsEnabledChange"
                            @nomad-private-tabs-enabled-change="onNomadPrivateTabsEnabledChange"
                            @nomad-history-enabled-change="onNomadHistoryEnabledChange"
                            @ui-font-family-change="onUiFontFamilyChange"
                            @ui-custom-font-change="onUiCustomFontChange"
                            @rrc-enabled-change="onRrcEnabledChange"
                            @rrc-unread-badges-enabled-change="onRrcUnreadBadgesEnabledChange"
                            @reset-appearance-defaults="resetAppearanceDefaults"
                            @detailed-outbound-send-status-change="onDetailedOutboundSendStatusChange"
                            @outbound-transfer-progress-enabled-change="onOutboundTransferProgressEnabledChange"
                            @message-timestamp-grouping-change="onMessageTimestampGroupingChange"
                            @bubble-color-change="onMessageBubbleColorChange"
                        />

                        <!-- Battery saver -->
                        <BatterySettingsSection
                            :visible="showSection('battery')"
                            :battery-saver="batterySaver"
                            :battery-interface-rows="batteryInterfaceRows"
                            :battery-bitrate-busy="batteryBitrateBusy"
                            @enabled-change="onBatterySaverEnabledChange"
                            @patch="patchBatterySaver"
                            @apply-bitrates="applyBatteryBitrateLimitsNow"
                            @restore-bitrates="restoreBatteryBitrateLimitsNow"
                        />

                        <ExperimentalLiveSettingsSection
                            :visible="showSection('experimentalLive')"
                            :live-transport-mode="config.live_transport_mode || 'auto'"
                            :sidecar-enabled="config.webtransport_sidecar_enabled === true"
                            @mode-change="onLiveTransportModeChange"
                            @sidecar-change="onWebtransportSidecarChange"
                        />

                        <VisualiserSettingsSection
                            :visible="showSection('visualiser')"
                            :renderer="visualiserRenderer"
                            :view-mode="visualiserViewMode"
                            :show-disabled-interfaces="visualiserShowDisabledInterfaces"
                            :show-discovered-interfaces="visualiserShowDiscoveredInterfaces"
                            @renderer-change="
                                (v) => {
                                    visualiserRenderer = v;
                                    onVisualiserRendererChange();
                                }
                            "
                            @view-mode-change="
                                (v) => {
                                    visualiserViewMode = v;
                                    onVisualiserViewModeChange();
                                }
                            "
                            @show-disabled-change="onVisualiserShowDisabledChange"
                            @show-discovered-change="onVisualiserShowDiscoveredChange"
                        />

                        <!-- Location (map & coordinates) -->
                        <section
                            v-show="showSection('location')"
                            data-settings-section="location"
                            class="settings-section break-inside-avoid"
                        >
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">{{ $t("app.settings_map_eyebrow") }}</div>
                                    <h2>{{ $t("app.map_settings_title") }}</h2>
                                    <p>{{ $t("app.map_settings_desc") }}</p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-4">
                                <div class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.location_source") }}
                                    </div>
                                    <select
                                        v-model="config.location_source"
                                        class="input-field"
                                        @change="
                                            updateConfig({ location_source: config.location_source }, 'location_source')
                                        "
                                    >
                                        <option value="disabled">{{ $t("app.location_source_disabled") }}</option>
                                        <option value="browser">{{ $t("app.location_source_browser") }}</option>
                                        <option v-if="isAndroidLocationSourceAvailable" value="android">
                                            {{ $t("app.location_source_android") }}
                                        </option>
                                        <option value="manual">{{ $t("app.location_source_manual") }}</option>
                                    </select>
                                    <div v-if="config.location_source === 'disabled'" class="text-xs text-sem-fg-muted">
                                        {{ $t("app.location_source_disabled_desc") }}
                                    </div>
                                    <div v-if="config.location_source === 'browser'" class="text-xs text-sem-fg-muted">
                                        {{ $t("app.location_source_browser_desc") }}
                                    </div>
                                    <div v-if="config.location_source === 'android'" class="text-xs text-sem-fg-muted">
                                        {{ $t("app.location_source_android_desc") }}
                                    </div>
                                    <div v-if="config.location_source === 'manual'" class="text-xs text-sem-fg-muted">
                                        {{ $t("app.location_source_manual_desc") }}
                                    </div>
                                </div>

                                <div
                                    v-if="config.location_source === 'manual'"
                                    class="grid grid-cols-1 sm:grid-cols-3 gap-4"
                                >
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.location_manual_lat") }}
                                        </div>
                                        <input
                                            v-model="config.location_manual_lat"
                                            type="text"
                                            class="input-field"
                                            placeholder="0.0"
                                            @input="
                                                updateConfig(
                                                    { location_manual_lat: config.location_manual_lat },
                                                    'location_manual_lat'
                                                )
                                            "
                                        />
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.location_manual_lon") }}
                                        </div>
                                        <input
                                            v-model="config.location_manual_lon"
                                            type="text"
                                            class="input-field"
                                            placeholder="0.0"
                                            @input="
                                                updateConfig(
                                                    { location_manual_lon: config.location_manual_lon },
                                                    'location_manual_lon'
                                                )
                                            "
                                        />
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.location_manual_alt") }}
                                        </div>
                                        <input
                                            v-model="config.location_manual_alt"
                                            type="text"
                                            class="input-field"
                                            placeholder="0.0"
                                            @input="
                                                updateConfig(
                                                    { location_manual_alt: config.location_manual_alt },
                                                    'location_manual_alt'
                                                )
                                            "
                                        />
                                    </div>
                                </div>

                                <div class="space-y-2 border-t border-sem-border pt-4">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.map_defaults_heading") }}
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.map_default_lat") }}
                                            </div>
                                            <input
                                                v-model="config.map_default_lat"
                                                type="text"
                                                class="input-field"
                                                @input="
                                                    updateConfig(
                                                        { map_default_lat: config.map_default_lat },
                                                        'map_default_lat'
                                                    )
                                                "
                                            />
                                        </div>
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.map_default_lon") }}
                                            </div>
                                            <input
                                                v-model="config.map_default_lon"
                                                type="text"
                                                class="input-field"
                                                @input="
                                                    updateConfig(
                                                        { map_default_lon: config.map_default_lon },
                                                        'map_default_lon'
                                                    )
                                                "
                                            />
                                        </div>
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.map_default_zoom") }}
                                            </div>
                                            <input
                                                v-model.number="config.map_default_zoom"
                                                type="number"
                                                class="input-field"
                                                @input="
                                                    updateConfig(
                                                        { map_default_zoom: config.map_default_zoom },
                                                        'map_default_zoom'
                                                    )
                                                "
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div class="space-y-2 border-t border-sem-border pt-4">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.map_tiles_heading") }}
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.map_tile_server_url") }}
                                        </div>
                                        <input
                                            v-model="config.map_tile_server_url"
                                            type="text"
                                            class="input-field"
                                            @input="
                                                updateConfig(
                                                    { map_tile_server_url: config.map_tile_server_url },
                                                    'map_tile_server_url'
                                                )
                                            "
                                        />
                                    </div>
                                    <div class="space-y-2">
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.map_nominatim_api_url") }}
                                        </div>
                                        <input
                                            v-model="config.map_nominatim_api_url"
                                            type="text"
                                            class="input-field"
                                            @input="
                                                updateConfig(
                                                    { map_nominatim_api_url: config.map_nominatim_api_url },
                                                    'map_nominatim_api_url'
                                                )
                                            "
                                        />
                                    </div>
                                    <div>
                                        <label class="setting-label">{{ $t("app.map_coordinate_format") }}</label>
                                        <select
                                            v-model="config.map_coordinate_format"
                                            class="input-field"
                                            @change="
                                                updateConfig(
                                                    { map_coordinate_format: config.map_coordinate_format },
                                                    'map_coordinate_format'
                                                )
                                            "
                                        >
                                            <option value="wgs84">{{ $t("app.map_coordinate_format_wgs84") }}</option>
                                            <option value="utm">{{ $t("app.map_coordinate_format_utm") }}</option>
                                            <option value="mgrs">{{ $t("app.map_coordinate_format_mgrs") }}</option>
                                            <option value="olc">{{ $t("app.map_coordinate_format_olc") }}</option>
                                        </select>
                                    </div>
                                    <label class="setting-toggle">
                                        <Toggle
                                            v-model="config.map_offline_enabled"
                                            @update:model-value="
                                                updateConfig(
                                                    { map_offline_enabled: config.map_offline_enabled },
                                                    'map_offline_enabled'
                                                )
                                            "
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{
                                                $t("app.map_offline_enabled")
                                            }}</span>
                                        </span>
                                    </label>
                                    <label class="setting-toggle">
                                        <Toggle
                                            v-model="config.map_tile_cache_enabled"
                                            @update:model-value="
                                                updateConfig(
                                                    { map_tile_cache_enabled: config.map_tile_cache_enabled },
                                                    'map_tile_cache_enabled'
                                                )
                                            "
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{
                                                $t("app.map_tile_cache_enabled")
                                            }}</span>
                                        </span>
                                    </label>
                                </div>

                                <div class="space-y-3 border-t border-sem-border pt-4">
                                    <div>
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.map_overlay_limits_heading") }}
                                        </div>
                                        <div class="text-xs text-sem-fg-muted">
                                            {{ $t("app.map_overlay_limits_desc") }}
                                        </div>
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div v-for="field in mapOverlayLimitFields" :key="field.key" class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t(field.labelKey) }}
                                            </div>
                                            <input
                                                v-model.number="config[field.key]"
                                                type="number"
                                                class="input-field"
                                                :min="field.min"
                                                :max="field.max"
                                                @change="onMapOverlayLimitChange(field.key)"
                                            />
                                            <div class="text-[10px] text-sem-fg-muted">
                                                {{ field.min }} .. {{ field.max }}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <!-- Language -->
                        <LanguageSettingsSection
                            :visible="showSection('language')"
                            :language="config.language"
                            @change="onLanguageSectionChange"
                        />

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
                                                    translation_models_url: (
                                                        config.translation_models_url || ''
                                                    ).trim(),
                                                },
                                                'translation_models_url'
                                            )
                                        "
                                    />
                                </div>
                            </div>
                        </section>

                        <!-- Network Security -->
                        <section v-show="showSection('networkSecurity')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">RNS Security</div>
                                    <h2>Network Security</h2>
                                    <p>Manage mesh-level security features.</p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-4">
                                <div class="setting-toggle">
                                    <div class="setting-toggle__label">
                                        <div class="setting-toggle__title">
                                            {{ $t("app.blackhole_integration_enabled") }}
                                        </div>
                                        <div class="setting-toggle__description text-xs text-sem-fg-muted">
                                            {{ $t("app.blackhole_integration_description") }}
                                        </div>
                                    </div>
                                    <Toggle
                                        v-model="config.blackhole_integration_enabled"
                                        @update:model-value="
                                            updateConfig(
                                                {
                                                    blackhole_integration_enabled: config.blackhole_integration_enabled,
                                                },
                                                'blackhole_integration_enabled'
                                            )
                                        "
                                    />
                                </div>
                                <div class="space-y-4">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.announce_limits") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("app.announce_limits_description") }}
                                    </div>
                                    <div class="text-xs font-medium text-sem-fg">
                                        {{ $t("app.announce_store_heading") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("app.announce_store_description") }}
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        <label class="setting-toggle">
                                            <Toggle
                                                :model-value="config.announce_store_lxmf_delivery"
                                                @update:model-value="
                                                    (v) => onAnnounceStoreToggle('announce_store_lxmf_delivery', v)
                                                "
                                            />
                                            <span class="setting-toggle__label">
                                                <span class="setting-toggle__title">{{
                                                    $t("app.announce_store_lxmf")
                                                }}</span>
                                            </span>
                                        </label>
                                        <label class="setting-toggle">
                                            <Toggle
                                                :model-value="config.announce_store_lxst_telephony"
                                                @update:model-value="
                                                    (v) => onAnnounceStoreToggle('announce_store_lxst_telephony', v)
                                                "
                                            />
                                            <span class="setting-toggle__label">
                                                <span class="setting-toggle__title">{{
                                                    $t("app.announce_store_lxst")
                                                }}</span>
                                            </span>
                                        </label>
                                        <label class="setting-toggle">
                                            <Toggle
                                                :model-value="config.announce_store_nomadnetwork_node"
                                                @update:model-value="
                                                    (v) => onAnnounceStoreToggle('announce_store_nomadnetwork_node', v)
                                                "
                                            />
                                            <span class="setting-toggle__label">
                                                <span class="setting-toggle__title">{{
                                                    $t("app.announce_store_nomad")
                                                }}</span>
                                            </span>
                                        </label>
                                        <label class="setting-toggle">
                                            <Toggle
                                                :model-value="config.announce_store_lxmf_propagation"
                                                @update:model-value="
                                                    (v) => onAnnounceStoreToggle('announce_store_lxmf_propagation', v)
                                                "
                                            />
                                            <span class="setting-toggle__label">
                                                <span class="setting-toggle__title">{{
                                                    $t("app.announce_store_prop")
                                                }}</span>
                                            </span>
                                        </label>
                                        <label class="setting-toggle">
                                            <Toggle
                                                :model-value="config.announce_store_map_data"
                                                @update:model-value="
                                                    (v) => onAnnounceStoreToggle('announce_store_map_data', v)
                                                "
                                            />
                                            <span class="setting-toggle__label">
                                                <span class="setting-toggle__title">{{
                                                    $t("app.announce_store_map_data")
                                                }}</span>
                                            </span>
                                        </label>
                                    </div>
                                    <div class="text-xs font-semibold text-sem-fg-muted uppercase tracking-wide">
                                        {{ $t("app.announce_max_stored_heading") }}
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_limit_lxmf")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_max_stored_lxmf_delivery"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                        </div>
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_limit_nomadnet")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_max_stored_nomadnetwork_node"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                        </div>
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_limit_prop")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_max_stored_lxmf_propagation"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                        </div>
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_limit_map_data")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_max_stored_map_data"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                        </div>
                                    </div>
                                    <div class="text-xs font-semibold text-sem-fg-muted uppercase tracking-wide">
                                        {{ $t("app.announce_fetch_limit_heading") }}
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_limit_lxmf")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_fetch_limit_lxmf_delivery"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                        </div>
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_limit_nomadnet")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_fetch_limit_nomadnetwork_node"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                        </div>
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_limit_prop")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_fetch_limit_lxmf_propagation"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                        </div>
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_limit_map_data")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_fetch_limit_map_data"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                        </div>
                                    </div>
                                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.announce_search_max_fetch")
                                            }}</label>
                                            <input
                                                v-model.number="config.announce_search_max_fetch"
                                                type="number"
                                                min="100"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                            <p class="text-[10px] text-sem-fg-muted">
                                                {{ $t("app.announce_search_max_fetch_hint") }}
                                            </p>
                                        </div>
                                        <div class="space-y-1">
                                            <label class="text-xs font-medium">{{
                                                $t("app.discovered_interfaces_max_return")
                                            }}</label>
                                            <input
                                                v-model.number="config.discovered_interfaces_max_return"
                                                type="number"
                                                min="1"
                                                class="input-field"
                                                @change="onAnnounceLimitsChange"
                                            />
                                            <p class="text-[10px] text-sem-fg-muted">
                                                {{ $t("app.discovered_interfaces_max_return_hint") }}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <BandwidthSettingsSection
                            :visible="showSection('bandwidth')"
                            :config="config"
                            @enabled-change="onLimitedBandwidthEnabledChange"
                        />

                        <!-- Transport / shared instance / hop obfuscation -->
                        <section v-show="showSection('transport')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">Reticulum</div>
                                    <h2>{{ $t("app.transport_mode") }}</h2>
                                    <p>{{ $t("app.transport_description") }}</p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-3">
                                <label class="setting-toggle">
                                    <Toggle
                                        id="transport-enabled"
                                        v-model="config.is_transport_enabled"
                                        @update:model-value="onIsTransportEnabledChangeWrapper"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.enable_transport_mode") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.transport_toggle_description")
                                        }}</span>
                                    </span>
                                </label>
                                <p
                                    v-if="reticulumInstance.is_connected_to_shared_instance"
                                    class="text-xs text-sem-warning"
                                >
                                    {{ $t("app.transport_shared_instance_notice") }}
                                </p>

                                <label class="setting-toggle">
                                    <Toggle
                                        id="share-reticulum-instance"
                                        v-model="reticulumInstance.share_instance"
                                        :disabled="reticulumInstanceSaving"
                                        @update:model-value="onShareInstanceChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.share_reticulum_instance")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.share_reticulum_instance_description")
                                        }}</span>
                                    </span>
                                </label>

                                <label class="setting-toggle">
                                    <Toggle
                                        id="respond-to-probes"
                                        v-model="reticulumInstance.respond_to_probes"
                                        :disabled="reticulumInstanceSaving"
                                        @update:model-value="onRespondToProbesChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.respond_to_probes") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.respond_to_probes_description")
                                        }}</span>
                                    </span>
                                </label>

                                <label class="setting-toggle">
                                    <Toggle
                                        id="enable-remote-management"
                                        v-model="reticulumInstance.enable_remote_management"
                                        :disabled="reticulumInstanceSaving"
                                        @update:model-value="onEnableRemoteManagementChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.enable_remote_management")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.enable_remote_management_description")
                                        }}</span>
                                    </span>
                                </label>

                                <div
                                    v-if="reticulumInstance.enable_remote_management"
                                    class="space-y-2 rounded-xl border border-sem-border bg-sem-surface-muted/40 p-3"
                                >
                                    <label class="block space-y-1">
                                        <span class="text-sm font-medium text-sem-fg">{{
                                            $t("app.remote_management_allowed")
                                        }}</span>
                                        <textarea
                                            v-model="remoteManagementAllowedText"
                                            rows="3"
                                            class="w-full rounded-xl border border-sem-border bg-sem-surface px-3 py-2 font-mono text-xs text-sem-fg"
                                            :disabled="reticulumInstanceSaving"
                                            :placeholder="$t('app.remote_management_allowed_placeholder')"
                                        ></textarea>
                                        <span class="text-xs text-sem-fg-muted">{{
                                            $t("app.remote_management_allowed_description")
                                        }}</span>
                                    </label>
                                    <div class="flex flex-wrap items-center gap-2">
                                        <button
                                            type="button"
                                            class="primary-chip px-3 py-1.5 text-xs"
                                            :disabled="reticulumInstanceSaving"
                                            @click="saveRemoteManagementAllowed"
                                        >
                                            {{ $t("app.remote_management_allowed_save") }}
                                        </button>
                                        <ManagementIdentityPicker
                                            v-model="settingsMgmtIdentityPath"
                                            class="min-w-[16rem] flex-1"
                                            default-name="mgmt"
                                            @update:identity-hash="onSettingsMgmtIdentityHash"
                                        />
                                    </div>
                                    <p v-if="settingsMgmtIdentityHash" class="text-xs text-sem-fg-muted">
                                        {{ $t("remote_mgmt.management_identity") }}:
                                        <span class="font-mono break-all wrap-break-word min-w-0">{{
                                            settingsMgmtIdentityHash
                                        }}</span>
                                    </p>
                                </div>

                                <div class="grid gap-3 sm:grid-cols-2">
                                    <label class="block space-y-1">
                                        <span class="text-sm font-medium text-sem-fg">{{
                                            $t("app.shared_instance_type")
                                        }}</span>
                                        <select
                                            v-model="reticulumInstance.shared_instance_type"
                                            class="w-full rounded-xl border border-sem-border bg-sem-surface px-3 py-2 text-sm text-sem-fg"
                                            :disabled="reticulumInstanceSaving"
                                            @change="onSharedInstanceTypeChange"
                                        >
                                            <option value="">{{ $t("app.shared_instance_type_default") }}</option>
                                            <option value="unix">unix</option>
                                            <option value="tcp">tcp</option>
                                        </select>
                                        <span class="text-xs text-sem-fg-muted">{{
                                            $t("app.shared_instance_type_description")
                                        }}</span>
                                    </label>
                                    <label class="block space-y-1">
                                        <span class="text-sm font-medium text-sem-fg">{{
                                            $t("app.instance_name")
                                        }}</span>
                                        <input
                                            v-model="reticulumInstance.instance_name"
                                            type="text"
                                            maxlength="64"
                                            class="w-full rounded-xl border border-sem-border bg-sem-surface px-3 py-2 text-sm text-sem-fg"
                                            :disabled="reticulumInstanceSaving"
                                            @change="onInstanceNameChange"
                                        />
                                        <span class="text-xs text-sem-fg-muted">{{
                                            $t("app.instance_name_description")
                                        }}</span>
                                    </label>
                                </div>

                                <div class="rounded-xl border border-sem-border bg-sem-surface-muted/40 p-3 space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.rpc_config") }}
                                    </div>
                                    <p class="text-xs text-sem-fg-muted">
                                        {{ $t("app.rpc_config_description") }}
                                    </p>
                                    <p
                                        v-if="reticulumInstance.is_connected_to_shared_instance"
                                        class="text-xs text-sem-warning"
                                    >
                                        {{ $t("app.connected_to_shared_instance") }}
                                    </p>
                                    <div
                                        class="relative rounded-lg border border-sem-border/70 bg-white/60 dark:bg-sem-surface"
                                    >
                                        <pre
                                            class="text-xs font-mono whitespace-pre-wrap break-all text-sem-fg p-2 pr-12"
                                            >{{ displayedRpcConfigSnippet }}</pre>
                                        <button
                                            v-if="reticulumInstance.rpc_config_snippet"
                                            type="button"
                                            class="absolute top-1.5 right-1.5 inline-flex items-center justify-center rounded-lg p-1.5 text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted"
                                            :aria-label="
                                                rpcKeyVisible ? $t('app.rpc_key_hide') : $t('app.rpc_key_show')
                                            "
                                            :title="rpcKeyVisible ? $t('app.rpc_key_hide') : $t('app.rpc_key_show')"
                                            @click="rpcKeyVisible = !rpcKeyVisible"
                                        >
                                            <MaterialDesignIcon
                                                :icon-name="rpcKeyVisible ? 'eye-off-outline' : 'eye-outline'"
                                                class="w-4 h-4"
                                            />
                                        </button>
                                    </div>
                                    <button
                                        type="button"
                                        class="inline-flex items-center gap-2 rounded-xl bg-sem-action-primary hover:bg-sem-action-primary-hover disabled:opacity-50 text-sem-action-primary-text text-sm font-semibold px-3 py-2"
                                        :disabled="!reticulumInstance.rpc_config_snippet"
                                        @click="copyRpcConfigSnippet"
                                    >
                                        <MaterialDesignIcon icon-name="content-copy" class="w-4 h-4" />
                                        {{ $t("app.copy_rpc_config") }}
                                    </button>
                                </div>
                            </div>
                        </section>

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
                                        <span class="setting-toggle__title">{{
                                            $t("app.show_community_interfaces")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.community_interfaces_description")
                                        }}</span>
                                    </span>
                                </label>
                            </div>
                        </section>

                        <BlockedSettingsSection :visible="showSection('blocked')" />

                        <SettingsSectionBlock
                            v-show="showSection('privacyData')"
                            :eyebrow="$t('app.privacy_eyebrow')"
                            :title="$t('app.privacy_data_title')"
                            :description="$t('app.privacy_data_description')"
                            body-class="space-y-4"
                        >
                            <div class="space-y-3">
                                <div class="text-[11px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                                    {{ $t("app.privacy_subsection_device") }}
                                </div>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="local-message-auto-delete"
                                        v-model="config.local_message_auto_delete_enabled"
                                        @update:model-value="onLocalMessageAutoDeleteEnabledChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.local_message_auto_delete_title")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.local_message_auto_delete_description")
                                        }}</span>
                                    </span>
                                </label>
                                <div
                                    v-if="config.local_message_auto_delete_enabled"
                                    class="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-0 sm:pl-1"
                                >
                                    <div class="space-y-1">
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.local_message_auto_delete_age") }}
                                        </div>
                                        <div class="flex flex-wrap items-center gap-2">
                                            <input
                                                v-model.number="config.local_message_auto_delete_value"
                                                type="number"
                                                min="1"
                                                :max="config.local_message_auto_delete_unit === 'months' ? 120 : 10000"
                                                class="input-field w-24"
                                                :aria-label="$t('app.local_message_auto_delete_age')"
                                                @input="onLocalMessageAutoDeleteParamsChange"
                                            />
                                            <select
                                                v-model="config.local_message_auto_delete_unit"
                                                class="input-field min-w-[7rem]"
                                                :aria-label="$t('app.local_message_auto_delete_unit_aria')"
                                                @change="onLocalMessageAutoDeleteParamsChange"
                                            >
                                                <option value="days">
                                                    {{ $t("app.local_message_auto_delete_unit_days") }}
                                                </option>
                                                <option value="months">
                                                    {{ $t("app.local_message_auto_delete_unit_months") }}
                                                </option>
                                            </select>
                                        </div>
                                        <div class="text-xs text-sem-fg-muted">
                                            {{ $t("app.local_message_auto_delete_month_note") }}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="border-t border-sem-border pt-4 space-y-3">
                                <div class="text-[11px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                                    {{ $t("app.privacy_eyebrow") }}
                                </div>
                                <div
                                    v-if="showWindowsScreenSecurity"
                                    class="p-4 rounded-2xl border border-sem-warning dark:border-sem-warning bg-sem-warning/15 dark:bg-sem-warning/15 space-y-3"
                                >
                                    <div
                                        class="text-xs font-semibold uppercase tracking-wider text-sem-warning dark:text-sem-warning"
                                    >
                                        {{ $t("app.screen_security_drm_eyebrow") }}
                                    </div>
                                    <label class="setting-toggle">
                                        <Toggle
                                            id="screen-security-enabled"
                                            v-model="screenSecurityEnabled"
                                            :disabled="screenSecuritySaving"
                                            @update:model-value="onScreenSecurityChange"
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{
                                                $t("app.screen_security_enabled")
                                            }}</span>
                                            <span class="setting-toggle__description">{{
                                                $t("app.screen_security_description")
                                            }}</span>
                                        </span>
                                    </label>
                                    <p class="text-xs text-amber-900/80 dark:text-amber-100/80">
                                        {{ $t("app.screen_security_drm_note") }}
                                    </p>
                                </div>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="privacy-mode-enabled"
                                        v-model="config.privacy_mode_enabled"
                                        @update:model-value="onPrivacyModeChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.privacy_mode_enabled") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.privacy_mode_description")
                                        }}</span>
                                    </span>
                                </label>

                                <label class="setting-toggle">
                                    <Toggle
                                        id="multi-session-warning-enabled"
                                        v-model="config.multi_session_warning_enabled"
                                        @update:model-value="onMultiSessionWarningChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.multi_session_warning_enabled")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.multi_session_warning_description")
                                        }}</span>
                                    </span>
                                </label>

                                <label class="setting-toggle">
                                    <Toggle
                                        id="obfuscate-hops"
                                        v-model="reticulumInstance.local_hops_delta"
                                        :disabled="reticulumInstanceSaving"
                                        @update:model-value="onLocalHopsDeltaChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.obfuscate_hops") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.obfuscate_hops_description")
                                        }}</span>
                                    </span>
                                </label>

                                <div class="border-t border-sem-border pt-4 space-y-4">
                                    <div class="text-[11px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                                        {{ $t("app.rns_tuning_subsection") }}
                                    </div>
                                    <p class="text-xs text-sem-fg-muted">
                                        {{ $t("app.rns_tuning_description") }}
                                    </p>

                                    <label class="setting-toggle">
                                        <Toggle
                                            id="rns-filter-required-only"
                                            :model-value="!!reticulumInstance.tuning.filter.required_only"
                                            :disabled="reticulumInstanceSaving"
                                            @update:model-value="onTuningChange('filter', 'required_only', $event)"
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{
                                                $t("app.rns_filter_required_only")
                                            }}</span>
                                            <span class="setting-toggle__description">{{
                                                $t("app.rns_filter_required_only_description")
                                            }}</span>
                                        </span>
                                    </label>

                                    <div class="space-y-1">
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.rns_filter_hop_limiter") }}
                                        </div>
                                        <input
                                            type="number"
                                            min="0"
                                            max="128"
                                            step="1"
                                            class="input-field"
                                            :disabled="reticulumInstanceSaving"
                                            :value="reticulumInstance.tuning.filter.hop_limiter ?? ''"
                                            :placeholder="String(reticulumInstance.tuning.filter.hop_limiter ?? '')"
                                            @change="onTuningChange('filter', 'hop_limiter', $event.target.value)"
                                        />
                                        <div class="text-xs text-sem-fg-muted">
                                            {{ $t("app.rns_filter_hop_limiter_description") }}
                                        </div>
                                    </div>

                                    <label class="setting-toggle">
                                        <Toggle
                                            id="rns-stamp-destinations"
                                            :model-value="!!reticulumInstance.tuning.stamps.stamp_destinations"
                                            :disabled="reticulumInstanceSaving"
                                            @update:model-value="onTuningChange('stamps', 'stamp_destinations', $event)"
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{
                                                $t("app.rns_stamp_destinations")
                                            }}</span>
                                            <span class="setting-toggle__description">{{
                                                $t("app.rns_stamp_destinations_description")
                                            }}</span>
                                        </span>
                                    </label>

                                    <label class="setting-toggle">
                                        <Toggle
                                            id="rns-stamp-prs"
                                            :model-value="!!reticulumInstance.tuning.stamps.stamp_prs"
                                            :disabled="reticulumInstanceSaving"
                                            @update:model-value="onTuningChange('stamps', 'stamp_prs', $event)"
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{ $t("app.rns_stamp_prs") }}</span>
                                            <span class="setting-toggle__description">{{
                                                $t("app.rns_stamp_prs_description")
                                            }}</span>
                                        </span>
                                    </label>

                                    <label class="setting-toggle">
                                        <Toggle
                                            id="rns-always-stamp-lrs"
                                            :model-value="!!reticulumInstance.tuning.stamps.always_stamp_lrs"
                                            :disabled="reticulumInstanceSaving"
                                            @update:model-value="onTuningChange('stamps', 'always_stamp_lrs', $event)"
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{
                                                $t("app.rns_always_stamp_lrs")
                                            }}</span>
                                            <span class="setting-toggle__description">{{
                                                $t("app.rns_always_stamp_lrs_description")
                                            }}</span>
                                        </span>
                                    </label>

                                    <label class="setting-toggle">
                                        <Toggle
                                            id="rns-enforce-stamps"
                                            :model-value="!!reticulumInstance.tuning.stamps.enforce_stamps"
                                            :disabled="reticulumInstanceSaving"
                                            @update:model-value="onTuningChange('stamps', 'enforce_stamps', $event)"
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{
                                                $t("app.rns_enforce_stamps")
                                            }}</span>
                                            <span class="setting-toggle__description">{{
                                                $t("app.rns_enforce_stamps_description")
                                            }}</span>
                                        </span>
                                    </label>

                                    <div class="grid grid-cols-2 gap-2">
                                        <div
                                            v-for="field in [
                                                'destination_cost',
                                                'destination_value',
                                                'pr_cost',
                                                'pr_value',
                                                'lr_cost',
                                                'lr_stamp_timeout',
                                                'pr_stamp_timeout',
                                                'max_workers',
                                                'worker_niceness',
                                            ]"
                                            :key="field"
                                            class="space-y-1"
                                        >
                                            <div class="text-xs font-medium text-sem-fg">{{ field }}</div>
                                            <input
                                                type="number"
                                                step="any"
                                                min="0"
                                                class="input-field"
                                                :disabled="reticulumInstanceSaving"
                                                :value="reticulumInstance.tuning.stamps[field] ?? ''"
                                                @change="onTuningChange('stamps', field, $event.target.value)"
                                            />
                                        </div>
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("app.rns_stamp_costs_description") }}
                                    </div>

                                    <div class="space-y-1 border-t border-sem-border pt-3">
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.rns_identity_stamp_value") }}
                                        </div>
                                        <input
                                            v-model.number="config.rns_identity_stamp_value"
                                            type="number"
                                            min="0"
                                            step="any"
                                            placeholder="0"
                                            class="input-field"
                                            @change="
                                                updateConfig(
                                                    {
                                                        rns_identity_stamp_value: config.rns_identity_stamp_value,
                                                    },
                                                    'rns_identity_stamp_value'
                                                )
                                            "
                                        />
                                        <div class="text-xs text-sem-fg-muted">
                                            {{ $t("app.rns_identity_stamp_value_description") }}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div class="border-t border-sem-border pt-4 space-y-4">
                                <div class="text-[11px] font-semibold uppercase tracking-wider text-sem-fg-muted">
                                    {{ $t("app.privacy_subsection_telemetry") }}
                                </div>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="telemetry-enabled"
                                        v-model="config.telemetry_enabled"
                                        @update:model-value="
                                            updateConfig(
                                                { telemetry_enabled: config.telemetry_enabled },
                                                'telemetry_enabled'
                                            )
                                        "
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.telemetry_enabled") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.telemetry_description")
                                        }}</span>
                                    </span>
                                </label>
                                <div v-if="config.telemetry_enabled" class="space-y-4">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.telemetry_trusted_peers") }}
                                    </div>
                                    <div
                                        v-if="trustedTelemetryPeers.length === 0"
                                        class="text-xs text-sem-fg-muted italic"
                                    >
                                        {{ $t("app.telemetry_no_trusted_peers") }}
                                    </div>
                                    <div v-else class="space-y-2">
                                        <div
                                            v-for="peer in trustedTelemetryPeers"
                                            :key="peer.id"
                                            class="flex items-center justify-between p-2 rounded-xl bg-sem-surface-muted border border-sem-border"
                                        >
                                            <div class="flex items-center gap-3">
                                                <div
                                                    class="size-8 rounded-full bg-sem-surface-muted text-sem-accent flex items-center justify-center"
                                                >
                                                    <MaterialDesignIcon icon-name="account" class="size-5" />
                                                </div>
                                                <div class="min-w-0">
                                                    <div class="text-sm font-bold text-sem-fg truncate">
                                                        {{ peer.name }}
                                                    </div>
                                                    <div class="text-[10px] text-sem-fg-muted font-mono truncate">
                                                        {{ peer.remote_identity_hash }}
                                                    </div>
                                                </div>
                                            </div>
                                            <button
                                                class="p-2 text-sem-fg-muted hover:text-sem-danger transition-colors"
                                                :title="$t('app.telemetry_revoke_trust')"
                                                @click="revokeTelemetryTrust(peer)"
                                            >
                                                <MaterialDesignIcon icon-name="shield-off-outline" class="size-5" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </SettingsSectionBlock>

                        <!-- Authentication -->
                        <section v-show="showSection('auth')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">Security</div>
                                    <h2>Authentication</h2>
                                    <p>Require a password to access the web interface.</p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-3">
                                <label class="setting-toggle">
                                    <Toggle
                                        id="auth-enabled"
                                        v-model="config.auth_enabled"
                                        @update:model-value="onAuthEnabledChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">Enable Authentication</span>
                                        <span class="setting-toggle__description"
                                            >Protect your instance with a password.</span
                                        >
                                    </span>
                                </label>
                                <div v-if="config.auth_enabled" class="info-callout">
                                    <p class="text-sm">
                                        Authentication is currently enabled. You will be asked for your password when
                                        accessing the web interface.
                                    </p>
                                </div>

                                <div class="space-y-3 border-t border-sem-border pt-4">
                                    <div>
                                        <div class="text-sm font-medium text-sem-fg">
                                            {{ $t("app.oidc_title") }}
                                        </div>
                                        <p class="text-xs text-sem-fg-muted mt-1">
                                            {{ $t("app.oidc_description") }}
                                        </p>
                                    </div>
                                    <label class="setting-toggle">
                                        <Toggle
                                            id="oidc-enabled"
                                            v-model="config.oidc_enabled"
                                            :disabled="!!config.oidc_env_managed"
                                            @update:model-value="onOidcEnabledChange"
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{ $t("app.oidc_enable") }}</span>
                                            <span class="setting-toggle__description">{{
                                                $t("app.oidc_enable_description")
                                            }}</span>
                                        </span>
                                    </label>
                                    <div v-if="config.oidc_env_managed" class="info-callout">
                                        <p class="text-sm">{{ $t("app.oidc_env_managed") }}</p>
                                    </div>
                                    <template v-if="config.oidc_enabled">
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.oidc_issuer_url") }}
                                            </div>
                                            <input
                                                v-model="config.oidc_issuer_url"
                                                type="text"
                                                class="input-field font-mono text-xs"
                                                :disabled="!!config.oidc_env_managed"
                                                :placeholder="$t('app.oidc_issuer_placeholder')"
                                                @input="onOidcConfigChange"
                                            />
                                        </div>
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.oidc_client_id") }}
                                            </div>
                                            <input
                                                v-model="config.oidc_client_id"
                                                type="text"
                                                class="input-field font-mono text-xs"
                                                :disabled="!!config.oidc_env_managed"
                                                @input="onOidcConfigChange"
                                            />
                                        </div>
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.oidc_client_secret") }}
                                            </div>
                                            <div class="flex gap-2">
                                                <input
                                                    v-model="oidcClientSecret"
                                                    type="password"
                                                    class="input-field font-mono text-xs flex-1"
                                                    :disabled="!!config.oidc_env_managed"
                                                    :placeholder="
                                                        config.oidc_client_secret_set
                                                            ? $t('app.oidc_client_secret_configured')
                                                            : ''
                                                    "
                                                    autocomplete="new-password"
                                                    @input="onOidcSecretChange"
                                                />
                                                <button
                                                    v-if="config.oidc_client_secret_set && !config.oidc_env_managed"
                                                    type="button"
                                                    class="px-2 py-1 text-xs rounded border border-sem-danger dark:border-sem-danger text-sem-danger hover:bg-sem-danger/15 dark:hover:bg-sem-danger/15"
                                                    @click="clearOidcSecret"
                                                >
                                                    {{ $t("app.oidc_client_secret_clear") }}
                                                </button>
                                            </div>
                                        </div>
                                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                            <div class="space-y-2">
                                                <div class="text-sm font-medium text-sem-fg">
                                                    {{ $t("app.oidc_display_name_label") }}
                                                </div>
                                                <input
                                                    v-model="config.oidc_display_name"
                                                    type="text"
                                                    class="input-field text-xs"
                                                    :disabled="!!config.oidc_env_managed"
                                                    placeholder="SSO"
                                                    @input="onOidcConfigChange"
                                                />
                                            </div>
                                            <div class="space-y-2">
                                                <div class="text-sm font-medium text-sem-fg">
                                                    {{ $t("app.oidc_scopes") }}
                                                </div>
                                                <input
                                                    v-model="config.oidc_scopes"
                                                    type="text"
                                                    class="input-field font-mono text-xs"
                                                    :disabled="!!config.oidc_env_managed"
                                                    placeholder="openid profile email"
                                                    @input="onOidcConfigChange"
                                                />
                                            </div>
                                        </div>
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.oidc_redirect_uri") }}
                                            </div>
                                            <input
                                                :value="oidcRedirectUri"
                                                type="text"
                                                readonly
                                                class="input-field font-mono text-xs opacity-70"
                                            />
                                            <div class="text-xs text-sem-fg-muted">
                                                {{ $t("app.oidc_redirect_hint") }}
                                            </div>
                                        </div>
                                        <div class="text-xs text-sem-fg-muted">
                                            {{
                                                config.oidc_ready
                                                    ? $t("app.oidc_status_ready")
                                                    : $t("app.oidc_status_incomplete")
                                            }}
                                        </div>
                                    </template>
                                </div>
                            </div>
                        </section>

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
                                            {{ serverSecurity.listen_host || "-" }}:{{
                                                serverSecurity.listen_port ?? "-"
                                            }}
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
                                <div
                                    v-if="serverSecurity.landlock_requested !== undefined"
                                    class="text-xs text-sem-fg-muted"
                                >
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
                                <div
                                    v-if="serverSecurity.appcontainer_requested !== undefined"
                                    class="text-xs text-sem-fg-muted"
                                >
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
                                <div
                                    v-if="serverSecurity.seccomp_requested !== undefined"
                                    class="text-xs text-sem-fg-muted"
                                >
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
                                                :icon-name="
                                                    serverSecurity.auth_enabled ? 'check-circle' : 'alert-circle'
                                                "
                                                class="size-4 mt-0.5 shrink-0"
                                                :class="
                                                    serverSecurity.auth_enabled
                                                        ? 'text-sem-success'
                                                        : 'text-sem-warning'
                                                "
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
                                    <div class="text-xs text-sem-fg-muted">
                                        The base URL for your preferred Gitea instance.
                                    </div>
                                </div>
                            </div>
                        </section>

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

                        <NotificationSoundSettings
                            v-show="showSection('notificationSounds')"
                            :config="config"
                            :show-section="showSection('notificationSounds')"
                            :update-config="updateConfig"
                        />

                        <!-- Messages (LXMF delivery, retries, inbound stamps) -->
                        <section v-show="showSection('messages')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">{{ $t("app.lxmf_settings_eyebrow") }}</div>
                                    <h2>{{ $t("app.messages") }}</h2>
                                    <p>{{ $t("app.messages_description") }}</p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-3">
                                <label class="setting-toggle">
                                    <Toggle
                                        id="delivery-helptips-enabled"
                                        v-model="config.delivery_helptips_enabled"
                                        @update:model-value="onDeliveryHelptipsEnabledChangeWrapper"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.delivery_helptips_enabled")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.delivery_helptips_enabled_description")
                                        }}</span>
                                    </span>
                                </label>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="auto-resend-failed"
                                        v-model="config.auto_resend_failed_messages_when_announce_received"
                                        @update:model-value="
                                            onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper
                                        "
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.auto_resend_title") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.auto_resend_description")
                                        }}</span>
                                    </span>
                                </label>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="allow-retries-attachments"
                                        v-model="config.allow_auto_resending_failed_messages_with_attachments"
                                        @update:model-value="
                                            onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper
                                        "
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.retry_attachments_title")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.retry_attachments_description")
                                        }}</span>
                                    </span>
                                </label>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="auto-fallback-propagation"
                                        v-model="config.auto_send_failed_messages_to_propagation_node"
                                        @update:model-value="onAutoSendFailedMessagesToPropagationNodeChangeWrapper"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.auto_fallback_title") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.auto_fallback_description")
                                        }}</span>
                                    </span>
                                </label>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="inbound-stamps-required"
                                        :model-value="inboundStampsEnabled"
                                        @update:model-value="onInboundStampsEnabledChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.inbound_stamps_required_title")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.inbound_stamps_required_description")
                                        }}</span>
                                    </span>
                                </label>
                                <div v-show="inboundStampsEnabled" class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.inbound_stamp_cost") }}
                                    </div>
                                    <input
                                        v-model.number="config.lxmf_inbound_stamp_cost"
                                        type="number"
                                        min="1"
                                        max="254"
                                        placeholder="8"
                                        class="input-field"
                                        @input="onLxmfInboundStampCostChange"
                                    />
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("app.inbound_stamp_description") }}
                                    </div>
                                </div>
                                <hr class="border-sem-border dark:border-sem-border" />
                                <div>
                                    <div class="text-sm font-medium text-sem-fg mb-1">
                                        {{ $t("app.flood_protection") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted mb-3">
                                        {{ $t("app.flood_protection_description") }}
                                    </div>
                                    <label class="setting-toggle">
                                        <Toggle
                                            id="lxmf-flood-protection"
                                            v-model="config.lxmf_flood_protection_enabled"
                                            @update:model-value="onLxmfFloodProtectionEnabledChange"
                                        />
                                        <span class="setting-toggle__label">
                                            <span class="setting-toggle__title">{{
                                                $t("app.flood_protection_enabled")
                                            }}</span>
                                        </span>
                                    </label>
                                    <div v-show="config.lxmf_flood_protection_enabled" class="space-y-3 mt-2">
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.flood_threshold") }}
                                            </div>
                                            <input
                                                v-model.number="config.lxmf_flood_threshold_per_minute"
                                                type="number"
                                                min="1"
                                                max="1000"
                                                placeholder="30"
                                                class="input-field"
                                                @input="onLxmfFloodThresholdChange"
                                            />
                                        </div>
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.flood_max_stamp_cost") }}
                                            </div>
                                            <input
                                                v-model.number="config.lxmf_flood_max_stamp_cost"
                                                type="number"
                                                min="1"
                                                max="254"
                                                placeholder="24"
                                                class="input-field"
                                                @input="onLxmfFloodMaxStampCostChange"
                                            />
                                        </div>
                                        <div class="space-y-2">
                                            <div class="text-sm font-medium text-sem-fg">
                                                {{ $t("app.flood_cooldown") }}
                                            </div>
                                            <input
                                                v-model.number="config.lxmf_flood_cooldown_seconds"
                                                type="number"
                                                min="30"
                                                max="3600"
                                                placeholder="300"
                                                class="input-field"
                                                @input="onLxmfFloodCooldownChange"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <!-- Propagation nodes -->
                        <section v-show="showSection('propagation')" class="settings-section break-inside-avoid">
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">LXMF</div>
                                    <h2>{{ $t("app.propagation_nodes") }}</h2>
                                    <p>{{ $t("app.propagation_nodes_description") }}</p>
                                </div>
                                <RouterLink :to="{ name: 'propagation-nodes' }" class="primary-chip">
                                    {{ $t("app.browse_nodes") }}
                                </RouterLink>
                            </header>
                            <div class="settings-section__body space-y-5">
                                <div class="info-callout">
                                    <ul class="list-disc list-inside space-y-1 text-sm">
                                        <li>{{ $t("app.nodes_info_1") }}</li>
                                        <li>{{ $t("app.nodes_info_2") }}</li>
                                        <li>{{ $t("app.nodes_info_3") }}</li>
                                    </ul>
                                </div>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="local-propagation-node"
                                        v-model="config.lxmf_local_propagation_node_enabled"
                                        @update:model-value="onLxmfLocalPropagationNodeEnabledChangeWrapper"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.run_local_node") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.run_local_node_description")
                                        }}</span>
                                        <span class="setting-toggle__hint monospace-field">{{
                                            config.lxmf_local_propagation_node_address_hash || "-"
                                        }}</span>
                                    </span>
                                </label>
                                <label class="setting-toggle">
                                    <Toggle
                                        id="auto-select-propagation-node"
                                        v-model="config.lxmf_preferred_propagation_node_auto_select"
                                        @update:model-value="onLxmfPreferredPropagationNodeAutoSelectChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{ $t("app.auto_select_node") }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.auto_select_node_description")
                                        }}</span>
                                        <span
                                            v-if="config.lxmf_preferred_propagation_node_auto_select"
                                            class="setting-toggle__hint block mt-1 text-xs text-sem-fg-muted"
                                        >
                                            <template v-if="config.lxmf_preferred_propagation_node_destination_hash">
                                                <span class="block">{{ $t("app.auto_select_using_label") }}</span>
                                                <span class="monospace-field break-all block mt-0.5">{{
                                                    config.lxmf_preferred_propagation_node_destination_hash
                                                }}</span>
                                            </template>
                                            <template v-else>
                                                {{ $t("app.auto_select_pending") }}
                                            </template>
                                        </span>
                                    </span>
                                </label>
                                <div class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.preferred_propagation_node") }}
                                    </div>
                                    <div class="flex flex-col sm:flex-row gap-2">
                                        <input
                                            v-model="config.lxmf_preferred_propagation_node_destination_hash"
                                            type="text"
                                            spellcheck="false"
                                            autocomplete="off"
                                            :placeholder="$t('app.preferred_node_placeholder')"
                                            class="input-field monospace-field flex-1 min-w-0"
                                            @input="onLxmfPreferredPropagationNodeDestinationHashChange"
                                            @keydown.enter.prevent="savePreferredPropagationNodeHash(true)"
                                            @paste="onPreferredPropagationNodePaste"
                                        />
                                        <button
                                            type="button"
                                            class="secondary-chip shrink-0"
                                            @click="pastePreferredPropagationNodeHash"
                                        >
                                            {{ $t("tools.propagation_nodes.paste_hash") }}
                                        </button>
                                        <button
                                            type="button"
                                            class="primary-chip shrink-0"
                                            @click="savePreferredPropagationNodeHash(true)"
                                        >
                                            {{ $t("tools.propagation_nodes.set_preferred") }}
                                        </button>
                                        <button
                                            v-if="config.lxmf_preferred_propagation_node_destination_hash"
                                            type="button"
                                            class="secondary-chip shrink-0"
                                            @click="clearPreferredPropagationNodeHash"
                                        >
                                            {{ $t("tools.propagation_nodes.clear_preferred") }}
                                        </button>
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("app.fallback_node_description") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("tools.propagation_nodes.manual_hint") }}
                                    </div>
                                </div>
                                <div class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.auto_sync_interval") }}
                                    </div>
                                    <select
                                        v-model="config.lxmf_preferred_propagation_node_auto_sync_interval_seconds"
                                        class="input-field"
                                        @change="onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange"
                                    >
                                        <option value="0">{{ $t("app.disabled") }}</option>
                                        <option value="900">Every 15 Minutes</option>
                                        <option value="1800">Every 30 Minutes</option>
                                        <option value="3600">Every 1 Hour</option>
                                        <option value="10800">Every 3 Hours</option>
                                        <option value="21600">Every 6 Hours</option>
                                        <option value="43200">Every 12 Hours</option>
                                        <option value="86400">Every 24 Hours</option>
                                    </select>
                                    <div class="text-xs text-sem-fg-muted">
                                        <span v-if="config.lxmf_preferred_propagation_node_last_synced_at">{{
                                            $t("app.last_synced", {
                                                time: formatSecondsAgoForI18n(
                                                    config.lxmf_preferred_propagation_node_last_synced_at
                                                ),
                                            })
                                        }}</span>
                                        <span v-else>{{ $t("app.last_synced_never") }}</span>
                                    </div>
                                </div>
                                <div class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.incoming_message_size") }}
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("app.incoming_message_size_description") }}
                                    </div>
                                    <select
                                        v-model="lxmfIncomingDeliveryPreset"
                                        class="input-field"
                                        @change="onLxmfIncomingDeliveryPresetChange"
                                    >
                                        <option value="1mb">{{ $t("app.incoming_message_size_1mb") }}</option>
                                        <option value="10mb">{{ $t("app.incoming_message_size_10mb") }}</option>
                                        <option value="25mb">{{ $t("app.incoming_message_size_25mb") }}</option>
                                        <option value="50mb">{{ $t("app.incoming_message_size_50mb") }}</option>
                                        <option value="1gb">{{ $t("app.incoming_message_size_1gb") }}</option>
                                        <option value="custom">{{ $t("app.incoming_message_size_custom") }}</option>
                                    </select>
                                    <div
                                        v-if="lxmfIncomingDeliveryPreset === 'custom'"
                                        class="flex flex-wrap items-center gap-2"
                                    >
                                        <input
                                            v-model.number="lxmfIncomingDeliveryCustomAmount"
                                            type="number"
                                            min="0.001"
                                            step="any"
                                            class="input-field max-w-40"
                                            @input="onLxmfIncomingDeliveryCustomChange"
                                        />
                                        <select
                                            v-model="lxmfIncomingDeliveryCustomUnit"
                                            class="input-field max-w-32"
                                            @change="onLxmfIncomingDeliveryCustomChange"
                                        >
                                            <option value="mb">{{ $t("app.incoming_message_size_unit_mb") }}</option>
                                            <option value="gb">{{ $t("app.incoming_message_size_unit_gb") }}</option>
                                        </select>
                                    </div>
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ formatByteSize(config.lxmf_delivery_transfer_limit_in_bytes) }}
                                    </div>
                                </div>
                                <div class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">Propagation transfer limit (MB)</div>
                                    <input
                                        v-model.number="lxmfPropagationTransferLimitInputMb"
                                        type="number"
                                        min="0.001"
                                        step="0.01"
                                        class="input-field"
                                        @input="onLxmfPropagationTransferLimitChange"
                                    />
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ formatByteSize(config.lxmf_propagation_transfer_limit_in_bytes) }}
                                    </div>
                                </div>
                                <div class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">Propagation sync limit (MB)</div>
                                    <input
                                        v-model.number="lxmfPropagationSyncLimitInputMb"
                                        type="number"
                                        min="0.001"
                                        step="0.01"
                                        class="input-field"
                                        @input="onLxmfPropagationSyncLimitChange"
                                    />
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ formatByteSize(config.lxmf_propagation_sync_limit_in_bytes) }}
                                    </div>
                                </div>
                                <div v-if="config.lxmf_local_propagation_node_enabled" class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.propagation_stamp_cost") }}
                                    </div>
                                    <input
                                        v-model.number="config.lxmf_propagation_node_stamp_cost"
                                        type="number"
                                        min="13"
                                        max="254"
                                        placeholder="16"
                                        class="input-field"
                                        @input="onLxmfPropagationNodeStampCostChange"
                                    />
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("app.propagation_stamp_description") }}
                                    </div>
                                </div>
                                <label v-if="config.lxmf_local_propagation_node_enabled" class="setting-toggle">
                                    <Toggle
                                        id="propagation-sequential-validation"
                                        v-model="config.lxmf_propagation_sequential_validation"
                                        @update:model-value="onLxmfPropagationSequentialValidationChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.propagation_sequential_validation")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.propagation_sequential_validation_description")
                                        }}</span>
                                    </span>
                                </label>
                                <label v-if="config.lxmf_local_propagation_node_enabled" class="setting-toggle">
                                    <Toggle
                                        id="propagation-static-peers-bypass-sequential"
                                        v-model="config.lxmf_propagation_static_peers_bypass_sequential"
                                        @update:model-value="onLxmfPropagationStaticPeersBypassChange"
                                    />
                                    <span class="setting-toggle__label">
                                        <span class="setting-toggle__title">{{
                                            $t("app.propagation_static_peers_bypass_sequential")
                                        }}</span>
                                        <span class="setting-toggle__description">{{
                                            $t("app.propagation_static_peers_bypass_sequential_description")
                                        }}</span>
                                    </span>
                                </label>
                                <div v-if="config.lxmf_local_propagation_node_enabled" class="space-y-2">
                                    <div class="text-sm font-medium text-sem-fg">
                                        {{ $t("app.propagation_max_inbound_syncs") }}
                                    </div>
                                    <input
                                        v-model.number="config.lxmf_propagation_max_inbound_syncs"
                                        type="number"
                                        min="1"
                                        max="64"
                                        placeholder="3"
                                        class="input-field"
                                        @input="onLxmfPropagationMaxInboundSyncsChange"
                                    />
                                    <div class="text-xs text-sem-fg-muted">
                                        {{ $t("app.propagation_max_inbound_syncs_description") }}
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section
                            v-show="showSection('reticulumStack')"
                            data-settings-section="reticulumStack"
                            class="settings-section break-inside-avoid"
                        >
                            <header class="settings-section__header">
                                <div>
                                    <div class="settings-section__eyebrow">{{ $t("app.system") }}</div>
                                    <h2>{{ $t("app.reticulum_stack") }}</h2>
                                    <p>{{ $t("app.reticulum_stack_description") }}</p>
                                </div>
                            </header>
                            <div class="settings-section__body space-y-4">
                                <div class="grid grid-cols-1 gap-3">
                                    <button
                                        type="button"
                                        class="btn-maintenance border-sem-info dark:border-sem-info text-sem-info text-sem-info bg-sem-info/15 dark:bg-sem-info/15 hover:bg-sem-info/15 dark:hover:bg-sem-info/15 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:bg-sem-info/15 dark:disabled:hover:bg-sem-info/15"
                                        :disabled="reloadingRns"
                                        @click="reloadRns"
                                    >
                                        <div class="flex flex-col items-start text-left">
                                            <div class="font-bold flex items-center gap-2">
                                                <MaterialDesignIcon icon-name="restart" class="size-4" />
                                                {{ $t("app.reload_rns") }}
                                            </div>
                                        </div>
                                    </button>
                                    <p
                                        v-if="reloadRnsStatusMessage"
                                        class="text-xs"
                                        :class="reloadingRns ? 'text-sem-accent' : 'text-sem-fg-muted'"
                                    >
                                        {{ reloadRnsStatusMessage }}
                                    </p>
                                </div>
                            </div>
                        </section>

                        <!-- Keyboard Shortcuts -->
                        <div v-show="showSection('shortcuts')">
                            <section class="settings-section">
                                <button
                                    type="button"
                                    class="settings-section__header w-full text-left"
                                    :aria-expanded="shortcutsExpanded"
                                    @click="shortcutsExpanded = !shortcutsExpanded"
                                >
                                    <div class="flex items-center gap-3 w-full min-w-0">
                                        <div class="p-2 bg-sem-info/15 text-sem-accent rounded-xl shrink-0">
                                            <MaterialDesignIcon icon-name="keyboard-outline" class="size-6" />
                                        </div>
                                        <div class="min-w-0 flex-1">
                                            <h2>{{ $t("settings.keyboard_shortcuts_title") }}</h2>
                                            <p>{{ $t("settings.keyboard_shortcuts_description") }}</p>
                                        </div>
                                        <MaterialDesignIcon
                                            :icon-name="shortcutsExpanded ? 'chevron-up' : 'chevron-down'"
                                            class="size-6 shrink-0 text-sem-fg-muted"
                                        />
                                    </div>
                                </button>
                                <div v-show="shortcutsExpanded" class="settings-section__body">
                                    <div
                                        class="divide-y divide-sem-border/60 rounded-xl border border-sem-border/60 overflow-hidden"
                                    >
                                        <div
                                            v-for="shortcut in KeyboardShortcuts.getDefaultShortcuts()"
                                            :key="shortcut.action"
                                            class="flex items-center gap-3 px-4 py-3"
                                        >
                                            <div class="flex-1 min-w-0">
                                                <div class="text-sm font-medium text-sem-fg">
                                                    {{ shortcut.description }}
                                                </div>
                                            </div>
                                            <ShortcutRecorder
                                                :model-value="getShortcutKeys(shortcut.action)"
                                                :action="shortcut.action"
                                                @save="(keys) => saveShortcut(shortcut.action, keys)"
                                                @delete="() => deleteShortcut(shortcut.action)"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </section>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <micron-wasm-update-modal v-model="micronWasmUpdateModalOpen" @saved="onMicronWasmOverrideSaved" />
    </div>
</template>

<script setup>
import {
    computed,
    getCurrentInstance,
    nextTick,
    onBeforeUnmount,
    onMounted,
    reactive,
    ref,
    shallowRef,
    watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../../js/stores/authStore";
import { useConfigStore } from "../../js/stores/configStore";
import Utils from "../../js/Utils";
import WebSocketConnection from "../../js/WebSocketConnection";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import { readTextFromClipboard } from "../../js/clipboardUtils.js";
import { importMessagesFromFile } from "../../js/messageImport";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import EmptyState from "../EmptyState.vue";
import Toggle from "../forms/Toggle.vue";
import ManagementIdentityPicker from "../tools/ManagementIdentityPicker.vue";
import ShortcutRecorder from "./ShortcutRecorder.vue";
import SettingsSectionBlock from "./SettingsSectionBlock.vue";
import LanguageSettingsSection from "./sections/LanguageSettingsSection.vue";
import DesktopSettingsSection from "./sections/DesktopSettingsSection.vue";
import StrangerProtectionSettingsSection from "./sections/StrangerProtectionSettingsSection.vue";
import BanishmentSettingsSection from "./sections/BanishmentSettingsSection.vue";
import StickersSettingsSection from "./sections/StickersSettingsSection.vue";
import GifsSettingsSection from "./sections/GifsSettingsSection.vue";
import TelephonySettingsSection from "./sections/TelephonySettingsSection.vue";
import AppearanceSettingsSection from "./sections/AppearanceSettingsSection.vue";
import BatterySettingsSection from "./sections/BatterySettingsSection.vue";
import ExperimentalLiveSettingsSection from "./sections/ExperimentalLiveSettingsSection.vue";
import VisualiserSettingsSection from "./sections/VisualiserSettingsSection.vue";
import BlockedSettingsSection from "./sections/BlockedSettingsSection.vue";
import AndroidSettingsSection from "./sections/AndroidSettingsSection.vue";
import ArchiverSettingsSection from "./sections/ArchiverSettingsSection.vue";
import BandwidthSettingsSection from "./sections/BandwidthSettingsSection.vue";
import SettingsNav from "./SettingsNav.vue";
import KeyboardShortcuts from "../../js/KeyboardShortcuts";
import DesktopUtils from "../../js/DesktopUtils";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import {
    numOrNull,
    sanitizeColorConfigFields as normalizeConfigColors,
    fetchMergedConfig,
    patchServerConfig,
    publishPatchedConfig,
} from "../../js/settings/settingsConfigService";
import { applyAppearanceTheme } from "../../theme/themeEngine.js";
import { getUiI18n, normalizeUiLocaleCode, setLocale } from "../../js/localeLoader.js";
import { applyTransportMode } from "../../js/settings/settingsTransportService";
import * as maintenanceClient from "../../js/settings/settingsMaintenanceClient";
import { useMessageAgePurge } from "../../js/settings/useMessageAgePurge.js";
import { useSelfTest } from "../../js/settings/useSelfTest.js";
import { useBatterySaver } from "../../js/settings/useBatterySaver.js";
import { useReticulumInstance } from "../../js/settings/useReticulumInstance.js";
import {
    loadVisualiserDisplayPrefs,
    normalizeVisualiserViewMode,
    persistVisualiserShowDisabled,
    persistVisualiserShowDiscovered,
    persistVisualiserRenderer,
    persistVisualiserViewMode,
} from "../../js/settings/settingsVisualiserPrefs";
import {
    incomingDeliveryBytesFromCustom,
    incomingDeliveryBytesFromPresetKey,
    syncIncomingDeliveryFieldsFromBytes,
} from "../../js/settings/incomingDeliveryLimit";
import { normalizeRetentionValue } from "../../js/localMessageRetention";
import { matchesSettingSearch, matchesSettingSearchFuzzy, normalizeSearchString } from "../../js/settingsSearchUtils";
import {
    ALL_SETTINGS_SECTIONS,
    DEFAULT_SETTINGS_TAB,
    getSettingsTab,
    isAdvancedSettingsSection,
    normalizeSettingsTabId,
    SETTINGS_TABS,
    settingsSectionBelongsToTab,
    settingsSectionSearchExtras,
    settingsTabHasVisibleSections,
} from "../../js/settings/settingsTabs.js";
import { getAllSettingsSectionKeywords } from "../../js/registries/settingsSectionRegistry";
import { isMicronWasmBundled } from "../../js/MicronWasmLoader.js";
import { isAndroidLocationSupported } from "../../js/androidLocation.js";
import { apiPath, EMITTER_EVENTS, STORAGE_KEYS, WS_EVENTS } from "../../js/constants";
import { getMicronWasmRuntimeOverride } from "../../js/MicronWasmRuntimeOverride.js";
import { getEffectiveMicronWasmReleaseLabel, MICRON_WASM_OVERRIDE_CHANGED_EVENT } from "../../js/micronWasmVersion.js";
import MicronWasmUpdateModal from "./MicronWasmUpdateModal.vue";
import NotificationSoundSettings from "./NotificationSoundSettings.vue";
import PluginsSettingsSection from "./PluginsSettingsSection.vue";
import UpdatesSettingsSection from "./sections/UpdatesSettingsSection.vue";
import {
    loadNomadFavouritesLayout,
    normalizeNomadFavouritesLayout,
    saveNomadFavouritesLayout,
} from "../../js/nomadFavouritesLayoutStore.js";
import { useTranslateUi } from "../../js/localeLoader.js";

const UPDATE_SYSTEM_ROLLOUT = false;

defineOptions({ name: "SettingsPage" });

const instance = getCurrentInstance();
const ownerInstance = instance;
const exposeI18n = shallowRef(null);
function resolveComponentI18n() {
    const inst = getCurrentInstance() ?? ownerInstance;
    return exposeI18n.value ?? inst?.proxy?.$i18n ?? getUiI18n();
}
const injectedRouter = useRouter();
const injectedRoute = useRoute();
function resolveRouter() {
    return instance?.proxy?.$router ?? injectedRouter;
}
function resolveRoute() {
    return instance?.proxy?.$route ?? injectedRoute ?? { query: {}, params: {}, meta: {} };
}
const configStore = useConfigStore();
const t = useTranslateUi();
const settingsSearchInput = ref(null);
const importFile = ref(null);
const importFolderFile = ref(null);
const nomadnetFavouritesImportFile = ref(null);
const shortcutsExpanded = ref(typeof window !== "undefined" ? window.innerWidth >= 1024 : true);
const config = reactive({
    display_name: "",
    identity_hash: "",
    lxmf_address_hash: "",
    theme: "system",
    theme_preset: "default",
    accent_color: null,
    custom_canvas_color: null,
    custom_surface_color: null,
    is_transport_enabled: false,
    auto_resend_failed_messages_when_announce_received: null,
    allow_auto_resending_failed_messages_with_attachments: null,
    auto_send_failed_messages_to_propagation_node: null,
    delivery_helptips_enabled: true,
    show_suggested_community_interfaces: null,
    lxmf_delivery_transfer_limit_in_bytes: 1000 * 1000 * 10,
    lxmf_propagation_transfer_limit_in_bytes: 1000 * 256,
    lxmf_propagation_sync_limit_in_bytes: 1000 * 10240,
    lxmf_local_propagation_node_enabled: null,
    lxmf_propagation_sequential_validation: true,
    lxmf_propagation_static_peers_bypass_sequential: true,
    lxmf_propagation_max_inbound_syncs: 3,
    lxmf_preferred_propagation_node_destination_hash: null,
    lxmf_preferred_propagation_node_auto_select: null,
    archives_max_storage_gb: 1,
    backup_max_count: 5,
    block_attachments_from_strangers: true,
    block_all_from_strangers: false,
    show_unknown_contact_banner: true,
    warn_on_stranger_links: true,
    banished_effect_enabled: true,
    banished_text: "BANISHED",
    banished_color: "#dc2626",
    blackhole_integration_enabled: true,
    announce_store_lxmf_delivery: true,
    announce_store_lxst_telephony: true,
    announce_store_nomadnetwork_node: true,
    announce_store_lxmf_propagation: true,
    announce_store_map_data: false,
    announce_max_stored_lxmf_delivery: 1000,
    announce_max_stored_nomadnetwork_node: 1000,
    announce_max_stored_lxmf_propagation: 1000,
    announce_max_stored_map_data: 1000,
    announce_fetch_limit_lxmf_delivery: 500,
    announce_fetch_limit_nomadnetwork_node: 500,
    announce_fetch_limit_lxmf_propagation: 500,
    announce_fetch_limit_map_data: 500,
    announce_search_max_fetch: 2000,
    discovered_interfaces_max_return: 500,
    message_font_size: 14,
    messages_sidebar_position: "left",
    messages_multi_pane_enabled: true,
    nomad_tabs_enabled: true,
    nomad_private_tabs_enabled: true,
    nomad_history_enabled: true,
    rrc_enabled: true,
    rrc_unread_badges_enabled: true,
    message_icon_size: 28,
    ui_transparency: 0,
    ui_glass_enabled: true,
    live_transport_mode: "auto",
    webtransport_sidecar_enabled: false,
    message_outbound_bubble_color: "#4f46e5",
    message_inbound_bubble_color: null,
    message_failed_bubble_color: "#ef4444",
    message_waiting_bubble_color: "#e5e7eb",
    telephone_tone_generator_enabled: true,
    telephone_tone_generator_volume: 50,
    location_source: "disabled",
    location_manual_lat: "0.0",
    location_manual_lon: "0.0",
    location_manual_alt: "0.0",
    map_default_lat: "0.0",
    map_default_lon: "0.0",
    map_default_zoom: 2,
    map_tile_server_url: "https://s3.quad4.io/pmtiles/planet.pmtiles",
    map_nominatim_api_url: "https://geocoder.quad4.io",
    map_offline_enabled: true,
    map_tile_cache_enabled: true,
    map_coordinate_format: "wgs84",
    map_overlay_max_bytes: 8 * 1024 * 1024,
    map_overlay_max_features: 50000,
    map_overlay_max_kmz_uncompressed_bytes: 16 * 1024 * 1024,
    map_overlay_max_sources: 64,
    map_overlay_max_concurrent_jobs: 2,
    map_overlay_path_timeout_seconds: 30,
    map_overlay_transfer_timeout_seconds: 120,
    map_overlay_job_timeout_seconds: 300,
    map_overlay_max_retries: 3,
    map_overlay_retry_delay_seconds: 2,
    telemetry_enabled: false,
    limited_bandwidth_enabled: false,
    gitea_base_url: "",
    csp_extra_connect_src: "",
    csp_extra_img_src: "",
    csp_extra_frame_src: "",
    csp_extra_script_src: "",
    csp_extra_style_src: "",
    nomad_render_markdown_enabled: true,
    nomad_render_html_enabled: true,
    nomad_render_plaintext_enabled: true,
    nomad_micron_wasm_enabled: true,
    nomad_micron_default_engine: "js",
    nomad_default_page_path: "/page/index.mu",
    local_message_auto_delete_enabled: false,
    local_message_auto_delete_value: 30,
    local_message_auto_delete_unit: "days",
    privacy_mode_enabled: false,
    multi_session_warning_enabled: true,
    translation_models_url: "https://s3.quad4.io/firefox-models",
});
const serverSecurity = reactive({
    listen_host: null,
    listen_port: null,
    https_enabled: true,
    is_loopback_bind: true,
    web_ui_ip_allowlist: "",
    auth_enabled: false,
    landlock_requested: false,
    landlock_active: false,
    landlock_kernel_supported: false,
    landlock_auto_enabled: false,
    landlock_disabled_by_env: false,
    appcontainer_requested: false,
    appcontainer_active: false,
    appcontainer_supported: false,
    appcontainer_auto_enabled: false,
    appcontainer_disabled_by_env: false,
    seccomp_requested: false,
    seccomp_active: false,
    seccomp_kernel_supported: false,
    seccomp_auto_enabled: false,
    seccomp_disabled_by_env: false,
});
const exposureAckFirewall = ref(false);
const exposureAckVpn = ref(false);
const oidcClientSecret = ref("");
const oidcSecretDirty = ref(false);
const oidcSecretClear = ref(false);
const saveTimeouts = reactive({});
const lxmfIncomingDeliveryPreset = ref("10mb");
const lxmfIncomingDeliveryCustomAmount = ref(10);
const lxmfIncomingDeliveryCustomUnit = ref("mb");
const lxmfPropagationTransferLimitInputMb = ref(0.256);
const lxmfPropagationSyncLimitInputMb = ref(10.24);
const lastRememberedInboundStampCost = ref(8);
const shortcuts = ref([]);
const reloadingRns = ref(false);
const reloadRnsStatusMessage = ref("");
const searchQuery = ref("");
const searchTabFilter = ref(null);
const settingsMode = ref("simple");
const activeSettingsTab = ref(DEFAULT_SETTINGS_TAB);
const micronWasmUpdateModalOpen = ref(false);
const micronWasmReleaseLabel = ref(null);
const micronWasmReleaseIsOverride = ref(false);
const trustedTelemetryPeers = ref([]);
const stickerCount = ref(0);
const stickerImportReplaceDuplicates = ref(false);
const gifCount = ref(0);
const gifImportReplaceDuplicates = ref(false);
const visualiserShowDisabledInterfaces = ref(false);
const visualiserShowDiscoveredInterfaces = ref(false);
const visualiserRenderer = ref("auto");
const visualiserViewMode = ref("flat");
const rpcKeyVisible = ref(false);
const desktopCloseSettings = reactive({
    closeBehavior: "ask",
    trayEnabled: true,
});
const screenSecurityEnabled = ref(false);
const screenSecuritySaving = ref(false);
const showWindowsScreenSecurity = ref(false);
const androidShellPrivacy = reactive({
    blockScreenshots: false,
    clearClipboardOnBackground: false,
});
const androidRemoteBackendUrl = ref("");
const androidEffectiveBackendUrl = ref("");
const androidRemoteBackendActive = ref(false);
let onWindowResize = null;

function replaceConfigState(next) {
    const source = next && typeof next === "object" ? next : {};
    for (const key of Object.keys(config)) {
        delete config[key];
    }
    Object.assign(config, source);
}

const __useMessageAgePurge = useMessageAgePurge({ t });
const {
    messageAgePurgeMode,
    messageAgePurgeDays,
    messageAgePurgeBeforeDate,
    messageAgePurgePreviewCount,
    messageAgePurgePreviewLoading,
    messageAgePurgeBusy,
    messageAgeFilterParams,
    refreshMessageAgePurgePreview,
    exportOldMessagesArchive,
    purgeOldMessages,
} = __useMessageAgePurge;
const __useSelfTest = useSelfTest({ t });
const {
    selfTestRunning,
    selfTestResults,
    selfTestExpandedReasons,
    isSelfTestReasonExpanded,
    toggleSelfTestReason,
    runSelfTest,
    selfTestChecks,
    allSelfTestChecksPassed,
} = __useSelfTest;
const __useBatterySaver = useBatterySaver({ t });
const {
    batterySaver,
    batteryInterfaceRows,
    batteryBitrateBusy,
    loadBatterySaverPrefsFromStorage,
    loadBatteryInterfaceRows,
    patchBatterySaver,
    onBatterySaverEnabledChange,
    onBatteryBitrateLimitChange,
    applyBatteryBitrateLimitsNow,
    restoreBatteryBitrateLimitsNow,
} = __useBatterySaver;
const __useReticulumInstance = useReticulumInstance({
    t,
    getRpcKeyVisible: () => rpcKeyVisible.value,
});
const {
    reticulumInstance,
    reticulumInstanceSaving,
    remoteManagementAllowedText,
    settingsMgmtIdentityPath,
    settingsMgmtIdentityHash,
    loadReticulumInstanceSettings,
    patchReticulumInstance,
    onShareInstanceChange,
    onLocalHopsDeltaChange,
    onRespondToProbesChange,
    onEnableRemoteManagementChange,
    saveRemoteManagementAllowed,
    onSettingsMgmtIdentityHash,
    onSharedInstanceTypeChange,
    onInstanceNameChange,
    onTuningChange,
    copyRpcConfigSnippet,
    displayedRpcConfigSnippet,
} = __useReticulumInstance;

const sectionKeywords = computed(() => {
    return getAllSettingsSectionKeywords();
});
const micronWasmBundledInBuild = computed(() => {
    return isMicronWasmBundled();
});
const oidcRedirectUri = computed(() => {
    return window.location.origin + apiPath("/auth/oidc/callback");
});
const maintenanceActions = computed(() => {
    return [
        {
            key: "messages",
            icon: "forum-remove-outline",
            title: "maintenance.clear_messages",
            desc: "maintenance.clear_messages_desc",
            handler: clearMessages,
        },
        {
            key: "duplicates",
            icon: "content-duplicate",
            title: "maintenance.clear_duplicates",
            desc: "maintenance.clear_duplicates_desc",
            handler: clearDuplicateMessages,
        },
        {
            key: "announces",
            icon: "broadcast-off",
            title: "maintenance.clear_announces",
            desc: "maintenance.clear_announces_desc",
            handler: clearAnnounces,
        },
        {
            key: "nomadnet_favs",
            icon: "bookmark-remove",
            title: "maintenance.clear_nomadnet_favs",
            desc: "maintenance.clear_nomadnet_favs_desc",
            handler: clearNomadnetFavorites,
        },
        {
            key: "lxmf_icons",
            icon: "account-off",
            title: "maintenance.clear_lxmf_icons",
            desc: "maintenance.clear_lxmf_icons_desc",
            handler: clearLxmfIcons,
        },
        {
            key: "stickers",
            icon: "emoticon-outline",
            title: "maintenance.clear_stickers",
            desc: "maintenance.clear_stickers_desc",
            handler: clearStickers,
        },
        {
            key: "gifs",
            icon: "file-gif-box",
            title: "maintenance.clear_gifs",
            desc: "maintenance.clear_gifs_desc",
            handler: clearGifs,
        },
        {
            key: "archives",
            icon: "delete-sweep",
            title: "maintenance.clear_archives",
            desc: "maintenance.clear_archives_desc",
            handler: clearArchives,
        },
        {
            key: "reticulum_docs",
            icon: "book-remove",
            title: "maintenance.clear_reticulum_docs",
            desc: "maintenance.clear_reticulum_docs_desc",
            handler: clearReticulumDocs,
        },
        {
            key: "path_table",
            icon: "map-marker-remove",
            title: "maintenance.clear_path_table",
            desc: "maintenance.clear_path_table_desc",
            handler: clearPathTable,
        },
    ];
});
const settingsSearchActive = computed(() => {
    return normalizeSearchString(searchQuery.value).length > 0;
});
const settingsSearchDisplay = computed(() => {
    return normalizeSearchString(searchQuery.value) || searchQuery.value;
});
const settingsSearchMatchedKeys = computed(() => {
    if (!settingsSearchActive.value) {
        return null;
    }
    const translate = (key) => t(key);
    const strict = ALL_SETTINGS_SECTIONS.filter(
        (key) => sectionAvailable(key) && matchesSettingSearch(sectionSearchTexts(key), translate, searchQuery.value)
    );
    if (strict.length > 0) {
        return new Set(strict);
    }
    return new Set(
        ALL_SETTINGS_SECTIONS.filter(
            (key) =>
                sectionAvailable(key) &&
                matchesSettingSearchFuzzy(sectionSearchTexts(key), translate, searchQuery.value)
        )
    );
});
const effectiveSettingsTab = computed(() => {
    if (settingsMode.value === "simple") {
        const tab = getSettingsTab(activeSettingsTab.value);
        if (!settingsTabHasVisibleSections(tab, "simple")) {
            const first = SETTINGS_TABS.find((t) => settingsTabHasVisibleSections(t, "simple"));
            if (first) {
                return first.id;
            }
        }
    }
    return activeSettingsTab.value;
});
const settingsNavActiveTab = computed(() => {
    if (settingsSearchActive.value) {
        const filter = searchTabFilter.value;
        if (filter && settingsSearchMatchCounts.value[filter] > 0) {
            return filter;
        }
        return "";
    }
    return effectiveSettingsTab.value;
});
const settingsSearchMatchCounts = computed(() => {
    /** @type {Record<string, number>} */
    const counts = {};
    const matched = settingsSearchMatchedKeys.value;
    for (const tab of SETTINGS_TABS) {
        counts[tab.id] = matched ? tab.sections.filter((sectionKey) => matched.has(sectionKey)).length : 0;
    }
    return counts;
});
const settingsSearchMatchTotal = computed(() => {
    return settingsSearchMatchedKeys.value ? settingsSearchMatchedKeys.value.size : 0;
});
const hasSearchResults = computed(() => {
    if (!settingsSearchActive.value) return true;
    return settingsSearchMatchTotal.value > 0;
});
const safeConfig = computed(() => {
    if (!config) {
        return {
            display_name: "",
            identity_hash: "",
            lxmf_address_hash: "",
            theme: "system",
            is_transport_enabled: false,
            location_source: "disabled",
            location_manual_lat: "0.0",
            location_manual_lon: "0.0",
            location_manual_alt: "0.0",
        };
    }
    return config;
});
const previewTextStyle = computed(() => {
    const size = config?.message_font_size || 14;
    return { "font-size": `${size}px` };
});
const messageIconPreviewStyle = computed(() => {
    const size = Number(config?.message_icon_size) || 28;
    return {
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        minHeight: `${size}px`,
        transition: "width 120ms linear, height 120ms linear",
    };
});
const inboundStampsEnabled = computed(() => {
    const c = config?.lxmf_inbound_stamp_cost;
    return (typeof c === "number" ? c : Number(c) || 0) > 0;
});
const mapOverlayLimitFields = computed(() => {
    return [
        {
            key: "map_overlay_max_bytes",
            labelKey: "app.map_overlay_max_bytes",
            min: 65536,
            max: 67108864,
        },
        {
            key: "map_overlay_max_features",
            labelKey: "app.map_overlay_max_features",
            min: 100,
            max: 500000,
        },
        {
            key: "map_overlay_max_kmz_uncompressed_bytes",
            labelKey: "app.map_overlay_max_kmz_uncompressed_bytes",
            min: 262144,
            max: 134217728,
        },
        {
            key: "map_overlay_max_sources",
            labelKey: "app.map_overlay_max_sources",
            min: 1,
            max: 256,
        },
        {
            key: "map_overlay_max_concurrent_jobs",
            labelKey: "app.map_overlay_max_concurrent_jobs",
            min: 1,
            max: 8,
        },
        {
            key: "map_overlay_path_timeout_seconds",
            labelKey: "app.map_overlay_path_timeout_seconds",
            min: 5,
            max: 300,
        },
        {
            key: "map_overlay_transfer_timeout_seconds",
            labelKey: "app.map_overlay_transfer_timeout_seconds",
            min: 15,
            max: 600,
        },
        {
            key: "map_overlay_job_timeout_seconds",
            labelKey: "app.map_overlay_job_timeout_seconds",
            min: 30,
            max: 1800,
        },
        {
            key: "map_overlay_max_retries",
            labelKey: "app.map_overlay_max_retries",
            min: 0,
            max: 10,
        },
        {
            key: "map_overlay_retry_delay_seconds",
            labelKey: "app.map_overlay_retry_delay_seconds",
            min: 1,
            max: 120,
        },
    ];
});
const isMeshChatXAndroid = computed(() => {
    return (
        typeof window !== "undefined" &&
        window.MeshChatXAndroid &&
        typeof window.MeshChatXAndroid.getPlatform === "function" &&
        window.MeshChatXAndroid.getPlatform() === "android"
    );
});
const isAndroidLocationSourceAvailable = computed(() => {
    return isAndroidLocationSupported();
});

watch(
    () => resolveRoute().query,
    () => {
        applyRouteTarget();
    }
);

onMounted(() => {
    // listen for websocket events
    onWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
    onWsEvent(WS_EVENTS.KEYBOARD_SHORTCUTS, onKeyboardShortcutsEvent);
    onWsEvent(WS_EVENTS.RETICULUM_RELOAD_STATUS, onReloadStatusEvent);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.on(MICRON_WASM_OVERRIDE_CHANGED_EVENT, refreshMicronWasmReleaseInfo);
    window.addEventListener("keydown", onSettingsSearchHotkey);

    getConfig();
    refreshMicronWasmReleaseInfo();
    getServerSecurity();
    loadExposureAcknowledgements();
    getTrustedTelemetryPeers();
    loadStickerCount();
    loadGifCount();
    loadVisualiserDisplayPrefsFromStorage();
    loadBatterySaverPrefsFromStorage();
    loadBatteryInterfaceRows();
    loadDesktopCloseSettings();
    loadScreenSecuritySettings();
    loadReticulumInstanceSettings();
    loadAndroidShellPrivacy();
    try {
        const savedMode = localStorage.getItem(STORAGE_KEYS.SETTINGS_MODE);
        if (savedMode === "simple" || savedMode === "advanced") {
            settingsMode.value = savedMode;
        }
    } catch {
        /* ignore */
    }
    applyRouteTarget();
});

onBeforeUnmount(() => {
    // stop listening for websocket events
    offWsEvent(WS_EVENTS.CONFIG, onConfigEvent);
    offWsEvent(WS_EVENTS.KEYBOARD_SHORTCUTS, onKeyboardShortcutsEvent);
    offWsEvent(WS_EVENTS.RETICULUM_RELOAD_STATUS, onReloadStatusEvent);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    GlobalEmitter.off(MICRON_WASM_OVERRIDE_CHANGED_EVENT, refreshMicronWasmReleaseInfo);
    window.removeEventListener("keydown", onSettingsSearchHotkey);
    // Fire any pending debounced saves instead of dropping the last
    // edits made before leaving the page.
    flushPendingConfigSaves();
});

function onIdentitySwitched() {
    // Debounced saves read config at fire time. Letting them
    // run now would PATCH the new identity with the old one's
    // values.
    cancelPendingConfigSaves();
    getConfig();
    getServerSecurity();
    getTrustedTelemetryPeers();
    loadStickerCount();
    loadGifCount();
    loadBatteryInterfaceRows();
    loadReticulumInstanceSettings();
    loadAndroidShellPrivacy();
}

function onLiveTransportModeChange(value) {
    const mode = ["auto", "websocket", "webtransport"].includes(value) ? value : "auto";
    config.live_transport_mode = mode;
    updateConfig({ live_transport_mode: mode }, "live_transport_mode");
}

function onWebtransportSidecarChange(value) {
    const enabled = value === true;
    config.webtransport_sidecar_enabled = enabled;
    updateConfig({ webtransport_sidecar_enabled: enabled }, "webtransport_sidecar_enabled");
}

async function loadDesktopCloseSettings() {
    if (!DesktopUtils.isDesktop()) {
        return;
    }
    try {
        const settings = await DesktopUtils.getCloseSettings();
        if (settings && typeof settings === "object") {
            Object.assign(desktopCloseSettings, {
                closeBehavior: settings.closeBehavior || "ask",
                trayEnabled: settings.trayEnabled !== false,
            });
        }
    } catch (e) {
        console.log(e);
    }
}

async function loadScreenSecuritySettings() {
    showWindowsScreenSecurity.value =
        typeof DesktopUtils.isWindowsDesktop === "function" && DesktopUtils.isWindowsDesktop();
    if (!showWindowsScreenSecurity.value) {
        return;
    }
    try {
        const settings = await DesktopUtils.getScreenSecuritySettings();
        screenSecurityEnabled.value = settings?.enabled === true;
    } catch (e) {
        console.log(e);
    }
}

async function onScreenSecurityChange(value) {
    if (screenSecuritySaving.value) {
        return;
    }
    screenSecuritySaving.value = true;
    const enabled = value === true;
    try {
        if (!enabled) {
            const confirmed = await DialogUtils.confirm(t("app.screen_security_disable_confirm"));
            if (!confirmed) {
                screenSecurityEnabled.value = true;
                return;
            }
        }
        const settings = await DesktopUtils.setScreenSecurityEnabled(enabled);
        screenSecurityEnabled.value = settings?.enabled === true;
        ToastUtils.success(
            screenSecurityEnabled.value
                ? t("app.screen_security_enabled_toast")
                : t("app.screen_security_disabled_toast")
        );
    } catch (e) {
        console.log(e);
        screenSecurityEnabled.value = !enabled;
        ToastUtils.error(t("common.save_failed"));
    } finally {
        screenSecuritySaving.value = false;
    }
}

async function onDesktopTrayEnabledChange(value) {
    desktopCloseSettings.trayEnabled = value === true;
    try {
        const settings = await DesktopUtils.setCloseSettings({
            trayEnabled: desktopCloseSettings.trayEnabled,
        });
        if (settings && typeof settings === "object") {
            Object.assign(desktopCloseSettings, {
                closeBehavior: settings.closeBehavior || desktopCloseSettings.closeBehavior,
                trayEnabled: settings.trayEnabled !== false,
            });
        }
    } catch (e) {
        console.log(e);
        ToastUtils.error(t("common.save_failed"));
    }
}

async function onDesktopCloseBehaviorChange(value) {
    if (typeof value === "string" && value) {
        desktopCloseSettings.closeBehavior = value;
    }
    try {
        const settings = await DesktopUtils.setCloseSettings({
            closeBehavior: desktopCloseSettings.closeBehavior,
        });
        if (settings && typeof settings === "object") {
            Object.assign(desktopCloseSettings, {
                closeBehavior: settings.closeBehavior || desktopCloseSettings.closeBehavior,
                trayEnabled: settings.trayEnabled !== false,
            });
        }
    } catch (e) {
        console.log(e);
        ToastUtils.error(t("common.save_failed"));
    }
}

function loadVisualiserDisplayPrefsFromStorage() {
    const p = loadVisualiserDisplayPrefs();
    visualiserShowDisabledInterfaces.value = p.showDisabledInterfaces;
    visualiserShowDiscoveredInterfaces.value = p.showDiscoveredInterfaces;
    visualiserRenderer.value = p.renderer || "auto";
    visualiserViewMode.value = normalizeVisualiserViewMode(p.viewMode);
}

function onVisualiserShowDisabledChange(val) {
    visualiserShowDisabledInterfaces.value = val;
    persistVisualiserShowDisabled(val);
}

function onVisualiserShowDiscoveredChange(val) {
    visualiserShowDiscoveredInterfaces.value = val;
    persistVisualiserShowDiscovered(val);
}

function onVisualiserRendererChange() {
    persistVisualiserRenderer(visualiserRenderer.value);
}

function onVisualiserViewModeChange() {
    persistVisualiserViewMode(visualiserViewMode.value);
}

async function getTrustedTelemetryPeers() {
    try {
        const response = await window.api.get(apiPath("/telemetry/trusted-peers"));
        trustedTelemetryPeers.value = response.data.trusted_peers;
    } catch (e) {
        console.error("Failed to fetch trusted telemetry peers", e);
    }
}

async function revokeTelemetryTrust(peer) {
    try {
        await window.api.patch(apiPath(`/telephone/contacts/${peer.id}`), {
            is_telemetry_trusted: false,
        });
        getTrustedTelemetryPeers();
        ToastUtils.success(t("app.telemetry_trust_revoked", { name: peer.name }));
    } catch (e) {
        ToastUtils.error(t("app.telemetry_trust_failed"));
        console.error(e);
    }
}

function onSettingsSearchInput(e) {
    const el = e?.target;
    if (!el || el.tagName !== "INPUT") return;
    searchQuery.value = el.value;
    if (!normalizeSearchString(searchQuery.value)) {
        searchTabFilter.value = null;
    }
}

function onSettingsSearchCompositionEnd(e) {
    const el = e?.target;
    if (!el || el.tagName !== "INPUT") return;
    searchQuery.value = el.value;
}

function clearSettingsSearch() {
    searchQuery.value = "";
    searchTabFilter.value = null;
}

function onSettingsSearchHotkey(e) {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
    const active = document.activeElement;
    const inField = active && (["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName) || active.isContentEditable);
    if (inField) return;
    e.preventDefault();
    const input = (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.settingsSearchInput;
    if (input && typeof input.focus === "function") {
        input.focus();
        if (typeof input.select === "function") {
            input.select();
        }
    }
}

function onSettingsNavSelect(tabId) {
    if (settingsSearchActive.value) {
        searchTabFilter.value = searchTabFilter.value === tabId ? null : tabId;
        return;
    }
    selectSettingsTab(tabId);
}

function sectionAvailable(sectionKey) {
    if (sectionKey === "plugins" && useAuthStore().pluginsEnabled === false) {
        return false;
    }
    if (sectionKey === "updates" && !UPDATE_SYSTEM_ROLLOUT) {
        return false;
    }
    return true;
}

function sectionSearchTexts(sectionKey) {
    const keywords = sectionKeywords.value[sectionKey] || [];
    return [...keywords, ...settingsSectionSearchExtras(sectionKey)];
}

function sectionMatchesQuery(sectionKey) {
    if (!sectionAvailable(sectionKey)) return false;
    const matched = settingsSearchMatchedKeys.value;
    if (!matched) return true;
    return matched.has(sectionKey);
}

function shareAndroidApk() {
    const bridge = new AndroidBridge();
    if (!bridge.shareApk()) {
        ToastUtils.error(t("settings.share_apk_failed"));
    }
}

function loadAndroidShellPrivacy() {
    if (!isMeshChatXAndroid.value) {
        return;
    }
    const bridge = new AndroidBridge();
    Object.assign(androidShellPrivacy, {
        blockScreenshots: bridge.getBlockScreenshots(),
        clearClipboardOnBackground: bridge.getClearClipboardOnBackground(),
    });
    androidRemoteBackendUrl.value = bridge.getRemoteBackendUrl() || "";
    androidEffectiveBackendUrl.value = bridge.getEffectiveBackendUrl() || "";
    androidRemoteBackendActive.value = bridge.isRemoteBackend() === true;
}

function applyAndroidRemoteBackend() {
    const bridge = new AndroidBridge();
    const draft = (androidRemoteBackendUrl.value || "").trim();
    const result = bridge.setRemoteBackendUrlAndRestart(draft);
    if (result === "invalid") {
        ToastUtils.error(t("settings.android_remote_backend_invalid"));
        return;
    }
    if (result === "unsupported") {
        ToastUtils.error(t("settings.android_privacy_save_failed"));
        return;
    }
    if (result === "unchanged") {
        ToastUtils.info(t("settings.android_remote_backend_unchanged"));
        return;
    }
    ToastUtils.success(t("settings.android_remote_backend_restarting"));
}

function clearAndroidRemoteBackend() {
    androidRemoteBackendUrl.value = "";
    const bridge = new AndroidBridge();
    const result = bridge.setRemoteBackendUrlAndRestart("");
    if (result === "unsupported") {
        ToastUtils.error(t("settings.android_privacy_save_failed"));
        return;
    }
    if (result === "unchanged") {
        ToastUtils.info(t("settings.android_remote_backend_already_local"));
        return;
    }
    ToastUtils.success(t("settings.android_remote_backend_restarting"));
}

function saveAndroidBlockScreenshots() {
    const bridge = new AndroidBridge();
    const enabled = Boolean(androidShellPrivacy.blockScreenshots);
    if (!bridge.setBlockScreenshots(enabled)) {
        androidShellPrivacy.blockScreenshots = !enabled;
        ToastUtils.error(t("settings.android_privacy_save_failed"));
        return;
    }
    ToastUtils.success(
        enabled ? t("settings.android_block_screenshots_on") : t("settings.android_block_screenshots_off")
    );
}

function saveAndroidClearClipboardOnBackground() {
    const bridge = new AndroidBridge();
    const enabled = Boolean(androidShellPrivacy.clearClipboardOnBackground);
    if (!bridge.setClearClipboardOnBackground(enabled)) {
        androidShellPrivacy.clearClipboardOnBackground = !enabled;
        ToastUtils.error(t("settings.android_privacy_save_failed"));
        return;
    }
    ToastUtils.success(
        enabled
            ? t("settings.android_clear_clipboard_on_background_on")
            : t("settings.android_clear_clipboard_on_background_off")
    );
}

function matchesSearch(...texts) {
    return matchesSettingSearch(texts, (k) => t(k), searchQuery.value);
}

function showSection(sectionKey) {
    if (!sectionAvailable(sectionKey)) {
        return false;
    }
    if (settingsSearchActive.value) {
        if (!sectionMatchesQuery(sectionKey)) {
            return false;
        }
        const filter = searchTabFilter.value;
        if (filter && settingsSearchMatchCounts.value[filter] > 0) {
            return settingsSectionBelongsToTab(sectionKey, filter);
        }
        return true;
    }
    if (settingsMode.value === "simple" && isAdvancedSettingsSection(sectionKey)) {
        return false;
    }
    const tab = SETTINGS_TABS.find((entry) => entry.id === effectiveSettingsTab.value);
    return Boolean(tab && tab.sections.includes(sectionKey));
}

function applyRouteTarget() {
    const requestedSection = resolveRoute()?.query?.section;
    const requestedTab = resolveRoute()?.query?.tab;
    if (typeof requestedSection === "string" && requestedSection) {
        const tab = SETTINGS_TABS.find((entry) => entry.sections.includes(requestedSection));
        if (tab) {
            selectSettingsTab(tab.id);
        }
        nextTick(() => {
            const el = document.querySelector(`[data-settings-section="${requestedSection}"]`);
            if (el && typeof el.scrollIntoView === "function") {
                el.scrollIntoView({ behavior: "smooth", block: "start" });
            }
        });
        return;
    }
    if (typeof requestedTab === "string" && requestedTab) {
        selectSettingsTab(requestedTab);
    }
}

function selectSettingsTab(tabId) {
    const normalized = normalizeSettingsTabId(tabId);
    // Programmatic selection of an all-advanced tab while in simple
    // mode promotes to advanced so the request is not silently dropped.
    if (
        settingsMode.value === "simple" &&
        !settingsSearchActive.value &&
        !settingsTabHasVisibleSections(getSettingsTab(normalized), "simple")
    ) {
        onSettingsModeChange("advanced");
    }
    activeSettingsTab.value = normalized;
}

function onSettingsModeChange(mode) {
    settingsMode.value = mode === "simple" ? "simple" : "advanced";
    try {
        localStorage.setItem(STORAGE_KEYS.SETTINGS_MODE, settingsMode.value);
    } catch {
        /* ignore */
    }
}

function onConfigEvent(json) {
    if (json.config) {
        const merged = { ...config, ...json.config };
        // Keep fields whose debounced save is still pending so an
        // in-flight edit is not reverted mid-debounce.
        for (const key of pendingConfigSaveKeys()) {
            if (config && key in config) {
                merged[key] = config[key];
            }
        }
        replaceConfigState(merged);
        sanitizeColorConfigFields();
        syncLxmfTransferLimitInputs();
    }
}

function onKeyboardShortcutsEvent(json) {
    shortcuts.value = json.shortcuts;
}

function onReloadStatusEvent(json) {
    const message = json.message || t("app.reloading_rns");
    reloadRnsStatusMessage.value = message;
    reloadingRns.value = json.in_progress !== false;
    const toastKey = "settings-rns-reload";
    if (json.level === "error") {
        ToastUtils.dismiss(toastKey);
        ToastUtils.error(message, 7000);
    } else if (json.level === "success") {
        ToastUtils.dismiss(toastKey);
        ToastUtils.success(message, 5000);
    } else {
        ToastUtils.info(message, 2500, toastKey);
    }
}

function onWebsocketMessage(message) {
    let json;
    try {
        if (message && typeof message === "object" && typeof message.type === "string" && message.data === undefined) {
            json = message;
        } else {
            const raw = typeof message === "string" ? message : message?.data;
            json = typeof raw === "string" ? JSON.parse(raw) : message;
        }
    } catch {
        return;
    }
    if (!json || typeof json !== "object" || typeof json.type !== "string") {
        return;
    }
    switch (json.type) {
        case "config":
            return onConfigEvent(json);
        case "keyboard_shortcuts":
            return onKeyboardShortcutsEvent(json);
        case "reticulum_reload_status":
            return onReloadStatusEvent(json);
        default:
            break;
    }
}

async function getConfig() {
    try {
        const merged = await fetchMergedConfig(window.api, config);
        if (merged) {
            replaceConfigState(configPreservingPendingSaves(merged));
            normalizeConfigColors(config);
            syncLxmfTransferLimitInputs();
            const inbound = Number(config.lxmf_inbound_stamp_cost);
            if (inbound > 0) {
                lastRememberedInboundStampCost.value = Math.min(254, inbound);
            }
        }
        getKeyboardShortcuts();
    } catch (e) {
        console.log(e);
    }
}

function loadExposureAcknowledgements() {
    try {
        exposureAckFirewall.value = localStorage.getItem(STORAGE_KEYS.EXPOSURE_ACK_FIREWALL) === "1";
        exposureAckVpn.value = localStorage.getItem(STORAGE_KEYS.EXPOSURE_ACK_VPN) === "1";
    } catch {
        exposureAckFirewall.value = false;
        exposureAckVpn.value = false;
    }
}

function persistExposureAcknowledgements() {
    try {
        localStorage.setItem(STORAGE_KEYS.EXPOSURE_ACK_FIREWALL, exposureAckFirewall.value ? "1" : "0");
        localStorage.setItem(STORAGE_KEYS.EXPOSURE_ACK_VPN, exposureAckVpn.value ? "1" : "0");
    } catch {
        // ignore storage failures
    }
}

async function getServerSecurity() {
    try {
        const response = await window.api.get(apiPath("/server/security"));
        Object.assign(serverSecurity, response.data);
    } catch (e) {
        console.log(e);
    }
}

async function onPrivacyModeChange(value) {
    await updateConfig({ privacy_mode_enabled: value }, "privacy_mode_enabled");
}

async function onMultiSessionWarningChange(value) {
    await updateConfig({ multi_session_warning_enabled: value }, "multi_session_warning_enabled");
}

function onWebUiAllowlistChange() {
    queueConfigSave(
        "webUiAllowlist",
        async () => {
            try {
                const response = await window.api.patch(apiPath("/server/security"), {
                    web_ui_ip_allowlist: serverSecurity.web_ui_ip_allowlist,
                });
                Object.assign(serverSecurity, response.data);
                ToastUtils.success(t("app.setting_auto_saved", { label: t("app.web_ui_ip_allowlist") }));
            } catch (e) {
                ToastUtils.error(t("common.save_failed"));
                console.log(e);
            }
        },
        800,
        []
    );
}

function getKeyboardShortcuts() {
    WebSocketConnection.send(
        JSON.stringify({
            type: "keyboard_shortcuts.get",
        })
    );
}

function getShortcutKeys(action) {
    const shortcut = shortcuts.value.find((s) => s.action === action);
    if (shortcut) return shortcut.keys;

    // Fallback to default
    const def = KeyboardShortcuts.getDefaultShortcuts().find((s) => s.action === action);
    return def ? def.keys : [];
}

async function saveShortcut(action, keys) {
    await KeyboardShortcuts.saveShortcut(action, keys);
    ToastUtils.success(t("settings.shortcut_saved"));
}

async function deleteShortcut(action) {
    await KeyboardShortcuts.deleteShortcut(action);
    ToastUtils.success(t("settings.shortcut_deleted"));
}

function queueConfigSave(key, run, delay, configKeys = null) {
    cancelConfigSave(key);
    const entry = { timer: null, run, configKeys: configKeys || [key] };
    entry.timer = setTimeout(() => {
        if (saveTimeouts[key] === entry) {
            saveTimeouts[key] = null;
        }
        run();
    }, delay);
    saveTimeouts[key] = entry;
}

function cancelConfigSave(key) {
    const entry = saveTimeouts[key];
    if (entry) {
        clearTimeout(entry.timer);
        saveTimeouts[key] = null;
    }
}

function cancelPendingConfigSaves() {
    for (const key of Object.keys(saveTimeouts)) {
        cancelConfigSave(key);
    }
}

function flushPendingConfigSaves() {
    for (const key of Object.keys(saveTimeouts)) {
        const entry = saveTimeouts[key];
        if (!entry) {
            continue;
        }
        clearTimeout(entry.timer);
        saveTimeouts[key] = null;
        // Fire the pending save now instead of silently dropping
        // the last edits made before leaving the page.
        Promise.resolve()
            .then(() => entry.run())
            .catch((e) => console.log(e));
    }
}

function pendingConfigSaveKeys() {
    const keys = new Set();
    for (const entry of Object.values(saveTimeouts)) {
        if (!entry) {
            continue;
        }
        for (const k of entry.configKeys || []) {
            keys.add(k);
        }
    }
    return keys;
}

function configPreservingPendingSaves(next) {
    if (!next || typeof next !== "object") {
        return next;
    }
    const pending = pendingConfigSaveKeys();
    if (pending.size === 0) {
        return next;
    }
    const merged = { ...next };
    for (const key of pending) {
        if (config && key in config) {
            merged[key] = config[key];
        }
    }
    return merged;
}

async function onLimitedBandwidthEnabledChange(value) {
    config.limited_bandwidth_enabled = value === true;
    await updateConfig({ limited_bandwidth_enabled: config.limited_bandwidth_enabled }, "limited_bandwidth");
}

async function updateConfig(configPatch, label = null) {
    try {
        const newConfig = await patchServerConfig(configPatch, window.api);
        publishPatchedConfig(newConfig);
        replaceConfigState(configPreservingPendingSaves(newConfig));
        normalizeConfigColors(config);
        syncLxmfTransferLimitInputs();
        if (label) {
            ToastUtils.success(t("app.setting_auto_saved", { label: t(`app.${label}`) }));
        }
    } catch (e) {
        const detail = e?.response?.data?.error || e?.response?.data?.message;
        ToastUtils.error(detail || t("common.save_failed"));
        console.log(e);
        try {
            const fresh = await fetchMergedConfig(window.api, config);
            if (fresh) {
                for (const key of Object.keys(configPatch)) {
                    if (key in fresh) {
                        config[key] = fresh[key];
                    }
                }
            }
        } catch {
            // keep local state if the resync fetch also fails
        }
    }
}

async function onMapOverlayLimitChange(key) {
    const field = mapOverlayLimitFields.value.find((f) => f.key === key);
    let value = Number(config[key]);
    if (!Number.isFinite(value)) {
        return;
    }
    if (field) {
        value = Math.max(field.min, Math.min(field.max, Math.trunc(value)));
        config[key] = value;
    }
    await updateConfig({ [key]: value }, key);
}

function syncLxmfTransferLimitInputs() {
    const incoming = syncIncomingDeliveryFieldsFromBytes(config.lxmf_delivery_transfer_limit_in_bytes);
    lxmfIncomingDeliveryPreset.value = incoming.preset;
    lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
    lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
    lxmfPropagationTransferLimitInputMb.value = bytesToMb(config.lxmf_propagation_transfer_limit_in_bytes);
    lxmfPropagationSyncLimitInputMb.value = bytesToMb(config.lxmf_propagation_sync_limit_in_bytes);
}

function bytesToMb(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) {
        return 0;
    }
    return Math.max(0.001, Math.round((n / 1000000) * 1000) / 1000);
}

function mbToBytes(value) {
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) {
        return 1000;
    }
    return Math.max(1000, Math.round(n * 1000000));
}

function formatByteSize(bytes) {
    const value = Number(bytes);
    if (!Number.isFinite(value) || value < 0) return "0 B";
    if (value < 1000) return `${Math.round(value)} B`;
    if (value < 1000 * 1000) return `${(value / 1000).toFixed(1)} KB`;
    if (value < 1000 * 1000 * 1000) return `${(value / (1000 * 1000)).toFixed(2)} MB`;
    return `${(value / (1000 * 1000 * 1000)).toFixed(2)} GB`;
}

function sanitizeColorConfigFields() {
    if (!config) return;
    normalizeConfigColors(config);
}

async function onAnnounceLimitsChange() {
    const c = config;
    await updateConfig(
        {
            announce_max_stored_lxmf_delivery: numOrNull(c.announce_max_stored_lxmf_delivery),
            announce_max_stored_nomadnetwork_node: numOrNull(c.announce_max_stored_nomadnetwork_node),
            announce_max_stored_lxmf_propagation: numOrNull(c.announce_max_stored_lxmf_propagation),
            announce_max_stored_map_data: numOrNull(c.announce_max_stored_map_data),
            announce_fetch_limit_lxmf_delivery: numOrNull(c.announce_fetch_limit_lxmf_delivery),
            announce_fetch_limit_nomadnetwork_node: numOrNull(c.announce_fetch_limit_nomadnetwork_node),
            announce_fetch_limit_lxmf_propagation: numOrNull(c.announce_fetch_limit_lxmf_propagation),
            announce_fetch_limit_map_data: numOrNull(c.announce_fetch_limit_map_data),
            announce_search_max_fetch: numOrNull(c.announce_search_max_fetch),
            discovered_interfaces_max_return: numOrNull(c.discovered_interfaces_max_return),
        },
        "announce_limits"
    );
}

async function onAnnounceStoreToggle(key, value) {
    config[key] = value;
    await updateConfig({ [key]: value }, key);
}

async function copyValue(value, label) {
    if (!value) {
        ToastUtils.warning(`Nothing to copy for ${label}`);
        return;
    }
    try {
        await navigator.clipboard.writeText(value);
        ToastUtils.success(`${label} copied to clipboard`);
    } catch {
        ToastUtils.info(`${label}: ${value}`);
    }
}

async function onThemeChange() {
    applyAppearanceTheme(config);
    await updateConfig(
        {
            theme: config.theme,
        },
        "theme"
    );
}

async function onThemePresetChange() {
    applyAppearanceTheme(config);
    await updateConfig(
        {
            theme_preset: config.theme_preset,
        },
        "theme_preset"
    );
}

function onAccentColorChange() {
    queueConfigSave(
        "accent_color",
        async () => {
            applyAppearanceTheme(config);
            await updateConfig(
                {
                    accent_color: config.accent_color,
                },
                "accent_color"
            );
        },
        600
    );
}

function onCustomCanvasColorChange() {
    queueConfigSave(
        "custom_canvas_color",
        async () => {
            applyAppearanceTheme(config);
            await updateConfig(
                {
                    custom_canvas_color: config.custom_canvas_color,
                },
                "custom_canvas_color"
            );
        },
        600
    );
}

function onCustomSurfaceColorChange() {
    queueConfigSave(
        "custom_surface_color",
        async () => {
            applyAppearanceTheme(config);
            await updateConfig(
                {
                    custom_surface_color: config.custom_surface_color,
                },
                "custom_surface_color"
            );
        },
        600
    );
}

async function onMessagesSidebarPositionChange() {
    const v = config.messages_sidebar_position === "right" ? "right" : "left";
    config.messages_sidebar_position = v;
    await updateConfig(
        {
            messages_sidebar_position: v,
        },
        "messages_sidebar_position"
    );
}

async function onAppSidebarLayoutChange() {
    const v = config.app_sidebar_layout === "classic" ? "classic" : "grouped";
    config.app_sidebar_layout = v;
    await updateConfig(
        {
            app_sidebar_layout: v,
        },
        "app_sidebar_layout"
    );
}

async function onMessageFontSizeChange() {
    queueConfigSave(
        "message_font_size",
        async () => {
            await updateConfig(
                {
                    message_font_size: config.message_font_size,
                },
                "message_font_size"
            );
        },
        1000
    );
}

async function onDisplayNameChange() {
    if (!String(config.display_name ?? "").trim()) {
        // An empty field is a step towards typing a new name. Saving
        // it would bounce the saved name back into the field and
        // report a save that changed nothing.
        cancelConfigSave("display_name");
        return;
    }
    queueConfigSave(
        "display_name",
        async () => {
            await updateConfig(
                {
                    display_name: config.display_name,
                },
                "display_name"
            );
        },
        600
    );
}

async function onDisplayNameBlur() {
    if (String(config.display_name ?? "").trim()) {
        return;
    }
    // Leaving the field empty restores the saved name and says so,
    // instead of silently reverting after a claimed save.
    await getConfig();
    ToastUtils.info(t("app.display_name_required"));
}

async function onMessageIconSizeChange() {
    queueConfigSave(
        "message_icon_size",
        async () => {
            await updateConfig(
                {
                    message_icon_size: config.message_icon_size,
                },
                "message_icon_size"
            );
        },
        1000
    );
}

function onUiTransparencyChange() {
    queueConfigSave(
        "ui_transparency",
        async () => {
            const n = Number(config.ui_transparency);
            const v = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
            config.ui_transparency = v;
            await updateConfig(
                {
                    ui_transparency: v,
                },
                "ui_transparency"
            );
        },
        400
    );
}

async function onUiGlassEnabledChange() {
    await updateConfig(
        {
            ui_glass_enabled: config.ui_glass_enabled,
        },
        "ui_glass_enabled"
    );
}

async function onMessagesMultiPaneEnabledChange() {
    await updateConfig(
        {
            messages_multi_pane_enabled: config.messages_multi_pane_enabled,
        },
        "messages_multi_pane_enabled"
    );
}

async function onNomadTabsEnabledChange() {
    await updateConfig(
        {
            nomad_tabs_enabled: config.nomad_tabs_enabled,
        },
        "nomad_tabs_enabled"
    );
}

async function onNomadPrivateTabsEnabledChange() {
    await updateConfig(
        {
            nomad_private_tabs_enabled: config.nomad_private_tabs_enabled,
        },
        "nomad_private_tabs_enabled"
    );
}

async function onNomadHistoryEnabledChange() {
    await updateConfig(
        {
            nomad_history_enabled: config.nomad_history_enabled,
        },
        "nomad_history_enabled"
    );
}

async function onUiFontFamilyChange() {
    await updateConfig(
        {
            ui_font_family: config.ui_font_family,
        },
        "ui_font_family"
    );
}

async function onUiCustomFontChange(payload) {
    if (!payload || typeof payload !== "object") return;
    const patch = {};
    if (typeof payload.ui_font_family === "string") patch.ui_font_family = payload.ui_font_family;
    if (typeof payload.ui_custom_font_name === "string") patch.ui_custom_font_name = payload.ui_custom_font_name;
    if (typeof payload.ui_custom_font_data === "string") patch.ui_custom_font_data = payload.ui_custom_font_data;
    if (Object.keys(patch).length) {
        Object.assign(config, patch);
        await updateConfig(patch, "ui_font_family");
    }
}

async function onRrcEnabledChange() {
    await updateConfig(
        {
            rrc_enabled: config.rrc_enabled,
        },
        "rrc_enabled"
    );
}

async function onRrcUnreadBadgesEnabledChange() {
    await updateConfig(
        {
            rrc_unread_badges_enabled: config.rrc_unread_badges_enabled,
        },
        "rrc_unread_badges_enabled"
    );
}

async function resetAppearanceDefaults() {
    config.theme = "system";
    config.theme_preset = "default";
    config.accent_color = null;
    config.custom_canvas_color = null;
    config.custom_surface_color = null;
    config.messages_sidebar_position = "left";
    config.app_sidebar_layout = "grouped";
    config.message_font_size = 14;
    config.message_icon_size = 28;
    config.ui_transparency = 0;
    config.ui_glass_enabled = true;
    config.message_outbound_bubble_color = "#4f46e5";
    config.message_inbound_bubble_color = null;
    config.message_failed_bubble_color = "#ef4444";
    config.message_waiting_bubble_color = "#e5e7eb";
    applyAppearanceTheme(config);
    await updateConfig(
        {
            theme: "system",
            theme_preset: "default",
            accent_color: null,
            custom_canvas_color: null,
            custom_surface_color: null,
            messages_sidebar_position: "left",
            app_sidebar_layout: "grouped",
            message_font_size: 14,
            message_icon_size: 28,
            ui_transparency: 0,
            ui_glass_enabled: true,
            message_outbound_bubble_color: "#4f46e5",
            message_inbound_bubble_color: null,
            message_failed_bubble_color: "#ef4444",
            message_waiting_bubble_color: "#e5e7eb",
        },
        "appearance"
    );
}

async function onMessageBubbleColorChange(type) {
    const timeoutKey = `message_${type}_bubble_color`;
    queueConfigSave(
        timeoutKey,
        async () => {
            const configKey = `message_${type}_bubble_color`;
            await updateConfig(
                {
                    [configKey]: config[configKey],
                },
                configKey
            );
        },
        1000
    );
}

function onDetailedOutboundSendStatusChange(event) {
    const checked = event.target.checked;
    useConfigStore().detailedOutboundSendStatus = checked;
    try {
        localStorage.setItem(STORAGE_KEYS.DETAILED_OUTBOUND_SEND_STATUS, checked ? "true" : "false");
    } catch {
        // ignore
    }
}

function onOutboundTransferProgressEnabledChange(event) {
    const checked = event.target.checked;
    useConfigStore().outboundTransferProgressEnabled = checked;
    try {
        localStorage.setItem(STORAGE_KEYS.OUTBOUND_TRANSFER_PROGRESS_ENABLED, checked ? "true" : "false");
    } catch {
        // ignore
    }
}

function onMessageTimestampGroupingChange(event) {
    const checked = event.target.checked;
    useConfigStore().messageTimestampGroupingEnabled = checked;
    try {
        localStorage.setItem(STORAGE_KEYS.MESSAGE_TIMESTAMP_GROUPING_ENABLED, checked ? "true" : "false");
    } catch {
        // ignore
    }
}

async function onLanguageSectionChange(language) {
    config.language = language;
    await onLanguageChange();
}

async function onLanguageChange() {
    const code = normalizeUiLocaleCode(config.language);
    config.language = code;
    await setLocale(resolveComponentI18n(), code);
    await updateConfig(
        {
            language: code,
        },
        "language"
    );
}

async function onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper(value) {
    config.auto_resend_failed_messages_when_announce_received = value;
    await onAutoResendFailedMessagesWhenAnnounceReceivedChange();
}

async function onDeliveryHelptipsEnabledChangeWrapper(value) {
    config.delivery_helptips_enabled = value;
    await onDeliveryHelptipsEnabledChange();
}

async function onDeliveryHelptipsEnabledChange() {
    await updateConfig(
        {
            delivery_helptips_enabled: config.delivery_helptips_enabled,
        },
        "delivery_helptips"
    );
}

async function onAutoResendFailedMessagesWhenAnnounceReceivedChange() {
    await updateConfig(
        {
            auto_resend_failed_messages_when_announce_received:
                config.auto_resend_failed_messages_when_announce_received,
        },
        "auto_resend"
    );
}

async function onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper(value) {
    config.allow_auto_resending_failed_messages_with_attachments = value;
    await onAllowAutoResendingFailedMessagesWithAttachmentsChange();
}

async function onAllowAutoResendingFailedMessagesWithAttachmentsChange() {
    await updateConfig(
        {
            allow_auto_resending_failed_messages_with_attachments:
                config.allow_auto_resending_failed_messages_with_attachments,
        },
        "retry_attachments"
    );
}

async function onAutoSendFailedMessagesToPropagationNodeChangeWrapper(value) {
    config.auto_send_failed_messages_to_propagation_node = value;
    await onAutoSendFailedMessagesToPropagationNodeChange();
}

async function onAutoSendFailedMessagesToPropagationNodeChange() {
    await updateConfig(
        {
            auto_send_failed_messages_to_propagation_node: config.auto_send_failed_messages_to_propagation_node,
        },
        "auto_fallback"
    );
}

async function onShowSuggestedCommunityInterfacesChangeWrapper(value) {
    config.show_suggested_community_interfaces = value;
    await onShowSuggestedCommunityInterfacesChange();
}

async function onShowSuggestedCommunityInterfacesChange() {
    await updateConfig(
        {
            show_suggested_community_interfaces: config.show_suggested_community_interfaces,
        },
        "community_interfaces"
    );
}

async function onLxmfPreferredPropagationNodeDestinationHashChange() {
    queueConfigSave(
        "preferred_node",
        async () => {
            await savePreferredPropagationNodeHash(false);
        },
        1000,
        ["lxmf_preferred_propagation_node_destination_hash"]
    );
}

function onPreferredPropagationNodePaste(event) {
    const text = event.clipboardData?.getData("text") || "";
    const parsed = Utils.parseDestinationHash(text);
    if (!parsed) {
        return;
    }
    event.preventDefault();
    config.lxmf_preferred_propagation_node_destination_hash = parsed;
    savePreferredPropagationNodeHash(true);
}

async function pastePreferredPropagationNodeHash() {
    const result = await readTextFromClipboard();
    if (!result.ok) {
        ToastUtils.error(t("messages.failed_read_clipboard"));
        return;
    }
    const parsed = Utils.parseDestinationHash(result.text);
    if (!parsed) {
        ToastUtils.error(t("tools.propagation_nodes.invalid_hash"));
        return;
    }
    config.lxmf_preferred_propagation_node_destination_hash = parsed;
    await savePreferredPropagationNodeHash(true);
}

async function clearPreferredPropagationNodeHash() {
    config.lxmf_preferred_propagation_node_destination_hash = "";
    await savePreferredPropagationNodeHash(true);
}

async function savePreferredPropagationNodeHash(showInvalidToast) {
    cancelConfigSave("preferred_node");
    const raw = config.lxmf_preferred_propagation_node_destination_hash;
    const trimmed = (raw || "").toString().trim();
    if (!trimmed) {
        await updateConfig(
            {
                lxmf_preferred_propagation_node_destination_hash: null,
            },
            "preferred_node"
        );
        return;
    }
    const parsed = Utils.parseDestinationHash(trimmed);
    if (!parsed) {
        if (showInvalidToast) {
            ToastUtils.error(t("tools.propagation_nodes.invalid_hash"));
        }
        return;
    }
    config.lxmf_preferred_propagation_node_destination_hash = parsed;
    const patch = {
        lxmf_preferred_propagation_node_destination_hash: parsed,
    };
    if (config.lxmf_preferred_propagation_node_auto_select) {
        patch.lxmf_preferred_propagation_node_auto_select = false;
        config.lxmf_preferred_propagation_node_auto_select = false;
    }
    await updateConfig(patch, "preferred_node");
}

async function onLxmfPreferredPropagationNodeAutoSelectChange() {
    await updateConfig(
        {
            lxmf_preferred_propagation_node_auto_select: config.lxmf_preferred_propagation_node_auto_select,
        },
        "auto_select_node"
    );
}

async function onLxmfLocalPropagationNodeEnabledChangeWrapper(value) {
    config.lxmf_local_propagation_node_enabled = value;
    await onLxmfLocalPropagationNodeEnabledChange();
}

async function onLxmfLocalPropagationNodeEnabledChange() {
    await updateConfig(
        {
            lxmf_local_propagation_node_enabled: config.lxmf_local_propagation_node_enabled,
        },
        "local_node"
    );
}

async function onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange() {
    await updateConfig(
        {
            lxmf_preferred_propagation_node_auto_sync_interval_seconds:
                config.lxmf_preferred_propagation_node_auto_sync_interval_seconds,
        },
        "auto_sync"
    );
}

async function onLxmfIncomingDeliveryPresetChange() {
    if (lxmfIncomingDeliveryPreset.value === "custom") {
        const incoming = syncIncomingDeliveryFieldsFromBytes(config.lxmf_delivery_transfer_limit_in_bytes);
        lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
        lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
        return;
    }
    const bytes = incomingDeliveryBytesFromPresetKey(lxmfIncomingDeliveryPreset.value);
    if (bytes == null) {
        return;
    }
    await updateConfig(
        {
            lxmf_delivery_transfer_limit_in_bytes: bytes,
        },
        "incoming_message_size"
    );
}

async function onLxmfIncomingDeliveryCustomChange() {
    if (lxmfIncomingDeliveryPreset.value !== "custom") {
        return;
    }
    queueConfigSave(
        "delivery_transfer_limit",
        async () => {
            await updateConfig({
                lxmf_delivery_transfer_limit_in_bytes: incomingDeliveryBytesFromCustom(
                    lxmfIncomingDeliveryCustomAmount.value,
                    lxmfIncomingDeliveryCustomUnit.value
                ),
            });
        },
        1000,
        ["lxmf_delivery_transfer_limit_in_bytes"]
    );
}

async function onLxmfPropagationTransferLimitChange() {
    queueConfigSave(
        "propagation_transfer_limit",
        async () => {
            await updateConfig({
                lxmf_propagation_transfer_limit_in_bytes: mbToBytes(lxmfPropagationTransferLimitInputMb.value),
            });
        },
        1000,
        ["lxmf_propagation_transfer_limit_in_bytes"]
    );
}

async function onLxmfPropagationSyncLimitChange() {
    queueConfigSave(
        "propagation_sync_limit",
        async () => {
            await updateConfig({
                lxmf_propagation_sync_limit_in_bytes: mbToBytes(lxmfPropagationSyncLimitInputMb.value),
            });
        },
        1000,
        ["lxmf_propagation_sync_limit_in_bytes"]
    );
}

async function onInboundStampsEnabledChange(enabled) {
    if (!enabled) {
        const cur = Number(config.lxmf_inbound_stamp_cost);
        if (cur > 0) {
            lastRememberedInboundStampCost.value = Math.min(254, cur);
        }
        config.lxmf_inbound_stamp_cost = 0;
        await updateConfig(
            {
                lxmf_inbound_stamp_cost: 0,
            },
            "inbound_stamp_cost_label"
        );
        return;
    }
    const restore = Math.min(254, Math.max(1, Number(lastRememberedInboundStampCost.value) || 8));
    config.lxmf_inbound_stamp_cost = restore;
    await updateConfig(
        {
            lxmf_inbound_stamp_cost: restore,
        },
        "inbound_stamp_cost_label"
    );
}

async function onLxmfInboundStampCostChange() {
    queueConfigSave(
        "inbound_stamp",
        async () => {
            let cost = Number(config.lxmf_inbound_stamp_cost);
            if (!cost || cost < 1) {
                cost = 8;
                config.lxmf_inbound_stamp_cost = cost;
            } else if (cost > 254) {
                cost = 254;
                config.lxmf_inbound_stamp_cost = cost;
            }
            lastRememberedInboundStampCost.value = cost;
            await updateConfig(
                {
                    lxmf_inbound_stamp_cost: cost,
                },
                "inbound_stamp_cost_label"
            );
        },
        1000,
        ["lxmf_inbound_stamp_cost"]
    );
}

async function onLxmfPropagationNodeStampCostChange() {
    queueConfigSave(
        "propagation_stamp",
        async () => {
            await updateConfig(
                {
                    lxmf_propagation_node_stamp_cost: config.lxmf_propagation_node_stamp_cost,
                },
                "propagation_stamp_cost_label"
            );
        },
        1000,
        ["lxmf_propagation_node_stamp_cost"]
    );
}

async function onLxmfPropagationSequentialValidationChange(value) {
    await updateConfig({
        lxmf_propagation_sequential_validation: value,
    });
}

async function onLxmfPropagationStaticPeersBypassChange(value) {
    await updateConfig({
        lxmf_propagation_static_peers_bypass_sequential: value,
    });
}

async function onLxmfPropagationMaxInboundSyncsChange() {
    queueConfigSave(
        "propagation_max_inbound_syncs",
        async () => {
            let v = Number(config.lxmf_propagation_max_inbound_syncs);
            if (!v || v < 1) v = 1;
            else if (v > 64) v = 64;
            config.lxmf_propagation_max_inbound_syncs = v;
            await updateConfig({
                lxmf_propagation_max_inbound_syncs: v,
            });
        },
        1000,
        ["lxmf_propagation_max_inbound_syncs"]
    );
}

async function onLxmfFloodProtectionEnabledChange(value) {
    await updateConfig({
        lxmf_flood_protection_enabled: value,
    });
}

async function onLxmfFloodThresholdChange() {
    queueConfigSave(
        "flood_threshold",
        async () => {
            let v = Number(config.lxmf_flood_threshold_per_minute);
            if (!v || v < 1) v = 30;
            else if (v > 1000) v = 1000;
            config.lxmf_flood_threshold_per_minute = v;
            await updateConfig({
                lxmf_flood_threshold_per_minute: v,
            });
        },
        1000,
        ["lxmf_flood_threshold_per_minute"]
    );
}

async function onLxmfFloodMaxStampCostChange() {
    queueConfigSave(
        "flood_max_cost",
        async () => {
            let v = Number(config.lxmf_flood_max_stamp_cost);
            if (!v || v < 1) v = 24;
            else if (v > 254) v = 254;
            config.lxmf_flood_max_stamp_cost = v;
            await updateConfig({
                lxmf_flood_max_stamp_cost: v,
            });
        },
        1000,
        ["lxmf_flood_max_stamp_cost"]
    );
}

async function onLxmfFloodCooldownChange() {
    queueConfigSave(
        "flood_cooldown",
        async () => {
            let v = Number(config.lxmf_flood_cooldown_seconds);
            if (!v || v < 30) v = 30;
            else if (v > 3600) v = 3600;
            config.lxmf_flood_cooldown_seconds = v;
            await updateConfig({
                lxmf_flood_cooldown_seconds: v,
            });
        },
        1000,
        ["lxmf_flood_cooldown_seconds"]
    );
}

async function onPageArchiverEnabledChangeWrapper(value) {
    config.page_archiver_enabled = value;
    await updateConfig(
        {
            page_archiver_enabled: config.page_archiver_enabled,
        },
        "page_archiver"
    );
}

async function onPageArchiverConfigChange() {
    queueConfigSave(
        "page_archiver",
        async () => {
            await updateConfig(
                {
                    page_archiver_max_versions: config.page_archiver_max_versions,
                    archives_max_storage_gb: config.archives_max_storage_gb,
                },
                "page_archiver"
            );
        },
        1000,
        ["page_archiver_max_versions", "archives_max_storage_gb"]
    );
}

async function onNomadRendererMarkdownToggle(value) {
    config.nomad_render_markdown_enabled = value;
    await updateConfig(
        {
            nomad_render_markdown_enabled: config.nomad_render_markdown_enabled,
        },
        null
    );
}

async function onNomadRendererHtmlToggle(value) {
    config.nomad_render_html_enabled = value;
    await updateConfig(
        {
            nomad_render_html_enabled: config.nomad_render_html_enabled,
        },
        null
    );
}

async function onNomadRendererPlaintextToggle(value) {
    config.nomad_render_plaintext_enabled = value;
    await updateConfig(
        {
            nomad_render_plaintext_enabled: config.nomad_render_plaintext_enabled,
        },
        null
    );
}

async function onNomadMicronWasmToggle(value) {
    const prev = config.nomad_micron_wasm_enabled;
    config.nomad_micron_wasm_enabled = value;
    try {
        const newConfig = await patchServerConfig({ nomad_micron_wasm_enabled: value }, window.api);
        replaceConfigState(newConfig);
        normalizeConfigColors(config);
        syncLxmfTransferLimitInputs();
    } catch (e) {
        config.nomad_micron_wasm_enabled = prev;
        ToastUtils.error(t("common.save_failed"));
        console.log(e);
    }
}

async function onNomadMicronDefaultEngineSelect(ev) {
    const v = ev.target.value === "wasm" ? "wasm" : "js";
    const prev = config.nomad_micron_default_engine === "wasm" ? "wasm" : "js";
    if (v === prev) {
        return;
    }
    try {
        const newConfig = await patchServerConfig({ nomad_micron_default_engine: v }, window.api);
        replaceConfigState(newConfig);
        normalizeConfigColors(config);
        syncLxmfTransferLimitInputs();
    } catch (e) {
        ev.target.value = prev;
        ToastUtils.error(t("common.save_failed"));
        console.log(e);
    }
}

function onMicronWasmOverrideSaved() {
    refreshMicronWasmReleaseInfo();
}

async function refreshMicronWasmReleaseInfo() {
    if (!isMicronWasmBundled()) {
        micronWasmReleaseLabel.value = null;
        micronWasmReleaseIsOverride.value = false;
        return;
    }
    micronWasmReleaseLabel.value = await getEffectiveMicronWasmReleaseLabel();
    try {
        const override = await getMicronWasmRuntimeOverride();
        micronWasmReleaseIsOverride.value = Boolean(override?.wasmBytes);
    } catch {
        micronWasmReleaseIsOverride.value = false;
    }
}

async function onNomadDefaultPagePathChange() {
    await updateConfig(
        {
            nomad_default_page_path: config.nomad_default_page_path,
        },
        null
    );
}

async function onNomadImageLoadingPolicyChange() {
    if (!config) {
        return;
    }
    const policy = String(config.nomad_image_loading_policy || "manual");
    const allowed = ["never", "manual", "auto", "always"];
    const safePolicy = allowed.includes(policy) ? policy : "manual";
    config.nomad_image_loading_policy = safePolicy;
    await updateConfig(
        {
            nomad_image_loading_policy: safePolicy,
        },
        null
    );
}

async function onStrangerAttachmentBlockChange(value) {
    if (!config) return;
    config.block_attachments_from_strangers = value;
    await updateConfig({ block_attachments_from_strangers: value }, "stranger_protection");
}

async function onBlockAllFromStrangersChange(value) {
    if (!config) return;
    config.block_all_from_strangers = value;
    await updateConfig({ block_all_from_strangers: value }, "stranger_protection");
}

async function onShowUnknownContactBannerChange(value) {
    if (!config) return;
    config.show_unknown_contact_banner = value;
    await updateConfig({ show_unknown_contact_banner: value }, "stranger_protection");
}

async function onWarnOnStrangerLinksChange(value) {
    if (!config) return;
    config.warn_on_stranger_links = value;
    await updateConfig({ warn_on_stranger_links: value }, "stranger_protection");
}

async function onLocalMessageAutoDeleteEnabledChange(value) {
    config.local_message_auto_delete_enabled = value;
    await updateConfig({ local_message_auto_delete_enabled: value }, "privacy_data");
}

function onLocalMessageAutoDeleteParamsChange() {
    queueConfigSave(
        "localMessageAutoDelete",
        async () => {
            const { value: v, unit: u } = normalizeRetentionValue(
                config.local_message_auto_delete_value,
                config.local_message_auto_delete_unit
            );
            config.local_message_auto_delete_value = v;
            config.local_message_auto_delete_unit = u;
            await updateConfig(
                {
                    local_message_auto_delete_value: v,
                    local_message_auto_delete_unit: u,
                },
                "privacy_data"
            );
        },
        400,
        ["local_message_auto_delete_value", "local_message_auto_delete_unit"]
    );
}

async function onBanishedEffectEnabledChange(value) {
    config.banished_effect_enabled = value;
    await updateConfig(
        {
            banished_effect_enabled: value,
        },
        "banishment"
    );
}

function onBanishedTextChange(value) {
    config.banished_text = value;
    onBanishedConfigChange();
}

function onBanishedColorChange(value) {
    config.banished_color = value;
    onBanishedConfigChange();
}

async function onBanishedConfigChange() {
    queueConfigSave(
        "banished",
        async () => {
            await updateConfig(
                {
                    banished_text: config.banished_text,
                    banished_color: config.banished_color,
                },
                "banishment"
            );
        },
        1000,
        ["banished_text", "banished_color"]
    );
}

async function onCrawlerEnabledChange(value) {
    await updateConfig(
        {
            crawler_enabled: value,
        },
        "smart_crawler"
    );
}

async function onCrawlerConfigChange() {
    queueConfigSave(
        "crawler",
        async () => {
            await updateConfig(
                {
                    crawler_max_retries: config.crawler_max_retries,
                    crawler_retry_delay_seconds: config.crawler_retry_delay_seconds,
                    crawler_max_concurrent: config.crawler_max_concurrent,
                    crawler_max_hops: config.crawler_max_hops,
                    crawler_max_rtt_ms: config.crawler_max_rtt_ms,
                    crawler_max_depth: config.crawler_max_depth,
                    crawler_max_pages_per_node: config.crawler_max_pages_per_node,
                    crawler_requests_per_day_per_node: config.crawler_requests_per_day_per_node,
                    crawler_refresh_days: config.crawler_refresh_days,
                },
                "smart_crawler"
            );
        },
        1000,
        [
            "crawler_max_retries",
            "crawler_retry_delay_seconds",
            "crawler_max_concurrent",
            "crawler_max_hops",
            "crawler_max_rtt_ms",
            "crawler_max_depth",
            "crawler_max_pages_per_node",
            "crawler_requests_per_day_per_node",
            "crawler_refresh_days",
        ]
    );
}

async function onTelephoneEnabledChange(value) {
    config.telephone_enabled = value;
    try {
        const newConfig = await patchServerConfig({ telephone_enabled: value }, window.api);
        replaceConfigState(configPreservingPendingSaves(newConfig));
        ToastUtils.success(value ? t("call.telephony_enabled") : t("call.telephony_disabled"));
    } catch {
        ToastUtils.error(t("call.failed_to_update_call_settings"));
    }
}

async function onDesktopOpenCallsInSeparateWindowChange(value) {
    config.desktop_open_calls_in_separate_window = value;
    await updateConfig(
        {
            desktop_open_calls_in_separate_window: value,
        },
        "desktop_open_calls_in_separate_window"
    );
}

async function onDesktopHardwareAccelerationEnabledChange(value) {
    config.desktop_hardware_acceleration_enabled = value;
    await updateConfig(
        {
            desktop_hardware_acceleration_enabled: value,
        },
        "desktop_hardware_acceleration_enabled"
    );
}

async function onAuthEnabledChange(value) {
    await updateConfig(
        {
            auth_enabled: value,
        },
        "authentication"
    );
    serverSecurity.auth_enabled = !!value;

    if (value) {
        // if enabled, redirect to setup page if password not set
        // or just to auth page in general
        resolveRouter().push({ name: "auth" });
    }
}

async function onOidcEnabledChange(value) {
    await updateConfig({ oidc_enabled: value }, "oidc_settings");
}

function onOidcSecretChange() {
    oidcSecretDirty.value = true;
    oidcSecretClear.value = false;
    onOidcConfigChange();
}

function clearOidcSecret() {
    oidcClientSecret.value = "";
    oidcSecretDirty.value = false;
    oidcSecretClear.value = true;
    onOidcConfigChange();
}

function onOidcConfigChange() {
    queueConfigSave(
        "oidc",
        async () => {
            const payload = {
                oidc_issuer_url: config.oidc_issuer_url,
                oidc_client_id: config.oidc_client_id,
                oidc_display_name: config.oidc_display_name,
                oidc_scopes: config.oidc_scopes,
            };
            if (oidcSecretClear.value) {
                payload.oidc_client_secret = null;
            } else if (oidcSecretDirty.value && oidcClientSecret.value) {
                // An empty field means unchanged, not cleared. Only an
                // explicit clear action sends null.
                payload.oidc_client_secret = oidcClientSecret.value;
            }
            await updateConfig(payload, "oidc_settings");
            oidcClientSecret.value = "";
            oidcSecretDirty.value = false;
            oidcSecretClear.value = false;
        },
        1000,
        ["oidc_issuer_url", "oidc_client_id", "oidc_display_name", "oidc_scopes", "oidc_client_secret"]
    );
}

async function onGiteaConfigChange() {
    queueConfigSave(
        "gitea",
        async () => {
            await updateConfig(
                {
                    gitea_base_url: config.gitea_base_url,
                },
                "Infrastructure"
            );
        },
        1000,
        ["gitea_base_url"]
    );
}

async function onCspConfigChange() {
    queueConfigSave(
        "csp",
        async () => {
            await updateConfig(
                {
                    csp_extra_connect_src: config.csp_extra_connect_src,
                    csp_extra_img_src: config.csp_extra_img_src,
                    csp_extra_frame_src: config.csp_extra_frame_src,
                    csp_extra_script_src: config.csp_extra_script_src,
                    csp_extra_style_src: config.csp_extra_style_src,
                },
                "csp_settings"
            );
        },
        1000,
        [
            "csp_extra_connect_src",
            "csp_extra_img_src",
            "csp_extra_frame_src",
            "csp_extra_script_src",
            "csp_extra_style_src",
        ]
    );
}

async function onBackupConfigChange() {
    queueConfigSave(
        "backup",
        async () => {
            await updateConfig(
                {
                    backup_max_count: config.backup_max_count,
                },
                "backup_max_count"
            );
        },
        1000,
        ["backup_max_count"]
    );
}

async function flushArchivedPages() {
    if (!(await DialogUtils.confirm(t("settings.flush_archived_pages_confirm")))) {
        return;
    }
    const sent = WebSocketConnection.send(
        JSON.stringify({
            type: "nomadnet.page.archive.flush",
        })
    );
    if (sent) {
        ToastUtils.success(t("settings.archived_pages_flushed"));
    } else {
        ToastUtils.error(t("settings.archived_pages_flush_failed"));
    }
}

async function onIsTransportEnabledChangeWrapper(value) {
    config.is_transport_enabled = value;
    await onIsTransportEnabledChange();
}

async function onIsTransportEnabledChange() {
    const requested = !!config.is_transport_enabled;
    try {
        const response = await applyTransportMode(requested, window.api);
        const data = response?.data;
        if (data && typeof data.transport_enabled === "boolean") {
            config.is_transport_enabled = data.transport_enabled;
        }
        if (data?.message) {
            ToastUtils.success(data.message);
        }
    } catch (e) {
        config.is_transport_enabled = !requested;
        const detail = e?.response?.data?.message || e?.response?.data?.error;
        ToastUtils.error(
            detail || (requested ? t("settings.failed_enable_transport") : t("settings.failed_disable_transport"))
        );
        await getConfig();
    }
    await loadReticulumInstanceSettings();
}

async function reloadRns() {
    if (reloadingRns.value) return;

    try {
        reloadingRns.value = true;
        reloadRnsStatusMessage.value = t("app.reloading_rns");
        ToastUtils.loading(t("app.reloading_rns"), 0, "settings-rns-reload");
        const response = await maintenanceClient.reloadReticulum(window.api);
        if (response?.data?.message) {
            reloadRnsStatusMessage.value = response.data.message;
        }
    } catch (e) {
        const detail = e?.response?.data?.error || e?.response?.data?.message;
        ToastUtils.error(detail || t("settings.failed_reload_reticulum"));
    } finally {
        ToastUtils.dismiss("settings-rns-reload");
        reloadingRns.value = false;
    }
}

async function clearMessages() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearMessages(window.api);
        ToastUtils.success(t("maintenance.messages_cleared"));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function clearDuplicateMessages() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_duplicates_confirm")))) return;
    try {
        const { deleted } = await maintenanceClient.clearDuplicateMessages(window.api);
        ToastUtils.success(t("maintenance.clear_duplicates_done", { count: deleted }));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function clearAnnounces() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearAnnounces(window.api);
        ToastUtils.success(t("maintenance.announces_cleared"));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function clearNomadnetFavorites() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearNomadnetFavorites(window.api);
        ToastUtils.success(t("maintenance.favourites_cleared"));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function clearLxmfIcons() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearLxmfIcons(window.api);
        ToastUtils.success(t("maintenance.lxmf_icons_cleared"));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function clearStickers() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearStickers(window.api);
        ToastUtils.success(t("maintenance.stickers_cleared"));
        await loadStickerCount();
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function loadStickerCount() {
    stickerCount.value = await maintenanceClient.fetchStickerCount(window.api);
}

async function exportStickers() {
    try {
        const response = await window.api.get(apiPath("/stickers/export"));
        const dataStr = JSON.stringify(response.data, null, 2);
        const exportFileDefaultName = `meshchat_stickers_${new Date().toISOString().slice(0, 10)}.json`;
        await DownloadUtils.downloadFile(exportFileDefaultName, new Blob([dataStr], { type: "application/json" }));
        ToastUtils.success(t("stickers.export_done"));
    } catch {
        ToastUtils.error(t("stickers.import_failed"));
    }
}

async function importStickers(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = JSON.parse(e.target.result);
            const response = await window.api.post(apiPath("/stickers/import"), {
                ...data,
                replace_duplicates: stickerImportReplaceDuplicates.value,
            });
            const r = response.data;
            ToastUtils.success(
                t("stickers.import_success", {
                    imported: r.imported ?? 0,
                    skipped_duplicates: r.skipped_duplicates ?? 0,
                    skipped_invalid: r.skipped_invalid ?? 0,
                })
            );
            await loadStickerCount();
        } catch {
            ToastUtils.error(t("stickers.import_failed"));
        }
    };
    reader.readAsText(file);
    event.target.value = "";
}

async function clearGifs() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearGifs(window.api);
        ToastUtils.success(t("maintenance.gifs_cleared"));
        await loadGifCount();
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function loadGifCount() {
    gifCount.value = await maintenanceClient.fetchGifCount(window.api);
}

async function exportGifs() {
    try {
        const response = await window.api.get(apiPath("/gifs/export"));
        const dataStr = JSON.stringify(response.data, null, 2);
        const exportFileDefaultName = `meshchat_gifs_${new Date().toISOString().slice(0, 10)}.json`;
        await DownloadUtils.downloadFile(exportFileDefaultName, new Blob([dataStr], { type: "application/json" }));
        ToastUtils.success(t("gifs.export_done"));
    } catch {
        ToastUtils.error(t("gifs.import_failed"));
    }
}

async function importGifs(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = JSON.parse(e.target.result);
            const response = await window.api.post(apiPath("/gifs/import"), {
                ...data,
                replace_duplicates: gifImportReplaceDuplicates.value,
            });
            const r = response.data;
            ToastUtils.success(
                t("gifs.import_success", {
                    imported: r.imported ?? 0,
                    skipped_duplicates: r.skipped_duplicates ?? 0,
                    skipped_invalid: r.skipped_invalid ?? 0,
                })
            );
            await loadGifCount();
        } catch {
            ToastUtils.error(t("gifs.import_failed"));
        }
    };
    reader.readAsText(file);
    event.target.value = "";
}

async function clearArchives() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearArchives(window.api);
        ToastUtils.success(t("maintenance.archives_cleared"));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function clearReticulumDocs() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearReticulumDocs(window.api);
        ToastUtils.success(t("maintenance.docs_cleared"));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function clearPathTable() {
    if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
    try {
        await maintenanceClient.clearPathTable(window.api);
        ToastUtils.success(t("maintenance.path_table_cleared"));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

async function exportMessages() {
    try {
        const bundle = await maintenanceClient.exportMessagesBundle(window.api);
        const dataStr = JSON.stringify(bundle, null, 2);
        const blob = new Blob([dataStr], { type: "application/json" });
        const exportFileDefaultName = `meshchat_messages_${new Date().toISOString().slice(0, 10)}.json`;
        await DownloadUtils.downloadFile(exportFileDefaultName, blob);
        ToastUtils.success(t("maintenance.export_messages_done"));
    } catch {
        ToastUtils.error(t("common.error"));
    }
}

function triggerImport() {
    (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.importFile.click();
}

async function importMessages(event) {
    const file = event.target.files[0];
    if (!file) return;

    try {
        const { imported } = await importMessagesFromFile(file);
        ToastUtils.success(t("maintenance.import_success", { count: imported }));
    } catch {
        ToastUtils.error(t("maintenance.import_failed"));
    }
    event.target.value = "";
}

async function exportFolders() {
    try {
        const response = await window.api.get(apiPath("/lxmf/folders/export"));
        const dataStr = JSON.stringify(response.data, null, 2);
        const blob = new Blob([dataStr], { type: "application/json" });
        const exportFileDefaultName = `meshchat_folders_${new Date().toISOString().slice(0, 10)}.json`;
        await DownloadUtils.downloadFile(exportFileDefaultName, blob);
        ToastUtils.success(t("settings.folders_exported"));
    } catch {
        ToastUtils.error(t("settings.failed_export_folders"));
    }
}

function triggerFolderImport() {
    (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.importFolderFile.click();
}

async function importFolders(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = JSON.parse(e.target.result);
            if (!data.folders || !data.mappings) throw new Error("Invalid file format");

            await window.api.post(apiPath("/lxmf/folders/import"), data);
            ToastUtils.success(t("settings.folders_imported"));
        } catch {
            ToastUtils.error(t("settings.failed_import_folders"));
        }
    };
    reader.readAsText(file);
    // Reset input
    event.target.value = "";
}

function normalizeNomadnetFavouritesLayoutShape(layout) {
    return normalizeNomadFavouritesLayout(layout);
}

function parseNomadnetFavouritesImportData(data) {
    if (!data || typeof data !== "object") {
        return null;
    }
    if (data.format === "meshchatx/nomadnet_favourites/v1" && data.layout && typeof data.layout === "object") {
        const layout = normalizeNomadnetFavouritesLayoutShape(data.layout);
        return layout ? { kind: "full", layout } : null;
    }
    if (data.format === "meshchatx/nomadnet_favourites_section/v1") {
        const sec = data.section;
        if (!sec || typeof sec.id !== "string") {
            return null;
        }
        return { kind: "section", payload: data };
    }
    const layout = normalizeNomadnetFavouritesLayoutShape(data);
    return layout ? { kind: "full", layout } : null;
}

async function mergeNomadnetFavouritesSectionImport(payload) {
    const sec = payload.section;
    const hashes = Array.isArray(payload.destination_hashes)
        ? payload.destination_hashes.filter((h) => typeof h === "string")
        : [];
    const loaded = await loadNomadFavouritesLayout(window.api);
    let base = loaded || { sections: [], sectionOrder: [], favouritesBySection: {} };
    const sections = [...base.sections];
    const sectionOrder = [...base.sectionOrder];
    const favouritesBySection = { ...base.favouritesBySection };
    const idx = sections.findIndex((s) => s.id === sec.id);
    const sectionObj = {
        id: sec.id,
        name: typeof sec.name === "string" && sec.name.trim() !== "" ? sec.name : t("nomadnet.favourites"),
        collapsed: sec.collapsed === true,
    };
    if (idx === -1) {
        sections.push(sectionObj);
        if (!sectionOrder.includes(sec.id)) {
            sectionOrder.push(sec.id);
        }
    } else {
        sections[idx] = { ...sections[idx], ...sectionObj };
    }
    favouritesBySection[sec.id] = hashes;
    const merged = normalizeNomadnetFavouritesLayoutShape({
        sections,
        sectionOrder,
        favouritesBySection,
    });
    if (!merged) {
        throw new Error("invalid layout");
    }
    await saveNomadFavouritesLayout(window.api, merged);
}

async function exportNomadnetFavouritesLayout() {
    let layout = { sections: [], sectionOrder: [], favouritesBySection: {} };
    try {
        const loaded = await loadNomadFavouritesLayout(window.api);
        if (loaded) {
            layout = loaded;
        }
    } catch {
        // keep empty layout
    }
    let favourites = [];
    try {
        const response = await window.api.get(apiPath("/favourites"));
        favourites = response.data.favourites || [];
    } catch {
        // continue without favourite records
    }
    const body = {
        format: "meshchatx/nomadnet_favourites/v1",
        exported_at: new Date().toISOString(),
        favourites,
        layout,
    };
    const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
    try {
        await DownloadUtils.downloadFile(
            `meshchat_nomadnet_favourites_${new Date().toISOString().slice(0, 10)}.json`,
            blob
        );
        ToastUtils.success(t("maintenance.nomadnet_favourites_exported"));
    } catch {
        ToastUtils.error(t("maintenance.nomadnet_favourites_export_failed"));
    }
}

function triggerNomadnetFavouritesImport() {
    (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.nomadnetFavouritesImportFile.click();
}

function importNomadnetFavouritesLayoutFile(event) {
    const file = event.target.files[0];
    if (!file) {
        return;
    }
    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const data = JSON.parse(e.target.result);
            const parsed = parseNomadnetFavouritesImportData(data);
            if (!parsed) {
                throw new Error("invalid file");
            }
            if (Array.isArray(data.favourites) && data.favourites.length > 0) {
                await window.api.post(apiPath("/favourites/import"), {
                    favourites: data.favourites,
                });
            }
            if (parsed.kind === "full") {
                await saveNomadFavouritesLayout(window.api, parsed.layout);
            } else if (parsed.kind === "section") {
                await mergeNomadnetFavouritesSectionImport(parsed.payload);
            } else {
                throw new Error("invalid file");
            }
            GlobalEmitter.emit(EMITTER_EVENTS.NOMADNET_FAVOURITES_LAYOUT_IMPORTED);
            ToastUtils.success(t("maintenance.nomadnet_favourites_imported"));
        } catch {
            ToastUtils.error(t("maintenance.nomadnet_favourites_import_failed"));
        }
    };
    reader.readAsText(file);
    event.target.value = "";
}

defineExpose({
    activeSettingsTab,
    allSelfTestChecksPassed,
    androidEffectiveBackendUrl,
    androidRemoteBackendActive,
    androidRemoteBackendUrl,
    androidShellPrivacy,
    applyAndroidRemoteBackend,
    applyBatteryBitrateLimitsNow,
    applyRouteTarget,
    batteryBitrateBusy,
    batteryInterfaceRows,
    batterySaver,
    bytesToMb,
    cancelConfigSave,
    cancelPendingConfigSaves,
    clearAndroidRemoteBackend,
    clearAnnounces,
    clearArchives,
    clearDuplicateMessages,
    clearGifs,
    clearLxmfIcons,
    clearMessages,
    clearNomadnetFavorites,
    clearOidcSecret,
    clearPathTable,
    clearPreferredPropagationNodeHash,
    clearReticulumDocs,
    clearSettingsSearch,
    clearStickers,
    config,
    configPreservingPendingSaves,
    configStore,
    copyRpcConfigSnippet,
    copyValue,
    deleteShortcut,
    desktopCloseSettings,
    displayedRpcConfigSnippet,
    effectiveSettingsTab,
    exportFolders,
    exportGifs,
    exportMessages,
    exportNomadnetFavouritesLayout,
    exportOldMessagesArchive,
    exportStickers,
    exposureAckFirewall,
    exposureAckVpn,
    flushArchivedPages,
    flushPendingConfigSaves,
    formatByteSize,
    getConfig,
    getKeyboardShortcuts,
    getServerSecurity,
    getShortcutKeys,
    getTrustedTelemetryPeers,
    gifCount,
    gifImportReplaceDuplicates,
    hasSearchResults,
    importFolders,
    importGifs,
    importMessages,
    importNomadnetFavouritesLayoutFile,
    importStickers,
    inboundStampsEnabled,
    isAndroidLocationSourceAvailable,
    isMeshChatXAndroid,
    isSelfTestReasonExpanded,
    lastRememberedInboundStampCost,
    loadAndroidShellPrivacy,
    loadBatteryInterfaceRows,
    loadBatterySaverPrefsFromStorage,
    loadDesktopCloseSettings,
    loadExposureAcknowledgements,
    loadGifCount,
    loadReticulumInstanceSettings,
    loadScreenSecuritySettings,
    loadStickerCount,
    loadVisualiserDisplayPrefsFromStorage,
    lxmfIncomingDeliveryCustomAmount,
    lxmfIncomingDeliveryCustomUnit,
    lxmfIncomingDeliveryPreset,
    lxmfPropagationSyncLimitInputMb,
    lxmfPropagationTransferLimitInputMb,
    maintenanceActions,
    mapOverlayLimitFields,
    matchesSearch,
    mbToBytes,
    mergeNomadnetFavouritesSectionImport,
    messageAgeFilterParams,
    messageAgePurgeBeforeDate,
    messageAgePurgeBusy,
    messageAgePurgeDays,
    messageAgePurgeMode,
    messageAgePurgePreviewCount,
    messageAgePurgePreviewLoading,
    messageIconPreviewStyle,
    micronWasmBundledInBuild,
    micronWasmReleaseIsOverride,
    micronWasmReleaseLabel,
    micronWasmUpdateModalOpen,
    normalizeNomadnetFavouritesLayoutShape,
    oidcClientSecret,
    oidcRedirectUri,
    oidcSecretClear,
    oidcSecretDirty,
    onAccentColorChange,
    onAllowAutoResendingFailedMessagesWithAttachmentsChange,
    onAllowAutoResendingFailedMessagesWithAttachmentsChangeWrapper,
    onAnnounceLimitsChange,
    onAnnounceStoreToggle,
    onAppSidebarLayoutChange,
    onAuthEnabledChange,
    onAutoResendFailedMessagesWhenAnnounceReceivedChange,
    onAutoResendFailedMessagesWhenAnnounceReceivedChangeWrapper,
    onAutoSendFailedMessagesToPropagationNodeChange,
    onAutoSendFailedMessagesToPropagationNodeChangeWrapper,
    onBackupConfigChange,
    onBanishedColorChange,
    onBanishedConfigChange,
    onBanishedEffectEnabledChange,
    onBanishedTextChange,
    onBatteryBitrateLimitChange,
    onBatterySaverEnabledChange,
    onBlockAllFromStrangersChange,
    onConfigEvent,
    onCrawlerConfigChange,
    onCrawlerEnabledChange,
    onCspConfigChange,
    onCustomCanvasColorChange,
    onCustomSurfaceColorChange,
    onDeliveryHelptipsEnabledChange,
    onDeliveryHelptipsEnabledChangeWrapper,
    onDesktopCloseBehaviorChange,
    onDesktopHardwareAccelerationEnabledChange,
    onDesktopOpenCallsInSeparateWindowChange,
    onDesktopTrayEnabledChange,
    onDetailedOutboundSendStatusChange,
    onDisplayNameBlur,
    onDisplayNameChange,
    onEnableRemoteManagementChange,
    onGiteaConfigChange,
    onIdentitySwitched,
    onInboundStampsEnabledChange,
    onInstanceNameChange,
    onIsTransportEnabledChange,
    onIsTransportEnabledChangeWrapper,
    onKeyboardShortcutsEvent,
    onLanguageChange,
    onLanguageSectionChange,
    onLimitedBandwidthEnabledChange,
    onLiveTransportModeChange,
    onLocalHopsDeltaChange,
    onLocalMessageAutoDeleteEnabledChange,
    onLocalMessageAutoDeleteParamsChange,
    onLxmfFloodCooldownChange,
    onLxmfFloodMaxStampCostChange,
    onLxmfFloodProtectionEnabledChange,
    onLxmfFloodThresholdChange,
    onLxmfInboundStampCostChange,
    onLxmfIncomingDeliveryCustomChange,
    onLxmfIncomingDeliveryPresetChange,
    onLxmfLocalPropagationNodeEnabledChange,
    onLxmfLocalPropagationNodeEnabledChangeWrapper,
    onLxmfPreferredPropagationNodeAutoSelectChange,
    onLxmfPreferredPropagationNodeAutoSyncIntervalSecondsChange,
    onLxmfPreferredPropagationNodeDestinationHashChange,
    onLxmfPropagationMaxInboundSyncsChange,
    onLxmfPropagationNodeStampCostChange,
    onLxmfPropagationSequentialValidationChange,
    onLxmfPropagationStaticPeersBypassChange,
    onLxmfPropagationSyncLimitChange,
    onLxmfPropagationTransferLimitChange,
    onMapOverlayLimitChange,
    onMessageBubbleColorChange,
    onMessageFontSizeChange,
    onMessageIconSizeChange,
    onMessageTimestampGroupingChange,
    onMessagesMultiPaneEnabledChange,
    onMessagesSidebarPositionChange,
    onMicronWasmOverrideSaved,
    onMultiSessionWarningChange,
    onNomadDefaultPagePathChange,
    onNomadHistoryEnabledChange,
    onNomadImageLoadingPolicyChange,
    onNomadMicronDefaultEngineSelect,
    onNomadMicronWasmToggle,
    onNomadPrivateTabsEnabledChange,
    onNomadRendererHtmlToggle,
    onNomadRendererMarkdownToggle,
    onNomadRendererPlaintextToggle,
    onNomadTabsEnabledChange,
    onOidcConfigChange,
    onOidcEnabledChange,
    onOidcSecretChange,
    onOutboundTransferProgressEnabledChange,
    onPageArchiverConfigChange,
    onPageArchiverEnabledChangeWrapper,
    onPreferredPropagationNodePaste,
    onPrivacyModeChange,
    onReloadStatusEvent,
    onRespondToProbesChange,
    onRrcEnabledChange,
    onRrcUnreadBadgesEnabledChange,
    onScreenSecurityChange,
    onSettingsMgmtIdentityHash,
    onSettingsModeChange,
    onSettingsNavSelect,
    onSettingsSearchCompositionEnd,
    onSettingsSearchHotkey,
    onSettingsSearchInput,
    onShareInstanceChange,
    onSharedInstanceTypeChange,
    onShowSuggestedCommunityInterfacesChange,
    onShowSuggestedCommunityInterfacesChangeWrapper,
    onShowUnknownContactBannerChange,
    onStrangerAttachmentBlockChange,
    onTelephoneEnabledChange,
    onThemeChange,
    onThemePresetChange,
    onTuningChange,
    onUiCustomFontChange,
    onUiFontFamilyChange,
    onUiGlassEnabledChange,
    onUiTransparencyChange,
    onVisualiserRendererChange,
    onVisualiserShowDisabledChange,
    onVisualiserShowDiscoveredChange,
    onVisualiserViewModeChange,
    onWarnOnStrangerLinksChange,
    onWebUiAllowlistChange,
    onWebsocketMessage,
    onWebtransportSidecarChange,
    onWindowResize,
    parseNomadnetFavouritesImportData,
    pastePreferredPropagationNodeHash,
    patchBatterySaver,
    patchReticulumInstance,
    pendingConfigSaveKeys,
    persistExposureAcknowledgements,
    previewTextStyle,
    purgeOldMessages,
    queueConfigSave,
    refreshMessageAgePurgePreview,
    refreshMicronWasmReleaseInfo,
    reloadRns,
    reloadRnsStatusMessage,
    reloadingRns,
    remoteManagementAllowedText,
    resetAppearanceDefaults,
    restoreBatteryBitrateLimitsNow,
    reticulumInstance,
    reticulumInstanceSaving,
    revokeTelemetryTrust,
    rpcKeyVisible,
    runSelfTest,
    safeConfig,
    sanitizeColorConfigFields,
    saveAndroidBlockScreenshots,
    saveAndroidClearClipboardOnBackground,
    savePreferredPropagationNodeHash,
    saveRemoteManagementAllowed,
    saveShortcut,
    saveTimeouts,
    screenSecurityEnabled,
    screenSecuritySaving,
    searchQuery,
    searchTabFilter,
    sectionAvailable,
    sectionKeywords,
    sectionMatchesQuery,
    sectionSearchTexts,
    selectSettingsTab,
    selfTestChecks,
    selfTestExpandedReasons,
    selfTestResults,
    selfTestRunning,
    serverSecurity,
    settingsMgmtIdentityHash,
    settingsMgmtIdentityPath,
    settingsMode,
    settingsNavActiveTab,
    settingsSearchActive,
    settingsSearchDisplay,
    settingsSearchMatchCounts,
    settingsSearchMatchTotal,
    settingsSearchMatchedKeys,
    shareAndroidApk,
    shortcuts,
    shortcutsExpanded,
    showSection,
    showWindowsScreenSecurity,
    stickerCount,
    stickerImportReplaceDuplicates,
    syncLxmfTransferLimitInputs,
    toggleSelfTestReason,
    triggerFolderImport,
    triggerImport,
    triggerNomadnetFavouritesImport,
    trustedTelemetryPeers,
    updateConfig,
    visualiserRenderer,
    visualiserShowDisabledInterfaces,
    visualiserShowDiscoveredInterfaces,
    visualiserViewMode,
    get $i18n() {
        return exposeI18n.value;
    },
    set $i18n(value) {
        exposeI18n.value = value;
    },
    $refs: instance?.proxy?.$refs,
});
</script>

<style scoped>
@reference "../../style.css";
/*
 * Shared settings chrome is used by extracted section components.
 * :deep is required so scoped styles still reach their markup.
 */
:deep(.settings-section) {
    @apply w-full border-b border-sem-border py-6 sm:py-8 flex flex-col break-inside-avoid;
}
:deep(.settings-section--hero) {
    @apply border-b border-sem-border py-6 sm:py-8;
}
:deep(.settings-section__header) {
    @apply flex items-center justify-between gap-3 pb-4 border-b border-sem-border;
}
:deep(.settings-section__header h2) {
    @apply text-lg font-semibold text-sem-fg;
}
:deep(.settings-section__header p) {
    @apply text-sm text-sem-fg-muted;
}
:deep(.settings-section__eyebrow) {
    @apply text-xs uppercase tracking-wide text-sem-fg-muted;
}
:deep(.settings-section__body) {
    @apply pt-4 text-sem-fg;
}
:deep(.input-field) {
    @apply bg-sem-surface-muted border border-sem-border text-sm rounded-2xl focus:ring-2 focus:ring-sem-focus focus:border-sem-focus-border block w-full p-2.5 text-sem-fg transition;
}
:deep(.btn-maintenance) {
    @apply w-full px-4 py-3 rounded-2xl border transition flex items-center justify-between;
}
:deep(.setting-toggle) {
    @apply relative flex flex-row-reverse items-start gap-3 rounded-2xl border border-sem-border bg-sem-surface px-3 py-3;
}
:deep(.setting-toggle > label) {
    @apply shrink-0 self-center;
}
:deep(.setting-toggle .sr-only) {
    @apply absolute w-px h-px p-0 -m-px overflow-hidden whitespace-nowrap border-0;
}
:deep(.setting-toggle__label) {
    @apply flex-1 min-w-0 flex flex-col gap-0.5;
}
:deep(.setting-toggle__title) {
    @apply text-sm font-semibold text-sem-fg wrap-break-word leading-snug;
}
:deep(.setting-toggle__description) {
    @apply text-xs sm:text-sm text-sem-fg-muted wrap-break-word leading-snug;
}
:deep(.setting-toggle__hint) {
    @apply text-xs text-sem-fg-muted wrap-break-word;
}
:deep(.info-callout) {
    @apply rounded-2xl border border-sem-info dark:border-sem-info bg-sem-info/15 dark:bg-sem-info/15 px-3 py-3 text-blue-900 dark:text-blue-100;
}
:deep(.monospace-field) {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Roboto Mono", monospace;
}
:deep(.address-card) {
    @apply relative border border-sem-border py-3 px-3 sm:rounded-xl sm:bg-sem-surface-muted/40 space-y-2;
}
:deep(.address-card__label) {
    @apply text-xs uppercase tracking-wide text-sem-fg-muted;
}
:deep(.address-card__value) {
    @apply text-sm text-sem-fg wrap-anywhere pr-16;
}
:deep(.address-card__action) {
    @apply absolute top-3 right-3 inline-flex items-center gap-1 rounded-full border border-sem-border px-3 py-1 text-xs font-semibold text-sem-fg bg-sem-surface hover:border-sem-accent transition;
}
.fade-enter-active,
.fade-leave-active {
    transition: opacity 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}
.settings-panel {
    @apply flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-8;
}
.settings-panel__content {
    @apply flex-1 min-w-0 flex flex-col;
}
.settings-panel__content :deep(.settings-section) {
    @apply border-b border-sem-border py-6 sm:py-8 first:pt-0;
}
.settings-panel__content :deep(.settings-section:last-child) {
    @apply border-b-0;
}
</style>
