<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="entry.type === 'dateDivider'"
        class="flex items-center justify-center gap-3 w-full my-3 shrink-0 px-2 select-none"
        role="separator"
        :aria-label="page.formatDateDividerLabel(entry.dayKey)"
    >
        <span class="h-px w-10 shrink-0 bg-sem-border sm:w-14" aria-hidden="true" />
        <span
            class="max-w-[min(100%,18rem)] text-center text-[11px] font-medium leading-snug tracking-wide text-sem-fg-muted"
        >
            {{ page.formatDateDividerLabel(entry.dayKey) }}
        </span>
        <span class="h-px w-10 shrink-0 bg-sem-border sm:w-14" aria-hidden="true" />
    </div>
    <div
        v-else-if="entry.type === 'unreadDivider'"
        class="flex items-center justify-center gap-3 w-full my-3 shrink-0 px-2 select-none"
        role="separator"
    >
        <span class="h-px w-10 shrink-0 bg-sem-accent/50 sm:w-14" aria-hidden="true" />
        <span
            class="max-w-[min(100%,18rem)] text-center text-[11px] font-semibold uppercase tracking-widest text-sem-accent"
        >
            {{ $t("relay_chat.new_messages") }}
        </span>
        <span class="h-px w-10 shrink-0 bg-sem-accent/50 sm:w-14" aria-hidden="true" />
    </div>
    <div v-else-if="entry.type === 'presenceGroup'" class="px-2 py-1">
        <button
            type="button"
            class="mx-auto flex max-w-full items-center gap-1 rounded-md px-2 py-0.5 text-xs italic text-sem-fg-muted transition-colors hover:bg-sem-surface/50 hover:text-sem-fg"
            :aria-expanded="expanded"
            @click="page.togglePresenceGroup(entry.id)"
        >
            <MaterialDesignIcon
                :icon-name="expanded ? 'chevron-down' : 'chevron-right'"
                class="size-3.5 shrink-0 opacity-70"
            />
            <span class="truncate">{{ page.formatPresenceGroupSummary(entry) }}</span>
        </button>
        <div v-if="expanded" class="mt-1 space-y-0.5">
            <div
                v-for="(msg, idx) in entry.messages"
                :key="page.messageKey(msg) || idx"
                class="py-0.5 text-center text-xs italic text-sem-fg-muted"
                :data-msg-key="page.messageKey(msg)"
            >
                {{ msg.text }}
            </div>
        </div>
    </div>
    <div
        v-else-if="isSystemLike"
        class="py-0.5 text-center text-xs italic"
        :class="entry.msg.kind === 'error' ? 'text-sem-danger' : 'text-sem-fg-muted'"
        :data-msg-key="page.messageKey(entry.msg)"
    >
        {{ entry.msg.text }}
    </div>
    <div
        v-else-if="entry.msg && entry.msg.kind === 'action'"
        class="rounded-lg px-2 py-1 text-sm italic"
        :class="entry.msg.mention ? 'bg-sem-warning/15' : ''"
        :data-msg-key="page.messageKey(entry.msg)"
    >
        <span class="mr-1 text-xs text-sem-fg-muted">{{ page.formatTime(entry.msg.ts) }}</span>
        <span
            v-if="page.showDupCount(entry.msg)"
            class="mr-1 rounded bg-sem-surface/70 px-1 py-px align-middle text-[10px] font-medium text-sem-fg-muted"
            :title="$t('relay_chat.duplicate_count_title', { count: entry.msg.dup_count })"
            data-testid="duplicate-count"
            >{{ $t("relay_chat.duplicate_count", { count: entry.msg.dup_count }) }}</span
        >
        * {{ page.displayName(entry.msg) }}
        <!-- eslint-disable vue/no-v-html -- sanitized via renderMessageHtml -->
        <span
            class="wrap-break-word"
            @click="page.handleMessageHtmlClick($event)"
            v-html="page.renderMessageHtml(entry.msg.text, { stripMicron: true })"
        ></span>
        <!-- eslint-enable vue/no-v-html -->
        <div
            v-if="entry.msg.delivery === 'sending'"
            class="mt-0.5 text-xs not-italic text-sem-fg-muted"
            data-testid="delivery-hint"
        >
            {{ $t("relay_chat.delivery_sending") }}
        </div>
        <div
            v-else-if="entry.msg.delivery === 'failed'"
            class="mt-0.5 flex items-center gap-1.5 text-xs not-italic text-sem-fg-muted"
            data-testid="delivery-hint"
        >
            <span class="italic">{{ $t("relay_chat.delivery_failed") }}</span>
            <button type="button" class="text-sem-info hover:underline" @click.stop="page.retryRelayMessage(entry.msg)">
                {{ $t("relay_chat.delivery_retry") }}
            </button>
        </div>
    </div>
    <div
        v-else-if="entry.msg"
        class="px-2 text-sm"
        :class="[
            entry.msg.mention ? 'bg-sem-warning/15' : 'hover:bg-sem-surface/40 dark:hover:bg-sem-surface/20',
            micronArt ? '' : 'rounded-lg py-1',
        ]"
        :data-msg-key="page.messageKey(entry.msg)"
        @contextmenu="page.openMessageContextMenu($event, entry.msg)"
    >
        <!-- Micron art keeps its shape: one unwrapped monospace line per message and no row padding, so
             consecutive lines from one sender stack column for column. Coloured spans are inline blocks
             so a background fills exactly its characters' cells, top to bottom. -->
        <div :class="micronArt ? 'flex items-center' : 'contents'" :data-micron-art="micronArt ? '' : undefined">
            <span
                class="mr-1.5 shrink-0 text-xs tabular-nums text-sem-fg-muted"
                :class="micronArt ? 'leading-none' : ''"
                >{{ page.formatTime(entry.msg.ts) }}</span
            >
            <span
                v-if="page.showDupCount(entry.msg)"
                class="mr-1.5 shrink-0 rounded bg-sem-surface/70 px-1 py-px align-middle text-[10px] font-medium text-sem-fg-muted"
                :title="$t('relay_chat.duplicate_count_title', { count: entry.msg.dup_count })"
                data-testid="duplicate-count"
                >{{ $t("relay_chat.duplicate_count", { count: entry.msg.dup_count }) }}</span
            >
            <span
                class="mr-1.5 shrink-0 font-semibold"
                :class="micronArt ? 'leading-none' : ''"
                :style="page.nameStyle(entry.msg)"
                >{{ page.displayName(entry.msg) }}:</span
            >
            <!-- eslint-disable vue/no-v-html -- sanitized via renderMessageHtml -->
            <span
                :class="
                    micronArt
                        ? 'min-w-0 overflow-hidden whitespace-pre font-mono leading-[normal] [&>span]:inline-block'
                        : 'whitespace-pre-wrap wrap-break-word'
                "
                data-testid="relay-message-body"
                @click="page.handleMessageHtmlClick($event)"
                v-html="page.renderMessageHtml(displayText)"
            ></span>
            <!-- eslint-enable vue/no-v-html -->
        </div>
        <div v-if="translation?.loading" class="mt-1 text-xs italic text-sem-fg-muted">
            {{ $t("messages.translating_message") }}
        </div>
        <div
            v-else-if="translation?.text"
            class="mt-1 pt-1 border-t border-black/5 dark:border-white/5 text-xs text-sem-fg-muted flex items-center gap-2"
        >
            <span>
                {{
                    $t("messages.translated_from_to", {
                        source: (translation.from || "").toUpperCase(),
                        target: (translation.to || "").toUpperCase(),
                    })
                }}
            </span>
            <button
                type="button"
                class="text-sem-info hover:underline"
                @click.stop="page.toggleRelayMessageOriginal(entry.msg)"
            >
                {{ translation.showOriginal ? $t("messages.show_translation") : $t("messages.show_original") }}
            </button>
        </div>
        <div
            v-if="entry.msg.delivery === 'sending'"
            class="mt-0.5 text-xs italic text-sem-fg-muted"
            data-testid="delivery-hint"
        >
            {{ $t("relay_chat.delivery_sending") }}
        </div>
        <div
            v-else-if="entry.msg.delivery === 'failed'"
            class="mt-0.5 flex items-center gap-1.5 text-xs text-sem-fg-muted"
            data-testid="delivery-hint"
        >
            <span class="italic">{{ $t("relay_chat.delivery_failed") }}</span>
            <button type="button" class="text-sem-info hover:underline" @click.stop="page.retryRelayMessage(entry.msg)">
                {{ $t("relay_chat.delivery_retry") }}
            </button>
        </div>
    </div>
</template>

<script setup>
import { computed } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { hasRelayMicronColour } from "../../js/relay/relayMicron.js";

const props = defineProps({
    entry: {
        type: Object,
        required: true,
    },
    page: {
        type: Object,
        required: true,
    },
});

const isSystemLike = computed(() => {
    const kind = props.entry?.msg?.kind;
    return kind === "system" || kind === "notice" || kind === "error";
});

const expanded = computed(() => {
    if (props.entry?.type !== "presenceGroup") {
        return false;
    }
    return props.page.isPresenceGroupExpanded(props.entry.id);
});

const displayText = computed(() => (props.entry?.msg ? props.page.relayMessageDisplayText(props.entry.msg) : ""));

const micronArt = computed(() => hasRelayMicronColour(displayText.value));

const translation = computed(() => {
    if (!props.entry?.msg) {
        return null;
    }
    return props.page.relayMessageTranslation(props.entry.msg);
});
</script>
