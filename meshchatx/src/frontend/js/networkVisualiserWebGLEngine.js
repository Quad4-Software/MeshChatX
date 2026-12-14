/**
 * WASM scene + WebGL2 engine for the network visualiser.
 * Falls back is handled by the caller (vis-network path).
 */

import { callVisualiserWasmJson, isVisualiserWebGLSceneReady } from "./VisualiserWasmLoader.js";
import { declutterLabelBoxes, lodLevelFromScale } from "./networkVisualiserPerf.js";
import {
    createNetworkVisualiserWebGL,
    mergeSceneNodesWithTextures,
    NODE_STRIDE,
    SCENE_NODE_STRIDE,
    tryCreateWebGL2Context,
} from "./networkVisualiserWebGL.js";
import {
    DEFAULT_ORBIT_DIST,
    DEFAULT_ORBIT_PITCH,
    DEFAULT_ORBIT_YAW,
    FLAT_VIEW,
    PLANET_VIEW,
    clampOrbit,
    layoutToWasmScreen,
    normalizeVisualiserViewMode,
    orbitEye,
    pickPlanetNode,
    planetLodZoom,
    pointerToLayout,
    projectPlanetScene,
    screenToDrawWorld,
} from "./networkVisualiserPlanet.js";

export { isVisualiserWebGLSceneReady };

export const KIND_ME = 0;
export const KIND_IFACE_ON = 1;
export const KIND_IFACE_OFF = 2;
export const KIND_PEER = 3;
export const KIND_DISCOVERED = 4;

/** Max characters drawn on a WebGL node label before ellipsis. */
export const WEBGL_LABEL_MAX_CHARS = 28;

/**
 * Truncate a node label for the WebGL overlay.
 * @param {string|null|undefined} text
 * @param {number} [maxChars]
 * @returns {string|null}
 */
export function truncateWebGLLabel(text, maxChars = WEBGL_LABEL_MAX_CHARS) {
    if (typeof text !== "string" || !text) return null;
    const limit = Number.isFinite(maxChars) && maxChars > 1 ? Math.floor(maxChars) : WEBGL_LABEL_MAX_CHARS;
    if (text.length <= limit) return text;
    return `${text.slice(0, Math.max(1, limit - 3))}...`;
}

/**
 * Build overlay labels using the same LOD bands as the vis-network canvas path.
 * low: none, medium: me + hover only, high: all in-scene labels.
 * When camX/camY/viewWidth/viewHeight are supplied, high-LOD labels are
 * decluttered in screen space so dense clusters do not stack into a wall of
 * text. me and the hovered node always keep their label.
 *
 * @param {{
 *   zoom: number,
 *   sceneCount: number,
 *   nodes: Float32Array|number[]|null|undefined,
 *   labelByIndex: (string|null|undefined)[],
 *   idByIndex: (string|null|undefined)[],
 *   hoverId?: string|null,
 *   camX?: number,
 *   camY?: number,
 *   viewWidth?: number,
 *   viewHeight?: number,
 * }} opts
 * @returns {{x:number,y:number,size:number,text:string,fontSize:number}[]}
 */
