// SPDX-License-Identifier: 0BSD

/** @type {Record<string, unknown>|null} */
let discoveredInterfacePrefill = null;

/**
 * @param {Record<string, unknown>|null|undefined} payload
 */
export function setDiscoveredInterfacePrefill(payload) {
    discoveredInterfacePrefill = payload && typeof payload === "object" ? { ...payload } : null;
}

/**
 * @returns {Record<string, unknown>|null}
 */
export function consumeDiscoveredInterfacePrefill() {
    const next = discoveredInterfacePrefill;
    discoveredInterfacePrefill = null;
    return next;
}
