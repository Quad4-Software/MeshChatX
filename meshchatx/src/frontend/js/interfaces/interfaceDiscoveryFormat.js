// SPDX-License-Identifier: 0BSD

import ToastUtils from "../ToastUtils";

export function discoveryKey(iface) {
    return (
        iface.discovery_hash ||
        `${iface.reachable_on || iface.target_host || iface.remote || iface.listen_ip || iface.name || "unknown"}:${
            iface.port || iface.target_port || iface.listen_port || ""
        }`
    );
}

export function formatLastHeard(ts) {
    const seconds = Math.max(0, Math.floor(Date.now() / 1000 - ts));
    if (seconds < 60) return `${seconds}s ago`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return `${Math.floor(seconds / 86400)}d ago`;
}

export function readFileAsBase64(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || "");
            const comma = result.indexOf(",");
            resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.onerror = () => reject(reader.error || new Error("file read failed"));
        reader.readAsDataURL(file);
    });
}

export function normalizeDiscoveryPatternInput(value) {
    if (!value) return [];
    return String(value)
        .replace(/\r?\n/g, ",")
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean);
}

export function sanitizeDiscoveryPattern(value) {
    if (value === null || value === undefined) return "";
    return String(value)
        .replace(/[\r\n,]/g, "")
        .trim()
        .slice(0, 128);
}

export function discoveryFilterCandidates(iface) {
    const values = [
        iface.name,
        iface.type,
        iface.reachable_on,
        iface.target_host,
        iface.remote,
        iface.listen_ip,
        iface.port,
        iface.target_port,
        iface.listen_port,
        iface.discovery_hash,
        iface.transport_id,
        iface.network_id,
    ]
        .map((value) => sanitizeDiscoveryPattern(value))
        .filter(Boolean);
    const host = sanitizeDiscoveryPattern(iface.reachable_on || iface.target_host || iface.remote || iface.listen_ip);
    const port = sanitizeDiscoveryPattern(iface.port || iface.target_port || iface.listen_port);
    if (host && port) {
        values.push(`${host}:${port}`);
    }
    return values.map((value) => value.toLowerCase());
}

export function matchesDiscoveryGlob(pattern, value) {
    const escaped = String(pattern)
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*/g, ".*");
    /* eslint-disable-next-line security/detect-non-literal-regexp -- pattern is escaped above */
    const regex = new RegExp(`^${escaped}$`, "i");
    return regex.test(value);
}

export function getDiscoveryIcon(iface) {
    switch (iface.type) {
        case "AutoInterface":
            return "home-automation";
        case "RNodeInterface":
            return iface.port && iface.port.toString().startsWith("tcp://") ? "lan-connect" : "radio-tower";
        case "RNodeMultiInterface":
            return "access-point-network";
        case "TCPClientInterface":
        case "BackboneInterface":
            return "lan-connect";
        case "TCPServerInterface":
            return "lan";
        case "UDPInterface":
            return "wan";
        case "SerialInterface":
            return "usb-port";
        case "KISSInterface":
        case "AX25KISSInterface":
            return "antenna";
        case "I2PInterface":
            return "eye";
        case "PipeInterface":
            return "pipe";
        default:
            return "server-network";
    }
}

export function discoveredNetworkName(iface) {
    if (!iface) return null;
    return iface.network_name || iface.ifac_netname || null;
}

export function discoveredPassphrase(iface) {
    if (!iface) return null;
    return iface.passphrase || iface.ifac_netkey || null;
}

export function maskPassphrase(value) {
    if (!value) return "";
    const str = String(value);
    if (str.length <= 4) return "*".repeat(str.length);
    return `${str.slice(0, 2)}${"*".repeat(Math.max(4, str.length - 4))}${str.slice(-2)}`;
}

export function interfaceStatLinkUp(s) {
    if (!s || typeof s !== "object") return false;
    if (s.status === false || s.connected === false || s.online === false) return false;
    if (s.status === true || s.connected === true || s.online === true) return true;
    return true;
}

export function discoveryPatternToken(iface) {
    const host = sanitizeDiscoveryPattern(iface.reachable_on || iface.target_host || iface.remote || iface.listen_ip);
    const port = sanitizeDiscoveryPattern(iface.port || iface.target_port || iface.listen_port);
    if (host && port) return `${host}:${port}`;
    return (
        host ||
        sanitizeDiscoveryPattern(iface.transport_id) ||
        sanitizeDiscoveryPattern(iface.network_id) ||
        sanitizeDiscoveryPattern(iface.name)
    );
}

export function copyToClipboard(text, label) {
    if (!text) return;
    navigator.clipboard.writeText(text);
    ToastUtils.success(`${label} copied to clipboard`);
}
