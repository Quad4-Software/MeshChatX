<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <AppUpdatePrompt
        :model-value="visible"
        :title="$t('reticulum_config_choice.title')"
        :description="$t('reticulum_config_choice.description')"
        :primary-label="$t('reticulum_config_choice.continue')"
        secondary-label=""
        :busy="busy"
        :busy-text="$t('reticulum_config_choice.working')"
        @update:model-value="visible = $event"
        @primary="submit"
    >
        <div class="space-y-2 text-left">
            <label
                v-for="option in options"
                :key="option.mode"
                class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors"
                :class="selectedMode === option.mode ? 'border-sem-accent bg-sem-info/15' : 'border-sem-border'"
            >
                <input v-model="selectedMode" type="radio" class="mt-1" :value="option.mode" />
                <span>
                    <span class="font-medium text-sem-fg block">{{ $t(option.titleKey) }}</span>
                    <span class="text-xs text-sem-fg-muted block">{{ $t(option.descriptionKey) }}</span>
                    <span v-if="option.path" class="text-[10px] font-mono text-sem-fg-muted break-all block mt-1">
                        {{ option.path }}
                    </span>
                </span>
            </label>
        </div>
    </AppUpdatePrompt>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import AppUpdatePrompt from "./AppUpdatePrompt.vue";
import ToastUtils from "../js/ToastUtils.js";
import { apiPath } from "../js/constants.js";
import { useTranslateUi } from "../js/localeLoader.js";

const emit = defineEmits<{
    completed: [result: Record<string, any>];
}>();

const t = useTranslateUi();
const visible = ref(false);
const busy = ref(false);
const selectedMode = ref("private");
const choice = ref<Record<string, any> | null>(null);

const options = computed(() => [
    {
        mode: "private",
        titleKey: "reticulum_config_choice.private_title",
        descriptionKey: "reticulum_config_choice.private_desc",
        path: choice.value?.private_dir,
    },
    {
        mode: "copy",
        titleKey: "reticulum_config_choice.copy_title",
        descriptionKey: "reticulum_config_choice.copy_desc",
        path: choice.value?.system_dir,
    },
    {
        mode: "shared",
        titleKey: "reticulum_config_choice.shared_title",
        descriptionKey: "reticulum_config_choice.shared_desc",
        path: choice.value?.system_dir,
    },
]);

async function refresh() {
    try {
        const response = await window.api.get(apiPath("/reticulum/config-choice"));
        choice.value = response.data;
        visible.value = response.data?.required === true;
    } catch {
        visible.value = false;
    }
}

async function submit() {
    if (busy.value) {
        return;
    }
    busy.value = true;
    try {
        const response = await window.api.post(apiPath("/reticulum/config-choice"), {
            mode: selectedMode.value,
        });
        visible.value = false;
        emit("completed", response.data || {});
    } catch (error: any) {
        ToastUtils.error(error?.response?.data?.error || t("reticulum_config_choice.failed"));
    } finally {
        busy.value = false;
    }
}

onMounted(refresh);
defineExpose({ refresh, submit });
</script>
