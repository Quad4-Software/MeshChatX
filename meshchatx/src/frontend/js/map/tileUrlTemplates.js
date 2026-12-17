/* SPDX-License-Identifier: 0BSD */

export function parseZxyFromTileUrl(url) {
    if (typeof url !== "string") return null;
    const m = url.match(/\/(\d+)\/(\d+)\/(\d+)\.(?:png|jpg|jpeg|webp)(\?|$)/i);
    if (!m) return null;
    return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
}

export function expandRasterTileUrlTemplates(template, z, x, y) {
    const out = [];
    if (typeof template !== "string") return out;
    if (!template.includes("{z}") || !template.includes("{x}") || !template.includes("{y}")) return out;
    const zs = String(z);
    const xs = String(x);
    const ys = String(y);
    if (template.includes("{r}")) {
        const a = template.replaceAll("{z}", zs).replaceAll("{x}", xs).replaceAll("{y}", ys).replaceAll("{r}", "");
        out.push(a);
        const b = template.replaceAll("{z}", zs).replaceAll("{x}", xs).replaceAll("{y}", ys).replaceAll("{r}", "@2x");
        if (!out.includes(b)) out.push(b);
    } else {
        out.push(template.replaceAll("{z}", zs).replaceAll("{x}", xs).replaceAll("{y}", ys));
    }
    return out;
}

export function isDefaultOnlineUrl(url) {
    if (!url) return false;
    const onlinePatterns = [
        "openstreetmap.org",
        "openfreemap.org",
        "cartocdn.com",
        "s3.quad4.io",
        "geocoder.quad4.io",
        "thunderforest.com",
        "stamen.com",
        "google.com",
        "mapbox.com",
        "arcgisonline.com",
        "wmflabs.org",
        "maptiler.com",
    ];
    const lowerUrl = url.toLowerCase();
    return onlinePatterns.some((pattern) => lowerUrl.includes(pattern));
}

export function isTileJsonUrl(url) {
    if (typeof url !== "string") {
        return false;
    }
    const path = url.split(/[?#]/, 1)[0].toLowerCase();
    return path.endsWith(".json");
}

export function tileProviderLabel(providerId) {
    const labels = {
        openfreemap: "OpenFreeMap",
        osm: "OSM",
        "carto-dark": "Carto Dark",
        "carto-voyager": "Carto Voyager",
        "carto-light": "Carto Light",
    };
    return labels[providerId] || providerId;
}

export function latToTile(lat, zoom) {
    const n = 2 ** zoom;
    const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
    let y = Math.floor(
        ((1 - Math.log(Math.tan((clamped * Math.PI) / 180) + 1 / Math.cos((clamped * Math.PI) / 180)) / Math.PI) / 2) *
            n
    );
    return Math.max(0, Math.min(n - 1, y));
}

export function lonToTileMin(lon, zoom) {
    const n = 2 ** zoom;
    let x = Math.floor(((lon + 180) / 360) * n);
    x = ((x % n) + n) % n;
    return x;
}

export function lonToTileMax(lon, zoom) {
    const n = 2 ** zoom;
    let x = Math.floor(((lon + 180 - 1e-9) / 360) * n);
    return Math.max(0, Math.min(n - 1, x));
}
