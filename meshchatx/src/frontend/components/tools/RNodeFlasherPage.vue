<!-- SPDX-License-Identifier: 0BSD -->

<template>
    <div class="flex flex-col flex-1 overflow-hidden min-w-0 bg-sem-canvas">
        <ToolsPageHeader
            icon="lightning-bolt"
            :title="$t('tools.rnode_flasher.title')"
            :description="$t('tools.rnode_flasher.description')"
            accent="purple"
        >
            <template #actions>
                <span
                    v-if="connectedTransportLabel"
                    class="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sem-success/15 text-sem-success"
                >
                    <MaterialDesignIcon icon-name="link-variant" class="size-3" />
                    {{ connectedTransportLabel }}
                </span>
                <button
                    class="p-2 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors flex items-center gap-2 text-sm font-medium"
                    @click="showAdvanced = !showAdvanced"
                >
                    <MaterialDesignIcon :icon-name="showAdvanced ? 'cog' : 'cog-outline'" class="size-5" />
                    <span class="hidden sm:inline">
                        {{ showAdvanced ? $t("tools.rnode_flasher.simple") : $t("tools.rnode_flasher.advanced") }}
                    </span>
                </button>
                <a
                    href="/rnode-flasher/index.html"
                    target="_blank"
                    class="p-2 text-sem-fg-muted hover:bg-sem-surface-muted rounded-lg transition-colors flex items-center gap-2 text-sm font-medium"
                    :title="$t('tools.rnode_flasher.open_original_tab')"
                >
                    <MaterialDesignIcon icon-name="open-in-new" class="size-5" />
                    <span class="hidden sm:inline">{{ $t("tools.rnode_flasher.original") }}</span>
                </a>
            </template>
        </ToolsPageHeader>

        <!-- content -->
        <div
            class="flex-1 min-h-0 min-w-0 overflow-y-auto p-3 sm:p-6 space-y-4 sm:space-y-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
        >
            <RNodeCapabilitiesBanner
                :capabilities="capabilities"
                :android-available="androidBridge.isAvailable()"
                @action="onCapabilitiesAction"
            />

            <RNodeDiagnosticsPanel :diagnostics="diagnostics" />

            <!-- setup card -->
            <div class="border border-sem-border bg-sem-surface rounded-lg overflow-hidden">
                <div class="grid grid-cols-1 md:grid-cols-2">
                    <div class="p-4 sm:p-6 border-b md:border-b-0 md:border-r border-sem-border">
                        <RNodeDeviceSelector
                            :step-number="1"
                            :connection-method="connectionMethod"
                            :wifi-host="wifiHost"
                            :selected-product="selectedProduct"
                            :selected-model="selectedModel"
                            :products="products"
                            :capabilities="capabilities"
                            :is-entering-dfu-mode="isEnteringDfuMode"
                            @update:connection-method="connectionMethod = $event"
                            @update:wifi-host="wifiHost = $event"
                            @update:selected-product="onSelectedProductChange"
                            @update:selected-model="selectedModel = $event"
                            @enter-dfu="enterDfuMode"
                        />
                    </div>
                    <div class="p-4 sm:p-6 bg-sem-surface-muted/50">
                        <RNodeFirmwareSelector
                            ref="firmwareSelector"
                            :step-number="2"
                            :firmware-file="firmwareFile"
                            @update:firmware-file="firmwareFile = $event"
                        />
                        <div class="mt-4">
                            <RNodeFlashAction
                                :can-flash="canFlash"
                                :is-flashing="isFlashing"
                                :flashing-progress="flashingProgress"
                                :flashing-status="flashingStatus"
                                :error-message="flashError"
                                @flash="flash"
                            />
                        </div>
                    </div>
                </div>
            </div>

            <!-- provision/finalize -->
            <div
                v-if="showAdvanced || isProvisioning || isSettingFirmwareHash"
                class="border border-sem-border bg-sem-surface rounded-lg p-4 sm:p-6 space-y-6"
            >
                <RNodeProvisionPanel
                    :provision-step-number="3"
                    :can-provision="!!selectedProduct && !!selectedModel"
                    :is-provisioning="isProvisioning"
                    :is-setting-firmware-hash="isSettingFirmwareHash"
                    @provision="provision"
                    @set-hash="setFirmwareHash"
                />

                <div v-if="showAdvanced" class="pt-6 border-t border-sem-border space-y-4">
                    <RNodeAdvancedTools :disabled-actions="disabledAdvancedActions" @action="onAdvancedAction" />
                    <RNodeDeviceDisplay :image="rnodeDisplayImage" @clear="rnodeDisplayImage = null" />
                </div>
            </div>

            <!-- config cards -->
            <div v-if="showAdvanced" class="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
                <RNodeBluetoothPanel @action="onBluetoothAction" />
                <RNodeTncPanel
                    v-model:frequency="configFrequency"
                    v-model:bandwidth="configBandwidth"
                    v-model:tx-power="configTxPower"
                    v-model:spreading-factor="configSpreadingFactor"
                    @action="onTncAction"
                />
            </div>

            <!-- help footer -->
            <div
                class="flex flex-col sm:flex-row items-center justify-between gap-3 p-4 border border-sem-border rounded-2xl bg-sem-surface-muted"
            >
                <div class="flex items-center gap-3 text-sm text-sem-fg-muted">
                    <MaterialDesignIcon icon-name="help-circle-outline" class="size-5" />
                    <span>{{ $t("tools.rnode_flasher.find_device_issue") }}</span>
                </div>
                <div class="flex items-center gap-4">
                    <a
                        target="_blank"
                        rel="noopener noreferrer"
                        href="https://github.com/liamcottle/rnode-flasher"
                        class="text-sem-accent hover:underline text-sm font-bold"
                        >RNode Flasher</a
                    >
                    <a
                        target="_blank"
                        rel="noopener noreferrer"
                        href="https://github.com/markqvist/RNode_Firmware"
                        class="text-sem-accent hover:underline text-sm font-bold"
                        >RNode Firmware</a
                    >
                </div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useTranslateUi } from "../../js/localeLoader.js";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";
