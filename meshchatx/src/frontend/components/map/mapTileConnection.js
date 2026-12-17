// SPDX-License-Identifier: 0BSD

import { isLocalMapServiceUrl } from "../../js/mapLocalUrl.js";

function isLocalUrl(url) {
    return isLocalMapServiceUrl(url, typeof window !== "undefined" ? window.location.origin : "");
}

async function checkApiConnection(url) {
    if (!url || isLocalUrl(url)) {
        return true;
    }
    let timeoutId = null;
    try {
        let testUrl = url.endsWith("/") ? url.slice(0, -1) : url;
        if (!testUrl.includes("://")) {
            testUrl = `https://${testUrl.replace(/^\/+/, "")}`;
        }
        testUrl = testUrl
            .replaceAll("{z}", "0")
            .replaceAll("{x}", "0")
            .replaceAll("{-y}", "0")
            .replaceAll("{y}", "0")
            .replaceAll("{s}", "a")
            .replaceAll("{a-c}", "a")
            .replaceAll("{r}", "");
        const controller = new AbortController();
        timeoutId = setTimeout(() => controller.abort(), 8000);
        const response = await fetch(testUrl, {
            method: "HEAD",
            signal: controller.signal,
            headers: {
                "User-Agent": "ReticulumMeshChatX/1.0",
            },
        });
        return response.ok || response.status === 405 || response.status === 404;
    } catch {
        return false;
    } finally {
        if (timeoutId != null) {
            clearTimeout(timeoutId);
        }
    }
}

export { isLocalUrl, checkApiConnection };
