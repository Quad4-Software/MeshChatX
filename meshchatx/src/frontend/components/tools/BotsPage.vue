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
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useTranslateUi } from "../../js/localeLoader.js";
import { useNetworkStore } from "../../js/stores/networkStore";
import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import * as botsApi from "../../js/api/bots.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";
import LxmfIconEditor from "../LxmfIconEditor.vue";
import LxmfConfigFields from "./internal/BotLxmfConfigFields.vue";
import BotCustomCommandsEditor from "./internal/BotCustomCommandsEditor.vue";
import { buildCustomPayload, defaultCustomDraft, draftFromBotCustom } from "./internal/botCustomDraft";
import BotRrcFields from "./internal/BotRrcFields.vue";
import { buildRrcPayload, defaultRrcDraft, draftFromBotRrc } from "./internal/botRrcDraft";
import { buildLxmfConfigPatch, defaultLxmfConfigDraft, draftFromBotLxmfConfig } from "./internal/botLxmfConfigForm.js";

defineOptions({ name: "BotsPage" });

const t = useTranslateUi();
const setupInstance = getCurrentInstance();
let injectedRouter = null;
let injectedRoute = { meta: {} };
try {
    injectedRouter = useRouter();
    injectedRoute = useRoute();
} catch {
    // unit tests may omit vue-router and provide $router mocks
}
const networkStore = useNetworkStore();

function resolveRouter() {
    return setupInstance?.proxy?.$router ?? injectedRouter;
}

function resolveRoute() {
    return setupInstance?.proxy?.$route ?? injectedRoute ?? { meta: {} };
}

const bots = ref([]);
const templates = ref([]);
const loading = ref(true);
let refreshInterval = null;
const relativeTimerTick = ref(0);
let relativeTimerInterval = null;
let isUnmounted = false;
let statusLoadSeq = 0;
let processLogSeq = 0;
const editingBotId = ref(null);
const editingNameDraft = ref("");
const processLogModalBot = ref(null);
const processLogText = ref("");
const processLogTruncated = ref(false);
const processLogLoading = ref(false);
const lxmfConfigModalBot = ref(null);
const lxmfConfigDraft = ref(defaultLxmfConfigDraft());
const lxmfConfigSaving = ref(false);
const iconModalBot = ref(null);
const iconDraft = ref(null);
const iconSaving = ref(false);
const customModalBot = ref(null);
const customDraft = ref(defaultCustomDraft());
const customSaving = ref(false);
const rrcModalBot = ref(null);
const rrcDraft = ref(defaultRrcDraft());
const rrcSaving = ref(false);

const processLogDisplayText = computed(() => {
    const trimmed = (processLogText.value || "").trim();
    if (trimmed) {
        return processLogText.value;
    }
    return processLogLoading.value ? "" : t("bots.process_log_empty");
});

function onWebsocketReconnected() {
    if (isUnmounted) {
        return;
    }
    void getStatus();
}

function onIdentitySwitched() {
    statusLoadSeq += 1;
    processLogSeq += 1;
    bots.value = [];
    templates.value = [];
    cancelEditName();
    closeProcessLog();
    closeIconEditor();
    closeCustomEditor();
    closeRrcEditor();
    closeLxmfConfig();
    void getStatus();
}

function startStatusPollInterval() {
    if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
    }
    const pollMs = networkStore.liveTransportReady ? 30000 : 5000;
    refreshInterval = setInterval(() => {
        if (isUnmounted) {
            return;
        }
        if (typeof document !== "undefined" && document.hidden) {
            return;
        }
        getStatus();
    }, pollMs);
}

async function getStatus() {
    const seq = ++statusLoadSeq;
    try {
        const response = await window.api.get(apiPath("/bots/status"));
        if (isUnmounted || seq !== statusLoadSeq) {
            return;
        }
        const payload = response?.data && typeof response.data === "object" ? response.data : {};
        const status = payload.status && typeof payload.status === "object" ? payload.status : {};
        bots.value = Array.isArray(status.bots) ? status.bots.filter((bot) => bot && typeof bot === "object") : [];
        templates.value = Array.isArray(payload.templates)
            ? payload.templates.filter((item) => item && typeof item === "object")
            : [];
        loading.value = false;
    } catch (e) {
        if (isUnmounted || seq !== statusLoadSeq) {
            return;
        }
        console.error("[BotsPage] getStatus failed", e?.response?.data || e?.message || e);
        loading.value = false;
        ToastUtils.error(t("app.sync_error_generic"));
    }
}

