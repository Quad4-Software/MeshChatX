import { describe, it, expect } from "vitest";
import {
    pairGroupKey,
    mergeCatalogGroups,
    mergeInstalledGroups,
    groupCatalogUiState,
    pairsToSyncForGroup,
    isDirectionStale,
    installedGroupPairCodes,
    installedGroupVersionLabel,
    catalogByPair,
    installedByPair,
} from "@/js/translation/pairGroups.js";

describe("pairGroups", () => {
    it("uses a sorted language merge key", () => {
        expect(pairGroupKey("en", "ru")).toBe("en-ru");
        expect(pairGroupKey("ru", "en")).toBe("en-ru");
    });

    it("merges both catalog directions into one group", () => {
        const groups = mergeCatalogGroups([
            { pair: "enru", from: "en", to: "ru", size: 100 },
            { pair: "ruen", from: "ru", to: "en", size: 200 },
        ]);
        expect(groups).toHaveLength(1);
        expect(groups[0].directions.sort()).toEqual(["enru", "ruen"]);
        expect(groups[0].size).toBe(300);
    });

    it("merges installed packs and formats metadata", () => {
        const groups = mergeInstalledGroups([
            { pair: "enru", from: "en", to: "ru", size: 1000, version: "v1" },
            { pair: "ruen", from: "ru", to: "en", size: 2000, version: "v2" },
        ]);
        expect(groups).toHaveLength(1);
        expect(installedGroupPairCodes(groups[0])).toBe("ENRU · RUEN");
        expect(installedGroupVersionLabel(groups[0])).toBe("v1 · v2");
    });

    it("detects stale directions only when both content ids are known", () => {
        expect(isDirectionStale({ content_id: "a" }, { content_id: "b" })).toBe(true);
        expect(isDirectionStale({ content_id: "a" }, { content_id: "a" })).toBe(false);
        expect(isDirectionStale({ content_id: "a" }, {})).toBe(false);
        expect(isDirectionStale({}, { content_id: "b" })).toBe(false);
    });

    it("chooses installed, update, and download catalog actions", () => {
        const group = mergeCatalogGroups([{ pair: "enes", from: "en", to: "es", size: 1 }])[0];
        const catalogMap = catalogByPair([
            { pair: "enes", content_id: "cat-1" },
            { pair: "esen", content_id: "cat-2" },
        ]);
        const bidirectional = mergeCatalogGroups([
            { pair: "enes", from: "en", to: "es", size: 1 },
            { pair: "esen", from: "es", to: "en", size: 1 },
        ])[0];

        const installedSet = new Set(["enes"]);
        const installedMap = installedByPair([{ pair: "enes", content_id: "cat-1" }]);
        expect(groupCatalogUiState(group, installedSet, installedMap, catalogMap)).toBe("installed");

        installedMap.set("enes", { pair: "enes", content_id: "old" });
        expect(groupCatalogUiState(group, installedSet, installedMap, catalogMap)).toBe("update");

        const bothInstalled = new Set(["enes", "esen"]);
        const bothMap = installedByPair([
            { pair: "enes", content_id: "cat-1" },
            { pair: "esen", content_id: "cat-2" },
        ]);
        expect(groupCatalogUiState(bidirectional, bothInstalled, bothMap, catalogMap)).toBe("installed");

        bothMap.set("esen", { pair: "esen", content_id: "stale" });
        expect(groupCatalogUiState(bidirectional, bothInstalled, bothMap, catalogMap)).toBe("update");

        const missingOne = new Set(["enes"]);
        expect(groupCatalogUiState(bidirectional, missingOne, bothMap, catalogMap)).toBe("download");
    });

    it("queues missing and stale pairs for sync", () => {
        const group = mergeCatalogGroups([
            { pair: "enes", from: "en", to: "es", size: 1 },
            { pair: "esen", from: "es", to: "en", size: 1 },
        ])[0];
        const catalogMap = catalogByPair([
            { pair: "enes", content_id: "new" },
            { pair: "esen", content_id: "cat-2" },
        ]);
        const installedSet = new Set(["enes"]);
        const installedMap = installedByPair([{ pair: "enes", content_id: "old" }]);
        const pairs = pairsToSyncForGroup(group, installedSet, installedMap, catalogMap);
        expect(pairs.sort()).toEqual(["enes", "esen"]);
    });
});