export function collectWebGLLabels(opts) {
    const zoom = opts?.zoom > 0 ? opts.zoom : 1;
    const lod = lodLevelFromScale(zoom);
    if (lod === "low") return [];

    const sceneCount = Math.max(0, opts?.sceneCount | 0);
    const nodes = opts?.nodes;
    const labelByIndex = opts?.labelByIndex || [];
    const idByIndex = opts?.idByIndex || [];
    const hoverId = opts?.hoverId ? String(opts.hoverId) : null;
    const canDeclutter =
        lod === "high" &&
        Number.isFinite(opts?.camX) &&
        Number.isFinite(opts?.camY) &&
        opts?.viewWidth > 0 &&
        opts?.viewHeight > 0;
    const items = canDeclutter ? [] : null;
    const out = [];

    for (let i = 0; i < sceneCount; i++) {
        const id = idByIndex[i] != null ? String(idByIndex[i]) : null;
        const isMe = id === "me";
        const isHover = hoverId != null && id === hoverId;
        if (lod === "medium" && !isMe && !isHover) continue;

        const raw = labelByIndex[i];
        const text = truncateWebGLLabel(raw);
        if (!text) continue;

        const o = i * SCENE_NODE_STRIDE;
        const rec = {
            x: nodes?.[o] ?? 0,
            y: nodes?.[o + 1] ?? 0,
            size: nodes?.[o + 2] ?? 10,
            text,
            fontSize: isMe ? 16 : 11,
        };
        if (!items) {
            out.push(rec);
            continue;
        }
        const kind = nodes?.[o + 7] | 0;
        const pri =
            isHover && !isMe
                ? 0
                : isMe
                  ? 1
                  : kind === KIND_IFACE_ON || kind === KIND_IFACE_OFF || kind === KIND_DISCOVERED
                    ? 2
                    : 3;
        // Label boxes sit below the node glyph, centred on it. The renderer
        // scales the glyph radius by zoom before offsetting the text.
        const sx = (rec.x - opts.camX) * zoom + opts.viewWidth / 2;
        const sy =
            (rec.y - opts.camY) * zoom + opts.viewHeight / 2 + Math.max(rec.size, 6) * zoom + 4 + rec.fontSize * 0.6;
        items.push({
            id: id ?? String(i),
            sx,
            sy,
            w: text.length * rec.fontSize * 0.56,
            h: rec.fontSize * 1.35,
            pri,
            rec,
        });
    }
    if (!items) return out;
    items.sort((a, b) => a.pri - b.pri);
    const keep = declutterLabelBoxes(items, 4);
    return items.filter((it) => keep.has(it.id)).map((it) => it.rec);
}

const DEFAULT_ICON_BY_KIND = {
    [KIND_ME]: "/assets/images/reticulum_logo_512.png",
    [KIND_IFACE_ON]: "/assets/images/network-visualiser/interface_connected.png",
    [KIND_IFACE_OFF]: "/assets/images/network-visualiser/interface_disconnected.png",
    [KIND_PEER]: "/assets/images/network-visualiser/user.png",
    [KIND_DISCOVERED]: "/assets/images/network-visualiser/interface_connected.png",
};

/**
 * Distance between two CSS points.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 */
export function pointerDistance(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
}

/**
 * Midpoint of two CSS points.
 * @param {{x:number,y:number}} a
 * @param {{x:number,y:number}} b
 */
export function pointerMidpoint(a, b) {
    return { x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 };
}

/**
 * @param {HTMLCanvasElement} [_canvas] optional host (capability is global)
 */
export function canUseVisualiserWebGL() {
    if (!isVisualiserWebGLSceneReady()) return false;
    if (typeof WebGL2RenderingContext === "undefined") return false;
    if (typeof document === "undefined") return false;
    const probe = document.createElement("canvas");
    return !!tryCreateWebGL2Context(probe);
}

function hexToRgb01(hex) {
    if (typeof hex !== "string") return null;
    let h = hex.trim();
    if (h.startsWith("#")) h = h.slice(1);
    if (h.length === 3) {
        h = `${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`;
    }
    if (h.length !== 6) return null;
    const n = Number.parseInt(h, 16);
    if (!Number.isFinite(n)) return null;
    return {
        r: ((n >> 16) & 255) / 255,
        g: ((n >> 8) & 255) / 255,
        b: (n & 255) / 255,
    };
}

function colorFromNode(node) {
    const c = node?.color;
    if (typeof c === "string") {
        const rgb = hexToRgb01(c);
        if (rgb) return rgb;
    }
    if (c && typeof c === "object") {
        // Border is the vivid badge color. Background is a pale tint for vis-network.
        const fill = c.border || c.background;
        const rgb = hexToRgb01(fill);
        if (rgb) return rgb;
    }
    return null;
}

function colorFromEdge(edge) {
    const c = edge?.color;
    if (typeof c === "string") {
        const rgb = hexToRgb01(c);
        if (rgb) return { ...rgb, a: 0.55 };
    }
    if (c && typeof c === "object") {
        const rgb = hexToRgb01(c.color);
        const a = typeof c.opacity === "number" ? c.opacity : 0.55;
        if (rgb) return { ...rgb, a };
    }
    return { r: 0.45, g: 0.45, b: 0.55, a: 0.45 };
}

