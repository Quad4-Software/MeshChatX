import path from "path";
import fs from "fs";
import { defineConfig } from "vite";
import { MICRON_PARSER_GO_RELEASE_TAG } from "./scripts/micron-parser-go-version.mjs";
import { loadBrand } from "./scripts/brand.mjs";
import { meshchatxServiceWorkerPlugin } from "./scripts/build/generate_service_worker.mjs";
import { detectLaunchEditor, isVueDevToolsEnabled } from "./scripts/vite-dx.mjs";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import vueDevTools from "vite-plugin-vue-devtools";
const vendorChunkGroups = [
    { test: /preload-helper/, name: "vite-preload", priority: 99, minSize: 0 },
    { test: /[/\\]node_modules[/\\](vis-network|vis-data)/, name: "vendor-vis", priority: 95 },
    {
        test: /[/\\]node_modules[/\\](maplibre-gl|@maplibre[/\\]|@protomaps[/\\]basemaps|pmtiles|mapbox-to-css-font)/,
        name: "vendor-maplibre",
        priority: 92,
    },
    {
        test: /[/\\]node_modules[/\\](ol|ol-mapbox-style|rbush|quickselect|pbf)(?:[/\\]|$)/,
        name: "vendor-ol",
        priority: 91,
    },
    { test: /[/\\]node_modules[/\\]vue-router/, name: "vendor-vue-router", priority: 90 },
    { test: /[/\\]node_modules[/\\](protobufjs|@protobufjs)/, name: "vendor-protobuf", priority: 85 },
    { test: /[/\\]node_modules[/\\]@mdi(?:\/|\\)js/, name: "vendor-mdi", priority: 75 },
    { test: /[/\\]node_modules[/\\]jsqr(?:[/\\]|$)/, name: "vendor-jsqr", priority: 74 },
    { test: /[/\\]node_modules[/\\](jszip|fflate)(?:[/\\]|$)/, name: "vendor-jszip", priority: 73 },
    { test: /[/\\]node_modules[/\\]emoji-picker-element(?:[/\\]|$)/, name: "vendor-emoji", priority: 72 },
    { test: /[/\\]node_modules[/\\]@browsermt[/\\]bergamot-translator/, name: "vendor-bergamot", priority: 71 },
    { test: /[/\\]node_modules[/\\]compressorjs/, name: "vendor-compressor", priority: 70 },
    { test: /[/\\]node_modules[/\\]marked(?:[/\\]|$)/, name: "vendor-marked", priority: 68 },
    { test: /[/\\]node_modules[/\\](qrcode|dijkstrajs)(?:[/\\]|$)/, name: "vendor-qrcode", priority: 66 },
    { test: /[/\\]node_modules[/\\]dompurify(?:[/\\]|$)/, name: "vendor-dompurify", priority: 60 },
    { test: /[/\\]node_modules[/\\]micron-parser/, name: "vendor-micron", priority: 55 },
    { test: /MicronParser\.js/, name: "vendor-micron", priority: 55 },
    { test: /[/\\]node_modules[/\\].*vue/, name: "vendor-vue", priority: 45 },
    { test: /[/\\]node_modules[/\\]/, name: "vendor-other", priority: 10 },
];

// Keep app-only IndexedDB stores out of shared chunks that the opaque Nomad
// crash-tab iframe (sandbox without allow-same-origin) might load.
// Module load must stay free of indexedDB.open side effects (lazy init).
const idbChunkGroups = [
    {
        test: /[/\\](MicronStorage|TileCache|networkVisualiserCache)\.js$/,
        name: "idb-app-stores",
        priority: 80,
    },
];

const assetsDir = path.join(import.meta.dirname, "meshchatx", "public", "assets");
const publicOutDir = path.join(import.meta.dirname, "meshchatx", "public");
const LEFTOVER_PUBLIC_PATTERNS = [/RobotoMonoNerdFont/i, /NerdFont/i, /tailwind-v3\.4\.3-forms-v0\.5\.7\.js$/i];
const PLUGIN_WORKER_CSP =
    "default-src 'none'; script-src 'self' blob:; connect-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'";

