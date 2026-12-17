// SPDX-License-Identifier: 0BSD

function looksLikeGeoJsonText(text) {
    try {
        const obj = JSON.parse(String(text || ""));
        if (!obj || typeof obj !== "object") {
            return false;
        }
        const t = obj.type;
        return (
            t === "FeatureCollection" ||
            t === "Feature" ||
            t === "Point" ||
            t === "MultiPoint" ||
            t === "LineString" ||
            t === "MultiLineString" ||
            t === "Polygon" ||
            t === "MultiPolygon" ||
            t === "GeometryCollection"
        );
    } catch {
        return false;
    }
}

function readFileText(file) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result || ""));
        r.onerror = () => reject(new Error("read failed"));
        r.readAsText(file);
    });
}

function readFileArrayBuffer(file) {
    return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(/** @type {ArrayBuffer} */ (r.result));
        r.onerror = () => reject(new Error("read failed"));
        r.readAsArrayBuffer(file);
    });
}

function downloadBlobFile(filename, blob, mime) {
    const b = new Blob([blob], { type: mime });
    const url = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function downloadTextFile(filename, text, mime) {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

export { looksLikeGeoJsonText, readFileText, readFileArrayBuffer, downloadBlobFile, downloadTextFile };