import RNodeCapabilitiesBanner from "../rnode/RNodeCapabilitiesBanner.vue";
import RNodeDeviceSelector from "../rnode/RNodeDeviceSelector.vue";
import RNodeFirmwareSelector from "../rnode/RNodeFirmwareSelector.vue";
import RNodeFlashAction from "../rnode/RNodeFlashAction.vue";
import RNodeAdvancedTools from "../rnode/RNodeAdvancedTools.vue";
import RNodeBluetoothPanel from "../rnode/RNodeBluetoothPanel.vue";
import RNodeTncPanel from "../rnode/RNodeTncPanel.vue";
import RNodeProvisionPanel from "../rnode/RNodeProvisionPanel.vue";
import RNodeDeviceDisplay from "../rnode/RNodeDeviceDisplay.vue";
import RNodeDiagnosticsPanel from "../rnode/RNodeDiagnosticsPanel.vue";

import RNode from "../../js/rnode/RNode.js";
import ROM from "../../js/rnode/ROM.js";
import Nrf52DfuFlasher from "../../js/rnode/Nrf52DfuFlasher.js";
import RNodeUtils from "../../js/rnode/RNodeUtils.js";
import products from "../../js/rnode/products.js";
import {
    detectCapabilities,
    pickDefaultTransport,
    TRANSPORT_SERIAL,
    TRANSPORT_BLUETOOTH,
    TRANSPORT_WIFI,
} from "../../js/rnode/Capabilities.js";
import AndroidBridge from "../../js/rnode/AndroidBridge.js";
import SerialTransport from "../../js/rnode/transports/SerialTransport.js";
import BluetoothTransport from "../../js/rnode/transports/BluetoothTransport.js";
import WifiTransport from "../../js/rnode/transports/WifiTransport.js";
import { diagnose } from "../../js/rnode/Diagnostics.js";

import ToastUtils from "../../js/ToastUtils.js";
import DialogUtils from "../../js/DialogUtils.js";
import ToolsPageHeader from "./ToolsPageHeader.vue";
import { rnodeIntegrityKeyForSrc } from "../../js/rnode/rnodeIntegrityKey.js";

defineOptions({ name: "RNodeFlasherPage" });

const t = useTranslateUi();

const capabilities = ref(detectCapabilities());
const androidBridge = new AndroidBridge();
const connectionMethod = ref(TRANSPORT_SERIAL);
const wifiHost = ref("");
const selectedProduct = ref(null);
const selectedModel = ref(null);
const firmwareFile = ref(null);
const isFlashing = ref(false);
const flashingProgress = ref(0);
const flashingStatus = ref("");
const flashError = ref(null);
const isProvisioning = ref(false);
const isSettingFirmwareHash = ref(false);
const isEnteringDfuMode = ref(false);
const rnodeDisplayImage = ref(null);
const showAdvanced = ref(false);
const diagnostics = ref(null);
const connectedTransportLabel = ref(null);
const configFrequency = ref(917375000);
const configBandwidth = ref(250000);
const configTxPower = ref(22);
const configSpreadingFactor = ref(11);
const configCodingRate = ref(5);

const firmwareSelector = ref(null);

let _onAndroidPermission = null;
let _vendorLoadPromise = null;
let _rnodeIntegrity = null;

