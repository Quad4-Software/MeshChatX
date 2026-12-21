<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Transition
        enter-active-class="transition ease-out duration-200"
        enter-from-class="opacity-0"
        enter-to-class="opacity-100"
        leave-active-class="transition ease-in duration-150"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
    >
        <div
            v-if="url"
            ref="imageModalOverlay"
            tabindex="-1"
            role="dialog"
            aria-modal="true"
            data-testid="image-viewer"
            class="fixed inset-0 z-150 flex flex-col bg-black/85 outline-hidden backdrop-blur-xs dark:bg-black/90 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            @keydown.left.prevent="emit('navigate', -1)"
            @keydown.right.prevent="emit('navigate', 1)"
            @keydown.escape.prevent="emit('close')"
        >
            <div
                class="flex shrink-0 items-center justify-between gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]"
            >
                <div class="pointer-events-auto flex items-center gap-2">
                    <button
                        type="button"
                        data-testid="image-viewer-download"
                        class="inline-flex size-11 items-center justify-center rounded-xl bg-black/55 text-white transition-colors hover:bg-black/70"
                        :title="$t('messages.save_image_to_device')"
                        :aria-label="$t('messages.save_image_to_device')"
                        @click.stop="emit('download')"
                    >
                        <MaterialDesignIcon icon-name="download" class="size-5" />
                    </button>
                    <button
                        type="button"
                        data-testid="image-viewer-zoom-out"
                        class="inline-flex size-11 items-center justify-center rounded-xl bg-black/55 text-white transition-colors hover:bg-black/70 disabled:opacity-40"
                        :title="$t('messages.image_zoom_out')"
                        :aria-label="$t('messages.image_zoom_out')"
                        :disabled="scale <= minScale"
                        @click.stop="zoomBy(1 / 1.25)"
                    >
                        <MaterialDesignIcon icon-name="magnify-minus-outline" class="size-5" />
                    </button>
                    <button
                        type="button"
                        data-testid="image-viewer-zoom-in"
                        class="inline-flex size-11 items-center justify-center rounded-xl bg-black/55 text-white transition-colors hover:bg-black/70 disabled:opacity-40"
                        :title="$t('messages.image_zoom_in')"
                        :aria-label="$t('messages.image_zoom_in')"
                        :disabled="scale >= maxScale"
                        @click.stop="zoomBy(1.25)"
                    >
                        <MaterialDesignIcon icon-name="magnify-plus-outline" class="size-5" />
                    </button>
                </div>
                <button
                    type="button"
                    data-testid="image-viewer-close"
                    class="pointer-events-auto inline-flex size-11 items-center justify-center rounded-xl bg-black/55 text-white transition-colors hover:bg-black/70"
                    :title="$t('common.close')"
                    :aria-label="$t('common.close')"
                    @click.stop="emit('close')"
                >
                    <MaterialDesignIcon icon-name="close" class="size-5" />
                </button>
            </div>
            <div
                ref="stage"
                data-testid="image-viewer-stage"
                class="min-h-0 flex-1 overflow-auto overscroll-contain touch-none mx-3"
                :class="scale > 1 ? 'cursor-grab' : ''"
                @pointerdown="onPointerDown"
                @pointermove="onPointerMove"
                @pointerup="onPointerUp"
                @pointercancel="onPointerUp"
            >
                <div class="flex w-max min-h-full min-w-full items-center justify-center" @click="onStageClick">
                    <img
                        ref="image"
                        :src="url"
                        :style="imageStyle"
                        class="h-auto max-w-none shrink-0 rounded-xl select-none"
                        alt=""
                        draggable="false"
                        @load="measureStage"
                        @click.stop
                        @dblclick.stop="resetZoom"
                        @contextmenu.stop="emit('contextmenu', $event)"
                    />
                </div>
            </div>
            <button
                v-if="gallery && gallery.length > 1"
                type="button"
                class="absolute top-1/2 left-2 z-30 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/70"
                aria-label="Previous image"
                @click.stop="emit('navigate', -1)"
            >
                <MaterialDesignIcon icon-name="chevron-left" class="size-7" />
            </button>
            <button
                v-if="gallery && gallery.length > 1"
                type="button"
                class="absolute top-1/2 right-2 z-30 inline-flex size-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/70"
                aria-label="Next image"
                @click.stop="emit('navigate', 1)"
            >
                <MaterialDesignIcon icon-name="chevron-right" class="size-7" />
            </button>
            <div
                v-if="gallery && gallery.length > 1"
                class="pointer-events-none mt-2 shrink-0 self-center rounded-full bg-black/55 px-3 py-1 text-xs font-medium text-white"
            >
                {{ index + 1 }} / {{ gallery.length }}
            </div>
        </div>
    </Transition>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import MaterialDesignIcon from "../../MaterialDesignIcon.vue";

const props = withDefaults(
    defineProps<{
        url?: string;
        gallery?: any[] | null;
        index?: number;
    }>(),
    {
        url: "",
        gallery: null,
        index: 0,
    }
);

