<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Usage and battery -->
    <div
        v-if="appInfo && (appInfo.memory_usage || appInfo.battery_usage || showHostBattery || batterySaverPrefs)"
        class="about-section"
    >
        <div class="text-xs font-black text-sem-info uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
            <MaterialDesignIcon icon-name="gauge" class="size-3.5" />
            {{ $t("about.usage_insights") }}
        </div>
        <div
            class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-sm min-w-0 rounded-xl border border-sem-border/60 p-4 sm:bg-black/2 dark:sm:bg-white/2"
        >
            <div class="flex items-center justify-between gap-3 sm:col-span-2 lg:col-span-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.battery_saver")
                }}</span>
                <span
                    class="font-mono text-xs font-bold tabular-nums shrink-0"
                    :class="batterySaverPrefs.enabled ? 'text-sem-success' : 'opacity-70'"
                >
                    {{ batterySaverPrefs.enabled ? $t("about.battery_saver_on") : $t("about.battery_saver_off") }}
                </span>
            </div>
            <div v-if="batterySaverActiveMeasures.length" class="sm:col-span-2 lg:col-span-3 space-y-1.5">
                <div class="text-[10px] font-semibold uppercase tracking-wider opacity-70">
                    {{ $t("about.battery_saver_measures") }}
                </div>
                <ul class="text-xs grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 list-disc list-inside opacity-90">
                    <li v-for="measure in batterySaverActiveMeasures" :key="measure">
                        {{ $t(`about.battery_saver_measure.${measure}`) }}
                    </li>
                </ul>
            </div>
            <div v-if="topMemoryConsumerLabel" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.top_memory_consumer")
                }}</span>
                <span
                    class="font-mono text-xs font-bold tabular-nums text-right shrink-0 max-w-[70%]"
                    :title="topMemoryConsumerLabel"
                >
                    {{ topMemoryConsumerLabel }}
                </span>
            </div>
            <div v-if="topCpuConsumerLabel" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.top_cpu_consumer")
                }}</span>
                <span
                    class="font-mono text-xs font-bold tabular-nums text-right shrink-0 max-w-[70%]"
                    :title="topCpuConsumerLabel"
                >
                    {{ topCpuConsumerLabel }}
                </span>
            </div>
            <div v-if="batteryUsageLabel" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.app_battery_use")
                }}</span>
                <span
                    class="font-mono text-xs font-bold tabular-nums shrink-0"
                    :class="batteryUsageToneClass"
                    :title="$t('about.app_battery_use_hint')"
                >
                    {{ batteryUsageLabel }}
                </span>
            </div>
            <div v-if="batteryUsageShareLabel" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.app_battery_share")
                }}</span>
                <span class="font-mono text-xs font-bold tabular-nums">{{ batteryUsageShareLabel }}</span>
            </div>
            <div v-if="appInfo.memory_usage" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.memory_rss")
                }}</span>
                <span class="font-mono text-xs font-bold tabular-nums">{{
                    formatBytes(appInfo.memory_usage.rss || 0)
                }}</span>
            </div>
            <div v-if="appInfo.memory_usage" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.virtual_memory")
                }}</span>
                <span class="font-mono text-xs font-bold tabular-nums">{{
                    appInfo.memory_usage.vms != null ? formatBytes(appInfo.memory_usage.vms) : "N/A"
                }}</span>
            </div>
            <div
                v-if="appInfo.memory_usage && appInfo.memory_usage.cpu_percent != null"
                class="flex items-center justify-between gap-3"
            >
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.process_cpu")
                }}</span>
                <span class="font-mono text-xs font-bold tabular-nums">{{
                    formatCpuPercent(appInfo.memory_usage.cpu_percent)
                }}</span>
            </div>
            <div
                v-if="appInfo.memory_usage && appInfo.memory_usage.num_threads != null"
                class="flex items-center justify-between gap-3"
            >
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.process_threads")
                }}</span>
                <span class="font-mono text-xs font-bold tabular-nums">{{ appInfo.memory_usage.num_threads }}</span>
            </div>
            <div v-if="processUptimeLabel" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.process_uptime")
                }}</span>
                <span class="font-mono text-xs font-bold tabular-nums">{{ processUptimeLabel }}</span>
            </div>
            <div v-if="pathTableSizeLabel" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.path_table")
                }}</span>
                <span class="font-mono text-xs font-bold tabular-nums">{{ pathTableSizeLabel }}</span>
            </div>
            <div v-if="memoryPressureLabel" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.memory_pressure")
                }}</span>
                <span class="font-mono text-xs font-bold tabular-nums" :class="memoryPressureToneClass">{{
                    memoryPressureLabel
                }}</span>
            </div>
            <div v-if="showHostBattery" class="flex items-center justify-between gap-3">
                <span class="text-[10px] font-semibold uppercase tracking-wider opacity-70">{{
                    $t("about.env_host_battery")
                }}</span>
                <span
                    class="font-mono text-xs font-bold shrink-0 inline-flex items-center gap-1"
                    :class="batteryStatusToneClass"
                >
                    <MaterialDesignIcon :icon-name="batteryStatusIcon" class="size-3.5" />
                    {{ batteryStatusLabel }}
                </span>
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
    showHostBattery: {
        type: Boolean,
        required: true,
    },
    batterySaverPrefs: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
        default: null,
    },
    batterySaverActiveMeasures: {
        type: Array,
        required: true,
    },
    topMemoryConsumerLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    topCpuConsumerLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    batteryUsageLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    batteryUsageToneClass: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    batteryUsageShareLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    processUptimeLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    pathTableSizeLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    memoryPressureLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    memoryPressureToneClass: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    batteryStatusToneClass: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    batteryStatusIcon: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    batteryStatusLabel: {
        validator: (value) => value == null || typeof value === "string",
        default: null,
    },
    formatBytes: {
        type: Function,
        required: true,
    },
    formatCpuPercent: {
        type: Function,
        required: true,
    },
});
</script>
