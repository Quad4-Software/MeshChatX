// SPDX-License-Identifier: 0BSD

import { nextTick } from "vue";
import Utils from "../../js/Utils";
import DialogUtils from "../../js/DialogUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import ToastUtils from "../../js/ToastUtils";
import WebSocketConnection from "../../js/WebSocketConnection";
import * as announcesApi from "../../js/api/announces.js";
import { extractComposeAddressFromScan } from "./messagesComposeScan.js";
import { messagesPageStaticMethods as messagesStaticMethodsBridge } from "../../js/messages/messagesPageBridge.js";

export function useMessagesPageCompose(options = {}) {
    const {
        ingestUri,
        isIngestModalOpen,
        isIngestScannerModalOpen,
        isMobileComposeModalOpen,
        isMobileComposeScannerOpen,
        isMobileComposeSubmitting,
        mobileComposeAddress,
        mobileComposeAddressInputRef,
        nearbyPeers,
        isLoadingNearbyPeers,
        nearbyPeersAbortController,
        t,
    } = options;

    function openIngestPaperMessageModal() {
        ingestUri.value = "";
        isIngestModalOpen.value = true;
    }

    function openIngestScannerModal() {
        isIngestScannerModalOpen.value = true;
    }

    function onIngestQrScanned(qr) {
        if (!/^lxm(a|f)?:\/\//i.test(qr)) {
            // Keep the scanner open so the user can try another code;
            // the dialog dedupes repeat scans of the same payload.
            ToastUtils.error(t("messages.invalid_qr_uri"));
            return;
        }
        ingestUri.value = qr;
        isIngestScannerModalOpen.value = false;
        ingestPaperMessage();
    }

    async function pasteFromClipboard() {
        try {
            ingestUri.value = await navigator.clipboard.readText();
        } catch {
            ToastUtils.error(t("messages.failed_read_clipboard"));
        }
    }

    async function ingestPaperMessage() {
        if (!ingestUri.value) return;

        try {
            const sent = WebSocketConnection.send(
                JSON.stringify({
                    type: "lxm.ingest_uri",
                    uri: ingestUri.value,
                })
            );
            if (!sent) {
                ToastUtils.error(t("messages.failed_send_ingest"));
                return;
            }
            isIngestModalOpen.value = false;
        } catch {
            ToastUtils.error(t("messages.failed_send_ingest"));
        }
    }

    function openMobileCompose() {
        mobileComposeAddress.value = "";
        isMobileComposeModalOpen.value = true;
    }

    function resetMobileComposeState() {
        nearbyPeersAbortController.value?.abort();
        nearbyPeersAbortController.value = null;
        nearbyPeers.value = [];
        isLoadingNearbyPeers.value = false;
        mobileComposeAddress.value = "";
        // isMobileComposeSubmitting is owned by submitMobileCompose's
        // finally block; clearing it here would reopen the double-submit
        // window while onComposeNewMessage is still in flight.
    }

    async function loadNearbyPeers() {
        nearbyPeersAbortController.value?.abort();
        nearbyPeersAbortController.value = new AbortController();
        const myController = nearbyPeersAbortController.value;
        isLoadingNearbyPeers.value = true;
        nearbyPeers.value = [];
        try {
            const response = await announcesApi.listNearbyPeers({
                params: { limit: 20 },
                signal: myController.signal,
            });
            if (nearbyPeersAbortController.value !== myController) {
                return;
            }
            nearbyPeers.value = response?.data?.peers || [];
        } catch (e) {
            if (window.api.isCancel?.(e)) {
                return;
            }
            console.log(e);
            if (nearbyPeersAbortController.value === myController) {
                nearbyPeers.value = [];
            }
        } finally {
            if (nearbyPeersAbortController.value === myController) {
                isLoadingNearbyPeers.value = false;
            }
        }
    }

    function nearbyPeerHopsLabel(peer) {
        const hops = peer?.hops;
        if (hops == null || hops === 128) {
            return t("tools.propagation_nodes.unknown_hops");
        }
        if (hops === 0 || hops === 1) {
            return t("messages.direct");
        }
        return t("messages.hops", { count: hops });
    }

    function fillMobileComposeAddress(destinationHash) {
        const normalized = Utils.normalizeMeshchatHashHex(destinationHash || "");
        if (normalized.length !== 32) {
            return;
        }
        mobileComposeAddress.value = normalized;
        nextTick(() => {
            mobileComposeAddressInputRef.value?.focus();
        });
    }

    function onMobileComposeQrScanned(qr) {
        const hash = extractComposeAddressFromScan(qr);
        if (!hash) {
            // Keep the scanner open so the user can try another code.
            ToastUtils.error(t("messages.invalid_lxmf_qr"));
            return;
        }
        mobileComposeAddress.value = hash;
        isMobileComposeScannerOpen.value = false;
    }

    function openIngestFromMobileCompose() {
        isMobileComposeModalOpen.value = false;
        openIngestPaperMessageModal();
    }

    function showMyQrFromMobileCompose() {
        isMobileComposeModalOpen.value = false;
        GlobalEmitter.emit("open-lxmf-qr");
    }

    async function submitMobileCompose() {
        const raw = mobileComposeAddress.value.trim();
        if (!raw || isMobileComposeSubmitting.value) {
            return;
        }
        const normalized = Utils.normalizeMeshchatHashHex(raw);
        if (normalized.length !== 32) {
            // Stay in the modal so the user can fix the address.
            DialogUtils.alert(t("common.invalid_address"));
            return;
        }
        isMobileComposeSubmitting.value = true;
        isMobileComposeModalOpen.value = false;
        mobileComposeAddress.value = "";
        try {
            await messagesStaticMethodsBridge.onComposeNewMessage(normalized);
        } finally {
            isMobileComposeSubmitting.value = false;
        }
    }

    return {
        openIngestPaperMessageModal,
        openIngestScannerModal,
        onIngestQrScanned,
        pasteFromClipboard,
        ingestPaperMessage,
        openMobileCompose,
        resetMobileComposeState,
        loadNearbyPeers,
        nearbyPeerHopsLabel,
        fillMobileComposeAddress,
        onMobileComposeQrScanned,
        openIngestFromMobileCompose,
        showMyQrFromMobileCompose,
        submitMobileCompose,
    };
}