const e2eBackendPort = process.env.E2E_BACKEND_PORT || "8000";

function envBool(value) {
    if (value === undefined || value === null || value === "") {
        return false;
    }
    return ["1", "true", "yes"].includes(String(value).toLowerCase());
}

const backendUsesHttps = !envBool(process.env.MESHCHAT_NO_HTTPS);
const e2eBackendOrigin = backendUsesHttps
    ? `https://127.0.0.1:${e2eBackendPort}`
    : `http://127.0.0.1:${e2eBackendPort}`;
// http-proxy expects an http(s) target for WS upgrades (ws: true). Using wss://
// here has caused noisy write EPIPE / reconnect loops under Vite 8.
const backendProxyTls = backendUsesHttps ? { secure: false } : {};

/**
 * Preserve the browser Host for backend Origin checks. Vite uses changeOrigin so
 * the backend Host becomes :8000 while the browser Origin stays :5173. The
 * backend accepts X-Forwarded-Host only from MESHCHAT_TRUSTED_PROXIES.
 * @param {import('http').ClientRequest} proxyReq
 * @param {import('http').IncomingMessage} req
 */
function setForwardedHost(proxyReq, req) {
    const host = req && req.headers && req.headers.host;
    if (host) {
        proxyReq.setHeader("X-Forwarded-Host", host);
    }
}

/**
 * Attach quiet handlers for expected proxy disconnects (browser refresh,
 * client reconnect, peer closed before proxy flush) and forward the public Host.
 * @param {import('http-proxy').Server} proxy
 */
function configureQuietProxyErrors(proxy) {
    proxy.on("error", (err, _req, res) => {
        const code = err && err.code;
        if (code === "EPIPE" || code === "ECONNRESET" || code === "ECONNREFUSED") {
            if (res && !res.headersSent && typeof res.writeHead === "function") {
                try {
                    res.writeHead(502);
                    res.end("Bad gateway");
                } catch {
                    /* already closed */
                }
            }
            return;
        }
        console.error("[vite] proxy error:", err);
    });
    proxy.on("proxyReq", (proxyReq, req) => {
        setForwardedHost(proxyReq, req);
    });
    proxy.on("proxyReqWs", (proxyReq, req, socket) => {
        setForwardedHost(proxyReq, req);
        socket.on("error", (err) => {
            const code = err && err.code;
            if (code === "EPIPE" || code === "ECONNRESET") {
                return;
            }
            console.error("[vite] ws proxy socket error:", err);
        });
    });
}

const appBuildTimeIso = new Date().toISOString();

function isMicronWasmBundledResolved() {
    const wasmDir = path.join(
        import.meta.dirname,
        "meshchatx",
        "src",
        "frontend",
        "public",
        "vendor",
        "micron-parser-go"
    );
    const wasmFile = path.join(wasmDir, "micron-parser-go.wasm");
    const execFile = path.join(wasmDir, "wasm_exec.js");
    try {
        if (!fs.existsSync(wasmFile) || !fs.existsSync(execFile)) {
            return false;
        }
        return fs.statSync(wasmFile).size >= 8192 && fs.statSync(execFile).size >= 1024;
    } catch {
        return false;
    }
}

function isVisualiserWasmBundledResolved() {
    const wasmDir = path.join(
        import.meta.dirname,
        "meshchatx",
        "src",
        "frontend",
        "public",
        "vendor",
        "visualiser-wasm"
    );
    const wasmFile = path.join(wasmDir, "visualiser.wasm");
    const execFile = path.join(wasmDir, "wasm_exec.js");
    try {
        if (!fs.existsSync(wasmFile) || !fs.existsSync(execFile)) {
            return false;
        }
        return fs.statSync(wasmFile).size >= 8192 && fs.statSync(execFile).size >= 1024;
    } catch {
        return false;
    }
}

