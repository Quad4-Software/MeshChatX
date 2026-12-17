<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Step 3: Choose Connection Mode -->
    <div key="page-step3-mode" class="tutorial-step max-w-3xl">
        <header class="tutorial-step-header">
            <div class="tutorial-step-icon tutorial-step-icon--info">
                <MaterialDesignIcon icon-name="access-point-network" class="size-6" />
            </div>
            <div class="min-w-0">
                <h2 class="tutorial-step-title">{{ $t("tutorial.connect") }}</h2>
                <p class="tutorial-step-desc">{{ $t("tutorial.connect_desc_page") }}</p>
            </div>
        </header>

        <div
            class="grid grid-cols-1 gap-3 sm:grid-cols-2"
            :class="{ 'pointer-events-none opacity-70': connectionSetupBusy }"
            :aria-busy="connectionSetupBusy"
        >
            <button
                type="button"
                class="tutorial-choice"
                :class="connectionMode === 'recommended' ? 'tutorial-choice--selected' : ''"
                :disabled="connectionSetupBusy"
                @click="useRecommendedMode"
            >
                <span class="tutorial-icon-tile bg-sem-info/10 text-sem-info">
                    <MaterialDesignIcon icon-name="access-point-network" class="size-5" />
                </span>
                <span class="min-w-0 flex-1">
                    <span class="block font-bold text-sem-fg">
                        {{ $t("tutorial.mode_recommended_title") }}
                    </span>
                    <span class="mt-0.5 block text-sm text-sem-fg-muted">
                        {{ $t("tutorial.mode_recommended_desc") }}
                    </span>
                </span>
                <MaterialDesignIcon
                    v-if="connectionSetupBusy"
                    icon-name="loading"
                    class="size-5 shrink-0 animate-spin self-start text-sem-accent"
                />
                <span v-else-if="connectionMode === 'recommended'" class="tutorial-choice__check">
                    <MaterialDesignIcon icon-name="check" class="size-3.5" />
                </span>
            </button>

            <button
                type="button"
                class="tutorial-choice"
                :class="connectionMode === 'discovery' ? 'tutorial-choice--selected' : ''"
                :disabled="connectionSetupBusy"
                @click="useDiscoveryMode"
            >
                <span class="tutorial-icon-tile bg-sem-accent/10 text-sem-accent">
                    <MaterialDesignIcon icon-name="radar" class="size-5" />
                </span>
                <span class="min-w-0 flex-1">
                    <span class="block font-bold text-sem-fg">
                        {{ $t("tutorial.mode_discovery_title") }}
                    </span>
                    <span class="mt-0.5 block text-sm text-sem-fg-muted">
                        {{ $t("tutorial.mode_discovery_desc") }}
                    </span>
                </span>
                <MaterialDesignIcon
                    v-if="connectionSetupBusy"
                    icon-name="loading"
                    class="size-5 shrink-0 animate-spin self-start text-sem-accent"
                />
                <span v-else-if="connectionMode === 'discovery'" class="tutorial-choice__check">
                    <MaterialDesignIcon icon-name="check" class="size-3.5" />
                </span>
            </button>

            <button
                type="button"
                class="tutorial-choice"
                :class="connectionMode === 'local' ? 'tutorial-choice--selected' : ''"
                :disabled="connectionSetupBusy"
                @click="useLocalMode"
            >
                <span class="tutorial-icon-tile bg-sem-success/10 text-sem-success">
                    <MaterialDesignIcon icon-name="lan" class="size-5" />
                </span>
                <span class="min-w-0 flex-1">
                    <span class="block font-bold text-sem-fg">
                        {{ $t("tutorial.mode_local_title") }}
                    </span>
                    <span class="mt-0.5 block text-sm text-sem-fg-muted">
                        {{ $t("tutorial.mode_local_desc") }}
                    </span>
                </span>
                <MaterialDesignIcon
                    v-if="connectionSetupBusy"
                    icon-name="loading"
                    class="size-5 shrink-0 animate-spin self-start text-sem-accent"
                />
                <span v-else-if="connectionMode === 'local'" class="tutorial-choice__check">
                    <MaterialDesignIcon icon-name="check" class="size-3.5" />
                </span>
            </button>

            <button
                type="button"
                class="tutorial-choice"
                :class="connectionMode === 'manual' ? 'tutorial-choice--selected' : ''"
                :disabled="connectionSetupBusy"
                @click="useManualMode"
            >
                <span class="tutorial-icon-tile bg-sem-surface-muted text-sem-fg-muted">
                    <MaterialDesignIcon icon-name="cog-outline" class="size-5" />
                </span>
                <span class="min-w-0 flex-1">
                    <span class="block font-bold text-sem-fg">
                        {{ $t("tutorial.mode_manual_title") }}
                    </span>
                    <span class="mt-0.5 block text-sm text-sem-fg-muted">
                        {{ $t("tutorial.mode_manual_desc") }}
                    </span>
                </span>
                <span v-if="connectionMode === 'manual'" class="tutorial-choice__check">
                    <MaterialDesignIcon icon-name="check" class="size-3.5" />
                </span>
            </button>
        </div>

        <p class="text-xs text-center text-sem-fg-muted">{{ $t("tutorial.mode_change_later") }}</p>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    connectionSetupBusy: {
        type: Boolean,
        required: true,
    },
    connectionMode: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    useRecommendedMode: {
        type: Function,
        required: true,
    },
    useDiscoveryMode: {
        type: Function,
        required: true,
    },
    useLocalMode: {
        type: Function,
        required: true,
    },
    useManualMode: {
        type: Function,
        required: true,
    },
});
</script>
