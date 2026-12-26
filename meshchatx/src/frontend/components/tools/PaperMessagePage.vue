<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="qrcode"
            :title="$t('tools.paper_message.title')"
            :description="$t('tools.paper_message.description')"
            accent="blue"
        />
        <div class="flex-1 overflow-y-auto w-full pb-[max(1rem,env(safe-area-inset-bottom))]">
            <div class="p-3 sm:p-4 md:p-6 max-w-5xl mx-auto w-full space-y-4 min-w-0">
                <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <!-- composer -->
                    <div class="space-y-4 min-w-0">
                        <section class="rounded-lg border border-sem-border overflow-hidden bg-sem-surface">
                            <div
                                class="px-4 py-3 border-b border-sem-border bg-sem-surface-muted/80 dark:bg-sem-surface"
                            >
                                <h2 class="flex items-center gap-2 text-base font-semibold text-sem-fg">
                                    <MaterialDesignIcon
                                        icon-name="pencil-outline"
                                        class="size-5 text-sem-fg-muted shrink-0"
                                    />
                                    Compose Message
                                </h2>
                            </div>
                            <div class="px-4 py-4 space-y-3 text-sem-fg">
                                <div>
                                    <label
                                        class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1.5"
                                    >
                                        Recipient Address
                                    </label>
                                    <input
                                        v-model="destinationHash"
                                        type="text"
                                        placeholder="Destination hash (e.g. a39610...)"
                                        class="input-field font-mono text-sm"
                                        maxlength="32"
                                    />
                                </div>
                                <div>
                                    <label
                                        class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1.5"
                                    >
                                        Subject (Optional)
                                    </label>
                                    <input
                                        v-model="title"
                                        type="text"
                                        placeholder="Message title..."
                                        class="input-field text-sm"
                                    />
                                </div>
                                <div>
                                    <label
                                        class="block text-[10px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1.5"
                                    >
                                        Message Content
                                    </label>
                                    <textarea
                                        v-model="content"
                                        rows="4"
                                        placeholder="Type your message here..."
                                        class="input-field resize-none text-sm"
                                    ></textarea>
                                </div>
                                <button
                                    type="button"
                                    class="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text rounded-xl font-bold shadow-lg shadow-sem-action-primary/20 transition-all active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none text-sm"
                                    :disabled="!canGenerate || isGenerating"
                                    @click="generatePaperMessage"
                                >
                                    <template v-if="isGenerating">
                                        <div
                                            class="size-4 border-2 border-white/20 border-t-white rounded-full animate-spin"
                                        ></div>
                                        Generating...
                                    </template>
                                    <template v-else>
                                        <MaterialDesignIcon icon-name="qrcode-plus" class="size-5" />
                                        Generate Paper Message
                                    </template>
                                </button>
                            </div>
                        </section>

                        <!-- read / ingest section -->
                        <section class="rounded-lg border border-sem-border overflow-hidden bg-sem-surface">
                            <div
                                class="px-4 py-3 border-b border-sem-border bg-sem-surface-muted/80 dark:bg-sem-surface"
                            >
                                <h2 class="flex items-center gap-2 text-base font-semibold text-sem-fg">
                                    <MaterialDesignIcon
                                        icon-name="qrcode-scan"
                                        class="size-5 text-sem-fg-muted shrink-0"
                                    />
                                    Ingest Paper Message
                                </h2>
                            </div>
                            <div class="px-4 py-4 space-y-3 text-sem-fg">
                                <p class="text-xs text-sem-fg-muted">
                                    Paste an LXMF, LXMA, or LXM URI to decode and ingest.
                                </p>
                                <div class="flex flex-col sm:flex-row gap-2">
                                    <input
                                        v-model="ingestUri"
                                        type="text"
                                        placeholder="lxmf://... or lxma://..."
                                        class="input-field flex-1 min-w-0 font-mono text-sm"
                                        @keydown.enter="ingestPaperMessage"
                                    />
                                    <button
                                        type="button"
                                        class="inline-flex items-center justify-center gap-2 px-3 py-2.5 sm:py-2 bg-sem-surface-muted text-sem-fg-muted rounded-lg hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-colors shrink-0"
                                        @click="pasteFromClipboard"
                                    >
                                        <MaterialDesignIcon icon-name="content-paste" class="size-5" />
                                        <span class="sm:hidden text-sm font-medium">Paste</span>
                                    </button>
                                    <button
                                        v-if="cameraSupported"
                                        type="button"
                                        class="inline-flex items-center justify-center gap-2 px-3 py-2.5 sm:py-2 bg-sem-surface-muted text-sem-fg-muted rounded-lg hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-colors shrink-0"
                                        @click="openIngestScannerModal"
                                    >
                                        <MaterialDesignIcon icon-name="qrcode-scan" class="size-5" />
                                        <span class="sm:hidden text-sm font-medium">{{ $t("messages.scan_qr") }}</span>
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    class="w-full py-2.5 px-4 bg-sem-surface-muted text-sem-fg-secondary rounded-xl font-bold hover:bg-sem-surface-muted hover:bg-sem-surface-muted transition-all active:scale-[0.98] text-sm"
                                    :disabled="!ingestUri"
                                    @click="ingestPaperMessage"
                                >
                                    Read LXM
                                </button>
                                <p v-if="!cameraSupported" class="text-xs text-sem-fg-muted">
                                    {{ $t("messages.camera_not_supported") }}
                                </p>
                            </div>
                        </section>
                    </div>

                    <!-- preview / result -->
                    <div class="space-y-4 min-w-0">
                        <section
                            v-if="generatedUri"
                            class="rounded-lg border border-sem-border overflow-hidden bg-sem-surface"
                        >
                            <div class="px-4 py-3 border-b border-sem-border bg-sem-info/15 dark:bg-sem-info/15">
                                <h2 class="text-base font-semibold text-sem-accent">Generated QR Code</h2>
                            </div>
                            <div class="px-4 py-4 sm:p-6 flex flex-col items-center text-sem-fg">
                                <div class="p-3 bg-sem-surface rounded-2xl shadow-inner border border-sem-border mb-6">
                                    <div class="size-40 sm:size-48 flex items-center justify-center overflow-hidden">
                                        <canvas ref="qrcode"></canvas>
                                    </div>
                                </div>

                                <div class="w-full space-y-3">
                                    <div
                                        class="bg-sem-surface-muted/50 rounded-2xl p-3 border border-sem-border border-sem-border/50"
                                    >
                                        <label
                                            class="block text-[9px] font-bold text-sem-fg-muted uppercase tracking-widest mb-1.5"
                                        >
                                            LXMF URI
                                        </label>
                                        <div class="flex gap-2">
                                            <div
                                                class="flex-1 font-mono text-[10px] break-all text-sem-fg-muted bg-sem-surface p-2 rounded-lg border border-sem-border max-h-20 overflow-y-auto"
                                            >
                                                {{ generatedUri }}
                                            </div>
                                            <button
                                                type="button"
                                                class="size-9 flex items-center justify-center bg-sem-surface text-sem-fg-muted rounded-lg border border-sem-border hover:bg-sem-info/15 hover:text-sem-info hover:border-sem-info transition-all shadow-xs"
                                                title="Copy URI"
                                                @click="copyUri"
                                            >
                                                <MaterialDesignIcon icon-name="content-copy" class="size-4" />
                                            </button>
                                        </div>
                                    </div>

                                    <div class="flex flex-col sm:flex-row gap-2 pt-1">
                                        <button
                                            type="button"
                                            class="flex-1 flex items-center justify-center gap-2 py-3 sm:py-2.5 px-4 bg-sem-action-primary hover:bg-sem-action-primary-hover text-sem-action-primary-text rounded-lg font-bold transition-all active:scale-[0.98] text-sm min-h-[44px]"
                                            @click="printQRCode"
                                        >
                                            <MaterialDesignIcon icon-name="printer" class="size-4" />
                                            Print
                                        </button>
                                        <button
                                            type="button"
                                            class="flex-1 flex items-center justify-center gap-2 py-3 sm:py-2.5 px-4 bg-sem-success hover:bg-sem-success text-white rounded-lg font-bold transition-all active:scale-[0.98] text-sm min-h-[44px]"
                                            :disabled="isSending"
                                            @click="sendPaperMessage"
                                        >
                                            <template v-if="isSending">
                                                <div
                                                    class="size-4 border-2 border-white/20 border-t-white rounded-full animate-spin"
                                                ></div>
                                                Sending...
                                            </template>
                                            <template v-else>
                                                <MaterialDesignIcon icon-name="send" class="size-4" />
                                                Send
                                            </template>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <div
                            v-else
                            class="rounded-lg border border-dashed border-sem-border bg-sem-surface-muted/80 dark:bg-sem-surface flex flex-col items-center justify-center p-6 sm:p-8 text-center min-h-[240px] sm:min-h-[280px] sm:h-[320px]"
                        >
                            <div class="p-3 bg-sem-surface-muted text-sem-fg-muted rounded-full mb-3">
                                <MaterialDesignIcon icon-name="qrcode" class="size-10" />
                            </div>
                            <h3 class="text-base font-bold text-sem-fg mb-1">No QR Code Generated</h3>
                            <p class="text-xs text-sem-fg-muted max-w-[200px]">
                                Fill out the message details and click generate to create a signed paper message.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="isIngestScannerModalOpen"
            class="fixed inset-0 z-210 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
            @click.self="closeIngestScannerModal"
        >
            <div class="w-full max-w-xl rounded-2xl bg-sem-surface shadow-2xl overflow-hidden">
                <div class="px-5 py-4 border-b border-sem-border flex items-center justify-between">
                    <h3 class="text-lg font-bold text-sem-fg">{{ $t("messages.scan_qr") }}</h3>
                    <button type="button" class="text-sem-fg-muted hover:text-sem-fg" @click="closeIngestScannerModal">
                        <MaterialDesignIcon icon-name="close" class="size-5" />
                    </button>
                </div>
                <div class="p-5 space-y-3">
                    <video
                        ref="ingestScannerVideo"
                        class="w-full rounded-xl bg-black max-h-[60vh]"
                        autoplay
                        playsinline
                        muted
                    ></video>
                    <div class="text-sm text-sem-fg-muted">
                        {{ ingestScannerError || $t("messages.scanner_hint") }}
                    </div>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import QRCode from "qrcode";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import WebSocketConnection from "../../js/WebSocketConnection";