const canFlash = computed(() => {
    if (connectionMethod.value === TRANSPORT_WIFI) {
        return Boolean(wifiHost.value && firmwareFile.value);
    }
    if (connectionMethod.value === TRANSPORT_BLUETOOTH) {
        return false;
    }
    return Boolean(selectedProduct.value && selectedModel.value && firmwareFile.value);
});

const disabledAdvancedActions = computed(() => {
    if (connectionMethod.value === TRANSPORT_WIFI) {
        return ["detect", "diagnose", "reboot", "read-display", "dump-eeprom", "wipe-eeprom"];
    }
    return [];
});

onMounted(() => {
    _onAndroidPermission = (event) => {
        const detail = event?.detail;
        if (!detail) {
            return;
        }
        refreshCapabilities();
        if (detail.group === "bluetooth") {
            if (detail.granted) {
                ToastUtils.success(t("tools.rnode_flasher.support.actions.bluetooth_granted"));
            } else {
                ToastUtils.warning(t("tools.rnode_flasher.support.actions.bluetooth_denied"));
            }
        }
    };
    window.addEventListener("meshchatx-android-permission", _onAndroidPermission);
    if (androidBridge.hasNativeRNodeFlasher()) {
        androidBridge.openRNodeFlasher();
        ToastUtils.info(t("tools.rnode_flasher.support.actions.opened_native"));
    }
    refreshCapabilities();
    connectionMethod.value = pickDefaultTransport(capabilities.value);
    loadVendorLibraries();
});

onBeforeUnmount(() => {
    if (_onAndroidPermission) {
        window.removeEventListener("meshchatx-android-permission", _onAndroidPermission);
    }
});

function refreshCapabilities() {
    capabilities.value = detectCapabilities();
}

function onSelectedProductChange(product) {
    selectedProduct.value = product;
    selectedModel.value = null;
}

async function onCapabilitiesAction(action) {
    if (action === "load-polyfill") {
        // The web-serial polyfill is not shipped. the flasher needs
        // native WebSerial or the Android bridge.
        ToastUtils.error(t("tools.rnode_flasher.support.actions.polyfill_loading"));
        return;
    }
    if (action === "open-native-flasher" || action === "request-usb") {
        if (androidBridge.openRNodeFlasher()) {
            ToastUtils.info(t("tools.rnode_flasher.support.actions.opened_native"));
        } else {
            ToastUtils.warning(t("tools.rnode_flasher.support.actions.open_native_failed"));
        }
        return;
    }
    if (action === "request-bluetooth") {
        const status = await androidBridge.requestPermission(AndroidBridge.PERM_BLUETOOTH);
        if (status === "granted") {
            ToastUtils.success(t("tools.rnode_flasher.support.actions.bluetooth_already_granted"));
        } else if (status === "settings") {
            ToastUtils.info(t("tools.rnode_flasher.support.actions.bluetooth_open_settings"));
        } else if (status === "requested") {
            ToastUtils.info(t("tools.rnode_flasher.support.actions.bluetooth_requested"));
        } else {
            ToastUtils.warning(t("tools.rnode_flasher.support.actions.bluetooth_unsupported"));
        }
        refreshCapabilities();
        return;
    }
    if (action === "open-bluetooth-settings") {
        if (androidBridge.openBluetoothSettings()) {
            ToastUtils.info(t("tools.rnode_flasher.support.actions.bluetooth_open_settings"));
        } else {
            ToastUtils.warning(t("tools.rnode_flasher.support.actions.bluetooth_settings_unavailable"));
        }
        return;
    }
    if (action === "recheck-capabilities") {
        refreshCapabilities();
        const bt = capabilities.value?.transports?.bluetooth;
        if (bt?.available) {
            ToastUtils.success(t("tools.rnode_flasher.support.actions.bluetooth_now_available"));
        } else {
            ToastUtils.info(t("tools.rnode_flasher.support.actions.bluetooth_still_unavailable"));
        }
        return;
    }
    if (action === "probe-bluetooth") {
        await probeWebBluetooth();
    }
}

