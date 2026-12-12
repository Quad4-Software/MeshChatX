// SPDX-License-Identifier: 0BSD

import { mount } from "@vue/test-utils";
import { describe, it, expect, vi } from "vitest";
import MapDrawingToolbar from "@/components/map/internal/MapDrawingToolbar.vue";
import MapBearingInstructions from "@/components/map/internal/MapBearingInstructions.vue";
import MapSearchBar from "@/components/map/internal/MapSearchBar.vue";
import clickOutside from "@/libs/clickOutside.js";
import MapExportInstructions from "@/components/map/internal/MapExportInstructions.vue";
import MapLoadingOverlay from "@/components/map/internal/MapLoadingOverlay.vue";
import MapExportConfigPanel from "@/components/map/internal/MapExportConfigPanel.vue";
import MapExportProgressPanel from "@/components/map/internal/MapExportProgressPanel.vue";
import MapClusterPanel from "@/components/map/internal/MapClusterPanel.vue";
import MapMarkerPanel from "@/components/map/internal/MapMarkerPanel.vue";
import MapVectorExchangePanel from "@/components/map/internal/MapVectorExchangePanel.vue";
import MapSidePanel from "@/components/map/internal/MapSidePanel.vue";
import * as mapGeoCoords from "@/js/mapGeoCoords.js";
import MaterialDesignIcon from "@/components/MaterialDesignIcon.vue";

const DRAWING_TOOLS = [
    { type: "Select", icon: "cursor-default" },
    { type: "Point", icon: "map-marker-plus" },
    { type: "LineString", icon: "vector-line" },
    { type: "Polygon", icon: "vector-polygon" },
    { type: "Circle", icon: "circle-outline" },
];

function t(key) {
    return key;
}