import ToastUtils from "../../js/ToastUtils";
import Utils from "../../js/Utils";
import {
    attachStreamToVideo,
    decodeQrFromVideo,
    describeCameraError as describeQrCameraError,
    isCameraSupported,
    startCameraStream,
} from "../../js/qrScannerUtils";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import { onWsEvent, offWsEvent } from "../../js/registries/wsEventRegistry";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS, WS_EVENTS } from "../../js/constants";

defineOptions({ name: "PaperMessagePage" });

const { t } = useI18n({ useScope: "global" });

const qrcode = ref(null);
const ingestScannerVideo = ref(null);
const destinationHash = ref("");
const title = ref("");
const content = ref("");
const isGenerating = ref(false);
const generatedUri = ref(null);
const ingestUri = ref("");
const isSending = ref(false);
const isIngestScannerModalOpen = ref(false);
const ingestScannerError = ref(null);
const ingestScannerStream = ref(null);
const ingestScannerAnimationFrame = ref(null);
const generateTimeout = ref(null);
let ingestScannerSeq = 0;
let paperResultSeq = 0;
let pendingPaperSeq = 0;
let isUnmounted = false;

const canGenerate = computed(() => destinationHash.value.length === 32 && content.value.length > 0);
const cameraSupported = computed(() => isCameraSupported());

