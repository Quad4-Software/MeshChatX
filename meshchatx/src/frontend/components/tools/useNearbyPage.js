// SPDX-License-Identifier: 0BSD

import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import QRCode from "qrcode";
import ToastUtils from "../../js/ToastUtils";
import AndroidBridge from "../../js/rnode/AndroidBridge";
import GlobalEmitter from "../../js/GlobalEmitter";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import {
    attachStreamToVideo,
    decodeQrFromVideo,
    describeCameraError as describeQrCameraError,
    isCameraSupported,
    startCameraStream,
} from "../../js/qrScannerUtils";
import { buildWifiQrPayload, parseWifiQrPayload } from "../../js/locallinkUri";
import { documentIsHidden, noteVisibilityEdge, takeVisibleResume } from "../../js/idlePower.js";

export function useNearbyPage() {
    const { t } = useI18n({ useScope: "global" });

    const loading = ref(false);
    const capabilities = ref(null);
    const nearbyWifiGranted = ref(true);
    const requestingPermission = ref(false);
    const hotspotActive = ref(false);
    const hotspotSsid = ref(null);
    const hotspotPassphrase = ref(null);
    const startingHotspot = ref(false);
    const wifiQrDataUrl = ref(null);
    const joinSsid = ref("");
    const joinPassphrase = ref("");
    const joinStatus = ref("idle");
    const joining = ref(false);
    const pendingJoin = ref(null);
    const isScannerDialogOpen = ref(false);
    const scannerError = ref(null);
    const scannerStream = ref(null);
    const autoInterfaceHint = ref(false);
    const androidBridge = new AndroidBridge();
    const cameraSupported = isCameraSupported();
    const p2pActive = ref(false);
    const p2pSsid = ref(null);
    const p2pPassphrase = ref(null);
    const startingP2p = ref(false);
    const p2pQrDataUrl = ref(null);
    const awareMode = ref("subscribe");
    const awareStatus = ref({ role: "off", session: false, peers: 0, links: 0 });
    const startingAware = ref(false);
    const nfcSharing = ref(false);
    const nfcReading = ref(false);
    const nfcLastPayload = ref(null);
    const scannerVideo = ref(null);
    let scannerAnimationFrame = null;
    let permListener = null;
    let joinPoll = null;
    let awarePoll = null;
    let nfcPoll = null;
    let isUnmounted = false;
    let nearbyLoadSeq = 0;
    let capabilitiesLoadSeq = 0;
    let scannerSeq = 0;

    function asObject(value) {
        return value && typeof value === "object" && !Array.isArray(value) ? value : null;
    }

    function finiteCount(value) {
        const n = Number(value);
        return Number.isFinite(n) && n >= 0 ? n : 0;
    }

    function stopStreamTracks(stream) {
        if (!stream || typeof stream.getTracks !== "function") {
            return;
        }
        stream.getTracks().forEach((track) => track.stop());
    }

    const capabilityBadges = computed(() => {
        const caps = capabilities.value || {};
        const capT = (key) => t(`tools.nearby.cap_${key}`);
        return [
            { key: "hotspot", label: capT("hotspot"), ok: Boolean(caps.hotspot) },
            { key: "join", label: capT("join"), ok: Boolean(caps.wifi_join_specifier) },
            { key: "aware", label: capT("aware"), ok: Boolean(caps.wifi_aware_available) },
            { key: "direct", label: capT("direct"), ok: Boolean(caps.wifi_direct) },
            { key: "nfc", label: capT("nfc"), ok: Boolean(caps.nfc) },
            { key: "satellite", label: capT("satellite"), ok: Boolean(caps.satellite?.feature) },
        ];
    });

    const satelliteEnabled = computed(() => {
        return Boolean(capabilities.value?.satellite?.enabled);
    });

    const canUseHotspot = computed(() => {
        return Boolean(capabilities.value?.supported && capabilities.value?.hotspot);
    });

    const canUseP2p = computed(() => {
        return Boolean(capabilities.value?.supported && capabilities.value?.wifi_direct);
    });

    const canUseAware = computed(() => {
        return Boolean(capabilities.value?.supported && capabilities.value?.wifi_aware_available);
    });

    const canUseNfc = computed(() => {
        return Boolean(capabilities.value?.supported && capabilities.value?.nfc);
    });

    const awareActive = computed(() => {
        return awareStatus.value.role !== "off" || awareStatus.value.session;
    });

    const nfcSharePayload = computed(() => {
        if (hotspotActive.value && hotspotSsid.value && hotspotPassphrase.value) {
            return buildWifiQrPayload({
                ssid: hotspotSsid.value,
                passphrase: hotspotPassphrase.value,
            });
        }
        if (p2pActive.value && p2pSsid.value && p2pPassphrase.value) {
            return buildWifiQrPayload({
                ssid: p2pSsid.value,
                passphrase: p2pPassphrase.value,
            });
        }
        return null;
    });

    const nfcPayloadJoinable = computed(() => {
        return Boolean(nfcLastPayload.value && parseWifiQrPayload(nfcLastPayload.value));
    });

    const joinConnected = computed(() => {
        return Boolean(capabilities.value?.join_network_connected);
    });

    function onIdentitySwitched() {
        capabilities.value = null;
        void refreshAll();
        void Promise.all([loadP2pStatus(), loadAwareStatus(), loadNfcStatus()]);
    }

    async function refreshAll() {
        const seq = ++nearbyLoadSeq;
        loading.value = true;
        try {
            await Promise.all([loadCapabilities(), loadInterfaces()]);
        } finally {
            if (!isUnmounted && seq === nearbyLoadSeq) {
                loading.value = false;
            }
        }
    }

    async function loadCapabilities() {
        const seq = ++capabilitiesLoadSeq;
        try {
            const res = await window.api.get(apiPath("/locallink/capabilities"));
            if (isUnmounted || seq !== capabilitiesLoadSeq) {
                return;
            }
            capabilities.value = asObject(res.data) || { supported: false };
            if (capabilities.value.supported) {
                nearbyWifiGranted.value =
                    Boolean(capabilities.value.permission_nearby_wifi) ||
                    androidBridge.hasPermission(AndroidBridge.PERM_NEARBY_WIFI);
            }
            if (capabilities.value.hotspot_active && !hotspotActive.value) {
                await loadHotspotStatus();
            }
        } catch {
            if (isUnmounted || seq !== capabilitiesLoadSeq) {
                return;
            }
            capabilities.value = { supported: false };
        }
    }

    async function loadHotspotStatus() {
        try {
            const res = await window.api.get(apiPath("/locallink/hotspot/status"));
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            hotspotActive.value = Boolean(data.active);
            if (hotspotActive.value && !hotspotSsid.value) {
                hotspotSsid.value = data.ssid || null;
            }
        } catch {
            // status is best effort
        }
    }

    async function loadInterfaces() {
        try {
            const res = await window.api.get(apiPath("/reticulum/interfaces"));
            if (isUnmounted) {
                return;
            }
            const raw = res.data?.interfaces;
            const interfaces = Array.isArray(raw) ? raw : asObject(raw) || {};
            const hasAuto = Object.values(interfaces).some(
                (iface) => iface && iface.type === "AutoInterface" && iface.enabled
            );
            autoInterfaceHint.value = !hasAuto;
        } catch {
            if (!isUnmounted) {
                autoInterfaceHint.value = false;
            }
        }
    }

    async function requestNearbyPermission() {
        requestingPermission.value = true;
        try {
            const result = await androidBridge.requestPermission(AndroidBridge.PERM_NEARBY_WIFI);
            if (isUnmounted) {
                return;
            }
            if (result === "granted") {
                nearbyWifiGranted.value = true;
                await loadCapabilities();
            } else if (result === "settings") {
                ToastUtils.warning(t("tools.nearby.permission_settings"));
            } else if (result !== "requested") {
                ToastUtils.warning(t("tools.nearby.permission_failed"));
            }
        } finally {
            if (!isUnmounted) {
                requestingPermission.value = false;
            }
        }
    }

    async function startHotspot() {
        startingHotspot.value = true;
        try {
            const res = await window.api.post(apiPath("/locallink/hotspot/start"), {});
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            if (!data.ok) {
                ToastUtils.error(data.error || t("tools.nearby.hotspot_failed"));
                return;
            }
            hotspotActive.value = true;
            hotspotSsid.value = data.ssid;
            hotspotPassphrase.value = data.passphrase;
            await renderWifiQr();
            if (isUnmounted) {
                return;
            }
            ToastUtils.success(t("tools.nearby.hotspot_started"));
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.hotspot_failed"));
            }
        } finally {
            if (!isUnmounted) {
                startingHotspot.value = false;
            }
        }
    }

    async function stopHotspot() {
        try {
            await window.api.post(apiPath("/locallink/hotspot/stop"), {});
            if (isUnmounted) {
                return;
            }
            hotspotActive.value = false;
            hotspotSsid.value = null;
            hotspotPassphrase.value = null;
            wifiQrDataUrl.value = null;
            ToastUtils.info(t("tools.nearby.hotspot_stopped"));
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.hotspot_failed"));
            }
        }
    }

    async function rotateHotspot() {
        await stopHotspot();
        await startHotspot();
    }

    async function renderWifiQr() {
        const payload = buildWifiQrPayload({
            ssid: hotspotSsid.value,
            passphrase: hotspotPassphrase.value,
        });
        if (!payload) {
            wifiQrDataUrl.value = null;
            return;
        }
        try {
            const dataUrl = await QRCode.toDataURL(payload, { margin: 1, scale: 6 });
            if (isUnmounted) {
                return;
            }
            wifiQrDataUrl.value = dataUrl;
        } catch {
            if (!isUnmounted) {
                wifiQrDataUrl.value = null;
            }
        }
    }

    async function copyValue(value) {
        if (!value) return;
        try {
            await navigator.clipboard.writeText(value);
            if (!isUnmounted) {
                ToastUtils.success(t("common.copied"));
            }
        } catch {
            if (!isUnmounted) {
                ToastUtils.error(t("common.failed_to_copy"));
            }
        }
    }

    async function openScannerDialog() {
        isScannerDialogOpen.value = true;
        scannerError.value = null;
        await nextTick();
        await startScanner();
    }

    async function startScanner() {
        const seq = ++scannerSeq;
        if (!cameraSupported) {
            scannerError.value = t("tools.nearby.camera_not_supported");
            return;
        }
        try {
            const stream = await startCameraStream();
            if (isUnmounted || seq !== scannerSeq || !isScannerDialogOpen.value) {
                stopStreamTracks(stream);
                return;
            }
            if (!stream.getVideoTracks().length) {
                scannerError.value = t("tools.nearby.camera_not_found");
                stopStreamTracks(stream);
                return;
            }
            if (scannerStream.value && scannerStream.value !== stream) {
                stopStreamTracks(scannerStream.value);
            }
            scannerStream.value = stream;
            const video = scannerVideo.value;
            if (!(await attachStreamToVideo(stream, video))) {
                if (scannerStream.value === stream) {
                    stopScanner();
                } else {
                    stopStreamTracks(stream);
                }
                return;
            }
            if (isUnmounted || seq !== scannerSeq || !isScannerDialogOpen.value) {
                if (scannerStream.value === stream) {
                    stopScanner();
                } else {
                    stopStreamTracks(stream);
                }
                return;
            }
            detectQrLoop();
        } catch (e) {
            if (isUnmounted || seq !== scannerSeq) {
                return;
            }
            stopScanner();
            scannerError.value = describeQrCameraError(e, {
                permissionDenied: t("tools.nearby.camera_denied"),
                notFound: t("tools.nearby.camera_not_found"),
                failed: t("tools.nearby.camera_failed"),
            });
        }
    }

    function detectQrLoop() {
        if (!isScannerDialogOpen.value) return;
        const video = scannerVideo.value;
        decodeQrFromVideo(video)
            .then((qr) => {
                if (!isScannerDialogOpen.value) return;
                if (qr) {
                    onQrScanned(qr);
                    return;
                }
                scannerAnimationFrame = requestAnimationFrame(() => detectQrLoop());
            })
            .catch(() => {
                if (isScannerDialogOpen.value) {
                    scannerAnimationFrame = requestAnimationFrame(() => detectQrLoop());
                }
            });
    }

    function onQrScanned(raw) {
        const parsed = parseWifiQrPayload(raw);
        if (!parsed) {
            scannerError.value = t("tools.nearby.qr_not_wifi");
            scannerAnimationFrame = requestAnimationFrame(() => detectQrLoop());
            return;
        }
        closeScannerDialog();
        pendingJoin.value = parsed;
    }

    function stopScanner() {
        if (scannerAnimationFrame) {
            cancelAnimationFrame(scannerAnimationFrame);
            scannerAnimationFrame = null;
        }
        if (scannerStream.value) {
            scannerStream.value.getTracks().forEach((track) => track.stop());
            scannerStream.value = null;
        }
    }

    function closeScannerDialog() {
        scannerSeq += 1;
        isScannerDialogOpen.value = false;
        stopScanner();
    }

    async function confirmJoin() {
        if (!pendingJoin.value) return;
        const { ssid, passphrase } = pendingJoin.value;
        pendingJoin.value = null;
        await joinNetwork(ssid, passphrase);
    }

    async function joinManual() {
        if (!joinSsid.value) return;
        await joinNetwork(joinSsid.value.trim(), joinPassphrase.value || null);
    }

    async function joinNetwork(ssid, passphrase) {
        joining.value = true;
        try {
            const res = await window.api.post(apiPath("/locallink/wifi/join"), {
                ssid,
                passphrase,
            });
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            if (!data.ok && data.status !== "requested") {
                ToastUtils.error(data.error || t("tools.nearby.join_failed"));
                return;
            }
            joinStatus.value = data.status || "requested";
            ToastUtils.info(t("tools.nearby.join_requested"));
            startJoinPolling();
            await loadCapabilities();
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.join_failed"));
            }
        } finally {
            if (!isUnmounted) {
                joining.value = false;
            }
        }
    }

    function startJoinPolling() {
        if (isUnmounted) {
            return;
        }
        stopJoinPolling();
        let attempts = 0;
        joinPoll = setInterval(async () => {
            if (isUnmounted) {
                stopJoinPolling();
                return;
            }
            attempts += 1;
            await loadCapabilities();
            if (isUnmounted) {
                stopJoinPolling();
                return;
            }
            if (joinConnected.value || attempts >= 10 || capabilities.value?.join_status === "idle") {
                stopJoinPolling();
            }
        }, 3000);
    }

    function stopJoinPolling() {
        if (joinPoll) {
            clearInterval(joinPoll);
            joinPoll = null;
        }
    }

    async function leaveNetwork() {
        try {
            await window.api.post(apiPath("/locallink/wifi/leave"), {});
            if (isUnmounted) {
                return;
            }
            joinStatus.value = "idle";
            stopJoinPolling();
            await loadCapabilities();
            if (!isUnmounted) {
                ToastUtils.info(t("tools.nearby.left"));
            }
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.join_failed"));
            }
        }
    }

    async function loadP2pStatus() {
        try {
            const res = await window.api.get(apiPath("/locallink/p2p/status"));
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            p2pActive.value = Boolean(data.active);
            if (p2pActive.value && !p2pSsid.value) {
                p2pSsid.value = data.ssid || null;
            }
        } catch {
            if (!isUnmounted) {
                p2pActive.value = false;
            }
        }
    }

    async function startP2p() {
        startingP2p.value = true;
        try {
            const res = await window.api.post(apiPath("/locallink/p2p/start"), {});
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            if (!data.ok) {
                ToastUtils.error(data.error || t("tools.nearby.group_failed"));
                return;
            }
            p2pActive.value = true;
            p2pSsid.value = data.ssid;
            p2pPassphrase.value = data.passphrase;
            const payload = buildWifiQrPayload({
                ssid: p2pSsid.value,
                passphrase: p2pPassphrase.value,
            });
            if (payload) {
                try {
                    const dataUrl = await QRCode.toDataURL(payload, { margin: 1, scale: 6 });
                    if (isUnmounted) {
                        return;
                    }
                    p2pQrDataUrl.value = dataUrl;
                } catch {
                    if (!isUnmounted) {
                        p2pQrDataUrl.value = null;
                    }
                }
            } else {
                p2pQrDataUrl.value = null;
            }
            if (!isUnmounted) {
                ToastUtils.success(t("tools.nearby.group_started"));
            }
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.group_failed"));
            }
        } finally {
            if (!isUnmounted) {
                startingP2p.value = false;
            }
        }
    }

    async function stopP2p() {
        try {
            await window.api.post(apiPath("/locallink/p2p/stop"), {});
            if (isUnmounted) {
                return;
            }
            p2pActive.value = false;
            p2pSsid.value = null;
            p2pPassphrase.value = null;
            p2pQrDataUrl.value = null;
            ToastUtils.info(t("tools.nearby.group_stopped"));
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.group_failed"));
            }
        }
    }

    async function loadAwareStatus() {
        try {
            const res = await window.api.get(apiPath("/locallink/aware/status"));
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            awareStatus.value = {
                role: data.role || "off",
                session: Boolean(data.session),
                peers: finiteCount(data.peers),
                links: finiteCount(data.links),
            };
        } catch {
            if (!isUnmounted) {
                awareStatus.value = { role: "off", session: false, peers: 0, links: 0 };
            }
        }
    }

    async function startAware() {
        startingAware.value = true;
        try {
            const res = await window.api.post(apiPath("/locallink/aware/start"), {
                mode: awareMode.value,
            });
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            if (!data.ok) {
                ToastUtils.error(data.error || t("tools.nearby.aware_failed"));
                return;
            }
            awareStatus.value.role = awareMode.value;
            awareStatus.value.session = true;
            ToastUtils.success(t("tools.nearby.aware_started"));
            startAwarePolling();
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.aware_failed"));
            }
        } finally {
            if (!isUnmounted) {
                startingAware.value = false;
            }
        }
    }

    async function stopAware() {
        try {
            await window.api.post(apiPath("/locallink/aware/stop"), {});
            if (isUnmounted) {
                return;
            }
            awareStatus.value = { role: "off", session: false, peers: 0, links: 0 };
            stopAwarePolling();
            ToastUtils.info(t("tools.nearby.aware_stopped"));
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.aware_failed"));
            }
        }
    }

    let _nearbyVis = { hidden: false };
    let _nearbyResume = { last: null };
    let _nearbyVisibilityHandler = null;

    function startAwarePolling() {
        if (isUnmounted) {
            return;
        }
        stopAwarePolling();
        awarePoll = setInterval(() => {
            if (isUnmounted || documentIsHidden()) {
                return;
            }
            loadAwareStatus();
        }, 3000);
    }

    function stopAwarePolling() {
        if (awarePoll) {
            clearInterval(awarePoll);
            awarePoll = null;
        }
    }

    async function loadNfcStatus() {
        try {
            const res = await window.api.get(apiPath("/locallink/nfc/status"));
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            nfcSharing.value = Boolean(data.sharing);
            nfcReading.value = Boolean(data.reading);
            if (typeof data.last_payload === "string" && data.last_payload) {
                nfcLastPayload.value = data.last_payload;
            }
        } catch {
            // status is best effort
        }
    }

    async function startNfcShare() {
        try {
            const res = await window.api.post(apiPath("/locallink/nfc/share"), {
                payload: nfcSharePayload.value,
            });
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            if (!data.ok) {
                ToastUtils.error(data.error || t("tools.nearby.nfc_failed"));
                return;
            }
            nfcSharing.value = true;
            ToastUtils.info(t("tools.nearby.nfc_sharing_note"));
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.nfc_failed"));
            }
        }
    }

    async function stopNfcShare() {
        try {
            await window.api.post(apiPath("/locallink/nfc/share"), { payload: null });
            if (isUnmounted) {
                return;
            }
            nfcSharing.value = false;
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.nfc_failed"));
            }
        }
    }

    async function startNfcRead() {
        try {
            const res = await window.api.post(apiPath("/locallink/nfc/read/start"), {});
            if (isUnmounted) {
                return;
            }
            const data = asObject(res.data) || {};
            if (!data.ok) {
                ToastUtils.error(data.error || t("tools.nearby.nfc_failed"));
                return;
            }
            nfcReading.value = true;
            nfcLastPayload.value = null;
            startNfcPolling();
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.nfc_failed"));
            }
        }
    }

    async function stopNfcRead() {
        try {
            await window.api.post(apiPath("/locallink/nfc/read/stop"), {});
            if (isUnmounted) {
                return;
            }
            nfcReading.value = false;
            stopNfcPolling();
        } catch (e) {
            if (!isUnmounted) {
                ToastUtils.error(e.response?.data?.error || t("tools.nearby.nfc_failed"));
            }
        }
    }

    function startNfcPolling() {
        if (isUnmounted) {
            return;
        }
        stopNfcPolling();
        nfcPoll = setInterval(() => {
            if (isUnmounted || documentIsHidden()) {
                return;
            }
            loadNfcStatus();
        }, 1500);
    }

    function stopNfcPolling() {
        if (nfcPoll) {
            clearInterval(nfcPoll);
            nfcPoll = null;
        }
    }

    function joinFromNfc() {
        const parsed = parseWifiQrPayload(nfcLastPayload.value);
        if (parsed) {
            pendingJoin.value = parsed;
        }
    }

    onMounted(async () => {
        isUnmounted = false;
        GlobalEmitter.on(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        permListener = (event) => {
            if (isUnmounted) {
                return;
            }
            if (event?.detail?.group === "nearby_wifi") {
                nearbyWifiGranted.value = Boolean(event.detail.granted);
                loadCapabilities();
            }
        };
        window.addEventListener("meshchatx-android-permission", permListener);
        _nearbyVis = { hidden: documentIsHidden() };
        _nearbyResume = { last: null };
        _nearbyVisibilityHandler = () => {
            if (isUnmounted) {
                return;
            }
            const edge = noteVisibilityEdge(_nearbyVis, documentIsHidden());
            if (!edge.changed || !edge.becameVisible) {
                return;
            }
            if (!takeVisibleResume(_nearbyResume)) {
                return;
            }
            if (awarePoll) {
                loadAwareStatus();
            }
            if (nfcPoll) {
                loadNfcStatus();
            }
        };
        if (typeof document !== "undefined") {
            document.addEventListener("visibilitychange", _nearbyVisibilityHandler);
        }
        await refreshAll();
        if (isUnmounted) {
            return;
        }
        await Promise.all([loadP2pStatus(), loadAwareStatus(), loadNfcStatus()]);
    });

    onBeforeUnmount(() => {
        isUnmounted = true;
        GlobalEmitter.off(EMITTER_EVENTS.IDENTITY_SWITCHED, onIdentitySwitched);
        nearbyLoadSeq += 1;
        capabilitiesLoadSeq += 1;
        scannerSeq += 1;
        isScannerDialogOpen.value = false;
        stopScanner();
        stopJoinPolling();
        stopAwarePolling();
        stopNfcPolling();
        // NFC emits only while this screen is open.
        if (nfcSharing.value) {
            window.api.post(apiPath("/locallink/nfc/share"), { payload: null }).catch(() => {});
        }
        if (nfcReading.value) {
            window.api.post(apiPath("/locallink/nfc/read/stop"), {}).catch(() => {});
        }
        if (permListener) {
            window.removeEventListener("meshchatx-android-permission", permListener);
        }
        if (_nearbyVisibilityHandler && typeof document !== "undefined") {
            document.removeEventListener("visibilitychange", _nearbyVisibilityHandler);
        }
    });

    return {
        asObject,
        finiteCount,
        stopStreamTracks,
        onIdentitySwitched,
        refreshAll,
        loadCapabilities,
        loadHotspotStatus,
        loadInterfaces,
        requestNearbyPermission,
        startHotspot,
        stopHotspot,
        rotateHotspot,
        renderWifiQr,
        copyValue,
        openScannerDialog,
        startScanner,
        detectQrLoop,
        onQrScanned,
        stopScanner,
        closeScannerDialog,
        confirmJoin,
        joinManual,
        joinNetwork,
        startJoinPolling,
        stopJoinPolling,
        leaveNetwork,
        loadP2pStatus,
        startP2p,
        stopP2p,
        loadAwareStatus,
        startAware,
        stopAware,
        startAwarePolling,
        stopAwarePolling,
        loadNfcStatus,
        startNfcShare,
        stopNfcShare,
        startNfcRead,
        stopNfcRead,
        startNfcPolling,
        stopNfcPolling,
        joinFromNfc,
        loading,
        capabilities,
        nearbyWifiGranted,
        requestingPermission,
        hotspotActive,
        hotspotSsid,
        hotspotPassphrase,
        startingHotspot,
        wifiQrDataUrl,
        joinSsid,
        joinPassphrase,
        joinStatus,
        joining,
        pendingJoin,
        isScannerDialogOpen,
        scannerError,
        scannerStream,
        autoInterfaceHint,
        androidBridge,
        cameraSupported,
        p2pActive,
        p2pSsid,
        p2pPassphrase,
        startingP2p,
        p2pQrDataUrl,
        awareMode,
        awareStatus,
        startingAware,
        nfcSharing,
        nfcReading,
        nfcLastPayload,
        scannerVideo,
        capabilityBadges,
        satelliteEnabled,
        canUseHotspot,
        canUseP2p,
        canUseAware,
        canUseNfc,
        awareActive,
        nfcSharePayload,
        nfcPayloadJoinable,
        joinConnected,
    };
}
