// SPDX-License-Identifier: 0BSD

/**
 * Planet view for the WebGL network visualiser.
 * Each interface is a globe around the local node. Peers sit on the
 * interface they use. Pixel draw stays in the 2D WebGL path.
 */

import { NODE_STRIDE } from "./networkVisualiserWebGL.js";

export const PLANET_VIEW = "planet";
export const FLAT_VIEW = "flat";

export const PLANET_FOV_Y = (48 * Math.PI) / 180;
export const PLANET_NEAR = 0.18;
export const PLANET_FAR = 40;
export const PLANET_DIST_MIN = 2.6;
export const PLANET_DIST_MAX = 16;
export const PLANET_PITCH_LIMIT = 1.18;
export const DEFAULT_ORBIT_YAW = 0.62;
export const DEFAULT_ORBIT_PITCH = 0.38;
export const DEFAULT_ORBIT_DIST = 6.2;
export const LAYOUT_SCALE_FLOOR = 160;
/** Scale above max layout radius so the farthest node stays on the back hemisphere. */
export const LAYOUT_SCALE_FIT = 1.05;
/** Minimum wrap scale. A large floor piles a tight group onto the front pole. */
export const PLANET_WRAP_SCALE_FLOOR = 48;
export const PLANET_RADIUS_MIN = 0.5;
export const PLANET_RADIUS_MAX = 2.65;
export const PLANET_HUB_GAP = 0.42;
/** Keep a peer on its globe unless another interface is this much closer. */
export const PLANET_HOME_STICKY = 48;
const CLIP_W_MIN = 1e-3;
const SCALE_HOLD_LO = 0.72;
const SCALE_HOLD_HI = 1.35;
const GOLDEN_ANGLE = 2.399963229728653;

export const PLANET_KIND_ME = 0;
export const PLANET_KIND_IFACE_ON = 1;
export const PLANET_KIND_IFACE_OFF = 2;
export const PLANET_KIND_PEER = 3;
export const PLANET_KIND_DISCOVERED = 4;

const ringSegs = 64;

const PLANET_PALETTE = [
    [0.2, 0.48, 0.78],
    [0.14, 0.58, 0.5],
    [0.48, 0.34, 0.7],
    [0.7, 0.42, 0.18],
    [0.22, 0.55, 0.34],
    [0.66, 0.26, 0.36],
    [0.22, 0.4, 0.56],
    [0.55, 0.52, 0.2],
];

/** @type {Map<string, {x1:number,y1:number,z1:number,x2:number,y2:number,z2:number}[]>} */
const globeGridCache = new Map();

export const PLANET_RING_SEGS = ringSegs;

/**
 * @param {unknown} raw
 * @returns {"flat"|"planet"}
 */
export function normalizeVisualiserViewMode(raw) {
    if (raw === PLANET_VIEW) {
        return raw;
    }
    return FLAT_VIEW;
}

/**
 * @param {number} kind
 */
export function isPlanetInterfaceKind(kind) {
    return kind === PLANET_KIND_IFACE_ON || kind === PLANET_KIND_IFACE_OFF || kind === PLANET_KIND_DISCOVERED;
}

/**
 * @param {number} planetCount
 * @param {number} [maxPlanetRadius]
 */
export function orbitDistFloor(planetCount, maxPlanetRadius) {
    const hub = hubRadiusForPlanetCount(planetCount, maxPlanetRadius);
    const r = maxPlanetRadius > 0 ? maxPlanetRadius : PLANET_RADIUS_MIN;
    return Math.max(PLANET_DIST_MIN, hub + r + 1.15);
}

/**
 * @param {number} planetCount
 * @param {number} [maxPlanetRadius]
 */
export function orbitDistCeiling(planetCount, maxPlanetRadius) {
    const floor = orbitDistFloor(planetCount, maxPlanetRadius);
    return Math.max(PLANET_DIST_MAX, floor + 8);
}

