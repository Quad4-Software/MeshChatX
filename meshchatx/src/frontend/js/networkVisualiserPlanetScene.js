// SPDX-License-Identifier: 0BSD

import { EDGE_STRIDE, NODE_STRIDE } from "./networkVisualiserWebGL.js";
import {
    PLANET_RING_SEGS,
    PLANET_RADIUS_MIN,
    PLANET_FAR,
    PLANET_NEAR,
    PLANET_FOV_Y,
    PLANET_KIND_ME,
    PLANET_KIND_IFACE_ON,
    PLANET_KIND_IFACE_OFF,
    PLANET_KIND_DISCOVERED,
    DEFAULT_ORBIT_YAW,
    DEFAULT_ORBIT_PITCH,
    DEFAULT_ORBIT_DIST,
    LAYOUT_SCALE_FIT,
    LAYOUT_SCALE_FLOOR,
    PLANET_WRAP_SCALE_FLOOR,
    assignPlanetHomes,
    planetRadiusForPeers,
    clampOrbit,
    hubRadiusForPlanetCount,
    orbitEye,
    lookAtOrigin,
    perspective,
    mat4Multiply,
    transformPoint,
    clipToScreen,
    sphereFacingAt,
    projectedSphereRadiusPx,
    clipLineToPositiveW,
    stabilizeLayoutScale,
    placePlanetCenters,
    buildGlobeGrid,
    isPlanetInterfaceKind,
    layoutToSphere,
    kindOf,
    paletteForId,
    screenToDrawWorld,
    spreadSphereLocals,
    planetMinAngle,
} from "./networkVisualiserPlanetLayout.js";

let nodeScratch = new Float32Array(0);
let edgeScratch = new Float32Array(0);
const clipA = { x: 0, y: 0, z: 0, w: 0 };
const clipB = { x: 0, y: 0, z: 0, w: 0 };
let spriteScratch = [];
let worldScratch = [];

function localScaleForPlanet(nodes, members, ifaceIndex, fallback) {
    let maxR2 = 0;
    const ox = fallback || ifaceIndex < 0 ? 0 : nodes[ifaceIndex * NODE_STRIDE] || 0;
    const oy = fallback || ifaceIndex < 0 ? 0 : nodes[ifaceIndex * NODE_STRIDE + 1] || 0;
    for (let m = 0; m < members.length; m++) {
        const kOff = members[m] * NODE_STRIDE;
        const dx = (nodes[kOff] || 0) - ox;
        const dy = (nodes[kOff + 1] || 0) - oy;
        const r2 = dx * dx + dy * dy;
        if (r2 > maxR2) maxR2 = r2;
    }
    return Math.max(Math.sqrt(maxR2) * LAYOUT_SCALE_FIT, PLANET_WRAP_SCALE_FLOOR);
}

function posKey(x, y) {
    return (Math.round(x * 2) + 500000) * 1000003 + (Math.round(y * 2) + 500000);
}

function buildNodePosIndex(nodes, count) {
    const map = new Map();
    for (let n = 0; n < count; n++) {
        const o = n * NODE_STRIDE;
        const key = posKey(nodes[o] || 0, nodes[o + 1] || 0);
        let list = map.get(key);
        if (!list) {
            list = [];
            map.set(key, list);
        }
        list.push(n);
    }
    return map;
}

function nearestNodeAt(map, x, y, nodes, maxD) {
    const kx = Math.round(x * 2);
    const ky = Math.round(y * 2);
    let best = -1;
    let bestD = maxD;
    for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
            const list = map.get((kx + dx + 500000) * 1000003 + (ky + dy + 500000));
            if (!list) continue;
            for (let li = 0; li < list.length; li++) {
                const n = list[li];
                const o = n * NODE_STRIDE;
                const d = Math.hypot((nodes[o] || 0) - x, (nodes[o + 1] || 0) - y);
                if (d < bestD) {
                    bestD = d;
                    best = n;
                }
            }
        }
    }
    return best;
}

