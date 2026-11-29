<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        v-if="show"
        class="fixed inset-0 z-100 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50"
        @click.self="close"
    >
        <div
            class="w-full sm:max-w-xl flex flex-col max-sm:h-[92dvh] max-sm:max-h-[92dvh] sm:max-h-[90vh] rounded-t-2xl sm:rounded-lg border border-sem-border bg-sem-surface shadow-xl touch-pan-y min-h-0"
        >
            <div class="flex justify-between items-start gap-2 p-3 sm:p-5 border-b border-sem-border shrink-0">
                <div class="min-w-0 pr-2">
                    <h3 class="text-lg sm:text-xl font-bold text-sem-fg">
                        {{ $t("tools.micron_editor.publish_site_title") }}
                    </h3>
                    <p class="text-sm text-sem-fg-muted mt-0.5">
                        {{ $t("tools.micron_editor.publish_site_hint") }}
                    </p>
                </div>
                <button
                    type="button"
                    class="p-2 rounded-lg text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted shrink-0"
                    :disabled="busy"
                    @click="close"
                >
                    <MaterialDesignIcon icon-name="close" class="size-5" />
                </button>
            </div>

            <div class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 space-y-4">
                <div>
                    <label class="block text-xs font-bold uppercase tracking-wider text-sem-fg-muted mb-1.5">
                        {{ $t("tools.micron_editor.publish_site_server") }}
                    </label>
                    <select
                        v-model="selectedNodeId"
                        class="w-full rounded-lg border border-sem-border bg-sem-surface text-sem-fg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-sem-focus"
                        :disabled="busy"
                    >
                        <option v-for="pn in pageNodes" :key="pn.node_id" :value="pn.node_id">
                            {{ pn.name }}{{ pn.running ? "" : " · " + $t("tools.micron_editor.publish_will_start") }}
                        </option>
                        <option value="__new">{{ $t("tools.micron_editor.publish_site_new_server") }}</option>
                    </select>
                    <input
                        v-if="selectedNodeId === '__new'"
                        v-model="newServerName"
                        type="text"
                        class="mt-2 w-full rounded-lg border border-sem-border bg-sem-surface text-sem-fg px-3 py-2 text-sm focus:outline-hidden focus:ring-2 focus:ring-sem-focus"
                        :placeholder="$t('tools.micron_editor.publish_site_new_server_name')"
                        :disabled="busy"
                    />
                </div>

                <div>
                    <div class="text-xs font-bold uppercase tracking-wider text-sem-fg-muted mb-1.5">
                        {{ $t("tools.micron_editor.publish_site_pages") }}
                    </div>
                    <ul class="space-y-1">
                        <li
                            v-for="(entry, index) in entries"
                            :key="entry.tabId"
                            draggable="true"
                            class="flex items-center gap-2 rounded-lg border border-sem-border bg-sem-surface-muted px-2 py-1.5 transition-colors"
                            :class="{ 'opacity-50': !entry.include, 'ring-2 ring-sem-accent': dragOverIndex === index }"
                            @dragstart="onDragStart(index)"
                            @dragover.prevent="dragOverIndex = index"
                            @dragleave="dragOverIndex = -1"
                            @drop.prevent="onDrop(index)"
                            @dragend="dragOverIndex = -1"
                        >
                            <MaterialDesignIcon
                                icon-name="drag-vertical"
                                class="size-4 text-sem-fg-muted cursor-grab shrink-0"
                            />
                            <input
                                v-model="entry.include"
                                type="checkbox"
                                class="size-4 shrink-0 accent-sem-accent"
                                :disabled="busy"
                                :title="$t('tools.micron_editor.publish_site_include')"
                            />
                            <span class="text-xs text-sem-fg-muted truncate w-24 shrink-0" :title="entry.tabName">{{
                                entry.tabName
                            }}</span>
                            <input
                                v-model="entry.filename"
                                type="text"
                                spellcheck="false"
                                class="flex-1 min-w-0 rounded-md border border-sem-border bg-sem-surface text-sem-fg px-2 py-1 text-xs font-mono focus:outline-hidden focus:ring-2 focus:ring-sem-focus"
                                :disabled="busy || !entry.include"
                                @input="entry.filename = sanitizeFilename(entry.filename)"
                            />
                            <button
                                type="button"
                                class="p-1 rounded-md text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface disabled:opacity-30"
                                :disabled="busy || index === 0"
                                :title="$t('tools.micron_editor.publish_site_move_up')"
                                @click="moveEntry(index, -1)"
                            >
                                <MaterialDesignIcon icon-name="arrow-up" class="size-3.5" />
                            </button>
                            <button
                                type="button"
                                class="p-1 rounded-md text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface disabled:opacity-30"
                                :disabled="busy || index === entries.length - 1"
                                :title="$t('tools.micron_editor.publish_site_move_down')"
                                @click="moveEntry(index, 1)"
                            >
                                <MaterialDesignIcon icon-name="arrow-down" class="size-3.5" />
                            </button>
                        </li>
                    </ul>
                </div>

                <label class="flex items-start gap-2 text-sm text-sem-fg cursor-pointer">
                    <input
                        v-model="generateIndex"
                        type="checkbox"
                        class="size-4 mt-0.5 shrink-0 accent-sem-accent"
                        :disabled="busy"
                    />
                    <span>
                        {{ $t("tools.micron_editor.publish_site_index") }}
                        <span class="block text-xs text-sem-fg-muted">
                            {{ $t("tools.micron_editor.publish_site_index_hint") }}
                        </span>
                    </span>
                </label>
            </div>

            <div class="flex items-center justify-end gap-2 p-3 sm:p-5 border-t border-sem-border shrink-0">
                <button type="button" class="secondary-chip py-1.5! px-3!" :disabled="busy" @click="close">
                    {{ $t("common.cancel") }}
                </button>
                <button
                    type="button"
                    class="primary-chip py-1.5! px-3!"
                    :disabled="busy || includedCount === 0 || !canSubmit"
                    @click="submit"
                >
                    {{ $t("tools.micron_editor.publish_site_publish", { count: includedCount }) }}
                </button>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineOptions({ name: "PublishSiteModal" });

