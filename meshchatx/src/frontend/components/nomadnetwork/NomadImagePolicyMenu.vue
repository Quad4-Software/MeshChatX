<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <DropDownMenu v-if="!isPrivate && selectedNode" class="shrink-0 lg:hidden">
        <template #button>
            <button
                type="button"
                class="nomad-labeled-btn inline-flex"
                :class="selectedNodeImagesAutoLoad ? 'text-sem-accent' : 'text-sem-fg-muted'"
                :title="`${$t('nomadnet.image_loading_policy_title')}: ${selectedNodeImagePolicyLabel}`"
                :aria-label="`${$t('nomadnet.image_loading_policy_title')}: ${selectedNodeImagePolicyLabel}`"
                aria-haspopup="menu"
                data-testid="nomad-image-policy"
            >
                <MaterialDesignIcon icon-name="image-outline" class="size-5 shrink-0" />
                <span class="max-w-[6.5rem] truncate">{{ selectedNodeImagePolicyLabel }}</span>
            </button>
        </template>
        <template #items>
            <div class="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-sem-fg-muted">
                {{ $t("nomadnet.image_loading_policy_title") }}
            </div>
            <DropDownMenuItem
                v-for="option in imagePolicyOptions"
                :key="option.value"
                class="flex items-center"
                @click="selectedNodeImageLoadingPolicy = option.value"
            >
                <span class="flex size-5 shrink-0 items-center justify-center">
                    <MaterialDesignIcon
                        v-if="selectedNodeImageLoadingPolicy === option.value"
                        icon-name="check"
                        class="size-4 text-sem-accent"
                    />
                </span>
                <span>{{ option.label }}</span>
            </DropDownMenuItem>
        </template>
    </DropDownMenu>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import DropDownMenu from "../DropDownMenu.vue";
import DropDownMenuItem from "../DropDownMenuItem.vue";

const selectedNodeImageLoadingPolicy = defineModel("selectedNodeImageLoadingPolicy", {
    validator: (value) => value == null || typeof value === "string",
});

defineProps({
    isPrivate: {
        type: Boolean,
        required: true,
    },
    selectedNode: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    selectedNodeImagesAutoLoad: {
        type: Boolean,
        required: true,
    },
    selectedNodeImagePolicyLabel: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    imagePolicyOptions: {
        required: true,
        validator: (value) => Array.isArray(value),
    },
});
</script>
