<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="robot"
            :title="$t('tools.bots.title')"
            :description="$t('tools.bots.description')"
            accent="blue"
        />
        <div
            class="flex-1 overflow-y-auto w-full px-3 sm:px-4 md:px-5 lg:px-8 py-4 sm:py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <div class="space-y-8 w-full max-w-4xl mx-auto">
                <div class="space-y-6">
                    <div class="space-y-4">
                        <h3 class="text-lg font-semibold text-sem-fg">
                            {{ $t("bots.create_new_bot") }}
                        </h3>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                            <div
                                v-for="template in templates"
                                :key="template.id"
                                class="relative rounded-lg border border-sem-border bg-sem-surface p-4 hover:border-sem-info dark:hover:border-sem-info transition cursor-pointer flex flex-col justify-between min-h-[140px] pr-12"
                                @click="openSetup(template)"
                            >
                                <div class="flex items-start gap-3 min-w-0">
                                    <LxmfUserIcon
                                        v-if="template.default_icon && template.default_icon.icon_name"
                                        :icon-name="template.default_icon.icon_name"
                                        :icon-foreground-colour="template.default_icon.fg_color"
                                        :icon-background-colour="template.default_icon.bg_color"
                                        icon-class="size-9 shrink-0"
                                    />
                                    <div class="min-w-0">
                                        <div class="font-bold text-sem-fg">{{ template.name }}</div>
                                        <div class="text-sm text-sem-fg-muted mt-1">
                                            {{ template.description }}
                                        </div>
                                    </div>
                                </div>
                                <div
                                    class="absolute bottom-3 right-3 p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-sem-fg hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors pointer-events-none"
                                >
                                    <MaterialDesignIcon icon-name="chevron-right" class="size-6" />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="space-y-4">
                        <h3 class="text-lg font-semibold text-sem-fg">
                            {{ $t("bots.saved_bots") }}
                        </h3>
                        <div v-if="bots.length === 0" class="text-sm text-sem-fg-muted italic">
                            {{ $t("bots.no_bots_running") }}
                        </div>
                        <div v-else class="space-y-2 sm:space-y-3">
                            <div
                                v-for="bot in bots"
                                :key="bot.id"
                                :class="[
                                    'relative rounded-lg border border-sem-border bg-sem-surface p-3 sm:p-4',
                                    editingBotId === bot.id ? 'pr-28 sm:pr-40' : 'pr-10 sm:pr-12',
                                ]"
                            >
                                <div
                                    class="absolute top-2 right-2 flex flex-wrap items-center justify-end gap-0.5 z-10 max-w-[min(100%,calc(100%-2rem))]"
                                >
                                    <button
                                        v-if="lxmfAddressFor(bot)"
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-info dark:hover:text-sem-info hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.chat_with_bot')"
                                        @click="openChatWithBot(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="message-text" class="size-5" />
                                    </button>
                                    <button
                                        v-if="bot.running"
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-amber-600 dark:hover:text-sem-warning hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.force_announce')"
                                        @click="forceAnnounce(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="bullhorn" class="size-5" />
                                    </button>
                                    <button
                                        v-if="bot.running"
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-info dark:hover:text-sem-info hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.restart_bot')"
                                        @click="restartExisting(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="refresh" class="size-5" />
                                    </button>
                                    <button
                                        v-if="bot.running"
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-red-600 dark:hover:text-sem-danger hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.stop_bot')"
                                        @click="stopBot(bot.id)"
                                    >
                                        <MaterialDesignIcon icon-name="stop" class="size-5" />
                                    </button>
                                    <button
                                        v-if="!bot.running"
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-success dark:hover:text-sem-success hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.start_bot')"
                                        @click="startExisting(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="play" class="size-5" />
                                    </button>
                                    <button
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-info dark:hover:text-sem-info hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.view_process_log')"
                                        @click="openProcessLog(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="bug-outline" class="size-5" />
                                    </button>
                                    <button
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-fuchsia-600 dark:hover:text-fuchsia-400 hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.edit_icon')"
                                        @click="openIconEditor(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="palette" class="size-5" />
                                    </button>
                                    <button
                                        v-if="(bot.template_id || bot.template) === 'custom'"
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.edit_custom_commands')"
                                        @click="openCustomEditor(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="format-list-bulleted" class="size-5" />
                                    </button>
                                    <button
                                        v-if="(bot.template_id || bot.template) === 'rrc'"
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-success dark:hover:text-sem-success hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.edit_rrc')"
                                        @click="openRrcEditor(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="access-point" class="size-5" />
                                    </button>
                                    <button
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.edit_lxmf_config')"
                                        @click="openLxmfConfig(bot)"
                                    >
                                        <MaterialDesignIcon icon-name="cog" class="size-5" />
                                    </button>
                                    <button
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.export_identity')"
                                        @click="exportIdentity(bot.id)"
                                    >
                                        <MaterialDesignIcon icon-name="export" class="size-5" />
                                    </button>
                                    <button
                                        type="button"
                                        class="p-2 rounded-lg text-sem-fg-muted hover:text-red-600 dark:hover:text-sem-danger hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 transition-colors"
                                        :title="$t('bots.delete_bot')"
                                        @click="deleteBot(bot.id)"
                                    >
                                        <MaterialDesignIcon icon-name="delete" class="size-5" />
                                    </button>
                                </div>

                                <div class="flex items-start gap-3 min-w-0">
                                    <LxmfUserIcon
                                        v-if="displayIconFor(bot)"
                                        :icon-name="displayIconFor(bot).icon_name"
                                        :icon-foreground-colour="displayIconFor(bot).fg_color"
                                        :icon-background-colour="displayIconFor(bot).bg_color"
                                        icon-class="size-10"
                                    />
                                    <div v-else class="p-2 bg-sem-info/15 rounded-lg shrink-0">
                                        <MaterialDesignIcon icon-name="robot" class="size-6 text-sem-accent" />
                                    </div>
                                    <div class="min-w-0 flex-1 space-y-1.5 sm:pr-2">
                                        <div
                                            class="flex items-center gap-1 min-w-0"
                                            :class="
                                                editingBotId === bot.id
                                                    ? 'max-w-[min(100%,14rem)] sm:max-w-[16rem]'
                                                    : ''
                                            "
                                        >
                                            <template v-if="editingBotId === bot.id">
                                                <input
                                                    v-model="editingNameDraft"
                                                    type="text"
                                                    class="input-field text-xs py-1 h-8 px-2 min-w-0 flex-1 max-w-40 sm:max-w-48"
                                                    maxlength="256"
                                                    @keydown.enter.prevent="saveBotName(bot)"
                                                    @keydown.escape="cancelEditName"
                                                />
                                                <button
                                                    type="button"
                                                    class="p-1 rounded-lg text-sem-fg-muted hover:text-sem-success hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 shrink-0"
                                                    :title="$t('common.save')"
                                                    @click="saveBotName(bot)"
                                                >
                                                    <MaterialDesignIcon icon-name="check" class="size-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    class="p-1 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 shrink-0"
                                                    :title="$t('common.cancel')"
                                                    @click="cancelEditName"
                                                >
                                                    <MaterialDesignIcon icon-name="close" class="size-4" />
                                                </button>
                                            </template>
                                            <template v-else>
                                                <span class="font-bold text-sem-fg truncate">{{ bot.name }}</span>
                                                <button
                                                    type="button"
                                                    class="p-1.5 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-sem-fg hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 shrink-0"
                                                    :title="$t('bots.edit_name')"
                                                    @click="startEditName(bot)"
                                                >
                                                    <MaterialDesignIcon icon-name="pencil" class="size-4" />
                                                </button>
                                            </template>
                                        </div>
                                        <div class="flex items-center gap-2 text-[11px] text-sem-fg-muted">
                                            <span
                                                class="inline-block size-2 rounded-full shrink-0"
                                                :class="bot.running ? 'bg-sem-success' : 'bg-gray-400 dark:bg-gray-500'"
                                            ></span>
                                            <span>{{
                                                bot.running ? $t("bots.status_running") : $t("bots.status_stopped")
                                            }}</span>
                                            <span v-if="bot.running && bot.uptime_seconds != null"
                                                >&middot; {{ $t("bots.uptime") }}
                                                {{ formatUptime(bot.uptime_seconds) }}</span
                                            >
                                        </div>
                                        <div
                                            v-if="bot.rrc && bot.rrc.hub"
                                            class="text-[11px] text-sem-fg-muted min-w-0"
                                        >
                                            <span class="font-mono break-all"
                                                >{{ $t("bots.rrc_hub") }}: {{ bot.rrc.hub }}</span
                                            >
                                            <span v-if="rrcRoomsFor(bot).length">
                                                &middot;
                                                {{
                                                    rrcRoomsFor(bot)
                                                        .map((r) => "#" + r)
                                                        .join(", ")
                                                }}</span
                                            >
                                        </div>
                                        <div v-if="customCommandCount(bot)" class="text-[11px] text-sem-fg-muted">
                                            {{
                                                $t("bots.custom_command_count", {
                                                    count: customCommandCount(bot),
                                                })
                                            }}
                                        </div>
                                        <dl class="space-y-2.5 text-[11px] text-sem-fg-muted min-w-0">
                                            <div class="min-w-0">
                                                <dt
                                                    class="text-[10px] font-semibold uppercase tracking-wide text-sem-fg-muted mb-1"
                                                >
                                                    {{ $t("bots.lxmf_address") }}
                                                </dt>
                                                <dd class="m-0 min-w-0">
                                                    <button
                                                        v-if="lxmfAddressFor(bot)"
                                                        type="button"
                                                        class="font-mono text-[11px] break-all text-left w-full max-w-full text-sem-fg hover:underline leading-snug"
                                                        @click="copyLxmfAddress(bot)"
                                                    >
                                                        {{ lxmfAddressFor(bot) }}
                                                    </button>
                                                    <span v-else class="text-sem-fg-muted">{{
                                                        $t("bots.address_pending")
                                                    }}</span>
                                                </dd>
                                            </div>
                                            <div class="min-w-0">
                                                <dt
                                                    class="text-[10px] font-semibold uppercase tracking-wide text-sem-fg-muted mb-1"
                                                >
                                                    {{ $t("bots.last_announce") }}
                                                </dt>
                                                <dd class="m-0 text-sem-fg leading-snug">
                                                    <span v-if="bot.last_announce_at">{{
                                                        formatRelativeSince(bot.last_announce_at)
                                                    }}</span>
                                                    <span v-else-if="lxmfAddressFor(bot)">{{
                                                        $t("bots.never_announced")
                                                    }}</span>
                                                    <span v-else>-</span>
                                                </dd>
                                            </div>
                                        </dl>
                                        <div
                                            v-if="botLastError(bot)"
                                            class="rounded-lg border border-sem-danger dark:border-sem-danger bg-sem-danger/15 dark:bg-sem-danger/15 px-2.5 py-2 text-[11px] text-sem-danger dark:text-red-100"
                                        >
                                            <div class="font-semibold flex items-center gap-1.5">
                                                <MaterialDesignIcon
                                                    icon-name="alert-circle-outline"
                                                    class="size-4 shrink-0 opacity-90"
                                                />
                                                {{ $t("bots.last_error_heading") }}
                                            </div>
                                            <pre
                                                class="mt-1.5 m-0 whitespace-pre-wrap wrap-break-word font-mono text-[10px] leading-relaxed text-red-800/95 dark:text-red-100/90"
                                                >{{ botLastError(bot) }}</pre>
                                        </div>
                                        <div class="text-[10px] text-sem-fg-muted pt-0.5">
                                            {{ bot.template_id || bot.template }}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="processLogModalBot"
            class="fixed inset-0 z-100 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
            @click.self="closeProcessLog"
        >
            <div
                class="w-full sm:max-w-3xl flex flex-col max-sm:h-[92dvh] max-sm:max-h-[92dvh] sm:max-h-[90vh] rounded-t-2xl sm:rounded-lg border border-sem-border bg-sem-surface shadow-xl touch-pan-y min-h-0"
            >
                <div class="flex justify-between items-start gap-2 p-3 sm:p-5 border-b border-sem-border shrink-0">
                    <div class="min-w-0 pr-2">
                        <h3 class="text-lg sm:text-xl font-bold text-sem-fg">
                            {{ $t("bots.process_log_title") }}
                        </h3>
                        <p class="text-sm text-sem-fg-muted mt-0.5 truncate">
                            {{ processLogModalBot.name }}
                        </p>
                        <p v-if="processLogTruncated" class="text-xs text-sem-warning mt-1">
                            {{ $t("bots.process_log_truncated") }}
                        </p>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                            :title="$t('bots.copy_process_log')"
                            :disabled="!processLogText"
                            @click="copyProcessLog"
                        >
                            <MaterialDesignIcon icon-name="content-copy" class="size-5" />
                        </button>
                        <button
                            type="button"
                            class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                            @click="closeProcessLog"
                        >
                            <MaterialDesignIcon icon-name="close" class="size-5" />
                        </button>
                    </div>
                </div>
                <div class="flex-1 min-h-0 flex flex-col p-2 sm:p-5 pt-2 sm:pt-2">
                    <div
                        v-if="processLogLoading"
                        class="flex items-center justify-center py-16 text-sem-fg-muted text-sm"
                    >
                        {{ $t("bots.process_log_loading") }}
                    </div>
                    <div
                        v-else
                        class="flex-1 min-h-0 max-sm:min-h-[55dvh] sm:min-h-[12rem] overflow-auto rounded-lg border border-sem-border bg-sem-surface-muted touch-pan-x"
                    >
                        <pre
                            class="bots-process-log-text m-0 min-h-full w-max min-w-full p-2 sm:p-3 font-mono text-sem-fg whitespace-pre select-text"
                            >{{ processLogDisplayText }}</pre>
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="iconModalBot"
            class="fixed inset-0 z-100 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
            @click.self="closeIconEditor"
        >
            <div
                class="w-full sm:max-w-lg rounded-t-2xl sm:rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
                <div class="flex justify-between items-start gap-2">
                    <div class="min-w-0 pr-2">
                        <h3 class="text-lg sm:text-xl font-bold text-sem-fg">
                            {{ $t("bots.icon_modal_title") }}
                        </h3>
                        <p class="text-sm text-sem-fg-muted mt-0.5 truncate">
                            {{ iconModalBot.name }}
                        </p>
                    </div>
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                        @click="closeIconEditor"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>

                <LxmfIconEditor v-model="iconDraft" />

                <p v-if="iconModalBot.running" class="text-xs text-sem-warning">
                    {{ $t("bots.restart_hint_generic") }}
                </p>

                <div class="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                        @click="closeIconEditor"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-6" />
                    </button>
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-success hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 disabled:opacity-40"
                        :disabled="iconSaving"
                        @click="saveIcon"
                    >
                        <span
                            v-if="iconSaving"
                            class="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"
                        ></span>
                        <MaterialDesignIcon v-else icon-name="check" class="size-6" />
                    </button>
                </div>
            </div>
        </div>

        <div
            v-if="customModalBot"
            class="fixed inset-0 z-100 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
            @click.self="closeCustomEditor"
        >
            <div
                class="w-full sm:max-w-lg rounded-t-2xl sm:rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
                <div class="flex justify-between items-start gap-2">
                    <div class="min-w-0 pr-2">
                        <h3 class="text-lg sm:text-xl font-bold text-sem-fg">
                            {{ $t("bots.custom_modal_title") }}
                        </h3>
                        <p class="text-sm text-sem-fg-muted mt-0.5 truncate">
                            {{ customModalBot.name }}
                        </p>
                    </div>
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                        @click="closeCustomEditor"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>

                <BotCustomCommandsEditor v-model="customDraft" />

                <p v-if="customModalBot.running" class="text-xs text-sem-warning">
                    {{ $t("bots.restart_hint_generic") }}
                </p>

                <div class="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                        @click="closeCustomEditor"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-6" />
                    </button>
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-success hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 disabled:opacity-40"
                        :disabled="customSaving"
                        @click="saveCustom"
                    >
                        <span
                            v-if="customSaving"
                            class="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"
                        ></span>
                        <MaterialDesignIcon v-else icon-name="check" class="size-6" />
                    </button>
                </div>
            </div>
        </div>

        <div
            v-if="rrcModalBot"
            class="fixed inset-0 z-100 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
            @click.self="closeRrcEditor"
        >
            <div
                class="w-full sm:max-w-lg rounded-t-2xl sm:rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
                <div class="flex justify-between items-start gap-2">
                    <div class="min-w-0 pr-2">
                        <h3 class="text-lg sm:text-xl font-bold text-sem-fg">
                            {{ $t("bots.rrc_modal_title") }}
                        </h3>
                        <p class="text-sm text-sem-fg-muted mt-0.5 truncate">
                            {{ rrcModalBot.name }}
                        </p>
                    </div>
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                        @click="closeRrcEditor"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>

                <BotRrcFields v-model="rrcDraft" />

                <p v-if="rrcModalBot.running" class="text-xs text-sem-warning">
                    {{ $t("bots.restart_hint_generic") }}
                </p>

                <div class="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                        @click="closeRrcEditor"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-6" />
                    </button>
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-success hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 disabled:opacity-40"
                        :disabled="rrcSaving"
                        @click="saveRrc"
                    >
                        <span
                            v-if="rrcSaving"
                            class="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"
                        ></span>
                        <MaterialDesignIcon v-else icon-name="check" class="size-6" />
                    </button>
                </div>
            </div>
        </div>

        <div
            v-if="lxmfConfigModalBot"
            class="fixed inset-0 z-100 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
            @click.self="closeLxmfConfig"
        >
            <div
                class="w-full sm:max-w-lg rounded-t-2xl sm:rounded-lg border border-sem-border bg-sem-surface p-4 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
                <div class="flex justify-between items-start gap-2">
                    <div class="min-w-0 pr-2">
                        <h3 class="text-lg sm:text-xl font-bold text-sem-fg">
                            {{ $t("bots.lxmf_config_title") }}
                        </h3>
                        <p class="text-sm text-sem-fg-muted mt-0.5 truncate">
                            {{ lxmfConfigModalBot.name }}
                        </p>
                    </div>
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                        @click="closeLxmfConfig"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>

                <LxmfConfigFields v-model="lxmfConfigDraft" />

                <div
                    v-if="lxmfConfigModalBot.effective_lxmf_config"
                    class="rounded-lg border border-sem-border bg-sem-surface-muted p-3 text-[11px] text-sem-fg"
                >
                    <div class="font-semibold mb-1">{{ $t("bots.effective_settings_heading") }}</div>
                    <pre class="m-0 whitespace-pre-wrap wrap-break-word font-mono">{{
                        formatEffectiveLxmfConfig(lxmfConfigModalBot.effective_lxmf_config)
                    }}</pre>
                </div>

                <p v-if="lxmfConfigModalBot.running" class="text-xs text-sem-warning">
                    {{ $t("bots.lxmf_config_restart_hint") }}
                </p>

                <div class="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg dark:hover:text-white hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80"
                        @click="closeLxmfConfig"
                    >
                        <MaterialDesignIcon icon-name="close" class="size-6" />
                    </button>
                    <button
                        type="button"
                        class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-success hover:bg-sem-surface-muted/80 dark:hover:bg-sem-surface/80 disabled:opacity-40"
                        :disabled="lxmfConfigSaving"
                        @click="saveLxmfConfig"
                    >
                        <span
                            v-if="lxmfConfigSaving"
                            class="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin"
                        ></span>
                        <MaterialDesignIcon v-else icon-name="check" class="size-6" />
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
defineOptions({ name: "BotsPage" });

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import LxmfIconEditor from "../LxmfIconEditor.vue";
import LxmfConfigFields from "./internal/BotLxmfConfigFields.vue";
import BotCustomCommandsEditor from "./internal/BotCustomCommandsEditor.vue";
import BotRrcFields from "./internal/BotRrcFields.vue";