function onGeneratePaperUriResult(json) {
    if (isUnmounted || pendingPaperSeq !== paperResultSeq) {
        return;
    }
    isGenerating.value = false;
    clearTimeout(generateTimeout.value);
    if (json.status === "success") {
        generatedUri.value = json.uri;
        nextTick(() => {
            if (pendingPaperSeq !== paperResultSeq) {
                return;
            }
            renderQRCode();
        });
    } else {
        ToastUtils.error(json.message);
    }
}

function onIngestUriResult(json) {
    if (isUnmounted) {
        return;
    }
    if (json.status === "success") {
        ingestUri.value = "";
    }
}

async function generatePaperMessage() {
    if (!canGenerate.value) return;

    isGenerating.value = true;
    generatedUri.value = null;
    const seq = ++paperResultSeq;
    pendingPaperSeq = seq;

    const sent = WebSocketConnection.send(
        JSON.stringify({
            type: "lxm.generate_paper_uri",
            destination_hash: destinationHash.value,
            content: content.value,
            title: title.value,
        })
    );
    if (!sent) {
        isGenerating.value = false;
        ToastUtils.error(t("messages.failed_generate_paper_uri"));
        return;
    }
    clearTimeout(generateTimeout.value);
    generateTimeout.value = setTimeout(() => {
        if (seq !== paperResultSeq) {
            return;
        }
        isGenerating.value = false;
        if (!generatedUri.value) {
            ToastUtils.error(t("messages.failed_generate_paper_uri"));
        }
    }, 30000);
}

