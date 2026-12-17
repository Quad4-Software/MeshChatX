/* SPDX-License-Identifier: 0BSD */

function _hexEqual(a, b) {
    return (a || "").toLowerCase() === (b || "").toLowerCase();
}

function _hexToRgb(hex) {
    const s = String(hex ?? "")
        .trim()
        .replace(/^#/, "");
    if (s.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(s)) {
        return null;
    }
    return {
        r: parseInt(s.slice(0, 2), 16),
        g: parseInt(s.slice(2, 4), 16),
        b: parseInt(s.slice(4, 6), 16),
    };
}

function _hexRelativeLuminance(hex) {
    const rgb = _hexToRgb(hex);
    if (!rgb) {
        return null;
    }
    const toLinear = (c) => {
        const x = c / 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    };
    const R = toLinear(rgb.r);
    const G = toLinear(rgb.g);
    const B = toLinear(rgb.b);
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function pickTextColorForBubbleBackground(hex) {
    const lum = _hexRelativeLuminance(hex);
    if (lum == null) {
        return "#111827";
    }
    return lum > 0.45 ? "#111827" : "#ffffff";
}

function waitingBubbleBorderForHex(hex) {
    const lum = _hexRelativeLuminance(hex);
    if (lum == null) {
        return "1px solid rgba(15, 23, 42, 0.12)";
    }
    return lum > 0.45 ? "1px solid rgba(15, 23, 42, 0.12)" : "1px solid rgba(255, 255, 255, 0.14)";
}

export { _hexEqual, _hexToRgb, _hexRelativeLuminance, pickTextColorForBubbleBackground, waitingBubbleBorderForHex };
