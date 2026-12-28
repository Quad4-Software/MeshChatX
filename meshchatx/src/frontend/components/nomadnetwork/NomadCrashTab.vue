<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div ref="hostEl" class="nomad-crash-tab relative h-full min-h-0 w-full min-w-0 bg-black">
        <!-- The frame lives outside the keep-alive subtree. Detaching this
             component (route change, tab switch) would otherwise destroy the
             iframe browsing context and force a renderer reload plus a full
             content re-push on every return. -->
        <Teleport to="body">
            <iframe
                ref="frame"
                class="nomad-crash-tab__frame border-0 bg-black"
                :title="crashTabTitle"
                name="nomad-page-renderer"
                sandbox="allow-scripts"
                :allow="frameAllow"
                :src="frameSrc"
                :style="frameStyle"
                @load="onFrameLoad"
            ></iframe>
        </Teleport>

        <div
            v-if="status === 'hung' || status === 'crashed'"
            class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/80 px-4 text-center text-white"
            role="alert"
        >
            <div class="text-lg font-semibold">{{ $t("nomadnet.crash_tab_title") }}</div>
            <div class="max-w-md text-sm text-white/80">{{ $t("nomadnet.crash_tab_body") }}</div>
            <div class="flex flex-wrap items-center justify-center gap-2">
                <button
                    type="button"
                    class="rounded-lg bg-sem-action-primary px-3 py-1.5 text-sm font-semibold text-sem-action-primary-text hover:bg-sem-info"
                    @click="reloadFrame"
                >
                    {{ $t("nomadnet.crash_tab_reload") }}
                </button>
                <button
                    type="button"
                    class="rounded-lg bg-sem-surface-muted px-3 py-1.5 text-sm font-semibold text-sem-fg hover:bg-sem-surface-raised"
                    @click="$emit('view-source')"
                >
                    {{ $t("nomadnet.view_source") }}
                </button>
                <button
                    type="button"
                    class="rounded-lg bg-sem-action-danger px-3 py-1.5 text-sm font-semibold text-sem-action-danger-text hover:bg-sem-action-danger-hover"
                    @click="abortRender"
                >
                    {{ $t("common.cancel") }}
                </button>
            </div>
        </div>

        <Teleport to="body">
            <ContextMenuPanel
                v-click-outside="{
                    handler: () => {
                        if (!fieldContextMenu.justOpened) fieldContextMenu.show = false;
                    },
                    capture: true,
                }"
                :show="fieldContextMenu.show"
                :x="fieldContextMenu.x"
                :y="fieldContextMenu.y"
            >
                <ContextMenuItem @click="pasteIntoFrameField">
                    <MaterialDesignIcon icon-name="content-paste" class="size-5" />
                    <span>{{ $t("common.paste") }}</span>
                </ContextMenuItem>
            </ContextMenuPanel>
        </Teleport>
    </div>
</template>

<script setup>
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import { useNomadCrashTab } from "./useNomadCrashTab.js";

defineOptions({ name: "NomadCrashTab" });

const props = defineProps({
    path: { type: String, default: "" },
    content: { type: String, default: "" },
    showSource: { type: Boolean, default: false },
    pagePartials: { type: Object, default: () => ({}) },
    renderOptions: { type: Object, default: () => ({}) },
    contentClass: { type: String, default: "" },
    color: { type: String, default: "" },
    background: { type: String, default: "#000000" },
    active: { type: Boolean, default: true },
    reveal: { type: Boolean, default: true },
});

const emit = defineEmits([
    "navigate",
    "contextmenu",
    "partials",
    "images",
    "images-added",
    "image-action",
    "view-source",
    "ready",
    "hung",
    "render-started",
    "render-done",
    "aborted",
    "shell-background",
    "nav-gesture",
]);

const crashTab = useNomadCrashTab(props, emit);
const {
    onFrameLoad,
    pasteIntoFrameField,
    reloadFrame,
    abortRender,
    hostEl,
    frame,
    frameSrc,
    frameAllow,
    status,
    fieldContextMenu,
    frameStyle,
    crashTabTitle,
} = crashTab;

defineExpose({
    hostEl: crashTab.hostEl,
    frame: crashTab.frame,
    abortRender: crashTab.abortRender,
    getPageText: crashTab.getPageText,
    setImage: crashTab.setImage,
    setPartialHtml: crashTab.setPartialHtml,
    pushRender: crashTab.pushRender,
    postToFrame: crashTab.postToFrame,
    onWindowMessage: crashTab.onWindowMessage,
    updateFrameRect: crashTab.updateFrameRect,
    onGeometryTransition: crashTab.onGeometryTransition,
    pasteIntoFrameField: crashTab.pasteIntoFrameField,
    checkWatchdog: crashTab.checkWatchdog,
    startWatchdog: crashTab.startWatchdog,
    onVisibilityChange: crashTab.onVisibilityChange,
    onPageFreeze: crashTab.onPageFreeze,
    onPageResume: crashTab.onPageResume,
    frameReady: crashTab.frameReady,
    framePainted: crashTab.framePainted,
    status: crashTab.status,
    skipRenderUntilPropChange: crashTab.skipRenderUntilPropChange,
    pendingTextRequests: crashTab.pendingTextRequests,
    frameSrc: crashTab.frameSrc,
    frameBootRetries: crashTab.frameBootRetries,
    frameGeneration: crashTab.frameGeneration,
    lastPongAt: crashTab.lastPongAt,
    lastPostedRenderKey: crashTab.lastPostedRenderKey,
    contentRenderKey: crashTab.contentRenderKey,
    renderOptionsKey: crashTab.renderOptionsKey,
    pagePartialsKey: crashTab.pagePartialsKey,
    watchdogTimer: crashTab.watchdogTimer,
    pingTimer: crashTab.pingTimer,
    fieldContextMenu: crashTab.fieldContextMenu,
    frameRect: crashTab.frameRect,
});
</script>