export function clampOrbit(yaw, pitch, dist, planetCount, maxPlanetRadius) {
    let y = Number.isFinite(yaw) ? yaw : DEFAULT_ORBIT_YAW;
    let p = Number.isFinite(pitch) ? pitch : DEFAULT_ORBIT_PITCH;
    if (p < -PLANET_PITCH_LIMIT) p = -PLANET_PITCH_LIMIT;
    if (p > PLANET_PITCH_LIMIT) p = PLANET_PITCH_LIMIT;
    let d = Number.isFinite(dist) && dist > 0 ? dist : DEFAULT_ORBIT_DIST;
    const minD = planetCount != null ? orbitDistFloor(planetCount, maxPlanetRadius) : PLANET_DIST_MIN;
    const maxD = planetCount != null ? orbitDistCeiling(planetCount, maxPlanetRadius) : PLANET_DIST_MAX;
    if (d < minD) d = minD;
    if (d > maxD) d = maxD;
    return { yaw: y, pitch: p, dist: d };
}

/**
 * Max layout radius used to wrap a cluster onto a sphere.
 * @param {Float32Array|number[]|null|undefined} nodes
 * @param {number} stride
 */
export function computeLayoutScale(nodes, stride = NODE_STRIDE) {
    const step = stride > 0 ? stride : NODE_STRIDE;
    const n = nodes && nodes.length ? Math.floor(nodes.length / step) : 0;
    let maxR = 0;
    for (let i = 0; i < n; i++) {
        const o = i * step;
        const r = Math.hypot(nodes[o] || 0, nodes[o + 1] || 0);
        if (r > maxR) maxR = r;
    }
    return Math.max(maxR * LAYOUT_SCALE_FIT, LAYOUT_SCALE_FLOOR);
}

/**
 * @param {number} x
 * @param {number} y
 * @param {number} layoutScale
 * @returns {{x:number,y:number,z:number,theta:number,phi:number}}
 */
export function layoutToSphere(x, y, layoutScale) {
    const scale = layoutScale > 1e-6 ? layoutScale : LAYOUT_SCALE_FLOOR;
    const lx = Number.isFinite(x) ? x : 0;
    const ly = Number.isFinite(y) ? y : 0;
    const theta = Math.atan2(ly, lx);
    const r = Math.hypot(lx, ly) / scale;
    const phi = Math.min(r, 1) * Math.PI;
    const sp = Math.sin(phi);
    return {
        x: sp * Math.cos(theta),
        y: sp * Math.sin(theta),
        z: Math.cos(phi),
        theta,
        phi,
    };
}

/**
 * Inverse of layoutToSphere. Point should lie on the unit sphere.
 */
export function sphereToLayout(x, y, z, layoutScale) {
    const scale = layoutScale > 1e-6 ? layoutScale : LAYOUT_SCALE_FLOOR;
    const len = Math.hypot(x, y, z);
    if (len < 1e-8) return { x: 0, y: 0 };
    const nx = x / len;
    const ny = y / len;
    const nz = z / len;
    const phi = Math.acos(Math.max(-1, Math.min(1, nz)));
    const theta = Math.atan2(ny, nx);
    const r = (phi / Math.PI) * scale;
    return { x: r * Math.cos(theta), y: r * Math.sin(theta) };
}

export function orbitEye(yaw, pitch, dist) {
    const cp = Math.cos(pitch);
    return {
        x: dist * cp * Math.sin(yaw),
        y: dist * Math.sin(pitch),
        z: dist * cp * Math.cos(yaw),
    };
}

export function cameraBasis(eye) {
    const fl = Math.hypot(eye.x, eye.y, eye.z) || 1;
    const forward = { x: -eye.x / fl, y: -eye.y / fl, z: -eye.z / fl };
    let cx = forward.y * 0 - forward.z * 1;
    let cy = forward.z * 0 - forward.x * 0;
    let cz = forward.x * 1 - forward.y * 0;
    let rl = Math.hypot(cx, cy, cz);
    if (rl < 1e-6) {
        cx = 1;
        cy = 0;
        cz = 0;
        rl = 1;
    }
    const right = { x: cx / rl, y: cy / rl, z: cz / rl };
    const up = {
        x: right.y * forward.z - right.z * forward.y,
        y: right.z * forward.x - right.x * forward.z,
        z: right.x * forward.y - right.y * forward.x,
    };
    return { forward, right, up };
}