function takeWorld(i) {
    let w = worldScratch[i];
    if (!w) {
        w = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1, planet: -1 };
        worldScratch[i] = w;
    }
    return w;
}

function setWorld(i, x, y, z, nx, ny, nz, planet) {
    const w = takeWorld(i);
    w.x = x;
    w.y = y;
    w.z = z;
    w.nx = nx;
    w.ny = ny;
    w.nz = nz;
    w.planet = planet;
    return w;
}

function takeSprite(i) {
    let s = spriteScratch[i];
    if (!s) {
        s = {
            x: 0,
            y: 0,
            z: 0,
            size: 0,
            r: 0,
            g: 0,
            b: 0,
            a: 0,
            useTex: 0,
            u: 0,
            v: 0,
            sx: 0,
            sy: 0,
            ok: true,
        };
        spriteScratch[i] = s;
    }
    return s;
}

/**
 * Project the 2D graph onto per-interface globes.
 *
 * @param {{
 *   nodes: Float32Array,
 *   edges: Float32Array|null|undefined,
 *   width: number,
 *   height: number,
 *   yaw: number,
 *   pitch: number,
 *   dist: number,
 *   dark: boolean,
 *   idByIndex?: (string|null|undefined)[],
 *   kindByIndex?: (number|null|undefined)[],
 *   prevPlanets?: {id?:string,layoutScale?:number}[],
 *   prevHomeById?: Record<string, string>,
 * }} opts
 */
