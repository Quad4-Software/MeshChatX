<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- local chat preferences: ignored peers + highlight words -->
    <div
        v-if="showChatPrefs"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="$emit('update:showChatPrefs', false)"
    >
        <div class="w-full max-w-md rounded-2xl border border-sem-border-card bg-sem-surface p-5 shadow-xl">
            <h2 class="mb-4 text-lg font-semibold">{{ $t("relay_chat.chat_prefs") }}</h2>
            <div class="space-y-5">
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle id="rrc-hide-join-part" :model-value="hideJoinPart" @update:model-value="setHideJoinPart" />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.prefs_hide_join_part") }}</span>
                        <span class="block text-xs text-sem-fg-muted">{{
                            $t("relay_chat.prefs_hide_join_part_hint")
                        }}</span>
                    </span>
                </label>
                <label class="setting-toggle flex items-start gap-3">
                    <Toggle
                        id="rrc-show-duplicate-count"
                        :model-value="showDuplicateCount"
                        @update:model-value="setShowDuplicateCount"
                    />
                    <span class="min-w-0 text-sm">
                        <span class="font-medium text-sem-fg">{{ $t("relay_chat.prefs_show_duplicate_count") }}</span>
                        <span class="block text-xs text-sem-fg-muted">{{
                            $t("relay_chat.prefs_show_duplicate_count_hint")
                        }}</span>
                    </span>
                </label>
                <div class="space-y-2">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.prefs_highlight_words")
                    }}</label>
                    <p class="text-xs text-sem-fg-muted">{{ $t("relay_chat.prefs_highlight_hint") }}</p>
                    <div class="flex gap-2">
                        <input
                            v-model="highlightWordDraft"
                            type="text"
                            :placeholder="$t('relay_chat.prefs_highlight_placeholder')"
                            class="input-field"
                            @keydown.enter.prevent="addHighlightWord"
                        />
                        <button
                            type="button"
                            :class="[btnSecondary, 'shrink-0']"
                            :disabled="!highlightWordDraft.trim()"
                            @click="addHighlightWord"
                        >
                            {{ $t("common.add") }}
                        </button>
                    </div>
                    <div v-if="highlightWords.length" class="flex flex-wrap gap-1.5 pt-1">
                        <span
                            v-for="w in highlightWords"
                            :key="w"
                            class="inline-flex items-center gap-1 rounded-full border border-sem-border bg-sem-canvas px-2.5 py-1 text-xs font-medium text-sem-fg"
                        >
                            {{ w }}
                            <button
                                type="button"
                                class="text-sem-fg-muted hover:text-sem-danger"
                                :title="$t('common.delete')"
                                @click="removeHighlightWord(w)"
                            >
                                <MaterialDesignIcon icon-name="close" class="size-3.5" />
                            </button>
                        </span>
                    </div>
                </div>
                <div class="space-y-2">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.prefs_ignored")
                    }}</label>
                    <p class="text-xs text-sem-fg-muted">{{ $t("relay_chat.prefs_ignored_hint") }}</p>
                    <div
                        v-if="ignoredPeers.length === 0"
                        class="rounded-lg border border-dashed border-sem-border px-3 py-4 text-center text-xs text-sem-fg-muted"
                    >
                        {{ $t("relay_chat.prefs_ignored_empty") }}
                    </div>
                    <ul v-else class="max-h-48 space-y-1 overflow-y-auto custom-scrollbar pr-1">
                        <li
                            v-for="peer in ignoredPeers"
                            :key="peer.hash || peer.name"
                            class="flex items-center gap-2 rounded-lg border border-sem-border bg-sem-canvas px-2.5 py-1.5"
                        >
                            <span class="min-w-0 flex-1 truncate text-sm font-medium text-sem-fg">
                                {{ peer.name || peer.hash }}
                            </span>
                            <button
                                type="button"
                                class="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium text-sem-accent hover:bg-sem-surface/60"
                                @click="removeIgnoredPeer(peer)"
                            >
                                {{ $t("relay_chat.unignore") }}
                            </button>
                        </li>
                    </ul>
                </div>
            </div>
            <div class="flex justify-end gap-2 pt-4">
                <button type="button" :class="btnSecondary" @click="$emit('update:showChatPrefs', false)">
                    {{ $t("common.close") }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import Toggle from "../forms/Toggle.vue";

const highlightWordDraft = defineModel("highlightWordDraft", { type: String, default: "" });

defineProps({
    showChatPrefs: { type: Boolean, required: true },
    hideJoinPart: { type: Boolean, required: true },
    showDuplicateCount: { type: Boolean, required: true },
    highlightWords: { type: Array, required: true },
    ignoredPeers: { type: Array, required: true },
    btnSecondary: { type: [String, Object], default: null },
    setHideJoinPart: { type: Function, required: true },
    setShowDuplicateCount: { type: Function, required: true },
    addHighlightWord: { type: Function, required: true },
    removeHighlightWord: { type: Function, required: true },
    removeIgnoredPeer: { type: Function, required: true },
});

defineEmits(["update:showChatPrefs"]);
</script>