describe("MapDrawingToolbar", () => {
    it("emits toggle-bearing from the single bearing button", async () => {
        const wrapper = mount(MapDrawingToolbar, {
            props: {
                tools: DRAWING_TOOLS,
                drawType: null,
                measuring: false,
                bearingMode: false,
                bearingFromGps: false,
                exportMode: false,
                selectedFeature: null,
            },
            global: { mocks: { $t: t } },
        });
        await wrapper.find('button[title="map.tool_bearing"]').trigger("click");
        expect(wrapper.emitted("toggle-bearing")).toHaveLength(1);
        expect(wrapper.find('button[title="map.tool_bearing_from_here"]').exists()).toBe(false);
        expect(wrapper.find('button[title="map.share_view"]').exists()).toBe(false);
        expect(wrapper.find('button[title="map.ping_here_toolbar"]').exists()).toBe(false);
    });

    it("applies bearing highlight classes when bearingMode is true", () => {
        const wrapper = mount(MapDrawingToolbar, {
            props: {
                tools: DRAWING_TOOLS,
                bearingMode: true,
                bearingFromGps: false,
                measuring: false,
                exportMode: false,
                selectedFeature: null,
            },
            global: { mocks: { $t: t } },
        });
        const bearingBtn = wrapper.find('button[title="map.tool_bearing"]');
        expect(bearingBtn.classes().some((c) => c.includes("teal"))).toBe(true);
    });

    it("emits toggle-measure and toggle-draw", async () => {
        const wrapper = mount(MapDrawingToolbar, {
            props: {
                tools: DRAWING_TOOLS,
                bearingMode: false,
                measuring: false,
                exportMode: false,
                selectedFeature: null,
            },
            global: { mocks: { $t: t } },
        });
        await wrapper.find('button[title="map.tool_measure"]').trigger("click");
        expect(wrapper.emitted("toggle-measure")).toHaveLength(1);
        await wrapper.find('button[title="map.tool_point"]').trigger("click");
        expect(wrapper.emitted("toggle-draw")).toEqual([["Point"]]);
    });

    it("shows draw, measure, and files group labels", () => {
        const wrapper = mount(MapDrawingToolbar, {
            props: {
                tools: DRAWING_TOOLS,
                bearingMode: false,
                measuring: false,
                exportMode: false,
                selectedFeature: null,
            },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("map.toolbar_draw");
        expect(wrapper.text()).toContain("map.toolbar_measure");
        expect(wrapper.text()).toContain("map.toolbar_files");
        expect(wrapper.find('button[title="map.export_area"]').exists()).toBe(false);
    });
});

describe("MapDrawingToolbar mobile", () => {
    function mountMobile(extraProps = {}) {
        return mount(MapDrawingToolbar, {
            props: {
                tools: DRAWING_TOOLS,
                drawType: null,
                measuring: false,
                bearingMode: false,
                exportMode: false,
                selectedFeature: null,
                isMobile: true,
                ...extraProps,
            },
            global: { mocks: { $t: t } },
        });
    }

    it("is collapsed by default on mobile", () => {
        const wrapper = mountMobile();
        const toggle = wrapper.find('[data-testid="map-drawing-toolbar-toggle"]');
        expect(toggle.exists()).toBe(true);
        expect(toggle.attributes("aria-expanded")).toBe("false");
        const panel = wrapper.find('[data-testid="map-drawing-toolbar-panel"]');
        expect(panel.exists()).toBe(true);
        expect(panel.element.style.display).toBe("none");
    });

    it("expands when the toggle is tapped", async () => {
        const wrapper = mountMobile();
        await wrapper.find('[data-testid="map-drawing-toolbar-toggle"]').trigger("click");
        const toggle = wrapper.find('[data-testid="map-drawing-toolbar-toggle"]');
        expect(toggle.attributes("aria-expanded")).toBe("true");
        const panel = wrapper.find('[data-testid="map-drawing-toolbar-panel"]');
        expect(panel.element.style.display).not.toBe("none");
    });

    it("collapses after picking a drawing tool", async () => {
        const wrapper = mountMobile();
        await wrapper.find('[data-testid="map-drawing-toolbar-toggle"]').trigger("click");
        await wrapper.find('button[title="map.tool_point"]').trigger("click");
        expect(wrapper.emitted("toggle-draw")).toEqual([["Point"]]);
        expect(wrapper.find('[data-testid="map-drawing-toolbar-toggle"]').attributes("aria-expanded")).toBe("false");
        expect(wrapper.find('[data-testid="map-drawing-toolbar-panel"]').element.style.display).toBe("none");
    });

    it("collapses after tapping measure and other action buttons", async () => {
        const wrapper = mountMobile();
        await wrapper.find('[data-testid="map-drawing-toolbar-toggle"]').trigger("click");
        await wrapper.find('button[title="map.tool_measure"]').trigger("click");
        expect(wrapper.emitted("toggle-measure")).toHaveLength(1);
        expect(wrapper.find('[data-testid="map-drawing-toolbar-toggle"]').attributes("aria-expanded")).toBe("false");
    });

    it("shows the active tool icon on the collapsed toggle", async () => {
        const wrapper = mountMobile({ drawType: "Point" });
        const toggle = wrapper.find('[data-testid="map-drawing-toolbar-toggle"]');
        const icon = toggle.findComponent(MaterialDesignIcon);
        expect(icon.attributes("icon-name")).toBe("map-marker-plus");
    });

    it("shows pencil-ruler icon when no tool is active", () => {
        const wrapper = mountMobile();
        const toggle = wrapper.find('[data-testid="map-drawing-toolbar-toggle"]');
        const icon = toggle.findComponent(MaterialDesignIcon);
        expect(icon.attributes("icon-name")).toBe("pencil-ruler");
    });

    it("uses vertical panel layout on mobile and horizontal on desktop", () => {
        const mobile = mountMobile();
        const mobilePanel = mobile.find('[data-testid="map-drawing-toolbar-panel"]');
        expect(mobilePanel.classes()).toContain("flex-col");
        const desktop = mount(MapDrawingToolbar, {
            props: {
                tools: DRAWING_TOOLS,
                drawType: null,
                measuring: false,
                bearingMode: false,
                exportMode: false,
                selectedFeature: null,
                isMobile: false,
            },
            global: { mocks: { $t: t } },
        });
        expect(desktop.find('[data-testid="map-drawing-toolbar-toggle"]').exists()).toBe(false);
        const desktopPanel = desktop.find('[data-testid="map-drawing-toolbar-panel"]');
        expect(desktopPanel.classes()).toContain("flex-row");
        expect(desktopPanel.element.style.display).not.toBe("none");
    });

    it("collapseMobile closes an expanded toolbar", async () => {
        const wrapper = mountMobile();
        await wrapper.find('[data-testid="map-drawing-toolbar-toggle"]').trigger("click");
        expect(wrapper.find('[data-testid="map-drawing-toolbar-toggle"]').attributes("aria-expanded")).toBe("true");
        wrapper.vm.collapseMobile();
        await wrapper.vm.$nextTick();
        expect(wrapper.find('[data-testid="map-drawing-toolbar-toggle"]').attributes("aria-expanded")).toBe("false");
    });
});

describe("MapBearingInstructions", () => {
    it("shows first-hint copy and emits use-my-location", async () => {
        const wrapper = mount(MapBearingInstructions, {
            props: { fromGpsActive: false, awaitingSecondTap: false },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("map.bearing_hint_first");
        await wrapper.find("button").trigger("click");
        expect(wrapper.emitted("use-my-location")).toHaveLength(1);
    });

    it("shows destination hint when fromGpsActive", () => {
        const wrapper = mount(MapBearingInstructions, {
            props: { fromGpsActive: true, awaitingSecondTap: true },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("map.bearing_hint_destination");
        expect(wrapper.find("button").exists()).toBe(false);
    });

    it("shows second-tap hint for two-point mode", () => {
        const wrapper = mount(MapBearingInstructions, {
            props: { fromGpsActive: false, awaitingSecondTap: true },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("map.bearing_hint_second");
    });
});

describe("MapSearchBar", () => {
    it("updates modelValue, search, clear, and select", async () => {
        const wrapper = mount(MapSearchBar, {
            props: {
                modelValue: "",
                results: [{ display_name: "Somewhere", type: "city" }],
                error: null,
                searching: false,
                showResults: true,
            },
            global: { mocks: { $t: t } },
        });
        const input = wrapper.find("input");
        await input.setValue("q");
        expect(wrapper.emitted("update:modelValue")).toEqual([["q"]]);
        await wrapper.setProps({ modelValue: "q" });
        await input.trigger("keydown.enter");
        expect(wrapper.emitted("search")).toHaveLength(1);
        await wrapper.findAll("button").at(0).trigger("click");
        expect(wrapper.emitted("clear")).toHaveLength(1);
    });

    it("renders error state when error is set", () => {
        const wrapper = mount(MapSearchBar, {
            props: {
                modelValue: "x",
                results: [],
                error: "map.search_error",
                searching: false,
                showResults: true,
            },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("map.search_error");
    });

    it("emits select when a result row is clicked", async () => {
        const row = { display_name: "A", type: "town" };
        const wrapper = mount(MapSearchBar, {
            props: {
                modelValue: "a",
                results: [row],
                showResults: true,
            },
            global: { mocks: { $t: t } },
        });
        await wrapper.find("button.w-full").trigger("click");
        expect(wrapper.emitted("select")).toEqual([[row]]);
    });

    it("ignores outside clicks while the bar is hidden", async () => {
        const host = document.createElement("div");
        document.body.appendChild(host);
        const wrapper = mount(MapSearchBar, {
            attachTo: host,
            props: {
                modelValue: "q",
                results: [{ display_name: "A", type: "city" }],
                showResults: true,
                outsideDismiss: false,
            },
            global: { plugins: [clickOutside], mocks: { $t: t } },
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
        document.documentElement.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        document.documentElement.dispatchEvent(new Event("touchstart", { bubbles: true }));
        expect(wrapper.emitted("blur")).toBeFalsy();
        wrapper.unmount();
        host.remove();
    });

    it("closes when a click lands outside the visible bar", async () => {
        const host = document.createElement("div");
        document.body.appendChild(host);
        const wrapper = mount(MapSearchBar, {
            attachTo: host,
            props: {
                modelValue: "q",
                results: [{ display_name: "A", type: "city" }],
                showResults: true,
                outsideDismiss: true,
            },
            global: { plugins: [clickOutside], mocks: { $t: t } },
        });
        await new Promise((resolve) => setTimeout(resolve, 0));
        document.documentElement.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        document.documentElement.dispatchEvent(new Event("touchstart", { bubbles: true }));
        expect(wrapper.emitted("blur")?.length).toBeGreaterThan(0);
        wrapper.unmount();
        host.remove();
    });
});

describe("MapExportInstructions", () => {
    it("emits select-preset for a preset button", async () => {
        const presets = [{ id: "europe" }];
        const wrapper = mount(MapExportInstructions, {
            props: { presets },
            global: { mocks: { $t: t } },
        });
        await wrapper.find("button").trigger("click");
        expect(wrapper.emitted("select-preset")).toEqual([[presets[0]]]);
    });
});

describe("MapLoadingOverlay", () => {
    it("shows custom message when provided", () => {
        const wrapper = mount(MapLoadingOverlay, {
            props: { message: "custom" },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("custom");
    });

    it("falls back to map.uploading when message is null", () => {
        const wrapper = mount(MapLoadingOverlay, {
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("map.uploading");
    });
});

describe("MapExportConfigPanel", () => {
    it("emits update:minZoom and start", async () => {
        const wrapper = mount(MapExportConfigPanel, {
            props: { minZoom: 5, maxZoom: 10, estimatedTiles: 100, exporting: false, tileLimitExceeded: false },
            global: { mocks: { $t: t } },
        });
        const inputs = wrapper.findAll('input[type="number"]');
        await inputs.at(0).setValue(6);
        expect(wrapper.emitted("update:minZoom")).toEqual([[6]]);
        await wrapper
            .findAll("button")
            .filter((b) => b.text().includes("map.start_export"))
            .at(0)
            .trigger("click");
        expect(wrapper.emitted("start")).toHaveLength(1);
    });

    it("disables start when tileLimitExceeded", () => {
        const wrapper = mount(MapExportConfigPanel, {
            props: {
                minZoom: 0,
                maxZoom: 20,
                estimatedTiles: 9999999,
                tileLimitExceeded: true,
            },
            global: { mocks: { $t: t } },
        });
        const startBtn = wrapper
            .findAll("button")
            .filter((b) => b.text().includes("map.start_export"))
            .at(0);
        expect(startBtn.attributes("disabled")).toBeDefined();
    });
});

describe("MapExportProgressPanel", () => {
    it("shows progress for running export", () => {
        const wrapper = mount(MapExportProgressPanel, {
            props: {
                status: { status: "running", progress: 40, current: 4, total: 10 },
                exportId: "e1",
            },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("map.exporting");
        expect(wrapper.text()).toContain("40%");
    });

    it("emits dismiss when completed", async () => {
        const wrapper = mount(MapExportProgressPanel, {
            props: {
                status: { status: "completed", progress: 100, current: 10, total: 10 },
                exportId: "x",
            },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("map.download_ready");
        const link = wrapper.find('a[href="/api/v1/map/export/x/download"]');
        expect(link.exists()).toBe(true);
        await wrapper.find("button.text-sem-fg-muted").trigger("click");
        expect(wrapper.emitted("dismiss")).toHaveLength(1);
    });

    it("emits cancel while running", async () => {
        const wrapper = mount(MapExportProgressPanel, {
            props: {
                status: { status: "running", progress: 1, current: 1, total: 99 },
            },
            global: { mocks: { $t: t } },
        });
        await wrapper.find("button.text-sem-danger").trigger("click");
        expect(wrapper.emitted("cancel")).toHaveLength(1);
    });
});

describe("MapClusterPanel", () => {
    it("emits close and select", async () => {
        const cluster = {
            count: 2,
            items: [
                {
                    kind: "telemetry",
                    label: "Peer",
                    identifier: "abc",
                    peer: { lxmf_user_icon: { icon_name: "account" } },
                },
            ],
        };
        const wrapper = mount(MapClusterPanel, {
            props: { cluster },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.text()).toContain("2");
        await wrapper.find('button[title="Close"]').trigger("click");
        expect(wrapper.emitted("close")).toHaveLength(1);
        await wrapper.find("button.w-full").trigger("click");
        expect(wrapper.emitted("select")).toEqual([[cluster.items[0]]]);
    });
});

describe("MapMarkerPanel", () => {
    it("renders discovered node and emits close", async () => {
        const marker = {
            discovered: {
                name: "NodeA",
                latitude: 1.2,
                longitude: 3.4,
                interface: "eth0",
            },
        };
        const wrapper = mount(MapMarkerPanel, {
            props: { marker },
            global: {
                mocks: { $t: t },
                stubs: { MiniChat: { template: "<div class='mini-chat-stub'></div>" } },
            },
        });
        expect(wrapper.text()).toContain("NodeA");
        expect(wrapper.text()).toContain("1.200000");
        await wrapper.find("button.text-sem-fg-muted").trigger("click");
        expect(wrapper.emitted("close")).toHaveLength(1);
    });

    it("tolerates telemetry without location instead of throwing", () => {
        const marker = {
            telemetry: {
                destination_hash: "aabbccddeeff00112233445566778899",
                timestamp: 1700000000,
                telemetry: {},
            },
        };
        const wrapper = mount(MapMarkerPanel, {
            props: { marker },
            global: {
                mocks: { $t: t },
                stubs: { MiniChat: { template: "<div class='mini-chat-stub'></div>" } },
            },
        });
        expect(wrapper.text()).toContain("aabbccdd");
        expect(wrapper.text()).toContain("Location unavailable");
    });

    it("formats telemetry coords with hasRef using map center", () => {
        const spy = vi.spyOn(mapGeoCoords, "formatCoordinate").mockReturnValue({
            ok: true,
            text: "SHORT+CODE",
        });
        const marker = {
            telemetry: {
                destination_hash: "aabbccddeeff00112233445566778899",
                timestamp: 1700000000,
                telemetry: { location: { latitude: -1.286, longitude: 36.817 } },
            },
        };
        const wrapper = mount(MapMarkerPanel, {
            props: {
                marker,
                coordinateFormat: "olc",
                refLat: -1.28,
                refLon: 36.81,
                geoWasmEpoch: 1,
            },
            global: {
                mocks: { $t: t },
                stubs: { MiniChat: { template: "<div class='mini-chat-stub'></div>" } },
            },
        });
        expect(spy).toHaveBeenCalledWith(
            36.817,
            -1.286,
            "olc",
            expect.objectContaining({ hasRef: true, refLat: -1.28, refLon: 36.81 })
        );
        expect(wrapper.text()).toContain("SHORT+CODE");
        spy.mockRestore();
    });
});

describe("MapVectorExchangePanel", () => {
    it("emits export-geojson when export button is clicked", async () => {
        const wrapper = mount(MapVectorExchangePanel, {
            props: { disabled: false, hasFeatures: true },
            global: { mocks: { $t: t } },
        });
        const exportBtn = wrapper
            .findAll("button")
            .filter((b) => b.text().includes("map.vector_export_geojson"))
            .at(0);
        await exportBtn.trigger("click");
        expect(wrapper.emitted("export-geojson")).toHaveLength(1);
    });

    it("toggle merge checkbox changes mergeImport", async () => {
        const wrapper = mount(MapVectorExchangePanel, {
            props: { hasFeatures: false },
            global: { mocks: { $t: t } },
        });
        expect(wrapper.vm.mergeImport).toBe(true);
        const cb = wrapper.find('input[type="checkbox"]');
        await cb.setValue(false);
        expect(wrapper.vm.mergeImport).toBe(false);
    });
});

describe("MapSidePanel", () => {
    const stubs = {
        MapDiscoverPanel: { template: '<div class="discover-stub" />' },
        MapPublishPanel: { template: '<div class="publish-stub" />' },
        MapLayersPanel: { template: '<div class="layers-stub" />' },
        MapOfflinePanel: { template: '<div class="offline-stub" />' },
    };

    it("defaults to Discover and switches to Publish, Layers, and Offline", async () => {
        const wrapper = mount(MapSidePanel, {
            global: { mocks: { $t: t }, stubs },
        });
        expect(wrapper.text()).toContain("map.tab_discover");
        expect(wrapper.text()).toContain("map.tab_publish");
        expect(wrapper.text()).toContain("map.tab_layers");
        expect(wrapper.text()).toContain("map.tab_offline");
        expect(wrapper.find(".discover-stub").exists()).toBe(true);
        const buttons = wrapper.findAll("button");
        await buttons[1].trigger("click");
        expect(wrapper.find(".publish-stub").exists()).toBe(true);
        expect(wrapper.find(".discover-stub").exists()).toBe(true);
        await buttons[2].trigger("click");
        expect(wrapper.find(".layers-stub").exists()).toBe(true);
        expect(wrapper.find(".discover-stub").exists()).toBe(true);
        await buttons[3].trigger("click");
        expect(wrapper.find(".offline-stub").exists()).toBe(true);
        expect(wrapper.find(".discover-stub").exists()).toBe(true);
    });
});