const ALLOWED_PAGE_EXTENSIONS = [".mu", ".md", ".txt", ".html"];
const NEW_SERVER = "__new";

interface EditorTab {
    id: string;
    name?: string;
    content: string;
}

interface PageNode {
    node_id: string;
    name?: string;
    running?: boolean;
    [key: string]: unknown;
}

interface PublishEntry {
    tabId: string;
    tabName: string;
    content: string;
    include: boolean;
    filename: string;
}

const props = withDefaults(
    defineProps<{
        show?: boolean;
        tabs?: EditorTab[];
        pageNodes?: PageNode[];
        busy?: boolean;
    }>(),
    {
        show: false,
        tabs: () => [],
        pageNodes: () => [],
        busy: false,
    }
);

const emit = defineEmits<{
    close: [];
    publish: [
        payload: {
            nodeId: string | null;
            newServerName: string;
            pages: { name: string; content: string; label: string; tabId: string }[];
            generateIndex: boolean;
        },
    ];
}>();

const selectedNodeId = ref("");
const newServerName = ref("");
const entries = ref<PublishEntry[]>([]);
const generateIndex = ref(true);
const dragIndex = ref(-1);
const dragOverIndex = ref(-1);

const includedCount = computed(() => entries.value.filter((e) => e.include && e.filename.trim()).length);
const canSubmit = computed(() => {
    if (selectedNodeId.value === NEW_SERVER) {
        return newServerName.value.trim().length > 0;
    }
    return Boolean(selectedNodeId.value);
});

function sanitizeFilename(value: string) {
    return String(value || "")
        .replace(/\s+/g, "_")
        .replace(/[^\w.-]/g, "")
        .replace(/\.{2,}/g, ".")
        .replace(/^\.+/, "");
}

function defaultFilename(tab: EditorTab, index: number) {
    const raw = String(tab?.name || "").trim();
    const cleaned = sanitizeFilename(raw.replace(/\s+/g, "_"));
    const lower = cleaned.toLowerCase();
    for (const ext of ALLOWED_PAGE_EXTENSIONS) {
        if (lower.endsWith(ext)) {
            return cleaned;
        }
    }
    const base = cleaned || `page_${index + 1}`;
    return `${base}.mu`;
}

function reset() {
    selectedNodeId.value = props.pageNodes[0]?.node_id || NEW_SERVER;
    newServerName.value = "";
    generateIndex.value = true;
    dragIndex.value = -1;
    dragOverIndex.value = -1;
    entries.value = props.tabs.map((tab, index) => ({
        tabId: tab.id,
        tabName: tab.name || "",
        content: tab.content,
        include: true,
        filename: defaultFilename(tab, index),
    }));
}

watch(
    () => props.show,
    (visible) => {
        if (visible) {
            reset();
        }
    },
    { immediate: true }
);

function moveEntry(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= entries.value.length) {
        return;
    }
    const [item] = entries.value.splice(index, 1);
    entries.value.splice(target, 0, item);
}

function onDragStart(index: number) {
    dragIndex.value = index;
}

function onDrop(index: number) {
    if (dragIndex.value < 0 || dragIndex.value === index) {
        return;
    }
    const [item] = entries.value.splice(dragIndex.value, 1);
    entries.value.splice(index, 0, item);
    dragIndex.value = -1;
}

function close() {
    if (props.busy) {
        return;
    }
    emit("close");
}

function submit() {
    const pages = entries.value
        .filter((e) => e.include && e.filename.trim())
        .map((e) => ({
            name: e.filename.trim(),
            content: e.content,
            label: e.tabName,
            tabId: e.tabId,
        }));
    if (pages.length === 0 || !canSubmit.value) {
        return;
    }
    emit("publish", {
        nodeId: selectedNodeId.value === NEW_SERVER ? null : selectedNodeId.value,
        newServerName: selectedNodeId.value === NEW_SERVER ? newServerName.value.trim() : "",
        pages,
        generateIndex: generateIndex.value,
    });
}

defineExpose({
    selectedNodeId,
    newServerName,
    entries,
    canSubmit,
    sanitizeFilename,
    moveEntry,
    onDragStart,
    onDrop,
    submit,
    reset,
});
</script>
