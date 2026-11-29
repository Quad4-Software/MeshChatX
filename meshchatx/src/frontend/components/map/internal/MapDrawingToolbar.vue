<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="absolute z-20 flex transform-gpu" :class="containerClass">
        <button
            v-if="isMobile"
            type="button"
            data-testid="map-drawing-toolbar-toggle"
            class="min-h-11 min-w-11 p-2 rounded-full inline-flex items-center justify-center bg-sem-surface border border-sem-border shadow-2xl text-sem-fg-muted transition-all active:scale-90"
            :class="{ 'bg-sem-action-primary text-sem-action-primary-text': hasActiveTool }"
            :aria-expanded="mobileExpanded"
            :aria-label="$t('map.toolbar_draw')"
            :title="$t('map.toolbar_draw')"
            @click="mobileExpanded = !mobileExpanded"
        >
            <MaterialDesignIcon :icon-name="toggleIcon" class="size-[18px]" />
        </button>
        <div
            v-show="!isMobile || mobileExpanded"
            data-testid="map-drawing-toolbar-panel"
            class="bg-sem-surface shadow-2xl max-w-full border-0"
            :class="panelClass"
        >
            <span class="hidden md:inline px-1 text-[9px] font-semibold uppercase tracking-wide text-sem-fg-muted">{{
                $t("map.toolbar_draw")
            }}</span>
            <button
                v-for="tool in tools"
                :key="tool.type"
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center transition-all hover:scale-110 active:scale-90"
                :class="
                    drawType === tool.type && !measuring && !bearingMode
                        ? 'bg-sem-action-primary text-sem-action-primary-text shadow-lg shadow-sem-action-primary/30'
                        : 'hover:bg-sem-surface-muted text-sem-fg-muted'
                "
                :title="$t(`map.tool_${tool.type.toLowerCase()}`)"
                @click="act('toggle-draw', tool.type)"
            >
                <MaterialDesignIcon :icon-name="tool.icon" class="size-[18px] sm:size-5!" />
            </button>
            <div :class="separatorClass"></div>
            <span class="hidden md:inline px-1 text-[9px] font-semibold uppercase tracking-wide text-sem-fg-muted">{{
                $t("map.toolbar_measure")
            }}</span>
            <button
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center transition-all hover:scale-110 active:scale-90"
                :class="
                    measuring && !bearingMode
                        ? 'bg-sem-action-primary text-sem-action-primary-text shadow-lg shadow-sem-action-primary/30'
                        : 'hover:bg-sem-surface-muted text-sem-fg-muted'
                "
                :title="$t('map.tool_measure')"
                @click="act('toggle-measure')"
            >
                <MaterialDesignIcon icon-name="ruler" class="size-[18px] sm:size-5!" />
            </button>
            <button
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center transition-all hover:scale-110 active:scale-90"
                :class="
                    bearingMode
                        ? 'bg-sem-success text-white shadow-lg shadow-teal-600/30'
                        : 'hover:bg-sem-surface-muted text-sem-fg-muted'
                "
                :title="$t('map.tool_bearing')"
                @click="act('toggle-bearing')"
            >
                <MaterialDesignIcon icon-name="compass-outline" class="size-[18px] sm:size-5!" />
            </button>
            <button
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center hover:bg-sem-danger/15 dark:hover:bg-sem-danger/15 text-sem-danger transition-all hover:scale-110 active:scale-90"
                :title="$t('map.tool_clear')"
                @click="act('clear')"
            >
                <MaterialDesignIcon icon-name="trash-can-outline" class="size-[18px] sm:size-5!" />
            </button>
            <button
                v-if="selectedFeature"
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center bg-sem-info/15 text-sem-info transition-all hover:scale-110 active:scale-90"
                :title="$t('map.edit_note')"
                @click="act('edit-note', selectedFeature)"
            >
                <MaterialDesignIcon icon-name="note-edit-outline" class="size-[18px] sm:size-5!" />
            </button>
            <button
                v-if="selectedFeature && !selectedFeature.get('telemetry')"
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center bg-sem-danger/15 text-sem-danger transition-all hover:scale-110 active:scale-90 animate-pulse"
                :title="$t('map.delete_selected')"
                @click="act('delete-feature')"
            >
                <MaterialDesignIcon icon-name="selection-remove" class="size-[18px] sm:size-5!" />
            </button>
            <div :class="separatorClass"></div>
            <span class="hidden md:inline px-1 text-[9px] font-semibold uppercase tracking-wide text-sem-fg-muted">{{
                $t("map.toolbar_files")
            }}</span>
            <button
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center hover:bg-sem-surface-muted text-sem-fg-muted transition-all hover:scale-110 active:scale-90"
                :title="$t('map.save_drawing')"
                @click="act('save')"
            >
                <MaterialDesignIcon icon-name="content-save-outline" class="size-[18px] sm:size-5!" />
            </button>
            <button
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center hover:bg-sem-surface-muted text-sem-fg-muted transition-all hover:scale-110 active:scale-90"
                :title="$t('map.load_drawing')"
                @click="act('load')"
            >
                <MaterialDesignIcon icon-name="folder-open-outline" class="size-[18px] sm:size-5!" />
            </button>
            <div :class="separatorClass"></div>
            <button
                class="min-h-11 min-w-11 p-1.5 sm:p-2 rounded-xl inline-flex items-center justify-center hover:bg-sem-info/15 dark:hover:bg-sem-info/15 text-sem-info transition-all hover:scale-110 active:scale-90"
                :title="$t('map.go_to_my_location')"
                @click="act('locate')"
            >
                <MaterialDesignIcon icon-name="crosshairs-gps" class="size-[18px] sm:size-5!" />
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import MaterialDesignIcon from "../../MaterialDesignIcon.vue";

