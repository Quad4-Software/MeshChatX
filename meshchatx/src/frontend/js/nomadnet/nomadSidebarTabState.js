// SPDX-License-Identifier: 0BSD

let lastSidebarTab = "favourites";

export function _resetNomadSidebarTabForTests() {
    lastSidebarTab = "favourites";
}

export function getNomadSidebarTab() {
    return lastSidebarTab;
}

export function setNomadSidebarTab(tab) {
    lastSidebarTab = tab;
}
