<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div v-click-outside="{ handler: onClickOutsideMenu, capture: true }" class="relative inline-block text-left">
        <!-- menu button -->
        <div ref="dropdownButton" class="touch-manipulation cursor-pointer" @click.stop="toggleMenu">
            <slot name="button" />
        </div>

        <Teleport to="body">
            <Transition
                enter-active-class="transition ease-out duration-100"
                enter-from-class="opacity-0"
                enter-to-class="opacity-100"
                leave-active-class="transition ease-in duration-75"
                leave-from-class="opacity-100"
                leave-to-class="opacity-0"
            >
                <div
                    v-if="isShowingMenu"
                    ref="dropdownPanel"
                    class="dropdown-panel overflow-x-hidden fixed z-200 w-56 focus:outline-hidden"
                    :style="dropdownPanelStyle"
                    @click.stop="hideMenu"
                >
                    <slot name="items" />
                </div>
            </Transition>
            <div
                v-if="isShowingMenu && caretStyle"
                class="dropdown-caret fixed z-200 border-sem-border"
                :class="opensUp ? 'border-b border-r' : 'border-t border-l'"
                :style="caretStyle"
                aria-hidden="true"
            ></div>
        </Teleport>
    </div>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { useAnchoredDropdown } from "../js/clampFloatingToViewport.js";

const isShowingMenu = ref(false);
const dropdownPanel = ref<HTMLElement | null>(null);
const dropdownButton = ref<HTMLElement | null>(null);

const {
    panelStyle: dropdownPanelStyle,
    caretStyle,
    opensUp,
} = useAnchoredDropdown(dropdownButton, dropdownPanel, hideMenu);

function toggleMenu() {
    if (isShowingMenu.value) {
        hideMenu();
    } else {
        showMenu();
    }
}

function showMenu() {
    isShowingMenu.value = true;
}

function hideMenu() {
    isShowingMenu.value = false;
}

function onClickOutsideMenu(event: Event) {
    // The panel is teleported to body, so it is not a descendant of
    // the element the click-outside directive watches. Touches on
    // menu items must not count as outside.
    const panel = dropdownPanel.value;
    if (event && panel) {
        const path = typeof event.composedPath === "function" ? event.composedPath() : null;
        if ((path && path.includes(panel)) || panel.contains(event.target as Node)) {
            return;
        }
    }
    if (isShowingMenu.value) {
        hideMenu();
    }
}
</script>
