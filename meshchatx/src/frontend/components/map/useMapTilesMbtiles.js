// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";
import DialogUtils from "../../js/DialogUtils";
import { apiPath } from "../../js/constants";

export function useMapTilesMbtiles(options = {}) {
    const { checkOfflineMap, fileInput, mbtilesDir, mbtilesList, metadata, t } = options;

    async function loadMBTilesList() {
        try {
            const [mbtilesRes, pmtilesRes] = await Promise.all([
                window.api.get(apiPath("/map/mbtiles")),
                window.api.get(apiPath("/map/pmtiles")).catch(() => ({ data: [] })),
            ]);
            mbtilesList.value = [
                ...(Array.isArray(pmtilesRes.data) ? pmtilesRes.data : []),
                ...(Array.isArray(mbtilesRes.data) ? mbtilesRes.data : []),
            ];
        } catch (e) {
            console.error("Failed to load offline map list", e);
        }
    }

    async function setActiveMBTiles(filename) {
        try {
            await window.api.post(apiPath("/map/mbtiles/active"), { filename });
            await checkOfflineMap();
            await loadMBTilesList();
            ToastUtils.success(t("map.source_updated"));
        } catch {
            ToastUtils.error(t("map.failed_set_active"));
        }
    }

    function triggerMbtilesUpload() {
        const input = fileInput.value;
        if (input && typeof input.click === "function") {
            input.click();
        }
    }

    async function restoreStarterTiles() {
        try {
            await window.api.post(apiPath("/map/mbtiles/restore-starter"), {});
            await checkOfflineMap();
            await loadMBTilesList();
            ToastUtils.success(t("map.starter_restored"));
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("map.failed_restore_starter"));
        }
    }

    async function deleteMBTiles(filename) {
        if (!(await DialogUtils.confirm(t("map.delete_file_confirm", { name: filename })))) return;
        try {
            const route = filename.toLowerCase().endsWith(".pmtiles")
                ? `/map/pmtiles/${encodeURIComponent(filename)}`
                : `/map/mbtiles/${encodeURIComponent(filename)}`;
            await window.api.delete(apiPath(route));
            await loadMBTilesList();
            if (metadata.value && metadata.value.path && metadata.value.path.endsWith(filename)) {
                await checkOfflineMap();
            }
            ToastUtils.success(t("map.file_deleted"));
        } catch {
            ToastUtils.error(t("map.failed_delete_file"));
        }
    }

    async function saveMBTilesDir() {
        try {
            await window.api.patch(apiPath("/config"), {
                map_mbtiles_dir: mbtilesDir.value,
            });
            ToastUtils.success(t("map.storage_saved"));
            loadMBTilesList();
        } catch {
            ToastUtils.error(t("map.failed_save_storage"));
        }
    }

    function onSaveMbtilesDirFromPanel(value) {
        mbtilesDir.value = value;
        saveMBTilesDir();
    }

    return {
        loadMBTilesList,
        setActiveMBTiles,
        triggerMbtilesUpload,
        restoreStarterTiles,
        deleteMBTiles,
        saveMBTilesDir,
        onSaveMbtilesDirFromPanel,
    };
}
