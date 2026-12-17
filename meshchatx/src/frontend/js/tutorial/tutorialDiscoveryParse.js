// SPDX-License-Identifier: 0BSD

export function parseDiscoveryBool(value, defaultValue = false) {
    if (value === undefined || value === null || value === "") {
        return defaultValue;
    }
    if (typeof value === "string") {
        return ["true", "yes", "1", "y", "on"].includes(value.toLowerCase());
    }
    return Boolean(value);
}
