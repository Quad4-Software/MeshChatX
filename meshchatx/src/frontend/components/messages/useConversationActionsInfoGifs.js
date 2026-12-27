// SPDX-License-Identifier: 0BSD

import * as gifsApi from "../../js/api/gifs.js";
import * as lxmfMessagesApi from "../../js/api/lxmfMessages.js";
import Utils from "../../js/Utils";
import ToastUtils from "../../js/ToastUtils";
import { apiPath } from "../../js/constants";
import { getCurrentInstance } from "vue";

export function useConversationActionsInfoGifs(options = {}) {
    const {
        emojiStickerTab,
        gifDropActive,
        isGifUploading,
        isStickerPickerOpen,
        messageContextMenu,
        onImageSelected,
        ownerInstance,
        t,
        userGifs,
    } = options;

    function onGifsTabSelected() {
        emojiStickerTab.value = "gifs";
        loadUserGifs();
    }

    async function loadUserGifs() {
        try {
            const r = await window.api.get(apiPath("/gifs"));
            userGifs.value = r.data?.gifs ?? [];
        } catch {
            userGifs.value = [];
        }
    }

    function gifImageUrl(gifId) {
        return apiPath(`/gifs/${gifId}/image`);
    }

    function onGifPanelDragOver(event) {
        event.preventDefault();
        if (event.dataTransfer) {
            event.dataTransfer.dropEffect = "copy";
        }
        gifDropActive.value = true;
    }

    function onGifPanelDragLeave(event) {
        const el = event.currentTarget;
        if (el && event.relatedTarget && el.contains(event.relatedTarget)) {
            return;
        }
        gifDropActive.value = false;
    }

    function onGifPanelDrop(event) {
        event.preventDefault();
        gifDropActive.value = false;
        const files = event.dataTransfer?.files;
        if (files?.length) {
            uploadGifFiles(files);
        }
    }

    function triggerGifUploadInput() {
        const input = (getCurrentInstance() ?? ownerInstance)?.proxy?.gifUploadInput.value;
        if (input) input.click();
    }

    function onGifUploadInputChange(event) {
        const files = event.target.files;
        if (files?.length) {
            uploadGifFiles(files);
        }
        event.target.value = "";
    }

    function mimeToGifType(mime, name = "") {
        const m = (mime || "").toLowerCase().split(";")[0].trim();
        const map = {
            "image/gif": "gif",
            "image/webp": "webp",
        };
        if (map[m]) {
            return map[m];
        }
        const ext = (name.split(".").pop() || "").toLowerCase();
        const extMap = { gif: "gif", webp: "webp" };
        return extMap[ext] || null;
    }

    async function uploadGifFiles(fileList) {
        const maxBytes = 5 * 1024 * 1024;
        const files = Array.from(fileList || []).filter((f) => f && f.size > 0);
        if (files.length === 0) {
            return;
        }
        isGifUploading.value = true;
        let added = 0;
        let dup = 0;
        let failed = 0;
        try {
            for (const file of files) {
                if (file.size > maxBytes) {
                    ToastUtils.error(t("gifs.file_too_large"));
                    failed++;
                    continue;
                }
                const imageType = mimeToGifType(file.type, file.name);
                if (!imageType) {
                    ToastUtils.error(t("gifs.unsupported_type"));
                    failed++;
                    continue;
                }
                try {
                    const buf = await file.arrayBuffer();
                    const imageBytes = Utils.arrayBufferToBase64(buf);
                    await window.api.post(apiPath("/gifs"), {
                        image_bytes: imageBytes,
                        image_type: imageType,
                        name: null,
                    });
                    added++;
                } catch (e) {
                    const err = e?.response?.data?.error;
                    if (err === "duplicate_gif") {
                        dup++;
                    } else {
                        failed++;
                        console.error(e);
                    }
                }
            }
            await loadUserGifs();
            if (added > 0) {
                ToastUtils.success(t("gifs.uploaded_count", { count: added }));
            }
            if (dup > 0 && added === 0 && failed === 0) {
                ToastUtils.info(t("gifs.duplicate"));
            } else if (dup > 0 && added > 0) {
                ToastUtils.info(t("gifs.duplicate"));
            }
            if (failed > 0 && added === 0 && dup === 0) {
                ToastUtils.error(t("gifs.save_failed"));
            }
        } finally {
            isGifUploading.value = false;
        }
    }

    async function addGifFromLibrary(gif) {
        try {
            const res = await gifsApi.getImage(gif.id, {
                responseType: "blob",
            });
            const blob = res.data;
            const ext = gif.image_type;
            const mime = blob.type || `image/${gif.image_type}`;
            const file = new File([blob], `gif-${gif.id}.${ext}`, { type: mime });
            onImageSelected(file);
            isStickerPickerOpen.value = false;
            window.api.post(apiPath(`/gifs/${gif.id}/use`)).catch(() => {});
            const idx = userGifs.value.findIndex((g) => g.id === gif.id);
            if (idx >= 0) {
                const updated = { ...userGifs.value[idx], usage_count: (userGifs.value[idx].usage_count || 0) + 1 };
                userGifs.value.splice(idx, 1);
                let inserted = false;
                for (let i = 0; i < userGifs.value.length; i++) {
                    if ((userGifs.value[i].usage_count || 0) <= updated.usage_count) {
                        userGifs.value.splice(i, 0, updated);
                        inserted = true;
                        break;
                    }
                }
                if (!inserted) userGifs.value.push(updated);
            }
        } catch (e) {
            console.error(e);
            ToastUtils.error(t("gifs.save_failed"));
        }
    }

    function canSaveMessageImageAsGif(chatItem) {
        const img = chatItem?.lxmf_message?.fields?.image;
        if (!img) return false;
        const t = String(img.image_type || "")
            .toLowerCase()
            .replace(/^image\//, "");
        return t === "gif" || t === "webp";
    }

    async function saveMessageImageToGifs(chatItem) {
        messageContextMenu.show = false;
        const msg = chatItem.lxmf_message;
        const img = msg.fields?.image;
        if (!img) {
            return;
        }
        let b64 = img.image_bytes;
        if (!b64) {
            try {
                const res = await lxmfMessagesApi.getAttachmentImage(msg.hash, {
                    responseType: "arraybuffer",
                });
                b64 = Utils.arrayBufferToBase64(res.data);
            } catch (e) {
                console.error(e);
                ToastUtils.error(t("gifs.save_failed"));
                return;
            }
        }
        const imageType = String(img.image_type || "gif").replace(/^image\//, "");
        try {
            await window.api.post(apiPath("/gifs"), {
                image_bytes: b64,
                image_type: imageType,
                source_message_hash: msg.hash,
                name: null,
            });
            ToastUtils.success(t("gifs.saved"));
            await loadUserGifs();
        } catch (e) {
            const err = e?.response?.data?.error;
            if (err === "duplicate_gif") {
                ToastUtils.info(t("gifs.duplicate"));
            } else {
                ToastUtils.error(t("gifs.save_failed"));
            }
        }
    }

    return {
        onGifsTabSelected,
        loadUserGifs,
        gifImageUrl,
        onGifPanelDragOver,
        onGifPanelDragLeave,
        onGifPanelDrop,
        triggerGifUploadInput,
        onGifUploadInputChange,
        mimeToGifType,
        uploadGifFiles,
        addGifFromLibrary,
        canSaveMessageImageAsGif,
        saveMessageImageToGifs,
    };
}
