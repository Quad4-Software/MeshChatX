<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <Teleport to="body">
        <div
            v-if="multilineHintVisible"
            class="multiline-hint pointer-events-none fixed z-200 bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.75rem,env(safe-area-inset-right))] px-2 py-1 rounded text-xs bg-amber-300 text-sem-fg shadow"
        >
            {{ $t("nomadnet.multiline_hint") }}
        </div>
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    multilineHintVisible: {
        type: Boolean,
        required: true,
    },
});
</script>
