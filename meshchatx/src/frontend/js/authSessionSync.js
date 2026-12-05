import { apiPath } from "./constants";
import { useAuthStore } from "./stores/authStore.js";

/** Max wait for auth status during navigation guards and reconnect resync. */
export const AUTH_STATUS_TIMEOUT_MS = 10000;

/**
 * Copy auth status fields from the API into the auth store.
 * @param {Record<string, unknown> | null | undefined} status
 */
export function applyAuthStatusToStores(status) {
    if (!status || typeof status !== "object") {
        return;
    }
    const authStore = useAuthStore();
    authStore.authEnabled = !!status.auth_enabled;
    authStore.authenticated = !!status.authenticated;
    authStore.demoMode = !!status.demo_mode;
    if (typeof status.is_loopback_bind === "boolean") {
        authStore.isLoopbackBind = status.is_loopback_bind;
    }
    authStore.authSessionResolved = true;
}

/**
 * @param {import("./apiClient.js").createApiClient} api
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<Record<string, unknown>>}
 */
export async function fetchAuthStatus(api, options = {}) {
    const timeoutMs = options.timeoutMs ?? AUTH_STATUS_TIMEOUT_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const response = await api.get(apiPath("/auth/status"), { signal: controller.signal });
        return response.data ?? {};
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Decide where a navigation should land after reading auth status.
 * @param {{ name?: string | null }} to
 * @param {Record<string, unknown>} status
 * @returns {{ allow: true } | { redirect: string }}
 */
export function authNavigationTargetForStatus(to, status) {
    if (!status.auth_enabled) {
        return { allow: true };
    }
    if (status.authenticated) {
        if (to.name === "auth") {
            return { redirect: "/" };
        }
        return { allow: true };
    }
    if (to.name === "auth") {
        return { allow: true };
    }
    return { redirect: "/auth" };
}

/**
 * Auth guard reference used by the router beforeEach hook.
 * @param {{ name?: string | null }} to
 * @param {import("./apiClient.js").createApiClient} api
 * @returns {Promise<{ allow: true } | { redirect: string }>}
 */
export async function resolveAuthNavigation(to, api) {
    try {
        const status = await fetchAuthStatus(api);
        applyAuthStatusToStores(status);
        return authNavigationTargetForStatus(to, status);
    } catch {
        useAuthStore().authSessionResolved = true;
        return { allow: true };
    }
}

let authErrorCheck = null;

/**
 * An API call came back 401 or 403. That alone does not mean auth is on:
 * CSRF, allowlist and LAN rules also answer 403. Ask the server, which is
 * the only authority, and only send the user to the login page when it says
 * auth is enabled and the session is not authenticated.
 * @param {{ currentRoute: { value: { name?: string | null } }, push: (path: string) => unknown }} router
 * @param {import("./apiClient.js").createApiClient} api
 * @returns {Promise<void>}
 */
export function handleApiAuthError(router, api) {
    if (authErrorCheck) {
        return authErrorCheck;
    }
    authErrorCheck = (async () => {
        try {
            const status = await fetchAuthStatus(api);
            applyAuthStatusToStores(status);
            const target = authNavigationTargetForStatus(router.currentRoute.value, status);
            if ("redirect" in target && router.currentRoute.value.name !== "auth") {
                await router.push(target.redirect);
            }
        } catch {
            // Status unknown. Keep the current page instead of guessing.
        } finally {
            authErrorCheck = null;
        }
    })();
    return authErrorCheck;
}
