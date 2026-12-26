<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-if="show" class="fixed inset-0 z-100 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
        <div
            class="bg-sem-surface w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200"
        >
            <div class="p-6">
                <h2 class="text-xl font-bold text-sem-fg flex items-center gap-2">
                    <MaterialDesignIcon icon-name="content-save-outline" class="size-6 text-sem-info" />
                    {{ $t("map.save_drawing_title") }}
                </h2>
                <p class="text-sm text-sem-fg-muted mt-1">{{ $t("map.save_drawing_desc") }}</p>

                <div class="mt-6">
                    <label class="block text-xs font-bold text-sem-fg-muted uppercase tracking-widest mb-2">
                        {{ $t("map.drawing_name") }}
                    </label>
                    <input
                        ref="newDrawingNameInput"
                        :value="name"
                        type="text"
                        class="w-full min-w-0 px-4 py-3 bg-sem-surface-muted border-none rounded-xl text-sm text-sem-fg focus:ring-2 focus:ring-sem-accent transition-all"
                        :placeholder="$t('map.drawing_name_placeholder')"
                        @input="onNameInput"
                        @keyup.enter="emit('save')"
                    />
                </div>

                <div class="mt-8 flex gap-3">
                    <button
                        type="button"
                        class="flex-1 px-4 py-2.5 rounded-xl border border-sem-border text-sm font-semibold text-sem-fg hover:bg-sem-surface-muted transition"
                        @click="emit('close')"
                    >
                        {{ $t("common.close") }}
                    </button>
                    <button
                        type="button"
                        class="flex-1 px-4 py-2.5 rounded-xl bg-sem-action-primary text-sem-action-primary-text text-sm font-semibold shadow-lg shadow-sem-action-primary/25 hover:bg-sem-info transition active:scale-95 disabled:opacity-50"
                        :disabled="!String(name || '').trim()"
                        @click="emit('save')"
                    >
                        {{ $t("common.save") }}
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { nextTick, ref } from "vue";
import MaterialDesignIcon from "../../MaterialDesignIcon.vue";

withDefaults(
    defineProps<{
        show?: boolean;
        name?: string;
    }>(),
    {
        show: false,
        name: "",
    }
);

const emit = defineEmits<{
    close: [];
    save: [];
    "update:name": [name: string];
}>();

const newDrawingNameInput = ref<HTMLInputElement | null>(null);

function focusNameInput() {
    nextTick(() => {
        newDrawingNameInput.value?.focus?.();
    });
}

function onNameInput(event: Event) {
    emit("update:name", (event.target as HTMLInputElement).value);
}

defineExpose({ focusNameInput });
</script>
