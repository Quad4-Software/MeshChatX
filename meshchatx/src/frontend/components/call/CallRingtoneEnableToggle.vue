<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <!-- Enabled Toggle & Volume -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div class="flex-1">
            <div class="flex items-center justify-between mb-1">
                <div class="text-sm font-semibold text-sem-fg">
                    {{ $t("call.enable_custom_ringtone") }}
                </div>
                <button
                    class="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-hidden"
                    :class="config.custom_ringtone_enabled ? 'bg-sem-action-primary' : 'bg-sem-surface-muted'"
                    @click="
                        config.custom_ringtone_enabled = !config.custom_ringtone_enabled;
                        updateConfig({
                            custom_ringtone_enabled: config.custom_ringtone_enabled,
                        });
                    "
                >
                    <span
                        class="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-sem-action-primary-text shadow-sm ring-0 transition duration-200 ease-in-out"
                        :class="config.custom_ringtone_enabled ? 'translate-x-5' : 'translate-x-0'"
                    ></span>
                </button>
            </div>
            <div class="text-xs text-sem-fg-muted">
                {{ $t("call.enable_custom_ringtone_description") }}
            </div>
        </div>

        <div class="flex-1 md:max-w-xs">
            <div class="flex items-center justify-between mb-2">
                <label class="text-xs font-bold text-sem-fg-muted uppercase tracking-wider">
                    {{ $t("call.ringtone_volume") }}
                </label>
                <span class="text-xs font-mono text-sem-fg-muted">{{ config.ringtone_volume }}%</span>
            </div>
            <input
                v-model.number="config.ringtone_volume"
                type="range"
                min="0"
                max="100"
                class="w-full h-1.5 bg-sem-surface-muted rounded-lg appearance-none cursor-pointer accent-sem-accent"
                @change="updateConfig({ ringtone_volume: config.ringtone_volume })"
            />
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

defineProps({
    config: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    updateConfig: {
        type: Function,
        required: true,
    },
});
</script>
