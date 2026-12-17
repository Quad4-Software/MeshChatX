<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Transition name="scroll-fab">
        <div
            v-if="!relayAtBottom && selectedRoom"
            class="absolute inset-x-0 z-30 flex justify-center pointer-events-none"
            :style="{ bottom: scrollFabBottom }"
        >
            <button
                type="button"
                class="pointer-events-auto relative flex items-center justify-center size-10 min-h-[44px] min-w-[44px] rounded-full bg-transparent border border-sem-border shadow-sm text-sem-fg-muted hover:bg-sem-surface-muted hover:text-sem-fg transition-colors"
                :title="$t('relay_chat.scroll_to_bottom')"
                @click="scrollToBottom()"
            >
                <MaterialDesignIcon icon-name="chevron-down" class="size-5" />
                <span
                    v-if="newMessagesBelow > 0"
                    class="absolute -top-1 -right-1 flex items-center justify-center min-w-5 h-5 rounded-full bg-sem-action-primary px-1 text-[10px] font-bold text-sem-action-primary-text"
                >
                    {{ newMessagesBelow > 99 ? "99+" : newMessagesBelow }}
                </span>
            </button>
        </div>
    </Transition>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    relayAtBottom: { type: Boolean, required: true },
    selectedRoom: {
        required: true,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    scrollFabBottom: {
        required: true,
        validator: (value) => value == null || typeof value === "string",
    },
    scrollToBottom: { type: Function, required: true },
    newMessagesBelow: {
        required: true,
        validator: (value) => typeof value === "number",
    },
});
</script>

<style scoped>
.scroll-fab-enter-active,
.scroll-fab-leave-active {
    transition:
        opacity 0.15s ease,
        transform 0.15s ease;
}
.scroll-fab-enter-from,
.scroll-fab-leave-to {
    opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
    .scroll-fab-enter-active,
    .scroll-fab-leave-active {
        transition: none;
    }
}
</style>
