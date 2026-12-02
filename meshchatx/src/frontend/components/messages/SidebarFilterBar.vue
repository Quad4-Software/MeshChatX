<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div class="flex flex-wrap items-center gap-1">
        <slot name="leading" />
        <button
            v-for="def in visibleDefs"
            :key="def.id"
            type="button"
            :class="[
                'inline-flex cursor-pointer select-none items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium transition-colors',
                activeSet.has(def.id)
                    ? 'bg-sem-action-primary text-sem-action-primary-text'
                    : 'bg-sem-surface-muted text-sem-fg',
                dropTargetId === def.id ? 'ring-1 ring-sem-accent' : '',
                draggingId === def.id ? 'opacity-50' : '',
            ]"
            draggable="true"
            :title="def.label || $t(def.labelKey)"
            @click="$emit('toggle', def.id)"
            @dragstart="onChipDragStart($event, def.id)"
            @dragover.prevent="onChipDragOver(def.id)"
            @dragleave="onChipDragLeave(def.id)"
            @drop.prevent="onChipDrop(def.id)"
            @dragend="onChipDragEnd"
        >
            <MaterialDesignIcon :icon-name="def.icon" class="size-3.5 -translate-y-px" />
            <span>{{ def.label || $t(def.labelKey) }}</span>
        </button>
        <button
            type="button"
            :class="[
                'inline-flex cursor-pointer select-none items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs transition-colors',
                'border border-dashed border-sem-border text-sem-fg-muted hover:border-sem-accent hover:text-sem-accent',
                dropTargetId === '__end__' ? 'ring-1 ring-sem-accent' : '',
            ]"
            :title="$t('messages.filters_add_chip')"
            @click="editModal.show = true"
            @drop.prevent="onChipDrop('__end__')"
            @dragover.prevent="onChipDragOver('__end__')"
            @dragleave="onChipDragLeave('__end__')"
        >
            <MaterialDesignIcon icon-name="plus" class="size-3.5" />
        </button>
        <button
            ref="menuButton"
            type="button"
            class="relative p-1 text-sem-fg-muted transition-colors hover:text-sem-accent"
            :title="$t('messages.more_filters')"
            @click="toggleMenu"
        >
            <MaterialDesignIcon icon-name="filter-variant" class="size-5" />
            <span
                v-if="hiddenActiveCount > 0"
                class="absolute -right-0.5 -top-0.5 flex size-3.5 items-center justify-center rounded-full bg-sem-action-primary text-[9px] font-bold text-sem-action-primary-text"
                >{{ hiddenActiveCount }}</span
            >
        </button>
        <Teleport to="body">
            <div
                v-if="menu.show"
                v-click-outside="{ handler: onOutsideClick, capture: true }"
                class="fixed z-300 animate-in fade-in zoom-in duration-100"
                :style="menuStyle"
                @click.stop
            >
                <div
                    class="dropdown-caret pointer-events-none absolute -top-[4px] border-l border-t border-sem-border"
                    :class="menu.right != null ? 'right-3' : 'left-3'"
                    aria-hidden="true"
                ></div>
                <div class="dropdown-panel min-w-[180px] rounded-xl py-1 shadow-xl">
                    <button
                        v-for="def in defs"
                        :key="def.id"
                        type="button"
                        class="flex w-full items-center gap-2 px-3 py-2 text-sm transition-colors hover:bg-sem-surface-muted"
                        :class="activeSet.has(def.id) ? 'text-sem-accent' : 'text-sem-fg-muted'"
                        @click="$emit('toggle', def.id)"
                    >
                        <MaterialDesignIcon :icon-name="def.icon" class="size-4" />
                        <span class="flex-1 truncate text-left">{{ def.label || $t(def.labelKey) }}</span>
                        <MaterialDesignIcon
                            v-if="activeSet.has(def.id)"
                            icon-name="check"
                            class="size-4 text-sem-accent"
                        />
                    </button>
                    <div class="my-1 border-t border-sem-border"></div>
                    <button
                        type="button"
                        class="flex w-full items-center gap-2 px-3 py-2 text-sm text-sem-fg-muted transition-colors hover:bg-sem-surface-muted"
                        @click="
                            closeMenu();
                            editModal.show = true;
                        "
                    >
                        <MaterialDesignIcon icon-name="pencil-outline" class="size-4" />
                        <span class="flex-1 text-left">{{ $t("messages.filters_edit") }}</span>
                    </button>
                </div>
            </div>
        </Teleport>
        <SidebarFilterEditModal
            :show="editModal.show"
            :context="context"
            :layout="layout"
            :defs="defs"
            @close="editModal.show = false"
            @save="onLayoutSave"
        />
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import SidebarFilterEditModal from "./modals/SidebarFilterEditModal.vue";
import {
    loadSidebarFilterLayout,
    moveSidebarFilter,
    resolveSidebarFilterDefs,
    saveSidebarFilterLayout,
} from "../../js/messages/sidebarFilters.js";

