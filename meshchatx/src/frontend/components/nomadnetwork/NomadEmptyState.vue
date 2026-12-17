<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- no node selected -->
    <div class="flex flex-col mx-auto my-auto text-center leading-5 text-sem-fg">
        <div class="mx-auto mb-1">
            <MaterialDesignIcon
                :icon-name="isPrivate ? 'incognito' : 'earth'"
                class="w-6 h-6"
                :class="isPrivate ? 'text-purple-300' : 'dark:text-sem-fg-secondary'"
            />
        </div>
        <div class="font-semibold">{{ $t("nomadnet.no_active_node") }}</div>
        <div>{{ $t("nomadnet.select_node_to_browse") }}</div>
        <div class="mx-auto mt-3 flex w-full max-w-md items-center gap-2 px-4 sm:max-w-lg">
            <input
                v-model="emptyNomadUrlInput"
                type="text"
                :placeholder="$t('nomadnet.enter_nomadnet_url')"
                class="nomad-url-input flex-1 block w-full min-w-0"
                @keyup.enter="onNodePageUrlClick(emptyNomadUrlInput)"
            />
            <IconButton type="button" :title="$t('nomadnet.nav_go')" @click="onNodePageUrlClick(emptyNomadUrlInput)">
                <MaterialDesignIcon icon-name="arrow-right" class="size-5" />
            </IconButton>
        </div>
        <div
            v-if="isPrivate"
            class="mx-auto mt-4 w-full max-w-md rounded-xl border border-purple-500/50 bg-purple-950/40 px-4 py-3 text-left sm:max-w-lg"
        >
            <div class="flex items-start gap-2.5">
                <MaterialDesignIcon icon-name="incognito" class="mt-0.5 size-4 shrink-0 text-purple-300" />
                <div class="text-sm leading-snug text-purple-100/90">
                    {{ $t("nomadnet.private_browsing_hint") }}
                </div>
            </div>
        </div>
        <div
            v-else
            class="mx-auto mt-4 w-full max-w-md rounded-xl border border-sem-border bg-sem-surface-muted/50 px-4 py-3 text-left sm:max-w-lg"
        >
            <div class="flex items-start gap-2.5">
                <MaterialDesignIcon icon-name="earth" class="mt-0.5 size-4 shrink-0 text-sem-accent" />
                <div class="text-sm leading-snug text-sem-fg-muted">
                    {{ $t("nomadnet.normal_browsing_hint") }}
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import IconButton from "../IconButton.vue";

const emptyNomadUrlInput = defineModel("emptyNomadUrlInput", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    isPrivate: {
        type: Boolean,
        required: true,
    },
    onNodePageUrlClick: {
        type: Function,
        required: true,
    },
});
</script>