const props = withDefaults(
    defineProps<{
        tools: any[];
        drawType?: string | null;
        measuring?: boolean;
        bearingMode?: boolean;
        bearingFromGps?: boolean;
        exportMode?: boolean;
        selectedFeature?: Record<string, any> | null;
        isMobile?: boolean;
    }>(),
    {
        drawType: null,
        measuring: false,
        bearingMode: false,
        bearingFromGps: false,
        exportMode: false,
        selectedFeature: null,
        isMobile: false,
    }
);

const emit = defineEmits<{
    "toggle-draw": [type: string];
    "toggle-measure": [];
    "toggle-bearing": [];
    clear: [];
    "edit-note": [feature: any];
    "delete-feature": [];
    save: [];
    load: [];
    locate: [];
}>();

const mobileExpanded = ref(false);

const hasActiveTool = computed(() => Boolean(props.drawType) || props.measuring || props.bearingMode);

const toggleIcon = computed(() => {
    if (props.bearingMode) {
        return "compass-outline";
    }
    if (props.measuring) {
        return "ruler";
    }
    if (props.drawType) {
        const active = (props.tools || []).find((t) => t.type === props.drawType);
        if (active?.icon) {
            return active.icon;
        }
    }
    return "pencil-ruler";
});

const containerClass = computed(() =>
    props.isMobile
        ? "top-2 left-2 flex-col items-start gap-1.5 max-w-[calc(100%-1rem)]"
        : "top-2 left-1/2 -translate-x-1/2 flex-col items-center gap-2 w-max max-w-[calc(100%-7rem)]"
);

const panelClass = computed(() =>
    props.isMobile
        ? "map-drawing-toolbar-mobile-panel flex flex-col items-center justify-center p-0.5 gap-0 rounded-2xl max-h-[70dvh] overflow-y-auto"
        : "flex flex-row flex-wrap items-center justify-center p-0.5 sm:p-1 gap-0 sm:gap-0.5 rounded-2xl"
);

const separatorClass = computed(() =>
    props.isMobile
        ? "h-px w-6 bg-sem-surface-muted mx-auto my-0.5"
        : "w-px h-6 bg-sem-surface-muted my-auto mx-0.5 sm:mx-1"
);

function act(event: any, payload?: any) {
    if (payload === undefined) {
        emit(event);
    } else {
        emit(event, payload);
    }
    if (props.isMobile) {
        mobileExpanded.value = false;
    }
}

function collapseMobile() {
    mobileExpanded.value = false;
}

defineExpose({ collapseMobile, mobileExpanded });
</script>
