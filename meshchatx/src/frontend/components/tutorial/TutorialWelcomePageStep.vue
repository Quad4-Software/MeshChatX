<!-- SPDX-License-Identifier: 0BSD -->
<template>
    <!-- Step 1: Welcome -->
    <div key="page-step1" class="tutorial-step max-w-2xl items-center text-center">
        <div class="relative">
            <div
                class="absolute -inset-1.5 rotate-6 rounded-[1.6rem] bg-sem-accent/15 sm:-inset-2 sm:rounded-[2rem]"
            ></div>
            <div
                class="relative flex size-24 items-center justify-center rounded-[1.75rem] border border-sem-border bg-sem-surface p-3 shadow-sm sm:size-28 sm:rounded-[2rem] sm:p-4"
            >
                <img :src="logoUrl" alt="" class="size-full object-contain" />
            </div>
        </div>
        <div class="space-y-2">
            <h1 class="text-3xl font-black leading-tight tracking-tight text-sem-fg sm:text-4xl">
                {{ $t("tutorial.welcome") }} <span class="text-sem-accent">MeshChatX</span>
            </h1>
            <p class="mx-auto max-w-xl text-base text-sem-fg-muted sm:text-lg">
                {{ $t("tutorial.welcome_desc") }}
            </p>
        </div>
        <div v-if="migrationOffer && migrationOffer.show_choice" class="tutorial-notice tutorial-notice--warning">
            <div class="flex items-start gap-3">
                <MaterialDesignIcon icon-name="alert-outline" class="mt-0.5 size-5 shrink-0 text-sem-warning" />
                <div class="min-w-0 flex-1 space-y-1.5">
                    <div class="text-sm font-bold text-sem-fg">
                        {{ $t("tutorial.migration_title") }}
                    </div>
                    <p class="text-sm text-sem-fg-muted">
                        {{ $t("tutorial.migration_desc") }}
                    </p>
                    <div class="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-end">
                        <button
                            type="button"
                            class="tutorial-action-btn tutorial-action-btn-primary w-full sm:w-auto"
                            :disabled="migrationBusy"
                            @click="migrationMigrate"
                        >
                            {{ $t("tutorial.migration_migrate") }}
                        </button>
                        <button
                            type="button"
                            class="tutorial-action-btn tutorial-action-btn-secondary w-full sm:w-auto"
                            :disabled="migrationBusy"
                            @click="migrationFresh"
                        >
                            {{ $t("tutorial.migration_fresh") }}
                        </button>
                    </div>
                    <p v-if="migrationBusy" class="text-xs text-sem-fg-muted">
                        {{ $t("tutorial.migration_working") }}
                    </p>
                </div>
            </div>
        </div>
        <div
            v-if="androidStorageSetup && androidStorageSetup.needs_setup_choice"
            class="tutorial-notice tutorial-notice--info"
        >
            <div class="flex items-start gap-3">
                <MaterialDesignIcon icon-name="folder-open-outline" class="mt-0.5 size-5 shrink-0 text-sem-info" />
                <div class="min-w-0 flex-1 space-y-3">
                    <div>
                        <div class="text-sm font-bold text-sem-fg">
                            {{ $t("android_storage.setup_title") }}
                        </div>
                        <p class="mt-0.5 text-sm text-sem-fg-muted">
                            {{ $t("android_storage.setup_desc") }}
                        </p>
                    </div>
                    <div class="space-y-2">
                        <label
                            class="flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors"
                            :class="
                                androidStorageSetupChoice === 'external'
                                    ? 'border-sem-accent bg-sem-accent/5'
                                    : 'border-sem-border bg-sem-surface hover:border-sem-accent/60'
                            "
                        >
                            <input
                                v-model="androidStorageSetupChoice"
                                type="radio"
                                class="mt-0.5 size-4 shrink-0 accent-sem-accent"
                                value="external"
                                :disabled="androidStorageBusy"
                            />
                            <span class="min-w-0">
                                <span class="block text-sm font-semibold text-sem-fg">
                                    {{ $t("android_storage.setup_external_title") }}
                                </span>
                                <span class="mt-0.5 block text-xs text-sem-fg-muted">
                                    {{ $t("android_storage.setup_external_desc") }}
                                </span>
                            </span>
                        </label>
                        <label
                            class="flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors"
                            :class="
                                androidStorageSetupChoice === 'internal'
                                    ? 'border-sem-accent bg-sem-accent/5'
                                    : 'border-sem-border bg-sem-surface hover:border-sem-accent/60'
                            "
                        >
                            <input
                                v-model="androidStorageSetupChoice"
                                type="radio"
                                class="mt-0.5 size-4 shrink-0 accent-sem-accent"
                                value="internal"
                                :disabled="androidStorageBusy"
                            />
                            <span class="min-w-0">
                                <span class="block text-sm font-semibold text-sem-fg">
                                    {{ $t("android_storage.setup_internal_title") }}
                                </span>
                                <span class="mt-0.5 block text-xs text-sem-fg-muted">
                                    {{ $t("android_storage.setup_internal_desc") }}
                                </span>
                            </span>
                        </label>
                    </div>
                    <div class="flex flex-col gap-2 pt-1 sm:flex-row sm:justify-end">
                        <button
                            type="button"
                            class="tutorial-action-btn tutorial-action-btn-primary w-full sm:w-auto"
                            :disabled="androidStorageBusy || !androidStorageSetupChoice"
                            @click="applyAndroidStorageSetup"
                        >
                            {{ $t("android_storage.setup_continue") }}
                        </button>
                    </div>
                    <p v-if="androidStorageBusy" class="text-xs text-sem-fg-muted">
                        {{ $t("android_storage.working") }}
                    </p>
                </div>
            </div>
        </div>
        <div class="tutorial-feature-grid">
            <div class="tutorial-feature-card">
                <MaterialDesignIcon icon-name="shield-lock" class="tutorial-feature-icon" />
                <div class="min-w-0">
                    <div class="tutorial-feature-title">{{ $t("tutorial.security") }}</div>
                    <div class="tutorial-feature-desc">
                        {{ $t("tutorial.security_desc_page") }}
                    </div>
                </div>
            </div>
            <div class="tutorial-feature-card">
                <MaterialDesignIcon icon-name="map-marker-path" class="tutorial-feature-icon" />
                <div class="min-w-0">
                    <div class="tutorial-feature-title">{{ $t("tutorial.maps") }}</div>
                    <div class="tutorial-feature-desc">{{ $t("tutorial.maps_desc_page") }}</div>
                </div>
            </div>
            <div class="tutorial-feature-card">
                <MaterialDesignIcon icon-name="phone" class="tutorial-feature-icon" />
                <div class="min-w-0">
                    <div class="tutorial-feature-title">{{ $t("tutorial.voice") }}</div>
                    <div class="tutorial-feature-desc">{{ $t("tutorial.voice_desc_page") }}</div>
                </div>
            </div>
            <div class="tutorial-feature-card">
                <MaterialDesignIcon icon-name="tools" class="tutorial-feature-icon" />
                <div class="min-w-0">
                    <div class="tutorial-feature-title">{{ $t("tutorial.tools") }}</div>
                    <div class="tutorial-feature-desc">{{ $t("tutorial.tools_desc_page") }}</div>
                </div>
            </div>
            <div class="tutorial-feature-card">
                <MaterialDesignIcon icon-name="database-search" class="tutorial-feature-icon" />
                <div class="min-w-0">
                    <div class="tutorial-feature-title">{{ $t("tutorial.archiver") }}</div>
                    <div class="tutorial-feature-desc">
                        {{ $t("tutorial.archiver_desc_page") }}
                    </div>
                </div>
            </div>
            <div class="tutorial-feature-card">
                <MaterialDesignIcon icon-name="account-cancel" class="tutorial-feature-icon" />
                <div class="min-w-0">
                    <div class="tutorial-feature-title">{{ $t("tutorial.banishment") }}</div>
                    <div class="tutorial-feature-desc">{{ $t("tutorial.banishment_desc") }}</div>
                </div>
            </div>
            <div class="tutorial-feature-card">
                <MaterialDesignIcon icon-name="keyboard-outline" class="tutorial-feature-icon" />
                <div class="min-w-0">
                    <div class="tutorial-feature-title">{{ $t("tutorial.palette") }}</div>
                    <div class="tutorial-feature-desc">
                        {{ $t("tutorial.palette_desc_page") }}
                    </div>
                </div>
            </div>
            <div class="tutorial-feature-card">
                <MaterialDesignIcon icon-name="translate" class="tutorial-feature-icon" />
                <div class="min-w-0">
                    <div class="tutorial-feature-title">{{ $t("tutorial.i18n") }}</div>
                    <div class="tutorial-feature-desc">{{ $t("tutorial.i18n_desc_page") }}</div>
                </div>
            </div>
        </div>
        <p class="text-xs text-sem-fg-muted">{{ $t("tutorial.more_features") }}</p>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import logoUrl from "../../assets/images/logo.png";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const androidStorageSetupChoice = defineModel("androidStorageSetupChoice", {
    required: true,
});

defineProps({
    migrationOffer: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
    migrationBusy: {
        type: Boolean,
        required: true,
    },
    migrationMigrate: {
        type: Function,
        required: true,
    },
    migrationFresh: {
        type: Function,
        required: true,
    },
    androidStorageSetup: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
    androidStorageBusy: {
        type: Boolean,
        required: true,
    },
    applyAndroidStorageSetup: {
        type: Function,
        required: true,
    },
});
</script>