export function projectPlanetScene(opts) {
    const width = Math.max(1, opts?.width || 1);
    const height = Math.max(1, opts?.height || 1);
    const srcNodes = opts?.nodes;
    const srcCount = srcNodes && srcNodes.length ? Math.floor(srcNodes.length / NODE_STRIDE) : 0;
    const idByIndex = opts?.idByIndex || [];
    const kindByIndex = opts?.kindByIndex || [];
    const dark = opts?.dark === true;
    const srcEdges = opts?.edges;
    const srcEdgeCount = srcEdges && srcEdges.length ? Math.floor(srcEdges.length / EDGE_STRIDE) : 0;
    const prevPlanets = Array.isArray(opts?.prevPlanets) ? opts.prevPlanets : [];
    const prevScaleById = Object.create(null);
    for (let i = 0; i < prevPlanets.length; i++) {
        const pl = prevPlanets[i];
        if (pl?.id) prevScaleById[String(pl.id)] = pl.layoutScale;
    }

    const assigned = assignPlanetHomes(srcCount, kindByIndex, idByIndex, srcNodes, opts?.prevHomeById);
    const planetCount = assigned.fallback ? (srcCount > 1 ? 1 : 0) : assigned.ifaceIndices.length;
    const memberCounts = new Array(Math.max(planetCount, 1)).fill(0);
    const membersByPlanet = Array.from({ length: Math.max(planetCount, 1) }, () => []);
    for (let i = 0; i < srcCount; i++) {
        const h = assigned.home[i];
        if (h >= 0 && h < memberCounts.length) {
            memberCounts[h] += 1;
            membersByPlanet[h].push(i);
        }
    }
    let maxPlanetR = PLANET_RADIUS_MIN;
    const radii = new Array(planetCount);
    for (let p = 0; p < planetCount; p++) {
        radii[p] = planetRadiusForPeers(Math.max(0, memberCounts[p] - (assigned.fallback ? 0 : 1)));
        if (radii[p] > maxPlanetR) maxPlanetR = radii[p];
    }
    const orbit = clampOrbit(
        opts?.yaw ?? DEFAULT_ORBIT_YAW,
        opts?.pitch ?? DEFAULT_ORBIT_PITCH,
        opts?.dist ?? DEFAULT_ORBIT_DIST,
        planetCount,
        maxPlanetR
    );
    const hub = hubRadiusForPlanetCount(Math.max(planetCount, 1), maxPlanetR);
    const eye = orbitEye(orbit.yaw, orbit.pitch, orbit.dist);
    const view = lookAtOrigin(eye);
    const far = Math.max(PLANET_FAR, orbit.dist + hub + maxPlanetR + 8);
    const proj = perspective(PLANET_FOV_Y, width / height, PLANET_NEAR, far);
    const viewProj = mat4Multiply(proj, view);
    const centers = placePlanetCenters(planetCount, maxPlanetR);

    const planets = [];
    for (let p = 0; p < planetCount; p++) {
        const ifaceIndex = assigned.fallback ? -1 : assigned.ifaceIndices[p];
        const c = centers[p] || { cx: 1.7, cy: 0.1, cz: 0 };
        const radius = radii[p];
        const originX = ifaceIndex >= 0 ? srcNodes[ifaceIndex * NODE_STRIDE] || 0 : 0;
        const originY = ifaceIndex >= 0 ? srcNodes[ifaceIndex * NODE_STRIDE + 1] || 0 : 0;
        const id = ifaceIndex >= 0 && idByIndex[ifaceIndex] != null ? String(idByIndex[ifaceIndex]) : `planet-${p}`;
        const kind = ifaceIndex >= 0 ? kindOf(ifaceIndex, kindByIndex, idByIndex) : PLANET_KIND_IFACE_ON;
        const offline = kind === PLANET_KIND_IFACE_OFF || kind === PLANET_KIND_DISCOVERED;
        planets.push({
            cx: c.cx,
            cy: c.cy,
            cz: c.cz,
            radius,
            originX,
            originY,
            layoutScale: stabilizeLayoutScale(
                localScaleForPlanet(srcNodes, membersByPlanet[p], ifaceIndex, assigned.fallback),
                prevScaleById[id]
            ),
            ifaceIndex,
            id,
            fill: paletteForId(id, offline, dark),
            offline,
        });
    }

    for (let i = 0; i < srcCount; i++) {
        const k = kindOf(i, kindByIndex, idByIndex);
        if (k === PLANET_KIND_ME) {
            setWorld(i, 0, 0, 0, 0, 0, 1, -1);
            continue;
        }
        const p = planets[assigned.home[i]];
        if (!p) {
            setWorld(i, 0, 0, 0, 0, 0, 1, -1);
            continue;
        }
        if (!assigned.fallback && i === p.ifaceIndex) {
            setWorld(i, p.cx, p.cy, p.cz, 0, 0, 1, assigned.home[i]);
            continue;
        }
        const o = i * NODE_STRIDE;
        const local = layoutToSphere((srcNodes[o] || 0) - p.originX, (srcNodes[o + 1] || 0) - p.originY, p.layoutScale);
        setWorld(
            i,
            p.cx + local.x * p.radius,
            p.cy + local.y * p.radius,
            p.cz + local.z * p.radius,
            local.x,
            local.y,
            local.z,
            assigned.home[i]
        );
    }

    for (let p = 0; p < planetCount; p++) {
        const idxs = [];
        const locals = [];
        const pl = planets[p];
        const members = membersByPlanet[p];
        for (let m = 0; m < members.length; m++) {
            const i = members[m];
            if (!assigned.fallback && i === pl.ifaceIndex) continue;
            if (kindOf(i, kindByIndex, idByIndex) === PLANET_KIND_ME) continue;
            idxs.push(i);
            const w = worldScratch[i];
            locals.push({ x: w.nx, y: w.ny, z: w.nz });
        }
        if (locals.length < 2) continue;
        spreadSphereLocals(locals, planetMinAngle(locals.length));
        for (let k = 0; k < idxs.length; k++) {
            const loc = locals[k];
            setWorld(
                idxs[k],
                pl.cx + loc.x * pl.radius,
                pl.cy + loc.y * pl.radius,
                pl.cz + loc.z * pl.radius,
                loc.x,
                loc.y,
                loc.z,
                p
            );
        }
    }

    let spriteCount = 0;
    const addSprite = (wx, wy, wz, size, r, g, b, a, useTex, u, v) => {
        const clip = transformPoint(viewProj, wx, wy, wz, clipA);
        const screen = clipToScreen(clip.x, clip.y, clip.w, width, height);
        if (!screen.ok && clip.w <= 0) return null;
        const draw = screenToDrawWorld(screen.x, screen.y, width, height);
        const viewZ = Math.hypot(wx - eye.x, wy - eye.y, wz - eye.z);
        const spr = takeSprite(spriteCount);
        spriteCount += 1;
        spr.x = draw.x;
        spr.y = draw.y;
        spr.z = viewZ;
        spr.size = size;
        spr.r = r;
        spr.g = g;
        spr.b = b;
        spr.a = a;
        spr.useTex = useTex;
        spr.u = u;
        spr.v = v;
        spr.sx = screen.x;
        spr.sy = screen.y;
        spr.ok = screen.ok;
        return spr;
    };

    // Key light fixed in world space (upper-right, slightly toward camera)
    // so every globe shares one coherent lighting direction.
    const L = { x: 0.55, y: 0.72, z: 0.42 };
    const lLen = Math.hypot(L.x, L.y, L.z);
    L.x /= lLen;
    L.y /= lLen;
    L.z /= lLen;

    for (let p = 0; p < planets.length; p++) {
        const pl = planets[p];
        const dist = Math.hypot(pl.cx - eye.x, pl.cy - eye.y, pl.cz - eye.z);
        const pxR = Math.max(18, projectedSphereRadiusPx(Math.max(dist, 1.05), PLANET_FOV_Y, height) * pl.radius);
        const fill = pl.fill;
        const bodyA = dark ? 0.9 : 0.92;
        // Unit vector from the globe center toward the eye: used to nudge
        // layered sprites slightly in front of or behind the body so the
        // painter-order z sort keeps the shading stack stable.
        const ex = (eye.x - pl.cx) / dist;
        const ey = (eye.y - pl.cy) / dist;
        const ez = (eye.z - pl.cz) / dist;
        // Atmosphere halo: wide and faint, then a tighter glow.
        addSprite(pl.cx, pl.cy, pl.cz, pxR * 1.32, fill[0], fill[1], fill[2], dark ? 0.05 : 0.07, 0, 0, 0);
        addSprite(pl.cx, pl.cy, pl.cz, pxR * 1.08, fill[0], fill[1], fill[2], 0.14, 0, 0, 0);
        // Rim light: a lit-tinted disc offset toward the light and slightly
        // behind the body. The body covers its center, so only the lit limb
        // shows as a crescent.
        addSprite(
            pl.cx + L.x * pl.radius * 0.16 - ex * pl.radius * 0.05,
            pl.cy + L.y * pl.radius * 0.16 - ey * pl.radius * 0.05,
            pl.cz + L.z * pl.radius * 0.16 - ez * pl.radius * 0.05,
            pxR * 1.04,
            Math.min(1, fill[0] * 0.6 + 0.5),
            Math.min(1, fill[1] * 0.6 + 0.55),
            Math.min(1, fill[2] * 0.6 + 0.6),
            dark ? 0.4 : 0.34,
            0,
            0,
            0
        );
        addSprite(
            pl.cx,
            pl.cy,
            pl.cz,
            pxR,
            fill[0] * 0.35 + (dark ? 0.04 : 0.55),
            fill[1] * 0.4 + (dark ? 0.08 : 0.62),
            fill[2] * 0.5 + (dark ? 0.14 : 0.7),
            bodyA,
            0,
            0,
            0
        );
        // Terminator: a dark disc offset away from the light and slightly in
        // front of the body, so the night side reads as a shadowed crescent.
        const shade = dark ? 0.34 : 0.24;
        addSprite(
            pl.cx - L.x * pl.radius * 0.34 + ex * pl.radius * 0.05,
            pl.cy - L.y * pl.radius * 0.34 + ey * pl.radius * 0.05,
            pl.cz - L.z * pl.radius * 0.34 + ez * pl.radius * 0.05,
            pxR * 0.96,
            fill[0] * 0.12,
            fill[1] * 0.12,
            fill[2] * 0.16 + (dark ? 0.02 : 0.04),
            shade,
            0,
            0,
            0
        );
        // Specular glint on the lit limb.
        addSprite(
            pl.cx + L.x * pl.radius * 0.44 + ex * pl.radius * 0.08,
            pl.cy + L.y * pl.radius * 0.44 + ey * pl.radius * 0.08,
            pl.cz + L.z * pl.radius * 0.44 + ez * pl.radius * 0.08,
            pxR * 0.16,
            1,
            1,
            1,
            dark ? 0.5 : 0.42,
            0,
            0,
            0
        );
    }

    addSprite(0, 0, 0, 22, dark ? 0.95 : 0.9, dark ? 0.78 : 0.62, dark ? 0.28 : 0.16, 0.22, 0, 0, 0);

    const projected = new Array(srcCount);
    const pick = [];
    for (let i = 0; i < srcCount; i++) {
        const w = worldScratch[i];
        const o = i * NODE_STRIDE;
        const k = kindOf(i, kindByIndex, idByIndex);
        const pl = w.planet >= 0 ? planets[w.planet] : null;
        let facing = 1;
        if (pl && k !== PLANET_KIND_ME && i !== pl.ifaceIndex) {
            facing = sphereFacingAt(w.nx, w.ny, w.nz, eye, pl.cx, pl.cy, pl.cz, pl.radius);
        }
        const viewZ = Math.hypot(w.x - eye.x, w.y - eye.y, w.z - eye.z);
        const persp = Math.max(0.4, Math.min(2.2, 3.2 / Math.max(viewZ, 0.25)));
        let size = Math.max(7, (srcNodes[o + 2] || 18) * persp);
        if (k === PLANET_KIND_ME) size = Math.max(size, 20);
        if (isPlanetInterfaceKind(k)) size = Math.max(size, 16);
        else if (pl) {
            const crowd = Math.max(1, memberCounts[w.planet] - (assigned.fallback ? 0 : 1));
            if (crowd > 12) size *= Math.max(0.5, Math.sqrt(12 / crowd));
        }
        const front = facing > 0;
        const a = front ? srcNodes[o + 6] || 1 : Math.max(0.1, (srcNodes[o + 6] || 1) * 0.2);
        const spr = addSprite(
            w.x,
            w.y,
            w.z,
            front ? size : size * 0.55,
            srcNodes[o + 3],
            srcNodes[o + 4],
            srcNodes[o + 5],
            a,
            front ? srcNodes[o + 7] : 0,
            srcNodes[o + 8],
            srcNodes[o + 9]
        );
        const rec = {
            sx: spr ? spr.sx : 0,
            sy: spr ? spr.sy : 0,
            size,
            facing,
            front: front && (!spr || spr.ok),
            kind: k,
        };
        projected[i] = rec;
        const id = idByIndex[i];
        if (rec.front && id) {
            pick.push({ id: String(id), sx: rec.sx, sy: rec.sy, size: rec.size });
        }
    }

    const drawnSprites = spriteScratch.slice(0, spriteCount);
    drawnSprites.sort((a, b) => b.z - a.z);
    const nodeNeed = spriteCount * NODE_STRIDE;
    if (nodeScratch.length < nodeNeed) {
        nodeScratch = new Float32Array(nodeNeed);
    }
    for (let s = 0; s < spriteCount; s++) {
        const d = s * NODE_STRIDE;
        const n = drawnSprites[s];
        nodeScratch[d] = n.x;
        nodeScratch[d + 1] = n.y;
        nodeScratch[d + 2] = n.size;
        nodeScratch[d + 3] = n.r;
        nodeScratch[d + 4] = n.g;
        nodeScratch[d + 5] = n.b;
        nodeScratch[d + 6] = n.a;
        nodeScratch[d + 7] = n.useTex;
        nodeScratch[d + 8] = n.u;
        nodeScratch[d + 9] = n.v;
    }

    const denseGrid = srcCount < 90 && planetCount < 6 && orbit.dist < 8.5;
    const grid = denseGrid ? buildGlobeGrid(12, 5, 12) : buildGlobeGrid(8, 3, 8);
    const edgeNeed = (planets.length * (grid.length + 8) + srcEdgeCount + PLANET_RING_SEGS + planetCount) * EDGE_STRIDE;
    if (edgeScratch.length < edgeNeed) {
        edgeScratch = new Float32Array(Math.max(edgeNeed, 64));
    }
    let w = 0;
    const maxSeg = 1.5 * Math.hypot(width, height);
    const writeWorldSeg = (x1, y1, z1, x2, y2, z2, r, g, b, a, requireFront, cx, cy, cz, radius) => {
        if (requireFront) {
            const n1x = radius > 1e-6 ? (x1 - cx) / radius : x1;
            const n1y = radius > 1e-6 ? (y1 - cy) / radius : y1;
            const n1z = radius > 1e-6 ? (z1 - cz) / radius : z1;
            const n2x = radius > 1e-6 ? (x2 - cx) / radius : x2;
            const n2y = radius > 1e-6 ? (y2 - cy) / radius : y2;
            const n2z = radius > 1e-6 ? (z2 - cz) / radius : z2;
            const f1 = sphereFacingAt(n1x, n1y, n1z, eye, cx, cy, cz, radius);
            const f2 = sphereFacingAt(n2x, n2y, n2z, eye, cx, cy, cz, radius);
            if (f1 <= 0 || f2 <= 0) return;
        }
        transformPoint(viewProj, x1, y1, z1, clipA);
        transformPoint(viewProj, x2, y2, z2, clipB);
        const clipped = clipLineToPositiveW(clipA, clipB);
        if (!clipped) return;
        const s1 = clipToScreen(clipped.x1, clipped.y1, clipped.w1, width, height);
        const s2 = clipToScreen(clipped.x2, clipped.y2, clipped.w2, width, height);
        if (!s1.ok || !s2.ok) return;
        if (!Number.isFinite(s1.x) || !Number.isFinite(s1.y) || !Number.isFinite(s2.x) || !Number.isFinite(s2.y)) {
            return;
        }
        if (Math.hypot(s1.x - s2.x, s1.y - s2.y) > maxSeg) return;
        const d1 = screenToDrawWorld(s1.x, s1.y, width, height);
        const d2 = screenToDrawWorld(s2.x, s2.y, width, height);
        const o = w * EDGE_STRIDE;
        edgeScratch[o] = d1.x;
        edgeScratch[o + 1] = d1.y;
        edgeScratch[o + 2] = d2.x;
        edgeScratch[o + 3] = d2.y;
        edgeScratch[o + 4] = r;
        edgeScratch[o + 5] = g;
        edgeScratch[o + 6] = b;
        edgeScratch[o + 7] = a;
        w += 1;
    };

    const ringR = hub;
    const ringCol = dark ? [0.28, 0.4, 0.55, 0.22] : [0.45, 0.55, 0.7, 0.28];
    let prevRing = null;
    for (let s = 0; s <= PLANET_RING_SEGS; s++) {
        const ang = (s / PLANET_RING_SEGS) * Math.PI * 2;
        const pt = { x: ringR * Math.cos(ang), y: 0, z: ringR * Math.sin(ang) };
        if (prevRing) {
            writeWorldSeg(
                prevRing.x,
                prevRing.y,
                prevRing.z,
                pt.x,
                pt.y,
                pt.z,
                ringCol[0],
                ringCol[1],
                ringCol[2],
                ringCol[3],
                false,
                0,
                0,
                0,
                1
            );
        }
        prevRing = pt;
    }

    for (let p = 0; p < planets.length; p++) {
        const pl = planets[p];
        const gc = [pl.fill[0] * 0.7 + 0.15, pl.fill[1] * 0.7 + 0.18, pl.fill[2] * 0.75 + 0.22, dark ? 0.42 : 0.48];
        for (let i = 0; i < grid.length; i++) {
            const ln = grid[i];
            // Lambert-ish shading: segments on the lit hemisphere glow a bit
            // brighter, the night side fades out.
            const lit = Math.max(
                0,
                (ln.x1 + ln.x2) * 0.5 * L.x + (ln.y1 + ln.y2) * 0.5 * L.y + (ln.z1 + ln.z2) * 0.5 * L.z
            );
            writeWorldSeg(
                pl.cx + ln.x1 * pl.radius,
                pl.cy + ln.y1 * pl.radius,
                pl.cz + ln.z1 * pl.radius,
                pl.cx + ln.x2 * pl.radius,
                pl.cy + ln.y2 * pl.radius,
                pl.cz + ln.z2 * pl.radius,
                gc[0],
                gc[1],
                gc[2],
                gc[3] * (0.45 + 0.55 * lit),
                true,
                pl.cx,
                pl.cy,
                pl.cz,
                pl.radius
            );
        }
        writeWorldSeg(
            0,
            0,
            0,
            pl.cx,
            pl.cy,
            pl.cz,
            pl.fill[0],
            pl.fill[1],
            pl.fill[2],
            dark ? 0.38 : 0.42,
            false,
            0,
            0,
            0,
            1
        );
    }

    const EDGE_MATCH = 0.75;
    const nodeIndex = srcEdgeCount > 0 ? buildNodePosIndex(srcNodes, srcCount) : null;
    for (let i = 0; i < srcEdgeCount; i++) {
        const o = i * EDGE_STRIDE;
        const x1 = srcEdges[o];
        const y1 = srcEdges[o + 1];
        const x2 = srcEdges[o + 2];
        const y2 = srcEdges[o + 3];
        const ia = nearestNodeAt(nodeIndex, x1, y1, srcNodes, EDGE_MATCH);
        const ib = nearestNodeAt(nodeIndex, x2, y2, srcNodes, EDGE_MATCH);
        if (ia < 0 || ib < 0 || ia === ib) continue;
        const wa = worldScratch[ia];
        const wb = worldScratch[ib];
        if (!wa || !wb) continue;
        if (wa.planet !== wb.planet || wa.planet < 0) continue;
        const pa = projected[ia];
        const pb = projected[ib];
        if (pa && pb && pa.facing <= 0 && pb.facing <= 0) continue;
        writeWorldSeg(
            wa.x,
            wa.y,
            wa.z,
            wb.x,
            wb.y,
            wb.z,
            srcEdges[o + 4],
            srcEdges[o + 5],
            srcEdges[o + 6],
            srcEdges[o + 7] || 0.45,
            false,
            0,
            0,
            0,
            1
        );
    }

    const layoutScale = planets[0] ? planets[0].layoutScale : LAYOUT_SCALE_FLOOR;
    return {
        nodes: nodeScratch.subarray(0, Math.max(nodeNeed, 0)),
        edges: edgeScratch.subarray(0, w * EDGE_STRIDE),
        pick,
        projected,
        planets,
        layoutScale,
        homeById: assigned.homeById,
        orbit,
        camera: { x: 0, y: 0, zoom: 1 },
    };
}

export function pickPlanetNode(pick, cssX, cssY, pad = 10) {
    if (!Array.isArray(pick) || !pick.length) return null;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < pick.length; i++) {
        const n = pick[i];
        const d = Math.hypot((n.sx || 0) - cssX, (n.sy || 0) - cssY);
        const hit = Math.max(n.size || 10, pad);
        if (d <= hit && d < bestD) {
            bestD = d;
            best = n.id;
        }
    }
    return best;
}
