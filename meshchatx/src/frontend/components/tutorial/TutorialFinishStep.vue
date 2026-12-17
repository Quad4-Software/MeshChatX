<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Step 8: Finish -->
    <div key="step8-finish" class="tutorial-step max-w-2xl items-center text-center">
        <div class="flex size-24 items-center justify-center rounded-full bg-sem-success/10 text-sem-success">
            <MaterialDesignIcon icon-name="check-decagram" class="size-12" />
        </div>
        <div class="space-y-2">
            <h2 class="text-3xl font-black tracking-tight text-sem-fg sm:text-4xl">
                {{ $t("tutorial.ready") }}
            </h2>
            <p class="mx-auto max-w-md text-base text-sem-fg-muted sm:text-lg">
                {{ $t("tutorial.ready_desc") }}
            </p>
        </div>
        <div v-if="interfaceAddedViaTutorial" class="tutorial-notice tutorial-notice--warning">
            <div class="flex items-start gap-3">
                <MaterialDesignIcon icon-name="information-outline" class="mt-0.5 size-5 shrink-0 text-sem-warning" />
                <p class="min-w-0 flex-1 text-sm text-sem-fg">{{ $t("tutorial.docker_note") }}</p>
            </div>
        </div>
        <RouterLink :to="{ name: 'documentation' }" class="tutorial-mini-btn tutorial-mini-btn--secondary">
            {{ $t("tutorial.learn_more_docs") }}
            <MaterialDesignIcon icon-name="arrow-right" class="size-4" />
        </RouterLink>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    interfaceAddedViaTutorial: {
        type: Boolean,
        required: true,
    },
});
</script>
