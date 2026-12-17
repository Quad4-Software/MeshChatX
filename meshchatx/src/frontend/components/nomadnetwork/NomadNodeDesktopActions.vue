<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="hidden shrink-0 items-center gap-0 lg:flex">
        <button
            v-if="!isPrivate"
            type="button"
            class="nomad-labeled-btn inline-flex"
            :class="selectedNodeIdentifiesOnConnect ? 'text-sem-accent' : 'text-sem-fg-muted'"
            :title="
                selectedNodeIdentifiesOnConnect
                    ? $t('nomadnet.identify_on_connect_on')
                    : $t('nomadnet.identify_on_connect_off')
            "
            :aria-label="
                selectedNodeIdentifiesOnConnect
                    ? $t('nomadnet.identify_on_connect_on')
                    : $t('nomadnet.identify_on_connect_off')
            "
            :aria-pressed="selectedNodeIdentifiesOnConnect ? 'true' : 'false'"
            data-testid="nomad-identify"
            @click="toggleIdentifyOnConnect(selectedNode.destination_hash)"
        >
            <MaterialDesignIcon icon-name="fingerprint" class="size-5 shrink-0" />
            <span class="max-w-[5.5rem] truncate">{{ $t("nomadnet.identify_short") }}</span>
        </button>
        <IconButton
            v-if="nodePageContent"
            class="nomad-icon-btn text-sem-fg-muted"
            :title="$t('nomadnet.translate_page')"
            @click="openNomadPageTranslation"
        >
            <MaterialDesignIcon icon-name="translate" class="size-5" />
        </IconButton>
        <IconButton
            v-if="!isPrivate"
            class="nomad-icon-btn text-sem-fg-muted"
            :title="$t('nomadnet.pop_out_browser')"
            @click="openNomadnetPopout"
        >
            <MaterialDesignIcon icon-name="open-in-new" class="size-5" />
        </IconButton>
        <DropDownMenu v-if="!isPrivate && selectedNode" class="shrink-0">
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
        <IconButton class="nomad-icon-btn text-sem-fg-muted" :title="$t('common.cancel')" @click="onCloseNodeViewer">
            <MaterialDesignIcon icon-name="close" class="size-5" />
        </IconButton>
    </div>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import IconButton from "../IconButton.vue";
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
    selectedNodeIdentifiesOnConnect: {
        type: Boolean,
        required: true,
    },
    selectedNode: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    nodePageContent: {
        default: null,
        validator: (value) => value == null || typeof value === "string",
    },
    toggleIdentifyOnConnect: {
        type: Function,
        required: true,
    },
    openNomadPageTranslation: {
        type: Function,
        required: true,
    },
    openNomadnetPopout: {
        type: Function,
        required: true,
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
    onCloseNodeViewer: {
        type: Function,
        required: true,
    },
});
</script>
