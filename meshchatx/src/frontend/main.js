import { createApp } from "vue";
import { createPinia, setActivePinia } from "pinia";
import { createRouter, createWebHashHistory } from "vue-router";
import { createI18n } from "vue-i18n";
import vClickOutside from "./libs/clickOutside.js";
import DOMPurify from "dompurify";
import "./style.css";
import { injectMeshchatThemeVariables } from "./theme/designTokens.js";
import { registerUiI18n } from "./js/localeLoader.js";

injectMeshchatThemeVariables();

window.DOMPurify = DOMPurify;
import "./fonts/RobotoMonoNerdFont/font.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/700.css";
import { startCodec2ScriptsBackgroundLoad } from "./js/Codec2Loader";
import { createApiClient } from "./js/apiClient.js";
import { fetchCsrfToken } from "./js/csrfToken.js";
import { apiPath, STORAGE_KEYS } from "./js/constants";
import { registerCoreContributions } from "./js/registries/registerCoreContributions";
import { installWsEventBridge } from "./js/registries/wsEventBridge.js";
import { pluginHost } from "./js/plugins/PluginHost.js";
import { useAuthStore } from "./js/stores/authStore";
import { useNetworkStore } from "./js/stores/networkStore";
import { recoveryLocationForNetworkError } from "./js/networkRecovery.js";
import DesktopUtils from "./js/DesktopUtils.js";
import { installDesktopZoom } from "./js/desktopZoom.js";
import {
    decideControllerChangeReload,
    isIgnorableServiceWorkerRegistrationError,
    serviceWorkerRegisterOptions,
    shouldRegisterServiceWorker,
    unregisterServiceWorkersIfPresent,
} from "./js/pwa/swClientRegister.js";
import "./js/HeapMonitor.js";

registerCoreContributions();
installWsEventBridge();

// Active before bootstrap so early store access resolves
// the same instance the app later installs.
const pinia = createPinia();
setActivePinia(pinia);

import App from "./components/App.vue";
import ChangelogModal from "./components/ChangelogModal.vue";
import TutorialModal from "./components/TutorialModal.vue";
import enMessages from "./locales/en.json";

const i18n = createI18n({
    legacy: false,
    locale: "en",
    fallbackLocale: "en",
    messages: {
        en: enMessages,
    },
});
registerUiI18n(i18n);

if (!window.location.hash || window.location.hash === "#") {
    history.replaceState(null, "", "#/messages");
}