export function lookAtOrigin(eye) {
    const { forward, right, up } = cameraBasis(eye);
    const out = new Float32Array(16);
    out[0] = right.x;
    out[1] = up.x;
    out[2] = -forward.x;
    out[3] = 0;
    out[4] = right.y;
    out[5] = up.y;
    out[6] = -forward.y;
    out[7] = 0;
    out[8] = right.z;
    out[9] = up.z;
    out[10] = -forward.z;
    out[11] = 0;
    out[12] = -(right.x * eye.x + right.y * eye.y + right.z * eye.z);
    out[13] = -(up.x * eye.x + up.y * eye.y + up.z * eye.z);
    out[14] = forward.x * eye.x + forward.y * eye.y + forward.z * eye.z;
    out[15] = 1;
    return out;
}

export function perspective(fovY, aspect, near, far) {
    const out = new Float32Array(16);
    const f = 1 / Math.tan(fovY * 0.5);
    const a = aspect > 1e-6 ? aspect : 1;
    const nf = 1 / (near - far);
    out[0] = f / a;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
}

export function mat4Multiply(a, b) {
    const out = new Float32Array(16);
    for (let col = 0; col < 4; col++) {
        const b0 = b[col * 4];
        const b1 = b[col * 4 + 1];
        const b2 = b[col * 4 + 2];
        const b3 = b[col * 4 + 3];
        out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
        out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
        out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
        out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
}

export function transformPoint(m, x, y, z, out) {
    const dest = out || { x: 0, y: 0, z: 0, w: 0 };
    dest.x = m[0] * x + m[4] * y + m[8] * z + m[12];
    dest.y = m[1] * x + m[5] * y + m[9] * z + m[13];
    dest.z = m[2] * x + m[6] * y + m[10] * z + m[14];
    dest.w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return dest;
}

/**
 * Front of a sphere at C with radius R. n is the unit local point.
 */
export function sphereFacingAt(nx, ny, nz, eye, cx, cy, cz, radius) {
    const r = radius > 1e-6 ? radius : 1;
    return nx * (eye.x - cx) + ny * (eye.y - cy) + nz * (eye.z - cz) - r;
}

export function clipToScreen(clipX, clipY, clipW, width, height) {
    if (!(Math.abs(clipW) > 1e-8)) {
        return { x: width * 0.5, y: height * 0.5, ok: false };
    }
    const ndcX = clipX / clipW;
    const ndcY = clipY / clipW;
    return {
        x: (ndcX * 0.5 + 0.5) * width,
        y: (1 - (ndcY * 0.5 + 0.5)) * height,
        ok: clipW > 0,
    };
}

/**
 * Clip a clip-space segment so both ends have w >= wMin.
 * Drops segments entirely behind the camera.
 */
export function clipLineToPositiveW(c1, c2, wMin = CLIP_W_MIN) {
    if (!c1 || !c2) return null;
    const minW = wMin > 0 ? wMin : CLIP_W_MIN;
    const aIn = c1.w >= minW;
    const bIn = c2.w >= minW;
    if (aIn && bIn) {
        return { x1: c1.x, y1: c1.y, w1: c1.w, x2: c2.x, y2: c2.y, w2: c2.w };
    }
    if (!aIn && !bIn) return null;
    const dw = c2.w - c1.w;
    if (!(Math.abs(dw) > 1e-12)) return null;
    const t = (minW - c1.w) / dw;
    if (!Number.isFinite(t) || t < 0 || t > 1) return null;
    const mx = c1.x + (c2.x - c1.x) * t;
    const my = c1.y + (c2.y - c1.y) * t;
    if (!aIn) {
        return { x1: mx, y1: my, w1: minW, x2: c2.x, y2: c2.y, w2: c2.w };
    }
    return { x1: c1.x, y1: c1.y, w1: c1.w, x2: mx, y2: my, w2: minW };
}

export function stabilizeLayoutScale(computed, prev) {
    const next = computed > 1e-6 ? computed : PLANET_WRAP_SCALE_FLOOR;
    if (!(prev > 1e-6)) return next;
    const ratio = next / prev;
    if (ratio >= SCALE_HOLD_LO && ratio <= SCALE_HOLD_HI) return prev;
    return prev * 0.55 + next * 0.45;
}

export function screenToDrawWorld(sx, sy, width, height) {
    return { x: sx - width * 0.5, y: sy - height * 0.5 };
}

export function projectedSphereRadiusPx(dist, fovY, height) {
    const d = Math.max(dist, 1.001);
    const ang = Math.asin(Math.min(0.999, 1 / d));
    const half = Math.tan(fovY * 0.5);
    if (!(half > 0)) return height * 0.25;
    return (Math.tan(ang) / half) * (height * 0.5);
}

export function planetLodZoom(dist) {
    const d = dist > 0.2 ? dist : DEFAULT_ORBIT_DIST;
    return DEFAULT_ORBIT_DIST / d;
}

function sph(lon, lat) {
    const cl = Math.cos(lat);
    return { x: cl * Math.cos(lon), y: Math.sin(lat), z: cl * Math.sin(lon) };
}

export function buildGlobeGrid(meridianCount = 12, parallelCount = 5, segs = 12) {
    const m = Math.max(4, meridianCount | 0);
    const p = Math.max(2, parallelCount | 0);
    const g = Math.max(6, segs | 0);
    const key = `${m}:${p}:${g}`;
    const cached = globeGridCache.get(key);
    if (cached) return cached;
    const lines = [];
    for (let i = 0; i < m; i++) {
        const lon = (i / m) * Math.PI * 2;
        let prev = null;
        for (let s = 0; s <= g; s++) {
            const lat = Math.PI / 2 - (s / g) * Math.PI;
            const pt = sph(lon, lat);
            if (prev) {
                lines.push({ x1: prev.x, y1: prev.y, z1: prev.z, x2: pt.x, y2: pt.y, z2: pt.z });
            }
            prev = pt;
        }
    }
    for (let j = 1; j <= p; j++) {
        const lat = Math.PI / 2 - (j / (p + 1)) * Math.PI;
        let prev = null;
        const first = sph(0, lat);
        for (let s = 1; s <= g; s++) {
            const lon = (s / g) * Math.PI * 2;
            const pt = s === g ? first : sph(lon, lat);
            if (prev) {
                lines.push({ x1: prev.x, y1: prev.y, z1: prev.z, x2: pt.x, y2: pt.y, z2: pt.z });
            }
            prev = pt;
        }
    }
    globeGridCache.set(key, lines);
    return lines;
}

export function screenRay(cssX, cssY, width, height, eye) {
    const { forward, right, up } = cameraBasis(eye);
    const aspect = height > 0 ? width / height : 1;
    const tanHalf = Math.tan(PLANET_FOV_Y * 0.5);
    const nx = (cssX / Math.max(width, 1)) * 2 - 1;
    const ny = 1 - (cssY / Math.max(height, 1)) * 2;
    const vx = right.x * nx * tanHalf * aspect + up.x * ny * tanHalf + forward.x;
    const vy = right.y * nx * tanHalf * aspect + up.y * ny * tanHalf + forward.y;
    const vz = right.z * nx * tanHalf * aspect + up.z * ny * tanHalf + forward.z;
    const len = Math.hypot(vx, vy, vz) || 1;
    return {
        origin: eye,
        dir: { x: vx / len, y: vy / len, z: vz / len },
    };
}

export function raySphere(origin, dir, radius = 1) {
    const r2 = radius * radius;
    const ox = origin.x;
    const oy = origin.y;
    const oz = origin.z;
    const dx = dir.x;
    const dy = dir.y;
    const dz = dir.z;
    const b = ox * dx + oy * dy + oz * dz;
    const c = ox * ox + oy * oy + oz * oz - r2;
    const disc = b * b - c;
    if (disc < 0) return null;
    const s = Math.sqrt(disc);
    const t0 = -b - s;
    const t1 = -b + s;
    const t = t0 > 1e-4 ? t0 : t1 > 1e-4 ? t1 : null;
    if (t == null) return null;
    return { x: ox + dx * t, y: oy + dy * t, z: oz + dz * t, t };
}

/**
 * Ray vs sphere at C with radius R.
 */
export function raySphereAt(origin, dir, cx, cy, cz, radius) {
    const hit = raySphere({ x: origin.x - cx, y: origin.y - cy, z: origin.z - cz }, dir, radius);
    if (!hit) return null;
    return { x: hit.x + cx, y: hit.y + cy, z: hit.z + cz, t: hit.t };
}

export function hubRadiusForPlanetCount(n, maxPlanetRadius) {
    const c = Math.max(1, n | 0);
    const r = maxPlanetRadius > 0 ? maxPlanetRadius : PLANET_RADIUS_MIN;
    if (c <= 1) return 1.35 + r;
    const minCenterDist = 2 * r + PLANET_HUB_GAP;
    const ring = minCenterDist / (2 * Math.sin(Math.PI / c));
    return Math.max(1.35 + r, ring);
}

export function planetRadiusForPeers(n) {
    const c = Math.max(0, n | 0);
    return Math.min(PLANET_RADIUS_MAX, PLANET_RADIUS_MIN + 0.11 * Math.sqrt(c));
}

/**
 * Centers for n interface planets on a ring around the origin.
 * First planet sits on +X so the local node stays visible on camera +Z.
 */
export function placePlanetCenters(count, maxPlanetRadius) {
    const n = Math.max(0, count | 0);
    const R = hubRadiusForPlanetCount(n, maxPlanetRadius);
    const out = [];
    for (let i = 0; i < n; i++) {
        const ang = n === 1 ? 0 : (i / n) * Math.PI * 2;
        out.push({
            cx: R * Math.cos(ang),
            cy: n === 1 ? 0.12 : 0.16 * Math.sin(i * 2.15 + 0.35),
            cz: R * Math.sin(ang),
        });
    }
    return out;
}

function tangentBasis(nx, ny, nz) {
    let rx = 0;
    let ry = 1;
    let rz = 0;
    if (Math.abs(ny) > 0.92) {
        rx = 1;
        ry = 0;
    }
    let cx = ny * rz - nz * ry;
    let cy = nz * rx - nx * rz;
    let cz = nx * ry - ny * rx;
    let rl = Math.hypot(cx, cy, cz) || 1;
    cx /= rl;
    cy /= rl;
    cz /= rl;
    return {
        rx: cx,
        ry: cy,
        rz: cz,
        ux: cy * nz - cz * ny,
        uy: cz * nx - cx * nz,
        uz: cx * ny - cy * nx,
    };
}

function setUnit(p, x, y, z) {
    const len = Math.hypot(x, y, z) || 1;
    p.x = x / len;
    p.y = y / len;
    p.z = z / len;
}

/**
 * Minimum angular gap for n points on a unit sphere.
 * @param {number} n
 */
export function planetMinAngle(n) {
    const c = Math.max(1, n | 0);
    return Math.min(0.52, 1.38 / Math.sqrt(c));
}

/**
 * Unstick stacked unit-sphere points and push near neighbors apart.
 * Deterministic. Uses a golden-angle cap for coincident groups.
 *
 * @param {{x:number,y:number,z:number}[]} points
 * @param {number} minAngle
 */
export function spreadSphereLocals(points, minAngle) {
    const n = points && points.length ? points.length : 0;
    if (n < 2 || !(minAngle > 1e-4)) return points;
    const quant = 2500;
    const groups = new Map();
    for (let i = 0; i < n; i++) {
        const p = points[i];
        const key =
            (Math.round(p.x * quant) + 4096) * 67108864 +
            (Math.round(p.y * quant) + 4096) * 8192 +
            (Math.round(p.z * quant) + 4096);
        let g = groups.get(key);
        if (!g) {
            g = [];
            groups.set(key, g);
        }
        g.push(i);
    }
    for (const g of groups.values()) {
        if (g.length < 2) continue;
        const mean = points[g[0]];
        const b = tangentBasis(mean.x, mean.y, mean.z);
        const cap = Math.min(0.78, minAngle * Math.sqrt(g.length));
        const m = g.length;
        for (let k = 0; k < m; k++) {
            const t = (k + 0.5) / m;
            const phiOff = cap * Math.sqrt(t);
            const th = k * GOLDEN_ANGLE;
            const sp = Math.sin(phiOff);
            const cp = Math.cos(phiOff);
            const ca = Math.cos(th);
            const sa = Math.sin(th);
            setUnit(
                points[g[k]],
                mean.x * cp + (b.rx * ca + b.ux * sa) * sp,
                mean.y * cp + (b.ry * ca + b.uy * sa) * sp,
                mean.z * cp + (b.rz * ca + b.uz * sa) * sp
            );
        }
    }

    const minDot = Math.cos(Math.min(minAngle, Math.PI * 0.45));
    const cell = Math.max(minAngle, 0.14);
    const iters = n > 220 ? 2 : 3;
    const push = 0.32;
    for (let iter = 0; iter < iters; iter++) {
        const buckets = new Map();
        for (let i = 0; i < n; i++) {
            const p = points[i];
            const theta = Math.atan2(p.y, p.x);
            const phi = Math.acos(Math.max(-1, Math.min(1, p.z)));
            const kx = Math.floor(theta / cell);
            const ky = Math.floor(phi / cell);
            const key = kx * 100003 + ky;
            let list = buckets.get(key);
            if (!list) {
                list = [];
                buckets.set(key, list);
            }
            list.push(i);
        }
        for (let i = 0; i < n; i++) {
            const a = points[i];
            const theta = Math.atan2(a.y, a.x);
            const phi = Math.acos(Math.max(-1, Math.min(1, a.z)));
            const kx = Math.floor(theta / cell);
            const ky = Math.floor(phi / cell);
            let fx = 0;
            let fy = 0;
            let fz = 0;
            for (let dx = -1; dx <= 1; dx++) {
                for (let dy = -1; dy <= 1; dy++) {
                    const list = buckets.get((kx + dx) * 100003 + (ky + dy));
                    if (!list) continue;
                    for (let li = 0; li < list.length; li++) {
                        const j = list[li];
                        if (j === i) continue;
                        const b = points[j];
                        const dot = a.x * b.x + a.y * b.y + a.z * b.z;
                        if (dot < minDot) continue;
                        const overlap = (dot - minDot) / (1 - minDot + 1e-6);
                        fx += (a.x - b.x) * overlap;
                        fy += (a.y - b.y) * overlap;
                        fz += (a.z - b.z) * overlap;
                    }
                }
            }
            if (fx === 0 && fy === 0 && fz === 0) continue;
            const tdot = fx * a.x + fy * a.y + fz * a.z;
            setUnit(a, a.x + (fx - tdot * a.x) * push, a.y + (fy - tdot * a.y) * push, a.z + (fz - tdot * a.z) * push);
        }
    }
    return points;
}

export function kindOf(i, kindByIndex, idByIndex) {
    if (kindByIndex && kindByIndex[i] != null && kindByIndex[i] !== "") {
        return kindByIndex[i] | 0;
    }
    const id = idByIndex && idByIndex[i] != null ? String(idByIndex[i]) : "";
    if (id === "me") return PLANET_KIND_ME;
    return PLANET_KIND_PEER;
}

/**
 * Map each node to an interface planet. Me is the hub (home -1).
 * With no interfaces, leftover peers share one fallback planet.
 *
 * @returns {{
 *   ifaceIndices: number[],
 *   home: Int16Array,
 *   fallback: boolean,
 * }}
 */
export function assignPlanetHomes(srcCount, kindByIndex, idByIndex, nodes, prevHomeById) {
    const home = new Int16Array(srcCount);
    const ifaceIndices = [];
    for (let i = 0; i < srcCount; i++) {
        home[i] = -1;
        const k = kindOf(i, kindByIndex, idByIndex);
        if (isPlanetInterfaceKind(k)) {
            home[i] = ifaceIndices.length;
            ifaceIndices.push(i);
        }
    }
    const homeById = Object.create(null);
    if (ifaceIndices.length === 0) {
        for (let i = 0; i < srcCount; i++) {
            const k = kindOf(i, kindByIndex, idByIndex);
            if (k !== PLANET_KIND_ME) home[i] = 0;
        }
        return { ifaceIndices, home, fallback: true, homeById };
    }
    const ifaceCount = ifaceIndices.length;
    const ifaceXY = new Float64Array(ifaceCount * 2);
    const ifaceIds = new Array(ifaceCount);
    const planetByIfaceId = new Map();
    for (let p = 0; p < ifaceCount; p++) {
        const ii = ifaceIndices[p];
        const io = ii * NODE_STRIDE;
        ifaceXY[p * 2] = nodes[io] || 0;
        ifaceXY[p * 2 + 1] = nodes[io + 1] || 0;
        const id = idByIndex[ii] != null ? String(idByIndex[ii]) : "";
        ifaceIds[p] = id;
        if (id) planetByIfaceId.set(id, p);
    }
    for (let i = 0; i < srcCount; i++) {
        const k = kindOf(i, kindByIndex, idByIndex);
        if (k === PLANET_KIND_ME || isPlanetInterfaceKind(k)) continue;
        const o = i * NODE_STRIDE;
        const x = nodes[o] || 0;
        const y = nodes[o + 1] || 0;
        let best = 0;
        let bestD2 = Infinity;
        for (let p = 0; p < ifaceCount; p++) {
            const dx = x - ifaceXY[p * 2];
            const dy = y - ifaceXY[p * 2 + 1];
            const d2 = dx * dx + dy * dy;
            if (d2 < bestD2) {
                bestD2 = d2;
                best = p;
            }
        }
        const id = idByIndex[i] != null ? String(idByIndex[i]) : "";
        const prevIfaceId = id && prevHomeById ? prevHomeById[id] : "";
        if (prevIfaceId) {
            const prevP = planetByIfaceId.get(String(prevIfaceId));
            if (prevP != null) {
                const dx = x - ifaceXY[prevP * 2];
                const dy = y - ifaceXY[prevP * 2 + 1];
                const prevD = Math.hypot(dx, dy);
                const bestD = Math.sqrt(bestD2);
                if (prevD <= bestD + PLANET_HOME_STICKY) {
                    best = prevP;
                }
            }
        }
        home[i] = best;
        if (id) homeById[id] = ifaceIds[best];
    }
    for (let p = 0; p < ifaceCount; p++) {
        const id = ifaceIds[p];
        if (id) homeById[id] = id;
    }
    return { ifaceIndices, home, fallback: false, homeById };
}

export function paletteForId(id, offline, dark) {
    const s = String(id || "");
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    const base = PLANET_PALETTE[Math.abs(h) % PLANET_PALETTE.length];
    const dim = offline ? 0.48 : 1;
    const lift = dark ? 0.0 : 0.12;
    return [Math.min(1, base[0] * dim + lift), Math.min(1, base[1] * dim + lift), Math.min(1, base[2] * dim + lift)];
}

/**
 * Nearest planet hit, or null.
 * @param {{cx:number,cy:number,cz:number,radius:number}[]} planets
 */
export function raycastPlanets(cssX, cssY, width, height, eye, planets) {
    if (!Array.isArray(planets) || !planets.length) return null;
    const ray = screenRay(cssX, cssY, width, height, eye);
    let best = null;
    for (let i = 0; i < planets.length; i++) {
        const p = planets[i];
        const hit = raySphereAt(ray.origin, ray.dir, p.cx, p.cy, p.cz, p.radius);
        if (!hit) continue;
        if (!best || hit.t < best.t) {
            best = { ...hit, planetIndex: i };
        }
    }
    return best;
}

/**
 * 2D layout under a planet-mode pointer, or null if the ray misses.
 * With planets, the hit maps onto that interface cluster.
 */
export function pointerToLayout(cssX, cssY, width, height, eye, layoutScale, planets) {
    if (Array.isArray(planets) && planets.length) {
        const hit = raycastPlanets(cssX, cssY, width, height, eye, planets);
        if (!hit) return null;
        const p = planets[hit.planetIndex];
        const r = p.radius > 1e-6 ? p.radius : 1;
        const off = sphereToLayout((hit.x - p.cx) / r, (hit.y - p.cy) / r, (hit.z - p.cz) / r, p.layoutScale);
        return { x: (p.originX || 0) + off.x, y: (p.originY || 0) + off.y, planetIndex: hit.planetIndex };
    }
    const ray = screenRay(cssX, cssY, width, height, eye);
    const hit = raySphere(ray.origin, ray.dir, 1);
    if (!hit) return null;
    return sphereToLayout(hit.x, hit.y, hit.z, layoutScale);
}

export function layoutToWasmScreen(lx, ly, width, height, cam = null) {
    const zoom = cam?.zoom > 0 ? cam.zoom : 1;
    return {
        x: (lx - (cam?.x || 0)) * zoom + width * 0.5,
        y: (ly - (cam?.y || 0)) * zoom + height * 0.5,
    };
}