import { useBotsPage } from "./useBotsPage.js";

const {
    resolveRouter,
    resolveRoute,
    onWebsocketReconnected,
    onIdentitySwitched,
    startStatusPollInterval,
    getStatus,
    openSetup,
    stopBot,
    startExisting,
    restartExisting,
    deleteBot,
    exportIdentity,
    startEditName,
    cancelEditName,
    saveBotName,
    forceAnnounce,
    botLastError,
    closeProcessLog,
    openProcessLog,
    copyProcessLog,
    rrcRoomsFor,
    customCommandCount,
    displayIconFor,
    lxmfAddressFor,
    openChatWithBot,
    copyLxmfAddress,
    formatRelativeSince,
    openLxmfConfig,
    closeLxmfConfig,
    formatEffectiveLxmfConfig,
    saveLxmfConfig,
    openIconEditor,
    closeIconEditor,
    saveIcon,
    openCustomEditor,
    closeCustomEditor,
    saveCustom,
    openRrcEditor,
    closeRrcEditor,
    saveRrc,
    formatUptime,
    t,
    networkStore,
    bots,
    templates,
    loading,
    relativeTimerTick,
    editingBotId,
    editingNameDraft,
    processLogModalBot,
    processLogText,
    processLogTruncated,
    processLogLoading,
    lxmfConfigModalBot,
    lxmfConfigDraft,
    lxmfConfigSaving,
    iconModalBot,
    iconDraft,
    iconSaving,
    customModalBot,
    customDraft,
    customSaving,
    rrcModalBot,
    rrcDraft,
    rrcSaving,
    processLogDisplayText,
} = useBotsPage();

defineExpose({
    loading,
    bots,
    exportIdentity,
    openLxmfConfig,
    lxmfConfigModalBot,
    lxmfConfigDraft,
    saveLxmfConfig,
    getStatus,
    openProcessLog,
    copyProcessLog,
    copyLxmfAddress,
    formatUptime,
    processLogText,
    processLogModalBot,
});
</script>

<style scoped>
@reference "../../style.css";
.glass-label {
    @apply block text-sm font-semibold text-sem-fg mb-1;
}
.bots-process-log-text {
    font-size: 0.6875rem;
    line-height: 1.55;
    -webkit-text-size-adjust: 100%;
    text-size-adjust: 100%;
}
@media (max-width: 639px) {
    .bots-process-log-text {
        font-size: 0.5625rem;
        line-height: 1.28;
    }
}
</style>