const router = createRouter({
    history: createWebHashHistory(),
    routes: [
        {
            name: "auth",
            path: "/auth",
            component: () => import("./components/auth/AuthPage.vue"),
        },
        {
            path: "/",
            redirect: "/messages",
        },
        {
            name: "about",
            path: "/about",
            component: () => import("./components/about/AboutPage.vue"),
        },
        {
            name: "interfaces",
            path: "/interfaces",
            component: () => import("./components/interfaces/InterfacesPage.vue"),
        },
        {
            name: "interfaces.add",
            path: "/interfaces/add",
            component: () => import("./components/interfaces/AddInterfacePage.vue"),
        },
        {
            name: "interfaces.edit",
            path: "/interfaces/edit",
            component: () => import("./components/interfaces/AddInterfacePage.vue"),
            props: {
                interface_name: String,
            },
        },
        {
            name: "messages",
            path: "/messages/:destinationHash?",
            props: true,
            meta: { stableKey: true },
            component: () => import("./components/messages/MessagesPage.vue"),
        },
        {
            name: "contacts",
            path: "/contacts",
            component: () => import("./components/contacts/ContactsPage.vue"),
        },
        {
            name: "map",
            path: "/map",
            meta: { keepAlive: true },
            component: () => import("./components/map/MapBrowser.vue"),
        },
        {
            name: "map-popout",
            path: "/popout/map",
            meta: { popoutType: "map", isPopout: true },
            component: () => import("./components/map/MapPage.vue"),
        },
        {
            name: "messages-popout",
            path: "/popout/messages/:destinationHash?",
            props: true,
            meta: { popoutType: "conversation", isPopout: true },
            component: () => import("./components/messages/MessagesPage.vue"),
        },
        {
            name: "network-visualiser",
            path: "/network-visualiser",
            component: () => import("./components/network-visualiser/NetworkVisualiserPage.vue"),
        },
        {
            name: "nomadnetwork",
            path: "/nomadnetwork/:destinationHash?",
            props: true,
            meta: { keepAlive: true },
            component: () => import("./components/nomadnetwork/NomadNetworkBrowser.vue"),
        },
        {
            name: "relay-chat",
            path: "/relay-chat",
            component: () => import("./components/relay/RelayChatPage.vue"),
        },
        {
            name: "relay-chat-popout",
            path: "/popout/relay-chat/:hubHash/:room?",
            props: true,
            meta: { popoutType: "relay", isPopout: true },
            component: () => import("./components/relay/RelayChatPage.vue"),
        },
        {
            name: "archives",
            path: "/archives",
            component: () => import("./components/archives/ArchivesPage.vue"),
        },
        {
            name: "nomadnetwork-popout",
            path: "/popout/nomadnetwork/:destinationHash?",
            props: true,
            meta: { popoutType: "nomad", isPopout: true },
            component: () => import("./components/nomadnetwork/NomadNetworkPage.vue"),
        },
        {
            name: "propagation-nodes",
            path: "/propagation-nodes",
            component: () => import("./components/propagation-nodes/PropagationNodesPage.vue"),
        },
        {
            name: "ping",
            path: "/ping",
            component: () => import("./components/ping/PingPage.vue"),
        },
        {
            name: "rncp",
            path: "/rncp",
            component: () => import("./components/rncp/RNCPPage.vue"),
        },
        {
            name: "rns-filesync",
            path: "/rns-filesync",
            component: () => import("./components/filesync/RnsFilesyncPage.vue"),
        },
        {
            name: "rnsh",
            path: "/rnsh",
            component: () => import("./components/tools/RNSHManagerPage.vue"),
        },
        {
            name: "rnx",
            path: "/rnx",
            component: () => import("./components/tools/RNXManagerPage.vue"),
        },
        {
            name: "rnstatus",
            path: "/rnstatus",
            component: () => import("./components/rnstatus/RNStatusPage.vue"),
        },
        {
            name: "traffic",
            path: "/traffic",
            component: () => import("./components/tools/TrafficPage.vue"),
        },
        {
            name: "rnpath",
            path: "/rnpath",
            component: () => import("./components/tools/RNPathPage.vue"),
        },
        {
            name: "rnpath-trace",
            path: "/rnpath-trace",
            component: () => import("./components/tools/RNPathTracePage.vue"),
        },
        {
            name: "rnprobe",
            path: "/rnprobe",
            component: () => import("./components/rnprobe/RNProbePage.vue"),
        },
        {
            name: "translator",
            path: "/translator",
            component: () => import("./components/translator/TranslatorPage.vue"),
        },
        {
            name: "bots",
            path: "/bots",
            component: () => import("./components/tools/BotsPage.vue"),
        },
        {
            name: "bot-setup",
            path: "/bots/new",
            component: () => import("./components/tools/BotSetupPage.vue"),
        },
        {
            name: "forwarder",
            path: "/forwarder",
            component: () => import("./components/forwarder/ForwarderPage.vue"),
        },
        {
            name: "micron-editor",
            path: "/micron-editor",
            component: () => import("./components/micron-editor/MicronEditorPage.vue"),
        },
        {
            name: "reticulum-config-editor",
            path: "/tools/reticulum-config-editor",
            component: () => import("./components/tools/ReticulumConfigEditorPage.vue"),
        },
        {
            name: "mesh-server",
            path: "/mesh-server",
            component: () => import("./components/page-nodes/PageNodesPage.vue"),
        },
        {
            name: "documentation",
            path: "/documentation",
            component: () => import("./components/docs/DocsPage.vue"),
        },
        {
            name: "profile.icon",
            path: "/profile/icon",
            component: () => import("./components/profile/ProfileIconPage.vue"),
        },
        {
            name: "settings",
            path: "/settings",
            component: () => import("./components/settings/SettingsPage.vue"),
        },
        {
            name: "identities",
            path: "/identities",
            component: () => import("./components/settings/IdentitiesPage.vue"),
        },
        {
            name: "blocked",
            path: "/blocked",
            component: () => import("./components/blocked/BlockedPage.vue"),
        },
        {
            name: "tools",
            path: "/tools",
            component: () => import("./components/tools/ToolsPage.vue"),
        },
        {
            name: "licenses",
            path: "/licenses",
            component: () => import("./components/licenses/LicensesPage.vue"),
        },
        {
            name: "paper-message",
            path: "/tools/paper-message",
            component: () => import("./components/tools/PaperMessagePage.vue"),
        },
        {
            name: "nearby",
            path: "/tools/nearby",
            component: () => import("./components/tools/NearbyPage.vue"),
        },
        {
            name: "sieve-filters",
            path: "/tools/sieve-filters",
            component: () => import("./components/tools/SieveFiltersPage.vue"),
        },
        {
            name: "message-blocklist",
            path: "/tools/message-blocklist",
            component: () => import("./components/tools/MessageBlocklistPage.vue"),
        },
        {
            name: "rnode-flasher",
            path: "/tools/rnode-flasher",
            component: () => import("./components/tools/RNodeFlasherPage.vue"),
        },
        {
            name: "repository-server",
            path: "/tools/repository-server",
            component: () => import("./components/tools/RepositoryServerPage.vue"),
        },
        {
            name: "debug-logs",
            path: "/debug/logs",
            component: () => import("./components/debug/DebugLogsPage.vue"),
        },
        {
            name: "call",
            path: "/call",
            component: () => import("./components/call/CallPage.vue"),
        },
        {
            name: "call-popout",
            path: "/popout/call",
            meta: { isPopout: true },
            component: () => import("./components/call/CallPage.vue"),
        },
        {
            name: "plugin-mcx-hello",
            path: "/plugins/com.meshchatx.mcx-hello",
            component: () => import("./components/plugins/PluginPage.vue"),
            props: { pluginId: "com.meshchatx.mcx-hello" },
        },
        {
            name: "changelog",
            path: "/changelog",
            component: ChangelogModal,
            meta: { isPage: true },
        },
        {
            name: "tutorial",
            path: "/tutorial",
            component: TutorialModal,
            meta: { isPage: true },
        },
    ],
});

