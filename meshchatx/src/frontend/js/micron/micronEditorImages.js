// SPDX-License-Identifier: 0BSD

export const IMAGE_MIME_EXTENSIONS = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/gif": ".gif",
    "image/bmp": ".bmp",
    "image/x-ms-bmp": ".bmp",
    "image/tiff": ".tiff",
    "image/webp": ".webp",
};
export const IMAGE_ALLOWED_EXTENSIONS = new Set(Object.values(IMAGE_MIME_EXTENSIONS));

export function isSupportedImageFile(file) {
    if (!file) {
        return false;
    }
    if (IMAGE_MIME_EXTENSIONS[String(file.type || "").toLowerCase()]) {
        return true;
    }
    const name = String(file.name || "");
    const dot = name.lastIndexOf(".");
    if (dot < 0) {
        return false;
    }
    return IMAGE_ALLOWED_EXTENSIONS.has(name.slice(dot).toLowerCase());
}

export function imageAltFromName(name) {
    const alt = String(name || "")
        .replace(/\.[^.]+$/, "")
        .replace(/[`[\]]/g, " ")
        .replace(/[_-]+/g, " ")
        .trim();
    return alt || "image";
}

export function openExternalHttpUrl(url) {
    if (!url) {
        return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
}

export function sanitizeImageFileName(file) {
    const mimeExt = IMAGE_MIME_EXTENSIONS[String(file.type || "").toLowerCase()] || ".png";
    let base = String(file.name || "")
        .split(/[\\/]/)
        .pop()
        .trim()
        .replace(/[^A-Za-z0-9._-]+/g, "_")
        .replace(/^[._]+/, "")
        .slice(0, 80);
    const dot = base.lastIndexOf(".");
    const ext = dot >= 0 ? base.slice(dot).toLowerCase() : "";
    if (!IMAGE_ALLOWED_EXTENSIONS.has(ext)) {
        const stem = dot >= 0 ? base.slice(0, dot) : base;
        base = `${stem || "image"}${mimeExt}`;
    }
    return base || `image${mimeExt}`;
}
