<!-- SPDX-License-Identifier: 0BSD -->
<!-- eslint-disable vue/no-mutating-props -->

<template>
    <Teleport to="body">
        <ContextMenuPanel
            v-click-outside="{
                handler: () => {
                    imageModalContextMenu.show = false;
                },
                capture: true,
            }"
            :show="imageModalContextMenu.show"
            :x="imageModalContextMenu.x"
            :y="imageModalContextMenu.y"
            panel-class="z-200"
        >
            <ContextMenuItem @click="downloadImageModalCurrent">
                <MaterialDesignIcon icon-name="download" class="size-4 text-sem-accent" />
                {{ $t("messages.save_image_to_device") }}
            </ContextMenuItem>
            <ContextMenuItem @click="copyImageModalCurrentToClipboard">
                <MaterialDesignIcon icon-name="content-copy" class="size-4 text-sem-accent" />
                {{ $t("messages.copy_image_to_clipboard") }}
            </ContextMenuItem>
        </ContextMenuPanel>
    </Teleport>
</template>

<script setup>
// SPDX-License-Identifier: 0BSD

import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";

defineProps({
    imageModalContextMenu: {
        default: null,
        validator: (value) => value == null || (typeof value === "object" && !Array.isArray(value)),
    },
    downloadImageModalCurrent: { type: Function },
    copyImageModalCurrentToClipboard: { type: Function },
});
</script>