pluginHost.attachRouter(router);

window.api = createApiClient({
    onAuthError() {
        return handleApiAuthError(router, window.api);
    },
});

import { waitForMeshReady, waitForNetworkReady } from "./js/networkStartupWait.js";
import { handleApiAuthError, resolveAuthNavigation } from "./js/authSessionSync.js";
import { reportFatalError, clearFatalError, default as fatalErrorState } from "./js/fatalErrorState.js";
import { showBootSplashFatalError } from "./js/bootSplashError.js";
import { applyRenderMode } from "./js/renderMode.js";

function setBootSplashLine(text) {
    const splash = typeof document !== "undefined" ? document.getElementById("meshchatx-boot-splash") : null;
    const line = splash?.querySelector("[data-boot-line]");
    if (line && text) {
        line.textContent = text;
    }
}

function markBootSplashError() {
    const splash = typeof document !== "undefined" ? document.getElementById("meshchatx-boot-splash") : null;
    if (splash) {
        splash.setAttribute("data-state", "error");
    }
}

const networkStore = useNetworkStore();
const authStore = useAuthStore();

// Register the service worker before waiting on the backend: the update and
// reload machinery must exist even when startup ends on the unreachable page,
// or a stale controlled copy has no path to a newer bundle.
function registerMeshchatServiceWorker() {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
        return;
    }
    if (
        !shouldRegisterServiceWorker({
            isDev: import.meta.env.DEV,
            isDesktop: DesktopUtils.isDesktop(),
        })
    ) {
        void unregisterServiceWorkersIfPresent(navigator.serviceWorker).catch(() => {});
        return;
    }
    let refreshing = false;
    // One-time snapshot misses updates in pages that loaded uncontrolled: the
    // first controllerchange is the claim, the second is a real update.
    let sawController = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
        const decision = decideControllerChangeReload({ hadController: sawController, refreshing });
        refreshing = decision.nextRefreshing;
        if (decision.shouldReload) {
            window.location.reload();
            return;
        }
        sawController = true;
    });
    // The worker also announces activation. Reload if the controllerchange
    // listener attached after the switch already happened.
    navigator.serviceWorker.addEventListener("message", (event) => {
        if (event?.data?.type !== "meshchatx-sw-updated" || !navigator.serviceWorker.controller || refreshing) {
            return;
        }
        refreshing = true;
        window.location.reload();
    });
    navigator.serviceWorker
        .register("/service-worker.js", serviceWorkerRegisterOptions())
        .then((registration) => {
            const requestUpdate = () => {
                try {
                    void registration.update();
                } catch {
                    // ignore update failures
                }
            };
            document.addEventListener("visibilitychange", () => {
                if (document.visibilityState === "visible") {
                    requestUpdate();
                }
            });
            requestUpdate();
        })
        .catch((error) => {
            if (isIgnorableServiceWorkerRegistrationError(error)) {
                return;
            }
            console.debug("Service worker registration failed:", error);
        });
}

registerMeshchatServiceWorker();
installDesktopZoom();

