// SPDX-License-Identifier: 0BSD

import { validatePluginManifest } from "./pluginManifest.js";
import { loadPluginLabelMap, resolvePluginUiString } from "./pluginLabels.js";
import { validateUiDescriptor } from "./pluginUiDescriptor.js";
import { isKnownHostWidget } from "./pluginHostWidgets.js";
import { grantedPluginPermissions, hasGrantedPluginPermission } from "./pluginPermissions.js";
import { registerNavItem, unregisterNavItem } from "../registries/navRegistry.js";
import { registerTool, unregisterTool } from "../registries/toolsRegistry";
import { onWsEvent, offWsEvent } from "../registries/wsEventRegistry.js";
import {
    handlePluginMapRequest,
    removePluginMapState,
    requiredMapPermission,
    setPluginMapNotifier,
    updatePluginMapEvents,
} from "./pluginMapBridge.js";
import { pluginHookPayloadAllowed, wsEventsForPluginHook } from "./pluginAppEvents.js";
import { apiPath, WS_EVENTS } from "../constants";
import ToastUtils from "../ToastUtils.js";
import { getThemeSnapshot } from "../../theme/themeEngine.js";
import { useConfigStore } from "../stores/configStore.js";

/** @typedef {import('./pluginManifest.js').PluginManifest} PluginManifest */

const FAILURE_REPORT_INTERVAL_MS = 5000;
/** @type {Map<string, number>} */
const lastFailureReportAt = new Map();

/**
 * Route names a plugin may navigate to via api.app.navigate. Params are
 * passed through to vue-router, so only stable named routes are allowed.
 */
const PLUGIN_NAVIGABLE_ROUTES = new Set([
    "about",
    "archives",
    "auth",
    "blocked",
    "bot-setup",
    "bots",
    "call",
    "changelog",
    "contacts",
    "debug-logs",
    "documentation",
    "forwarder",
    "identities",
    "interfaces",
    "licenses",
    "map",
    "message-blocklist",
    "messages",
    "mesh-server",
    "micron-editor",
    "nearby",
    "network-visualiser",
    "nomadnetwork",
    "paper-message",
    "ping",
    "profile.icon",
    "propagation-nodes",
    "relay-chat",
    "repository-server",
    "reticulum-config-editor",
    "rnpath",
    "rnpath-trace",
    "rnprobe",
    "rncp",
    "rnode-flasher",
    "rns-filesync",
    "rnsh",
    "rnstatus",
    "rnx",
    "settings",
    "sieve-filters",
    "tools",
    "traffic",
    "translator",
    "tutorial",
]);

/**
 * @param {string} pluginId
 * @returns {string}
 */
