<!-- SPDX-License-Identifier: 0BSD -->

<template>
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
                <div class="divide-y divide-sem-border/60 rounded-xl border border-sem-border/60 overflow-hidden">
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
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ShortcutRecorder from "./ShortcutRecorder.vue";
import KeyboardShortcuts from "../../js/KeyboardShortcuts";

const shortcutsExpanded = defineModel("shortcutsExpanded", { default: true });

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    getShortcutKeys: {
        type: Function,
        required: true,
    },
    saveShortcut: {
        type: Function,
        required: true,
    },
    deleteShortcut: {
        type: Function,
        required: true,
    },
});
</script>
