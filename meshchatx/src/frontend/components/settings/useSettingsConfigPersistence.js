// SPDX-License-Identifier: 0BSD

import { reactive } from "vue";
import ToastUtils from "../../js/ToastUtils";
import { apiPath, STORAGE_KEYS } from "../../js/constants";
import {
    sanitizeColorConfigFields as normalizeConfigColors,
    fetchMergedConfig,
    patchServerConfig,
    publishPatchedConfig,
} from "../../js/settings/settingsConfigService";
import { syncIncomingDeliveryFieldsFromBytes } from "../../js/settings/incomingDeliveryLimit";
import { bytesToMb } from "../../js/settings/settingsByteFormat.js";
import { getKeyboardShortcuts } from "../../js/settings/settingsPageFormat.js";

export function useSettingsConfigPersistence(options = {}) {
    const {
        replaceConfigState,
        t,
        config,
        serverSecurity,
        exposureAckFirewall,
        exposureAckVpn,
        lxmfIncomingDeliveryPreset,
        lxmfIncomingDeliveryCustomAmount,
        lxmfIncomingDeliveryCustomUnit,
        lxmfPropagationTransferLimitInputMb,
        lxmfPropagationSyncLimitInputMb,
        lastRememberedInboundStampCost,
        mapOverlayLimitFields,
    } = options;

    const saveTimeouts = reactive({});
    let configLoadSeq = 0;

    function invalidateConfigLoads() {
        configLoadSeq += 1;
    }

    function onLiveTransportModeChange(value) {
        const mode = ["auto", "websocket", "webtransport"].includes(value) ? value : "auto";
        config.live_transport_mode = mode;
        updateConfig({ live_transport_mode: mode }, "live_transport_mode");
    }

    function onWebtransportSidecarChange(value) {
        const enabled = value === true;
        config.webtransport_sidecar_enabled = enabled;
        updateConfig({ webtransport_sidecar_enabled: enabled }, "webtransport_sidecar_enabled");
    }

    function onConfigEvent(json) {
        if (json.config) {
            const merged = { ...config, ...json.config };
            // Keep fields whose debounced save is still pending so an
            // in-flight edit is not reverted mid-debounce.
            for (const key of pendingConfigSaveKeys()) {
                if (config && key in config) {
                    merged[key] = config[key];
                }
            }
            replaceConfigState(merged);
            sanitizeColorConfigFields();
            syncLxmfTransferLimitInputs();
        }
    }

    async function getConfig() {
        const seq = ++configLoadSeq;
        const identityHash = typeof config?.identity_hash === "string" ? config.identity_hash : "";
        try {
            const merged = await fetchMergedConfig(window.api, config);
            if (seq !== configLoadSeq) {
                return;
            }
            const currentIdentity = typeof config?.identity_hash === "string" ? config.identity_hash : "";
            if (identityHash && currentIdentity && identityHash !== currentIdentity) {
                return;
            }
            if (merged) {
                replaceConfigState(configPreservingPendingSaves(merged));
                normalizeConfigColors(config);
                syncLxmfTransferLimitInputs();
                const inbound = Number(config.lxmf_inbound_stamp_cost);
                if (inbound > 0) {
                    lastRememberedInboundStampCost.value = Math.min(254, inbound);
                }
            }
            getKeyboardShortcuts();
        } catch (e) {
            console.log(e);
        }
    }

    function loadExposureAcknowledgements() {
        try {
            exposureAckFirewall.value = localStorage.getItem(STORAGE_KEYS.EXPOSURE_ACK_FIREWALL) === "1";
            exposureAckVpn.value = localStorage.getItem(STORAGE_KEYS.EXPOSURE_ACK_VPN) === "1";
        } catch {
            exposureAckFirewall.value = false;
            exposureAckVpn.value = false;
        }
    }

    function persistExposureAcknowledgements() {
        try {
            localStorage.setItem(STORAGE_KEYS.EXPOSURE_ACK_FIREWALL, exposureAckFirewall.value ? "1" : "0");
            localStorage.setItem(STORAGE_KEYS.EXPOSURE_ACK_VPN, exposureAckVpn.value ? "1" : "0");
        } catch {
            // ignore storage failures
        }
    }

    async function getServerSecurity() {
        try {
            const response = await window.api.get(apiPath("/server/security"));
            Object.assign(serverSecurity, response.data);
        } catch (e) {
            console.log(e);
        }
    }

    async function onPrivacyModeChange(value) {
        await updateConfig({ privacy_mode_enabled: value }, "privacy_mode_enabled");
    }

    async function onMultiSessionWarningChange(value) {
        await updateConfig({ multi_session_warning_enabled: value }, "multi_session_warning_enabled");
    }

    function onWebUiAllowlistChange() {
        queueConfigSave(
            "webUiAllowlist",
            async () => {
                try {
                    const response = await window.api.patch(apiPath("/server/security"), {
                        web_ui_ip_allowlist: serverSecurity.web_ui_ip_allowlist,
                    });
                    Object.assign(serverSecurity, response.data);
                    ToastUtils.success(t("app.setting_auto_saved", { label: t("app.web_ui_ip_allowlist") }));
                } catch (e) {
                    ToastUtils.error(t("common.save_failed"));
                    console.log(e);
                }
            },
            800,
            []
        );
    }

    function queueConfigSave(key, run, delay, configKeys = null) {
        cancelConfigSave(key);
        const entry = { timer: null, run, configKeys: configKeys || [key] };
        entry.timer = setTimeout(() => {
            if (saveTimeouts[key] === entry) {
                saveTimeouts[key] = null;
            }
            run();
        }, delay);
        saveTimeouts[key] = entry;
    }

    function cancelConfigSave(key) {
        const entry = saveTimeouts[key];
        if (entry) {
            clearTimeout(entry.timer);
            saveTimeouts[key] = null;
        }
    }

    function cancelPendingConfigSaves() {
        for (const key of Object.keys(saveTimeouts)) {
            cancelConfigSave(key);
        }
    }

    function flushPendingConfigSaves() {
        for (const key of Object.keys(saveTimeouts)) {
            const entry = saveTimeouts[key];
            if (!entry) {
                continue;
            }
            clearTimeout(entry.timer);
            saveTimeouts[key] = null;
            // Fire the pending save now instead of silently dropping
            // the last edits made before leaving the page.
            Promise.resolve()
                .then(() => entry.run())
                .catch((e) => console.log(e));
        }
    }

    function pendingConfigSaveKeys() {
        const keys = new Set();
        for (const entry of Object.values(saveTimeouts)) {
            if (!entry) {
                continue;
            }
            for (const k of entry.configKeys || []) {
                keys.add(k);
            }
        }
        return keys;
    }

    function configPreservingPendingSaves(next) {
        if (!next || typeof next !== "object") {
            return next;
        }
        const pending = pendingConfigSaveKeys();
        if (pending.size === 0) {
            return next;
        }
        const merged = { ...next };
        for (const key of pending) {
            if (config && key in config) {
                merged[key] = config[key];
            }
        }
        return merged;
    }

    async function onLimitedBandwidthEnabledChange(value) {
        config.limited_bandwidth_enabled = value === true;
        await updateConfig({ limited_bandwidth_enabled: config.limited_bandwidth_enabled }, "limited_bandwidth");
    }

    async function updateConfig(configPatch, label = null) {
        try {
            const newConfig = await patchServerConfig(configPatch, window.api);
            publishPatchedConfig(newConfig);
            replaceConfigState(configPreservingPendingSaves(newConfig));
            normalizeConfigColors(config);
            syncLxmfTransferLimitInputs();
            if (label) {
                ToastUtils.success(t("app.setting_auto_saved", { label: t(`app.${label}`) }));
            }
        } catch (e) {
            const detail = e?.response?.data?.error || e?.response?.data?.message;
            ToastUtils.error(detail || t("common.save_failed"));
            console.log(e);
            try {
                const fresh = await fetchMergedConfig(window.api, config);
                if (fresh) {
                    for (const key of Object.keys(configPatch)) {
                        if (key in fresh) {
                            config[key] = fresh[key];
                        }
                    }
                }
            } catch {
                // keep local state if the resync fetch also fails
            }
        }
    }

    async function onMapOverlayLimitChange(key) {
        const field = mapOverlayLimitFields.value.find((f) => f.key === key);
        let value = Number(config[key]);
        if (!Number.isFinite(value)) {
            return;
        }
        if (field) {
            value = Math.max(field.min, Math.min(field.max, Math.trunc(value)));
            config[key] = value;
        }
        await updateConfig({ [key]: value }, key);
    }

    function syncLxmfTransferLimitInputs() {
        const incoming = syncIncomingDeliveryFieldsFromBytes(config.lxmf_delivery_transfer_limit_in_bytes);
        lxmfIncomingDeliveryPreset.value = incoming.preset;
        lxmfIncomingDeliveryCustomAmount.value = incoming.customAmount;
        lxmfIncomingDeliveryCustomUnit.value = incoming.customUnit;
        lxmfPropagationTransferLimitInputMb.value = bytesToMb(config.lxmf_propagation_transfer_limit_in_bytes);
        lxmfPropagationSyncLimitInputMb.value = bytesToMb(config.lxmf_propagation_sync_limit_in_bytes);
    }

    function sanitizeColorConfigFields() {
        if (!config) return;
        normalizeConfigColors(config);
    }

    return {
        saveTimeouts,
        invalidateConfigLoads,
        onLiveTransportModeChange,
        onWebtransportSidecarChange,
        onConfigEvent,
        getConfig,
        loadExposureAcknowledgements,
        persistExposureAcknowledgements,
        getServerSecurity,
        onPrivacyModeChange,
        onMultiSessionWarningChange,
        onWebUiAllowlistChange,
        queueConfigSave,
        cancelConfigSave,
        cancelPendingConfigSaves,
        flushPendingConfigSaves,
        pendingConfigSaveKeys,
        configPreservingPendingSaves,
        onLimitedBandwidthEnabledChange,
        updateConfig,
        onMapOverlayLimitChange,
        syncLxmfTransferLimitInputs,
        sanitizeColorConfigFields,
    };
}
