import TileJSON from "ol/source/TileJSON";

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const TILE_FETCH_TIMEOUT_MS = 8000;
export const TILE_FETCH_RETRIES = 2;
export const TILE_FETCH_RETRY_BASE_DELAY_MS = 450;

export const NOMINATIM_FETCH_TIMEOUT_MS = 16000;
export const NOMINATIM_FETCH_RETRIES = 1;
export const NOMINATIM_FETCH_RETRY_BASE_DELAY_MS = 500;

export const DEFAULT_GEOCODER_BASE_URL = "https://geocoder.quad4.io";
export const LEGACY_NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org";

export function normalizeHttpBaseUrl(url) {
    if (!url || typeof url !== "string") return "";
    return url.endsWith("/") ? url.slice(0, -1) : url;
}

export function effectiveGeocoderBase(url) {
    let base = normalizeHttpBaseUrl(typeof url === "string" ? url.trim() : "");
    if (base && !base.includes("://")) {
        base = `https://${base.replace(/^\/+/, "")}`;
    }
    if (!base || base === LEGACY_NOMINATIM_BASE_URL) {
        return DEFAULT_GEOCODER_BASE_URL;
    }
    return base;
}

function geocoderSearchOptions(limitOrOptions) {
    if (typeof limitOrOptions === "number") {
        return { limit: limitOrOptions };
    }
    return limitOrOptions && typeof limitOrOptions === "object" ? limitOrOptions : {};
}

export function buildGeocoderSearchUrl(geocoderBaseUrl, searchQuery, limitOrOptions = 10) {
    const base = effectiveGeocoderBase(geocoderBaseUrl);
    const options = geocoderSearchOptions(limitOrOptions);
    const params = new URLSearchParams();
    params.set("q", String(searchQuery ?? ""));
    const limit = Number(options.limit);
    params.set("limit", String(Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 10));
    const lat = Number(options.lat);
    const lon = Number(options.lon);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
        params.set("lat", String(lat));
        params.set("lon", String(lon));
    }
    const zoom = Number(options.zoom);
    if (Number.isFinite(zoom)) {
        params.set("zoom", String(Math.round(zoom)));
    }
    return `${base}/api?${params.toString()}`;
}

export function buildGeocoderReverseUrl(geocoderBaseUrl, lat, lon, limit = 1) {
    const base = effectiveGeocoderBase(geocoderBaseUrl);
    const params = new URLSearchParams();
    params.set("lat", String(lat));
    params.set("lon", String(lon));
    const n = Number(limit);
    params.set("limit", String(Number.isFinite(n) && n > 0 ? Math.floor(n) : 1));
    return `${base}/reverse?${params.toString()}`;
}

export function geocoderFeatureLabel(properties) {
    const props = properties || {};
    const streetLine = [props.housenumber, props.street].filter(Boolean).join(" ").trim();
    const parts = [];
    if (props.name) {
        parts.push(props.name);
    }
    if (streetLine && streetLine !== props.name) {
        parts.push(streetLine);
    }
    for (const key of ["postcode", "city", "state", "country"]) {
        const value = props[key];
        if (value && !parts.includes(value)) {
            parts.push(value);
        }
    }
    return parts.join(", ");
}

export function parseGeocoderResponse(data) {
    if (data && Array.isArray(data.features)) {
        const out = [];
        for (const feature of data.features) {
            const coords = feature?.geometry?.coordinates;
            if (!Array.isArray(coords) || coords.length < 2) {
                continue;
            }
            const lon = Number(coords[0]);
            const lat = Number(coords[1]);
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
                continue;
            }
            const props = feature.properties || {};
            let boundingbox = null;
            if (Array.isArray(props.extent) && props.extent.length === 4) {
                const [west, north, east, south] = props.extent.map(Number);
                if ([west, north, east, south].every(Number.isFinite)) {
                    boundingbox = [String(south), String(north), String(west), String(east)];
                }
            }
            out.push({
                display_name: geocoderFeatureLabel(props) || `${lat}, ${lon}`,
                lat,
                lon,
                type: props.osm_value || props.type || "",
                boundingbox,
            });
        }
        return out;
    }
    if (!Array.isArray(data)) {
        return [];
    }
    return data
        .map((item) => ({
            display_name: item.display_name,
            lat: parseFloat(item.lat),
            lon: parseFloat(item.lon),
            type: item.type || item.class || "",
            boundingbox: item.boundingbox,
        }))
        .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lon));
}

export function buildNominatimSearchUrl(nominatimApiUrl, searchQuery, limit = 10) {
    return buildGeocoderSearchUrl(nominatimApiUrl, searchQuery, limit);
}

export function lonLatToTileXY(lon, lat, zoom) {
    const z = Math.max(0, Math.floor(Number(zoom) || 0));
    const n = 2 ** z;
    let x = Math.floor(((Number(lon) + 180) / 360) * n);
    x = ((x % n) + n) % n;
    const latClamped = Math.max(-85.05112878, Math.min(85.05112878, Number(lat)));
    const latRad = (latClamped * Math.PI) / 180;
    let y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    y = Math.max(0, Math.min(n - 1, y));
    return { z, x, y, n };
}

