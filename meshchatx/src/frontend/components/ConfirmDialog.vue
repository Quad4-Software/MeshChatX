<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Transition name="confirm-dialog">
        <div
            v-if="pendingConfirm"
            class="fixed inset-0 z-9999 flex items-center justify-center p-4"
            role="alertdialog"
            aria-modal="true"
            :aria-labelledby="titleId"
            :aria-describedby="messageId"
        >
            <div class="fixed inset-0 bg-black/50 backdrop-blur-xs shadow-2xl" @click="cancel"></div>

            <div
                ref="dialogPanel"
                class="relative w-full sm:w-auto sm:min-w-[400px] sm:max-w-md bg-sem-surface sm:rounded-3xl rounded-3xl shadow-2xl border border-sem-border overflow-hidden transform transition-all"
                tabindex="-1"
                @click.stop
                @keydown.esc.prevent="cancel"
            >
                <div class="p-8">
                    <div class="flex items-start mb-6">
                        <div
                            class="shrink-0 flex items-center justify-center w-12 h-12 rounded-2xl bg-sem-danger/15 text-sem-danger mr-4"
                        >
                            <MaterialDesignIcon icon-name="alert-circle" class="w-6 h-6" />
                        </div>
                        <div class="flex-1 min-w-0">
                            <h3 :id="titleId" class="text-xl font-black text-sem-fg mb-2">
                                {{ pendingConfirm.title || $t("common.confirm_action") }}
                            </h3>
                            <p
                                :id="messageId"
                                class="text-sem-fg-muted whitespace-pre-wrap leading-relaxed wrap-break-word max-h-[50dvh] overflow-y-auto"
                            >
                                {{ pendingConfirm.message }}
                            </p>
                        </div>
                    </div>

                    <div class="flex flex-col sm:flex-row gap-3 sm:justify-end mt-8">
                        <button
                            ref="cancelButton"
                            type="button"
                            data-confirm-cancel
                            class="secondary-action"
                            @click="cancel"
                        >
                            {{ $t("common.cancel") }}
                        </button>
                        <button ref="confirmButton" type="button" class="danger-action" @click="confirm">
                            {{ $t("common.confirm") }}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </Transition>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import GlobalEmitter from "../js/GlobalEmitter";
import { EMITTER_EVENTS } from "../js/constants";
import MaterialDesignIcon from "./MaterialDesignIcon.vue";

defineOptions({ name: "ConfirmDialog" });

interface ConfirmPayload {
    message?: unknown;
    title?: unknown;
    resolve?: unknown;
    handled?: boolean;
}

function isComposingKey(event: KeyboardEvent) {
    return Boolean(event && (event.isComposing || event.keyCode === 229));
}

function isTextEntryTarget(target: EventTarget | null) {
    if (!target || typeof target !== "object") {
        return false;
    }
    const el = target as HTMLElement;
    const tag = String(el.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") {
        return true;
    }
    return Boolean(el.isContentEditable);
}

const pendingConfirm = ref<{ message: string; title: string } | null>(null);
const dialogPanel = ref<HTMLElement | null>(null);
const cancelButton = ref<HTMLElement | null>(null);
const confirmButton = ref<HTMLElement | null>(null);

let resolvePromise: ((value: boolean) => void) | null = null;
let enterIsDown = false;
let keyboardArmed = false;
const titleId = "confirm-dialog-title";
const messageId = "confirm-dialog-message";

function focusDefaultButton() {
    const button = confirmButton.value;
    if (button && typeof button.focus === "function") {
        button.focus();
    }
}

function show(payload: ConfirmPayload = {}) {
    if (payload && typeof payload === "object") {
        payload.handled = true;
    }
    const { message, title, resolve } = payload;
    if (typeof resolvePromise === "function") {
        resolvePromise(false);
    }
    pendingConfirm.value = {
        message: message == null ? "" : String(message),
        title: typeof title === "string" && title.trim() ? title.trim() : "",
    };
    resolvePromise = typeof resolve === "function" ? (resolve as (value: boolean) => void) : null;
    keyboardArmed = !enterIsDown;
    nextTick(() => {
        if (keyboardArmed) {
            focusDefaultButton();
            return;
        }
        const panel = dialogPanel.value;
        if (panel && typeof panel.focus === "function") {
            panel.focus();
        }
    });
}

