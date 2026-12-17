<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Step counter + language/theme -->
    <div class="tutorial-topbar">
        <span class="tutorial-step-count">
            <span class="font-bold text-sem-accent">{{ currentStep }}</span>
            <span class="text-sem-fg-muted"> / {{ totalSteps }}</span>
        </span>
        <div class="flex items-center gap-0.5">
            <LanguageSelector @language-change="onLanguageChange" />
            <button
                type="button"
                class="tutorial-icon-btn"
                :title="config?.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
                :aria-label="config?.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
                @click="toggleTheme"
            >
                <MaterialDesignIcon
                    :icon-name="config?.theme === 'dark' ? 'brightness-6' : 'brightness-4'"
                    class="size-5"
                />
            </button>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD
import LanguageSelector from "../LanguageSelector.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    currentStep: {
        type: Number,
        required: true,
    },
    totalSteps: {
        type: Number,
        required: true,
    },
    config: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    onLanguageChange: {
        type: Function,
        required: true,
    },
    toggleTheme: {
        type: Function,
        required: true,
    },
});
</script>
