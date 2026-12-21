<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="relative inline-flex items-stretch rounded-xl shadow-xs">
        <template v-if="compact">
            <button
                ref="compactSendButton"
                :disabled="!canSendMessage && !canOpenSendMenu"
                type="button"
                class="inline-flex items-center justify-center rounded-full p-2.5 min-h-[42px] min-w-[42px] text-sem-action-primary-text transition-colors focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 touch-manipulation select-none"
                :class="[
                    canSendMessage || canOpenSendMenu
                        ? 'bg-sem-action-primary hover:bg-sem-action-primary-hover focus-visible:outline-sem-focus press-feedback'
                        : 'bg-sem-fg-muted/40 focus-visible:outline-sem-fg-muted cursor-not-allowed',
                ]"
                :title="compactTitle"
                @pointerdown="onCompactPointerDown"
                @pointerup="onCompactPointerUp"
                @pointercancel="onCompactPointerCancel"
                @click="onCompactClick"
                @contextmenu.prevent
            >
                <svg
                    v-if="!isSendingMessage"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke-width="1.5"
                    stroke="currentColor"
                    class="w-5 h-5"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5"
                    />
                </svg>
                <span v-else class="text-xs font-semibold opacity-90">...</span>
            </button>
        </template>
        <template v-else>
            <button
                :disabled="!canSendMessage"
                type="button"
                class="inline-flex items-center gap-2 rounded-l-xl px-4 py-2.5 text-sm font-semibold text-sem-action-primary-text transition-colors focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2"
                :class="[
                    canSendMessage
                        ? 'bg-sem-action-primary hover:bg-sem-action-primary-hover focus-visible:outline-sem-focus press-feedback'
                        : 'bg-sem-fg-muted/40 focus-visible:outline-sem-fg-muted cursor-not-allowed',
                ]"
                :title="isSendingMessage ? sendingTooltip : ''"
                @click="send"
            >
                <svg
                    v-if="!isSendingMessage"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke-width="1.5"
                    stroke="currentColor"
                    class="w-4 h-4"
                >
                    <path
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        d="M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5"
                    />
                </svg>
                <span :class="isSendingMessage ? 'opacity-60' : ''">
                    <span v-if="deliveryMethod === 'direct'">{{ $t("messages.send_direct") }}</span>
                    <span v-else-if="deliveryMethod === 'opportunistic'">{{ $t("messages.send_opportunistic") }}</span>
                    <span v-else-if="deliveryMethod === 'propagated'">{{ $t("messages.send_propagated") }}</span>
                    <span v-else>{{ $t("messages.send") }}</span>
                </span>
            </button>
            <div class="relative self-stretch">
                <button
                    :disabled="!canSendMessage && !canOpenSendMenu"
                    type="button"
                    class="border-l relative inline-flex items-center justify-center rounded-r-xl px-2.5 h-full text-sem-action-primary-text transition-colors focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2"
                    :class="[
                        canSendMessage || canOpenSendMenu
                            ? 'bg-sem-action-primary hover:bg-sem-action-primary-hover focus-visible:outline-sem-focus border-sem-action-primary-hover press-feedback'
                            : 'bg-sem-fg-muted/40 focus-visible:outline-sem-fg-muted border-sem-border cursor-not-allowed',
                    ]"
                    @click="showMenu"
                >
                    <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                        <path
                            fill-rule="evenodd"
                            d="M5.22 8.22a.75.75 0 0 1 1.06 0L10 11.94l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.22 9.28a.75.75 0 0 1 0-1.06Z"
                            clip-rule="evenodd"
                        />
                    </svg>
                </button>
            </div>
        </template>

        <Transition
            enter-active-class="transition ease-out duration-100"
            enter-from-class="transform opacity-0 scale-95"
            enter-to-class="transform opacity-100 scale-100"
            leave-active-class="transition ease-in duration-75"
            leave-from-class="transform opacity-100 scale-100"
            leave-to-class="transform opacity-0 scale-95"
        >
            <div
                v-if="isShowingMenu"
                v-click-outside="{ handler: hideMenu, middleware: compactMenuOutsideMiddleware }"
                class="absolute bottom-full right-0 mb-2 z-10 focus:outline-hidden"
            >
                <div
                    class="dropdown-caret pointer-events-none absolute -bottom-[5px] border-b border-r border-sem-border"
                    :class="compact ? 'right-4' : 'right-[13px]'"
                    aria-hidden="true"
                ></div>
                <div class="rounded-xl bg-sem-surface shadow-lg ring-1 ring-sem-border overflow-hidden min-w-[200px]">
                    <div class="py-1">
                        <button
                            type="button"
                            class="w-full block text-left px-4 py-2 text-sm text-sem-fg hover:bg-sem-surface-muted whitespace-nowrap border-b border-sem-border"
                            @click="setDeliveryMethod(null)"
                        >
                            {{ $t("messages.send_automatically") }}
                        </button>
                        <button
                            type="button"
                            class="w-full block text-left px-4 py-2 text-sm text-sem-fg hover:bg-sem-surface-muted whitespace-nowrap"
                            @click="setDeliveryMethod('direct')"
                        >
                            {{ $t("messages.send_over_direct_link") }}
                        </button>
                        <button
                            type="button"
                            class="w-full block text-left px-4 py-2 text-sm text-sem-fg hover:bg-sem-surface-muted whitespace-nowrap"
                            @click="setDeliveryMethod('opportunistic')"
                        >
                            {{ $t("messages.send_opportunistically") }}
                        </button>
                        <button
                            type="button"
                            class="w-full block text-left px-4 py-2 text-sm text-sem-fg hover:bg-sem-surface-muted whitespace-nowrap"
                            @click="setDeliveryMethod('propagated')"
                        >
                            {{ $t("messages.send_to_propagation_node") }}
                        </button>
                        <div
                            class="border-t border-sem-border text-[11px] font-medium text-sem-fg-muted px-4 pt-2 pb-1"
                        >
                            {{ $t("messages.send_menu_more_label") }}
                        </div>
                        <button
                            type="button"
                            class="w-full block text-left px-4 py-2 text-sm text-sem-fg hover:bg-sem-surface-muted whitespace-nowrap"
                            :disabled="!canOpenSendMenu"
                            @click="emitCommandOrRequest"
                        >
                            {{ $t("messages.send_menu_telemetry_request") }}
                        </button>
                        <button
                            type="button"
                            class="w-full block text-left px-4 py-2 text-sm text-sem-fg hover:bg-sem-surface-muted whitespace-nowrap"
                            :disabled="!canGeneratePaper"
                            @click="emitPaperCompose"
                        >
                            {{ $t("messages.send_menu_paper_compose") }}
                        </button>
                    </div>
                </div>
            </div>
        </Transition>
    </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useTranslateUi } from "../../../js/localeLoader.js";

