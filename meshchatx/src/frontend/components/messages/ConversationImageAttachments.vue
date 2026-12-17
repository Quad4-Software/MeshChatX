<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <!-- image attachments (mosaic, separate from text field) -->
    <div
        v-if="newMessageImages.length > 0"
        class="w-full max-w-[min(280px,100%)] rounded-xl overflow-hidden ring-1 ring-black/10 dark:ring-white/10 shadow-xs bg-black/5 dark:bg-sem-surface/5"
    >
        <div v-if="newMessageImages.length === 1" class="relative group">
            <button
                type="button"
                class="block w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                @click.stop="openImage(newMessageImageUrls[0], newMessageImageUrls)"
            >
                <img
                    v-if="newMessageImageUrls[0]"
                    :src="newMessageImageUrls[0]"
                    class="max-h-52 w-full object-contain object-center bg-black/5 dark:bg-sem-surface/5"
                />
            </button>
            <button
                type="button"
                class="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-sem-surface border border-sem-border text-sem-fg-muted hover:bg-sem-danger/10 hover:text-sem-danger shadow-md"
                @click.stop="removeImageAttachment(0)"
            >
                <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
            </button>
        </div>
        <div v-else-if="newMessageImages.length === 2" class="grid grid-cols-2 gap-0.5">
            <div v-for="(image, index) in newMessageImages" :key="index" class="relative group">
                <button
                    type="button"
                    class="relative block aspect-square min-h-[88px] w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                    @click.stop="openImage(newMessageImageUrls[index], newMessageImageUrls)"
                >
                    <img
                        v-if="newMessageImageUrls[index]"
                        :src="newMessageImageUrls[index]"
                        class="h-full w-full object-cover"
                    />
                </button>
                <button
                    type="button"
                    class="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white hover:bg-black/70 shadow-md"
                    @click.stop="removeImageAttachment(index)"
                >
                    <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
        <div v-else-if="newMessageImages.length === 3" class="grid grid-cols-2 gap-0.5">
            <div v-for="index in [0, 1]" :key="index" class="relative group">
                <button
                    type="button"
                    class="relative block aspect-square min-h-[88px] w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                    @click.stop="openImage(newMessageImageUrls[index], newMessageImageUrls)"
                >
                    <img
                        v-if="newMessageImageUrls[index]"
                        :src="newMessageImageUrls[index]"
                        class="h-full w-full object-cover"
                    />
                </button>
                <button
                    type="button"
                    class="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white hover:bg-black/70 shadow-md"
                    @click.stop="removeImageAttachment(index)"
                >
                    <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                </button>
            </div>
            <div class="relative group col-span-2">
                <button
                    type="button"
                    class="relative block aspect-2/1 max-h-44 w-full min-h-[72px] overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                    @click.stop="openImage(newMessageImageUrls[2], newMessageImageUrls)"
                >
                    <img
                        v-if="newMessageImageUrls[2]"
                        :src="newMessageImageUrls[2]"
                        class="h-full w-full object-cover"
                    />
                </button>
                <button
                    type="button"
                    class="absolute top-1.5 right-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 text-white hover:bg-black/70 shadow-md"
                    @click.stop="removeImageAttachment(2)"
                >
                    <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                </button>
            </div>
        </div>
        <div v-else class="grid grid-cols-2 gap-0.5">
            <div
                v-for="slot in Math.min(4, newMessageImages.length)"
                :key="'compose-mosaic-' + slot"
                class="relative group"
            >
                <button
                    type="button"
                    class="relative block aspect-square min-h-[88px] w-full overflow-hidden focus:outline-hidden focus-visible:ring-2 focus-visible:ring-sem-focus/60"
                    @click.stop="openImage(newMessageImageUrls[slot - 1], newMessageImageUrls)"
                >
                    <img
                        v-if="newMessageImageUrls[slot - 1]"
                        :src="newMessageImageUrls[slot - 1]"
                        class="h-full w-full object-cover"
                    />
                    <div
                        v-if="slot === 4 && newMessageImages.length > 4"
                        class="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55 text-2xl font-bold text-white"
                    >
                        +{{ newMessageImages.length - 4 }}
                    </div>
                </button>
                <button
                    type="button"
                    class="absolute top-1 right-1 inline-flex items-center justify-center min-h-[44px] min-w-[44px] w-11 h-11 rounded-full text-white"
                    @click.stop="removeImageAttachment(slot - 1)"
                >
                    <span
                        class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/55 hover:bg-black/70 shadow-md"
                    >
                        <MaterialDesignIcon icon-name="close" class="w-3.5 h-3.5" />
                    </span>
                </button>
            </div>
        </div>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    newMessageImages: { type: Array, required: true },
    newMessageImageUrls: { type: Array, required: true },
    openImage: { type: Function, required: true },
    removeImageAttachment: { type: Function, required: true },
});
</script>
