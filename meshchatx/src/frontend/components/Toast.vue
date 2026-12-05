<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div
        class="fixed max-sm:bottom-[calc(4.5rem+max(1.25rem,env(safe-area-inset-bottom,0px)))] bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 z-100 flex flex-col gap-2 pointer-events-none w-[calc(100%-2rem)] max-w-sm sm:w-auto sm:max-w-md"
        role="status"
        aria-live="polite"
        aria-atomic="false"
    >
        <TransitionGroup name="toast">
            <div
                v-for="toast in toasts"
                :key="toast.id"
                ref="toastRefs"
                class="pointer-events-auto flex items-center p-4 w-full sm:min-w-[300px] sm:max-w-md rounded-xl shadow-lg border backdrop-blur-md bg-sem-glass transition-all duration-300 select-text touch-pan-y"
                :class="[toastClass(toast.type), toast.swipeClass]"
                :style="toastSwipeStyle(toast)"
                @touchstart="onTouchStart($event, toast)"
                @touchmove="onTouchMove($event, toast)"
                @touchend="onTouchEnd(toast)"
                @touchcancel="onTouchEnd(toast)"
            >
                <!-- icon -->
                <div class="mr-3 shrink-0">
                    <MaterialDesignIcon
                        v-if="toast.type === 'success'"
                        icon-name="check-circle"
                        class="h-6 w-6 text-sem-success"
                    />
                    <MaterialDesignIcon
                        v-else-if="toast.type === 'error'"
                        icon-name="alert-circle"
                        class="h-6 w-6 text-sem-danger"
                    />
                    <MaterialDesignIcon
                        v-else-if="toast.type === 'warning'"
                        icon-name="alert"
                        class="h-6 w-6 text-sem-warning"
                    />
                    <MaterialDesignIcon
                        v-else-if="toast.type === 'loading'"
                        icon-name="loading"
                        class="h-6 w-6 text-sem-info animate-spin"
                    />
                    <MaterialDesignIcon v-else icon-name="information" class="h-6 w-6 text-sem-info" />
                </div>

                <!-- content -->
                <div class="flex-1 mr-2 text-sm font-medium text-sem-fg min-w-0">
                    <div class="break-words">{{ toastMessage(toast.message) }}</div>
                    <ul
                        v-if="toast.details && toast.details.length"
                        class="mt-2.5 list-disc list-outside pl-4 space-y-1.5 text-xs font-normal text-sem-fg/80 leading-snug max-h-40 overflow-y-auto overflow-x-hidden break-words"
                    >
                        <li v-for="(line, index) in toast.details" :key="index">{{ line }}</li>
                    </ul>
                    <button
                        v-if="toast.action && toast.action.label"
                        type="button"
                        class="mt-2 inline-flex min-h-[36px] items-center rounded-lg border border-sem-border px-3 text-xs font-bold text-sem-accent transition-colors hover:bg-sem-surface-raised"
                        @click="runAction(toast)"
                    >
                        {{ toastMessage(toast.action.label) }}
                    </button>
                </div>

                <!-- close button -->
                <button
                    type="button"
                    class="ml-auto inline-flex min-h-[44px] min-w-[44px] items-center justify-center -my-2 -mr-2 text-sem-fg-muted hover:text-sem-fg"
                    :aria-label="$t('common.close')"
                    @click="remove(toast.id, true)"
                >
                    <MaterialDesignIcon icon-name="close" class="h-4 w-4" />
                </button>
            </div>
        </TransitionGroup>
    </div>
</template>

