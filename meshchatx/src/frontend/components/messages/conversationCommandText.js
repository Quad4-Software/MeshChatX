// SPDX-License-Identifier: 0BSD

import { normalizeSidebandCommandKey as normalizeSidebandCommandKeyHelper } from "./lxmf/normalize.js";

function normalizeSidebandCommandKey(key) {
    return normalizeSidebandCommandKeyHelper(key);
}

function parseCommandOrRequestText(text) {
    const trimmed = String(text || "").trim();
    const nowTs = Math.floor(Date.now() / 1000);

    if (!trimmed) {
        // Keep old behavior for empty input: telemetry/location request.
        return [{ "0x01": nowTs }];
    }

    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        const parsed = JSON.parse(trimmed);
        const list = Array.isArray(parsed) ? parsed : [parsed];
        const out = [];
        for (const cmd of list) {
            if (!cmd || typeof cmd !== "object" || Array.isArray(cmd)) {
                continue;
            }
            const mapped = {};
            for (const [k, v] of Object.entries(cmd)) {
                const normalized = normalizeSidebandCommandKey(k);
                if (!normalized) {
                    continue;
                }
                mapped[normalized] = v;
            }
            if (Object.keys(mapped).length > 0) {
                out.push(mapped);
            }
        }
        if (out.length === 0) {
            throw new Error("No valid command keys found");
        }
        return out;
    }

    const firstSpace = trimmed.search(/\s/);
    const keyToken = firstSpace === -1 ? trimmed : trimmed.slice(0, firstSpace);
    const arg = firstSpace === -1 ? "" : trimmed.slice(firstSpace + 1).trim();
    const key = normalizeSidebandCommandKey(keyToken);
    if (!key) {
        return [{ "0x00": trimmed }];
    }

    if (key === "0x01") {
        // request/location_request/telemetry_request
        return [{ "0x01": arg ? Number.parseInt(arg, 10) || nowTs : nowTs }];
    }
    if (key === "0x02" || key === "0x04") {
        return [{ [key]: arg ? arg.toLowerCase() !== "false" : true }];
    }
    if (key === "0x03") {
        return [{ "0x03": arg || "ping" }];
    }
    if (key === "0x00") {
        return [{ "0x00": arg || trimmed }];
    }
    return [{ [key]: arg || true }];
}

export { normalizeSidebandCommandKey, parseCommandOrRequestText };