const networkReady = await waitForNetworkReady({
    onLine: setBootSplashLine,
    onErrorState: markBootSplashError,
    onDegraded: (error) => {
        networkStore.networkDegraded = true;
        networkStore.networkDegradedError = error || "RNS unavailable";
        networkStore.networkStarting = false;
        networkStore.networkReady = false;
    },
    onFirstStartup: (isFirst) => {
        networkStore.firstStartup = Boolean(isFirst);
    },
});
if (networkReady) {
    if (networkReady === "degraded") {
        networkStore.networkDegraded = true;
        networkStore.networkStarting = false;
        networkStore.networkReady = false;
    } else if (networkReady === "ui") {
        networkStore.networkStarting = true;
        networkStore.networkReady = false;
    } else {
        networkStore.networkStarting = false;
        networkStore.networkReady = true;
    }
    try {
        const statusResponse = await window.api.get(apiPath("/status"));
        authStore.demoMode = !!statusResponse.data?.demo_mode;
        if (typeof statusResponse.data?.first_startup === "boolean") {
            networkStore.firstStartup = statusResponse.data.first_startup;
        }
        if (
            networkStore.networkStarting &&
            (statusResponse.data?.network_ready === true || statusResponse.data?.status === "ok")
        ) {
            // RNS finished while the extra status fetch was in flight.
            // Without this the starting banner flashes after the splash.
            networkStore.networkStarting = false;
            networkStore.networkReady = true;
            networkStore.networkDegraded = false;
            networkStore.networkDegradedError = null;
        }
        if (statusResponse.data?.status === "failed") {
            networkStore.networkDegraded = true;
            networkStore.networkDegradedError =
                statusResponse.data?.error || networkStore.networkDegradedError || "RNS unavailable";
            networkStore.networkStarting = false;
            networkStore.networkReady = false;
        }
        if (typeof statusResponse.data?.is_loopback_bind === "boolean") {
            authStore.isLoopbackBind = statusResponse.data.is_loopback_bind;
        }
    } catch {
        // status optional during early boot
    }
    if (authStore.demoMode) {
        try {
            const { DEMO_UI_LANGUAGE_STORAGE_KEY } = await import("./js/demoUiPrefs.js");
            const { setLocale } = await import("./js/localeLoader.js");
            const storedLang =
                typeof localStorage !== "undefined" ? localStorage.getItem(DEMO_UI_LANGUAGE_STORAGE_KEY) : null;
            if (storedLang) {
                await setLocale(i18n, storedLang);
            }
        } catch {
            // locale overlay optional
        }
    }
    try {
        await fetchCsrfToken(window.api);
    } catch {
        // CSRF token will be retried on the next mutating request if needed.
    }

    router.beforeEach(async (to) => {
        const decision = await resolveAuthNavigation(to, window.api);
        return decision.allow ? true : decision.redirect;
    });

    function removeBootSplash(splash) {
        if (!splash || !splash.isConnected) {
            return;
        }
        splash.setAttribute("aria-busy", "false");
        splash.style.transition = "opacity 140ms ease";
        splash.style.opacity = "0";
        window.setTimeout(() => {
            if (splash.isConnected) {
                splash.remove();
            }
        }, 160);
    }

    function preloadCriticalRouteChunks() {
        void import("./components/messages/MessagesPage.vue");
        void import("./components/contacts/ContactsPage.vue");
        void import("./components/interfaces/InterfacesPage.vue");
    }

    async function bootstrap() {
        const splash = typeof document !== "undefined" ? document.getElementById("meshchatx-boot-splash") : null;
        // The Wails shell reports renderMode "software" for environments
        // where WebKitGTK flickers on opacity transitions (Flatpak, GPU
        // off). Tag <html> before mount so the route fade stays disabled.
        if (window.desktop?.runtimeInfo) {
            window.desktop
                .runtimeInfo()
                .then((info) => applyRenderMode(document.documentElement, info))
                .catch(() => {});
        }
        const app = createApp(App);
        app.config.errorHandler = (err, _instance, info) => {
            console.error("MeshChatX render error:", err, info);
            reportFatalError({
                kind: "frontend",
                message: err?.message || String(err),
                stack: err?.stack,
                context: typeof info === "string" ? info : "",
            });
        };
        router.onError((error) => {
            console.error("MeshChatX router error:", error);
            reportFatalError({
                kind: "frontend",
                message: error?.message || String(error),
                stack: error?.stack,
                context: "router",
            });
        });
        // A render crash in one view must not brick the whole app: after a
        // successful navigation, clear the overlay. If the next route also
        // crashes, the errorHandler re-reports it. Boot failures stay fatal.
        router.afterEach(() => {
            if (fatalErrorState.active && fatalErrorState.active !== fatalErrorState.bootFailure) {
                clearFatalError();
            }
        });
        // v-escape-close="handler" on a v-if dialog wrapper registers an
        // Escape key listener only while that element is mounted.
        app.directive("escape-close", {
            mounted(el, binding) {
                el.__escapeCloseHandler = (e) => {
                    if (e.key === "Escape" && typeof binding.value === "function") {
                        e.stopPropagation();
                        binding.value(e);
                    }
                };
                document.addEventListener("keydown", el.__escapeCloseHandler);
            },
            unmounted(el) {
                document.removeEventListener("keydown", el.__escapeCloseHandler);
            },
        });
        try {
            app.use(pinia).use(router).use(i18n).use(vClickOutside).mount("#app");
        } catch (e) {
            console.error("MeshChatX bootstrap failed:", e);
            showBootSplashFatalError({
                kind: "frontend",
                title: "Failed to start",
                message: "Failed to start. Try reloading the page.",
                details: e?.message ? String(e.message) : "",
                stack: e?.stack,
            });
            return;
        }
        try {
            const pendingRoute = localStorage.getItem(STORAGE_KEYS.OPEN_AFTER_RELAUNCH);
            if (pendingRoute) {
                localStorage.removeItem(STORAGE_KEYS.OPEN_AFTER_RELAUNCH);
                if (pendingRoute.startsWith("#/")) {
                    void router.replace(pendingRoute.slice(1));
                }
            }
        } catch {
            // ignore
        }
        // Wait for the initial route's lazy chunk so the splash lifts onto a
        // laid-out page instead of an empty router-view that pops in after.
        try {
            await Promise.race([router.isReady(), new Promise((resolve) => setTimeout(resolve, 4000))]);
        } catch {
            // isReady rejects when the first navigation fails. Drop the splash
            // anyway so the error UI behind it is reachable.
        }
        // Keep splash until the first painted frame so WebView does not flash white.
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                removeBootSplash(splash);
            });
        });
        preloadCriticalRouteChunks();
        if (networkStore.networkReady) {
            void startCodec2ScriptsBackgroundLoad();
            void loadPluginsIfEnabled();
        } else if (networkStore.networkStarting) {
            void waitForMeshReady({
                onLine: () => {},
                onDegraded: (error) => {
                    networkStore.networkDegraded = true;
                    networkStore.networkDegradedError = error || "RNS unavailable";
                    networkStore.networkStarting = false;
                    networkStore.networkReady = false;
                },
            }).then((meshState) => {
                if (meshState === "ready") {
                    networkStore.networkStarting = false;
                    networkStore.networkReady = true;
                    networkStore.networkDegraded = false;
                    networkStore.networkDegradedError = null;
                    void startCodec2ScriptsBackgroundLoad();
                    void loadPluginsIfEnabled();
                } else if (meshState === "degraded") {
                    networkStore.networkStarting = false;
                    networkStore.networkReady = false;
                } else {
                    networkStore.networkStarting = false;
                    networkStore.networkReady = false;
                    networkStore.networkDegraded = true;
                    networkStore.networkDegradedError = networkStore.networkDegradedError || "RNS startup timed out";
                }
            });
        }
        if (networkStore.networkDegraded) {
            const recoveryLocation = recoveryLocationForNetworkError(networkStore.networkDegradedError);
            if (recoveryLocation) {
                try {
                    router.replace(recoveryLocation);
                } catch {
                    // Route may not exist yet during early boot, but the banner still guides the user.
                }
            }
        }
    }

    async function loadPluginsIfEnabled() {
        if (!(authStore.authenticated || !authStore.authEnabled)) {
            return;
        }
        try {
            const response = await window.api.get(apiPath("/plugins"));
            authStore.pluginsEnabled = response.data?.plugins_enabled !== false;
            if (!authStore.pluginsEnabled) {
                return;
            }
            await pluginHost.loadEnabledPlugins(window.api, i18n.global.locale.value);
        } catch (error) {
            console.debug("Plugin host bootstrap failed:", error);
        }
    }

    bootstrap();
} else {
    const splash = typeof document !== "undefined" ? document.getElementById("meshchatx-boot-splash") : null;
    const line = splash?.querySelector("[data-boot-line]")?.textContent || "Network startup timed out. Try reloading.";
    showBootSplashFatalError({
        kind: "backend",
        title: "Backend unreachable",
        message: line,
        details: "The local MeshChatX backend did not become ready during startup.\nStatus endpoint: /api/v1/status",
    });
}
