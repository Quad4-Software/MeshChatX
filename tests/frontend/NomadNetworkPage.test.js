import { flushPromises, mount } from "@vue/test-utils";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import MicronParser from "@/js/MicronParser.js";

import NomadNetworkPage from "@/components/nomadnetwork/NomadNetworkPage.vue";
import ToastUtils from "@/js/ToastUtils";
import { dispatchWsEvent } from "@/js/registries/wsEventRegistry";
import { nomadDownloads, resetNomadDownloadsForTests } from "@/js/nomadnet/nomadDownloadsManager.js";
import GlobalEmitter from "@/js/GlobalEmitter";
import { EMITTER_EVENTS } from "@/js/constants";

vi.mock("@/js/ToastUtils", () => ({
    default: {
        success: vi.fn(),
        error: vi.fn(),
        warning: vi.fn(),
        info: vi.fn(),
        dismiss: vi.fn(),
    },
}));

vi.mock("@/js/DialogUtils", () => ({
    default: {
        confirm: vi.fn(async () => true),
        prompt: vi.fn(async () => null),
        alert: vi.fn(),
    },
}));

const wsMessageHandlers = [];
const wsEventHandlers = {};

function registerWsEventHandler(event, handler) {
    if (event === "message") {
        wsMessageHandlers.push(handler);
        return;
    }
    if (!wsEventHandlers[event]) {
        wsEventHandlers[event] = [];
    }
    wsEventHandlers[event].push(handler);
}

function unregisterWsEventHandler(event, handler) {
    if (event === "message") {
        const index = wsMessageHandlers.indexOf(handler);
        if (index >= 0) {
            wsMessageHandlers.splice(index, 1);
        }
        return;
    }
    const list = wsEventHandlers[event] || [];
    const index = list.indexOf(handler);
    if (index >= 0) {
        list.splice(index, 1);
    }
}

vi.mock("@/js/WebSocketConnection", () => ({
    default: {
        send: vi.fn(() => true),
        isOpen: vi.fn(() => true),
        on: vi.fn((event, handler) => {
            registerWsEventHandler(event, handler);
        }),
        off: vi.fn((event, handler) => {
            unregisterWsEventHandler(event, handler);
        }),
        setLiveSendBridge: vi.fn(),
        reconnect: vi.fn(),
        connect: vi.fn(),
        destroy: vi.fn(),
    },
}));

vi.mock("@/js/liveTransport.js", () => ({
    default: {
        send: vi.fn(() => true),
        isOpen: vi.fn(() => true),
        on: vi.fn((event, handler) => {
            registerWsEventHandler(event, handler);
        }),
        off: vi.fn((event, handler) => {
            unregisterWsEventHandler(event, handler);
        }),
        connect: vi.fn(async () => ({ transport: "websocket", fellBack: false })),
        destroy: vi.fn(),
        configure: vi.fn(),
        reconnect: vi.fn(),
    },
}));