function isGeoWasmBundledResolved() {
    const wasmDir = path.join(import.meta.dirname, "meshchatx", "src", "frontend", "public", "vendor", "geo-wasm");
    const wasmFile = path.join(wasmDir, "geo.wasm");
    const execFile = path.join(wasmDir, "wasm_exec.js");
    try {
        if (!fs.existsSync(wasmFile) || !fs.existsSync(execFile)) {
            return false;
        }
        return fs.statSync(wasmFile).size >= 8192 && fs.statSync(execFile).size >= 1024;
    } catch {
        return false;
    }
}

const micronWasmBundled = isMicronWasmBundledResolved();
const visualiserWasmBundled = isVisualiserWasmBundledResolved();
const geoWasmBundled = isGeoWasmBundledResolved();

function loadMicronWasmIntegrity() {
    if (!micronWasmBundled) return null;
    const integrityPath = path.join(
        import.meta.dirname,
        "meshchatx",
        "src",
        "frontend",
        "public",
        "vendor",
        "micron-parser-go",
        "integrity.json"
    );
    try {
        const content = fs.readFileSync(integrityPath, "utf-8");
        return JSON.parse(content);
    } catch {
        console.warn("vite: could not load micron-parser-go integrity.json");
        return null;
    }
}

function loadVisualiserWasmIntegrity() {
    if (!visualiserWasmBundled) return null;
    const integrityPath = path.join(
        import.meta.dirname,
        "meshchatx",
        "src",
        "frontend",
        "public",
        "vendor",
        "visualiser-wasm",
        "integrity.json"
    );
    try {
        return JSON.parse(fs.readFileSync(integrityPath, "utf-8"));
    } catch {
        console.warn("vite: could not load visualiser-wasm integrity.json");
        return null;
    }
}

function loadGeoWasmIntegrity() {
    if (!geoWasmBundled) return null;
    const integrityPath = path.join(
        import.meta.dirname,
        "meshchatx",
        "src",
        "frontend",
        "public",
        "vendor",
        "geo-wasm",
        "integrity.json"
    );
    try {
        return JSON.parse(fs.readFileSync(integrityPath, "utf-8"));
    } catch {
        console.warn("vite: could not load geo-wasm integrity.json");
        return null;
    }
}

const micronWasmIntegrity = loadMicronWasmIntegrity();
const visualiserWasmIntegrity = loadVisualiserWasmIntegrity();
const geoWasmIntegrity = loadGeoWasmIntegrity();

// Vite default plus opaque null (sandboxed crash-tab iframe without allow-same-origin).
function isViteDevCorsOrigin(origin) {
    if (!origin || origin === "null") {
        return true;
    }
    try {
        const url = new URL(origin);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
            return false;
        }
        const host = url.hostname;
        if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
            return true;
        }
        // Subdomains of localhost (e.g. app.localhost).
        return host.length > 10 && host.endsWith(".localhost");
    } catch {
        return false;
    }
}

/**
 * Strip Vue DevTools / inspector tags from the crash-tab HTML entry.
 * That frame is sandboxed to opaque null and must not pull overlay scripts.
 * @returns {import('vite').Plugin}
 */
function skipVueDevToolsInCrashTab() {
    return {
        name: "meshchatx-skip-vue-devtools-in-crash-tab",
        transformIndexHtml: {
            order: "post",
            handler(html, ctx) {
                const file = String(ctx.filename || ctx.path || "");
                if (!file.includes("nomad-crash-tab")) {
                    return html;
                }
                let out = html;
                let prev;
                do {
                    prev = out;
                    out = out.replace(
                        /<script[^>]+(?:vue-devtools-path|vue-inspector-path)[^>]*>\s*<\/script\s*>/gi,
                        ""
                    );
                } while (out !== prev);
                return out;
            },
        },
    };
}