<script setup lang="ts">
import { getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import GlobalEmitter from "../js/GlobalEmitter";
import { EMITTER_EVENTS } from "../js/constants";
import { getUiI18n, useTranslateUi } from "../js/localeLoader.js";
import MaterialDesignIcon from "./MaterialDesignIcon.vue";

defineOptions({ name: "Toast" });

const MAX_TOASTS = 8;
// When the user dismisses a keyed toast, suppress re-adding that key while
// emitters keep firing. Poll loops (e.g. propagation sync updates every
// 500ms) would otherwise resurrect the toast the instant it is closed.
// The suppression refreshes on each suppressed emit, so it lifts 60s after
// the emitter goes quiet rather than blocking future uses of the key.
const DISMISS_SUPPRESS_MS = 60000;

interface ToastAction {
    label?: string;
    handler?: () => void;
}

interface ToastInput {
    key?: string | null;
    message?: string;
    details?: unknown;
    type?: string;
    duration?: number;
    action?: ToastAction | null;
}

interface ToastItem {
    id: number;
    key: string | null;
    message?: string;
    details: unknown[];
    type: string;
    duration: number;
    timer: ReturnType<typeof setTimeout> | null;
    action: ToastAction | null;
    _swipeX: number;
    _swiping: boolean;
    _startX?: number;
    swipeClass: string;
}

const instance = getCurrentInstance();
const t = useTranslateUi();

function te(key: string): boolean {
    const proxyTe = (instance?.proxy as any)?.$te;
    if (typeof proxyTe === "function") {
        return proxyTe(key);
    }
    const composer: any = getUiI18n();
    return typeof composer?.te === "function" ? composer.te(key) : false;
}

const toasts = ref<ToastItem[]>([]);
const swipeThreshold = 100;
const suppressedKeys = new Map<string, number>();
let counter = 0;

function toastMessage(message: string) {
    if (message && te(message)) {
        return t(message);
    }
    return message;
}

function isMobileViewport() {
    try {
        return window.matchMedia("(max-width: 639px)").matches;
    } catch {
        return false;
    }
}

function remove(id: number, userInitiated = false) {
    const index = toasts.value.findIndex((toast) => toast.id === id);
    if (index !== -1) {
        const toast = toasts.value[index];
        if (toast.timer) {
            clearTimeout(toast.timer);
        }
        toasts.value.splice(index, 1);
        if (toast.key != null) {
            if (userInitiated) {
                suppressedKeys.set(toast.key, Date.now());
            }
            GlobalEmitter.emit(EMITTER_EVENTS.TOAST_DISMISSED, { key: toast.key });
        }
    }
}

function runAction(toast: ToastItem) {
    const handler = toast?.action?.handler;
    remove(toast.id);
    if (typeof handler === "function") {
        try {
            handler();
        } catch (e) {
            console.error("toast action failed", e);
        }
    }
}

function add(toast: ToastInput) {
    // Generate a stable key for unkeyed toasts so identical messages do not
    // stack into a tower when a retry loop, poll, or watchdog fires repeatedly.
    let toastKey = toast.key;
    if (toastKey == null) {
        toastKey = `__unkeyed:${String(toast.type || "info")}:${String(toast.message || "")}`;
    }

    // User dismissed this key: swallow re-emits while the emitter
    // keeps firing, and refresh the window on each attempt.
    const suppressedAt = suppressedKeys.get(toastKey);
    if (suppressedAt != null) {
        if (Date.now() - suppressedAt < DISMISS_SUPPRESS_MS) {
            suppressedKeys.set(toastKey, Date.now());
            return;
        }
        suppressedKeys.delete(toastKey);
    }

    // Check if a toast with the same key already exists
    const existingIndex = toasts.value.findIndex((item) => item.key === toastKey);
    if (existingIndex !== -1) {
        const existingToast = toasts.value[existingIndex];

        // Clear existing timeout if it exists
        if (existingToast.timer) {
            clearTimeout(existingToast.timer);
        }

        // Update existing toast
        existingToast.message = toast.message;
        existingToast.type = toast.type || "info";
        existingToast.duration = toast.duration !== undefined ? toast.duration : 5000;
        existingToast.details = Array.isArray(toast.details) ? toast.details : [];
        existingToast.action = toast.action || null;

        if (existingToast.duration > 0) {
            existingToast.timer = setTimeout(() => {
                remove(existingToast.id);
            }, existingToast.duration);
        } else {
            existingToast.timer = null;
        }
        return;
    }

    const id = counter++;
    const newToast: ToastItem = {
        id,
        key: toastKey,
        message: toast.message,
        details: Array.isArray(toast.details) ? toast.details : [],
        type: toast.type || "info",
        duration: toast.duration !== undefined ? toast.duration : 5000,
        timer: null,
        action: toast.action || null,
        _swipeX: 0,
        _swiping: false,
        swipeClass: "",
    };

    if (newToast.duration > 0) {
        newToast.timer = setTimeout(() => {
            remove(id);
        }, newToast.duration);
    }

    // Mobile shows a single toast at a time. Evict older entries so the
    // newest message replaces the current one instead of stacking.
    if (isMobileViewport()) {
        for (const existing of [...toasts.value]) {
            remove(existing.id);
        }
    }

    toasts.value.push(newToast);
    // Backstop cap: unkeyed zero-duration toasts otherwise persist
    // forever when a dismiss call is skipped on an error path.
    while (toasts.value.length > MAX_TOASTS) {
        const evicted = toasts.value.shift();
        if (evicted?.timer) {
            clearTimeout(evicted.timer);
        }
    }
}

function dismissAll() {
    for (const toast of [...toasts.value]) {
        remove(toast.id, true);
    }
}

function toastClass(type: string) {
    switch (type) {
        case "success":
            return "border-sem-success/30";
        case "error":
            return "border-sem-danger/30";
        case "warning":
            return "border-sem-warning/30";
        default:
            return "border-sem-info/30";
    }
}

function toastSwipeStyle(toast: ToastItem) {
    const x = toast._swipeX || 0;
    if (x === 0) return {};
    return {
        transform: `translateX(${x}px)`,
        transition: toast._swiping ? "none" : "transform 0.3s ease",
        opacity: `${1 - Math.min(Math.abs(x) / swipeThreshold, 0.6)}`,
    };
}

function onTouchStart(event: TouchEvent, toast: ToastItem) {
    if (event.touches.length !== 1) return;
    toast._startX = event.touches[0].clientX;
    toast._swipeX = 0;
    toast._swiping = true;
    toast.swipeClass = "";
}

function onTouchMove(event: TouchEvent, toast: ToastItem) {
    if (!toast._swiping || event.touches.length !== 1 || toast._startX == null) return;
    const deltaX = event.touches[0].clientX - toast._startX;
    toast._swipeX = deltaX;
}

function onTouchEnd(toast: ToastItem) {
    if (!toast._swiping) return;
    toast._swiping = false;
    if (Math.abs(toast._swipeX) >= swipeThreshold) {
        toast.swipeClass = toast._swipeX > 0 ? "toast-swipe-out-right" : "toast-swipe-out-left";
        nextTick(() => {
            setTimeout(() => remove(toast.id, true), 250);
        });
    } else {
        toast._swipeX = 0;
    }
}

let toastHandler: ((toast: ToastInput) => void) | null = null;
let dismissHandler: ((payload: { key?: string | null }) => void) | null = null;
let escapeHandler: ((event: KeyboardEvent) => void) | null = null;

onMounted(() => {
    toastHandler = (toast) => {
        add(toast);
    };
    dismissHandler = ({ key }) => {
        if (key == null) {
            return;
        }
        // An explicit dismiss means the emitter's episode ended, so the
        // key is free to toast again.
        suppressedKeys.delete(key);
        const index = toasts.value.findIndex((toast) => toast.key === key);
        if (index !== -1) {
            remove(toasts.value[index].id);
        }
    };
    GlobalEmitter.on(EMITTER_EVENTS.TOAST, toastHandler);
    GlobalEmitter.on(EMITTER_EVENTS.TOAST_DISMISS, dismissHandler);
    escapeHandler = (event) => {
        if (event.key === "Escape" && toasts.value.length) {
            dismissAll();
        }
    };
    window.addEventListener("keydown", escapeHandler);
});

onBeforeUnmount(() => {
    if (toastHandler) {
        GlobalEmitter.off(EMITTER_EVENTS.TOAST, toastHandler);
    }
    if (dismissHandler) {
        GlobalEmitter.off(EMITTER_EVENTS.TOAST_DISMISS, dismissHandler);
    }
    if (escapeHandler) {
        window.removeEventListener("keydown", escapeHandler);
    }
});

defineExpose({ toasts, add, remove, dismissAll, onTouchStart, onTouchMove, onTouchEnd });
</script>

<style scoped>
.toast-enter-active,
.toast-leave-active {
    transition: all 0.3s ease;
}
.toast-enter-from {
    opacity: 0;
    transform: translateY(30px);
}
.toast-leave-to {
    opacity: 0;
    transform: translateY(30px);
}
@media (min-width: 640px) {
    .toast-enter-from {
        transform: translateX(30px);
    }
    .toast-leave-to {
        transform: translateX(30px);
    }
}
.toast-swipe-out-left {
    transform: translateX(-120%) !important;
    opacity: 0 !important;
    transition:
        transform 0.25s ease,
        opacity 0.25s ease !important;
}
.toast-swipe-out-right {
    transform: translateX(120%) !important;
    opacity: 0 !important;
    transition:
        transform 0.25s ease,
        opacity 0.25s ease !important;
}
</style>