async function probeWebBluetooth() {
    refreshCapabilities();
    if (typeof window !== "undefined" && window.isSecureContext === false) {
        ToastUtils.error(t("tools.rnode_flasher.support.bluetooth.insecure_context"));
        return;
    }
    if (!navigator?.bluetooth) {
        const reason = capabilities.value?.transports?.bluetooth?.reason;
        if (reason === "brave_flag_disabled") {
            ToastUtils.warning(t("tools.rnode_flasher.support.bluetooth.brave_enable_flag"));
        } else {
            ToastUtils.warning(t("tools.rnode_flasher.support.bluetooth.browser_unsupported"));
        }
        return;
    }
    // requestDevice() is the browser permission / chooser UI. There is no
    // separate ambient "allow bluetooth" prompt like microphone.
    try {
        await BluetoothTransport.request();
        connectionMethod.value = TRANSPORT_BLUETOOTH;
        refreshCapabilities();
        ToastUtils.success(t("tools.rnode_flasher.support.actions.bluetooth_probe_ok"));
    } catch (e) {
        if (e?.code === "NO_DEVICE_SELECTED") {
            ToastUtils.info(t("tools.rnode_flasher.support.actions.bluetooth_probe_cancelled"));
            return;
        }
        ToastUtils.error(
            t("tools.rnode_flasher.support.actions.bluetooth_probe_failed", {
                error: e?.message || String(e),
            })
        );
    }
}

async function loadVendorLibraries(force = false) {
    if (_vendorLoadPromise && !force) {
        return _vendorLoadPromise;
    }
    const load = _loadVendorLibrariesInner(force);
    _vendorLoadPromise = load.finally(() => {
        _vendorLoadPromise = null;
    });
    return _vendorLoadPromise;
}

async function _loadVendorLibrariesInner(force = false) {
    if (!force && window.zip && window.CryptoJS && window.ESPLoader) return;
    if (!crypto.subtle) {
        // SRI verification requires a secure context (HTTPS or
        // localhost). Surface it once instead of failing silently.
        ToastUtils.error(t("tools.rnode_flasher.support.actions.polyfill_loading"));
        refreshCapabilities();
        return;
    }
    const libs = [
        "/rnode-flasher/js/zip.min.js",
        "/rnode-flasher/js/crypto-js@3.9.1-1/core.js",
        "/rnode-flasher/js/crypto-js@3.9.1-1/md5.js",
    ];
    for (const lib of libs) {
        try {
            await _loadScript(lib);
        } catch (e) {
            // Verified loads fail loudly: an SRI mismatch or fetch
            // failure is a tamper signal, not noise.
            console.error(`RNode: vendor script ${lib} failed verification/load:`, e);
        }
    }
    try {
        const esptoolPath = "/rnode-flasher/js/esptool-js@0.4.5/bundle.js";
        const esptool = await _loadModule(esptoolPath);
        window.ESPLoader = esptool.ESPLoader;
        window.Transport = esptool.Transport;
    } catch (e) {
        console.error("Failed to load ES module vendor libraries:", e);
    }
    refreshCapabilities();
}

async function _fetchVerified(src) {
    // Fetch and verify SRI before use.
    const integrity = _rnodeIntegrity || (await _loadRnodeIntegrity());
    const filename = rnodeIntegrityKeyForSrc(src, integrity);
    const expectedHash = integrity?.[filename];

    if (!expectedHash) {
        throw new Error(`RNode: SRI hash missing for ${filename || src}. Refusing to load untrusted code.`);
    }

    const res = await fetch(src);
    if (!res.ok) {
        throw new Error(`RNode: failed to fetch ${src} (${res.status})`);
    }
    const buf = await res.arrayBuffer();
    const hash = await crypto.subtle.digest("SHA-384", buf);
    const actualHash = "sha384-" + btoa(String.fromCharCode(...new Uint8Array(hash)));
    if (actualHash !== expectedHash) {
        throw new Error(`RNode: SRI hash mismatch for ${filename}. Possible tampering detected.`);
    }
    return buf;
}

async function _loadModule(src) {
    // Vite dev refuses dynamic import() of /public URLs, so import the
    // SRI-verified bytes through a blob URL, which works in dev and
    // production builds alike and keeps integrity verification.
    const buf = await _fetchVerified(src);
    const blob = new Blob([buf], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    try {
        return await import(/* @vite-ignore */ blobUrl);
    } finally {
        URL.revokeObjectURL(blobUrl);
    }
}

async function _loadScript(src) {
    const buf = await _fetchVerified(src);

    // Inject verified content as blob
    const blob = new Blob([buf], { type: "application/javascript" });
    const blobUrl = URL.createObjectURL(blob);
    return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = blobUrl;
        script.onload = () => {
            URL.revokeObjectURL(blobUrl);
            resolve();
        };
        script.onerror = () => {
            URL.revokeObjectURL(blobUrl);
            reject(new Error(`Failed to load ${src}`));
        };
        document.head.appendChild(script);
    });
}

async function _loadRnodeIntegrity() {
    if (_rnodeIntegrity) return _rnodeIntegrity;
    try {
        const res = await fetch("/rnode-flasher/js/integrity.json");
        if (!res.ok) throw new Error("Failed to load integrity.json");
        const data = await res.json();
        _rnodeIntegrity = data.files || {};
        return _rnodeIntegrity;
    } catch (e) {
        console.error("RNode: Failed to load integrity hashes:", e);
        throw e;
    }
}

