// @ts-check

/**
 * Endpoint wrappers for /api/v1/lan-access.
 */

import { apiPath } from "../constants";

export function getLanAccessStatus(...rest) {
    return window.api.get(apiPath("/lan-access/status"), ...rest);
}

export function updateLanAccess(data, ...rest) {
    return window.api.put(apiPath("/lan-access"), data, ...rest);
}