function openSetup(template) {
    resolveRouter()?.push?.({
        name: "bot-setup",
        query: { template: template.id },
    });
}

async function stopBot(botId) {
    try {
        await window.api.post(apiPath("/bots/stop"), { bot_id: botId });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.bot_stopped"));
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(t("bots.failed_to_stop"));
        }
    }
}

async function startExisting(bot) {
    try {
        const payload = {
            bot_id: bot.id,
            template_id: bot.template_id || bot.template,
            name: bot.name,
        };
        if (payload.template_id === "rrc" && bot.rrc) {
            payload.rrc = bot.rrc;
        }
        await window.api.post(apiPath("/bots/start"), payload);
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.bot_started"));
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.failed_to_start"));
        }
    }
}

async function restartExisting(bot) {
    try {
        await window.api.post(apiPath("/bots/restart"), { bot_id: bot.id });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.bot_started"));
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.failed_to_start"));
        }
    }
}

async function deleteBot(botId) {
    if (!(await DialogUtils.confirm(t("common.delete_confirm")))) return;
    try {
        await window.api.post(apiPath("/bots/delete"), { bot_id: botId });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.bot_deleted"));
        if (editingBotId.value === botId) {
            cancelEditName();
        }
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(t("bots.failed_to_delete"));
        }
    }
}

async function exportIdentity(botId) {
    try {
        const response = await botsApi.exportBots({ bot_id: botId }, { responseType: "arraybuffer" });
        if (isUnmounted) {
            return;
        }
        await DownloadUtils.downloadFromApiResponse(response, `bot_${botId}_identity`);
    } catch (e) {
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.export_failed"));
        }
    }
}

function startEditName(bot) {
    editingBotId.value = bot.id;
    editingNameDraft.value = bot.name || "";
}

function cancelEditName() {
    editingBotId.value = null;
    editingNameDraft.value = "";
}

async function saveBotName(bot) {
    if (editingBotId.value !== bot.id) {
        return;
    }
    const name = (editingNameDraft.value || "").trim();
    if (!name) {
        ToastUtils.error(t("bots.name_required"));
        return;
    }
    try {
        await window.api.patch(apiPath("/bots/update"), {
            bot_id: bot.id,
            name,
        });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.bot_renamed"));
        cancelEditName();
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.rename_failed"));
        }
    }
}

async function forceAnnounce(bot) {
    try {
        await window.api.post(apiPath("/bots/announce"), { bot_id: bot.id });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.announce_triggered"));
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.announce_failed"));
        }
    }
}

function botLastError(bot) {
    const trimmed = (bot?.last_error || "").trim();
    return trimmed;
}

function closeProcessLog() {
    processLogSeq += 1;
    processLogModalBot.value = null;
    processLogText.value = "";
    processLogTruncated.value = false;
    processLogLoading.value = false;
}

async function openProcessLog(bot) {
    const seq = ++processLogSeq;
    processLogModalBot.value = bot;
    processLogText.value = "";
    processLogTruncated.value = false;
    processLogLoading.value = true;
    try {
        const response = await botsApi.getSubprocessLog({
            params: { bot_id: bot.id },
        });
        if (isUnmounted || seq !== processLogSeq || processLogModalBot.value?.id !== bot.id) {
            return;
        }
        const payload = response?.data && typeof response.data === "object" ? response.data : {};
        processLogText.value = payload.log === null || payload.log === undefined ? "" : String(payload.log);
        processLogTruncated.value = Boolean(payload.truncated);
    } catch (e) {
        console.error(e);
        if (isUnmounted || seq !== processLogSeq) {
            return;
        }
        ToastUtils.error(e.response?.data?.message || t("bots.process_log_failed"));
        closeProcessLog();
    } finally {
        if (!isUnmounted && seq === processLogSeq) {
            processLogLoading.value = false;
        }
    }
}

