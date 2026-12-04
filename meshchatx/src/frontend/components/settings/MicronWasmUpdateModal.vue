<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <AppModal
        :model-value="modelValue"
        :max-width="560"
        :scrollable="true"
        :show-close="true"
        @update:model-value="$emit('update:modelValue', $event)"
    >
        <template #header>
            <h2 class="min-w-0 flex-1 text-lg font-semibold text-sem-fg">
                {{ $t("settings.micron_wasm_update_modal_title") }}
            </h2>
        </template>

        <div class="space-y-4 px-4 py-4 text-sem-fg sm:px-5">
            <div
                v-if="currentInfo"
                class="rounded-lg border border-sem-border p-3 text-sm space-y-1 dark:border-sem-border"
            >
                <div class="font-medium">{{ $t("settings.micron_wasm_update_active_label") }}</div>
                <div>
                    {{
                        $t("settings.micron_wasm_update_active_source", {
                            source: $t("settings.micron_wasm_update_source_upload"),
                        })
                    }}
                </div>
                <div class="monospace-field break-all text-xs opacity-90">{{ currentInfo.releaseTag }}</div>
                <div v-if="currentInfo.byteLength" class="text-xs text-sem-fg-muted">
                    {{ $t("settings.micron_wasm_update_active_size", { bytes: currentInfo.byteLength }) }}
                </div>
            </div>
            <div v-else class="text-sm text-sem-fg-muted space-y-1">
                <div>{{ $t("settings.micron_wasm_update_bundled_only") }}</div>
                <div v-if="bundledReleaseLabel" class="text-xs font-mono opacity-90">
                    {{ $t("settings.micron_wasm_installed_version", { version: bundledReleaseLabel }) }}
                </div>
            </div>

            <p class="text-sm text-sem-fg-muted">
                {{ $t("settings.micron_wasm_update_isolation_note") }}
            </p>

            <div class="space-y-2">
                <div class="text-sm font-medium">{{ $t("settings.micron_wasm_update_upload_heading") }}</div>
                <p class="text-xs text-sem-warning dark:text-amber-200/90">
                    {{ $t("settings.micron_wasm_update_upload_warning") }}
                </p>

                <div
                    class="micron-wasm-dropzone rounded-xl border-2 border-dashed p-4 sm:p-6 text-center transition-colors touch-manipulation"
                    :class="dropzoneClass"
                    role="button"
                    tabindex="0"
                    :aria-disabled="busy"
                    @dragenter.prevent="onDragEnter"
                    @dragover.prevent="onDragOver"
                    @dragleave.prevent="onDragLeave"
                    @drop.prevent="onDrop"
                    @click="openFilePicker"
                    @keydown.enter.prevent="openFilePicker"
                    @keydown.space.prevent="openFilePicker"
                >
                    <MaterialDesignIcon
                        icon-name="upload"
                        class="mx-auto mb-2 size-8 text-sem-fg-muted"
                        aria-hidden="true"
                    />
                    <p class="text-sm font-medium text-sem-fg">
                        {{ $t("settings.micron_wasm_update_drop_hint") }}
                    </p>
                    <p class="mt-1 text-xs text-sem-fg-muted">
                        {{ $t("settings.micron_wasm_update_paste_hint") }}
                    </p>
                    <label class="mt-4 inline-flex" @click.stop>
                        <input
                            ref="fileInput"
                            type="file"
                            accept=".wasm,application/wasm"
                            class="sr-only"
                            :disabled="busy"
                            @change="onWasmFileSelected"
                        />
                        <span
                            class="primary-chip min-h-[44px] px-4 py-2.5 text-sm"
                            :class="busy ? 'opacity-60 pointer-events-none' : 'cursor-pointer'"
                        >
                            {{
                                busy
                                    ? $t("settings.micron_wasm_update_installing")
                                    : $t("settings.micron_wasm_update_choose_file")
                            }}
                        </span>
                    </label>
                </div>
            </div>

            <div
                v-if="formError"
                class="rounded-lg border border-sem-danger bg-sem-danger/15 px-3 py-2 text-sm text-sem-danger dark:border-sem-danger dark:bg-sem-danger/15 dark:text-sem-danger"
            >
                {{ formError }}
            </div>

            <div class="flex flex-wrap items-center gap-2 pt-2">
                <button
                    type="button"
                    class="secondary-chip min-h-[44px]"
                    :disabled="busy || !currentInfo"
                    @click="onRevertBundled"
                >
                    {{ $t("settings.micron_wasm_update_revert_bundled") }}
                </button>
                <div class="flex-1" />
                <button type="button" class="secondary-chip min-h-[44px]" @click="close">
                    {{ $t("common.close") }}
                </button>
            </div>
        </div>
    </AppModal>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue";
