import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/js/WebSocketConnection", () => ({
    default: {
        send: vi.fn(() => true),
    },
}));

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
    },
}));

import WebSocketConnection from "@/js/WebSocketConnection";
import DownloadUtils from "@/js/DownloadUtils";
import GlobalEmitter from "@/js/GlobalEmitter";
import ToastUtils from "@/js/ToastUtils";
import { dispatchWsEvent } from "@/js/registries/wsEventRegistry";
import {
    abandonNomadDownload,
    cancelNomadDownload,
    displayDownloadEta,
    formatDownloadEta,
    nomadDownloads,
    nomadDownloadsOwnsEvent,
    resetNomadDownloadsForTests,
    retryNomadDownload,
    startNomadDownload,
} from "@/js/nomadnet/nomadDownloadsManager.js";

const hash = "a".repeat(32);

function sentPayloads() {
    return WebSocketConnection.send.mock.calls.map((call) => JSON.parse(call[0]));
}

describe("nomadDownloadsManager", () => {
    beforeEach(() => {
        resetNomadDownloadsForTests();
        WebSocketConnection.send.mockReset();
        WebSocketConnection.send.mockReturnValue(true);
        vi.clearAllMocks();
    });

    it("estimates time from progress and speed from reported bytes", async () => {
        startNomadDownload({ destinationHash: hash, filePath: "/file/artifact" });
        const item = nomadDownloads.items[0];
        item.startedAt = Date.now() - 10000;

        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 3,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "progress",
                progress: 0.001,
                destination_hash: hash,
                file_path: "/file/artifact",
            },
        });
        expect(item.bytesPerSecond).toBeNull();
        expect(item.etaSeconds).toBeNull();
        expect(displayDownloadEta(item)).toBeNull();

        item.startedAt = Date.now() - 10000;
        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 3,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "progress",
                progress: 0.25,
                bytes_received: 200,
                destination_hash: hash,
                file_path: "/file/artifact",
            },
        });
        expect(item.bytesTotal).toBeNull();
        expect(item.bytesPerSecond).toBeCloseTo(20, 0);
        expect(item.etaSeconds).toBeCloseTo(30, 0);

        item.startedAt = Date.now() - 10000;
        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 3,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "progress",
                progress: 0.25,
                bytes_total: 1000,
                bytes_received: 250,
                destination_hash: hash,
                file_path: "/file/artifact",
            },
        });
        expect(item.bytesPerSecond).toBeCloseTo(25, 0);
        expect(item.etaSeconds).toBeCloseTo(30, 0);
        expect(formatDownloadEta(displayDownloadEta(item))).toMatch(/30s|29s/);
    });

    it("does not start a second transfer for the same file", () => {
        const first = startNomadDownload({ destinationHash: hash, filePath: "/file/artifact", data: "k=1" });
        const second = startNomadDownload({ destinationHash: hash, filePath: "/file/artifact", data: "k=1" });
        expect(second).toEqual({ id: first.id, alreadyRunning: true });
        expect(nomadDownloads.items).toHaveLength(1);
        expect(nomadDownloads.menuNonce).toBe(1);
        expect(sentPayloads().filter((payload) => payload.type === "nomadnet.file.download")).toHaveLength(1);
    });

    it("cancels a transfer that has not received an id yet", async () => {
        const { id } = startNomadDownload({ destinationHash: hash, filePath: "/file/artifact" });
        const item = nomadDownloads.items[0];
        cancelNomadDownload(id);
        expect(item.status).toBe("cancelled");

        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 9,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "started",
                destination_hash: hash,
                file_path: "/file/artifact",
            },
        });
        expect(sentPayloads()).toContainEqual({
            type: "nomadnet.download.cancel",
            download_id: 9,
            request_id: item.requestId,
        });
        expect(item.status).toBe("cancelled");
    });

    it("retries a failed download and saves the file on success", async () => {
        const saveSpy = vi.spyOn(DownloadUtils, "downloadFromBase64").mockImplementation(() => {});
        startNomadDownload({ destinationHash: hash, filePath: "/file/notes.txt" });
        const item = nomadDownloads.items[0];
        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 4,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "failure",
                failure_reason: "file_not_found",
                destination_hash: hash,
                file_path: "/file/notes.txt",
            },
        });
        expect(item.status).toBe("failed");
        expect(item.failureReason).toBe("file_not_found");
        expect(ToastUtils.error).toHaveBeenCalled();

        WebSocketConnection.send.mockClear();
        retryNomadDownload(item.id);
        expect(item.status).toBe("downloading");
        expect(item.progress).toBe(0);
        const retryPayload = sentPayloads().find((payload) => payload.type === "nomadnet.file.download");
        expect(retryPayload.request_id).toBe(item.requestId);

        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 8,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "chunk",
                chunk_b64: "aGk=",
                offset: 0,
                total: 2,
                destination_hash: hash,
                file_path: "/file/notes.txt",
            },
        });
        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 8,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "success",
                chunked: true,
                file_name: "notes.txt",
                total: 2,
                destination_hash: hash,
                file_path: "/file/notes.txt",
            },
        });
        expect(saveSpy).toHaveBeenCalledWith("notes.txt", expect.any(String), { downloadId: 8 });
        expect(item.status).toBe("complete");
        saveSpy.mockRestore();
    });

    it("retries a local save without downloading again", () => {
        const saveSpy = vi.spyOn(DownloadUtils, "downloadFromBase64");
        saveSpy.mockImplementationOnce(() => {
            throw new Error("disk");
        });
        startNomadDownload({ destinationHash: hash, filePath: "/file/blob.bin" });
        const item = nomadDownloads.items[0];
        return dispatchWsEvent("nomadnet.file.download", {
            download_id: 6,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "success",
                file_name: "blob.bin",
                file_bytes: "YQ==",
                destination_hash: hash,
                file_path: "/file/blob.bin",
            },
        }).then(() => {
            expect(item.status).toBe("failed");
            expect(item.failureReason).toBe("save_failed");
            WebSocketConnection.send.mockClear();
            saveSpy.mockImplementation(() => {});
            retryNomadDownload(item.id);
            expect(WebSocketConnection.send).not.toHaveBeenCalled();
            expect(saveSpy).toHaveBeenCalledWith("blob.bin", "YQ==", { downloadId: 6 });
            expect(item.status).toBe("complete");
            saveSpy.mockRestore();
        });
    });

    it("ignores a stale transfer after reconnect and accepts the replacement", async () => {
        startNomadDownload({ destinationHash: hash, filePath: "/file/artifact" });
        const item = nomadDownloads.items[0];
        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 2,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "started",
                destination_hash: hash,
                file_path: "/file/artifact",
            },
        });
        WebSocketConnection.send.mockClear();
        GlobalEmitter.emit("websocket-reconnected");
        expect(sentPayloads()).toContainEqual({
            type: "nomadnet.download.cancel",
            download_id: 2,
            request_id: item.requestId,
        });
        expect(item.downloadId).toBeNull();

        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 2,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "progress",
                progress: 0.9,
                destination_hash: hash,
                file_path: "/file/artifact",
            },
        });
        expect(item.progress).toBe(0);

        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 11,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "started",
                destination_hash: hash,
                file_path: "/file/artifact",
            },
        });
        expect(item.downloadId).toBe(11);
        expect(item.status).toBe("downloading");
    });

    it("stops active downloads when the identity changes", async () => {
        startNomadDownload({ destinationHash: hash, filePath: "/file/artifact" });
        const item = nomadDownloads.items[0];
        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 12,
            request_id: item.requestId,
            nomadnet_file_download: {
                status: "started",
                destination_hash: hash,
                file_path: "/file/artifact",
            },
        });
        GlobalEmitter.emit("identity-switched");
        expect(item.status).toBe("failed");
        expect(item.failureReason).toBe("identity_switched");
        expect(sentPayloads()).toContainEqual({
            type: "nomadnet.download.cancel",
            download_id: 12,
            request_id: item.requestId,
        });
        expect(ToastUtils.info).toHaveBeenCalledWith("nomadnet.download_identity_switched");
    });

    it("cancels an orphaned image transfer once it starts", async () => {
        abandonNomadDownload("img-9", null);
        expect(nomadDownloadsOwnsEvent({ request_id: "img-9", nomadnet_file_download: {} })).toBe(true);
        await dispatchWsEvent("nomadnet.file.download", {
            download_id: 30,
            request_id: "img-9",
            nomadnet_file_download: {
                status: "started",
                destination_hash: hash,
                file_path: "/media/a.png",
            },
        });
        expect(sentPayloads()).toContainEqual({
            type: "nomadnet.download.cancel",
            download_id: 30,
            request_id: "img-9",
        });
    });
});
