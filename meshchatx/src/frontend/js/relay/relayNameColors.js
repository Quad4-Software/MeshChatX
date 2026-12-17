// SPDX-License-Identifier: 0BSD

const NAME_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#8b5cf6", "#ec4899"];
function colorForHash(hash) {
    if (!hash) {
        return "inherit";
    }
    let sum = 0;
    for (let i = 0; i < hash.length; i++) {
        sum = (sum + hash.charCodeAt(i)) % NAME_COLORS.length;
    }
    return NAME_COLORS[sum];
}
function memberInitial(name) {
    const ch = String(name || "")
        .trim()
        .match(/[a-zA-Z0-9]/);
    return ch ? ch[0].toUpperCase() : "?";
}

export { NAME_COLORS, colorForHash, memberInitial };