defineOptions({ name: "SidebarFilterBar" });

const props = withDefaults(
    defineProps<{
        context: string;
        active?: string[];
    }>(),
    {
        active: () => [],
    }
);

const emit = defineEmits(["toggle", "layout-changed", "defs-changed"]);

const layout = ref<Record<string, any>>(loadSidebarFilterLayout());
const draggingId = ref<string | null>(null);
const dropTargetId = ref<string | null>(null);
const menu = ref<Record<string, any>>({ show: false, top: 0, right: null, left: null });
const editModal = ref({ show: false });
const menuButton = ref<HTMLElement | null>(null);

const defs = computed(() => resolveSidebarFilterDefs(props.context, layout.value));
const defMap = computed(() => new Map(defs.value.map((d) => [d.id, d])));
const visibleDefs = computed(() =>
    (layout.value[props.context] || []).map((id) => defMap.value.get(id)).filter(Boolean)
);
const activeSet = computed(() => new Set(props.active));
const hiddenActiveCount = computed(() => {
    const visible = new Set(layout.value[props.context] || []);
    return props.active.filter((id) => !visible.has(id)).length;
});
const menuStyle = computed(() => {
    const style: Record<string, string> = { top: `${menu.value.top}px` };
    if (menu.value.right != null) {
        style.right = `${menu.value.right}px`;
    } else {
        style.left = `${menu.value.left}px`;
    }
    return style;
});

function toggleMenu() {
    if (menu.value.show) {
        menu.value.show = false;
        return;
    }
    // Fixed positioning escapes every ancestor stacking context and
    // overflow clip, so the menu always renders above the sidebar.
    const rect = menuButton.value.getBoundingClientRect();
    menu.value.top = Math.round(rect.bottom + 4);
    const minWidth = 180;
    if (rect.right >= minWidth + 8) {
        // Room to open left of the button: keep the right edge
        // aligned as usual.
        menu.value.right = Math.max(4, Math.round(window.innerWidth - rect.right));
        menu.value.left = null;
    } else {
        // Collapsed sidebar: left-anchor so the panel stays on screen.
        menu.value.left = Math.max(4, Math.round(rect.left));
        menu.value.right = null;
    }
    menu.value.show = true;
}

function closeMenu() {
    menu.value.show = false;
}

function onOutsideClick(event) {
    // Trigger clicks are "outside" the teleported panel, so skip them
    // here and let the button toggle do its close-then-reopen dance.
    if (menuButton.value?.contains(event.target)) {
        return;
    }
    menu.value.show = false;
}

function onLayoutSave(order, customDefs) {
    const next = {
        ...layout.value,
        [props.context]: order,
        custom: { ...(layout.value.custom || {}), [props.context]: customDefs || [] },
    };
    saveSidebarFilterLayout(next);
    layout.value = next;
    editModal.value.show = false;
    emit("layout-changed", order);
    emit("defs-changed", defs.value);
}

function onChipDragStart(event, id) {
    draggingId.value = id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", `mcx-sidebar-filter:${id}`);
}

function onChipDragOver(id) {
    if (!draggingId.value || draggingId.value === id) {
        return;
    }
    dropTargetId.value = id;
}

function onChipDragLeave(id) {
    if (dropTargetId.value === id) {
        dropTargetId.value = null;
    }
}

function onChipDrop(id) {
    if (!draggingId.value || draggingId.value === id) {
        return;
    }
    const target = id === "__end__" ? null : id;
    layout.value = moveSidebarFilter(layout.value, props.context, draggingId.value, target);
    emit("layout-changed", layout.value[props.context]);
    dropTargetId.value = null;
}

function onChipDragEnd() {
    draggingId.value = null;
    dropTargetId.value = null;
}

defineExpose({
    layout,
    draggingId,
    dropTargetId,
    menu,
    editModal,
    defs,
    visibleDefs,
    hiddenActiveCount,
    toggleMenu,
    closeMenu,
    onOutsideClick,
    onLayoutSave,
    onChipDragStart,
    onChipDragOver,
    onChipDragLeave,
    onChipDrop,
    onChipDragEnd,
});
</script>
