<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="bg-sem-surface rounded-sm shadow-sm divide-y divide-sem-border overflow-hidden">
        <div
            class="flex items-center justify-between gap-2 p-2 cursor-pointer hover:bg-sem-surface-muted"
            @click="isExpanded = !isExpanded"
        >
            <div class="min-w-0 flex-1">
                <div class="font-bold text-sem-fg">
                    <slot name="title" />
                </div>
                <div class="text-sm text-sem-fg-muted">
                    <slot name="subtitle" />
                </div>
            </div>
            <div class="shrink-0">
                <div
                    class="w-5 h-5 text-sem-fg-muted transform transition-transform duration-200"
                    :class="{ 'rotate-90': isExpanded }"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" class="size-5">
                        <rect width="256" height="256" fill="none" />
                        <path
                            d="M181.66,122.34l-80-80A8,8,0,0,0,88,48V208a8,8,0,0,0,13.66,5.66l80-80A8,8,0,0,0,181.66,122.34Z"
                            fill="currentColor"
                        />
                    </svg>
                </div>
            </div>
        </div>
        <div v-if="isExpanded" class="divide-y divide-sem-border text-sem-fg">
            <slot name="content" />
        </div>
    </div>
</template>
<script setup lang="ts">
import { ref } from "vue";

const isExpanded = ref(false);
</script>