export function neighborTileCoords(lon, lat, zoom, ring = 1) {
    const { z, x, y, n } = lonLatToTileXY(lon, lat, zoom);
    const out = [];
    const r = Math.max(0, Math.floor(ring));
    for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
            const xx = (((x + dx) % n) + n) % n;
            const yy = y + dy;
            if (yy < 0 || yy >= n) {
                continue;
            }
            out.push({ z, x: xx, y: yy });
        }
    }
    return out;
}

export function resolveTileJsonTileUrls(doc, docUrl) {
    // TileJSON allows relative tile URL templates. Resolve them against the
    // document URL so OpenLayers fetches the tile host instead of the app origin.
    if (!doc || typeof doc !== "object" || !Array.isArray(doc.tiles)) {
        return doc;
    }
    // OpenLayers ignores scheme:tms. Flip the y template to {-y} (grid max
    // minus y), which is the standard-XYZ equivalent of a TMS row order.
    const isTms = doc.scheme === "tms";
    const tiles = doc.tiles.map((t) => {
        // OpenLayers only expands {z}/{x}/{y}/{-y}/{a-c}. Leaflet style
        // {s} and {r} placeholders would stay literal in request URLs.
        let template = String(t).replaceAll("{s}", "{a-c}").replaceAll("{r}", "");
        if (isTms) {
            template = template.replaceAll("{y}", "{-y}");
        }
        try {
            // URL percent-encodes { } in paths. Restore template placeholders.
            return new URL(template, docUrl).href.replaceAll("%7B", "{").replaceAll("%7D", "}");
        } catch {
            return template;
        }
    });
    return { ...doc, tiles };
}

export class ResolvedTileJSON extends TileJSON {
    constructor(options) {
        const docUrl = options && options.url ? String(options.url) : "";
        super(options);
        this.docUrl_ = docUrl;
    }

    handleTileJSONResponse(doc) {
        super.handleTileJSONResponse(resolveTileJsonTileUrls(doc, this.docUrl_));
    }
}

export function expandTileUrl(template, z, x, y) {
    if (
        typeof template !== "string" ||
        !template.includes("{z}") ||
        !template.includes("{x}") ||
        !template.includes("{y}")
    ) {
        return "";
    }
    return template
        .replaceAll("{z}", String(z))
        .replaceAll("{x}", String(x))
        .replaceAll("{y}", String(y))
        .replaceAll("{r}", "");
}

export async function fetchWithTimeout(resource, init = {}, timeoutMs = TILE_FETCH_TIMEOUT_MS) {
    const controller = new AbortController();
    const parent = init?.signal;
    const onParentAbort = () => controller.abort();
    if (parent) {
        if (parent.aborted) {
            controller.abort();
        } else {
            parent.addEventListener("abort", onParentAbort, { once: true });
        }
    }
    const id = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const rest = { ...(init || {}) };
        delete rest.signal;
        return await fetch(resource, { ...rest, signal: controller.signal });
    } finally {
        clearTimeout(id);
        parent?.removeEventListener?.("abort", onParentAbort);
    }
}

export async function fetchTileBlobWithRetry(url, init = {}, options = {}) {
    const timeoutMs = options.timeoutMs ?? TILE_FETCH_TIMEOUT_MS;
    const retries = options.retries ?? TILE_FETCH_RETRIES;
    const baseDelay = options.retryBaseDelayMs ?? TILE_FETCH_RETRY_BASE_DELAY_MS;
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
        if (init?.signal?.aborted) {
            return { ok: false, error: Object.assign(new Error("Aborted"), { name: "AbortError" }) };
        }
        if (attempt > 0) await delay(baseDelay * attempt);
        try {
            const response = await fetchWithTimeout(url, init, timeoutMs);
            if (!response.ok) {
                return { ok: false, status: response.status, error: new Error(`HTTP ${response.status}`) };
            }
            const blob = await response.blob();
            return { ok: true, blob };
        } catch (e) {
            lastErr = e;
        }
    }
    return { ok: false, error: lastErr };
}

export async function fetchJsonWithRetry(url, init = {}, options = {}) {
    const timeoutMs = options.timeoutMs ?? NOMINATIM_FETCH_TIMEOUT_MS;
    const retries = options.retries ?? NOMINATIM_FETCH_RETRIES;
    const baseDelay = options.retryBaseDelayMs ?? NOMINATIM_FETCH_RETRY_BASE_DELAY_MS;
    let lastErr;
    let skipLeadDelay = false;
    for (let attempt = 0; attempt <= retries; attempt++) {
        if (init?.signal?.aborted) {
            return { ok: false, error: Object.assign(new Error("Aborted"), { name: "AbortError" }) };
        }
        if (attempt > 0 && !skipLeadDelay) await delay(baseDelay * attempt);
        skipLeadDelay = false;
        try {
            const response = await fetchWithTimeout(url, init, timeoutMs);
            if (!response.ok) {
                if (response.status === 503 && attempt < retries) {
                    const retryAfter = Number(response.headers?.get?.("retry-after"));
                    const waitMs = Number.isFinite(retryAfter) && retryAfter >= 0 ? retryAfter * 1000 : baseDelay;
                    await delay(waitMs);
                    skipLeadDelay = true;
                    continue;
                }
                return { ok: false, status: response.status, error: new Error(`HTTP ${response.status}`) };
            }
            return { ok: true, response };
        } catch (e) {
            lastErr = e;
        }
    }
    return { ok: false, error: lastErr };
}