async function renderQRCode() {
    if (!generatedUri.value || !qrcode.value) return;

    try {
        await QRCode.toCanvas(qrcode.value, generatedUri.value, {
            width: 256,
            margin: 2,
            color: {
                dark: "#000000",
                light: "#ffffff",
            },
            errorCorrectionLevel: "L",
        });

        const el = qrcode.value;
        if (el) {
            el.style.maxWidth = "100%";
            el.style.height = "auto";
            el.classList.add("rounded-lg");
        }
    } catch (err) {
        console.error("Failed to render QR code:", err);
        ToastUtils.error(t("messages.failed_render_qr"));
    }
}

async function ingestPaperMessage() {
    if (!ingestUri.value) return;

    WebSocketConnection.send(
        JSON.stringify({
            type: "lxm.ingest_uri",
            uri: ingestUri.value,
        })
    );
}

async function pasteFromClipboard() {
    try {
        ingestUri.value = await navigator.clipboard.readText();
    } catch {
        ToastUtils.error(t("messages.failed_read_clipboard"));
    }
}

async function openIngestScannerModal() {
    ingestScannerError.value = null;
    isIngestScannerModalOpen.value = true;
    await nextTick();
    await startIngestScanner();
}

function closeIngestScannerModal() {
    isIngestScannerModalOpen.value = false;
    ingestScannerSeq += 1;
    stopIngestScanner();
}

function stopStreamTracks(stream) {
    stream?.getTracks?.().forEach((track) => track.stop());
}

async function startIngestScanner() {
    const seq = ++ingestScannerSeq;
    if (!cameraSupported.value) {
        ingestScannerError.value = t("messages.camera_not_supported");
        return;
    }
    try {
        const stream = await startCameraStream();
        if (isUnmounted || seq !== ingestScannerSeq || !isIngestScannerModalOpen.value) {
            stopStreamTracks(stream);
            return;
        }
        ingestScannerStream.value = stream;
        const video = ingestScannerVideo.value;
        if (!(await attachStreamToVideo(stream, video))) {
            ingestScannerError.value = t("messages.camera_failed");
            stopIngestScanner();
            return;
        }
        if (isUnmounted || seq !== ingestScannerSeq || !isIngestScannerModalOpen.value) {
            if (ingestScannerStream.value === stream) {
                stopIngestScanner();
            } else {
                stopStreamTracks(stream);
            }
            return;
        }
        detectIngestQrLoop();
    } catch (e) {
        if (isUnmounted || seq !== ingestScannerSeq) {
            return;
        }
        ingestScannerError.value = describeCameraError(e);
    }
}

function detectIngestQrLoop() {
    if (!isIngestScannerModalOpen.value) return;
    const video = ingestScannerVideo.value;
    decodeQrFromVideo(video)
        .then((qr) => {
            if (!isIngestScannerModalOpen.value) {
                return;
            }
            if (!qr) {
                ingestScannerAnimationFrame.value = requestAnimationFrame(() => detectIngestQrLoop());
                return;
            }
            if (!/^lxm(a|f)?:\/\//i.test(qr)) {
                ToastUtils.error(t("messages.invalid_qr_uri"));
                ingestScannerAnimationFrame.value = requestAnimationFrame(() => detectIngestQrLoop());
                return;
            }
            ingestUri.value = qr;
            closeIngestScannerModal();
            ingestPaperMessage();
        })
        .catch(() => {
            if (isIngestScannerModalOpen.value) {
                ingestScannerAnimationFrame.value = requestAnimationFrame(() => detectIngestQrLoop());
            }
        });
}

function stopIngestScanner() {
    if (ingestScannerAnimationFrame.value) {
        cancelAnimationFrame(ingestScannerAnimationFrame.value);
        ingestScannerAnimationFrame.value = null;
    }
    if (ingestScannerStream.value) {
        ingestScannerStream.value.getTracks().forEach((track) => track.stop());
        ingestScannerStream.value = null;
    }
}

function describeCameraError(error) {
    return describeQrCameraError(error, {
        permissionDenied: t("messages.camera_permission_denied"),
        notFound: t("messages.camera_not_found"),
        failed: t("messages.camera_failed"),
    });
}

async function copyUri() {
    try {
        await navigator.clipboard.writeText(generatedUri.value);
        ToastUtils.success(t("messages.uri_copied"));
    } catch {
        ToastUtils.error(t("messages.failed_copy_uri"));
    }
}

