<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- Minimized call bar -->
    <div v-if="callMinimized && activeCall" class="w-full flex-shrink-0 border-b border-sem-border">
        <div class="flex items-center gap-3 px-4 py-2 bg-sem-info/10 backdrop-blur-sm">
            <div class="relative">
                <div class="size-8 rounded-full bg-sem-surface-muted flex items-center justify-center overflow-hidden">
                    <LxmfUserIcon
                        :custom-image="activeCall?.custom_image"
                        :icon-name="activeCall?.remote_icon?.icon_name || 'account'"
                        :icon-foreground-colour="activeCall?.remote_icon?.foreground_colour"
                        :icon-background-colour="activeCall?.remote_icon?.background_colour"
                        icon-class="size-7"
                    />
                </div>
                <div
                    class="absolute -bottom-0.5 -right-0.5 size-2.5 bg-sem-success rounded-full border-2 border-sem-canvas"
                ></div>
            </div>
            <div class="flex-1 min-w-0">
                <div class="text-sm font-bold text-sem-fg truncate">
                    {{ activeCall?.remote_identity_name || $t("call.unknown") }}
                </div>
                <div class="text-[10px] text-sem-fg-muted flex items-center gap-2">
                    <span class="size-1.5 bg-sem-success rounded-full animate-pulse"></span>
                    <span>{{ $t("call.active") }}</span>
                    <span v-if="elapsedTime" class="font-mono">· {{ elapsedTime }}</span>
                </div>
            </div>
            <div class="flex items-center gap-1 shrink-0">
                <button
                    type="button"
                    class="size-8 flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-sem-fg-muted"
                    title="Expand call"
                    @click="callMinimized = false"
                >
                    <MaterialDesignIcon icon-name="chevron-up" class="size-5" />
                </button>
                <button
                    type="button"
                    class="size-8 flex items-center justify-center rounded-full hover:bg-sem-danger/10 dark:hover:bg-sem-danger/10 transition-colors text-sem-danger"
                    title="Hangup"
                    @click="hangupCall"
                >
                    <MaterialDesignIcon icon-name="phone-hangup" class="size-4 rotate-135" />
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import LxmfUserIcon from "../LxmfUserIcon.vue";

const callMinimized = defineModel("callMinimized", {
    type: Boolean,
    required: true,
});

defineProps({
    activeCall: {
        default: null,
        validator: (value) => value == null || typeof value === "object",
    },
    elapsedTime: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    hangupCall: {
        type: Function,
        required: true,
    },
});
</script>
