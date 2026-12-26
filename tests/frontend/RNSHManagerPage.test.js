import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import RNSHManagerPage from "@/components/tools/RNSHManagerPage.vue";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";
import { mountToolsPageGlobals } from "./testI18n.js";

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
    },
}));

vi.mock("@/js/WebSocketConnection", () => ({
    default: {
        on: vi.fn(),
        off: vi.fn(),
    },
}));

vi.mock("@/js/browserLayoutStore", () => ({
    loadRnshLayout: vi.fn(() => null),
    saveRnshLayout: vi.fn(),
}));

const SESSION_ID = "session-1";

function makeSession(overrides = {}) {
    return {
        id: SESSION_ID,
        name: "Ops",
        mode: "connect",
        destination: "00112233445566778899aabbccddeeff",
        status: "running",
        output_chunks: [{ seq: 1, text: "ready\n", ts: 1 }],
        output_text: "ready\n",
        ...overrides,
    };
}

describe("RNSHManagerPage.vue", () => {
    const mountedWrappers = [];

    beforeEach(() => {
        window.api = {
            get: vi.fn(async (url) => {
                if (url === "/api/v1/rnsh/sessions") {
                    return { data: { sessions: [makeSession()] } };
                }
                return { data: {} };
            }),
            post: vi.fn(async () => ({ data: {} })),
            delete: vi.fn(async () => ({ data: {} })),
        };
    });

    afterEach(() => {
        while (mountedWrappers.length) {
            mountedWrappers.pop()?.unmount();
        }
        delete window.api;
    });

    const mountPage = () => {
        const wrapper = mount(RNSHManagerPage, { global: mountToolsPageGlobals() });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("loads sessions and selects the first one", async () => {
        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));
        expect(wrapper.vm.selectedSessionId).toBe(SESSION_ID);
        expect(wrapper.text()).toContain("Ops");
    });

    it("creates a new session in connect mode", async () => {
        window.api.post.mockResolvedValueOnce({
            data: { session: makeSession({ id: "session-2", name: "Created" }) },
        });

        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));

        wrapper.vm.connectForm.name = "Created";
        wrapper.vm.connectForm.destination = "aabbccddeeff00112233445566778899";
        await wrapper.vm.createConnectSession();

        expect(window.api.post).toHaveBeenCalledWith("/api/v1/rnsh/sessions", {
            name: "Created",
            mode: "connect",
            mirror: false,
            no_id: false,
            autostart: true,
            destination: "aabbccddeeff00112233445566778899",
            remote_command: undefined,
        });
    });

    it("sends command input to selected session", async () => {
        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));
        wrapper.vm.commandInput = "ls -la";
        await wrapper.vm.sendCommand();
        expect(window.api.post).toHaveBeenCalledWith(`/api/v1/rnsh/sessions/${SESSION_ID}/input`, {
            text: "ls -la",
            newline: true,
        });
    });

    it("appends websocket output chunks", async () => {
        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));

        wrapper.vm.onWebsocketMessage({
            data: JSON.stringify({
                type: "rnsh.output",
                session_id: SESSION_ID,
                chunk: { text: "line2\n" },
            }),
        });

        expect(wrapper.vm.outputsBySession[SESSION_ID]).toContain("line2");
    });

    it("toggles session fullscreen and closes mobile sessions drawer on narrow screens", async () => {
        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));

        wrapper.vm.isNarrowScreen = true;
        wrapper.vm.mobileSessionsOpen = true;
        wrapper.vm.toggleSessionFullscreen();
        expect(wrapper.vm.sessionFullscreen).toBe(true);
        expect(wrapper.vm.mobileSessionsOpen).toBe(false);

        wrapper.vm.toggleSessionFullscreen();
        expect(wrapper.vm.sessionFullscreen).toBe(false);
    });

    it("selectSession closes mobile sessions list on narrow screens", async () => {
        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));

        wrapper.vm.isNarrowScreen = true;
        wrapper.vm.mobileSessionsOpen = true;
        wrapper.vm.selectSession(SESSION_ID);
        expect(wrapper.vm.mobileSessionsOpen).toBe(false);
    });

    it("creates a listen session with no_auth disabled by default", async () => {
        window.api.post.mockResolvedValueOnce({
            data: { session: makeSession({ id: "listen-1", mode: "listen", name: "Listener" }) },
        });

        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));

        expect(wrapper.vm.listenForm.no_auth).toBe(false);
        wrapper.vm.listenForm.name = "Listener";
        await wrapper.vm.createListenSession();

        expect(window.api.post).toHaveBeenCalledWith("/api/v1/rnsh/sessions", {
            name: "Listener",
            mode: "listen",
            allowed_hashes: [],
            default_command: undefined,
            config_path: undefined,
            no_auth: false,
            autostart: true,
        });
    });

    it("keeps longer live output when session reload returns a truncated chunk tail", async () => {
        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));

        const live = "LINE_0000\n".repeat(50) + "LINE_TAIL\n";
        wrapper.vm.outputsBySession[SESSION_ID] = live;

        wrapper.vm.ingestSession(
            makeSession({
                output_chunks: [{ seq: 99, text: "LINE_TAIL\n", ts: 2 }],
                output_text: "LINE_0400\nLINE_TAIL\n",
            })
        );

        expect(wrapper.vm.outputsBySession[SESSION_ID]).toBe(live);
    });

    it("prefers longer output_text over short output_chunks on ingest", async () => {
        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));

        const longText = "full history\n".repeat(20);
        wrapper.vm.ingestSession(
            makeSession({
                output_chunks: [{ seq: 1, text: "tail only\n", ts: 1 }],
                output_text: longText,
            })
        );

        expect(wrapper.vm.outputsBySession[SESSION_ID]).toBe(longText);
    });

    it("reloads sessions after an identity switch", async () => {
        let sessions = [makeSession({ name: "OldOps" })];
        window.api.get = vi.fn(async (url) => {
            if (url === "/api/v1/rnsh/sessions") {
                return { data: { sessions } };
            }
            return { data: {} };
        });
        const wrapper = mountPage();
        await vi.waitFor(() => expect(wrapper.vm.sessions.length).toBe(1));
        expect(wrapper.text()).toContain("OldOps");

        sessions = [makeSession({ id: "session-2", name: "NewOps" })];
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        await vi.waitFor(() => expect(wrapper.text()).toContain("NewOps"));
        expect(wrapper.text()).not.toContain("OldOps");
        expect(wrapper.vm.outputsBySession[SESSION_ID]).toBeUndefined();
    });
});