function restrictPluginWorkerNetwork() {
    return {
        name: "meshchatx-plugin-worker-network-csp",
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const pathname = (req.url || "").split("?", 1)[0];
                if (pathname.endsWith("/js/plugins/pluginWorker.js")) {
                    res.setHeader("Content-Security-Policy", PLUGIN_WORKER_CSP);
                }
                next();
            });
        },
    };
}

export default defineConfig(({ command }) => {
    const bundledDev = envBool(process.env.MESHCHAT_VITE_BUNDLED_DEV);
    const vueDevToolsOn = isVueDevToolsEnabled({ command });

    // Production builds must not accumulate hashed Vite chunks across runs.
    // emptyOutDir stays false so reticulum-docs-bundled and other non-Vite
    // trees under meshchatx/public survive. We wipe assets/ ourselves, then
    // scrub leftover Nerd Font / browser-Tailwind files if any remain.
    // Config loads for `vite` / `vite preview` must not touch that tree.
    if (command === "build") {
        if (fs.existsSync(assetsDir)) {
            fs.rmSync(assetsDir, { recursive: true, force: true });
        }
        if (fs.existsSync(publicOutDir)) {
            const stack = [publicOutDir];
            while (stack.length) {
                const dir = stack.pop();
                for (const name of fs.readdirSync(dir)) {
                    const full = path.join(dir, name);
                    let st;
                    try {
                        st = fs.lstatSync(full);
                    } catch {
                        continue;
                    }
                    if (st.isDirectory()) {
                        stack.push(full);
                        continue;
                    }
                    if (!st.isFile()) {
                        continue;
                    }
                    if (LEFTOVER_PUBLIC_PATTERNS.some((re) => re.test(full))) {
                        fs.rmSync(full, { force: true });
                    }
                }
            }
        }
    }

    return {
        experimental: bundledDev ? { bundledDev: true } : undefined,
        define: {
            __BRAND__: JSON.stringify(loadBrand()),
            __APP_BUILD_TIME__: JSON.stringify(appBuildTimeIso),
            __VUE_PROD_DEVTOOLS__: "false",
            "import.meta.env.VITE_MICRON_WASM_BUNDLED": JSON.stringify(micronWasmBundled ? "true" : "false"),
            "import.meta.env.VITE_MICRON_PARSER_GO_RELEASE": JSON.stringify(MICRON_PARSER_GO_RELEASE_TAG),
            "import.meta.env.VITE_VISUALISER_WASM_BUNDLED": JSON.stringify(visualiserWasmBundled ? "true" : "false"),
            "import.meta.env.VITE_GEO_WASM_BUNDLED": JSON.stringify(geoWasmBundled ? "true" : "false"),
            __MICRON_WASM_SRI_WASM__: JSON.stringify(micronWasmIntegrity?.wasm || ""),
            __MICRON_WASM_SRI_EXEC__: JSON.stringify(micronWasmIntegrity?.wasmExec || ""),
            __VISUALISER_WASM_SRI_WASM__: JSON.stringify(visualiserWasmIntegrity?.wasm || ""),
            __VISUALISER_WASM_SRI_EXEC__: JSON.stringify(visualiserWasmIntegrity?.wasmExec || ""),
            __GEO_WASM_SRI_WASM__: JSON.stringify(geoWasmIntegrity?.wasm || ""),
            __GEO_WASM_SRI_EXEC__: JSON.stringify(geoWasmIntegrity?.wasmExec || ""),
        },
        plugins: [
            restrictPluginWorkerNetwork(),
            tailwindcss(),
            ...(vueDevToolsOn
                ? [
                      vueDevTools({
                          launchEditor: detectLaunchEditor(),
                      }),
                      skipVueDevToolsInCrashTab(),
                  ]
                : []),
            vue({
                template: {
                    compilerOptions: {
                        isCustomElement: (tag) => tag === "emoji-picker",
                    },
                },
            }),
            meshchatxServiceWorkerPlugin({ buildId: appBuildTimeIso }),
        ],

        dev: {
            sourcemap: { css: true },
        },

        server: {
            host: "127.0.0.1",
            port: 5173,
            strictPort: true,
            fs: {
                // Allow-list checks also cover modules that plugins load.
                strict: "extended",
            },
            clearScreen: false,
            forwardConsole: command === "serve",
            // Opaque null Origin from sandbox="allow-scripts" crash-tab modules.
            cors: {
                origin(origin, callback) {
                    if (isViteDevCorsOrigin(origin)) {
                        callback(null, true);
                        return;
                    }
                    callback(null, false);
                },
            },
            warmup: {
                clientFiles: ["./main.js", "./components/App.vue", "./components/messages/MessagesPage.vue"],
            },
            proxy: {
                "/api": {
                    target: e2eBackendOrigin,
                    changeOrigin: true,
                    xfwd: true,
                    configure: configureQuietProxyErrors,
                    ...backendProxyTls,
                },
                // More specific WS path before the /ws prefix match.
                "/ws/telephone/audio": {
                    target: e2eBackendOrigin,
                    ws: true,
                    changeOrigin: true,
                    xfwd: true,
                    configure: configureQuietProxyErrors,
                    ...backendProxyTls,
                },
                "/ws": {
                    target: e2eBackendOrigin,
                    ws: true,
                    changeOrigin: true,
                    xfwd: true,
                    configure: configureQuietProxyErrors,
                    ...backendProxyTls,
                },
                "/reticulum-docs": {
                    target: e2eBackendOrigin,
                    changeOrigin: true,
                    xfwd: true,
                    configure: configureQuietProxyErrors,
                    ...backendProxyTls,
                },
                "/meshchatx-docs": {
                    target: e2eBackendOrigin,
                    changeOrigin: true,
                    xfwd: true,
                    configure: configureQuietProxyErrors,
                    ...backendProxyTls,
                },
            },
        },

        // vite app is loaded from /meshchatx/src/frontend
        root: path.join(import.meta.dirname, "meshchatx", "src", "frontend"),

        publicDir: path.join(import.meta.dirname, "meshchatx", "src", "frontend", "public"),

        build: {
            sourcemap: false,
            chunkImportMap: false,
            // @mdi/js and other vendor chunks exceed 700 kB minified; splitting icons further is a larger refactor.
            chunkSizeWarningLimit: 3500,
            minify: "terser",
            terserOptions: {
                compress: {
                    drop_console: false,
                    pure_funcs: ["console.debug"],
                },
            },

            // Compile into meshchatx/public for the Python static server.
            // Do not empty the whole outDir: docs / repo wheels live beside assets/.
            // Hashed chunks are cleared above before each production build.
            outDir: publicOutDir,
            emptyOutDir: false,

            rolldownOptions: {
                checks: {
                    pluginTimings: false,
                },
                treeshake: {
                    moduleSideEffects: (id) => {
                        if (id.includes("@mdi/js")) {
                            return false;
                        }
                        return null;
                    },
                },
                input: {
                    app: path.join(import.meta.dirname, "meshchatx", "src", "frontend", "index.html"),
                    "nomad-crash-tab": path.join(
                        import.meta.dirname,
                        "meshchatx",
                        "src",
                        "frontend",
                        "nomad-crash-tab.html"
                    ),
                },
                output: {
                    codeSplitting: {
                        minSize: 20_000,
                        groups: [...vendorChunkGroups, ...idbChunkGroups],
                    },
                },
            },
        },

        optimizeDeps: {
            include: ["vue", "emoji-picker-element"],
        },

        resolve: {
            dedupe: ["vue"],
            tsconfigPaths: true,
            // Git-hosted micron-parser has no upstream package.json. Alias the entry so
            // Vite/Rolldown resolve it in Docker and CI without relying on metadata alone.
            alias: {
                "micron-parser": path.join(
                    import.meta.dirname,
                    "node_modules",
                    "micron-parser",
                    "js",
                    "micron-parser.js"
                ),
            },
        },
    };
});
