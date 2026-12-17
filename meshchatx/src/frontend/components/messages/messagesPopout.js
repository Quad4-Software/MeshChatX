// SPDX-License-Identifier: 0BSD

function getHashPopoutValue() {
    const hash = window.location.hash || "";
    const match = hash.match(/popout=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : null;
}

export { getHashPopoutValue };