export function pluginRouteName(pluginId) {
    return `plugin-${String(pluginId).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

/**
 * @param {string} pluginId
 * @returns {string}
 */
export function pluginRoutePath(pluginId) {
    return `/plugins/${encodeURIComponent(pluginId)}`;
}

export class PluginHost {
    constructor() {
        /** @type {Map<string, { worker: Worker, cleanup: Array<() => void>, manifest: PluginManifest, lastDescriptor: object | null, lastUiError: string, apiClient: ReturnType<import('../apiClient.js').createApiClient> | null, allowHtmlFrame: boolean, canWriteClipboard: boolean, allowedWidgets: string[], routeName: string | null }>} */
        this.instances = new Map();
        /** @type {Map<string, { promise: Promise<void>, cancelled: boolean, worker: Worker | null }>} */
        this._loadingPlugins = new Map();
        /** @type {import('vue-router').Router | null} */
        this.router = null;
        this._themeListener = null;
    }

    /**
     * @param {import('vue-router').Router} router
     */
    attachRouter(router) {
        this.router = router;
    }

    ensureThemeBridge() {
        if (this._themeListener || typeof window === "undefined") {
            return;
        }
        this._themeListener = (event) => {
            const snapshot = event.detail || getThemeSnapshot(useConfigStore().config);
            for (const instance of this.instances.values()) {
                instance.worker.postMessage({ type: "theme", theme: snapshot });
            }
        };
        window.addEventListener("meshchatx-theme-changed", this._themeListener);
    }

    /**
     * @param {ReturnType<import('../apiClient.js').createApiClient>} apiClient
     * @param {string} [locale]
     */
    async loadEnabledPlugins(apiClient, locale = "en") {
        this.ensureThemeBridge();
        const response = await apiClient.get(apiPath("/plugins"));
        const plugins = Array.isArray(response?.data?.plugins) ? response.data.plugins : [];
        for (const plugin of plugins) {
            if (!plugin || !plugin.enabled) {
                continue;
            }
            // One bad plugin must not prevent every later plugin loading.
            try {
                await this.loadPlugin(plugin, apiClient, locale);
            } catch (err) {
                console.warn(`Plugin ${plugin.id || "?"} failed to load:`, err);
            }
        }
    }

    /**
     * @param {Record<string, unknown>} plugin
     * @param {ReturnType<import('../apiClient.js').createApiClient>} apiClient
     * @param {string} [locale]
     */
    async loadPlugin(plugin, apiClient, locale = "en") {
        const pluginId = plugin.id;
        if (this.instances.has(pluginId)) {
            return;
        }
        const loading = this._loadingPlugins.get(pluginId);
        if (loading) {
            return loading.promise;
        }
        const state = { cancelled: false, worker: null, promise: null };
        state.promise = this._loadPlugin(plugin, apiClient, locale, state).finally(() => {
            this._loadingPlugins.delete(pluginId);
        });
        this._loadingPlugins.set(pluginId, state);
        return state.promise;
    }

    async _loadPlugin(plugin, apiClient, locale, state) {
        const pluginId = plugin.id;
        const manifest = validatePluginManifest(plugin.manifest);
        if (!manifest.frontend) {
            return;
        }
        const labels = await loadPluginLabelMap(apiClient, pluginId, locale, manifest);
        const assetUrl = apiPath(
            `/plugins/${encodeURIComponent(pluginId)}/asset/${manifest.frontend.entry}?v=${encodeURIComponent(manifest.version || "1")}`
        );
        const isWasmFrontend = manifest.frontend.type === "wasm";
        const assetResponse = await apiClient.get(assetUrl, {
            responseType: isWasmFrontend ? "arraybuffer" : "text",
        });
        /** @type {string | undefined} */
        let source;
        /** @type {Uint8Array | undefined} */
        let wasmBytes;
        if (isWasmFrontend) {
            const raw = assetResponse.data;
            wasmBytes = raw instanceof ArrayBuffer ? new Uint8Array(raw) : new Uint8Array(raw ?? new ArrayBuffer(0));
        } else {
            source = typeof assetResponse.data === "string" ? assetResponse.data : String(assetResponse.data ?? "");
        }
        const worker = new Worker(new URL("./pluginWorker.js", import.meta.url), { type: "module" });
        state.worker = worker;
        if (state.cancelled) {
            worker.terminate();
            return;
        }
        const cleanup = [];

        const ui = manifest.ui || {};
        const declaredWidgets = Array.isArray(ui.widgets) ? ui.widgets.filter((w) => isKnownHostWidget(w)) : [];
        const grantedPermissions = grantedPluginPermissions(plugin);
        const allowHtmlFrame = hasGrantedPluginPermission(plugin, "ui:sandboxed-html");
        const canWriteClipboard = hasGrantedPluginPermission(plugin, "clipboard:write");

        worker.onmessage = (event) => {
            this.handleWorkerMessage(pluginId, event.data, apiClient);
        };
        worker.onerror = (event) => {
            void this.reportPluginFailure(
                pluginId,
                event.message || "Plugin worker crashed",
                apiClient,
                "frontend-worker"
            );
            this.unloadPlugin(pluginId);
        };

        const theme = getThemeSnapshot(useConfigStore().config);
        worker.postMessage({
            type: "init",
            pluginId,
            grantedPermissions,
            source,
            wasmBytes,
            labels,
            theme,
            allowHtmlFrame,
            allowedWidgets: declaredWidgets,
        });

        cleanup.push(...this.registerContributions(pluginId, manifest, labels));
        const routeName = this.ensurePluginRoute(pluginId);
        if (routeName) {
            cleanup.push(() => this.removePluginRoute(pluginId, routeName));
        }

        if ((manifest.permissions?.hooks || []).length > 0) {
            const eventHandler = (payload) => {
                if (payload?.plugin_id !== pluginId) {
                    return;
                }
                worker.postMessage({
                    type: "event",
                    event: payload?.event,
                    payload: payload?.payload,
                });
            };
            onWsEvent(WS_EVENTS.PLUGIN_EVENT, eventHandler);
            cleanup.push(() => offWsEvent(WS_EVENTS.PLUGIN_EVENT, eventHandler));
        }

        // Frontend-delivered hooks: subscribe to the mapped WebSocket events
        // for every granted hooks:* permission. Only hooks present in
        // PLUGIN_HOOK_WS_EVENTS fan out here; backend-delivered hooks such as
        // announce.received keep using the plugin.event channel above.
        const grantedHooks = grantedPermissions
            .filter((id) => id.startsWith("hooks:"))
            .map((id) => id.slice("hooks:".length));
        for (const hook of grantedHooks) {
            for (const wsEvent of wsEventsForPluginHook(hook)) {
                const wsHandler = (payload) => {
                    if (!pluginHookPayloadAllowed(payload)) {
                        return;
                    }
                    worker.postMessage({
                        type: "event",
                        event: hook,
                        payload,
                    });
                };
                onWsEvent(wsEvent, wsHandler);
                cleanup.push(() => offWsEvent(wsEvent, wsHandler));
            }
        }

        const requestHandler = async (message) => {
            if (!message || message.type !== "request") {
                return;
            }
            try {
                let result;
                if (message.kind === "invoke") {
                    const response = await apiClient.post(apiPath(`/plugins/${encodeURIComponent(pluginId)}/invoke`), {
                        method: message.payload.method,
                        args: message.payload.args,
                    });
                    result = response.data?.result;
                } else if (message.kind === "manager") {
                    const response = await apiClient.post(apiPath(`/plugins/${encodeURIComponent(pluginId)}/invoke`), {
                        method: "callManager",
                        args: message.payload,
                    });
                    result = response.data?.result;
                } else if (message.kind === "clipboard") {
                    if (!canWriteClipboard) {
                        throw new Error("clipboard:write permission not granted");
                    }
                    const text = String(message.payload?.text || "");
                    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
                        await navigator.clipboard.writeText(text);
                        result = { ok: true };
                    } else {
                        throw new Error("Clipboard unavailable");
                    }
                } else if (message.kind === "theme") {
                    result = getThemeSnapshot(useConfigStore().config);
                } else if (message.kind === "map") {
                    const required = requiredMapPermission(message.payload?.action);
                    if (required && !grantedPermissions.includes(required)) {
                        throw new Error(`${required} permission not granted`);
                    }
                    result = await handlePluginMapRequest(pluginId, message.payload || {}, {
                        router: this.router,
                    });
                } else if (message.kind === "storage") {
                    if (!grantedPermissions.includes("storage:isolated")) {
                        throw new Error("storage:isolated permission not granted");
                    }
                    const response = await apiClient.post(apiPath(`/plugins/${encodeURIComponent(pluginId)}/storage`), {
                        action: message.payload?.action,
                        key: message.payload?.key,
                        value: message.payload?.value,
                    });
                    result = response.data?.result;
                } else if (message.kind === "netfetch") {
                    if (!grantedPermissions.includes("network:fetch")) {
                        throw new Error("network:fetch permission not granted");
                    }
                    const response = await apiClient.post(apiPath(`/plugins/${encodeURIComponent(pluginId)}/fetch`), {
                        url: message.payload?.url,
                        method: message.payload?.method,
                        headers: message.payload?.headers,
                        body: message.payload?.body,
                    });
                    result = response.data?.result;
                } else if (message.kind === "navigate") {
                    const route = String(message.payload?.route || "");
                    if (!PLUGIN_NAVIGABLE_ROUTES.has(route)) {
                        throw new Error(`route not allowed: ${route || "?"}`);
                    }
                    if (!this.router) {
                        throw new Error("router is not available");
                    }
                    const params = message.payload?.params;
                    if (
                        params !== undefined &&
                        (typeof params !== "object" || params === null || Array.isArray(params))
                    ) {
                        throw new Error("params must be an object");
                    }
                    if (params && JSON.stringify(params).length > 8192) {
                        throw new Error("params too large");
                    }
                    await this.router.push({ name: route, params: params || {} });
                    result = { ok: true };
                } else if (message.kind === "clipboard-read") {
                    if (!grantedPermissions.includes("clipboard:read")) {
                        throw new Error("clipboard:read permission not granted");
                    }
                    if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
                        result = { text: await navigator.clipboard.readText() };
                    } else {
                        throw new Error("Clipboard read unavailable");
                    }
                }
                worker.postMessage({ requestId: message.requestId, result });
            } catch (error) {
                worker.postMessage({
                    requestId: message.requestId,
                    error: error?.message || String(error),
                });
            }
        };
        worker.addEventListener("message", (event) => {
            void requestHandler(event.data);
        });

        if (state.cancelled || this.instances.has(pluginId)) {
            worker.terminate();
            for (const fn of cleanup) fn();
            return;
        }
        this.instances.set(pluginId, {
            worker,
            cleanup,
            manifest,
            lastDescriptor: null,
            lastUiError: "",
            apiClient,
            allowHtmlFrame,
            canWriteClipboard,
            allowedWidgets: declaredWidgets,
            routeName,
            grantedPermissions,
        });
        setPluginMapNotifier(pluginId, (mapMessage) => {
            try {
                worker.postMessage(mapMessage);
            } catch {
                // Worker may be terminating.
            }
        });
    }

    /**
     * @param {string} pluginId
     * @returns {string | null}
     */
    ensurePluginRoute(pluginId) {
        if (!this.router) {
            return null;
        }
        const name = pluginRouteName(pluginId);
        if (this.router.hasRoute(name)) {
            return name;
        }
        this.router.addRoute({
            name,
            path: pluginRoutePath(pluginId),
            component: () => import("../../components/plugins/PluginPage.vue"),
            props: { pluginId },
        });
        return name;
    }

    /**
     * @param {string} pluginId
     * @param {string} routeName
     */
    removePluginRoute(pluginId, routeName) {
        if (!this.router) {
            return;
        }
        // Keep the bundled example route stable for deep links.
        if (pluginId === "com.meshchatx.mcx-hello" && routeName === "plugin-mcx-hello") {
            return;
        }
        if (pluginId === "com.meshchatx.mcx-hello") {
            return;
        }
        if (this.router.hasRoute(routeName)) {
            this.router.removeRoute(routeName);
        }
    }

    /**
     * @param {string} pluginId
     * @param {string} reason
     * @param {ReturnType<import('../apiClient.js').createApiClient>} apiClient
     * @param {string} [source]
     */
    async reportPluginFailure(pluginId, reason, apiClient, source = "frontend") {
        const now = Date.now();
        const last = lastFailureReportAt.get(pluginId) || 0;
        if (now - last < FAILURE_REPORT_INTERVAL_MS) {
            return;
        }
        lastFailureReportAt.set(pluginId, now);
        try {
            await apiClient.post(apiPath(`/plugins/${encodeURIComponent(pluginId)}/report-failure`), {
                reason,
                source,
            });
        } catch (error) {
            console.debug("Plugin failure report failed:", error);
        }
    }

    getLastDescriptor(pluginId) {
        return this.instances.get(pluginId)?.lastDescriptor ?? null;
    }

    getLastUiError(pluginId) {
        return this.instances.get(pluginId)?.lastUiError || "";
    }

    getPluginUiCaps(pluginId) {
        const instance = this.instances.get(pluginId);
        return {
            allowedWidgets: instance?.allowedWidgets || [],
            allowHtmlFrame: Boolean(instance?.allowHtmlFrame),
        };
    }

    requestUiRefresh(pluginId) {
        const instance = this.instances.get(pluginId);
        if (!instance) {
            return;
        }
        instance.worker.postMessage({ type: "refresh-ui" });
    }

    /**
     * @param {string} pluginId
     * @param {PluginManifest} manifest
     * @param {Record<string, string>} labels
     */
    registerContributions(pluginId, manifest, labels) {
        const cleanup = [];
        const contributes = manifest.contributes || {};
        for (const item of contributes.navItems || []) {
            registerNavItem({
                ...item,
                pluginId,
                label: resolvePluginUiString(labels, item.labelKey, manifest),
            });
            cleanup.push(() => unregisterNavItem(item.id));
        }
        for (const item of contributes.toolsPageEntries || []) {
            registerTool({
                ...item,
                pluginId,
                title: resolvePluginUiString(labels, item.titleKey, manifest),
                description: resolvePluginUiString(labels, item.descriptionKey, manifest),
            });
            cleanup.push(() => unregisterTool(item.name));
        }
        return cleanup;
    }

    /**
     * @param {string} pluginId
     * @param {unknown} message
     * @param {ReturnType<import('../apiClient.js').createApiClient>} [apiClient]
     */
    handleWorkerMessage(pluginId, message, apiClient) {
        if (!message || typeof message !== "object") {
            return;
        }
        if (message.type === "ui") {
            const instance = this.instances.get(pluginId);
            const validated = validateUiDescriptor(message.descriptor, {
                pluginId,
                allowHtmlFrame: Boolean(instance?.allowHtmlFrame),
                allowedWidgets: instance?.allowedWidgets || [],
            });
            if (!validated.ok) {
                if (instance) {
                    instance.lastUiError = validated.error;
                }
                window.dispatchEvent(
                    new CustomEvent("meshchatx-plugin-ui-error", {
                        detail: { pluginId, message: validated.error, uiError: true },
                    })
                );
                window.dispatchEvent(
                    new CustomEvent("meshchatx-plugin-ui", {
                        detail: {
                            pluginId,
                            descriptor: instance?.lastDescriptor || null,
                            error: validated.error,
                        },
                    })
                );
                return;
            }
            if (instance) {
                instance.lastDescriptor = validated.descriptor;
                instance.lastUiError = "";
            }
            window.dispatchEvent(
                new CustomEvent("meshchatx-plugin-ui", {
                    detail: { pluginId, descriptor: validated.descriptor, error: "" },
                })
            );
        }
        if (message.type === "error") {
            const client = apiClient || this.instances.get(pluginId)?.apiClient;
            if (client) {
                void this.reportPluginFailure(pluginId, message.message || "Plugin activation failed", client);
            }
            window.dispatchEvent(
                new CustomEvent("meshchatx-plugin-error", {
                    detail: { pluginId, message: message.message },
                })
            );
            this.unloadPlugin(pluginId);
        }
        if (message.type === "toast") {
            ToastUtils.show(message.message || "", message.toastType || "info", message.duration ?? 5000);
        }
        if (message.type === "map-subscribe") {
            if (this.instances.get(pluginId)?.grantedPermissions?.includes("map:read")) {
                updatePluginMapEvents(pluginId, message.events, Boolean(message.subscribe));
            }
        }
        if (message.type === "download") {
            let url = null;
            let anchor = null;
            try {
                const blob = new Blob([message.data || ""], {
                    type: "application/json",
                });
                url = URL.createObjectURL(blob);
                anchor = document.createElement("a");
                anchor.href = url;
                anchor.download = message.filename || "download.json";
                document.body.appendChild(anchor);
                anchor.click();
            } catch (e) {
                console.error("Plugin download failed:", e);
            } finally {
                anchor?.remove();
                if (url) {
                    URL.revokeObjectURL(url);
                }
            }
        }
    }

    unloadPlugin(pluginId) {
        const loading = this._loadingPlugins.get(pluginId);
        if (loading) {
            loading.cancelled = true;
            if (loading.worker) {
                loading.worker.terminate();
            }
        }
        lastFailureReportAt.delete(pluginId);
        const instance = this.instances.get(pluginId);
        if (!instance) {
            return;
        }
        instance.worker.terminate();
        for (const fn of instance.cleanup) {
            fn();
        }
        this.instances.delete(pluginId);
        removePluginMapState(pluginId);
    }

    postAction(pluginId, actionId) {
        const instance = this.instances.get(pluginId);
        if (!instance) {
            return;
        }
        instance.worker.postMessage({ type: "action", actionId });
    }

    postInput(pluginId, id, value) {
        const instance = this.instances.get(pluginId);
        if (!instance) {
            return;
        }
        instance.worker.postMessage({ type: "input", id, value });
    }
}

export const pluginHost = new PluginHost();