import AppModal from "../AppModal.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import ToastUtils from "../../js/ToastUtils";
import {
    getMicronWasmRuntimeOverride,
    setMicronWasmRuntimeOverride,
    clearMicronWasmRuntimeOverride,
    computeWasmSriSha384,
    MAX_WASM_OVERRIDE_BYTES,
} from "../../js/MicronWasmRuntimeOverride.js";
import {
    invalidateNomadMicronWasmPreload,
    refreshMicronWasmRuntimeOverrideCache,
    preloadNomadMicronWasm,
} from "../../js/MicronWasmLoader.js";
import GlobalEmitter from "../../js/GlobalEmitter";
import {
    MICRON_WASM_OVERRIDE_CHANGED_EVENT,
    normalizeMicronWasmReleaseTag,
    bundledMicronWasmReleaseTag,
} from "../../js/micronWasmVersion.js";
import {
    isWasmUploadFile,
    pickWasmFileFromClipboardEvent,
    pickWasmFileFromDataTransfer,
    pickWasmFileFromFileList,
} from "../../js/micronWasmUpload.js";
import { useTranslateUi } from "../../js/localeLoader.js";

defineOptions({ name: "MicronWasmUpdateModal" });

const props = defineProps({
    modelValue: { type: Boolean, default: false },
});

const emit = defineEmits(["update:modelValue", "saved"]);

const t = useTranslateUi();
const busy = ref(false);
const formError = ref("");
const currentInfo = ref(null);
const bundledReleaseLabel = bundledMicronWasmReleaseTag();
const dragDepth = ref(0);
const fileInput = ref(null);

const dragActive = computed(() => dragDepth.value > 0);
const dropzoneClass = computed(() => {
    if (busy.value) {
        return "border-sem-border bg-sem-surface-muted/30 opacity-80 dark:border-sem-border";
    }
    if (dragActive.value) {
        return "border-sem-accent bg-sem-info/15 dark:border-sem-info dark:bg-sem-info/15";
    }
    return "border-sem-border bg-sem-surface-muted/40 hover:border-sem-accent/70 dark:border-sem-border cursor-pointer";
});

watch(
    () => props.modelValue,
    (v) => {
        if (v) {
            formError.value = "";
            dragDepth.value = 0;
            loadCurrentInfo();
            document.addEventListener("paste", onWasmPaste);
        } else {
            document.removeEventListener("paste", onWasmPaste);
        }
    }
);

onBeforeUnmount(() => {
    document.removeEventListener("paste", onWasmPaste);
});

function close() {
    emit("update:modelValue", false);
}

function openFilePicker() {
    if (busy.value) {
        return;
    }
    fileInput.value?.click();
}

function onDragEnter() {
    if (busy.value) {
        return;
    }
    dragDepth.value += 1;
}

function onDragOver() {
    if (busy.value) {
        return;
    }
    dragDepth.value = Math.max(dragDepth.value, 1);
}

function onDragLeave() {
    dragDepth.value = Math.max(0, dragDepth.value - 1);
}

function onDrop(event) {
    dragDepth.value = 0;
    if (busy.value) {
        return;
    }
    const file = pickWasmFileFromDataTransfer(event.dataTransfer);
    if (!file) {
        formError.value = t("settings.micron_wasm_update_err_not_wasm");
        return;
    }
    installWasmFromFile(file);
}

