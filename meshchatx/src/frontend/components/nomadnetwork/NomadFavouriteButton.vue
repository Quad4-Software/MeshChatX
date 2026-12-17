<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div v-if="!isPrivate" class="my-auto shrink-0">
        <IconButton
            v-if="isFavourite(selectedNode.destination_hash)"
            class="nomad-icon-btn text-sem-warning"
            :title="$t('nomadnet.remove_favourite')"
            @click="removeFavourite(selectedNode)"
        >
            <MaterialDesignIcon icon-name="star" class="size-5" />
        </IconButton>
        <IconButton
            v-else
            class="nomad-icon-btn text-sem-fg-muted"
            :title="$t('nomadnet.add_favourite')"
            @click="addFavourite(selectedNode)"
        >
            <MaterialDesignIcon icon-name="star-outline" class="size-5" />
        </IconButton>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import IconButton from "../IconButton.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

defineProps({
    isPrivate: {
        type: Boolean,
        required: true,
    },
    selectedNode: {
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    isFavourite: {
        type: Function,
        required: true,
    },
    removeFavourite: {
        type: Function,
        required: true,
    },
    addFavourite: {
        type: Function,
        required: true,
    },
});
</script>
