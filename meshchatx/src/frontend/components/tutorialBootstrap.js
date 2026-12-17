// SPDX-License-Identifier: 0BSD

export function communityBootstrapExcludedFromRandom(iface) {
    const name = String(iface.name || "");
    const desc = String(iface.description || "");
    const host = String(iface.target_host || "").trim();
    const hay = `${name} ${desc}`.toLowerCase();
    if (hay.includes("yggdrasil")) {
        return true;
    }
    if (/\bygg\b/.test(hay) || hay.includes("-ygg") || hay.includes(" ygg") || hay.includes("(ygg")) {
        return true;
    }
    if (/^(200|201|202|203):[0-9a-f:]+$/i.test(host)) {
        return true;
    }
    return false;
}

export function dedupeBootstrapEntries(entries) {
    const seen = new Set();
    const deduped = [];
    for (const e of entries) {
        if (seen.has(e.dedupe)) {
            continue;
        }
        seen.add(e.dedupe);
        deduped.push(e);
    }
    return deduped;
}

export function shuffleArrayInPlace(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
}
