// SPDX-License-Identifier: 0BSD

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRouter, createWebHashHistory } from "vue-router";
import {
    AUTH_STATUS_TIMEOUT_MS,
    applyAuthStatusToStores,
    authNavigationTargetForStatus,
    fetchAuthStatus,
    handleApiAuthError,
    resolveAuthNavigation,
} from "../../meshchatx/src/frontend/js/authSessionSync.js";
import { useAuthStore } from "../../meshchatx/src/frontend/js/stores/authStore.ts";

describe("authSessionSync", () => {
    beforeEach(() => {
        useAuthStore().authSessionResolved = false;
        useAuthStore().authEnabled = false;
        useAuthStore().authenticated = false;
        useAuthStore().demoMode = false;
        useAuthStore().isLoopbackBind = true;
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it("applies auth status into the auth store", () => {
        applyAuthStatusToStores({
            auth_enabled: true,
            authenticated: true,
            demo_mode: true,
            is_loopback_bind: false,
        });
        expect(useAuthStore().authEnabled).toBe(true);
        expect(useAuthStore().authenticated).toBe(true);
        expect(useAuthStore().demoMode).toBe(true);
        expect(useAuthStore().isLoopbackBind).toBe(false);
        expect(useAuthStore().authSessionResolved).toBe(true);
    });

    it("routes authenticated users away from auth", () => {
        const target = authNavigationTargetForStatus({ name: "auth" }, { auth_enabled: true, authenticated: true });
        expect(target).toEqual({ redirect: "/" });
    });

    it("routes unauthenticated users to auth", () => {
        const target = authNavigationTargetForStatus(
            { name: "messages" },
            { auth_enabled: true, authenticated: false }
        );
        expect(target).toEqual({ redirect: "/auth" });
    });

    it("aborts auth status fetch after timeout so navigation guards cannot hang", async () => {
        vi.useFakeTimers();
        const api = {
            get: vi.fn((_path, config) => {
                return new Promise((resolve, reject) => {
                    if (config?.signal?.aborted) {
                        reject(new DOMException("Aborted", "AbortError"));
                        return;
                    }
                    config?.signal?.addEventListener("abort", () => {
                        reject(new DOMException("Aborted", "AbortError"));
                    });
                });
            }),
        };

        const pending = fetchAuthStatus(api);
        const assertion = expect(pending).rejects.toMatchObject({ name: "AbortError" });
        await vi.advanceTimersByTimeAsync(AUTH_STATUS_TIMEOUT_MS + 1);
        await assertion;
        expect(api.get).toHaveBeenCalledTimes(1);
    });

    it("allows navigation when auth is disabled", async () => {
        const api = {
            get: vi.fn().mockResolvedValue({
                data: { auth_enabled: false, authenticated: false },
            }),
        };
        expect(await resolveAuthNavigation({ name: "messages" }, api)).toEqual({ allow: true });
        expect(useAuthStore().authEnabled).toBe(false);
        expect(useAuthStore().authSessionResolved).toBe(true);
    });

    it("lets an unauthenticated user stay on the auth page", async () => {
        const api = {
            get: vi.fn().mockResolvedValue({
                data: { auth_enabled: true, authenticated: false },
            }),
        };
        expect(await resolveAuthNavigation({ name: "auth" }, api)).toEqual({ allow: true });
        expect(useAuthStore().authenticated).toBe(false);
    });

    it("redirects an unauthenticated user away from messages", async () => {
        const api = {
            get: vi.fn().mockResolvedValue({
                data: { auth_enabled: true, authenticated: false },
            }),
        };
        expect(await resolveAuthNavigation({ name: "messages" }, api)).toEqual({ redirect: "/auth" });
        expect(useAuthStore().authEnabled).toBe(true);
        expect(useAuthStore().authenticated).toBe(false);
    });

    it("allows navigation when auth status fetch times out during backend outage", async () => {
        vi.useFakeTimers();
        const api = {
            get: vi.fn((_path, config) => {
                return new Promise((resolve, reject) => {
                    if (config?.signal?.aborted) {
                        reject(new DOMException("Aborted", "AbortError"));
                        return;
                    }
                    config?.signal?.addEventListener("abort", () => {
                        reject(new DOMException("Aborted", "AbortError"));
                    });
                });
            }),
        };

        const pending = resolveAuthNavigation({ name: "messages" }, api);
        await vi.advanceTimersByTimeAsync(AUTH_STATUS_TIMEOUT_MS + 1);
        const decision = await pending;
        expect(decision).toEqual({ allow: true });
        expect(useAuthStore().authSessionResolved).toBe(true);
    });
});

describe("api auth errors", () => {
    const makeRouter = (name = "messages") => ({
        currentRoute: { value: { name } },
        push: vi.fn().mockResolvedValue(undefined),
    });
    const apiWith = (data) => ({ get: vi.fn().mockResolvedValue({ data }) });

    beforeEach(() => {
        useAuthStore().authSessionResolved = false;
        useAuthStore().authEnabled = false;
        useAuthStore().authenticated = false;
    });

    it("does not show the login page when a stray 403 arrives and auth is disabled", async () => {
        const router = makeRouter();
        await handleApiAuthError(router, apiWith({ auth_enabled: false, authenticated: false }));
        expect(router.push).not.toHaveBeenCalled();
        expect(useAuthStore().authEnabled).toBe(false);
    });

    it("sends the user to the login page when the server says auth is on and the session is gone", async () => {
        const router = makeRouter();
        await handleApiAuthError(router, apiWith({ auth_enabled: true, authenticated: false }));
        expect(router.push).toHaveBeenCalledWith("/auth");
        expect(useAuthStore().authEnabled).toBe(true);
        expect(useAuthStore().authenticated).toBe(false);
    });

    it("keeps the page when the session is still valid", async () => {
        const router = makeRouter();
        await handleApiAuthError(router, apiWith({ auth_enabled: true, authenticated: true }));
        expect(router.push).not.toHaveBeenCalled();
        expect(useAuthStore().authenticated).toBe(true);
    });

    it("does not push to auth when already on the auth page", async () => {
        const router = makeRouter("auth");
        await handleApiAuthError(router, apiWith({ auth_enabled: true, authenticated: false }));
        expect(router.push).not.toHaveBeenCalled();
    });

    it("keeps the page when the status check itself fails", async () => {
        const router = makeRouter();
        const api = { get: vi.fn().mockRejectedValue(Object.assign(new Error("x"), { response: { status: 403 } })) };
        await handleApiAuthError(router, api);
        expect(router.push).not.toHaveBeenCalled();
    });

    it("runs one status check for a burst of errors", async () => {
        const router = makeRouter();
        const api = apiWith({ auth_enabled: true, authenticated: false });
        await Promise.all([
            handleApiAuthError(router, api),
            handleApiAuthError(router, api),
            handleApiAuthError(router, api),
        ]);
        expect(api.get).toHaveBeenCalledTimes(1);
        expect(router.push).toHaveBeenCalledTimes(1);
    });

    it("lets navigation through when the guard status fetch gets a 403", async () => {
        const api = { get: vi.fn().mockRejectedValue(Object.assign(new Error("x"), { response: { status: 403 } })) };
        expect(await resolveAuthNavigation({ name: "messages" }, api)).toEqual({ allow: true });
        expect(useAuthStore().authenticated).toBe(false);
        expect(useAuthStore().authEnabled).toBe(false);
    });
});

describe("router auth guard", () => {
    it("redirects unauthenticated navigation through the same beforeEach decision as main.js", async () => {
        const router = createRouter({
            history: createWebHashHistory(),
            routes: [
                { path: "/", name: "messages", component: { template: "<div/>" } },
                { path: "/auth", name: "auth", component: { template: "<div/>" } },
            ],
        });
        const api = {
            get: vi.fn().mockResolvedValue({
                data: { auth_enabled: true, authenticated: false },
            }),
        };
        router.beforeEach(async (to, _from, next) => {
            const decision = await resolveAuthNavigation(to, api);
            if (decision.allow) {
                next();
                return;
            }
            next(decision.redirect);
        });
        await router.push("/");
        await router.isReady();
        expect(router.currentRoute.value.name).toBe("auth");
    });
});

describe("auth boot defaults", () => {
    it("keeps authSessionResolved false until status is applied", () => {
        const store = useAuthStore();
        store.$reset();
        expect(store.authSessionResolved).toBe(false);
        applyAuthStatusToStores({ auth_enabled: true, authenticated: true });
        expect(store.authSessionResolved).toBe(true);
    });
});
