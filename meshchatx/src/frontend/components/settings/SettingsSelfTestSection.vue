<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <section v-show="showSection('selftest')" class="settings-section break-inside-avoid">
        <header class="settings-section__header">
            <div>
                <div class="settings-section__eyebrow">Maintenance</div>
                <h2>{{ $t("selftest.title") }}</h2>
                <p>{{ $t("selftest.description") }}</p>
            </div>
        </header>
        <div class="settings-section__body space-y-4">
            <div class="flex items-center gap-3">
                <button
                    type="button"
                    class="px-4 py-2 text-sm font-semibold text-sem-action-primary-text bg-sem-action-primary hover:bg-sem-action-primary-hover disabled:opacity-50 disabled:cursor-not-allowed rounded-xl transition flex items-center gap-2"
                    :disabled="selfTestRunning"
                    @click="runSelfTest"
                >
                    <MaterialDesignIcon v-if="selfTestRunning" icon-name="loading" class="animate-spin size-4" />
                    <MaterialDesignIcon v-else icon-name="play-circle-outline" class="size-4" />
                    {{ selfTestRunning ? $t("selftest.running") : $t("selftest.run_test_btn") }}
                </button>
            </div>

            <div v-if="selfTestResults" class="space-y-3 mt-4 border-t border-sem-border pt-4">
                <div
                    v-for="check in selfTestChecks"
                    :key="check.key"
                    class="flex flex-col p-3 rounded-xl border bg-sem-surface"
                    :class="
                        check.passed
                            ? 'border-sem-success dark:border-sem-success'
                            : 'border-sem-danger dark:border-sem-danger'
                    "
                >
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2 font-semibold text-sm min-w-0">
                            <MaterialDesignIcon
                                :icon-name="check.passed ? 'check-circle-outline' : 'alert-circle-outline'"
                                :class="check.passed ? 'text-sem-success' : 'text-sem-danger'"
                                class="size-4 shrink-0"
                            />
                            <span class="truncate">{{ check.label }}</span>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button
                                v-if="!check.passed && check.reason"
                                type="button"
                                class="inline-flex items-center justify-center rounded-lg p-1 text-sem-danger hover:bg-sem-danger/15 dark:text-sem-danger dark:hover:bg-red-950/40"
                                :aria-expanded="isSelfTestReasonExpanded(check.key)"
                                :aria-label="
                                    isSelfTestReasonExpanded(check.key)
                                        ? $t('selftest.collapse_reason')
                                        : $t('selftest.expand_reason')
                                "
                                :title="
                                    isSelfTestReasonExpanded(check.key)
                                        ? $t('selftest.collapse_reason')
                                        : $t('selftest.expand_reason')
                                "
                                @click="toggleSelfTestReason(check.key)"
                            >
                                <MaterialDesignIcon
                                    :icon-name="isSelfTestReasonExpanded(check.key) ? 'chevron-up' : 'chevron-down'"
                                    class="size-4"
                                />
                            </button>
                            <span
                                class="px-2 py-0.5 text-xs font-bold rounded-md"
                                :class="
                                    check.passed
                                        ? 'bg-sem-success/15 dark:bg-sem-success/15 text-sem-success'
                                        : 'bg-sem-danger/15 dark:bg-sem-danger/15 text-sem-danger'
                                "
                            >
                                {{ check.passed ? $t("selftest.passed") : $t("selftest.failed") }}
                            </span>
                        </div>
                    </div>
                    <div
                        v-if="!check.passed && check.reason && isSelfTestReasonExpanded(check.key)"
                        class="text-xs text-sem-danger dark:text-sem-danger mt-2 pl-6 whitespace-pre-wrap wrap-break-word"
                    >
                        <span class="font-semibold">{{ $t("selftest.reason_label") }}:</span>
                        {{ check.reason }}
                    </div>
                </div>

                <div
                    v-if="allSelfTestChecksPassed"
                    class="text-xs text-sem-success font-semibold flex items-center gap-2 pl-2"
                >
                    <MaterialDesignIcon icon-name="check" class="size-4" />
                    {{ $t("selftest.checks_completed") }}
                </div>
            </div>
        </div>
    </section>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    showSection: {
        type: Function,
        required: true,
    },
    selfTestRunning: {
        type: Boolean,
        required: true,
    },
    selfTestResults: {
        validator: (value) => value == null || typeof value === "object",
        default: null,
    },
    selfTestChecks: {
        type: Array,
        required: true,
    },
    allSelfTestChecksPassed: {
        type: Boolean,
        required: true,
    },
    runSelfTest: {
        type: Function,
        required: true,
    },
    isSelfTestReasonExpanded: {
        type: Function,
        required: true,
    },
    toggleSelfTestReason: {
        type: Function,
        required: true,
    },
});
</script>
