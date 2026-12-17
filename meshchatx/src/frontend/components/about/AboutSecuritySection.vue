<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Security & Integrity -->
    <div v-if="!appInfo" class="about-section hidden sm:block h-[38rem] animate-pulse" aria-hidden="true" />
    <div v-if="appInfo" class="about-section hidden sm:block">
        <div class="text-xs font-black text-sem-accent uppercase tracking-[0.2em] flex items-center gap-2 mb-6">
            <MaterialDesignIcon icon-name="shield-search" class="size-3.5" />
            {{ $t("about.security_integrity") }}
        </div>

        <div class="mb-6 pb-6 border-b border-sem-border/60 space-y-4">
            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div class="text-[10px] font-black text-sem-fg uppercase tracking-[0.2em] mb-2">
                        {{ $t("about.integrity_monitoring_title") }}
                    </div>
                    <p class="text-[11px] leading-relaxed text-sem-fg-muted">
                        {{ $t("about.security_integrity_description") }}
                    </p>
                </div>
                <div v-if="Array.isArray(appInfo.integrity_issues)" class="flex flex-wrap gap-2 shrink-0">
                    <span
                        :class="statusPillClass(appInfo.integrity_issues.length === 0)"
                        class="font-black px-3 py-1 text-[11px]"
                    >
                        <MaterialDesignIcon
                            :icon-name="appInfo.integrity_issues.length === 0 ? 'shield-check' : 'shield-alert'"
                            class="size-3.5 shrink-0"
                            :class="appInfo.integrity_issues.length === 0 ? 'text-sem-success' : ''"
                        />
                        {{
                            appInfo.integrity_issues.length === 0 ? $t("about.secured") : $t("about.tampering_detected")
                        }}
                    </span>
                    <button
                        v-if="appInfo.integrity_issues.length > 0"
                        type="button"
                        class="secondary-chip px-3 py-1 text-[11px] font-black"
                        @click="acknowledgeIntegrity"
                    >
                        <MaterialDesignIcon icon-name="check-circle" class="size-3.5 shrink-0" />
                        {{ $t("common.acknowledge_reset") }}
                    </button>
                </div>
            </div>

            <div
                v-if="Array.isArray(appInfo.integrity_issues) && appInfo.integrity_issues.length > 0"
                class="p-4 bg-sem-warning/15 dark:bg-sem-warning/15 border border-sem-warning dark:border-sem-warning rounded-xl"
            >
                <div class="text-xs font-black text-sem-warning mb-3 uppercase tracking-wider flex items-center gap-2">
                    <MaterialDesignIcon icon-name="alert" class="size-4" />
                    {{ $t("about.technical_issues_detected") }}
                </div>
                <ul class="text-[11px] text-sem-warning space-y-2 list-none font-mono">
                    <li v-for="(issue, index) in appInfo.integrity_issues" :key="index" class="flex gap-2">
                        <span class="opacity-50">•</span>
                        <span>{{ issue }}</span>
                    </li>
                </ul>
            </div>
            <div
                v-else
                class="text-sm text-sem-fg text-sem-success flex items-center gap-3 bg-sem-warning/15 dark:bg-sem-success/15 p-4 rounded-xl border border-sem-success dark:border-sem-success"
            >
                <MaterialDesignIcon icon-name="check-decagram" class="size-5 text-sem-success shrink-0" />
                <span class="font-bold tracking-tight">{{ $t("about.no_integrity_violations") }}</span>
            </div>
        </div>

        <div class="space-y-4">
            <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div class="text-[10px] font-black text-sem-fg uppercase tracking-[0.2em] mb-2">
                        {{ $t("about.sandbox_title") }}
                    </div>
                    <p class="text-[11px] leading-relaxed text-sem-fg-muted">
                        {{ $t("about.sandbox_description") }}
                    </p>
                </div>
                <span :class="statusPillClass(sandboxSummaryActive)" class="font-black px-3 py-1 text-[11px] shrink-0">
                    <MaterialDesignIcon
                        :icon-name="sandboxSummaryActive ? 'shield-check' : 'shield-off'"
                        class="size-3.5 shrink-0"
                        :class="sandboxSummaryActive ? 'text-sem-success' : ''"
                    />
                    {{ $t(sandboxSummaryTypeKey) }}
                </span>
            </div>

            <div class="grid grid-cols-1 gap-3 min-w-0">
                <div
                    v-for="card in sandboxFeatureCards"
                    :key="card.id"
                    class="rounded-xl border p-3 min-w-0"
                    :class="sandboxCardClass(card)"
                >
                    <div class="flex items-center gap-3 flex-wrap min-w-0">
                        <span
                            class="inline-flex items-center justify-center size-9 rounded-full border shrink-0"
                            :class="sandboxIconClass(card)"
                        >
                            <MaterialDesignIcon
                                :icon-name="card.active ? 'shield-check' : 'shield-off'"
                                class="size-4"
                            />
                        </span>
                        <div class="flex-1 min-w-0">
                            <div class="text-sm font-bold text-sem-fg">
                                {{ $t(card.titleKey) }}
                            </div>
                            <div
                                v-if="card.abi"
                                class="text-[10px] font-semibold uppercase tracking-wider text-sem-fg-muted"
                            >
                                {{ $t("about.sandbox_abi", { abi: card.abi }) }}
                            </div>
                        </div>
                        <span
                            class="inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider shrink-0"
                            :class="sandboxBadgeClass(card)"
                        >
                            {{ $t(card.badgeKey) }}
                        </span>
                    </div>
                    <p
                        class="text-[11px] leading-relaxed text-sem-fg-muted mt-2"
                        :class="card.active ? 'text-sem-success' : ''"
                    >
                        {{ $t(card.noteKey) }}
                    </p>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    appInfo: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        default: null,
    },
    sandboxSummaryTypeKey: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    sandboxFeatureCards: {
        type: Array,
        required: true,
    },
    sandboxSummaryActive: {
        type: Boolean,
        required: true,
    },
    statusPillClass: {
        type: Function,
        required: true,
    },
    acknowledgeIntegrity: {
        type: Function,
        required: true,
    },
    sandboxCardClass: {
        type: Function,
        required: true,
    },
    sandboxIconClass: {
        type: Function,
        required: true,
    },
    sandboxBadgeClass: {
        type: Function,
        required: true,
    },
});
</script>