function kindForNode(node) {
    const g = node?.group;
    if (g === "me" || node?.id === "me") return KIND_ME;
    if (g === "discovered") return KIND_DISCOVERED;
    if (g === "interface") {
        const img = String(node?.image || "");
        if (img.includes("disconnected")) return KIND_IFACE_OFF;
        const border = node?.color?.border || "";
        if (border === "#ef4444" || border === "#f87171") return KIND_IFACE_OFF;
        return KIND_IFACE_ON;
    }
    return KIND_PEER;
}

function sizeForNode(node, kind) {
    const s = Number(node?.size);
    if (Number.isFinite(s) && s > 0) {
        // Keep WebGL radii close to vis-network so glyphs stay readable.
        return Math.max(18, Math.min(48, s * 0.9));
    }
    if (kind === KIND_ME) return 32;
    if (kind === KIND_IFACE_ON || kind === KIND_IFACE_OFF) return 24;
    if (kind === KIND_DISCOVERED) return 20;
    return 22;
}

/** Exported for unit tests. */
export function webglNodeSizeFor(node, kind) {
    return sizeForNode(node, kind == null ? kindForNode(node) : kind);
}

function imageForNode(node, kind) {
    if (typeof node?.image === "string" && node.image) {
        return node.image;
    }
    return DEFAULT_ICON_BY_KIND[kind] || null;
}

/**
 * Convert vis-style graph nodes/edges into WASM scene SetRequest payload.
 * @param {object[]} graphNodes
 * @param {object[]} graphEdges
 * @param {{width:number,height:number,camX?:number,camY?:number,zoom?:number}} view
 */
export function graphToSceneRequest(graphNodes, graphEdges, view) {
    const nodes = [];
    for (const n of graphNodes || []) {
        if (!n?.id) continue;
        const kind = kindForNode(n);
        const rgb = colorFromNode(n) || { r: 0.85, g: 0.85, b: 0.9 };
        nodes.push({
            id: String(n.id),
            x: Number.isFinite(n.x) ? n.x : 0,
            y: Number.isFinite(n.y) ? n.y : 0,
            mass: n.id === "me" ? 4 : n.group === "interface" ? 2.5 : 1,
            fixed: n.id === "me" || n.fixed === true,
            kind,
            size: sizeForNode(n, kind),
            r: rgb.r,
            g: rgb.g,
            b: rgb.b,
            a: 1,
        });
    }
    const edges = [];
    for (const e of graphEdges || []) {
        if (!e?.from || !e?.to) continue;
        const rgb = colorFromEdge(e);
        edges.push({
            from: String(e.from),
            to: String(e.to),
            width: Number(e.width) || 1,
            r: rgb.r,
            g: rgb.g,
            b: rgb.b,
            a: rgb.a,
        });
    }
    return {
        nodes,
        edges,
        width: view?.width || 800,
        height: view?.height || 600,
        cam_x: view?.camX ?? 0,
        cam_y: view?.camY ?? 0,
        // zoom === 0 means "preserve camera" for Scene.Set. Do not coerce to 1.
        zoom: typeof view?.zoom === "number" ? view.zoom : 1,
    };
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{
 *   getLiveLayout: () => boolean,
 *   isDark: () => boolean,
 *   onNodeActivate?: (id: string, meta: object|null) => void,
 *   onHover?: (id: string|null, meta: object|null, cssX: number, cssY: number) => void,
 *   onSceneFailure?: (err: Error) => void,
 *   onFrame?: () => void,
 * }} hooks
 */