function printQRCode() {
    const canvas = qrcode.value;
    if (!canvas) return;

    const dataUrl = canvas.toDataURL("image/png");
    if (!dataUrl) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) {
        ToastUtils.error("Pop-up blocked. Please allow pop-ups to print.");
        return;
    }

    printWindow.document.write(`
                <html>
                    <head>
                        <title>LXMF Paper Message</title>
                        <style>
                            body { display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; font-family: sans-serif; }
                            img { width: 400px; height: 400px; margin-bottom: 20px; }
                            .hash { font-family: monospace; font-size: 12px; color: #666; }
                            @media print { body { height: auto; padding: 20px; } }
                        </style>
                    </head>
                    <body>
                        <h1>LXMF Paper Message</h1>
                        <img src="${Utils.escapeHtml(dataUrl)}" />
                        <div class="hash">Recipient: ${Utils.escapeHtml(destinationHash.value)}</div>
                        <p>Scan this code with an LXMF-compatible app to read the message.</p>
                        <script>window.onload = () => { window.print(); window.close(); }</scr' + 'ipt>
                    </body>
                </html>
            `);
    printWindow.document.close();
}

function downloadQRCode() {
    const canvas = qrcode.value;
    if (!canvas) return;

    const dataUrl = canvas.toDataURL("image/png");
    if (dataUrl) {
        const link = document.createElement("a");
        link.download = `lxmf-paper-message-${Date.now()}.png`;
        link.href = dataUrl;
        link.click();
    }
}

async function sendPaperMessage() {
    if (!destinationHash.value || !generatedUri.value) return;

    try {
        isSending.value = true;

        const lxmf_message = {
            destination_hash: destinationHash.value,
            content: `Please scan the attached Paper Message or manually ingest this URI: ${generatedUri.value}`,
            fields: {},
        };

        const canvas = qrcode.value;
        if (canvas) {
            const dataUrl = canvas.toDataURL("image/png");
            const imageBytes = dataUrl.split(",")[1];
            lxmf_message.fields.image = {
                image_type: "png",
                image_bytes: imageBytes,
                name: "paper_message_qr.png",
            };
        }

        const response = await window.api.post(apiPath("/lxmf-messages/send"), {
            delivery_method: "opportunistic",
            lxmf_message: lxmf_message,
        });

        if (response.data.lxmf_message) {
            ToastUtils.success(t("messages.paper_message_sent"));
            generatedUri.value = null;
            destinationHash.value = "";
            content.value = "";
            title.value = "";
        } else {
            ToastUtils.error(response.data.message || "Failed to send paper message");
        }
    } catch (err) {
        console.error("Failed to send paper message:", err);
        ToastUtils.error(t("messages.failed_send_paper"));
    } finally {
        isSending.value = false;
    }
}

onMounted(() => {
    isUnmounted = false;
    onWsEvent(WS_EVENTS.LXM_GENERATE_PAPER_URI_RESULT, onGeneratePaperUriResult);
    onWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, onIngestUriResult);
    GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
});

onBeforeUnmount(() => {
    isUnmounted = true;
    paperResultSeq += 1;
    ingestScannerSeq += 1;
    GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
    offWsEvent(WS_EVENTS.LXM_GENERATE_PAPER_URI_RESULT, onGeneratePaperUriResult);
    offWsEvent(WS_EVENTS.LXM_INGEST_URI_RESULT, onIngestUriResult);
    isIngestScannerModalOpen.value = false;
    stopIngestScanner();
    clearTimeout(generateTimeout.value);
});

function onIdentitySwitched() {
    paperResultSeq += 1;
    pendingPaperSeq = 0;
    destinationHash.value = "";
    title.value = "";
    content.value = "";
    generatedUri.value = null;
    ingestUri.value = "";
    isGenerating.value = false;
    isSending.value = false;
    clearTimeout(generateTimeout.value);
}

defineExpose({
    destinationHash,
    title,
    content,
    isGenerating,
    generatedUri,
    ingestUri,
    isSending,
    isIngestScannerModalOpen,
    ingestScannerError,
    ingestScannerStream,
    ingestScannerAnimationFrame,
    generateTimeout,
    canGenerate,
    cameraSupported,
    onGeneratePaperUriResult,
    onIngestUriResult,
    generatePaperMessage,
    renderQRCode,
    ingestPaperMessage,
    pasteFromClipboard,
    openIngestScannerModal,
    closeIngestScannerModal,
    startIngestScanner,
    detectIngestQrLoop,
    stopIngestScanner,
    describeCameraError,
    copyUri,
    printQRCode,
    downloadQRCode,
    sendPaperMessage,
});
</script>

<style scoped>
@reference "../../style.css";
.input-field {
    @apply bg-sem-surface-muted/80 dark:bg-sem-surface/80 border border-sem-border text-sm rounded-2xl focus:ring-2 focus:ring-sem-focus focus:border-sem-focus-border block w-full p-2.5 text-sem-fg transition;
}
</style>
