import { mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import PaperMessagePage from "@/components/tools/PaperMessagePage.vue";
import WebSocketConnection from "@/js/WebSocketConnection";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";
import { mountToolsPageGlobals } from "./testI18n.js";

vi.mock("@/js/WebSocketConnection", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
        send: vi.fn(),
    },
}));

vi.mock("qrcode", () => ({
    default: {
        toCanvas: vi.fn().mockResolvedValue({}),
    },
}));

describe("PaperMessagePage.vue", () => {
    let axiosMock;

    beforeEach(() => {
        axiosMock = {
            get: vi.fn(),
            post: vi.fn(),
        };
        window.api = axiosMock;
    });

    const mountedWrappers = [];

    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
        delete window.api;
        vi.clearAllMocks();
    });

    const mountPaperMessagePage = () => {
        const wrapper = mount(PaperMessagePage, {
            global: mountToolsPageGlobals(),
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("renders the paper message page", () => {
        const wrapper = mountPaperMessagePage();
        expect(wrapper.text()).toContain("Paper Message");
        expect(wrapper.text()).toContain("Compose Message");
    });

    it("enables generate button only when inputs are valid", async () => {
        const wrapper = mountPaperMessagePage();
        const generateButton = wrapper.findAll("button").find((b) => b.text().includes("Generate Paper Message"));

        expect(generateButton.element.disabled).toBe(true);

        await wrapper.setData({
            destinationHash: "a".repeat(32),
            content: "Hello World",
        });

        expect(generateButton.element.disabled).toBe(false);
    });

    it("sends websocket request to generate paper message", async () => {
        const wrapper = mountPaperMessagePage();
        await wrapper.setData({
            destinationHash: "a".repeat(32),
            content: "Hello World",
            title: "Test Title",
        });

        const generateButton = wrapper.findAll("button").find((b) => b.text().includes("Generate Paper Message"));
        await generateButton.trigger("click");

        expect(WebSocketConnection.send).toHaveBeenCalledWith(
            JSON.stringify({
                type: "lxm.generate_paper_uri",
                destination_hash: "a".repeat(32),
                content: "Hello World",
                title: "Test Title",
            })
        );
    });

    it("handles websocket result and shows QR code", async () => {
        const wrapper = mountPaperMessagePage();

        await wrapper.vm.onGeneratePaperUriResult({
            type: "lxm.generate_paper_uri.result",
            status: "success",
            uri: "lxmf://testuri",
        });

        expect(wrapper.vm.generatedUri).toBe("lxmf://testuri");
        expect(wrapper.text()).toContain("Generated QR Code");
    });

    it("calls ingest API when ingest button is clicked", async () => {
        const wrapper = mountPaperMessagePage();
        await wrapper.setData({ ingestUri: "lxmf://ingestme" });

        const ingestButton = wrapper.findAll("button").find((b) => b.text().includes("Read LXM"));
        await ingestButton.trigger("click");

        expect(WebSocketConnection.send).toHaveBeenCalledWith(
            JSON.stringify({
                type: "lxm.ingest_uri",
                uri: "lxmf://ingestme",
            })
        );
    });

    it("clears paper compose state after an identity switch", async () => {
        const wrapper = mountPaperMessagePage();
        await wrapper.setData({
            destinationHash: "a".repeat(32),
            content: "Hello World",
            title: "Test Title",
            generatedUri: "lxmf://old",
            ingestUri: "lxmf://ingestme",
        });
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        expect(wrapper.vm.destinationHash).toBe("");
        expect(wrapper.vm.content).toBe("");
        expect(wrapper.vm.title).toBe("");
        expect(wrapper.vm.generatedUri).toBeNull();
        expect(wrapper.vm.ingestUri).toBe("");
        await wrapper.vm.onGeneratePaperUriResult({
            type: "lxm.generate_paper_uri.result",
            status: "success",
            uri: "lxmf://stale",
        });
        expect(wrapper.vm.generatedUri).toBeNull();
    });
});