export function createVisualiserWebGLEngine(canvas, hooks = {}) {
    const gl = tryCreateWebGL2Context(canvas);
    if (!gl) {
        throw new Error("WebGL2 unavailable");
    }
    if (!isVisualiserWebGLSceneReady()) {
        throw new Error("WASM scene unavailable");
    }

    const renderer = createNetworkVisualiserWebGL(canvas, gl);
    const metaById = new Map();
    const indexById = new Map();
    /** @type {(string|null)[]} */
    let imageByIndex = [];
    /** @type {(string|null)[]} */
    let labelByIndex = [];
    /** @type {(string|null)[]} */
    let idByIndex = [];
    /** @type {{useTex:number,u:number,v:number}[]} */
    let texMeta = [];
    let drawNodeScratch = new Float32Array(0);
    let rafId = null;
    let running = true;
    let pageActive = true;
    let dirty = true;
    // Set when a WASM scene call dies for good (for example a Go panic).
    // Stops the RAF loop instead of clearing the canvas every frame forever.
    let sceneFailed = false;
    let pointerMode = null;
    let lastX = 0;
    let lastY = 0;
    let nodeCount = 0;
    let edgeCount = 0;
    /** @type {string|null} */
    let hoverId = null;
    /** @type {Map<number,{x:number,y:number}>} */
    const pointers = new Map();
    let pinchLastDist = 0;
    let iconLoadGen = 0;
    let viewMode = FLAT_VIEW;
    let orbitYaw = DEFAULT_ORBIT_YAW;
    let orbitPitch = DEFAULT_ORBIT_PITCH;
    let orbitDist = DEFAULT_ORBIT_DIST;
    let planetLayoutScale = 400;
    /** @type {{id:string,sx:number,sy:number,size:number}[]} */
    let planetPick = [];
    /** @type {{sx:number,sy:number,size:number,facing:number,front:boolean,kind?:number}[]} */
    let planetProjected = [];
    /** @type {object[]} */
    let lastPlanets = [];
    /** @type {Record<string, string>} */
    let planetHomeById = Object.create(null);
    /** @type {number[]} */
    let kindByIndexScratch = [];

    function cssPoint(ev) {
        const rect = canvas.getBoundingClientRect();
        return {
            x: ev.clientX - rect.left,
            y: ev.clientY - rect.top,
        };
    }

    function callScene(name, ...args) {
        const fn = globalThis[name];
        if (typeof fn !== "function") return null;
        try {
            return fn(...args);
        } catch (e) {
            console.warn("Visualiser scene call failed:", name, e);
            return null;
        }
    }

    /**
     * Latch the scene as dead and tell the host so it can fall back to the
     * vis-network renderer. Runs at most once per engine instance.
     */
    function failScene(err) {
        if (sceneFailed) return;
        sceneFailed = true;
        dirty = false;
        if (rafId != null) cancelAnimationFrame(rafId);
        rafId = null;
        if (typeof hooks.onSceneFailure === "function") {
            try {
                hooks.onSceneFailure(err instanceof Error ? err : new Error(String(err)));
            } catch (e) {
                console.warn("Visualiser scene failure hook failed:", e);
            }
        }
    }

    function requestFrame() {
        if (!running || sceneFailed || !pageActive || rafId != null) return;
        rafId = requestAnimationFrame(frame);
    }

    function markDirty() {
        if (!running || sceneFailed) return;
        dirty = true;
        requestFrame();
    }

    function setPageActive(active) {
        if (!running || sceneFailed) return;
        if (!active) {
            if (rafId != null) cancelAnimationFrame(rafId);
            rafId = null;
            pageActive = false;
            return;
        }
        pageActive = true;
        markDirty();
    }

    function rebuildTexMeta() {
        texMeta = imageByIndex.map((url) => {
            if (!url) return { useTex: 0, u: 0, v: 0 };
            const slot = renderer.getIconSlot(url);
            if (slot == null) return { useTex: 0, u: 0, v: 0 };
            const uv = renderer.iconUv(slot);
            return { useTex: 1, u: uv.u, v: uv.v };
        });
    }

    async function loadIconsForCurrentGraph(generation) {
        const urls = [...new Set(imageByIndex.filter(Boolean))];
        await Promise.all(
            urls.map(async (url) => {
                await renderer.ensureIcon(url);
            })
        );
        if (!running || generation !== iconLoadGen) return;
        rebuildTexMeta();
        markDirty();
    }

    function setGraph(graphNodes, graphEdges, viewOpts = {}) {
        metaById.clear();
        indexById.clear();
        imageByIndex = [];
        labelByIndex = [];
        idByIndex = [];
        hoverId = null;
        let idx = 0;
        for (const n of graphNodes || []) {
            if (!n?.id) continue;
            const id = String(n.id);
            const kind = kindForNode(n);
            metaById.set(id, {
                id,
                label: n.label || "",
                title: n.title || "",
                group: n.group || "",
                announce: n._announce || null,
            });
            indexById.set(id, idx);
            idByIndex[idx] = id;
            imageByIndex[idx] = imageForNode(n, kind);
            labelByIndex[idx] = typeof n.label === "string" && n.label ? n.label : null;
            idx += 1;
        }
        const size = renderer.resize();
        const preserveCamera = viewOpts.preserveCamera !== false && nodeCount > 0;
        let prevCam = null;
        if (preserveCamera) {
            const buf = callScene("meshchatxVisualiserSceneGetDrawBuffers");
            if (buf && buf.ok !== false) {
                prevCam = {
                    x: buf.camX || 0,
                    y: buf.camY || 0,
                    zoom: buf.zoom > 0 ? buf.zoom : 1,
                };
            }
        }
        const req = graphToSceneRequest(graphNodes, graphEdges, {
            width: size.width,
            height: size.height,
            camX: viewOpts.camX ?? 0,
            camY: viewOpts.camY ?? 0,
            // 0 = Scene.Set keeps the current pan/zoom (auto-refresh must not reset).
            zoom: preserveCamera ? 0 : viewOpts.zoom > 0 ? viewOpts.zoom : 1,
        });
        const got = callVisualiserWasmJson("meshchatxVisualiserSceneSet", JSON.stringify(req));
        if (!got || got.ok === false) {
            // A dead WASM program throws inside the export, which the loader
            // reports as null. Latch the failure so the RAF loop stops, then
            // let the error reach the caller unchanged.
            const err = new Error(got?.error || "SceneSet failed");
            failScene(err);
            throw err;
        }
        nodeCount = got.nodes || 0;
        edgeCount = got.edges || 0;
        if (preserveCamera && prevCam) {
            callScene("meshchatxVisualiserSceneSetCamera", prevCam.x, prevCam.y, prevCam.zoom);
        }
        rebuildTexMeta();
        markDirty();
        iconLoadGen += 1;
        void loadIconsForCurrentGraph(iconLoadGen);
    }

    /**
     * Apply deferred LXMF / custom icon URLs after paint.
     * @param {{id:string,image:string}[]} updates
     */
    function updateNodeImages(updates) {
        let changed = false;
        for (const u of updates || []) {
            if (!u?.id || !u?.image) continue;
            const i = indexById.get(String(u.id));
            if (i == null) continue;
            if (imageByIndex[i] === u.image) continue;
            imageByIndex[i] = u.image;
            changed = true;
        }
        if (!changed) return;
        iconLoadGen += 1;
        void loadIconsForCurrentGraph(iconLoadGen);
    }

    function getPositions() {
        const got = callVisualiserWasmJson("meshchatxVisualiserSceneGetPositions");
        return got?.positions && typeof got.positions === "object" ? got.positions : {};
    }

    function getCounts() {
        return { nodes: nodeCount, edges: edgeCount };
    }

    function setLiveLayout() {
        markDirty();
    }

    function setViewMode(mode) {
        const next = normalizeVisualiserViewMode(mode);
        if (next === viewMode) {
            markDirty();
            return;
        }
        viewMode = next;
        markDirty();
    }

    function isPlanet() {
        return viewMode === PLANET_VIEW;
    }

    function pickNodeAt(cssX, cssY, pad) {
        if (isPlanet()) {
            return pickPlanetNode(planetPick, cssX, cssY, pad || 14);
        }
        return callScene("meshchatxVisualiserScenePick", cssX, cssY, pad || 16) || null;
    }

    function applyPlanetOrbit(nextYaw, nextPitch, nextDist) {
        let maxR = 0;
        for (let i = 0; i < lastPlanets.length; i++) {
            const r = lastPlanets[i].radius;
            if (r > maxR) maxR = r;
        }
        const c = clampOrbit(nextYaw, nextPitch, nextDist, lastPlanets.length, maxR);
        orbitYaw = c.yaw;
        orbitPitch = c.pitch;
        orbitDist = c.dist;
        markDirty();
    }

    function frame() {
        if (!running || sceneFailed || !pageActive) {
            rafId = null;
            return;
        }
        rafId = null;
        if (typeof hooks.onFrame === "function") {
            try {
                hooks.onFrame();
            } catch (e) {
                console.warn("Visualiser frame hook failed:", e);
            }
        }
        let keepRunning = false;
        const live = typeof hooks.getLiveLayout === "function" ? hooks.getLiveLayout() : false;
        if (live && pointerMode !== "drag" && !isPlanet()) {
            const moved = callScene("meshchatxVisualiserSceneTick", 1);
            // false means the WASM solver is asleep. null/undefined is an older
            // wasm or stub, keep drawing.
            if (moved !== false) {
                dirty = true;
                keepRunning = true;
            }
        }
        if (!dirty && !keepRunning) {
            return;
        }
        if (!dirty) {
            requestFrame();
            return;
        }
        dirty = false;
        const dark = typeof hooks.isDark === "function" ? hooks.isDark() : false;
        const buf = callScene("meshchatxVisualiserSceneGetDrawBuffers");
        if (!buf || buf.ok === false) {
            renderer.clearBackground(dark);
            dirty = false;
            failScene(new Error("Visualiser scene draw buffers unavailable"));
            return;
        }
        const sceneCount = buf.nodes && buf.nodes.length ? Math.floor(buf.nodes.length / SCENE_NODE_STRIDE) : 0;
        const need = sceneCount * NODE_STRIDE;
        if (drawNodeScratch.length < need) {
            drawNodeScratch = new Float32Array(need);
        }
        const drawNodes = mergeSceneNodesWithTextures(buf.nodes, texMeta, drawNodeScratch);
        let camera = {
            x: buf.camX || 0,
            y: buf.camY || 0,
            zoom: buf.zoom > 0 ? buf.zoom : 1,
        };
        let drawEdges = buf.edges;
        let paintNodes = drawNodes;
        const css = renderer.getCssSize();
        if (isPlanet()) {
            if (kindByIndexScratch.length < sceneCount) kindByIndexScratch.length = sceneCount;
            for (let i = 0; i < sceneCount; i++) {
                kindByIndexScratch[i] = buf.nodes[i * SCENE_NODE_STRIDE + 7] | 0;
            }
            const planet = projectPlanetScene({
                nodes: drawNodes,
                edges: buf.edges,
                width: css.width,
                height: css.height,
                yaw: orbitYaw,
                pitch: orbitPitch,
                dist: orbitDist,
                dark,
                idByIndex,
                kindByIndex: kindByIndexScratch,
                prevPlanets: lastPlanets,
                prevHomeById: planetHomeById,
            });
            paintNodes = planet.nodes;
            drawEdges = planet.edges;
            camera = planet.camera;
            planetPick = planet.pick;
            planetProjected = planet.projected;
            planetLayoutScale = planet.layoutScale;
            lastPlanets = planet.planets || [];
            planetHomeById = planet.homeById || planetHomeById;
            if (planet.orbit) {
                orbitYaw = planet.orbit.yaw;
                orbitPitch = planet.orbit.pitch;
                orbitDist = planet.orbit.dist;
            }
        } else {
            planetPick = [];
            planetProjected = [];
            lastPlanets = [];
        }
        const labelZoom = isPlanet() ? planetLodZoom(orbitDist) : camera.zoom;
        let paintLabels;
        if (isPlanet()) {
            paintLabels = [];
            const lod = lodLevelFromScale(labelZoom);
            if (lod !== "low") {
                const items = [];
                for (let i = 0; i < planetProjected.length; i++) {
                    const rec = planetProjected[i];
                    if (!rec?.front) continue;
                    const id = idByIndex[i] != null ? String(idByIndex[i]) : null;
                    const isMe = id === "me";
                    const isHover = hoverId != null && id === hoverId;
                    const isIface =
                        rec.kind === KIND_IFACE_ON || rec.kind === KIND_IFACE_OFF || rec.kind === KIND_DISCOVERED;
                    if (lod === "medium" && !isMe && !isIface && !isHover) continue;
                    const text = truncateWebGLLabel(labelByIndex[i]);
                    if (!text) continue;
                    const fontSize = isMe ? 16 : isIface ? 13 : 11;
                    items.push({
                        id: id ?? String(i),
                        sx: rec.sx,
                        sy: rec.sy + rec.size + 4 + fontSize * 0.6,
                        w: text.length * fontSize * 0.56,
                        h: fontSize * 1.35,
                        pri: isHover && !isMe ? 0 : isMe ? 1 : isIface ? 2 : 3,
                        rec,
                        text,
                        fontSize,
                    });
                }
                items.sort((a, b) => a.pri - b.pri);
                const keep = declutterLabelBoxes(items, 4);
                for (const it of items) {
                    if (!keep.has(it.id)) continue;
                    const draw = screenToDrawWorld(it.rec.sx, it.rec.sy, css.width, css.height);
                    paintLabels.push({
                        x: draw.x,
                        y: draw.y,
                        size: it.rec.size,
                        text: it.text,
                        fontSize: it.fontSize,
                    });
                }
            }
        } else {
            paintLabels = collectWebGLLabels({
                zoom: labelZoom,
                sceneCount,
                nodes: buf.nodes,
                labelByIndex,
                idByIndex,
                hoverId,
                camX: camera.x,
                camY: camera.y,
                viewWidth: css.width,
                viewHeight: css.height,
            });
        }
        let size;
        try {
            size = renderer.draw(paintNodes, drawEdges, camera, dark, paintLabels);
        } catch (e) {
            failScene(e instanceof Error ? e : new Error(String(e)));
            return;
        }
        callScene("meshchatxVisualiserSceneResize", size.width, size.height);
        nodeCount = buf.nodeCount || nodeCount;
        edgeCount = buf.edgeCount || edgeCount;
        if (!running || sceneFailed || !pageActive) {
            return;
        }
        if (keepRunning || dirty) {
            requestFrame();
        }
    }

    function activePointerPair() {
        if (pointers.size < 2) return null;
        const pts = [...pointers.values()];
        return { a: pts[0], b: pts[1] };
    }

    function onPointerDown(ev) {
        if (ev.pointerType === "mouse" && ev.button !== 0) return;
        canvas.setPointerCapture?.(ev.pointerId);
        const p = cssPoint(ev);
        pointers.set(ev.pointerId, p);
        if (pointers.size >= 2) {
            if (pointerMode === "drag") {
                callScene("meshchatxVisualiserSceneDragEnd");
            }
            pointerMode = "pinch";
            const pair = activePointerPair();
            pinchLastDist = pair ? pointerDistance(pair.a, pair.b) : 0;
            markDirty();
            return;
        }
        lastX = p.x;
        lastY = p.y;
        const id = pickNodeAt(p.x, p.y, 16);
        if (id) {
            callScene("meshchatxVisualiserSceneDragStart", id);
            pointerMode = "drag";
        } else {
            pointerMode = "pan";
        }
        markDirty();
    }

    function onPointerMove(ev) {
        const p = cssPoint(ev);
        if (pointers.has(ev.pointerId)) {
            pointers.set(ev.pointerId, p);
        }
        if (pointerMode === "pinch") {
            const pair = activePointerPair();
            if (!pair || pinchLastDist <= 0) return;
            const dist = pointerDistance(pair.a, pair.b);
            if (dist <= 0) return;
            const factor = dist / pinchLastDist;
            if (Math.abs(factor - 1) > 0.001) {
                if (isPlanet()) {
                    applyPlanetOrbit(orbitYaw, orbitPitch, orbitDist / factor);
                } else {
                    const mid = pointerMidpoint(pair.a, pair.b);
                    callScene("meshchatxVisualiserSceneZoomAt", mid.x, mid.y, factor);
                    markDirty();
                }
                pinchLastDist = dist;
            }
            return;
        }
        if (pointerMode === "drag") {
            if (isPlanet()) {
                const css = renderer.getCssSize();
                const eye = orbitEye(orbitYaw, orbitPitch, orbitDist);
                const layout = pointerToLayout(p.x, p.y, css.width, css.height, eye, planetLayoutScale, lastPlanets);
                if (layout) {
                    const zoomBuf = callScene("meshchatxVisualiserSceneGetDrawBuffers");
                    const screen = layoutToWasmScreen(layout.x, layout.y, css.width, css.height, {
                        x: zoomBuf?.camX || 0,
                        y: zoomBuf?.camY || 0,
                        zoom: zoomBuf?.zoom > 0 ? zoomBuf.zoom : 1,
                    });
                    callScene("meshchatxVisualiserSceneDragTo", screen.x, screen.y);
                    markDirty();
                }
            } else {
                callScene("meshchatxVisualiserSceneDragTo", p.x, p.y);
                markDirty();
            }
        } else if (pointerMode === "pan") {
            if (isPlanet()) {
                applyPlanetOrbit(orbitYaw - (p.x - lastX) * 0.008, orbitPitch + (p.y - lastY) * 0.008, orbitDist);
                lastX = p.x;
                lastY = p.y;
            } else {
                const zoomBuf = callScene("meshchatxVisualiserSceneGetDrawBuffers");
                const zoom = zoomBuf?.zoom > 0 ? zoomBuf.zoom : 1;
                const dx = (lastX - p.x) / zoom;
                const dy = (lastY - p.y) / zoom;
                callScene("meshchatxVisualiserScenePanBy", dx, dy);
                lastX = p.x;
                lastY = p.y;
                markDirty();
            }
        } else {
            const id = pickNodeAt(p.x, p.y, 14);
            if (id !== hoverId) {
                hoverId = id;
                markDirty();
            }
            if (typeof hooks.onHover === "function") {
                hooks.onHover(id, id ? metaById.get(id) || null : null, p.x, p.y);
            }
        }
    }

    function onPointerUp(ev) {
        pointers.delete(ev.pointerId);
        try {
            canvas.releasePointerCapture?.(ev.pointerId);
        } catch {
            /* ignore */
        }
        if (pointerMode === "pinch") {
            if (pointers.size >= 2) {
                const pair = activePointerPair();
                pinchLastDist = pair ? pointerDistance(pair.a, pair.b) : 0;
            } else if (pointers.size === 1) {
                const remaining = [...pointers.values()][0];
                lastX = remaining.x;
                lastY = remaining.y;
                pointerMode = "pan";
            } else {
                pointerMode = null;
            }
            markDirty();
            return;
        }
        if (pointerMode === "drag") {
            callScene("meshchatxVisualiserSceneDragEnd");
        }
        if (pointers.size === 0) {
            pointerMode = null;
        }
        markDirty();
    }

    function onDblClick(ev) {
        const p = cssPoint(ev);
        const id = pickNodeAt(p.x, p.y, 16);
        if (!id) return;
        if (typeof hooks.onNodeActivate === "function") {
            hooks.onNodeActivate(id, metaById.get(id) || null);
        }
    }

    function onWheel(ev) {
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.12 : 1 / 1.12;
        if (isPlanet()) {
            applyPlanetOrbit(orbitYaw, orbitPitch, orbitDist / factor);
            return;
        }
        const p = cssPoint(ev);
        callScene("meshchatxVisualiserSceneZoomAt", p.x, p.y, factor);
        markDirty();
    }

    function onResize() {
        const size = renderer.resize();
        callScene("meshchatxVisualiserSceneResize", size.width, size.height);
        markDirty();
    }

    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("dblclick", onDblClick);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onResize);

    markDirty();

    function destroy() {
        running = false;
        iconLoadGen += 1;
        if (rafId != null) cancelAnimationFrame(rafId);
        rafId = null;
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerUp);
        canvas.removeEventListener("dblclick", onDblClick);
        canvas.removeEventListener("wheel", onWheel);
        window.removeEventListener("resize", onResize);
        pointers.clear();
        renderer.destroy();
        metaById.clear();
        indexById.clear();
        imageByIndex = [];
        labelByIndex = [];
        idByIndex = [];
        hoverId = null;
        texMeta = [];
        lastPlanets = [];
        planetHomeById = Object.create(null);
    }

    return {
        setGraph,
        updateNodeImages,
        getPositions,
        getCounts,
        setLiveLayout,
        setViewMode,
        setPageActive,
        destroy,
        requestRedraw: () => {
            markDirty();
        },
    };
}