function _requireWebSerialOrReopenNative() {
    if (typeof navigator !== "undefined" && navigator.serial) {
        return;
    }
    if (androidBridge.hasNativeRNodeFlasher()) {
        androidBridge.openRNodeFlasher();
        const err = new Error(t("tools.rnode_flasher.errors.use_native_flasher"));
        err.code = "ANDROID_NATIVE_FLASHER_REQUIRED";
        throw err;
    }
}

async function _openTransport() {
    if (connectionMethod.value === TRANSPORT_SERIAL) {
        _requireWebSerialOrReopenNative();
        const transport = await SerialTransport.request();
        await transport.open({ baudRate: 115200 });
        connectedTransportLabel.value = transport.description();
        return transport;
    }
    if (connectionMethod.value === TRANSPORT_BLUETOOTH) {
        if (androidBridge.isAvailable()) {
            const ok = androidBridge.hasPermission(AndroidBridge.PERM_BLUETOOTH);
            if (!ok) {
                await androidBridge.requestPermission(AndroidBridge.PERM_BLUETOOTH);
            }
        }
        const transport = await BluetoothTransport.request();
        await transport.open();
        connectedTransportLabel.value = transport.description();
        return transport;
    }
    const transport = new WifiTransport(wifiHost.value);
    await transport.open();
    connectedTransportLabel.value = transport.description();
    return transport;
}

async function _openRNode() {
    const transport = await _openTransport();
    const rnode = new RNode(transport);
    return { rnode, transport };
}

async function _withRNode(callback) {
    let session = null;
    try {
        session = await _openRNode();
        const isRNode = await session.rnode.detect();
        if (!isRNode) {
            await session.rnode.close();
            flashError.value = t("tools.rnode_flasher.errors.not_an_rnode");
            ToastUtils.error(flashError.value);
            return null;
        }
        const result = await callback(session.rnode);
        await session.rnode.close();
        return result;
    } catch (e) {
        if (session?.rnode) {
            await session.rnode.close().catch(() => {});
        }
        throw e;
    } finally {
        connectedTransportLabel.value = null;
    }
}

async function detect() {
    try {
        await _withRNode(async (rnode) => {
            const ver = await rnode.getFirmwareVersion();
            ToastUtils.success(t("tools.rnode_flasher.alerts.rnode_detected", { version: ver }));
        });
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_detect_with_reason", { error: e.message || e }));
    }
}

async function runDiagnostics() {
    try {
        const expectedProductId = selectedProduct.value?.id;
        const expectedModelId = selectedModel.value?.mapped_id ?? selectedModel.value?.id;
        const result = await _withRNode(async (rnode) => {
            return diagnose(rnode, { expectedProductId, expectedModelId });
        });
        if (result) {
            diagnostics.value = result;
            if (result.issues.length === 0) {
                ToastUtils.success(t("tools.rnode_flasher.alerts.diagnostics_healthy"));
            } else {
                ToastUtils.warning(t("tools.rnode_flasher.alerts.diagnostics_issues", { count: result.issues.length }));
            }
        }
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_diagnostics", { error: e.message || e }));
    }
}

