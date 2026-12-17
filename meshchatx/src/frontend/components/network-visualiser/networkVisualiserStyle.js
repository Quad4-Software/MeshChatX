// SPDX-License-Identifier: 0BSD

export function nodeColor(border, background) {
    return {
        border,
        background,
        highlight: { border, background },
        hover: { border, background },
    };
}

export function pathHopCount(hops) {
    const n = Number(hops);
    return Number.isFinite(n) ? n : null;
}

export function isDirectPathHop(hops) {
    return pathHopCount(hops) === 1;
}

export function directEdgeColor(isDarkMode) {
    return {
        color: isDarkMode ? "#34d399" : "#10b981",
        opacity: 1,
    };
}

export function multiHopEdgeColor(isDarkMode) {
    return {
        color: isDarkMode ? "#60a5fa" : "#3b82f6",
        opacity: 0.5,
    };
}

export function interfaceDisplayLabel(name) {
    if (!name) return "Interface";
    const bracket = name.match(/\[([^\]]+)\]/);
    if (bracket) return bracket[1];
    if (name.length > 28) return `${name.slice(0, 25)}...`;
    return name;
}

export function getNodeLODProps(node, lod) {
    const isDarkMode = document.documentElement.classList.contains("dark");
    const fontColor = isDarkMode ? "#ffffff" : "#000000";
    const blueBorder = "#3b82f6";
    const blueBg = isDarkMode ? "#1e40af" : "#eff6ff";

    if (lod === "low") {
        const isInterface = node.group === "interface";
        const baseColor = isInterface && node.color ? node.color : nodeColor(blueBorder, blueBg);
        return {
            id: node.id,
            shape: "dot",
            size: node.id === "me" ? 15 : 10,
            font: { size: 0 },
            color: baseColor,
        };
    } else if (lod === "medium") {
        const props = {
            id: node.id,
            shape: node._originalShape || "circularImage",
            size: node._originalSize || (node.id === "me" ? 50 : 25),
            font: { size: 0 },
        };
        // Low LOD stamps a generic blue over node.color. Hand back
        // the semantic color stashed at build time.
        const semantic = node._originalColor || node.color;
        if (semantic) props.color = semantic;
        return props;
    } else {
        const props = {
            id: node.id,
            shape: node._originalShape || "circularImage",
            size: node._originalSize || (node.id === "me" ? 50 : 25),
            font: { size: node.id === "me" ? 16 : 11, color: fontColor },
        };
        const semantic = node._originalColor || node.color;
        if (semantic) props.color = semantic;
        return props;
    }
}
