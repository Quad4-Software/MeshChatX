import { beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import DialogUtils from "../../meshchatx/src/frontend/js/DialogUtils.js";
import { useMapInteraction } from "../../meshchatx/src/frontend/components/map/useMapInteraction.js";
import { useMapInteractionSearchQuery } from "../../meshchatx/src/frontend/components/map/useMapInteractionSearchQuery.js";
import SettingsLocationSection from "../../meshchatx/src/frontend/components/settings/SettingsLocationSection.vue";
import { mount } from "@vue/test-utils";

vi.mock("../../meshchatx/src/frontend/js/DialogUtils.js", () => ({
    default: {
        confirm: vi.fn(),
    },
}));

const t = (key) => key;

function interactionOptions(overrides = {}) {
    return {
        t,
        config: ref({}),
        tileServerUrl: ref("https://tiles.example.com/{z}/{x}/{y}.png"),
        nominatimApiUrl: ref("https://nominatim.example.com"),
        offlineEnabled: ref(true),
        tileErrorCount: ref(0),
        tileProvidersAttempted: ref([]),
        showTileConnectivityBanner: ref(false),
        tileConnectivityBannerTimer: ref(null),
        isExportMode: ref(false),
        clearSearch: vi.fn(),
        map: ref(null),
        saveMapState: vi.fn().mockResolvedValue(),
        selectedBbox: ref(null),
        exportTileLimitExceeded: ref(false),
        isExporting: ref(false),
        exportMinZoom: ref(1),
        exportMaxZoom: ref(2),
        exportId: ref(null),
        exportStatus: ref(null),
        exportInterval: ref(null),
        pollExportStatus: vi.fn(),
        isLocalUrl: vi.fn(() => false),
        isDefaultOnlineUrl: vi.fn(() => true),
        isKnownDefaultBasemapUrl: vi.fn(() => true),
        checkApiConnection: vi.fn().mockResolvedValue(true),
        ...overrides,
    };
}

function searchOptions(overrides = {}) {
    return {
        checkApiConnection: vi.fn().mockResolvedValue(true),
        currentCenter: ref([2, 1]),
        currentZoom: ref(10),
        emit: vi.fn(),
        isDefaultOnlineUrl: vi.fn(() => true),
        isLocalUrl: vi.fn(() => false),
        isSearchFocused: ref(false),
        isSearching: ref(false),
        map: ref({
            getView: () => ({
                animate: vi.fn(),
                fit: vi.fn(),
                getZoom: () => 5,
            }),
        }),
        nominatimApiUrl: ref("https://nominatim.example.com"),
        offlineEnabled: ref(false),
        searchError: ref(null),
        searchGeneration: ref(0),
        searchQuery: ref("Berlin"),
        searchResults: ref([]),
        searchTimeout: ref(null),
        t,
        exposedSetupState: {},
        ...overrides,
    };
}

describe("map internet confirmation", () => {
    beforeEach(() => {
        vi.clearAllMocks();
        window.api = {
            patch: vi.fn().mockResolvedValue({ data: {} }),
            post: vi.fn().mockResolvedValue({ data: { export_id: "x" } }),
        };
        localStorage.clear();
        DialogUtils.confirm.mockResolvedValue(false);
    });

    it("does not switch to online map mode when cancelled", async () => {
        const options = interactionOptions();
        const interaction = useMapInteraction(options);
        await interaction.toggleOffline(false);
        expect(options.offlineEnabled.value).toBe(true);
        expect(window.api.patch).not.toHaveBeenCalled();
        expect(localStorage.getItem("meshchatx.map_offline_mode")).toBeNull();
    });

    it("switches to online map mode after confirmation", async () => {
        DialogUtils.confirm.mockResolvedValue(true);
        const options = interactionOptions();
        const interaction = useMapInteraction(options);
        await interaction.toggleOffline(false);
        expect(options.offlineEnabled.value).toBe(false);
        expect(window.api.patch).toHaveBeenCalledWith("/api/v1/config", { map_offline_enabled: false });
    });

    it("restores the previous tile server URL when saving is cancelled", async () => {
        const options = interactionOptions({
            offlineEnabled: ref(false),
            config: ref({ map_tile_server_url: "https://old.example.com/{z}/{x}/{y}.png" }),
            tileServerUrl: ref("https://new.example.com/{z}/{x}/{y}.png"),
        });
        const interaction = useMapInteraction(options);
        await interaction.saveTileServerUrl();
        expect(options.tileServerUrl.value).toBe("https://old.example.com/{z}/{x}/{y}.png");
        expect(window.api.patch).not.toHaveBeenCalled();
    });

    it("does not start a map export when cancelled", async () => {
        const options = interactionOptions({
            selectedBbox: ref([1, 2, 3, 4]),
        });
        const interaction = useMapInteraction(options);
        await interaction.startExport();
        expect(options.isExporting.value).toBe(false);
        expect(window.api.post).not.toHaveBeenCalled();
    });

    it("does not search places online when cancelled", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        const options = searchOptions();
        const search = useMapInteractionSearchQuery(options);
        await search.performSearch();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(options.isSearching.value).toBe(false);
        expect(options.searchError.value).toBeNull();
        fetchSpy.mockRestore();
    });

    it("still jumps to coordinates when reverse geocode is cancelled", async () => {
        const fetchSpy = vi.spyOn(globalThis, "fetch");
        const selectSearchResult = vi.fn();
        const options = searchOptions({
            searchQuery: ref("1.5, 2.5"),
            exposedSetupState: { selectSearchResult },
        });
        const search = useMapInteractionSearchQuery(options);
        await search.performSearch();
        expect(fetchSpy).not.toHaveBeenCalled();
        expect(selectSearchResult).toHaveBeenCalledWith({
            display_name: "wgs84",
            lat: 1.5,
            lon: 2.5,
            type: "wgs84",
        });
        fetchSpy.mockRestore();
    });

    it("restores settings offline mode when the internet prompt is cancelled", async () => {
        const config = {
            map_offline_enabled: false,
            map_tile_server_url: "https://tiles.example.com/{z}/{x}/{y}.png",
        };
        const updateConfig = vi.fn();
        const wrapper = mount(SettingsLocationSection, {
            props: {
                showSection: () => true,
                config,
                updateConfig,
                isAndroidLocationSourceAvailable: false,
                mapOverlayLimitFields: [],
                onMapOverlayLimitChange: vi.fn(),
            },
            global: {
                mocks: { $t: (key) => key },
                stubs: { Toggle: true },
            },
        });
        await wrapper.vm.onMapOfflineToggle(false);
        expect(config.map_offline_enabled).toBe(true);
        expect(updateConfig).not.toHaveBeenCalled();
        wrapper.unmount();
    });

    it("saves settings online mode after confirmation", async () => {
        DialogUtils.confirm.mockResolvedValue(true);
        const config = {
            map_offline_enabled: false,
            map_tile_server_url: "https://tiles.example.com/{z}/{x}/{y}.png",
        };
        const updateConfig = vi.fn();
        const wrapper = mount(SettingsLocationSection, {
            props: {
                showSection: () => true,
                config,
                updateConfig,
                isAndroidLocationSourceAvailable: false,
                mapOverlayLimitFields: [],
                onMapOverlayLimitChange: vi.fn(),
            },
            global: {
                mocks: { $t: (key) => key },
                stubs: { Toggle: true },
            },
        });
        await wrapper.vm.onMapOfflineToggle(false);
        expect(updateConfig).toHaveBeenCalledWith({ map_offline_enabled: false }, "map_offline_enabled");
        wrapper.unmount();
    });

    it("prompts once when choosing a remote tile server preset", async () => {
        DialogUtils.confirm.mockResolvedValue(true);
        const options = interactionOptions({
            offlineEnabled: ref(false),
            config: ref({ map_tile_server_url: "https://s3.quad4.io/pmtiles/planet.pmtiles" }),
            tileServerUrl: ref("https://s3.quad4.io/pmtiles/planet.pmtiles"),
        });
        const interaction = useMapInteraction(options);
        await interaction.setTileServer("osm");
        expect(DialogUtils.confirm).toHaveBeenCalledTimes(1);
        expect(window.api.patch).toHaveBeenCalledTimes(1);
        expect(options.tileServerUrl.value).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    });

    it("does not reprompt when saving the unchanged active tile server", async () => {
        const url = "https://tiles.example.com/{z}/{x}/{y}.png";
        const options = interactionOptions({
            offlineEnabled: ref(false),
            config: ref({ map_tile_server_url: url }),
            tileServerUrl: ref(url),
        });
        const interaction = useMapInteraction(options);
        await interaction.saveTileServerUrl();
        expect(DialogUtils.confirm).not.toHaveBeenCalled();
        expect(window.api.patch).toHaveBeenCalledTimes(1);
    });
});
