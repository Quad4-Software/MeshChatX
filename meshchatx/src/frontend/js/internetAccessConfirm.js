// SPDX-License-Identifier: 0BSD

import DialogUtils from "./DialogUtils.js";
import { isLocalMapServiceUrl } from "./mapLocalUrl.js";

function normalizedUrlForParsing(url) {
    return String(url)
        .replace(/\{s\}/gi, "a")
        .replace(/\{z\}/gi, "0")
        .replace(/\{x\}/gi, "0")
        .replace(/\{y\}/gi, "0")
        .replace(/\{r\}/gi, "");
}

export function isRemoteInternetUrl(url) {
    if (!url || typeof url !== "string") {
        return false;
    }
    const raw = url.trim();
    if (!raw || raw.startsWith("/")) {
        return false;
    }
    if (!/^https?:\/\//i.test(raw)) {
        return false;
    }
    return !isLocalMapServiceUrl(normalizedUrlForParsing(raw));
}

export function extractDisplayHost(url) {
    if (!url || typeof url !== "string") {
        return "";
    }
    try {
        return new URL(normalizedUrlForParsing(url.trim())).host;
    } catch {
        return "";
    }
}

export async function confirmInternetAccess({ t, action, url, urls, title, detail } = {}) {
    const candidates = [...(Array.isArray(urls) ? urls : []), ...(url ? [url] : [])];
    const remoteUrls = candidates.filter(isRemoteInternetUrl);
    if (!remoteUrls.length) {
        return true;
    }
    const hosts = [];
    for (const remoteUrl of remoteUrls) {
        const host = extractDisplayHost(remoteUrl);
        if (host && !hosts.includes(host)) {
            hosts.push(host);
        }
    }
    const host = hosts.join(", ");
    const resolvedTitle = title || t("internet_confirm.title");
    const message = host
        ? t("internet_confirm.message_with_host", { action, host })
        : t("internet_confirm.message_generic", { action });
    const body = detail ? `${message}\n\n${detail}` : message;
    return Boolean(await DialogUtils.confirm(body, resolvedTitle));
}
