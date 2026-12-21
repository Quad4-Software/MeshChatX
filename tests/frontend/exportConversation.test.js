import { afterEach, describe, expect, it, vi } from "vitest";
import { exportConversation } from "@/js/messages/exportConversation";
import DownloadUtils from "@/js/DownloadUtils";

const peer = { destination_hash: "a".repeat(32), display_name: "Peer" };
const page = (...ids) => ({ data: { lxmf_messages: ids.map((id) => ({ id })) } });

describe("conversation export", () => {
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it("downloads only the selected peer's messages, including older pages, oldest first", async () => {
        const get = vi.fn().mockResolvedValueOnce(page(8, 6)).mockResolvedValueOnce(page(2)).mockResolvedValue(page());
        vi.stubGlobal("api", { get });
        const save = vi.spyOn(DownloadUtils, "downloadFile").mockResolvedValue();
        await exportConversation(peer);
        expect(get.mock.calls.map(([, { params }]) => params.after_id)).toEqual([undefined, 6, 2]);
        for (const [url, { params }] of get.mock.calls) {
            expect(url.endsWith(`/lxmf-messages/conversation/${peer.destination_hash}`)).toBe(true);
            expect(params.order).toBe("desc");
        }
        const [name, blob] = save.mock.calls[0];
        expect(name).toContain(peer.destination_hash);
        const text = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsText(blob);
        });
        expect(JSON.parse(text)).toMatchObject({ ...peer, messages: [{ id: 2 }, { id: 6 }, { id: 8 }] });
    });

    it("does not download a partial file if the cursor stops advancing", async () => {
        vi.stubGlobal("api", { get: vi.fn().mockResolvedValue(page(5)) });
        const save = vi.spyOn(DownloadUtils, "downloadFile").mockResolvedValue();
        await expect(exportConversation(peer)).rejects.toThrow("cursor");
        expect(save).not.toHaveBeenCalled();
    });
});
