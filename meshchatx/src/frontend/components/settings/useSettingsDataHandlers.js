// SPDX-License-Identifier: 0BSD

import { getCurrentInstance } from "vue";
import WebSocketConnection from "../../js/WebSocketConnection";
import DialogUtils from "../../js/DialogUtils";
import ToastUtils from "../../js/ToastUtils";
import { importMessagesFromFile } from "../../js/messageImport";
import DownloadUtils from "../../js/DownloadUtils";
import GlobalEmitter from "../../js/GlobalEmitter";
import { applyTransportMode } from "../../js/settings/settingsTransportService";
import * as maintenanceClient from "../../js/settings/settingsMaintenanceClient";
import { apiPath, EMITTER_EVENTS } from "../../js/constants";
import { loadNomadFavouritesLayout, saveNomadFavouritesLayout } from "../../js/nomadFavouritesLayoutStore.js";
import {
    normalizeNomadnetFavouritesLayoutShape,
    parseNomadnetFavouritesImportData,
} from "../../js/settings/settingsPageFormat.js";
import { patchServerConfig } from "../../js/settings/settingsConfigService";

export function useSettingsDataHandlers(options = {}) {
    const {
        ownerInstance,
        resolveRouter,
        replaceConfigState,
        t,
        config,
        serverSecurity,
        oidcClientSecret,
        oidcSecretDirty,
        oidcSecretClear,
        reloadingRns,
        reloadRnsStatusMessage,
        stickerCount,
        stickerImportReplaceDuplicates,
        gifCount,
        gifImportReplaceDuplicates,
        configPreservingPendingSaves,
        loadReticulumInstanceSettings,
        updateConfig,
        queueConfigSave,
        getConfig,
    } = options;

    async function onTelephoneEnabledChange(value) {
        config.telephone_enabled = value;
        try {
            const newConfig = await patchServerConfig({ telephone_enabled: value }, window.api);
            replaceConfigState(configPreservingPendingSaves(newConfig));
            ToastUtils.success(value ? t("call.telephony_enabled") : t("call.telephony_disabled"));
        } catch {
            ToastUtils.error(t("call.failed_to_update_call_settings"));
        }
    }

    async function onDesktopOpenCallsInSeparateWindowChange(value) {
        config.desktop_open_calls_in_separate_window = value;
        await updateConfig(
            {
                desktop_open_calls_in_separate_window: value,
            },
            "desktop_open_calls_in_separate_window"
        );
    }

    async function onDesktopHardwareAccelerationEnabledChange(value) {
        config.desktop_hardware_acceleration_enabled = value;
        await updateConfig(
            {
                desktop_hardware_acceleration_enabled: value,
            },
            "desktop_hardware_acceleration_enabled"
        );
    }

    async function onAuthEnabledChange(value) {
        // --auth / MESHCHAT_AUTH=true keeps authentication enforced no
        // matter what the setting says. The toggle is disabled in that
        // state, but guard here too so a stale UI cannot lock anyone out.
        if (config.auth_env_managed && !value) {
            return;
        }
        await updateConfig(
            {
                auth_enabled: value,
            },
            "authentication"
        );
        // updateConfig refreshes config from the server response, so this
        // reflects the authoritative effective state rather than the click.
        serverSecurity.auth_enabled = !!config.auth_enabled;

        if (value && config.auth_enabled) {
            // if enabled, redirect to setup page if password not set
            // or just to auth page in general
            resolveRouter().push({ name: "auth" });
        }
    }

    async function onOidcEnabledChange(value) {
        await updateConfig({ oidc_enabled: value }, "oidc_settings");
    }

    function onOidcSecretChange() {
        oidcSecretDirty.value = true;
        oidcSecretClear.value = false;
        onOidcConfigChange();
    }

    function clearOidcSecret() {
        oidcClientSecret.value = "";
        oidcSecretDirty.value = false;
        oidcSecretClear.value = true;
        onOidcConfigChange();
    }

    function onOidcConfigChange() {
        queueConfigSave(
            "oidc",
            async () => {
                const payload = {
                    oidc_issuer_url: config.oidc_issuer_url,
                    oidc_client_id: config.oidc_client_id,
                    oidc_display_name: config.oidc_display_name,
                    oidc_scopes: config.oidc_scopes,
                };
                if (oidcSecretClear.value) {
                    payload.oidc_client_secret = null;
                } else if (oidcSecretDirty.value && oidcClientSecret.value) {
                    // An empty field means unchanged, not cleared. Only an
                    // explicit clear action sends null.
                    payload.oidc_client_secret = oidcClientSecret.value;
                }
                await updateConfig(payload, "oidc_settings");
                oidcClientSecret.value = "";
                oidcSecretDirty.value = false;
                oidcSecretClear.value = false;
            },
            1000,
            ["oidc_issuer_url", "oidc_client_id", "oidc_display_name", "oidc_scopes", "oidc_client_secret"]
        );
    }

    async function onGiteaConfigChange() {
        queueConfigSave(
            "gitea",
            async () => {
                await updateConfig(
                    {
                        gitea_base_url: config.gitea_base_url,
                    },
                    "Infrastructure"
                );
            },
            1000,
            ["gitea_base_url"]
        );
    }

    async function onCspConfigChange() {
        queueConfigSave(
            "csp",
            async () => {
                await updateConfig(
                    {
                        csp_extra_connect_src: config.csp_extra_connect_src,
                        csp_extra_img_src: config.csp_extra_img_src,
                        csp_extra_frame_src: config.csp_extra_frame_src,
                        csp_extra_script_src: config.csp_extra_script_src,
                        csp_extra_style_src: config.csp_extra_style_src,
                    },
                    "csp_settings"
                );
            },
            1000,
            [
                "csp_extra_connect_src",
                "csp_extra_img_src",
                "csp_extra_frame_src",
                "csp_extra_script_src",
                "csp_extra_style_src",
            ]
        );
    }

    async function onBackupConfigChange() {
        queueConfigSave(
            "backup",
            async () => {
                await updateConfig(
                    {
                        backup_max_count: config.backup_max_count,
                    },
                    "backup_max_count"
                );
            },
            1000,
            ["backup_max_count"]
        );
    }

    async function flushArchivedPages() {
        if (!(await DialogUtils.confirm(t("settings.flush_archived_pages_confirm")))) {
            return;
        }
        const sent = WebSocketConnection.send(
            JSON.stringify({
                type: "nomadnet.page.archive.flush",
            })
        );
        if (sent) {
            ToastUtils.success(t("settings.archived_pages_flushed"));
        } else {
            ToastUtils.error(t("settings.archived_pages_flush_failed"));
        }
    }

    async function onIsTransportEnabledChangeWrapper(value) {
        config.is_transport_enabled = value;
        await onIsTransportEnabledChange();
    }

    async function onIsTransportEnabledChange() {
        const requested = !!config.is_transport_enabled;
        try {
            const response = await applyTransportMode(requested, window.api);
            const data = response?.data;
            if (data && typeof data.transport_enabled === "boolean") {
                config.is_transport_enabled = data.transport_enabled;
            }
            if (data?.message) {
                ToastUtils.success(data.message);
            }
        } catch (e) {
            config.is_transport_enabled = !requested;
            const detail = e?.response?.data?.message || e?.response?.data?.error;
            ToastUtils.error(
                detail || (requested ? t("settings.failed_enable_transport") : t("settings.failed_disable_transport"))
            );
            await getConfig();
        }
        await loadReticulumInstanceSettings();
    }

    async function reloadRns() {
        if (reloadingRns.value) return;

        try {
            reloadingRns.value = true;
            reloadRnsStatusMessage.value = t("app.reloading_rns");
            ToastUtils.loading(t("app.reloading_rns"), 0, "settings-rns-reload");
            const response = await maintenanceClient.reloadReticulum(window.api);
            if (response?.data?.message) {
                reloadRnsStatusMessage.value = response.data.message;
            }
        } catch (e) {
            const detail = e?.response?.data?.error || e?.response?.data?.message;
            ToastUtils.error(detail || t("settings.failed_reload_reticulum"));
        } finally {
            ToastUtils.dismiss("settings-rns-reload");
            reloadingRns.value = false;
        }
    }

    async function clearMessages() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearMessages(window.api);
            ToastUtils.success(t("maintenance.messages_cleared"));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function clearDuplicateMessages() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_duplicates_confirm")))) return;
        try {
            const { deleted } = await maintenanceClient.clearDuplicateMessages(window.api);
            ToastUtils.success(t("maintenance.clear_duplicates_done", { count: deleted }));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function clearAnnounces() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearAnnounces(window.api);
            ToastUtils.success(t("maintenance.announces_cleared"));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function clearNomadnetFavorites() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearNomadnetFavorites(window.api);
            ToastUtils.success(t("maintenance.favourites_cleared"));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function clearLxmfIcons() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearLxmfIcons(window.api);
            ToastUtils.success(t("maintenance.lxmf_icons_cleared"));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function clearStickers() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearStickers(window.api);
            ToastUtils.success(t("maintenance.stickers_cleared"));
            await loadStickerCount();
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function loadStickerCount() {
        stickerCount.value = await maintenanceClient.fetchStickerCount(window.api);
    }

    async function exportStickers() {
        try {
            const response = await window.api.get(apiPath("/stickers/export"));
            const dataStr = JSON.stringify(response.data, null, 2);
            const exportFileDefaultName = `meshchat_stickers_${new Date().toISOString().slice(0, 10)}.json`;
            await DownloadUtils.downloadFile(exportFileDefaultName, new Blob([dataStr], { type: "application/json" }));
            ToastUtils.success(t("stickers.export_done"));
        } catch {
            ToastUtils.error(t("stickers.import_failed"));
        }
    }

    async function importStickers(event) {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = JSON.parse(e.target.result);
                const response = await window.api.post(apiPath("/stickers/import"), {
                    ...data,
                    replace_duplicates: stickerImportReplaceDuplicates.value,
                });
                const r = response.data;
                ToastUtils.success(
                    t("stickers.import_success", {
                        imported: r.imported ?? 0,
                        skipped_duplicates: r.skipped_duplicates ?? 0,
                        skipped_invalid: r.skipped_invalid ?? 0,
                    })
                );
                await loadStickerCount();
            } catch {
                ToastUtils.error(t("stickers.import_failed"));
            }
        };
        reader.readAsText(file);
        event.target.value = "";
    }

    async function clearGifs() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearGifs(window.api);
            ToastUtils.success(t("maintenance.gifs_cleared"));
            await loadGifCount();
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function loadGifCount() {
        gifCount.value = await maintenanceClient.fetchGifCount(window.api);
    }

    async function exportGifs() {
        try {
            const response = await window.api.get(apiPath("/gifs/export"));
            const dataStr = JSON.stringify(response.data, null, 2);
            const exportFileDefaultName = `meshchat_gifs_${new Date().toISOString().slice(0, 10)}.json`;
            await DownloadUtils.downloadFile(exportFileDefaultName, new Blob([dataStr], { type: "application/json" }));
            ToastUtils.success(t("gifs.export_done"));
        } catch {
            ToastUtils.error(t("gifs.import_failed"));
        }
    }

    async function importGifs(event) {
        const file = event.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = JSON.parse(e.target.result);
                const response = await window.api.post(apiPath("/gifs/import"), {
                    ...data,
                    replace_duplicates: gifImportReplaceDuplicates.value,
                });
                const r = response.data;
                ToastUtils.success(
                    t("gifs.import_success", {
                        imported: r.imported ?? 0,
                        skipped_duplicates: r.skipped_duplicates ?? 0,
                        skipped_invalid: r.skipped_invalid ?? 0,
                    })
                );
                await loadGifCount();
            } catch {
                ToastUtils.error(t("gifs.import_failed"));
            }
        };
        reader.readAsText(file);
        event.target.value = "";
    }

    async function clearArchives() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearArchives(window.api);
            ToastUtils.success(t("maintenance.archives_cleared"));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function clearReticulumDocs() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearReticulumDocs(window.api);
            ToastUtils.success(t("maintenance.docs_cleared"));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function clearPathTable() {
        if (!(await DialogUtils.confirm(t("maintenance.clear_confirm")))) return;
        try {
            await maintenanceClient.clearPathTable(window.api);
            ToastUtils.success(t("maintenance.path_table_cleared"));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    async function exportMessages() {
        try {
            const bundle = await maintenanceClient.exportMessagesBundle(window.api);
            const dataStr = JSON.stringify(bundle, null, 2);
            const blob = new Blob([dataStr], { type: "application/json" });
            const exportFileDefaultName = `meshchat_messages_${new Date().toISOString().slice(0, 10)}.json`;
            await DownloadUtils.downloadFile(exportFileDefaultName, blob);
            ToastUtils.success(t("maintenance.export_messages_done"));
        } catch {
            ToastUtils.error(t("common.error"));
        }
    }

    function triggerImport() {
        (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.importFile.click();
    }

    async function importMessages(event) {
        const file = event.target.files[0];
        if (!file) return;

        try {
            const { imported } = await importMessagesFromFile(file);
            ToastUtils.success(t("maintenance.import_success", { count: imported }));
        } catch {
            ToastUtils.error(t("maintenance.import_failed"));
        }
        event.target.value = "";
    }

    async function exportFolders() {
        try {
            const response = await window.api.get(apiPath("/lxmf/folders/export"));
            const dataStr = JSON.stringify(response.data, null, 2);
            const blob = new Blob([dataStr], { type: "application/json" });
            const exportFileDefaultName = `meshchat_folders_${new Date().toISOString().slice(0, 10)}.json`;
            await DownloadUtils.downloadFile(exportFileDefaultName, blob);
            ToastUtils.success(t("settings.folders_exported"));
        } catch {
            ToastUtils.error(t("settings.failed_export_folders"));
        }
    }

    function triggerFolderImport() {
        (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.importFolderFile.click();
    }

    async function importFolders(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = JSON.parse(e.target.result);
                if (!data.folders || !data.mappings) throw new Error("Invalid file format");

                await window.api.post(apiPath("/lxmf/folders/import"), data);
                ToastUtils.success(t("settings.folders_imported"));
            } catch {
                ToastUtils.error(t("settings.failed_import_folders"));
            }
        };
        reader.readAsText(file);
        // Reset input
        event.target.value = "";
    }

    async function mergeNomadnetFavouritesSectionImport(payload) {
        const sec = payload.section;
        const hashes = Array.isArray(payload.destination_hashes)
            ? payload.destination_hashes.filter((h) => typeof h === "string")
            : [];
        const loaded = await loadNomadFavouritesLayout(window.api);
        let base = loaded || { sections: [], sectionOrder: [], favouritesBySection: {} };
        const sections = [...base.sections];
        const sectionOrder = [...base.sectionOrder];
        const favouritesBySection = { ...base.favouritesBySection };
        const idx = sections.findIndex((s) => s.id === sec.id);
        const sectionObj = {
            id: sec.id,
            name: typeof sec.name === "string" && sec.name.trim() !== "" ? sec.name : t("nomadnet.favourites"),
            collapsed: sec.collapsed === true,
        };
        if (idx === -1) {
            sections.push(sectionObj);
            if (!sectionOrder.includes(sec.id)) {
                sectionOrder.push(sec.id);
            }
        } else {
            sections[idx] = { ...sections[idx], ...sectionObj };
        }
        favouritesBySection[sec.id] = hashes;
        const merged = normalizeNomadnetFavouritesLayoutShape({
            sections,
            sectionOrder,
            favouritesBySection,
        });
        if (!merged) {
            throw new Error("invalid layout");
        }
        await saveNomadFavouritesLayout(window.api, merged);
    }

    async function exportNomadnetFavouritesLayout() {
        let layout = { sections: [], sectionOrder: [], favouritesBySection: {} };
        try {
            const loaded = await loadNomadFavouritesLayout(window.api);
            if (loaded) {
                layout = loaded;
            }
        } catch {
            // keep empty layout
        }
        let favourites = [];
        try {
            const response = await window.api.get(apiPath("/favourites"));
            favourites = response.data.favourites || [];
        } catch {
            // continue without favourite records
        }
        const body = {
            format: "meshchatx/nomadnet_favourites/v1",
            exported_at: new Date().toISOString(),
            favourites,
            layout,
        };
        const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
        try {
            await DownloadUtils.downloadFile(
                `meshchat_nomadnet_favourites_${new Date().toISOString().slice(0, 10)}.json`,
                blob
            );
            ToastUtils.success(t("maintenance.nomadnet_favourites_exported"));
        } catch {
            ToastUtils.error(t("maintenance.nomadnet_favourites_export_failed"));
        }
    }

    function triggerNomadnetFavouritesImport() {
        (getCurrentInstance() ?? ownerInstance)?.proxy?.$refs.nomadnetFavouritesImportFile.click();
    }

    function importNomadnetFavouritesLayoutFile(event) {
        const file = event.target.files[0];
        if (!file) {
            return;
        }
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = JSON.parse(e.target.result);
                const parsed = parseNomadnetFavouritesImportData(data);
                if (!parsed) {
                    throw new Error("invalid file");
                }
                if (Array.isArray(data.favourites) && data.favourites.length > 0) {
                    await window.api.post(apiPath("/favourites/import"), {
                        favourites: data.favourites,
                    });
                }
                if (parsed.kind === "full") {
                    await saveNomadFavouritesLayout(window.api, parsed.layout);
                } else if (parsed.kind === "section") {
                    await mergeNomadnetFavouritesSectionImport(parsed.payload);
                } else {
                    throw new Error("invalid file");
                }
                GlobalEmitter.emit(EMITTER_EVENTS.NOMADNET_FAVOURITES_LAYOUT_IMPORTED);
                ToastUtils.success(t("maintenance.nomadnet_favourites_imported"));
            } catch {
                ToastUtils.error(t("maintenance.nomadnet_favourites_import_failed"));
            }
        };
        reader.readAsText(file);
        event.target.value = "";
    }

    return {
        onTelephoneEnabledChange,
        onDesktopOpenCallsInSeparateWindowChange,
        onDesktopHardwareAccelerationEnabledChange,
        onAuthEnabledChange,
        onOidcEnabledChange,
        onOidcSecretChange,
        clearOidcSecret,
        onOidcConfigChange,
        onGiteaConfigChange,
        onCspConfigChange,
        onBackupConfigChange,
        flushArchivedPages,
        onIsTransportEnabledChangeWrapper,
        onIsTransportEnabledChange,
        reloadRns,
        clearMessages,
        clearDuplicateMessages,
        clearAnnounces,
        clearNomadnetFavorites,
        clearLxmfIcons,
        clearStickers,
        loadStickerCount,
        exportStickers,
        importStickers,
        clearGifs,
        loadGifCount,
        exportGifs,
        importGifs,
        clearArchives,
        clearReticulumDocs,
        clearPathTable,
        exportMessages,
        triggerImport,
        importMessages,
        exportFolders,
        triggerFolderImport,
        importFolders,
        mergeNomadnetFavouritesSectionImport,
        exportNomadnetFavouritesLayout,
        triggerNomadnetFavouritesImport,
        importNomadnetFavouritesLayoutFile,
    };
}
