import { beforeEach, describe, expect, it, vi } from "vitest";
import DialogUtils from "../../meshchatx/src/frontend/js/DialogUtils.js";
import {
    confirmInternetAccess,
    extractDisplayHost,
    isRemoteInternetUrl,
} from "../../meshchatx/src/frontend/js/internetAccessConfirm.js";

vi.mock("../../meshchatx/src/frontend/js/DialogUtils.js", () => ({
    default: {
        confirm: vi.fn(),
    },
}));

const t = (key, params) => {
    if (!params) return key;
    return `${key}:${JSON.stringify(params)}`;
};

describe("internetAccessConfirm", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("classifies remote and local URLs", () => {
        expect(isRemoteInternetUrl(null)).toBe(false);
        expect(isRemoteInternetUrl("")).toBe(false);
        expect(isRemoteInternetUrl("/local/path")).toBe(false);
        expect(isRemoteInternetUrl("ftp://example.com/file")).toBe(false);
        expect(isRemoteInternetUrl("http://127.0.0.1:8080/tiles")).toBe(false);
        expect(isRemoteInternetUrl("http://192.168.1.20/tiles")).toBe(false);
        expect(isRemoteInternetUrl("https://tiles.example.com/{z}/{x}/{y}.png")).toBe(true);
        expect(isRemoteInternetUrl("http://{s}.tile.example.com/{z}/{x}/{y}.png")).toBe(true);
    });

    it("extracts display hosts from normal and tile template URLs", () => {
        expect(extractDisplayHost("https://tiles.example.com:8443/{z}/{x}/{y}.png")).toBe("tiles.example.com:8443");
        expect(extractDisplayHost("http://{s}.tile.example.com/{z}/{x}/{y}.png")).toBe("a.tile.example.com");
        expect(extractDisplayHost("not a url")).toBe("");
    });

    it("skips the dialog when no remote URL is present", async () => {
        await expect(
            confirmInternetAccess({ t, action: "load map tiles", url: "http://127.0.0.1:8000/{z}/{x}/{y}.png" })
        ).resolves.toBe(true);
        expect(DialogUtils.confirm).not.toHaveBeenCalled();
    });

    it("prompts once with deduplicated remote hosts", async () => {
        DialogUtils.confirm.mockResolvedValue(true);
        await expect(
            confirmInternetAccess({
                t,
                action: "check for updates",
                urls: ["https://github.com/a", "https://github.com/b", "https://cdn.example.com/x"],
            })
        ).resolves.toBe(true);
        expect(DialogUtils.confirm).toHaveBeenCalledWith(
            'internet_confirm.message_with_host:{"action":"check for updates","host":"github.com, cdn.example.com"}',
            "internet_confirm.title"
        );
    });

    it("returns false when the user cancels", async () => {
        DialogUtils.confirm.mockResolvedValue(false);
        await expect(
            confirmInternetAccess({ t, action: "search places", url: "https://nominatim.example.com/search" })
        ).resolves.toBe(false);
    });
});
