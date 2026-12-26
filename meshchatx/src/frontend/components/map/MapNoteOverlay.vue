<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- inline note editor (overlay) -->
    <div ref="noteOverlayElement" class="absolute z-40">
        <div
            v-if="editingFeature && !isMobileScreen"
            class="bg-sem-surface rounded-xl shadow-2xl border border-sem-border p-4 w-64 transform -translate-x-1/2 -translate-y-full mb-6"
        >
            <div class="flex items-center justify-between mb-2">
                <span class="text-sm font-bold text-sem-fg flex items-center gap-1">
                    <MaterialDesignIcon icon-name="note-edit" class="size-4 text-sem-warning" />
                    Edit Note
                </span>
                <button class="text-sem-fg-muted hover:text-sem-fg" @click="closeNoteEditor">
                    <MaterialDesignIcon icon-name="close" class="size-4" />
                </button>
            </div>
            <textarea
                v-model="noteText"
                class="w-full h-24 p-2 text-sm bg-sem-surface-muted border border-sem-border rounded-lg focus:ring-2 focus:ring-sem-warning focus:border-transparent outline-hidden resize-none text-sem-fg"
                placeholder="Type your note here..."
            ></textarea>
            <div class="flex justify-between mt-3">
                <button
                    class="px-3 py-1.5 text-xs font-semibold text-sem-danger hover:bg-sem-danger/15 dark:hover:bg-sem-danger/15 rounded-lg transition-colors flex items-center gap-1"
                    @click="deleteNote"
                >
                    <MaterialDesignIcon icon-name="trash-can-outline" class="size-3.5" />
                    Delete
                </button>
                <button
                    class="px-3 py-1.5 text-xs font-semibold bg-sem-warning text-white hover:bg-sem-warning rounded-lg shadow-xs transition-colors"
                    @click="saveNote"
                >
                    Save
                </button>
            </div>
        </div>
    </div>

    <div ref="drawFeatureInfoElement" class="absolute z-45 pointer-events-none">
        <div
            v-show="drawFeatureInfoPayload"
            class="info-popup pointer-events-auto min-w-52 max-w-[min(22rem,calc(100vw-2rem))] max-h-[min(22rem,calc(100vh-6rem))] overflow-y-auto rounded-xl border border-sem-border bg-sem-surface dark:bg-sem-surface backdrop-blur-sm shadow-xl px-3 py-2.5 transform -translate-x-1/2 -translate-y-full mb-2"
            @click.stop
            @mousedown.stop
            @pointerdown.stop
            @touchstart.stop
        >
            <template v-if="drawFeatureInfoPayload">
                <div class="flex items-start justify-between gap-2 mb-1">
                    <div v-if="drawFeatureInfoPayload.iconSrc" class="flex justify-center shrink-0">
                        <img
                            :src="drawFeatureInfoPayload.iconSrc"
                            alt=""
                            class="max-h-12 max-w-18 object-contain rounded-sm border border-sem-border bg-sem-surface-muted/50"
                        />
                    </div>
                    <div class="flex items-center gap-0.5 ml-auto shrink-0">
                        <button
                            v-if="!drawFeatureInfoEditing && canEditSelectedDrawFeature"
                            type="button"
                            class="p-1 rounded-md text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted"
                            :title="$t('map.feature_edit')"
                            @click.stop="startDrawFeatureInfoEdit"
                        >
                            <MaterialDesignIcon icon-name="pencil" class="size-3.5" />
                        </button>
                        <button
                            type="button"
                            class="p-1 rounded-md text-sem-fg-muted hover:text-sem-fg hover:bg-sem-surface-muted"
                            :title="$t('common.close')"
                            @click.stop="clearDrawFeatureSelection"
                        >
                            <MaterialDesignIcon icon-name="close" class="size-3.5" />
                        </button>
                    </div>
                </div>
                <template v-if="drawFeatureInfoEditing">
                    <label class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-wider mb-0.5">
                        {{ $t("map.feature_name") }}
                    </label>
                    <input
                        v-model="drawFeatureEditName"
                        type="text"
                        class="w-full mb-2 px-2 py-1.5 text-xs rounded-lg border border-sem-border bg-sem-surface text-sem-fg"
                    />
                    <label class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-wider mb-0.5">
                        {{ $t("map.feature_description") }}
                    </label>
                    <textarea
                        v-model="drawFeatureEditDescription"
                        rows="5"
                        class="w-full mb-2 px-2 py-1.5 text-[11px] rounded-lg border border-sem-border bg-sem-surface text-sem-fg resize-y"
                    ></textarea>
                    <div class="flex justify-end gap-2">
                        <button
                            type="button"
                            class="px-2 py-1 text-[10px] font-semibold rounded-lg text-sem-fg-muted hover:bg-sem-surface-muted"
                            @click.stop="cancelDrawFeatureInfoEdit"
                        >
                            {{ $t("common.cancel") }}
                        </button>
                        <button
                            type="button"
                            class="px-2 py-1 text-[10px] font-semibold rounded-lg bg-sem-action-primary text-sem-action-primary-text hover:bg-sem-info"
                            @click.stop="saveDrawFeatureInfoEdit"
                        >
                            {{ $t("common.save") }}
                        </button>
                    </div>
                </template>
                <template v-else>
                    <div v-if="drawFeatureInfoPayload.name" class="text-xs font-bold text-sem-fg leading-snug mb-1">
                        {{ drawFeatureInfoPayload.name }}
                    </div>
                    <div
                        v-if="drawFeatureInfoPayload.description && !drawFeatureInfoPayload.descriptionIsHtml"
                        class="text-[11px] text-sem-fg-muted whitespace-pre-wrap wrap-break-word leading-snug"
                    >
                        <template
                            v-for="(part, idx) in splitTextWithLinks(drawFeatureInfoPayload.description)"
                            :key="'d' + idx"
                        >
                            <a
                                v-if="part.kind === 'link'"
                                :href="part.href"
                                target="_blank"
                                rel="noopener noreferrer"
                                class="text-sem-info underline break-all"
                                >{{ part.text }}</a
                            >
                            <span v-else>{{ part.text }}</span>
                        </template>
                    </div>
                    <!-- eslint-disable vue/no-v-html -- sanitized via drawFeatureDescriptionSanitized -->
                    <div
                        v-else-if="drawFeatureDescriptionSafeHtml"
                        class="min-w-0 text-[11px] text-sem-fg-muted prose prose-sm dark:prose-invert max-w-none leading-snug wrap-break-word [&_*]:bg-transparent! [&_*]:text-inherit!"
                        v-html="drawFeatureDescriptionSafeHtml"
                    ></div>
                    <!-- eslint-enable vue/no-v-html -->
                    <dl
                        v-if="drawFeatureInfoPayload.extended.length"
                        class="mt-2 space-y-1.5 border-t border-sem-border pt-2"
                    >
                        <template v-for="row in drawFeatureInfoPayload.extended" :key="row.key">
                            <div class="grid grid-cols-[minmax(0,38%)_1fr] gap-x-2 gap-y-0.5 text-[10px] min-w-0">
                                <dt class="font-semibold text-sem-fg-muted wrap-break-word" :title="row.key">
                                    {{ row.key }}
                                </dt>
                                <dd class="text-sem-fg m-0 wrap-break-word min-w-0">
                                    <template v-for="(part, idx) in splitTextWithLinks(row.value)" :key="row.key + idx">
                                        <a
                                            v-if="part.kind === 'link'"
                                            :href="part.href"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            class="text-sem-info underline break-all"
                                            >{{ part.text }}</a
                                        >
                                        <span v-else>{{ part.text }}</span>
                                    </template>
                                </dd>
                            </div>
                        </template>
                    </dl>
                </template>
            </template>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import { computed, ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { purifyMapFeatureDescription } from "../../js/mapExchange/metadataUtils.js";

const noteText = defineModel("noteText", {
    default: "",
});

const drawFeatureEditName = defineModel("drawFeatureEditName", {
    default: "",
});

const drawFeatureEditDescription = defineModel("drawFeatureEditDescription", {
    default: "",
});

const props = defineProps({
    editingFeature: {
        validator: (value) => value == null || typeof value === "object",
    },
    isMobileScreen: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    closeNoteEditor: {
        validator: (value) => typeof value === "function",
    },
    deleteNote: {
        validator: (value) => typeof value === "function",
    },
    saveNote: {
        validator: (value) => typeof value === "function",
    },
    drawFeatureInfoPayload: {
        validator: (value) => value == null || typeof value === "object",
    },
    drawFeatureInfoEditing: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    canEditSelectedDrawFeature: {
        validator: (value) => value == null || typeof value === "boolean",
    },
    drawFeatureDescriptionSanitized: {
        validator: (value) => value == null || typeof value === "string",
    },
    splitTextWithLinks: {
        validator: (value) => typeof value === "function",
    },
    clearDrawFeatureSelection: {
        validator: (value) => typeof value === "function",
    },
    startDrawFeatureInfoEdit: {
        validator: (value) => typeof value === "function",
    },
    cancelDrawFeatureInfoEdit: {
        validator: (value) => typeof value === "function",
    },
    saveDrawFeatureInfoEdit: {
        validator: (value) => typeof value === "function",
    },
});

const drawFeatureDescriptionSafeHtml = computed(() =>
    purifyMapFeatureDescription(props.drawFeatureDescriptionSanitized)
);

const noteOverlayElement = ref(null);
const drawFeatureInfoElement = ref(null);

defineExpose({
    noteOverlayElement,
    drawFeatureInfoElement,
});
</script>