async function copyProcessLog() {
    const trimmed = (processLogText.value || "").trim();
    if (!trimmed) {
        return;
    }
    try {
        await navigator.clipboard.writeText(processLogText.value);
        if (!isUnmounted) {
            ToastUtils.success(t("bots.process_log_copied"));
        }
    } catch {
        if (!isUnmounted) {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
}

function rrcRoomsFor(bot) {
    return Array.isArray(bot?.rrc?.rooms) ? bot.rrc.rooms : [];
}

function customCommandCount(bot) {
    return Array.isArray(bot?.custom?.commands) ? bot.custom.commands.length : 0;
}

function displayIconFor(bot) {
    if (bot.icon && bot.icon.icon_name) {
        return bot.icon;
    }
    if (bot.icon_cleared) {
        return null;
    }
    const templateId = bot.template_id || bot.template;
    const template = (Array.isArray(templates.value) ? templates.value : []).find((item) => item.id === templateId);
    const spec = template && template.default_icon;
    return spec && spec.icon_name ? spec : null;
}

function lxmfAddressFor(bot) {
    const raw = bot.lxmf_address || bot.full_address;
    if (!raw || typeof raw !== "string") {
        return "";
    }
    const h = raw.trim().toLowerCase();
    return h.length === 32 && /^[0-9a-f]+$/.test(h) ? h : "";
}

function openChatWithBot(bot) {
    const h = lxmfAddressFor(bot);
    if (!h) {
        return;
    }
    const activeRoute = resolveRoute();
    const routeName = activeRoute.meta?.isPopout ? "messages-popout" : "messages";
    resolveRouter()?.push?.({ name: routeName, params: { destinationHash: h } });
}

async function copyLxmfAddress(bot) {
    const h = lxmfAddressFor(bot);
    if (!h) {
        return;
    }
    try {
        await navigator.clipboard.writeText(h);
        if (!isUnmounted) {
            ToastUtils.success(t("translator.copied_to_clipboard"));
        }
    } catch {
        if (!isUnmounted) {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
}

function formatRelativeSince(iso) {
    if (!iso) {
        return "";
    }
    let timestamp;
    try {
        timestamp = new Date(iso).getTime();
    } catch {
        return String(iso);
    }
    if (Number.isNaN(timestamp)) {
        return String(iso);
    }
    const now = Date.now() + 0 * relativeTimerTick.value;
    let sec = Math.floor((now - timestamp) / 1000);
    if (sec < 0) {
        sec = 0;
    }
    if (sec < 60) {
        return `${sec}s`;
    }
    const min = Math.floor(sec / 60);
    if (min < 60) {
        return min === 1 ? `${min}m` : `${min}m`;
    }
    const h = Math.floor(min / 60);
    if (h < 24) {
        return h === 1 ? `${h}h` : `${h}h`;
    }
    const d = Math.floor(h / 24);
    if (d < 30) {
        return d === 1 ? "1 day" : `${d} days`;
    }
    const mo = Math.floor(d / 30);
    if (d < 365) {
        return mo === 1 ? "1 month" : `${mo} months`;
    }
    const y = Math.floor(d / 365);
    return y === 1 ? "1 year" : `${y} years`;
}

function openLxmfConfig(bot) {
    lxmfConfigModalBot.value = bot;
    lxmfConfigDraft.value = draftFromBotLxmfConfig(bot.lxmf_config);
}

function closeLxmfConfig() {
    lxmfConfigModalBot.value = null;
    lxmfConfigDraft.value = defaultLxmfConfigDraft();
    lxmfConfigSaving.value = false;
}

function formatEffectiveLxmfConfig(effective) {
    if (!effective || typeof effective !== "object") {
        return "";
    }
    return JSON.stringify(effective, null, 2);
}

async function saveLxmfConfig() {
    if (!lxmfConfigModalBot.value || lxmfConfigSaving.value) {
        return;
    }
    if (lxmfConfigDraft.value.propagation_mode === "manual") {
        const node = (lxmfConfigDraft.value.propagation_node || "").trim().toLowerCase();
        if (!/^[0-9a-f]{32}$/.test(node)) {
            ToastUtils.error(t("bots.lxmf_config_manual_node_required"));
            return;
        }
    }
    lxmfConfigSaving.value = true;
    try {
        const patch = buildLxmfConfigPatch(lxmfConfigDraft.value, { clearEmpty: true });
        await window.api.patch(apiPath("/bots/lxmf-config"), {
            bot_id: lxmfConfigModalBot.value.id,
            lxmf_config: patch,
        });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.lxmf_config_saved"));
        if (lxmfConfigModalBot.value.running) {
            ToastUtils.info(t("bots.lxmf_config_restart_hint"));
        }
        closeLxmfConfig();
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.lxmf_config_failed"));
        }
    } finally {
        if (!isUnmounted) {
            lxmfConfigSaving.value = false;
        }
    }
}

function openIconEditor(bot) {
    iconModalBot.value = bot;
    iconDraft.value = bot.icon && bot.icon.icon_name ? { ...bot.icon } : null;
}

function closeIconEditor() {
    iconModalBot.value = null;
    iconDraft.value = null;
    iconSaving.value = false;
}

async function saveIcon() {
    if (!iconModalBot.value || iconSaving.value) {
        return;
    }
    iconSaving.value = true;
    try {
        await window.api.patch(apiPath("/bots/update"), {
            bot_id: iconModalBot.value.id,
            icon: iconDraft.value,
        });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.icon_saved"));
        if (iconModalBot.value.running) {
            ToastUtils.info(t("bots.restart_hint_generic"));
        }
        closeIconEditor();
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.icon_save_failed"));
        }
    } finally {
        if (!isUnmounted) {
            iconSaving.value = false;
        }
    }
}

function openCustomEditor(bot) {
    customModalBot.value = bot;
    customDraft.value = draftFromBotCustom(bot.custom);
}

function closeCustomEditor() {
    customModalBot.value = null;
    customDraft.value = defaultCustomDraft();
    customSaving.value = false;
}

async function saveCustom() {
    if (!customModalBot.value || customSaving.value) {
        return;
    }
    const payload = buildCustomPayload(customDraft.value);
    if (payload.commands.length === 0) {
        ToastUtils.error(t("bots.custom_requires_command"));
        return;
    }
    customSaving.value = true;
    try {
        await window.api.patch(apiPath("/bots/update"), {
            bot_id: customModalBot.value.id,
            custom: payload,
        });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.custom_saved"));
        if (customModalBot.value.running) {
            ToastUtils.info(t("bots.restart_hint_generic"));
        }
        closeCustomEditor();
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.custom_save_failed"));
        }
    } finally {
        if (!isUnmounted) {
            customSaving.value = false;
        }
    }
}

function openRrcEditor(bot) {
    rrcModalBot.value = bot;
    rrcDraft.value = draftFromBotRrc(bot.rrc);
}

function closeRrcEditor() {
    rrcModalBot.value = null;
    rrcDraft.value = defaultRrcDraft();
    rrcSaving.value = false;
}

async function saveRrc() {
    if (!rrcModalBot.value || rrcSaving.value) {
        return;
    }
    const payload = buildRrcPayload(rrcDraft.value);
    if (!/^[0-9a-f]{32}$/.test(payload.hub)) {
        ToastUtils.error(t("bots.rrc_hub_required"));
        return;
    }
    rrcSaving.value = true;
    try {
        await window.api.patch(apiPath("/bots/update"), {
            bot_id: rrcModalBot.value.id,
            rrc: payload,
        });
        if (isUnmounted) {
            return;
        }
        ToastUtils.success(t("bots.rrc_saved"));
        if (rrcModalBot.value.running) {
            ToastUtils.info(t("bots.restart_hint_generic"));
        }
        closeRrcEditor();
        getStatus();
    } catch (e) {
        console.error(e);
        if (!isUnmounted) {
            ToastUtils.error(e.response?.data?.message || t("bots.rrc_save_failed"));
        }
    } finally {
        if (!isUnmounted) {
            rrcSaving.value = false;
        }
    }
}

function formatUptime(seconds) {
    const raw = Number(seconds);
    let s = Number.isFinite(raw) ? Math.max(0, raw) : 0;
    const d = Math.floor(s / 86400);
    s -= d * 86400;
    const h = Math.floor(s / 3600);
    s -= h * 3600;
    const m = Math.floor(s / 60);
    s -= m * 60;
    if (d) {
        return `${d}d ${h}h`;
    }
    if (h) {
        return `${h}h ${m}m`;
    }
    if (m) {
        return `${m}m ${Math.floor(s)}s`;
    }
    return `${Math.floor(s)}s`;
}

watch(
    () => networkStore.liveTransportReady,
    () => {
        if (isUnmounted) {
            return;
        }
        startStatusPollInterval();
    }
);

onMounted(() => {
    isUnmounted = false;
    getStatus();
    startStatusPollInterval();
    GlobalEmitter.on(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    relativeTimerInterval = setInterval(() => {
        if (isUnmounted) {
            return;
        }
        if (typeof document !== "undefined" && document.hidden) {
            return;
        }
        relativeTimerTick.value += 1;
    }, 1000);
});

onBeforeUnmount(() => {
    isUnmounted = true;
    statusLoadSeq += 1;
    processLogSeq += 1;
    if (refreshInterval) {
        clearInterval(refreshInterval);
        refreshInterval = null;
    }
    if (relativeTimerInterval) {
        clearInterval(relativeTimerInterval);
        relativeTimerInterval = null;
    }
    GlobalEmitter.off(EMITTER_EVENTS.WEBSOCKET_RECONNECTED, onWebsocketReconnected);
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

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