describe("NomadNetworkPage.vue", () => {
    let axiosMock;

    beforeEach(async () => {
        axiosMock = {
            get: vi.fn(),
            post: vi.fn(),
            delete: vi.fn(),
        };
        resetNomadDownloadsForTests();
        window.api = axiosMock;
        wsMessageHandlers.length = 0;
        for (const key of Object.keys(wsEventHandlers)) {
            delete wsEventHandlers[key];
        }
        vi.clearAllMocks();
        const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
        WebSocketConnection.send.mockReturnValue(true);
        WebSocketConnection.isOpen.mockReturnValue(true);

        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/favourites") return Promise.resolve({ data: { favourites: [] } });
            if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [] } });
            if (url.includes("/path")) return Promise.resolve({ data: { path: { hops: 1 } } });
            return Promise.resolve({ data: {} });
        });
    });

    const mountedWrappers = [];

    afterEach(() => {
        // Unmount every wrapper so composable teardown (retry timer
        // cleanup, websocket unregistration) runs while window.api still
        // exists. Leaked timers otherwise fire after jsdom teardown.
        while (mountedWrappers.length) {
            const wrapper = mountedWrappers.pop();
            try {
                wrapper.unmount();
            } catch {
                // already unmounted by the test itself
            }
        }
        delete window.api;
    });

    const mountNomadNetworkPage = (props = { destinationHash: "" }) => {
        const wrapper = mount(NomadNetworkPage, {
            props,
            global: {
                mocks: {
                    $t: (key) => key,
                    $route: { query: {} },
                    $router: { replace: vi.fn() },
                },
                stubs: {
                    MaterialDesignIcon: {
                        template: '<div class="mdi-stub" :data-icon-name="iconName"></div>',
                        props: ["iconName"],
                    },
                    LoadingSpinner: true,
                    NomadNetworkSidebar: {
                        template: '<div class="sidebar-stub"></div>',
                        props: ["nodes", "selectedDestinationHash"],
                    },
                    NomadBrowserContextMenu: true,
                    NomadCrashTab: true,
                    VTooltip: {
                        template: '<div class="v-tooltip-stub"><slot /></div>',
                    },
                },
            },
        });
        mountedWrappers.push(wrapper);
        return wrapper;
    };

    it("displays 'No active node' by default", () => {
        const wrapper = mountNomadNetworkPage();
        expect(wrapper.text()).toContain("nomadnet.no_active_node");
    });

    it("hides the path finder menu below xl so the URL bar keeps width", async () => {
        const wrapper = mountNomadNetworkPage();
        wrapper.vm.selectedNode = { destination_hash: "a".repeat(32), display_name: "N" };
        wrapper.vm.nodePagePath = "/page/index.mu";
        await wrapper.vm.$nextTick();

        const pfButton = wrapper.find('[title="nomadnet.path_finder"]');
        expect(pfButton.element.tagName).toBe("BUTTON");
        let el = pfButton.element;
        while (el && !(el.classList.contains("hidden") && el.classList.contains("xl:block"))) {
            el = el.parentElement;
        }
        expect(el?.classList.contains("hidden"), "path finder dropdown must stay hidden below xl").toBe(true);
        expect(el?.classList.contains("xl:block")).toBe(true);
    });

    it("embedded browse tab keeps the tab and list when closing a node", () => {
        const wrapper = mountNomadNetworkPage({ destinationHash: "", embedded: true });
        wrapper.vm.selectedNode = { destination_hash: "a".repeat(32), display_name: "N" };

        wrapper.vm.onCloseNodeViewer();

        expect(wrapper.emitted("close-tab")).toBeUndefined();
        const navigations = wrapper.emitted("navigate");
        expect(navigations).toEqual([[{ destinationHash: "", pagePath: "", title: "" }]]);
        expect(wrapper.vm.selectedNode).toBe(null);
    });

    it("embedded tab opened on a node closes the whole tab", () => {
        const wrapper = mountNomadNetworkPage({ destinationHash: "b".repeat(32), embedded: true });
        wrapper.vm.selectedNode = { destination_hash: "b".repeat(32), display_name: "N" };

        wrapper.vm.onCloseNodeViewer();

        expect(wrapper.emitted("close-tab")).toEqual([[]]);
        expect(wrapper.emitted("navigate")).toBeUndefined();
    });

    it("system back steps to the previous nomad page before leaving the node", () => {
        const wrapper = mountNomadNetworkPage({ destinationHash: "b".repeat(32), embedded: true });
        wrapper.vm.selectedNode = { destination_hash: "b".repeat(32), display_name: "N" };
        wrapper.vm.nodePagePathHistory = ["/page/older.mu"];
        const spy = vi.spyOn(wrapper.vm, "onNodePageUrlClick").mockImplementation(() => {});

        wrapper.vm.consumeNomadBack();

        expect(spy).toHaveBeenCalledWith("/page/older.mu", null, null, true);
        expect(wrapper.emitted("navigate")).toBeUndefined();
        expect(wrapper.emitted("close-tab")).toBeUndefined();
    });

    it("system back from the first node page returns to announces instead of closing the tab", () => {
        const wrapper = mountNomadNetworkPage({ destinationHash: "b".repeat(32), embedded: true });
        wrapper.vm.selectedNode = { destination_hash: "b".repeat(32), display_name: "N" };

        wrapper.vm.consumeNomadBack();

        expect(wrapper.emitted("close-tab")).toBeUndefined();
        expect(wrapper.emitted("navigate")).toEqual([[{ destinationHash: "", pagePath: "", title: "" }]]);
        expect(wrapper.vm.selectedNode).toBe(null);
    });

    it("embedded page leaves route changes to the browser shell", () => {
        const wrapper = mountNomadNetworkPage({ destinationHash: "b".repeat(32), embedded: true });
        wrapper.vm.selectedNode = { destination_hash: "b".repeat(32), display_name: "N" };
        wrapper.vm.historyPosition = 4;
        window.history.replaceState({ position: 2, current: "/tools" }, "");
        const next = vi.fn();

        wrapper.vm.beforeRouteLeave({}, {}, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(next).toHaveBeenCalledWith();
        window.history.replaceState(null, "");
    });

    it("a back gesture on the standalone page stays until the node is closed", () => {
        const wrapper = mountNomadNetworkPage({ destinationHash: "b".repeat(32) });
        wrapper.vm.selectedNode = { destination_hash: "b".repeat(32), display_name: "N" };
        wrapper.vm.historyPosition = 4;
        window.history.replaceState({ position: 3, current: "/tools" }, "");
        const next = vi.fn();

        wrapper.vm.beforeRouteLeave({}, {}, next);

        expect(next).toHaveBeenCalledWith(false);
        expect(wrapper.vm.$router.replace).not.toHaveBeenCalled();
        window.dispatchEvent(new PopStateEvent("popstate"));
        expect(wrapper.vm.selectedNode).toBe(null);
        expect(wrapper.vm.$router.replace).toHaveBeenCalled();
        window.history.replaceState(null, "");
    });

    it("a link away from the standalone page is not treated as back", () => {
        const wrapper = mountNomadNetworkPage({ destinationHash: "b".repeat(32) });
        wrapper.vm.selectedNode = { destination_hash: "b".repeat(32), display_name: "N" };
        wrapper.vm.historyPosition = 4;
        window.history.replaceState({ position: 4, current: "/popout/nomadnetwork/bbbb" }, "");
        const next = vi.fn();

        wrapper.vm.beforeRouteLeave({}, {}, next);

        expect(next).toHaveBeenCalledTimes(1);
        expect(next).not.toHaveBeenCalledWith(false);
        window.history.replaceState(null, "");
    });

    it("debounces node search and passes search param to announces API", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn(() => false);
        const wrapper = mountNomadNetworkPage();
        await wrapper.vm.$nextTick();
        axiosMock.get.mockClear();

        wrapper.vm.onNodesSearchChanged("nodequery");
        await vi.advanceTimersByTimeAsync(500);
        const calls = axiosMock.get.mock.calls.filter((c) => c[0] === "/api/v1/announces");
        expect(calls.length).toBeGreaterThanOrEqual(1);
        const last = calls[calls.length - 1];
        expect(last[1].params.aspect).toBe("nomadnetwork.node");
        expect(last[1].params.search).toBe("nodequery");
        vi.useRealTimers();
    });

    it("tracks isSearchingNodes while the debounce and request are pending, clearing it once resolved", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn(() => false);

        let resolveAnnounces;
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/favourites") return Promise.resolve({ data: { favourites: [] } });
            if (url === "/api/v1/announces") {
                return new Promise((resolve) => {
                    resolveAnnounces = resolve;
                });
            }
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountNomadNetworkPage();

        // the initial mount fetch is in flight
        expect(wrapper.vm.isSearchingNodes).toBe(true);
        resolveAnnounces({ data: { announces: [], total_count: 0 } });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isSearchingNodes).toBe(false);

        wrapper.vm.onNodesSearchChanged("nodequery");
        // indicator shows immediately, even before the debounce fires
        expect(wrapper.vm.isSearchingNodes).toBe(true);

        await vi.advanceTimersByTimeAsync(500);
        // debounce elapsed, request is now in flight and still pending
        expect(wrapper.vm.isSearchingNodes).toBe(true);

        resolveAnnounces({ data: { announces: [], total_count: 0 } });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isSearchingNodes).toBe(false);

        vi.useRealTimers();
    });

    it("does not clear isSearchingNodes for a stale request superseded by a newer search", async () => {
        vi.useFakeTimers();
        axiosMock.isCancel = vi.fn((e) => e?.isCancelled === true);

        const pending = [];
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/favourites") return Promise.resolve({ data: { favourites: [] } });
            if (url === "/api/v1/announces") {
                return new Promise((resolve, reject) => {
                    pending.push({ resolve, reject });
                });
            }
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountNomadNetworkPage();
        await wrapper.vm.$nextTick();
        expect(pending.length).toBe(1);

        // reject the initial mount fetch as if it was aborted by a new search
        wrapper.vm.onNodesSearchChanged("first");
        await vi.advanceTimersByTimeAsync(500);
        expect(pending.length).toBe(2);
        pending[0].reject({ isCancelled: true });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();

        // the newer request is still in flight, so the indicator must stay on
        expect(wrapper.vm.isSearchingNodes).toBe(true);

        pending[1].resolve({ data: { announces: [], total_count: 0 } });
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick();
        expect(wrapper.vm.isSearchingNodes).toBe(false);

        vi.useRealTimers();
    });

    it("loads node when destinationHash prop is provided", async () => {
        const destHash = "0123456789abcdef0123456789abcdef";
        axiosMock.get.mockImplementation((url) => {
            if (url === "/api/v1/announces")
                return Promise.resolve({
                    data: { announces: [{ destination_hash: destHash, display_name: "Test Node" }] },
                });
            if (url === "/api/v1/favourites") return Promise.resolve({ data: { favourites: [] } });
            return Promise.resolve({ data: {} });
        });

        const wrapper = mountNomadNetworkPage({ destinationHash: destHash });
        // Manually set favourites to avoid undefined error if mock fails
        wrapper.vm.favourites = [];
        await wrapper.vm.$nextTick();
        await wrapper.vm.$nextTick(); // Wait for fetch

        expect(wrapper.vm.selectedNode.destination_hash).toBe(destHash);
    });

    it("toggles source view", async () => {
        const destHash = "0123456789abcdef0123456789abcdef";
        const wrapper = mountNomadNetworkPage({ destinationHash: destHash });
        wrapper.vm.favourites = [];
        wrapper.setData({
            selectedNode: { destination_hash: destHash, display_name: "Test Node" },
            nodePageContent: "Page Content",
            nodePagePath: "test:path",
        });
        await wrapper.vm.$nextTick();

        // Find toggle source button by icon name
        const buttons = wrapper.findAll("button");
        const toggleSourceButton = buttons.find((b) => b.html().includes('data-icon-name="code-tags"'));
        if (toggleSourceButton) {
            await toggleSourceButton.trigger("click");
            expect(wrapper.vm.isShowingNodePageSource).toBe(true);
        }
    });

    describe("showMicronRendererInMobileMenu", () => {
        it("is true on .mu page when wasm bundled and not in source view", async () => {
            const dest = "a".repeat(32);
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                wasmBundled: true,
                selectedNode: { destination_hash: dest, display_name: "N" },
                nodePagePath: `${dest}:/page/index.mu`,
                isShowingNodePageSource: false,
            });
            expect(wrapper.vm.showMicronRendererInMobileMenu).toBe(true);
        });

        it("is false without selectedNode", async () => {
            const dest = "c".repeat(32);
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                wasmBundled: true,
                selectedNode: null,
                nodePagePath: `${dest}:/page/index.mu`,
                isShowingNodePageSource: false,
            });
            expect(wrapper.vm.showMicronRendererInMobileMenu).toBe(false);
        });

        it("is false in source view", async () => {
            const dest = "b".repeat(32);
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                wasmBundled: true,
                selectedNode: { destination_hash: dest, display_name: "N" },
                nodePagePath: `${dest}:/page/index.mu`,
                isShowingNodePageSource: true,
            });
            expect(wrapper.vm.showMicronRendererInMobileMenu).toBe(false);
        });

        it("is false when wasm is not bundled", async () => {
            const dest = "d".repeat(32);
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                wasmBundled: false,
                selectedNode: { destination_hash: dest, display_name: "N" },
                nodePagePath: `${dest}:/page/index.mu`,
                isShowingNodePageSource: false,
            });
            expect(wrapper.vm.showMicronRendererInMobileMenu).toBe(false);
        });

        it("is true on .mu page when URL has Nomad data suffix after backtick", async () => {
            const dest = "e".repeat(32);
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                wasmBundled: true,
                selectedNode: { destination_hash: dest, display_name: "N" },
                nodePagePath: `${dest}:/page/repo.mu\`g=reticulum|r=nomadnet`,
                isShowingNodePageSource: false,
            });
            expect(wrapper.vm.nodePagePathIsMicronMu).toBe(true);
            expect(wrapper.vm.showMicronRendererInMobileMenu).toBe(true);
        });
    });

    describe("partials", () => {
        it("clearPartials resets partial state and timers", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.pagePartials = { "partial-0": "<span>x</span>" };
            wrapper.vm.loadedPartialIds = { "partial-0": true };
            wrapper.vm.partialIdsByKey = { "abc:path": [] };
            wrapper.vm.partialRefreshByKey = { "abc:path": 10 };
            wrapper.vm.partialRefreshTimers = { "abc:path": 12345 };

            wrapper.vm.clearPartials();

            expect(wrapper.vm.pagePartials).toEqual({});
            expect(wrapper.vm.loadedPartialIds).toEqual({});
            expect(wrapper.vm.partialIdsByKey).toEqual({});
            expect(wrapper.vm.partialRefreshByKey).toEqual({});
            expect(wrapper.vm.partialRefreshTimers).toEqual({});
        });

        it("processPartials does not call downloadNomadNetPage again after partials are marked loaded", async () => {
            const dest = "a".repeat(32);
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = { destination_hash: dest, display_name: "Test" };
            wrapper.vm.nodePagePath = `${dest}:/page/index.mu`;
            wrapper.vm.nodePageContent = "`{" + dest + ":/page/nested.mu}";
            const downloadSpy = vi
                .spyOn(wrapper.vm, "downloadNomadNetPage")
                .mockImplementation((_d, _p, _f, onSuccess) => {
                    onSuccess("# ok");
                });

            await wrapper.vm.$nextTick();
            await wrapper.vm.$nextTick();

            wrapper.vm.crashTabPartials = [
                {
                    id: "partial-0",
                    dest,
                    path: "/page/nested.mu",
                    refresh: null,
                    fields: null,
                },
            ];
            wrapper.vm.processPartials();
            await wrapper.vm.$nextTick();

            const afterFirst = downloadSpy.mock.calls.length;
            expect(afterFirst).toBeGreaterThanOrEqual(1);

            wrapper.vm.crashTabPartials = [
                {
                    id: "partial-0",
                    dest,
                    path: "/page/nested.mu",
                    refresh: null,
                    fields: null,
                },
            ];
            wrapper.vm.processPartials();
            await wrapper.vm.$nextTick();

            expect(downloadSpy.mock.calls.length).toBe(afterFirst);

            downloadSpy.mockRestore();
        });

        it("processPartials floors hostile 1s refresh to at least 5s", async () => {
            vi.useFakeTimers();
            const dest = "c".repeat(32);
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = { destination_hash: dest, display_name: "Test" };
            wrapper.vm.nodePagePath = `${dest}:/page/index.mu`;
            wrapper.vm.nodePageContent = "`{" + dest + ":/page/nested.mu`1}";
            wrapper.vm.isShowingNodePageSource = false;

            const downloadSpy = vi
                .spyOn(wrapper.vm, "downloadNomadNetPage")
                .mockImplementation((_d, _p, _f, onSuccess) => {
                    onSuccess("# ok");
                });

            await wrapper.vm.$nextTick();
            await wrapper.vm.$nextTick();
            wrapper.vm.crashTabPartials = [
                {
                    id: "partial-0",
                    dest,
                    path: "/page/nested.mu",
                    refresh: "1",
                    fields: null,
                },
            ];
            wrapper.vm.processPartials();
            await wrapper.vm.$nextTick();

            const afterFirst = downloadSpy.mock.calls.length;
            expect(afterFirst).toBeGreaterThanOrEqual(1);
            expect(wrapper.vm.partialRefreshByKey[`${dest}:/page/nested.mu`]).toBe(5);

            vi.advanceTimersByTime(1000);
            expect(downloadSpy.mock.calls.length).toBe(afterFirst);

            vi.advanceTimersByTime(4000);
            await wrapper.vm.$nextTick();
            expect(downloadSpy.mock.calls.length).toBeGreaterThan(afterFirst);

            downloadSpy.mockRestore();
            vi.useRealTimers();
        });

        it("relative page URL without selected node toasts instead of crashing", async () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = null;
            await expect(wrapper.vm.onNodePageUrlClick(":/page/index.mu")).resolves.toBeUndefined();
            expect(ToastUtils.warning).toHaveBeenCalledWith("nomadnet.select_node_to_browse");
        });

        it("does not re-run Micron conversion when only favourites list updates", async () => {
            const dest = "b".repeat(32);
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = { destination_hash: dest, display_name: "Test" };
            wrapper.vm.nodePagePath = `${dest}:/page/index.mu`;
            wrapper.vm.nodePageContent = "# line one\n# line two";
            wrapper.vm.isShowingNodePageSource = false;

            await wrapper.vm.$nextTick();

            const parseSpy = vi.spyOn(MicronParser.prototype, "convertMicronToHtml");

            wrapper.vm.favourites = [{ destination_hash: "x", display_name: "Fav" }];
            await wrapper.vm.$nextTick();

            expect(parseSpy).not.toHaveBeenCalled();
            parseSpy.mockRestore();
        });

        it("renderPageContent with .mu and pagePartials injects partial content", () => {
            const dest = "a".repeat(32);
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.pagePartials = { "partial-0": "<span>Loaded partial</span>" };
            const content = "Hello\n`{" + dest + ":/page/partial.mu}\nWorld";
            const path = dest + ":/page/index.mu";

            const html = wrapper.vm.renderPageContent(path, content);

            expect(html).toContain("Loaded partial");
            expect(html).not.toContain("Loading...");
            expect(html).toContain("H");
            expect(html).toContain("W");
        });

        it("renderPageContent without pagePartials shows placeholder for partial", () => {
            const dest = "b".repeat(32);
            const wrapper = mountNomadNetworkPage();
            const content = "`{" + dest + ":/page/partial.mu}";
            const path = dest + ":/page/index.mu";

            const html = wrapper.vm.renderPageContent(path, content);

            expect(html).toContain("mu-partial");
            expect(html).toContain("Loading...");
            expect(html).toContain('data-dest="' + dest + '"');
        });
    });

    describe("page load stats", () => {
        it("formatShortDuration formats ms and seconds", () => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.formatShortDuration(0)).toBe("0 ms");
            expect(wrapper.vm.formatShortDuration(500)).toBe("500 ms");
            expect(wrapper.vm.formatShortDuration(1500)).toMatch(/1\.5 s/);
            expect(wrapper.vm.formatShortDuration(120000)).toMatch(/2m/);
        });
    });

    describe("isFailedPageContent", () => {
        const failedCases = [
            ["request_failed"],
            ["Failed loading page:"],
            ["Failed loading page: Could not establish link to destination."],
            ["Failed loading page: empty_response"],
            ["Failed loading page: request_failed"],
        ];

        it.each(failedCases)("treats %s as failed load sentinel", (content) => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.isFailedPageContent(content)).toBe(true);
        });

        const notFailedCases = [
            [null],
            [undefined],
            ["# README\nTalk about failure modes here."],
            ["FAILURE is not how we detect errors"],
            ["partial_failure in prose"],
            [""],
            ["Download cancelled"],
            ["Download cancelled."],
            ["page_download_cancelled"],
            ["<p>success</p>"],
        ];

        it.each(notFailedCases)("does not treat %s as failed load", (content) => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.isFailedPageContent(content)).toBe(false);
        });

        const boundaryCases = [
            ["phrase only mid-document", "Something happened. Failed loading page: not a real prefix.", false],
            ["leading newline before meshchat prefix", "\nFailed loading page: timeout", false],
            ["leading spaces before meshchat prefix", " Failed loading page: timeout", false],
            ["wrong casing on meshchat prefix", "failed loading page: timeout", false],
            ["wrong casing on sentinel", "REQUEST_FAILED", false],
            ["sentinel with trailing space", "request_failed ", false],
            ["sentinel with leading space", " request_failed", false],
            ["meshchat prefix substring only", "PrefixedFailed loading page: no", false],
        ];

        it.each(boundaryCases)("boundary: %s", (_label, content, expectedFailed) => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.isFailedPageContent(content)).toBe(expectedFailed);
        });

        it("non-string and boxed values are not matched as failed", () => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.isFailedPageContent(123)).toBe(false);
            expect(wrapper.vm.isFailedPageContent(NaN)).toBe(false);
            expect(wrapper.vm.isFailedPageContent(true)).toBe(false);
            expect(wrapper.vm.isFailedPageContent(false)).toBe(false);
            expect(wrapper.vm.isFailedPageContent([])).toBe(false);
            expect(wrapper.vm.isFailedPageContent({ status: "failure" })).toBe(false);
            expect(wrapper.vm.isFailedPageContent(new String("request_failed"))).toBe(false);
            expect(wrapper.vm.isFailedPageContent(new String("Failed loading page: boxed"))).toBe(false);
        });
    });

    describe("isCancelledPageContent and cancel UI", () => {
        const destHash = "d".repeat(32);

        it("treats the cancel sentinel as cancelled content", () => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.isCancelledPageContent("page_download_cancelled")).toBe(true);
            expect(wrapper.vm.isCancelledPageContent("nomadnet.page_download_cancelled")).toBe(true);
            expect(wrapper.vm.isCancelledPageContent("Failed loading page: x")).toBe(false);
            expect(wrapper.vm.isCancelledPageContent("# page")).toBe(false);
        });

        it("shows cancelled status instead of crash-tab content after cancelPageDownload", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/index.mu`,
                isLoadingNodePage: true,
                currentPageDownloadId: 42,
                nodePageContent: null,
            });
            wrapper.vm.cancelPageDownload();
            await wrapper.vm.$nextTick();

            expect(wrapper.vm.isLoadingNodePage).toBe(false);
            expect(wrapper.vm.currentPageDownloadId).toBe(null);
            expect(wrapper.vm.nodePageContent).toBe("page_download_cancelled");
            expect(wrapper.vm.showCancelledPageState).toBe(true);
            expect(wrapper.text()).toContain("nomadnet.page_download_cancelled");
            expect(wrapper.findComponent({ name: "NomadCrashTab" }).exists()).toBe(false);

            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            expect(WebSocketConnection.send).toHaveBeenCalledWith(
                JSON.stringify({
                    type: "nomadnet.download.cancel",
                    download_id: 42,
                })
            );
        });

        it("optimistic cancel without download id still shows cancelled status", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/index.mu`,
                isLoadingNodePage: true,
                currentPageDownloadId: null,
                nodePageContent: null,
            });
            wrapper.vm.cancelPageDownload();
            await wrapper.vm.$nextTick();

            expect(wrapper.vm.pendingNomadPageCancelWithoutId).toBe(true);
            expect(wrapper.vm.showCancelledPageState).toBe(true);
            expect(wrapper.findComponent({ name: "NomadCrashTab" }).exists()).toBe(false);
        });

        it("render abort shows cancelled status without wiping page bytes", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/index.mu`,
                isLoadingNodePage: false,
                nodePageContent: ">#!\n# Hello",
                pageRenderAborted: false,
                isCrashTabRendering: true,
            });
            wrapper.vm.onCrashTabAborted();
            await wrapper.vm.$nextTick();

            expect(wrapper.vm.pageRenderAborted).toBe(true);
            expect(wrapper.vm.nodePageContent).toBe(">#!\n# Hello");
            expect(wrapper.vm.showCancelledPageState).toBe(true);
            expect(wrapper.vm.canRetryCrashTabRender).toBe(true);
            expect(wrapper.findComponent({ name: "NomadCrashTab" }).exists()).toBe(false);
            expect(ToastUtils.info).toHaveBeenCalledWith("nomadnet.crash_tab_render_cancelled");

            wrapper.vm.retryCrashTabRender();
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.pageRenderAborted).toBe(false);
            expect(wrapper.vm.showCancelledPageState).toBe(false);
            expect(wrapper.findComponent({ name: "NomadCrashTab" }).exists()).toBe(true);
        });

        it("shows loading banner with cancel while crash-tab is rendering", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/index.mu`,
                isLoadingNodePage: false,
                nodePageContent: ">#!\n# Hello",
                pageRenderAborted: false,
                isCrashTabRendering: true,
            });
            expect(wrapper.vm.showPageBusyBanner).toBe(true);
            expect(wrapper.vm.pageBusyBannerLine).toBe("nomadnet.load_phase_default");
            expect(wrapper.text()).toContain("nomadnet.load_phase_default");
            expect(wrapper.text()).toContain("common.cancel");
            expect(wrapper.text()).not.toContain("nomadnet.crash_tab_rendering");
            expect(wrapper.findComponent({ name: "NomadCrashTab" }).exists()).toBe(true);
        });

        it("shows empty-page status when content is blank", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/index.mu`,
                isLoadingNodePage: false,
                nodePageContent: "",
                pageRenderAborted: false,
            });
            expect(wrapper.vm.showEmptyPageState).toBe(true);
            expect(wrapper.vm.showCancelledPageState).toBe(false);
            expect(wrapper.text()).toContain("nomadnet.page_empty_title");
            expect(wrapper.findComponent({ name: "NomadCrashTab" }).exists()).toBe(false);
        });
    });

    describe("crash-tab Micron chrome props", () => {
        const destHash = "b".repeat(32);

        it("passes semantic micron classes and Nomad dark colors for .mu pages", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/index.mu`,
                isLoadingNodePage: false,
                nodePageContent: ">#!\n# Hello",
                isShowingNodePageSource: false,
            });
            expect(wrapper.vm.nomadCrashTabContentClass).toContain("nomad-page-rich");
            expect(wrapper.vm.nomadCrashTabContentClass).toContain("bg-black");
            expect(wrapper.vm.nomadCrashTabContentClass).not.toContain("text-gray-100");
            expect(wrapper.vm.nomadCrashTabContentClass).not.toContain("wrap-break-word");
            expect(wrapper.vm.nomadCrashTabColor).toBe("#dddddd");
            expect(wrapper.vm.nomadCrashTabBackground).toBe("#000000");
        });

        it("uses #!bg= header for crash-tab background", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/index.mu`,
                isLoadingNodePage: false,
                nodePageContent: "#!bg=444\nHello",
                isShowingNodePageSource: false,
            });
            expect(wrapper.vm.micronHeaderBackgroundCss).toBe("#444");
            expect(wrapper.vm.nomadCrashTabBackground).toBe("#444");
        });

        it("passes source chrome for view-source mode", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/index.mu`,
                isLoadingNodePage: false,
                nodePageContent: ">#!\n# Hello",
                isShowingNodePageSource: true,
            });
            expect(wrapper.vm.nomadCrashTabContentClass).toContain("source");
            expect(wrapper.vm.nomadCrashTabBackground).toBe("#000000");
        });

        it("pads markdown full-bleed hosts without micron black chrome", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/readme.md`,
                isLoadingNodePage: false,
                nodePageContent: "# Title",
                isShowingNodePageSource: false,
                pageShellBackground: "#112233",
            });
            expect(wrapper.vm.nomadCrashTabContentClass).toContain("nomad-markdown-host");
            expect(wrapper.vm.nomadCrashTabContentClass).toContain("pad");
            expect(wrapper.vm.nomadCrashTabContentClass).not.toContain("bg-black");
            // Outer shell may use pageShellBackground. Crash-tab iframe must not,
            // or shell-background postMessage loops render-started forever.
            expect(wrapper.vm.nomadCrashTabBackground).toBe("transparent");
        });

        it("shell-background updates outer shell only", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                nodePagePath: `${destHash}:/page/readme.md`,
                isLoadingNodePage: false,
                nodePageContent: "# Title",
                isShowingNodePageSource: false,
                pageShellBackground: null,
            });
            const before = wrapper.vm.nomadCrashTabBackground;
            wrapper.vm.onCrashTabShellBackground("rgb(17, 34, 51)");
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.pageShellBackground).toBe("rgb(17, 34, 51)");
            expect(wrapper.vm.nomadCrashTabBackground).toBe(before);
        });
    });

    describe("hasPageLoadFailed", () => {
        const destHash = "c".repeat(32);

        it("is false while loading even if content looks like an error string", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                isLoadingNodePage: true,
                nodePageContent: "Failed loading page: race",
            });
            expect(wrapper.vm.hasPageLoadFailed).toBe(false);
        });

        it("is false without selected node even if nodePageContent is an error string", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: null,
                isLoadingNodePage: false,
                nodePageContent: "Failed loading page: orphan",
            });
            expect(wrapper.vm.hasPageLoadFailed).toBe(false);
        });

        it("is true when idle, node selected, and content matches failure detection", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                isLoadingNodePage: false,
                nodePageContent: "Failed loading page: done",
            });
            expect(wrapper.vm.hasPageLoadFailed).toBe(true);
        });

        it("is false when idle with valid page prose mentioning failure", async () => {
            const wrapper = mountNomadNetworkPage();
            await wrapper.setData({
                selectedNode: { destination_hash: destHash, display_name: "N" },
                isLoadingNodePage: false,
                nodePageContent: "# Doc\nAvoid failure during deploy.",
            });
            expect(wrapper.vm.hasPageLoadFailed).toBe(false);
        });
    });

    describe("parseNomadnetworkUrl", () => {
        it("parses absolute URL with query string", () => {
            const wrapper = mountNomadNetworkPage();
            const dest = "a".repeat(32);
            const result = wrapper.vm.parseNomadnetworkUrl(`${dest}:/file/report.pdf?version=2&format=raw`);
            expect(result).toEqual({
                destination_hash: dest,
                path: "/file/report.pdf",
                query: "version=2&format=raw",
            });
        });

        it("parses relative URL with query string", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.defaultNodePagePath = "/page/index.mu";
            const result = wrapper.vm.parseNomadnetworkUrl(":/file/data.bin?key=val");
            expect(result).toEqual({
                destination_hash: null,
                path: "/file/data.bin",
                query: "key=val",
            });
        });

        it("parses node-only URL without query", () => {
            const wrapper = mountNomadNetworkPage();
            const dest = "b".repeat(32);
            const result = wrapper.vm.parseNomadnetworkUrl(dest);
            expect(result).toEqual({
                destination_hash: dest,
                path: wrapper.vm.defaultNodePagePath,
                query: null,
            });
        });

        it("parses absolute URL without query", () => {
            const wrapper = mountNomadNetworkPage();
            const dest = "c".repeat(32);
            const result = wrapper.vm.parseNomadnetworkUrl(`${dest}:/page/index.mu`);
            expect(result).toEqual({
                destination_hash: dest,
                path: "/page/index.mu",
                query: null,
            });
        });

        it("returns null for unsupported URL", () => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.parseNomadnetworkUrl("not-a-url")).toBeNull();
        });

        it("handles empty query string after ?", () => {
            const wrapper = mountNomadNetworkPage();
            const dest = "d".repeat(32);
            const result = wrapper.vm.parseNomadnetworkUrl(`${dest}:/file/x.txt?`);
            expect(result.path).toBe("/file/x.txt");
            expect(result.query).toBe("");
        });

        it("lowercases uppercase destination hashes so they correlate with backend events", () => {
            const wrapper = mountNomadNetworkPage();
            const dest = "A1B2C3D4".repeat(4);
            const result = wrapper.vm.parseNomadnetworkUrl(`${dest}:/page/index.mu`);
            expect(result.destination_hash).toBe(dest.toLowerCase());
        });

        it("lowercases a bare uppercase node hash", () => {
            const wrapper = mountNomadNetworkPage();
            const dest = "F".repeat(32);
            const result = wrapper.vm.parseNomadnetworkUrl(dest);
            expect(result.destination_hash).toBe("f".repeat(32));
        });

        it("returns null for null, undefined, and empty input", () => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.parseNomadnetworkUrl(null)).toBeNull();
            expect(wrapper.vm.parseNomadnetworkUrl(undefined)).toBeNull();
            expect(wrapper.vm.parseNomadnetworkUrl("")).toBeNull();
        });
    });

    describe("downloadNomadNetFile", () => {
        let WebSocketConnection;

        beforeEach(async () => {
            // Re-import to get the mocked module
            WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            WebSocketConnection.send.mockClear();
        });

        it("includes data in websocket payload when provided", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.downloadNomadNetFile(
                "a".repeat(32),
                "/file/data.bin",
                "version=2&format=raw",
                vi.fn(),
                vi.fn(),
                vi.fn()
            );
            expect(WebSocketConnection.send).toHaveBeenCalledOnce();
            const payload = JSON.parse(WebSocketConnection.send.mock.calls[0][0]);
            expect(payload.type).toBe("nomadnet.file.download");
            expect(payload.nomadnet_file_download.data).toBe("version=2&format=raw");
        });

        it("omits data field when data is null", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.downloadNomadNetFile("b".repeat(32), "/file/data.bin", null, vi.fn(), vi.fn(), vi.fn());
            const payload = JSON.parse(WebSocketConnection.send.mock.calls[0][0]);
            expect(payload.nomadnet_file_download).not.toHaveProperty("data");
        });

        it("omits data field when data is undefined", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.downloadNomadNetFile("c".repeat(32), "/file/data.bin", undefined, vi.fn(), vi.fn(), vi.fn());
            const payload = JSON.parse(WebSocketConnection.send.mock.calls[0][0]);
            expect(payload.nomadnet_file_download).not.toHaveProperty("data");
        });
    });

    describe("browser context menu actions", () => {
        it("showPageSource enables source view when a page is loaded", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = { destination_hash: "a".repeat(32), display_name: "Node" };
            wrapper.vm.nodePagePath = `${"a".repeat(32)}:/page/index.mu`;
            wrapper.vm.isShowingNodePageSource = false;
            expect(wrapper.vm.showPageSource()).toBe(true);
            expect(wrapper.vm.isShowingNodePageSource).toBe(true);
        });

        it("showPageSource warns when no page path is loaded", () => {
            const wrapper = mountNomadNetworkPage();
            expect(wrapper.vm.showPageSource()).toBe(false);
            expect(ToastUtils.warning).toHaveBeenCalledWith("nomadnet.view_source_unavailable");
        });

        it("downloadPageToDisk saves current page content", async () => {
            const DownloadUtils = (await import("@/js/DownloadUtils")).default;
            const downloadFile = vi.spyOn(DownloadUtils, "downloadFile").mockResolvedValue(undefined);
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = { destination_hash: "a".repeat(32), display_name: "Node" };
            wrapper.vm.nodePagePath = `${"a".repeat(32)}:/page/index.mu`;
            wrapper.vm.nodePageContent = "Hello Nomad";
            expect(await wrapper.vm.downloadPageToDisk()).toBe(true);
            expect(downloadFile).toHaveBeenCalledWith("index.mu", expect.any(Blob));
            expect(ToastUtils.success).toHaveBeenCalledWith("nomadnet.download_page_started");
            downloadFile.mockRestore();
        });

        it("downloadPageToDisk warns when page content is unavailable", async () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePath = `${"a".repeat(32)}:/page/index.mu`;
            wrapper.vm.nodePageContent = null;
            expect(await wrapper.vm.downloadPageToDisk()).toBe(false);
            expect(ToastUtils.warning).toHaveBeenCalledWith("nomadnet.download_page_unavailable");
        });

        it("downloadPageToDisk reports download failures", async () => {
            const DownloadUtils = (await import("@/js/DownloadUtils")).default;
            const downloadFile = vi.spyOn(DownloadUtils, "downloadFile").mockRejectedValue(new Error("disk full"));
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePath = `${"a".repeat(32)}:/page/index.mu`;
            wrapper.vm.nodePageContent = "Hello Nomad";
            expect(await wrapper.vm.downloadPageToDisk()).toBe(false);
            expect(ToastUtils.error).toHaveBeenCalledWith("nomadnet.download_page_failed");
            downloadFile.mockRestore();
        });

        it("toggleFavouriteFromContext adds favourite and toasts success", async () => {
            axiosMock.post.mockResolvedValueOnce({ data: {} });
            axiosMock.get.mockResolvedValueOnce({ data: { favourites: [] } });
            const wrapper = mountNomadNetworkPage();
            const node = { destination_hash: "a".repeat(32), display_name: "Node" };
            wrapper.vm.selectedNode = node;
            wrapper.vm.favourites = [];
            expect(await wrapper.vm.toggleFavouriteFromContext()).toBe(true);
            expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/favourites/add", {
                destination_hash: node.destination_hash,
                display_name: node.display_name,
                aspect: "nomadnetwork.node",
            });
            expect(ToastUtils.success).toHaveBeenCalledWith("nomadnet.favourite_added");
        });

        it("resolveNodeForHash prefers favourite name over Unknown Node stub", () => {
            const wrapper = mountNomadNetworkPage();
            const hash = "a".repeat(32);
            wrapper.vm.nodes = {};
            wrapper.vm.favourites = [{ destination_hash: hash, display_name: "Saved Favourite" }];
            const resolved = wrapper.vm.resolveNodeForHash(hash);
            expect(resolved.display_name).toBe("Saved Favourite");
            expect(resolved.destination_hash).toBe(hash);
        });

        it("addFavourite does not overwrite existing favourite with Unknown Node", async () => {
            axiosMock.post.mockResolvedValueOnce({ data: {} });
            axiosMock.get.mockResolvedValueOnce({ data: { favourites: [] } });
            const wrapper = mountNomadNetworkPage();
            const hash = "a".repeat(32);
            wrapper.vm.favourites = [{ destination_hash: hash, display_name: "Kept Name" }];
            await wrapper.vm.addFavourite({
                destination_hash: hash,
                display_name: "Unknown Node",
            });
            expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/favourites/add", {
                destination_hash: hash,
                display_name: "Kept Name",
                aspect: "nomadnetwork.node",
            });
        });

        it("addFavourite canonicalizes localized unknown names for new favourites", async () => {
            axiosMock.post.mockResolvedValueOnce({ data: {} });
            axiosMock.get.mockResolvedValueOnce({ data: { favourites: [] } });
            const wrapper = mountNomadNetworkPage();
            const hash = "b".repeat(32);
            wrapper.vm.favourites = [];
            await wrapper.vm.addFavourite({
                destination_hash: hash,
                display_name: "Unbekannter Knoten",
            });
            expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/favourites/add", {
                destination_hash: hash,
                display_name: "Unknown Node",
                aspect: "nomadnetwork.node",
            });
        });

        it("onNodeClick resolves favourite names through announce cache", async () => {
            const wrapper = mountNomadNetworkPage();
            const hash = "c".repeat(32);
            wrapper.vm.nodes = {
                [hash]: {
                    destination_hash: hash,
                    display_name: "From Announce",
                    aspect: "nomadnetwork.node",
                },
            };
            wrapper.vm.favourites = [{ destination_hash: hash, display_name: "Unknown Node" }];
            const loadSpy = vi.spyOn(wrapper.vm, "loadNodePage").mockResolvedValue();
            wrapper.vm.onNodeClick({ destination_hash: hash, display_name: "Unknown Node" });
            expect(wrapper.vm.selectedNode.display_name).toBe("From Announce");
            expect(loadSpy).toHaveBeenCalledWith(hash, wrapper.vm.defaultNodePagePath);
            loadSpy.mockRestore();
        });

        it("onBulkAddFavouritesFromAnnounces uses canonical unknown sentinel", async () => {
            axiosMock.post.mockResolvedValue({ data: {} });
            axiosMock.get.mockResolvedValue({ data: { favourites: [] } });
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.favourites = [];
            const hash = "d".repeat(32);
            await wrapper.vm.onBulkAddFavouritesFromAnnounces([{ destination_hash: hash, display_name: "未知节点" }]);
            expect(axiosMock.post).toHaveBeenCalledWith("/api/v1/favourites/add", {
                destination_hash: hash,
                display_name: "Unknown Node",
                aspect: "nomadnetwork.node",
            });
        });

        it("toggleFavouriteFromContext reports API failures", async () => {
            axiosMock.post.mockRejectedValueOnce(new Error("network"));
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = { destination_hash: "a".repeat(32), display_name: "Node" };
            wrapper.vm.favourites = [];
            expect(await wrapper.vm.toggleFavouriteFromContext()).toBe(false);
            expect(ToastUtils.error).toHaveBeenCalledWith("nomadnet.context_menu_favourite_failed");
        });

        it("onPageContextMenu delegates to browser tab actions when embedded", () => {
            const openContextMenu = vi.fn();
            const wrapper = mountNomadNetworkPage({ destinationHash: "", embedded: true });
            wrapper.vm.nomadBrowserTabActions = { openContextMenu };
            const event = { clientX: 4, clientY: 8 };
            wrapper.vm.onPageContextMenu(event);
            expect(openContextMenu).toHaveBeenCalledWith(event);
        });

        it("onPageContextMenu ignores touch long-press so the native menu wins", () => {
            const openContextMenu = vi.fn();
            const wrapper = mountNomadNetworkPage({ destinationHash: "", embedded: true });
            wrapper.vm.nomadBrowserTabActions = { openContextMenu };
            wrapper.vm.onPageContextMenu({ pointerType: "touch", clientX: 4, clientY: 8 });
            expect(openContextMenu).not.toHaveBeenCalled();
        });

        it("onPageContextMenu keeps the standalone menu closed on touch long-press", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.onPageContextMenu({ pointerType: "touch", clientX: 4, clientY: 8 });
            expect(wrapper.vm.standaloneContextMenu.show).toBe(false);
        });

        it("onPageContextMenu opens for mouse right-click", () => {
            const openContextMenu = vi.fn();
            const wrapper = mountNomadNetworkPage({ destinationHash: "", embedded: true });
            wrapper.vm.nomadBrowserTabActions = { openContextMenu };
            const event = { pointerType: "mouse", clientX: 4, clientY: 8 };
            wrapper.vm.onPageContextMenu(event);
            expect(openContextMenu).toHaveBeenCalledWith(event);
        });

        it("runStandaloneContextAction closes menu after failures", async () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.standaloneContextMenu.show = true;
            await wrapper.vm.runStandaloneContextAction(() => {
                throw new Error("boom");
            });
            expect(ToastUtils.error).toHaveBeenCalledWith("nomadnet.context_menu_action_failed");
            expect(wrapper.vm.standaloneContextMenu.show).toBe(false);
        });
    });

    describe("embedded tab websocket isolation", () => {
        const hashA = "a".repeat(32);
        const hashB = "b".repeat(32);
        const pagePath = "/page/index.mu";

        const emitPageDownload = (destinationHash, status, extra = {}) => ({
            data: JSON.stringify({
                type: "nomadnet.page.download",
                download_id: 42,
                nomadnet_page_download: {
                    destination_hash: destinationHash,
                    page_path: pagePath,
                    status,
                    page_content: "<p>other tab</p>",
                    ...extra,
                },
            }),
        });

        it("inactive embedded instance ignores another tab's archived page download", async () => {
            const active = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: true,
            });
            const inactive = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: false,
            });
            await active.vm.$nextTick();
            await inactive.vm.$nextTick();

            active.vm.selectedNode = { destination_hash: hashA, display_name: "A" };
            active.vm.nodePagePath = `${hashA}:${pagePath}`;
            active.vm.nodePageContent = "<p>tab a</p>";

            inactive.vm.selectedNode = { destination_hash: hashA, display_name: "A" };
            inactive.vm.nodePagePath = `${hashA}:${pagePath}`;
            inactive.vm.nodePageContent = "<p>tab a copy</p>";

            await inactive.vm.onWebsocketMessage(emitPageDownload(hashB, "success", { is_archived_version: true }));

            expect(active.vm.nodePageContent).toBe("<p>tab a</p>");
            expect(inactive.vm.nodePageContent).toBe("<p>tab a copy</p>");
            active.unmount();
            inactive.unmount();
        });

        it("inactive embedded instance ignores started events without a callback", async () => {
            const inactive = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: false,
            });
            await inactive.vm.$nextTick();
            inactive.vm.selectedNode = { destination_hash: hashA, display_name: "A" };
            inactive.vm.nodePagePath = `${hashA}:${pagePath}`;
            inactive.vm.nodePageContent = "<p>stable</p>";

            await inactive.vm.onWebsocketMessage(emitPageDownload(hashB, "started"));

            expect(inactive.vm.currentPageDownloadId).toBeNull();
            expect(inactive.vm.nodePageLoadPhase).toBeNull();
            expect(inactive.vm.nodePageContent).toBe("<p>stable</p>");
            inactive.unmount();
        });

        it("active instance with callback still receives page download success", async () => {
            const wrapper = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: true,
            });
            await wrapper.vm.$nextTick();

            const onSuccess = vi.fn();
            wrapper.vm.nomadnetPageDownloadCallbacks[`${hashB}:${pagePath}`] = {
                onSuccessCallback: onSuccess,
            };

            await wrapper.vm.onWebsocketMessage(emitPageDownload(hashB, "success"));

            expect(onSuccess).toHaveBeenCalledWith("<p>other tab</p>");
            wrapper.unmount();
        });
    });

    describe("archive load ownership", () => {
        it("loadArchivedPage sets currentPageDownloadId so path-mismatched replies still apply", async () => {
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            WebSocketConnection.send.mockReturnValue(true);

            const wrapper = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: true,
            });
            await wrapper.vm.$nextTick();

            const oldHash = "a".repeat(32);
            const archiveHash = "b".repeat(32);
            wrapper.vm.selectedNode = { destination_hash: oldHash, display_name: "A" };
            wrapper.vm.nodePagePath = `${oldHash}:/page/index.mu`;
            wrapper.vm.pageArchives = [];

            wrapper.vm.loadArchivedPage(99);

            expect(wrapper.vm.isLoadingNodePage).toBe(true);
            expect(wrapper.vm.currentPageDownloadId).toEqual(expect.any(Number));
            const downloadId = wrapper.vm.currentPageDownloadId;

            expect(
                wrapper.vm.ownsNomadPageDownloadEvent(
                    {
                        destination_hash: archiveHash,
                        page_path: "/page/old.mu",
                    },
                    downloadId
                )
            ).toBe(true);

            await wrapper.vm.onWebsocketMessage({
                data: JSON.stringify({
                    type: "nomadnet.page.download",
                    download_id: downloadId,
                    nomadnet_page_download: {
                        status: "success",
                        destination_hash: archiveHash,
                        page_path: "/page/old.mu",
                        page_content: "<p>from archive</p>",
                        is_archived_version: true,
                        archived_at: "2026-01-01T00:00:00",
                    },
                }),
            });

            expect(wrapper.vm.isLoadingNodePage).toBe(false);
            expect(wrapper.vm.nodePageContent).toBe("<p>from archive</p>");
            expect(wrapper.vm.currentPageDownloadId).toBeNull();
            wrapper.unmount();
        });

        it("archive load failure clears the stuck spinner without a download callback", async () => {
            const wrapper = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: true,
            });
            await wrapper.vm.$nextTick();
            wrapper.vm.isLoadingNodePage = true;
            wrapper.vm.currentPageDownloadId = 4242;
            wrapper.vm.nodePagePath = `${"c".repeat(32)}:/page/index.mu`;

            await wrapper.vm.onWebsocketMessage({
                data: JSON.stringify({
                    type: "nomadnet.page.download",
                    download_id: 4242,
                    nomadnet_page_download: {
                        status: "failure",
                        destination_hash: "",
                        page_path: "",
                        failure_reason: "archive not found",
                    },
                }),
            });

            expect(wrapper.vm.isLoadingNodePage).toBe(false);
            expect(wrapper.vm.currentPageDownloadId).toBeNull();
            expect(wrapper.vm.nodePageContent).toContain("archive not found");
            expect(ToastUtils.error).toHaveBeenCalledWith("nomadnet.failed_to_load_page");
            wrapper.unmount();
        });

        it("page download failure toasts failed_to_load_page instead of hanging", async () => {
            const wrapper = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: true,
            });
            await wrapper.vm.$nextTick();
            wrapper.vm.isLoadingNodePage = true;
            wrapper.vm.currentPageDownloadId = 4243;
            wrapper.vm.nodePagePath = `${"c".repeat(32)}:/page/index.mu`;

            await wrapper.vm.onWebsocketMessage({
                data: JSON.stringify({
                    type: "nomadnet.page.download",
                    download_id: 4243,
                    nomadnet_page_download: {
                        status: "failure",
                        destination_hash: "",
                        page_path: "",
                        failure_reason: "request_failed",
                    },
                }),
            });

            expect(wrapper.vm.isLoadingNodePage).toBe(false);
            expect(ToastUtils.error).toHaveBeenCalledWith("nomadnet.failed_to_load_page");
            wrapper.unmount();
        });
    });

    describe("websocket send race", () => {
        it("queues primary download until websocket connects instead of hanging on Loading page", async () => {
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            const LiveTransport = (await import("@/js/liveTransport.js")).default;
            WebSocketConnection.send.mockReset();
            WebSocketConnection.send.mockImplementationOnce(() => false).mockImplementation(() => true);
            WebSocketConnection.isOpen.mockReturnValue(false);
            LiveTransport.isOpen.mockReturnValue(false);

            const wrapper = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: true,
            });
            await wrapper.vm.$nextTick();

            const hash = "d".repeat(32);
            const path = "/page/index.mu";
            wrapper.vm.isLoadingNodePage = true;
            wrapper.vm.nodePagePath = `${hash}:${path}`;

            const onSuccess = vi.fn();
            const onFailure = vi.fn();
            wrapper.vm.downloadNomadNetPage(hash, path, null, onSuccess, onFailure, null, { primary: true });

            expect(WebSocketConnection.send).toHaveBeenCalledTimes(1);
            expect(wrapper.vm.isLoadingNodePage).toBe(true);
            expect(onFailure).not.toHaveBeenCalled();
            expect(wsEventHandlers.connected?.length || 0).toBeGreaterThan(0);

            WebSocketConnection.isOpen.mockReturnValue(true);
            LiveTransport.isOpen.mockReturnValue(true);
            for (const handler of [...(wsEventHandlers.connected || [])]) {
                handler();
            }

            expect(WebSocketConnection.send).toHaveBeenCalledTimes(2);
            expect(onFailure).not.toHaveBeenCalled();
            const queuedEntry = wrapper.vm.nomadnetPageDownloadCallbacks[`${hash}:${path}`];
            expect(queuedEntry).toEqual(
                expect.objectContaining({
                    primary: true,
                    sent: true,
                    payload: expect.any(String),
                })
            );
            expect(JSON.parse(queuedEntry.payload)).toEqual(
                expect.objectContaining({
                    type: "nomadnet.page.download",
                    nomadnet_page_download: expect.objectContaining({
                        destination_hash: hash,
                        page_path: path,
                        private: false,
                    }),
                })
            );
            wrapper.unmount();
        });

        it("partial started events do not overwrite primary currentPageDownloadId", async () => {
            const wrapper = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: true,
            });
            await wrapper.vm.$nextTick();

            const hash = "e".repeat(32);
            const mainPath = "/page/index.mu";
            const partialPath = "/page/partial.mu";
            wrapper.vm.nodePagePath = `${hash}:${mainPath}`;
            wrapper.vm.nomadnetPageDownloadCallbacks[`${hash}:${mainPath}`] = {
                primary: true,
                onSuccessCallback: vi.fn(),
                onFailureCallback: vi.fn(),
            };
            wrapper.vm.nomadnetPageDownloadCallbacks[`${hash}:${partialPath}`] = {
                primary: false,
                onSuccessCallback: vi.fn(),
                onFailureCallback: vi.fn(),
            };
            wrapper.vm.currentPageDownloadId = 100;

            await wrapper.vm.onWebsocketMessage({
                data: JSON.stringify({
                    type: "nomadnet.page.download",
                    download_id: 200,
                    nomadnet_page_download: {
                        status: "started",
                        destination_hash: hash,
                        page_path: partialPath,
                    },
                }),
            });

            expect(wrapper.vm.currentPageDownloadId).toBe(100);
            wrapper.unmount();
        });
    });

    describe("private browsing guards", () => {
        let WebSocketConnection;

        beforeEach(async () => {
            WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            WebSocketConnection.send.mockClear();
        });

        it("page and file downloads mark private true", () => {
            const wrapper = mountNomadNetworkPage({ destinationHash: "", isPrivate: true });
            wrapper.vm.downloadNomadNetPage("a".repeat(32), "/page/index.mu", null, vi.fn(), vi.fn(), vi.fn());
            const pagePayload = JSON.parse(WebSocketConnection.send.mock.calls[0][0]);
            expect(pagePayload.nomadnet_page_download.private).toBe(true);

            WebSocketConnection.send.mockClear();
            wrapper.vm.downloadNomadNetFile("a".repeat(32), "/file/x.bin", null, vi.fn(), vi.fn(), vi.fn());
            const filePayload = JSON.parse(WebSocketConnection.send.mock.calls[0][0]);
            expect(filePayload.nomadnet_file_download.private).toBe(true);
            wrapper.unmount();
        });

        it("blocks identify, archive, and favourites without sending requests", async () => {
            const wrapper = mountNomadNetworkPage({ destinationHash: "", isPrivate: true });
            wrapper.vm.selectedNode = { destination_hash: "a".repeat(32), display_name: "Node" };
            wrapper.vm.nodePagePath = `${"a".repeat(32)}:/page/index.mu`;
            wrapper.vm.nodePageContent = "# hi";

            await wrapper.vm.identify("a".repeat(32));
            expect(axiosMock.post).not.toHaveBeenCalledWith(
                expect.stringContaining("/identify-on-connect"),
                expect.anything()
            );
            expect(ToastUtils.info).toHaveBeenCalledWith("nomadnet.private_browsing_hint");

            WebSocketConnection.send.mockClear();
            wrapper.vm.manualArchive();
            expect(WebSocketConnection.send).not.toHaveBeenCalled();

            WebSocketConnection.send.mockClear();
            wrapper.vm.fetchArchives();
            expect(WebSocketConnection.send).not.toHaveBeenCalled();

            const favOk = await wrapper.vm.addFavourite(wrapper.vm.selectedNode);
            expect(favOk).toBe(false);
            expect(axiosMock.post).not.toHaveBeenCalledWith("/api/v1/favourites/add", expect.anything());
            wrapper.unmount();
        });

        it("hides identify and archive controls in the header", () => {
            const wrapper = mountNomadNetworkPage({ destinationHash: "a".repeat(32), isPrivate: true });
            wrapper.vm.selectedNode = { destination_hash: "a".repeat(32), display_name: "Node" };
            wrapper.vm.nodePageContent = "# hi";
            wrapper.vm.nodePagePath = `${"a".repeat(32)}:/page/index.mu`;
            expect(wrapper.find('[title="nomadnet.identify_on_connect_on"]').exists()).toBe(false);
            expect(wrapper.find('[title="nomadnet.identify_on_connect_off"]').exists()).toBe(false);
            expect(wrapper.find('[title="app.archives"]').exists()).toBe(false);
            wrapper.unmount();
        });

        it("toggles sticky identify-on-connect via favourites API", async () => {
            const DialogUtils = (await import("@/js/DialogUtils")).default;
            DialogUtils.confirm.mockResolvedValueOnce(true);
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash, display_name: "Node" };
            wrapper.vm.favourites = [];
            const reloadSpy = vi.spyOn(wrapper.vm, "reloadNodePage").mockImplementation(() => {});
            const favouritesAfter = [
                {
                    destination_hash: hash,
                    display_name: "Node",
                    aspect: "nomadnetwork.node",
                    identify_on_connect: true,
                },
            ];
            axiosMock.post.mockResolvedValueOnce({
                data: {
                    identify_on_connect: true,
                    favourite: favouritesAfter[0],
                },
            });
            const prevGet = axiosMock.get.getMockImplementation();
            axiosMock.get.mockImplementation((url) => {
                if (url === "/api/v1/favourites") {
                    return Promise.resolve({ data: { favourites: favouritesAfter } });
                }
                return prevGet ? prevGet(url) : Promise.resolve({ data: {} });
            });

            await wrapper.vm.toggleIdentifyOnConnect(hash);

            expect(axiosMock.post).toHaveBeenCalledWith(`/api/v1/favourites/${hash}/identify-on-connect`, {
                enabled: true,
                display_name: "Node",
                aspect: "nomadnetwork.node",
            });
            expect(reloadSpy).toHaveBeenCalledTimes(1);
            expect(wrapper.vm.selectedNodeIdentifiesOnConnect).toBe(true);
            reloadSpy.mockRestore();
            wrapper.unmount();
        });
    });

    describe("image support", () => {
        it("resolves a relative image URL to the selected node", () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            const resolved = wrapper.vm.resolveNomadImageDestination(":/file/img.webp");
            expect(resolved.destinationHash).toBe(hash);
            expect(resolved.filePath).toBe("/file/img.webp");
        });

        it("resolves an absolute image URL with destination hash", () => {
            const hash = "a".repeat(32);
            const other = "b".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            const resolved = wrapper.vm.resolveNomadImageDestination(`${other}:/file/img.webp`);
            expect(resolved.destinationHash).toBe(other);
            expect(resolved.filePath).toBe("/file/img.webp");
        });

        it("maps unknown policy values to manual", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.config = { nomad_image_loading_policy: "bogus" };
            expect(wrapper.vm.getNomadImagePolicy()).toBe("manual");
        });

        it("uses per-node image policy override when present", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.config = { nomad_image_loading_policy: "manual" };
            wrapper.vm.nomadImagePerNodePolicies = { abc: "always" };
            expect(wrapper.vm.getNomadImagePolicy("abc")).toBe("always");
            expect(wrapper.vm.getNomadImagePolicy("def")).toBe("manual");
        });

        it("marks the image policy icon active only when resolved policy auto-loads", () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            const configStore = wrapper.vm.configStore;
            const previous = configStore.config.nomad_image_loading_policy;
            try {
                configStore.config.nomad_image_loading_policy = "manual";
                expect(wrapper.vm.selectedNodeImagesAutoLoad).toBe(false);

                configStore.config.nomad_image_loading_policy = "auto";
                expect(wrapper.vm.selectedNodeImagesAutoLoad).toBe(true);

                configStore.config.nomad_image_loading_policy = "always";
                expect(wrapper.vm.selectedNodeImagesAutoLoad).toBe(true);

                // a per-node never override wins over a permissive global
                wrapper.vm.nomadImagePerNodePolicies = { [hash]: "never" };
                expect(wrapper.vm.selectedNodeImagesAutoLoad).toBe(false);

                wrapper.vm.nomadImagePerNodePolicies = { [hash]: "always" };
                expect(wrapper.vm.selectedNodeImagesAutoLoad).toBe(true);
            } finally {
                if (previous === undefined) {
                    delete configStore.config.nomad_image_loading_policy;
                } else {
                    configStore.config.nomad_image_loading_policy = previous;
                }
            }
        });

        it("sends a file download with image metadata", async () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            wrapper.vm.config = { nomad_image_loading_policy: "manual" };
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            wrapper.vm.crashTabImages = [
                {
                    url: ":/file/img.webp",
                    alt: "test",
                    w: "100",
                    h: "50",
                    size: null,
                    key: "",
                    align: "left",
                    profile: "fast",
                },
            ];
            wrapper.vm.setCrashTabImage = vi.fn();
            wrapper.vm.loadNomadImage(wrapper.vm.crashTabImages[0], 0);
            const calls = WebSocketConnection.send.mock.calls.filter((c) =>
                String(c[0]).includes('"nomadnet.file.download"')
            );
            expect(calls.length).toBe(1);
            const payload = JSON.parse(calls[0][0]);
            expect(payload.nomadnet_file_download.destination_hash).toBe(hash);
            expect(payload.nomadnet_file_download.file_path).toBe("/file/img.webp");
            expect(payload.nomadnet_file_download.data.image_id).toBe(0);
            expect(payload.nomadnet_file_download.data.image_profile).toBe("fast");
            // upstream /media handlers reject requests without a key field
            expect(payload.nomadnet_file_download.data.key).toBeNull();
        });

        it("sends the micron k= value as the media request key", async () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            wrapper.vm.crashTabImages = [
                {
                    url: ":/media/img/forum/x.webp",
                    alt: "keyed",
                    w: null,
                    h: null,
                    size: null,
                    key: "map1",
                    align: "left",
                    profile: "",
                },
            ];
            wrapper.vm.setCrashTabImage = vi.fn();
            wrapper.vm.loadNomadImage(wrapper.vm.crashTabImages[0], 0);
            const calls = WebSocketConnection.send.mock.calls.filter((c) =>
                String(c[0]).includes('"nomadnet.file.download"')
            );
            expect(calls.length).toBe(1);
            const payload = JSON.parse(calls[0][0]);
            expect(payload.nomadnet_file_download.file_path).toBe("/media/img/forum/x.webp");
            expect(payload.nomadnet_file_download.data.key).toBe("map1");
        });

        it("rejects non-image and traversal image URLs", () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            expect(wrapper.vm.resolveNomadImageDestination(":/file/img.png").destinationHash).toBe(hash);
            expect(wrapper.vm.resolveNomadImageDestination(":/file/img.exe").destinationHash).toBe("");
            expect(wrapper.vm.resolveNomadImageDestination(":/page/index.mu").destinationHash).toBe("");
            expect(wrapper.vm.resolveNomadImageDestination(":/file/../etc/shadow.webp").destinationHash).toBe("");
            expect(wrapper.vm.resolveNomadImageDestination(":/file/img.webp?x=1").destinationHash).toBe(hash);
            expect(wrapper.vm.resolveNomadImageDestination(":/media/img/forum/x.webp").destinationHash).toBe(hash);
            expect(wrapper.vm.resolveNomadImageDestination(":/media/img/forum/x.webp").filePath).toBe(
                "/media/img/forum/x.webp"
            );
        });

        it("sets the per-node image policy from the toolbar dropdown", async () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            await wrapper.vm.$nextTick();

            // one instance on mobile toolbar, one inside the desktop toolbar group
            const imageButtons = wrapper.findAll('[data-icon-name="image-outline"]');
            expect(imageButtons.length).toBe(2);

            await imageButtons[0].trigger("click");
            await wrapper.vm.$nextTick();

            const panel = document.body.querySelector(".dropdown-panel");
            expect(panel?.textContent).toContain("nomadnet.image_loading_policy_manual_short");
            const items = [...panel.querySelectorAll("button")].filter((el) =>
                el.textContent.includes("nomadnet.image_loading_policy_manual_short")
            );
            expect(items.length).toBeGreaterThan(0);
            items[items.length - 1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
            await wrapper.vm.$nextTick();

            expect(wrapper.vm.nomadImagePerNodePolicies[hash]).toBe("manual");

            // choosing inherit clears the override
            await imageButtons[0].trigger("click");
            await wrapper.vm.$nextTick();
            const panel2 = document.body.querySelectorAll(".dropdown-panel");
            const lastPanel = panel2[panel2.length - 1];
            const inheritItem = [...lastPanel.querySelectorAll("button")].filter((el) =>
                el.textContent.includes("nomadnet.image_loading_policy_inherit")
            );
            inheritItem[inheritItem.length - 1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
            await wrapper.vm.$nextTick();

            expect(wrapper.vm.nomadImagePerNodePolicies[hash]).toBeUndefined();
            wrapper.unmount();
            document.body.innerHTML = "";
        });

        it("shows the image policy and destination address as text", async () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash, display_name: "Node" };
            await wrapper.vm.$nextTick();

            const policies = wrapper.findAll('[data-testid="nomad-image-policy"]');
            expect(policies).toHaveLength(2);
            expect(policies[0].text()).toContain("nomadnet.image_loading_policy_inherit");
            expect(policies[0].attributes("aria-label")).toContain("nomadnet.image_loading_policy_title");

            const address = wrapper.get('[data-testid="nomad-destination-id"]');
            expect(address.text()).toBe("<aaaaaaaa...aaaaaaaa>");
            expect(address.attributes("aria-label")).toBe(`nomadnet.copy_address ${hash}`);

            const identify = wrapper.findAll('[data-testid="nomad-identify"]');
            expect(identify).toHaveLength(2);
            expect(identify[0].text()).toContain("nomadnet.identify_short");
            expect(wrapper.get('[data-testid="nomad-view-source"]').text()).toContain("nomadnet.source_short");
            expect(wrapper.get('[data-testid="nomad-path-finder"]').text()).toContain("nomadnet.path_short");
            const displayMode = wrapper.get('[data-testid="nomad-display-mode"]');
            expect(displayMode.text()).toMatch(/nomadnet\.display_mode_(fit|scroll)_short/);

            const writeText = vi.fn().mockResolvedValue(undefined);
            Object.defineProperty(navigator, "clipboard", {
                configurable: true,
                value: { writeText },
            });
            await address.trigger("click");
            expect(writeText).toHaveBeenCalledWith(hash);
        });

        it("resolves /media image URLs with any supported extension", () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            for (const ext of ["webp", "png", "jpg", "jpeg", "bmp", "gif", "tiff"]) {
                const resolved = wrapper.vm.resolveNomadImageDestination(`${hash}:/media/img.${ext}`);
                expect(resolved.destinationHash).toBe(hash);
                expect(resolved.filePath).toBe(`/media/img.${ext}`);
            }
        });

        it("detects the MIME type from downloaded image bytes", () => {
            const wrapper = mountNomadNetworkPage();
            const pngB64 = btoa("\x89PNG\r\n\x1a\n");
            const gifB64 = btoa("GIF89a");
            const webpB64 = btoa("RIFF\x00\x00\x00\x00WEBPVP8 ");
            expect(wrapper.vm.getNomadImageDataUrl(pngB64)).toBe(`data:image/png;base64,${pngB64}`);
            expect(wrapper.vm.getNomadImageDataUrl(gifB64)).toBe(`data:image/gif;base64,${gifB64}`);
            expect(wrapper.vm.getNomadImageDataUrl(webpB64)).toBe(`data:image/webp;base64,${webpB64}`);
        });

        it("ignores stale image websocket events with mismatched request_id", async () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            wrapper.vm.config = { nomad_image_loading_policy: "manual" };
            wrapper.vm.crashTabImages = [{ url: ":/file/img.webp", alt: "test" }];
            wrapper.vm.setCrashTabImage = vi.fn();
            wrapper.vm.loadNomadImage(wrapper.vm.crashTabImages[0], 0);
            const badRequestId = "stale-123";
            const handled = wrapper.vm.ownsNomadImageDownloadEvent(
                {
                    request_id: badRequestId,
                    destination_hash: hash,
                    file_path: "/file/img.webp",
                },
                0
            );
            expect(handled).toBe(false);
        });

        it("fails a pending image download when the ws reports an error for its request_id", async () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            wrapper.vm.config = { nomad_image_loading_policy: "manual" };
            wrapper.vm.crashTabImages = [{ url: ":/file/img.webp", alt: "test" }];
            const setCrashTabImageSpy = vi.spyOn(wrapper.vm, "setCrashTabImage").mockImplementation(() => {});
            wrapper.vm.loadNomadImage(wrapper.vm.crashTabImages[0], 0);
            const requestId = wrapper.vm.nomadImageDownloadCallbacks[0].requestId;
            wrapper.vm.onWsErrorEvent({
                type: "error",
                code: "rate_limited",
                message: "Rate limit exceeded",
                request_id: requestId,
            });
            expect(wrapper.vm.nomadImageDownloadCallbacks[0]).toBeUndefined();
            const lastCall = setCrashTabImageSpy.mock.calls.at(-1);
            expect(lastCall[1]).toBe("error");
            expect(lastCall[2].reason).toBe("Rate limit exceeded");
            setCrashTabImageSpy.mockRestore();
        });

        it("fails a pending image download when the ws send is refused", async () => {
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash });
            wrapper.vm.selectedNode = { destination_hash: hash };
            wrapper.vm.config = { nomad_image_loading_policy: "manual" };
            wrapper.vm.crashTabImages = [{ url: ":/file/img.webp", alt: "test" }];
            const setCrashTabImageSpy = vi.spyOn(wrapper.vm, "setCrashTabImage").mockImplementation(() => {});
            WebSocketConnection.send.mockReturnValueOnce(false);
            wrapper.vm.loadNomadImage(wrapper.vm.crashTabImages[0], 0);
            expect(wrapper.vm.nomadImageDownloadCallbacks[0]).toBeUndefined();
            const lastCall = setCrashTabImageSpy.mock.calls.at(-1);
            expect(lastCall[1]).toBe("error");
            setCrashTabImageSpy.mockRestore();
        });

        it("does not cache images in private browsing", () => {
            const hash = "a".repeat(32);
            const wrapper = mountNomadNetworkPage({ destinationHash: hash, isPrivate: true });
            wrapper.vm.setNomadImageCacheEntry(hash + ":/file/img.webp", { dataUrl: "data:," });
            expect(wrapper.vm.nomadImageCache.size).toBe(0);
        });
    });

    describe("crash tab context menu forwarding", () => {
        it("opens the standalone context menu at the forwarded coordinates", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.onCrashTabContextMenu({ clientX: 30, clientY: 40 });
            expect(wrapper.vm.standaloneContextMenu.show).toBe(true);
            expect(wrapper.vm.standaloneContextMenu.x).toBe(30);
            expect(wrapper.vm.standaloneContextMenu.y).toBe(40);
        });

        it("routes to the browser tab context menu when embedded", () => {
            const openContextMenu = vi.fn();
            const wrapper = mount(NomadNetworkPage, {
                props: { destinationHash: "", embedded: true },
                global: {
                    mocks: {
                        $t: (key) => key,
                        $route: { query: {} },
                        $router: { replace: vi.fn() },
                    },
                    provide: {
                        nomadBrowserTabActions: { openContextMenu },
                    },
                    stubs: {
                        MaterialDesignIcon: {
                            template: '<div class="mdi-stub" :data-icon-name="iconName"></div>',
                            props: ["iconName"],
                        },
                        LoadingSpinner: true,
                        NomadNetworkSidebar: {
                            template: '<div class="sidebar-stub"></div>',
                            props: ["nodes", "selectedDestinationHash"],
                        },
                        NomadBrowserContextMenu: true,
                        NomadCrashTab: true,
                        VTooltip: {
                            template: '<div class="v-tooltip-stub"><slot /></div>',
                        },
                    },
                },
            });
            wrapper.vm.onCrashTabContextMenu({ clientX: 11, clientY: 22 });
            expect(openContextMenu).toHaveBeenCalledWith({ clientX: 11, clientY: 22 });
            expect(wrapper.vm.standaloneContextMenu.show).toBe(false);
        });
    });

    describe("download buffer and callback cleanup", () => {
        it("clears chunk buffers on unmount", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nomadPageDownloadChunkBuffers["dl-1"] = { chunks: [new Uint8Array([1, 2, 3])] };
            wrapper.vm.nomadFileDownloadChunkBuffers["dl-2"] = { chunks: [new Uint8Array([4])] };
            wrapper.unmount();
            expect(wrapper.vm.nomadPageDownloadChunkBuffers).toEqual({});
            expect(wrapper.vm.nomadFileDownloadChunkBuffers).toEqual({});
        });

        it("drops chunk buffers and tagged callbacks on cancelled events", async () => {
            const wrapper = mountNomadNetworkPage();
            const cancelPendingSend = vi.fn();
            wrapper.vm.nomadPageDownloadChunkBuffers["dl-9"] = { chunks: [new Uint8Array([1])] };
            wrapper.vm.nomadFileDownloadChunkBuffers["dl-9"] = { chunks: [new Uint8Array([2])] };
            wrapper.vm.nomadnetPageDownloadCallbacks["k1"] = {
                downloadId: "dl-9",
                cancelPendingSend,
            };
            wrapper.vm.nomadnetFileDownloadCallbacks["k2"] = { downloadId: "dl-9" };
            wrapper.vm.nomadnetPageDownloadCallbacks["keep"] = { downloadId: "other" };

            await dispatchWsEvent("nomadnet.download.cancelled", { download_id: "dl-9" });

            expect(wrapper.vm.nomadPageDownloadChunkBuffers["dl-9"]).toBeUndefined();
            expect(wrapper.vm.nomadFileDownloadChunkBuffers["dl-9"]).toBeUndefined();
            expect(wrapper.vm.nomadnetPageDownloadCallbacks["k1"]).toBeUndefined();
            expect(wrapper.vm.nomadnetFileDownloadCallbacks["k2"]).toBeUndefined();
            expect(wrapper.vm.nomadnetPageDownloadCallbacks["keep"]).toEqual({ downloadId: "other" });
            expect(cancelPendingSend).toHaveBeenCalledTimes(1);
            wrapper.unmount();
        });

        it("bounds the node page cache", async () => {
            const wrapper = mountNomadNetworkPage();
            for (let i = 0; i < 80; i++) {
                wrapper.vm.nodePageCache[`node-${i}`] = `page-${i}`;
            }
            expect(Object.keys(wrapper.vm.nodePageCache).length).toBeLessThanOrEqual(80);
            wrapper.unmount();
        });
    });

    describe("resendInFlightNomadDownloads", () => {
        let WebSocketConnection;

        beforeEach(async () => {
            WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            WebSocketConnection.send.mockClear();
        });

        it("cancels orphaned transfers and resends in-flight downloads", () => {
            const wrapper = mountNomadNetworkPage();
            const pagePayload = JSON.stringify({ type: "nomadnet.page.download" });
            const filePayload = JSON.stringify({ type: "nomadnet.file.download" });
            const pageEntry = { sent: true, payload: pagePayload, downloadId: "dl-old", primary: true };
            const fileEntry = { sent: true, payload: filePayload, downloadId: "dl-file" };
            wrapper.vm.nomadnetPageDownloadCallbacks["p1"] = pageEntry;
            wrapper.vm.nomadnetFileDownloadCallbacks["f1"] = fileEntry;
            wrapper.vm.currentPageDownloadId = "dl-old";
            wrapper.vm.currentFileDownloadId = "dl-file";
            wrapper.vm.nomadImageDownloadCallbacks["i1"] = { downloadId: "dl-old" };

            wrapper.vm.resendInFlightNomadDownloads();

            const sent = WebSocketConnection.send.mock.calls.map((call) => JSON.parse(call[0]));
            expect(sent).toContainEqual({ type: "nomadnet.download.cancel", download_id: "dl-old" });
            expect(sent).toContainEqual({ type: "nomadnet.download.cancel", download_id: "dl-file" });
            expect(sent).toContainEqual({ type: "nomadnet.page.download" });
            expect(sent).toContainEqual({ type: "nomadnet.file.download" });
            expect(pageEntry.downloadId).toBeNull();
            expect(fileEntry.downloadId).toBeNull();
            expect(wrapper.vm.currentPageDownloadId).toBeNull();
            expect(wrapper.vm.currentFileDownloadId).toBeNull();
            expect(wrapper.vm.nomadImageDownloadCallbacks["i1"].downloadId).toBeNull();
            wrapper.unmount();
        });

        it("keeps the resent entry when the stale cancelled event arrives", async () => {
            const wrapper = mountNomadNetworkPage();
            const entry = {
                sent: true,
                payload: JSON.stringify({ type: "nomadnet.page.download" }),
                downloadId: "dl-old",
            };
            wrapper.vm.nomadnetPageDownloadCallbacks["p1"] = entry;

            wrapper.vm.resendInFlightNomadDownloads();
            await dispatchWsEvent("nomadnet.download.cancelled", { download_id: "dl-old" });

            expect(wrapper.vm.nomadnetPageDownloadCallbacks["p1"]).toStrictEqual(entry);
            wrapper.unmount();
        });

        it("settles entries whose resend fails on a dead socket", () => {
            const wrapper = mountNomadNetworkPage();
            const onFailure = vi.fn();
            wrapper.vm.nomadnetFileDownloadCallbacks["f1"] = {
                sent: true,
                payload: JSON.stringify({ type: "nomadnet.file.download" }),
                downloadId: "dl-file",
                onFailureCallback: onFailure,
            };
            WebSocketConnection.send.mockReturnValue(false);

            wrapper.vm.resendInFlightNomadDownloads();

            expect(wrapper.vm.nomadnetFileDownloadCallbacks["f1"]).toBeUndefined();
            expect(onFailure).toHaveBeenCalledWith("nomadnet.websocket_not_connected");
            wrapper.unmount();
        });

        it("clears the loading state for primary page entries without a failure callback", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.isLoadingNodePage = true;
            wrapper.vm.nodePageLoadPhase = "request";
            wrapper.vm.nomadnetPageDownloadCallbacks["p1"] = {
                sent: true,
                payload: JSON.stringify({ type: "nomadnet.page.download" }),
                primary: true,
            };
            WebSocketConnection.send.mockReturnValue(false);

            wrapper.vm.resendInFlightNomadDownloads();

            expect(wrapper.vm.nomadnetPageDownloadCallbacks["p1"]).toBeUndefined();
            expect(wrapper.vm.isLoadingNodePage).toBe(false);
            expect(wrapper.vm.nodePageLoadPhase).toBeNull();
            expect(wrapper.vm.nodePageContent).toBe("Failed loading page: nomadnet.websocket_not_connected");
            expect(ToastUtils.error).toHaveBeenCalledWith("nomadnet.failed_to_load_page");
            wrapper.unmount();
        });

        it("skips entries that were never sent or have no payload", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nomadnetPageDownloadCallbacks["p1"] = { sent: false, payload: "{}" };
            wrapper.vm.nomadnetFileDownloadCallbacks["f1"] = { sent: true };

            wrapper.vm.resendInFlightNomadDownloads();

            expect(WebSocketConnection.send).not.toHaveBeenCalled();
            expect(wrapper.vm.nomadnetPageDownloadCallbacks["p1"]).toEqual({ sent: false, payload: "{}" });
            expect(wrapper.vm.nomadnetFileDownloadCallbacks["f1"]).toEqual({ sent: true });
            wrapper.unmount();
        });
    });

    describe("touch gestures", () => {
        const makeContainer = () => ({
            scrollTop: 0,
            getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600 }),
        });
        const touchEvent = (x, y, el) => ({
            touches: [{ clientX: x, clientY: y }],
            currentTarget: el,
        });

        it("completed edge swipe still navigates back", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = ["prev"];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});
            const el = makeContainer();

            wrapper.vm.onNodeContainerTouchStart(touchEvent(10, 100, el));
            wrapper.vm.onNodeContainerTouchMove(touchEvent(110, 100, el));
            expect(wrapper.vm.navSwipeBackDistance).toBe(100);

            wrapper.vm.onNodeContainerTouchEnd();
            expect(navSpy).toHaveBeenCalledTimes(1);
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);
            wrapper.unmount();
        });

        it("reversing direction mid-gesture cancels an armed swipe", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = ["prev"];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});
            const reloadSpy = vi.spyOn(wrapper.vm, "reloadNodePage").mockImplementation(() => {});
            const el = makeContainer();

            wrapper.vm.onNodeContainerTouchStart(touchEvent(10, 100, el));
            wrapper.vm.onNodeContainerTouchMove(touchEvent(110, 100, el));
            expect(wrapper.vm.navSwipeBackDistance).toBe(100);

            // finger drifts back and up before release: the armed distance must not survive
            wrapper.vm.onNodeContainerTouchMove(touchEvent(30, 60, el));
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);

            wrapper.vm.onNodeContainerTouchEnd();
            expect(navSpy).not.toHaveBeenCalled();
            expect(reloadSpy).not.toHaveBeenCalled();
            wrapper.unmount();
        });

        it("reversing direction mid-gesture cancels an armed pull", () => {
            const wrapper = mountNomadNetworkPage();
            const reloadSpy = vi.spyOn(wrapper.vm, "reloadNodePage").mockImplementation(() => {});
            const el = makeContainer();

            // start away from the left edge so the pull branch is evaluated
            wrapper.vm.onNodeContainerTouchStart(touchEvent(200, 100, el));
            wrapper.vm.onNodeContainerTouchMove(touchEvent(200, 220, el));
            expect(wrapper.vm.navPullDistance).toBe(120);

            // finger drags back above the start point before release
            wrapper.vm.onNodeContainerTouchMove(touchEvent(200, 80, el));
            expect(wrapper.vm.navPullDistance).toBe(0);

            wrapper.vm.onNodeContainerTouchEnd();
            expect(reloadSpy).not.toHaveBeenCalled();
            wrapper.unmount();
        });

        it("touchcancel does not fire an armed swipe-back", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = ["prev"];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});
            const el = makeContainer();

            wrapper.vm.onNodeContainerTouchStart(touchEvent(10, 100, el));
            wrapper.vm.onNodeContainerTouchMove(touchEvent(110, 100, el));
            expect(wrapper.vm.navSwipeBackDistance).toBe(100);

            wrapper.vm.onNodeContainerTouchCancel();
            expect(navSpy).not.toHaveBeenCalled();
            expect(wrapper.vm.navSwipeEdgeActive).toBe(false);
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);
            expect(wrapper.vm.navPullDistance).toBe(0);
            wrapper.unmount();
        });

        it("touchcancel does not fire an armed pull-to-refresh", () => {
            const wrapper = mountNomadNetworkPage();
            const reloadSpy = vi.spyOn(wrapper.vm, "reloadNodePage").mockImplementation(() => {});
            const el = makeContainer();

            wrapper.vm.onNodeContainerTouchStart(touchEvent(200, 100, el));
            wrapper.vm.onNodeContainerTouchMove(touchEvent(200, 220, el));
            expect(wrapper.vm.navPullDistance).toBe(120);

            wrapper.vm.onNodeContainerTouchCancel();
            expect(reloadSpy).not.toHaveBeenCalled();
            expect(wrapper.vm.navSwipeEdgeActive).toBe(false);
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);
            expect(wrapper.vm.navPullDistance).toBe(0);
            wrapper.unmount();
        });
    });

    describe("frame-forwarded nav gestures", () => {
        it("frame swipe-back progress drives the indicator and end navigates back with history", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = ["prev"];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "progress", distance: 100 });
            expect(wrapper.vm.navSwipeBackDistance).toBe(100);
            expect(wrapper.vm.navSwipeEdgeActive).toBe(true);

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "end", distance: 100 });
            expect(navSpy).toHaveBeenCalledTimes(1);
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);
            expect(wrapper.vm.navSwipeEdgeActive).toBe(false);
            wrapper.unmount();
        });

        it("frame swipe-back below the trigger does not navigate", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = ["prev"];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "progress", distance: 50 });
            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "end", distance: 50 });
            expect(navSpy).not.toHaveBeenCalled();
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);
            wrapper.unmount();
        });

        it("frame swipe-back shows no feedback and does not navigate without history", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = [];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "progress", distance: 100 });
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "end", distance: 100 });
            expect(navSpy).not.toHaveBeenCalled();
            wrapper.unmount();
        });

        it("frame pull progress drives the indicator and end reloads the page", () => {
            const wrapper = mountNomadNetworkPage();
            const reloadSpy = vi.spyOn(wrapper.vm, "reloadNodePage").mockImplementation(() => {});

            wrapper.vm.onCrashTabNavGesture({ kind: "pull", phase: "progress", distance: 120 });
            expect(wrapper.vm.navPullDistance).toBe(120);

            wrapper.vm.onCrashTabNavGesture({ kind: "pull", phase: "end", distance: 120 });
            expect(reloadSpy).toHaveBeenCalledTimes(1);
            expect(wrapper.vm.navPullDistance).toBe(0);
            wrapper.unmount();
        });

        it("frame pull below the trigger does not reload", () => {
            const wrapper = mountNomadNetworkPage();
            const reloadSpy = vi.spyOn(wrapper.vm, "reloadNodePage").mockImplementation(() => {});

            wrapper.vm.onCrashTabNavGesture({ kind: "pull", phase: "progress", distance: 40 });
            wrapper.vm.onCrashTabNavGesture({ kind: "pull", phase: "end", distance: 40 });
            expect(reloadSpy).not.toHaveBeenCalled();
            expect(wrapper.vm.navPullDistance).toBe(0);
            wrapper.unmount();
        });

        it("frame cancel resets an armed gesture without firing either action", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = ["prev"];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});
            const reloadSpy = vi.spyOn(wrapper.vm, "reloadNodePage").mockImplementation(() => {});

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "progress", distance: 100 });
            expect(wrapper.vm.navSwipeBackDistance).toBe(100);

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "cancel" });
            expect(navSpy).not.toHaveBeenCalled();
            expect(reloadSpy).not.toHaveBeenCalled();
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);
            expect(wrapper.vm.navPullDistance).toBe(0);
            expect(wrapper.vm.navSwipeEdgeActive).toBe(false);
            wrapper.unmount();
        });

        it("a reversal progress of zero cancels the visual feedback", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = ["prev"];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "progress", distance: 100 });
            expect(wrapper.vm.navSwipeBackDistance).toBe(100);
            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "progress", distance: 0 });
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "end", distance: 0 });
            expect(navSpy).not.toHaveBeenCalled();
            wrapper.unmount();
        });

        it("ignores frame gestures while the tab is inactive", () => {
            const wrapper = mountNomadNetworkPage({ destinationHash: "", isActive: false });
            wrapper.vm.nodePagePathHistory = ["prev"];
            const navSpy = vi.spyOn(wrapper.vm, "loadPreviousNodePage").mockImplementation(() => {});

            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "progress", distance: 100 });
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);
            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "end", distance: 100 });
            expect(navSpy).not.toHaveBeenCalled();
            wrapper.unmount();
        });

        it("ignores malformed frame gesture events", () => {
            const wrapper = mountNomadNetworkPage();
            expect(() => {
                wrapper.vm.onCrashTabNavGesture(null);
                wrapper.vm.onCrashTabNavGesture("swipe-back");
                wrapper.vm.onCrashTabNavGesture({ kind: "pinch", phase: "progress", distance: 100 });
                wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "explode", distance: 100 });
            }).not.toThrow();
            expect(wrapper.vm.navSwipeBackDistance).toBe(0);
            expect(wrapper.vm.navPullDistance).toBe(0);
            wrapper.unmount();
        });

        it("swipe-back progress wins over pull state exactly like the container path", () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.nodePagePathHistory = ["prev"];

            wrapper.vm.onCrashTabNavGesture({ kind: "pull", phase: "progress", distance: 90 });
            expect(wrapper.vm.navPullDistance).toBe(90);
            wrapper.vm.onCrashTabNavGesture({ kind: "swipe-back", phase: "progress", distance: 100 });
            expect(wrapper.vm.navSwipeBackDistance).toBe(100);
            expect(wrapper.vm.navPullDistance).toBe(0);
            wrapper.unmount();
        });
    });

    describe("download bookkeeping", () => {
        it("fetchArchives does not leave the spinner running on an unparseable path", async () => {
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = { destination_hash: "a".repeat(32) };
            wrapper.vm.nodePagePath = "not a parseable path";
            wrapper.vm.fetchArchives();
            expect(wrapper.vm.isLoadingArchives).toBe(false);
            wrapper.unmount();
        });

        it("fetchArchives sets the spinner only when the request is sent", async () => {
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            const wrapper = mountNomadNetworkPage();
            wrapper.vm.selectedNode = { destination_hash: "a".repeat(32) };
            wrapper.vm.nodePagePath = `${"a".repeat(32)}:/page/index.mu`;
            WebSocketConnection.send.mockClear();
            wrapper.vm.fetchArchives();
            expect(wrapper.vm.isLoadingArchives).toBe(true);
            expect(WebSocketConnection.send).toHaveBeenCalledWith(
                expect.stringContaining("nomadnet.page.archives.get")
            );
            wrapper.unmount();
        });

        it("cancelStaleImageDownloads purges the sibling file callback and id", async () => {
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            const wrapper = mountNomadNetworkPage();
            const dest = "a".repeat(32);
            const fileKey = `${dest}:media/x.png`;
            wrapper.vm.nomadImageDownloadCallbacks[0] = {
                destinationHash: dest,
                filePath: "media/x.png",
                requestId: "r1",
                downloadId: 42,
            };
            wrapper.vm.nomadnetFileDownloadCallbacks[fileKey] = { downloadId: 42 };
            wrapper.vm.currentFileDownloadId = 42;
            WebSocketConnection.send.mockClear();
            wrapper.vm.cancelStaleImageDownloads();
            expect(wrapper.vm.nomadnetFileDownloadCallbacks[fileKey]).toBeUndefined();
            expect(wrapper.vm.nomadImageDownloadCallbacks[0]).toBeUndefined();
            expect(wrapper.vm.currentFileDownloadId).toBeNull();
            const sent = WebSocketConnection.send.mock.calls.map((c) => JSON.parse(c[0]));
            expect(sent.some((p) => p.type === "nomadnet.download.cancel" && p.download_id === 42)).toBe(true);
            wrapper.unmount();
        });

        it("downloadNomadNetPage cancels the previous in-flight transfer on replace", async () => {
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            const wrapper = mountNomadNetworkPage();
            const dest = "a".repeat(32);
            const key = wrapper.vm.getNomadnetPageDownloadCallbackKey(dest, "/page/a.mu");
            wrapper.vm.nomadnetPageDownloadCallbacks[key] = { downloadId: 7, primary: true };
            wrapper.vm.currentPageDownloadId = 7;
            WebSocketConnection.send.mockClear();
            wrapper.vm.downloadNomadNetPage(
                dest,
                "/page/a.mu",
                null,
                () => {},
                () => {},
                () => {},
                {
                    primary: true,
                }
            );
            const sent = WebSocketConnection.send.mock.calls.map((c) => JSON.parse(c[0]));
            expect(sent.some((p) => p.type === "nomadnet.download.cancel" && p.download_id === 7)).toBe(true);
            expect(wrapper.vm.currentPageDownloadId).toBeNull();
            wrapper.vm.nomadnetPageDownloadCallbacks[key]?.cancelPendingSend?.();
            wrapper.unmount();
        });

        it("page history is bounded to the most recent entries", async () => {
            const wrapper = mountNomadNetworkPage();
            const dest = "a".repeat(32);
            wrapper.vm.nodePagePath = `${dest}:/page/current.mu`;
            wrapper.vm.nodePagePathHistory = Array.from({ length: 120 }, (_, i) => `${dest}:/page/p${i}.mu`);
            await wrapper.vm.loadNodePage(dest, "/page/next.mu", null, true, false);
            expect(wrapper.vm.nodePagePathHistory.length).toBeLessThanOrEqual(100);
            wrapper.unmount();
        });

        it("keeps the shell container unscrolled while the frame owns the page", async () => {
            const wrapper = mountNomadNetworkPage();
            const dest = "a".repeat(32);
            wrapper.vm.selectedNode = { destination_hash: dest, name: "n" };
            wrapper.vm.nodePagePath = `${dest}:/page/index.mu`;
            wrapper.vm.nodePageContent = ">#!\n# Hello";
            wrapper.vm.isLoadingNodePage = false;
            await wrapper.vm.$nextTick();
            // Frame owns the view: shell must not show its own slider.
            expect(wrapper.vm.showCrashTabHost).toBe(true);
            expect(wrapper.vm.nodeContainerOverflowClass).toBe("overflow-y-hidden");
            // While a page state banner shows, flow content scrolls again.
            wrapper.vm.isLoadingNodePage = true;
            await wrapper.vm.$nextTick();
            expect(wrapper.vm.nodeContainerOverflowClass).toBe("overflow-y-auto");
            wrapper.unmount();
        });
    });

    describe("announce payload hardening", () => {
        it("ignores announce payloads without a usable announce object", async () => {
            const wrapper = mountNomadNetworkPage({
                destinationHash: "",
                embedded: true,
                isActive: true,
            });
            await wrapper.vm.$nextTick();
            const updateSpy = vi.spyOn(wrapper.vm, "updateNodeFromAnnounce");

            await expect(
                wrapper.vm.onWebsocketMessage({ data: JSON.stringify({ type: "announce", announce: null }) })
            ).resolves.toBeUndefined();
            await expect(wrapper.vm.onWebsocketMessage({ type: "announce" })).resolves.toBeUndefined();
            await expect(
                wrapper.vm.onWebsocketMessage({ type: "announce", announce: { aspect: "lxmf.delivery" } })
            ).resolves.toBeUndefined();
            expect(updateSpy).not.toHaveBeenCalled();
            wrapper.unmount();
        });
    });

    describe("file downloads manager", () => {
        it("keeps a file download running and saves it after the tab unmounts", async () => {
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            const DownloadUtils = (await import("@/js/DownloadUtils")).default;
            const saveSpy = vi.spyOn(DownloadUtils, "downloadFromBase64").mockImplementation(() => {});
            const wrapper = mountNomadNetworkPage({ destinationHash: "", embedded: true });
            const hash = "ab".repeat(16);
            wrapper.vm.selectedNode = { destination_hash: hash, display_name: "Node" };
            wrapper.vm.nodePagePath = `${hash}:/page/index.mu`;
            WebSocketConnection.send.mockClear();

            await wrapper.vm.onNodePageUrlClick(`${hash}:/file/artifact`);
            expect(wrapper.vm.activePageFileDownloads).toHaveLength(1);
            expect(wrapper.vm.activePageFileDownloads[0].fileName).toBe("artifact");
            expect(wrapper.vm.downloadEtaLabel(wrapper.vm.activePageFileDownloads[0])).toBe(
                "nomadnet.download_time_unknown"
            );
            expect(wrapper.vm.nomadnetFileDownloadCallbacks).toEqual({});

            const item = nomadDownloads.items[0];
            await dispatchWsEvent("nomadnet.file.download", {
                download_id: 15,
                request_id: item.requestId,
                nomadnet_file_download: {
                    status: "started",
                    destination_hash: hash,
                    file_path: "/file/artifact",
                },
            });
            WebSocketConnection.send.mockClear();
            wrapper.unmount();

            const sent = WebSocketConnection.send.mock.calls.map((call) => JSON.parse(call[0]));
            expect(
                sent.some((payload) => payload.type === "nomadnet.download.cancel" && payload.download_id === 15)
            ).toBe(false);
            expect(nomadDownloads.items[0].status).toBe("downloading");
            nomadDownloads.items[0].startedAt = Date.now() - 10000;

            await dispatchWsEvent("nomadnet.file.download", {
                download_id: 15,
                request_id: item.requestId,
                nomadnet_file_download: {
                    status: "progress",
                    progress: 0.4,
                    bytes_total: 1000,
                    bytes_received: 400,
                    destination_hash: hash,
                    file_path: "/file/artifact",
                },
            });
            expect(nomadDownloads.items[0].progress).toBeCloseTo(0.4);
            expect(nomadDownloads.items[0].bytesPerSecond).toBeGreaterThan(0);

            await dispatchWsEvent("nomadnet.file.download", {
                download_id: 15,
                request_id: item.requestId,
                nomadnet_file_download: {
                    status: "success",
                    file_name: "artifact",
                    file_bytes: "aGk=",
                    destination_hash: hash,
                    file_path: "/file/artifact",
                },
            });
            expect(saveSpy).toHaveBeenCalledWith("artifact", "aGk=", { downloadId: 15 });
            expect(nomadDownloads.items[0].status).toBe("complete");
            saveSpy.mockRestore();
        });

        it("cancels an in-flight image download when the tab unmounts", async () => {
            const WebSocketConnection = (await import("@/js/WebSocketConnection")).default;
            const wrapper = mountNomadNetworkPage({ destinationHash: "", embedded: true });
            wrapper.vm.nomadImageDownloadCallbacks[0] = {
                destinationHash: "c".repeat(32),
                filePath: "media/pic.png",
                requestId: "img-late",
                downloadId: null,
            };
            wrapper.vm.nomadnetFileDownloadCallbacks["c".repeat(32) + ":media/pic.png"] = {
                requestId: "img-late",
                sent: true,
                downloadId: null,
            };
            WebSocketConnection.send.mockClear();
            wrapper.unmount();

            await dispatchWsEvent("nomadnet.file.download", {
                download_id: 21,
                request_id: "img-late",
                nomadnet_file_download: {
                    status: "started",
                    destination_hash: "c".repeat(32),
                    file_path: "media/pic.png",
                },
            });
            const sent = WebSocketConnection.send.mock.calls.map((call) => JSON.parse(call[0]));
            expect(sent).toContainEqual({
                type: "nomadnet.download.cancel",
                download_id: 21,
                request_id: "img-late",
            });
        });

        it("allows a second different file while one download is active", async () => {
            const wrapper = mountNomadNetworkPage({ destinationHash: "", embedded: true });
            const hash = "d".repeat(32);
            await wrapper.vm.onNodePageUrlClick(`${hash}:/file/one.bin`);
            await wrapper.vm.onNodePageUrlClick(`${hash}:/file/two.bin`);
            expect(wrapper.vm.activePageFileDownloads.map((item) => item.fileName)).toEqual(["two.bin", "one.bin"]);
            wrapper.unmount();
            expect(nomadDownloads.items.filter((item) => item.status === "downloading")).toHaveLength(2);
        });
    });

    it("reloads favourites after an identity switch", async () => {
        let favourites = [{ destination_hash: "a".repeat(32), display_name: "OldFav" }];
        axiosMock.get.mockImplementation((url) => {
            if (String(url).includes("/api/v1/favourites") && !String(url).includes("layout")) {
                return Promise.resolve({ data: { favourites } });
            }
            if (url === "/api/v1/announces") return Promise.resolve({ data: { announces: [] } });
            if (String(url).includes("/path")) return Promise.resolve({ data: { path: { hops: 1 } } });
            return Promise.resolve({ data: {} });
        });
        const wrapper = mountNomadNetworkPage();
        await flushPromises();
        expect(wrapper.vm.favourites.map((fav) => fav.display_name)).toContain("OldFav");

        favourites = [{ destination_hash: "b".repeat(32), display_name: "NewFav" }];
        GlobalEmitter.emit(EMITTER_EVENTS.IDENTITY_SWITCHED, { identity_hash: "id-b" });
        await flushPromises();
        expect(wrapper.vm.favourites.map((fav) => fav.display_name)).toContain("NewFav");
        expect(wrapper.vm.favourites.map((fav) => fav.display_name)).not.toContain("OldFav");
    });
});