const emit = defineEmits<{
    close: [];
    navigate: [direction: number];
    download: [];
    contextmenu: [event: MouseEvent];
}>();

const minScale = 1;
const maxScale = 8;

const imageModalOverlay = ref<HTMLElement | null>(null);
const stage = ref<HTMLElement | null>(null);
const scale = ref(1);
const image = ref<HTMLImageElement | null>(null);
const fittedWidth = ref(0);

let resizeObserver: ResizeObserver | null = null;
let wheelTarget: HTMLElement | null = null;
let drag: { id: number; x: number; y: number; left: number; top: number; moved: boolean } | null = null;
let suppressClick = false;

const imageStyle = computed(() => {
    return { width: `${fittedWidth.value * scale.value}px` };
});

function clampScale(value: number) {
    return Math.min(maxScale, Math.max(minScale, value));
}

function measureStage() {
    const el = stage.value;
    const img = image.value;
    if (!el || !img) return;
    const { naturalWidth, naturalHeight } = img;
    const width = el.offsetWidth || el.clientWidth;
    const height = el.offsetHeight || el.clientHeight;
    fittedWidth.value =
        naturalWidth && naturalHeight ? Math.min(width, naturalWidth, (height * naturalWidth) / naturalHeight) : width;
}

function resetZoom() {
    scale.value = 1;
    const el = stage.value;
    if (el) {
        el.scrollLeft = 0;
        el.scrollTop = 0;
    }
}

watch(
    () => props.url,
    () => {
        fittedWidth.value = 0;
        resetZoom();
        nextTick(measureStage);
    }
);

function onWheel(event: WheelEvent) {
    const el = stage.value;
    if (!el) {
        return;
    }
    event.preventDefault();
    if (event.deltaY) zoomBy(event.deltaY < 0 ? 1.12 : 1 / 1.12, event);
}

function bindWheel(el: HTMLElement | null) {
    if (wheelTarget === el) {
        return;
    }
    if (wheelTarget) {
        wheelTarget.removeEventListener("wheel", onWheel);
    }
    wheelTarget = el;
    if (wheelTarget) {
        wheelTarget.addEventListener("wheel", onWheel, { passive: false });
    }
}

watch(
    imageModalOverlay,
    (el) => {
        bindWheel(el);
        el?.focus({ preventScroll: true });
    },
    { flush: "post" }
);

watch(stage, (el) => {
    resizeObserver?.disconnect();
    resizeObserver = null;
    if (!el) {
        return;
    }
    if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => {
            measureStage();
        });
        resizeObserver.observe(el);
    }
    measureStage();
});

onBeforeUnmount(() => {
    bindWheel(null);
    resizeObserver?.disconnect();
    resizeObserver = null;
});

function zoomBy(factor: number, event?: WheelEvent) {
    const el = stage.value;
    measureStage();
    const prev = scale.value;
    const next = clampScale(prev * factor);
    if (!el || next === prev) {
        scale.value = next;
        return;
    }
    const rect = el.getBoundingClientRect();
    const before = image.value?.getBoundingClientRect();
    if (!before) return;
    const cx = event?.clientX ?? rect.left + rect.width / 2;
    const cy = event?.clientY ?? rect.top + rect.height / 2;
    const ratio = next / prev;
    scale.value = next;
    nextTick(() => {
        const after = image.value?.getBoundingClientRect();
        if (!after) return;
        el.scrollLeft += after.left + (cx - before.left) * ratio - cx;
        el.scrollTop += after.top + (cy - before.top) * ratio - cy;
    });
}

function onPointerDown(event: PointerEvent) {
    suppressClick = false;
    if (event.button !== 0 || scale.value <= 1) {
        return;
    }
    const el = stage.value;
    if (!el) {
        return;
    }
    drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        left: el.scrollLeft,
        top: el.scrollTop,
        moved: false,
    };
}

function onPointerMove(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) {
        return;
    }
    const el = stage.value;
    if (!el) {
        return;
    }
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 4) {
        el.setPointerCapture?.(event.pointerId);
        drag.moved = true;
    }
    el.scrollLeft = drag.left - dx;
    el.scrollTop = drag.top - dy;
}

function onPointerUp(event: PointerEvent) {
    if (!drag || drag.id !== event.pointerId) {
        return;
    }
    const moved = drag.moved;
    const el = stage.value;
    el?.releasePointerCapture?.(event.pointerId);
    drag = null;
    if (moved) {
        suppressClick = true;
    }
}

function onStageClick(event: MouseEvent) {
    if (suppressClick) {
        suppressClick = false;
        event.stopPropagation();
        return;
    }
    if (event.target === event.currentTarget) {
        emit("close");
    }
}

function focusOverlay() {
    nextTick(() => {
        imageModalOverlay.value?.focus?.();
    });
}

defineExpose({ focusOverlay });
</script>