async function reboot() {
    try {
        await _withRNode(async (rnode) => {
            await rnode.reset();
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.rebooting"));
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_reboot", { error: e.message || e }));
    }
}

async function readDisplay() {
    try {
        const buffer = await _withRNode(async (rnode) => {
            return rnode.readDisplay();
        });
        if (buffer) {
            rnodeDisplayImage.value = _displayBufferToPng(buffer);
        }
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_read_display", { error: e.message || e }));
    }
}

async function dumpEeprom() {
    try {
        const eeprom = await _withRNode(async (rnode) => rnode.getRom());
        if (eeprom) {
            console.log(RNodeUtils.bytesToHex(eeprom));
            ToastUtils.success(t("tools.rnode_flasher.alerts.eeprom_dumped"));
        }
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_dump_eeprom", { error: e.message || e }));
    }
}

async function wipeEeprom() {
    if (!(await DialogUtils.confirm(t("tools.rnode_flasher.alerts.eeprom_wipe_confirm")))) {
        return;
    }
    try {
        await _withRNode(async (rnode) => {
            await rnode.wipeRom();
            await rnode.reset();
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.eeprom_wiped"));
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_wipe_eeprom", { error: e.message || e }));
    }
}

function onAdvancedAction(action) {
    const map = {
        detect: detect,
        diagnose: runDiagnostics,
        reboot: reboot,
        "read-display": readDisplay,
        "dump-eeprom": dumpEeprom,
        "wipe-eeprom": wipeEeprom,
    };
    map[action]?.();
}

function onBluetoothAction(action) {
    const map = {
        "enable-bluetooth": enableBluetooth,
        "disable-bluetooth": disableBluetooth,
        "pair-bluetooth": startBluetoothPairing,
    };
    map[action]?.();
}

function onTncAction(action) {
    if (action === "enable-tnc") enableTncMode();
    if (action === "disable-tnc") disableTncMode();
}

async function enterDfuMode() {
    isEnteringDfuMode.value = true;
    flashError.value = null;
    try {
        _requireWebSerialOrReopenNative();
        const transport = await SerialTransport.request();
        const flasher = new Nrf52DfuFlasher(transport.port);
        await flasher.enterDfuMode();
        ToastUtils.success(t("tools.rnode_flasher.alerts.dfu_ready"));
    } catch (e) {
        flashError.value = t("tools.rnode_flasher.errors.failed_dfu", { error: e.message || e });
        ToastUtils.error(flashError.value);
    } finally {
        isEnteringDfuMode.value = false;
    }
}

async function flash() {
    flashError.value = null;
    if (!firmwareFile.value) {
        flashError.value = t("tools.rnode_flasher.errors.select_firmware_first");
        ToastUtils.error(flashError.value);
        return;
    }
    if (connectionMethod.value === TRANSPORT_WIFI) {
        await _flashWifi();
        return;
    }
    if (connectionMethod.value === TRANSPORT_BLUETOOTH) {
        flashError.value = t("tools.rnode_flasher.errors.bluetooth_flash_unsupported");
        ToastUtils.error(flashError.value);
        return;
    }
    switch (selectedProduct.value?.platform) {
        case ROM.PLATFORM_ESP32:
            await _flashEsp32();
            break;
        case ROM.PLATFORM_NRF52:
            await _flashNrf52();
            break;
        default:
            ToastUtils.error(t("tools.rnode_flasher.errors.select_product_first"));
    }
}

async function _flashWifi() {
    if (!WifiTransport.isValidHost(wifiHost.value)) {
        flashError.value = t("tools.rnode_flasher.errors.invalid_host");
        ToastUtils.error(flashError.value);
        return;
    }
    isFlashing.value = true;
    flashingProgress.value = 0;
    flashingStatus.value = t("tools.rnode_flasher.preparing_firmware");
    try {
        const flashConfig = selectedModel.value?.flash_config ?? selectedProduct.value?.flash_config;
        const blobReader = new window.zip.BlobReader(firmwareFile.value);
        const zipReader = new window.zip.ZipReader(blobReader);
        const zipEntries = await zipReader.getEntries();

        let mainBinFilename = flashConfig?.flash_files?.["0x10000"];
        if (!mainBinFilename) {
            const binEntry = zipEntries.find(
                (e) =>
                    e.filename.endsWith(".bin") &&
                    !e.filename.includes("bootloader") &&
                    !e.filename.includes("partitions")
            );
            if (binEntry) mainBinFilename = binEntry.filename;
        }
        if (!mainBinFilename) {
            throw new Error(t("tools.rnode_flasher.errors.no_main_bin"));
        }
        const entry = zipEntries.find((e) => e.filename === mainBinFilename);
        if (!entry) {
            throw new Error(t("tools.rnode_flasher.errors.failed_extract", { file: mainBinFilename }));
        }
        const binBlob = await entry.getData(new window.zip.BlobWriter());

        const transport = new WifiTransport(wifiHost.value);
        await transport.upload(binBlob, (percentage) => {
            flashingProgress.value = percentage;
            flashingStatus.value = t("tools.rnode_flasher.uploading", { percentage });
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.flash_success"));
    } catch (e) {
        flashError.value = t("tools.rnode_flasher.errors.failed_ota", { error: e.message || e });
        ToastUtils.error(flashError.value);
    } finally {
        isFlashing.value = false;
        flashingStatus.value = "";
    }
}

async function _flashNrf52() {
    isFlashing.value = true;
    flashingProgress.value = 0;
    flashingStatus.value = t("tools.rnode_flasher.connecting_device");
    let transport = null;
    try {
        _requireWebSerialOrReopenNative();
        transport = await SerialTransport.request();
        const flasher = new Nrf52DfuFlasher(transport.port);
        await flasher.flash(firmwareFile.value, (percentage, message) => {
            flashingProgress.value = percentage;
            flashingStatus.value = message || t("tools.rnode_flasher.flashing", { percentage });
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.flash_success"));
    } catch (e) {
        flashError.value = t("tools.rnode_flasher.errors.failed_flash", { error: e.message || e });
        ToastUtils.error(flashError.value);
    } finally {
        isFlashing.value = false;
        flashingStatus.value = "";
        if (transport) await transport.close().catch(() => {});
    }
}

async function _flashEsp32() {
    if (!window.ESPLoader) {
        flashError.value = t("tools.rnode_flasher.errors.esptool_not_loaded");
        ToastUtils.error(flashError.value);
        return;
    }
    const flashConfig = selectedModel.value?.flash_config ?? selectedProduct.value?.flash_config;
    if (!flashConfig) {
        flashError.value = t("tools.rnode_flasher.errors.no_flash_config");
        ToastUtils.error(flashError.value);
        return;
    }
    isFlashing.value = true;
    flashingProgress.value = 0;
    flashingStatus.value = t("tools.rnode_flasher.connecting_device");
    let transport = null;
    try {
        _requireWebSerialOrReopenNative();
        transport = await SerialTransport.request();

        const blobReader = new window.zip.BlobReader(firmwareFile.value);
        const zipReader = new window.zip.ZipReader(blobReader);
        const zipEntries = await zipReader.getEntries();

        const filesToFlash = [];
        for (const [address, filename] of Object.entries(flashConfig.flash_files)) {
            const entry = zipEntries.find((e) => e.filename === filename);
            if (!entry) {
                throw new Error(t("tools.rnode_flasher.errors.failed_extract", { file: filename }));
            }
            const blob = await entry.getData(new window.zip.BlobWriter());
            filesToFlash.push({
                address: parseInt(address),
                data: await _readAsBinaryString(blob),
            });
        }

        const espTransport = new window.Transport(transport.port, true);
        const esploader = new window.ESPLoader({
            transport: espTransport,
            baudrate: 921600,
            terminal: { writeLine: console.log, write: console.log, clean: () => {} },
        });

        await esploader.main();
        await esploader.writeFlash({
            fileArray: filesToFlash,
            flashSize: flashConfig.flash_size,
            flashMode: "DIO",
            flashFreq: "80MHz",
            calculateMD5Hash: (img) => window.CryptoJS.MD5(window.CryptoJS.enc.Latin1.parse(img)),
            reportProgress: (idx, written, total) => {
                flashingProgress.value = Math.floor((written / total) * 100);
                flashingStatus.value = t("tools.rnode_flasher.flashing_file_progress", {
                    current: idx + 1,
                    total: filesToFlash.length,
                    percentage: flashingProgress.value,
                });
            },
        });

        await espTransport.setDTR(false);
        await new Promise((r) => setTimeout(r, 100));
        await espTransport.setDTR(true);

        ToastUtils.success(t("tools.rnode_flasher.alerts.flash_success"));
    } catch (e) {
        flashError.value = t("tools.rnode_flasher.errors.failed_flash", { error: e.message || e });
        ToastUtils.error(flashError.value);
    } finally {
        isFlashing.value = false;
        flashingStatus.value = "";
        if (transport) await transport.close().catch(() => {});
    }
}

async function provision() {
    try {
        isProvisioning.value = true;
        await _withRNode(async (rnode) => {
            const rom = await rnode.getRomAsObject();
            if (rom.parse()) {
                ToastUtils.error(t("tools.rnode_flasher.errors.provisioned_already"));
                return;
            }
            if (!selectedProduct.value || !selectedModel.value) {
                ToastUtils.error(t("tools.rnode_flasher.errors.select_product_first"));
                return;
            }
            const product = selectedProduct.value.id;
            const model = selectedModel.value.mapped_id ?? selectedModel.value.id;
            const hwRev = 0x1;
            const serial = 1;
            const now = Math.floor(Date.now() / 1000);
            const sBytes = RNodeUtils.packUInt32BE(serial);
            const tBytes = RNodeUtils.packUInt32BE(now);
            const checksum = RNodeUtils.md5([product, model, hwRev, ...sBytes, ...tBytes]);

            await rnode.writeRom(ROM.ADDR_PRODUCT, product);
            await rnode.writeRom(ROM.ADDR_MODEL, model);
            await rnode.writeRom(ROM.ADDR_HW_REV, hwRev);
            for (let i = 0; i < 4; i++) {
                await rnode.writeRom(ROM.ADDR_SERIAL + i, sBytes[i]);
                await rnode.writeRom(ROM.ADDR_MADE + i, tBytes[i]);
            }
            for (let i = 0; i < 16; i++) await rnode.writeRom(ROM.ADDR_CHKSUM + i, checksum[i]);
            for (let i = 0; i < 128; i++) await rnode.writeRom(ROM.ADDR_SIGNATURE + i, 0x00);
            await rnode.writeRom(ROM.ADDR_INFO_LOCK, ROM.INFO_LOCK_BYTE);

            await RNodeUtils.sleepMillis(5000);
            await rnode.reset();
            ToastUtils.success(t("tools.rnode_flasher.alerts.provision_success"));
        });
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_provision", { error: e.message || e }));
    } finally {
        isProvisioning.value = false;
    }
}

async function setFirmwareHash() {
    try {
        isSettingFirmwareHash.value = true;
        await _withRNode(async (rnode) => {
            const rom = await rnode.getRomAsObject();
            if (!rom.parse()) {
                ToastUtils.error(t("tools.rnode_flasher.errors.not_provisioned"));
                return;
            }
            const hash = await rnode.getFirmwareHash();
            await rnode.setFirmwareHash(hash);
            await RNodeUtils.sleepMillis(5000);
            await rnode.reset().catch(() => {});
            ToastUtils.success(t("tools.rnode_flasher.alerts.hash_success"));
        });
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_set_hash", { error: e.message || e }));
    } finally {
        isSettingFirmwareHash.value = false;
    }
}

async function enableTncMode() {
    try {
        await _withRNode(async (rnode) => {
            await rnode.setFrequency(configFrequency.value);
            await rnode.setBandwidth(configBandwidth.value);
            await rnode.setTxPower(configTxPower.value);
            await rnode.setSpreadingFactor(configSpreadingFactor.value);
            await rnode.setCodingRate(configCodingRate.value);
            await rnode.setRadioStateOn();
            await RNodeUtils.sleepMillis(500);
            await rnode.saveConfig();
            await rnode.saveConfig();
            await RNodeUtils.sleepMillis(5000);
            await rnode.reset();
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.tnc_enabled"));
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_enable_tnc", { error: e.message || e }));
    }
}

async function disableTncMode() {
    try {
        await _withRNode(async (rnode) => {
            await rnode.deleteConfig();
            await RNodeUtils.sleepMillis(5000);
            await rnode.reset();
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.tnc_disabled"));
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_disable_tnc", { error: e.message || e }));
    }
}

async function enableBluetooth() {
    try {
        await _withRNode(async (rnode) => {
            await rnode.enableBluetooth();
            await RNodeUtils.sleepMillis(1000);
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.bluetooth_enabled"));
    } catch (e) {
        ToastUtils.error(
            t("tools.rnode_flasher.errors.failed_enable_bluetooth", {
                error: e.message || e,
            })
        );
    }
}

async function disableBluetooth() {
    try {
        await _withRNode(async (rnode) => {
            await rnode.disableBluetooth();
            await RNodeUtils.sleepMillis(1000);
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.bluetooth_disabled"));
    } catch (e) {
        ToastUtils.error(
            t("tools.rnode_flasher.errors.failed_disable_bluetooth", {
                error: e.message || e,
            })
        );
    }
}

async function startBluetoothPairing() {
    try {
        await _withRNode(async (rnode) => {
            await rnode.startBluetoothPairing((pin) => {
                ToastUtils.success(t("tools.rnode_flasher.alerts.bluetooth_pairing_pin", { pin }));
            });
        });
        ToastUtils.success(t("tools.rnode_flasher.alerts.bluetooth_pairing_started"));
    } catch (e) {
        ToastUtils.error(t("tools.rnode_flasher.errors.failed_start_pairing", { error: e.message || e }));
    }
}

async function _readAsBinaryString(blob) {
    return new Promise((resolve) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.readAsBinaryString(blob);
    });
}

function _displayBufferToPng(displayBuffer) {
    const displayArea = displayBuffer.slice(0, 512);
    const statArea = displayBuffer.slice(512, 1024);
    const displayCanvas = _frameBufferToCanvas(displayArea, 64, 64, "#000000", "#FFFFFF");
    const statCanvas = _frameBufferToCanvas(statArea, 64, 64, "#000000", "#FFFFFF");

    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(displayCanvas, 0, 0);
    ctx.drawImage(statCanvas, 64, 0);

    const scaledCanvas = document.createElement("canvas");
    scaledCanvas.width = 512;
    scaledCanvas.height = 256;
    const sCtx = scaledCanvas.getContext("2d");
    sCtx.imageSmoothingEnabled = false;
    sCtx.drawImage(canvas, 0, 0, 512, 256);

    return scaledCanvas.toDataURL("image/png");
}

function _frameBufferToCanvas(fb, w, h, bg, fg) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = Math.floor((y * w + x) / 8);
            const bit = (fb[idx] >> (7 - (x % 8))) & 1;
            if (bit) ctx.fillRect(x, y, 1, 1);
        }
    }
    return c;
}

defineExpose({
    showAdvanced,
    connectionMethod,
    products,
});
</script>
