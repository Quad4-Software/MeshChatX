// SPDX-License-Identifier: 0BSD

import { apiPath } from "../../js/constants";
import ToastUtils from "../../js/ToastUtils";
import { copyTextToClipboard } from "../../js/clipboardUtils.js";
import { shouldOpenCustomContextMenu } from "../../js/contextMenuUtils.js";
import { relayChatExposedProxy as exposedSetupState } from "./relayChatExposedBridge.js";

const NAME_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];

export function useRelayTranslationMembers(options = {}) {
    const getExposedSetupState = options.getExposedSetupState ?? (() => exposedSetupState);
    const { t, resolveRouter, memberDmLoadingHash } = options;

    function displayName(msg) {
        if (msg.nick) {
            return msg.nick;
        }
        if (msg.src) {
            return msg.src.slice(0, 12);
        }
        return t("relay_chat.system");
    }
    function colorForHash(hash) {
        if (!hash) {
            return "inherit";
        }
        let sum = 0;
        for (let i = 0; i < hash.length; i++) {
            sum = (sum + hash.charCodeAt(i)) % NAME_COLORS.length;
        }
        return NAME_COLORS[sum];
    }
    function nameStyle(msg) {
        return { color: (getExposedSetupState()?.colorForHash ?? colorForHash)(msg.src) };
    }
    function memberInitial(name) {
        const ch = String(name || "")
            .trim()
            .match(/[a-zA-Z0-9]/);
        return ch ? ch[0].toUpperCase() : "?";
    }
    function memberAvatarStyle(hash) {
        const color = (getExposedSetupState()?.colorForHash ?? colorForHash)(hash);
        return { backgroundColor: `${color}26`, color };
    }
    function onMemberContextMenu(event, member) {
        if (!shouldOpenCustomContextMenu(event)) {
            return;
        }
        if (event && typeof event.preventDefault === "function") {
            event.preventDefault();
        }
        (getExposedSetupState()?.copyMemberHash ?? copyMemberHash)(member);
    }
    async function copyMemberHash(member) {
        if (!member?.hash) {
            return;
        }
        const ok = await copyTextToClipboard(member.hash);
        if (ok) {
            ToastUtils.success(t("relay_chat.copy_hash"));
        } else {
            ToastUtils.error(t("common.failed_to_copy"));
        }
    }
    async function openMemberDm(member) {
        const hash = member?.hash;
        if (!hash || memberDmLoadingHash.value) {
            return;
        }
        const router = resolveRouter();
        memberDmLoadingHash.value = hash;
        try {
            const res = await window.api.get(apiPath(`/identity/${hash}/lxmf-address`));
            const lxmf = res?.data?.lxmf_destination_hash;
            if (!lxmf) {
                throw new Error(t("relay_chat.dm_no_lxmf"));
            }
            if (!res.data.has_path) {
                try {
                    await window.api.post(apiPath(`/destination/${lxmf}/path`));
                } catch {
                    // path request best-effort. The messages page retries on send
                }
            }
            router?.push({
                name: "messages",
                params: { destinationHash: lxmf },
            });
        } catch (e) {
            ToastUtils.error(e.response?.data?.message || e.message || t("relay_chat.dm_failed"));
        } finally {
            memberDmLoadingHash.value = null;
        }
    }

    return {
        displayName,
        colorForHash,
        nameStyle,
        memberInitial,
        memberAvatarStyle,
        onMemberContextMenu,
        copyMemberHash,
        openMemberDm,
    };
}