defineOptions({ name: "SendMessageButton" });

const props = withDefaults(
    defineProps<{
        deliveryMethod: string | null;
        canSendMessage?: boolean;
        isSendingMessage?: boolean;
        compact?: boolean;
        sendingTooltip?: string;
        canOpenSendMenu?: boolean;
        canGeneratePaper?: boolean;
    }>(),
    {
        canSendMessage: false,
        isSendingMessage: false,
        compact: false,
        sendingTooltip:
            "Resolving route to peer (finding path). This can take a while on first contact or after links change. Paths are remembered until they expire.",
        canOpenSendMenu: false,
        canGeneratePaper: false,
    }
);

const emit = defineEmits<{
    "delivery-method-changed": [deliveryMethod: string | null];
    send: [];
    "send-command-or-request": [];
    "send-paper-compose": [];
}>();

const t = useTranslateUi();

const isShowingMenu = ref(false);
const compactSendButton = ref<HTMLElement | null>(null);

let compactLongPressTimer: number | null = null;
let compactTapArmed = false;
let compactMenuOpenedByHold = false;
let compactHoldActive = false;
let compactHoldReleasedAt = 0;

const compactTitle = computed(() => {
    if (props.isSendingMessage) {
        return props.sendingTooltip;
    }
    return t("messages.send_hold_for_options");
});

function clearCompactLongPressTimer() {
    if (compactLongPressTimer != null) {
        clearTimeout(compactLongPressTimer);
        compactLongPressTimer = null;
    }
}

function removeHoldReleaseListeners() {
    window.removeEventListener("pointerup", onHoldRelease, true);
    window.removeEventListener("pointercancel", onHoldRelease, true);
}

function onHoldRelease() {
    removeHoldReleaseListeners();
    compactHoldActive = false;
    compactHoldReleasedAt = Date.now();
}

function showMenu() {
    isShowingMenu.value = true;
}

function onCompactPointerDown() {
    if (!props.compact || (!props.canSendMessage && !props.canOpenSendMenu)) {
        return;
    }
    compactMenuOpenedByHold = false;
    compactTapArmed = true;
    clearCompactLongPressTimer();
    compactLongPressTimer = window.setTimeout(() => {
        compactLongPressTimer = null;
        compactTapArmed = false;
        compactMenuOpenedByHold = true;
        compactHoldActive = true;
        window.addEventListener("pointerup", onHoldRelease, true);
        window.addEventListener("pointercancel", onHoldRelease, true);
        showMenu();
    }, 500);
}

function onCompactPointerUp() {
    if (!props.compact) {
        return;
    }
    clearCompactLongPressTimer();
    if (compactHoldActive) {
        onHoldRelease();
    }
}

function onCompactPointerCancel() {
    if (!props.compact) {
        return;
    }
    clearCompactLongPressTimer();
    compactTapArmed = false;
    if (compactHoldActive) {
        onHoldRelease();
    }
}

function onCompactClick() {
    if (!props.compact) {
        return;
    }
    if (!compactTapArmed) {
        return;
    }
    compactTapArmed = false;
    send();
}

function compactMenuOutsideMiddleware(event: Event) {
    if (compactHoldActive || Date.now() - compactHoldReleasedAt < 400) {
        return false;
    }
    if (!compactMenuOpenedByHold) {
        return true;
    }
    const button = compactSendButton.value;
    const target = event.target;
    return !(button && target instanceof Node && button.contains(target));
}

function hideMenu() {
    isShowingMenu.value = false;
}

function setDeliveryMethod(deliveryMethod: string | null) {
    emit("delivery-method-changed", deliveryMethod);
    hideMenu();
}

function emitCommandOrRequest() {
    emit("send-command-or-request");
    hideMenu();
}

function emitPaperCompose() {
    emit("send-paper-compose");
    hideMenu();
}

function send() {
    emit("send");
}

onBeforeUnmount(() => {
    clearCompactLongPressTimer();
    removeHoldReleaseListeners();
});

defineExpose({
    isShowingMenu,
    showMenu,
    hideMenu,
    send,
    onCompactPointerDown,
    onCompactPointerUp,
    onCompactPointerCancel,
    onCompactClick,
});
</script>
