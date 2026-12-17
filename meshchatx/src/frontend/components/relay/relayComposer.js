// SPDX-License-Identifier: 0BSD

function encodeRoom(room) {
    return encodeURIComponent(room);
}

function composerByteLength(text) {
    return new TextEncoder().encode(text || "").length;
}

export { encodeRoom, composerByteLength };
