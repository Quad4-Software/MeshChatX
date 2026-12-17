// SPDX-License-Identifier: 0BSD

import Utils from "../../js/Utils";

function formatDestinationHash(hash) {
    return Utils.formatDestinationHash(hash);
}
function formatBytes(bytes) {
    return Utils.formatBytes(bytes || 0);
}
function formatNumber(value) {
    return Utils.formatNumber(value || 0);
}
function formatDateTime(timestamp) {
    return Utils.convertUnixMillisToLocalDateTimeString(timestamp);
}
function formatTimeAgo(datetimeString) {
    return Utils.formatTimeAgo(datetimeString);
}
function formatDuration(seconds) {
    return Utils.formatMinutesSeconds(seconds);
}

export { formatDestinationHash, formatBytes, formatNumber, formatDateTime, formatTimeAgo, formatDuration };
