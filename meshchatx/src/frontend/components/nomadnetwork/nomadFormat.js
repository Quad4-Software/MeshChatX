// SPDX-License-Identifier: 0BSD

import Utils from "../../js/Utils";

function formatDestinationHash(destinationHash) {
    return Utils.formatDestinationHash(destinationHash);
}

function getNomadImageCacheKey(destinationHash, filePath) {
    return `${destinationHash || ""}:${filePath || ""}`;
}

function formatBytesPerSecond(bytesPerSecond) {
    return Utils.formatBytesPerSecond(bytesPerSecond);
}

function downloadPercent(item) {
    return Math.max(0, Math.min(100, Math.round((Number(item?.progress) || 0) * 100)));
}

export { formatDestinationHash, getNomadImageCacheKey, formatBytesPerSecond, downloadPercent };
