import { apiPath } from "../constants";
import DownloadUtils from "../DownloadUtils";

export async function exportConversation({ destination_hash, display_name }) {
    if (!/^[a-f0-9]{32}$/i.test(destination_hash)) throw new Error("Invalid conversation");
    const path = apiPath(`/lxmf-messages/conversation/${destination_hash}`);
    const exported_at = new Date().toISOString();
    const pages = [];
    let before;
    while (true) {
        const { data } = await window.api.get(path, {
            params: { order: "desc", count: 100, after_id: before },
        });
        const rows = data.lxmf_messages;
        if (!Array.isArray(rows)) throw new Error("Invalid conversation response");
        if (!rows.length) break;
        const oldest = rows.at(-1).id;
        if (!Number.isSafeInteger(oldest) || oldest <= 0 || (before != null && oldest >= before)) {
            throw new Error("Invalid conversation cursor");
        }
        before = oldest;
        pages.push(new Blob([JSON.stringify(rows.reverse()).slice(1, -1)]));
    }
    const metadata = JSON.stringify({ destination_hash, display_name, exported_at });
    const parts = [`${metadata.slice(0, -1)},"messages":[`];
    for (const page of pages.reverse()) {
        if (parts.length > 1) parts.push(",");
        parts.push(page);
    }
    parts.push("]}");
    await DownloadUtils.downloadFile(
        `meshchatx-chat-${destination_hash}-${exported_at.slice(0, 10)}.json`,
        new Blob(parts, { type: "application/json" })
    );
}
