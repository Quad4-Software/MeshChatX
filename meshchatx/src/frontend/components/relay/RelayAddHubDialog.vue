<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- add hub dialog -->
    <div
        v-if="showAddHub"
        class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        @click.self="$emit('update:showAddHub', false)"
    >
        <div class="w-full max-w-md rounded-2xl border border-sem-border-card bg-sem-surface p-5 shadow-xl">
            <h2 class="mb-4 text-lg font-semibold">{{ $t("relay_chat.add_hub_title") }}</h2>
            <form class="space-y-4" @submit.prevent="addHub">
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.hub_hash")
                    }}</label>
                    <input
                        v-model="addHubForm.hub_hash"
                        type="text"
                        :placeholder="$t('relay_chat.hub_hash_placeholder')"
                        class="input-field font-mono"
                    />
                </div>
                <div class="space-y-1.5">
                    <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                        $t("relay_chat.hub_name")
                    }}</label>
                    <input
                        v-model="addHubForm.name"
                        type="text"
                        :placeholder="$t('relay_chat.hub_name_placeholder')"
                        class="input-field"
                    />
                </div>
                <div class="rounded-lg border border-sem-border/70">
                    <button
                        type="button"
                        class="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-sem-fg-secondary transition-colors hover:bg-sem-surface/40"
                        @click="addHubAdvancedOpen = !addHubAdvancedOpen"
                    >
                        <MaterialDesignIcon
                            :icon-name="addHubAdvancedOpen ? 'chevron-down' : 'chevron-right'"
                            class="size-4 shrink-0"
                        />
                        {{ $t("relay_chat.advanced") }}
                    </button>
                    <div v-show="addHubAdvancedOpen" class="space-y-1.5 border-t border-sem-border/70 px-3 py-3">
                        <label class="block text-sm font-semibold text-sem-fg-secondary">{{
                            $t("relay_chat.dest_name")
                        }}</label>
                        <input
                            v-model="addHubForm.dest_name"
                            type="text"
                            placeholder="rrc.hub"
                            class="input-field font-mono"
                        />
                    </div>
                </div>
                <div class="flex justify-end gap-2 pt-1">
                    <button type="button" :class="btnSecondary" @click="$emit('update:showAddHub', false)">
                        {{ $t("common.cancel") }}
                    </button>
                    <button type="submit" :class="btnPrimary">{{ $t("relay_chat.add_hub") }}</button>
                </div>
            </form>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

const addHubForm = defineModel("addHubForm", { type: Object, required: true });
const addHubAdvancedOpen = defineModel("addHubAdvancedOpen", { type: Boolean, default: false });

defineProps({
    showAddHub: { type: Boolean, required: true },
    btnSecondary: { type: [String, Object], default: null },
    btnPrimary: { type: [String, Object], default: null },
    addHub: { type: Function, required: true },
});

defineEmits(["update:showAddHub"]);
</script>