function onWasmPaste(event) {
    if (!props.modelValue || busy.value) {
        return;
    }
    const file = pickWasmFileFromClipboardEvent(event);
    if (!file) {
        return;
    }
    event.preventDefault();
    installWasmFromFile(file);
}

async function loadCurrentInfo() {
    try {
        const r = await getMicronWasmRuntimeOverride();
        if (r && r.wasmBytes) {
            const normalized = normalizeMicronWasmReleaseTag(r.releaseTag);
            currentInfo.value = {
                releaseTag: normalized || r.releaseTag,
                byteLength: r.wasmBytes.byteLength,
            };
        } else {
            currentInfo.value = null;
        }
    } catch (e) {
        console.warn(e);
        currentInfo.value = null;
    }
}

function onWasmFileSelected(ev) {
    const file = pickWasmFileFromFileList(ev.target.files);
    if (!file) {
        if (ev.target.files && ev.target.files.length) {
            formError.value = t("settings.micron_wasm_update_err_not_wasm");
        }
        ev.target.value = "";
        return;
    }
    installWasmFromFile(file).finally(() => {
        ev.target.value = "";
    });
}

async function installWasmFromFile(file) {
    formError.value = "";
    if (!isWasmUploadFile(file)) {
        formError.value = t("settings.micron_wasm_update_err_not_wasm");
        return;
    }
    busy.value = true;
    try {
        const buf = await file.arrayBuffer();
        if (buf.byteLength > MAX_WASM_OVERRIDE_BYTES) {
            formError.value = t("settings.micron_wasm_update_err_too_large");
            return;
        }
        if (buf.byteLength < 4096) {
            formError.value = t("settings.micron_wasm_update_err_too_small");
            return;
        }
        const wasmSri = await computeWasmSriSha384(buf);
        const releaseTag = normalizeMicronWasmReleaseTag(file.name) || String(file.name || "").trim() || "upload";
        await setMicronWasmRuntimeOverride({
            source: "upload",
            releaseTag,
            wasmSri,
            wasmBytes: buf,
            expectedSha256Hex: null,
        });
        refreshMicronWasmRuntimeOverrideCache();
        invalidateNomadMicronWasmPreload();
        const ok = await preloadNomadMicronWasm();
        if (!ok) {
            await clearMicronWasmRuntimeOverride();
            refreshMicronWasmRuntimeOverrideCache();
            invalidateNomadMicronWasmPreload();
            formError.value = t("settings.micron_wasm_update_err_activate_failed");
            return;
        }
        ToastUtils.success(t("settings.micron_wasm_update_toast_uploaded"));
        await loadCurrentInfo();
        GlobalEmitter.emit(MICRON_WASM_OVERRIDE_CHANGED_EVENT);
        emit("saved");
    } catch (e) {
        formError.value = (e && e.message) || String(e);
    } finally {
        busy.value = false;
    }
}

async function onRevertBundled() {
    formError.value = "";
    busy.value = true;
    try {
        await clearMicronWasmRuntimeOverride();
        refreshMicronWasmRuntimeOverrideCache();
        invalidateNomadMicronWasmPreload();
        await preloadNomadMicronWasm();
        ToastUtils.success(t("settings.micron_wasm_update_toast_reverted"));
        await loadCurrentInfo();
        GlobalEmitter.emit(MICRON_WASM_OVERRIDE_CHANGED_EVENT);
        emit("saved");
    } catch (e) {
        formError.value = (e && e.message) || String(e);
    } finally {
        busy.value = false;
    }
}

defineExpose({
    busy,
    formError,
    currentInfo,
    dragActive,
    close,
    openFilePicker,
    onDrop,
    onWasmPaste,
    loadCurrentInfo,
    onWasmFileSelected,
    installWasmFromFile,
    onRevertBundled,
});
</script>

<style scoped>
@reference "../../style.css";

.micron-wasm-dropzone:focus-visible {
    outline: 2px solid rgba(59, 130, 246, 0.45);
    outline-offset: 2px;
}
</style>