function isCancelTarget(target: EventTarget | null) {
    if (!target || typeof target !== "object") {
        return false;
    }
    const button = cancelButton.value;
    if (button && target === button) {
        return true;
    }
    if (
        button &&
        typeof (target as Node).nodeType === "number" &&
        typeof button.contains === "function" &&
        button.contains(target as Node)
    ) {
        return true;
    }
    return (
        typeof (target as HTMLElement).closest === "function" &&
        Boolean((target as HTMLElement).closest("[data-confirm-cancel]"))
    );
}

function trapFocus(event: KeyboardEvent) {
    const panel = dialogPanel.value;
    if (!panel) {
        return;
    }
    const nodes = panel.querySelectorAll("button");
    const list = Array.from(nodes).filter((el) => !(el as HTMLButtonElement).disabled);
    if (list.length === 0) {
        event.preventDefault();
        event.stopPropagation();
        return;
    }
    const first = list[0] as HTMLButtonElement;
    const last = list[list.length - 1] as HTMLButtonElement;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault();
        event.stopPropagation();
        last.focus();
        return;
    }
    if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        event.stopPropagation();
        first.focus();
    }
}

function confirm() {
    if (resolvePromise) {
        resolvePromise(true);
        resolvePromise = null;
    }
    pendingConfirm.value = null;
    keyboardArmed = false;
}

function cancel() {
    if (resolvePromise) {
        resolvePromise(false);
        resolvePromise = null;
    }
    pendingConfirm.value = null;
    keyboardArmed = false;
}

function onWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Enter") {
        enterIsDown = true;
    }
    if (!pendingConfirm.value) {
        return;
    }
    if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
        return;
    }
    if (event.key === "Tab") {
        trapFocus(event);
        return;
    }
    if (event.key !== "Enter") {
        return;
    }
    if (!keyboardArmed || event.repeat || isComposingKey(event)) {
        event.preventDefault();
        event.stopPropagation();
        return;
    }
    if (isCancelTarget(event.target) || isTextEntryTarget(event.target)) {
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    confirm();
}

function onWindowKeyup(event: KeyboardEvent) {
    if (event.key !== "Enter") {
        return;
    }
    enterIsDown = false;
    if (pendingConfirm.value && !keyboardArmed) {
        keyboardArmed = true;
        focusDefaultButton();
    }
}

function dismissForOtherDialog() {
    cancel();
}

onMounted(() => {
    GlobalEmitter.on(EMITTER_EVENTS.CONFIRM, show);
    GlobalEmitter.on(EMITTER_EVENTS.PROMPT, dismissForOtherDialog);
    window.addEventListener("keydown", onWindowKeydown, true);
    window.addEventListener("keyup", onWindowKeyup, true);
});

onBeforeUnmount(() => {
    cancel();
    GlobalEmitter.off(EMITTER_EVENTS.CONFIRM, show);
    GlobalEmitter.off(EMITTER_EVENTS.PROMPT, dismissForOtherDialog);
    window.removeEventListener("keydown", onWindowKeydown, true);
    window.removeEventListener("keyup", onWindowKeyup, true);
});

defineExpose({ pendingConfirm, show, confirm, cancel });
</script>

<style scoped>
.confirm-dialog-enter-active,
.confirm-dialog-leave-active {
    transition: all 0.2s ease;
}

.confirm-dialog-enter-from,
.confirm-dialog-leave-to {
    opacity: 0;
}

.confirm-dialog-enter-from .relative,
.confirm-dialog-leave-to .relative {
    transform: scale(0.95);
    opacity: 0;
}
</style>
