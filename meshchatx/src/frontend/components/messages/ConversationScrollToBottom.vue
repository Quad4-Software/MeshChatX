<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Transition name="scroll-fab">
        <div
            v-if="!autoScrollOnNewMessage && messagesViewportReady"
            class="absolute inset-x-0 z-30 flex justify-center pointer-events-none"
            :style="{ bottom: scrollFabBottom }"
        >
            <button
                type="button"
                class="pointer-events-auto flex items-center justify-center size-10 min-h-[44px] min-w-[44px] rounded-full bg-transparent border border-sem-border shadow-sm text-sem-fg-muted hover:bg-sem-surface-muted hover:bg-sem-surface-muted hover:text-sem-fg hover:text-sem-fg transition-colors"
                title="Scroll to bottom"
                @click="scrollMessagesToBottom()"
            >
                <MaterialDesignIcon icon-name="chevron-down" class="size-5" />
            </button>
        </div>
    </Transition>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    autoScrollOnNewMessage: { type: Boolean, required: true },
    messagesViewportReady: { type: Boolean, required: true },
    scrollFabBottom: {
        default: undefined,
        validator: (value) => value == null || typeof value === "string" || typeof value === "number",
    },
    scrollMessagesToBottom: { type: Function, required: true },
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
</style>
