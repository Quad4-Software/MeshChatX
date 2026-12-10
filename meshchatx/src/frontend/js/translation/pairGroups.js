// SPDX-License-Identifier: 0BSD

export function pairGroupKey(from, to) {
    return [from, to].sort().join("-");
}

export function directionFromEntry(entry) {
    const from = entry.from || entry.pair.slice(0, 2);
    const to = entry.to || entry.pair.slice(2, 4);
    return { from, to, pair: entry.pair };
}

export function catalogByPair(catalogPairs) {
    const map = new Map();
    for (const entry of catalogPairs || []) {
        if (entry?.pair) {
            map.set(entry.pair, entry);
        }
    }
    return map;
}

export function installedByPair(packs) {
    const map = new Map();
    for (const pack of packs || []) {
        if (pack?.pair) {
            map.set(pack.pair, pack);
        }
    }
    return map;
}

export function isDirectionStale(installedPack, catalogEntry) {
    if (!installedPack || !catalogEntry) {
        return false;
    }
    const installedId = installedPack.content_id;
    const catalogId = catalogEntry.content_id;
    if (!installedId || !catalogId) {
        return false;
    }
    return installedId !== catalogId;
}

export function pairsToSyncForGroup(group, installedPairSet, installedMap, catalogMap) {
    const pairs = [];
    for (const pair of group.directions) {
        const installed = installedMap.get(pair);
        if (!installedPairSet.has(pair)) {
            pairs.push(pair);
            continue;
        }
        const catalogEntry = catalogMap.get(pair);
        if (isDirectionStale(installed, catalogEntry)) {
            pairs.push(pair);
        }
    }
    return pairs;
}

export function groupCatalogUiState(group, installedPairSet, installedMap, catalogMap) {
    const allInstalled = group.directions.every((pair) => installedPairSet.has(pair));
    if (!allInstalled) {
        return "download";
    }
    let hasKnownStale = false;
    for (const pair of group.directions) {
        if (isDirectionStale(installedMap.get(pair), catalogMap.get(pair))) {
            hasKnownStale = true;
            break;
        }
    }
    return hasKnownStale ? "update" : "installed";
}

export function mergeCatalogGroups(catalogPairs) {
    const groups = new Map();
    for (const entry of catalogPairs || []) {
        const { from, to, pair } = directionFromEntry(entry);
        const key = pairGroupKey(from, to);
        let group = groups.get(key);
        if (!group) {
            group = {
                key,
                from,
                to,
                directions: [],
                architecture: entry.architecture,
                size: 0,
            };
            groups.set(key, group);
        }
        if (!group.directions.includes(pair)) {
            group.directions.push(pair);
        }
        group.size += entry.size || 0;
        if (entry.architecture && !group.architecture) {
            group.architecture = entry.architecture;
        }
    }
    return Array.from(groups.values());
}

export function mergeInstalledGroups(packs) {
    const groups = new Map();
    for (const pack of packs || []) {
        const { from, to, pair } = directionFromEntry(pack);
        const key = pairGroupKey(from, to);
        let group = groups.get(key);
        if (!group) {
            group = {
                key,
                from,
                to,
                directions: [],
                size: 0,
            };
            groups.set(key, group);
        }
        group.directions.push({
            pair,
            from,
            to,
            size: pack.size || 0,
            version: pack.version,
            content_id: pack.content_id,
        });
        group.size += pack.size || 0;
    }
    return Array.from(groups.values());
}

export function installedGroupPairCodes(group) {
    return group.directions.map((d) => d.pair.toUpperCase()).join(" · ");
}

export function installedGroupVersionLabel(group) {
    const versions = [];
    const seen = new Set();
    for (const d of group.directions) {
        if (!d.version || seen.has(d.version)) {
            continue;
        }
        seen.add(d.version);
        versions.push(d.version);
    }
    if (!versions.length) {
        return null;
    }
    return versions.join(" · ");
}
