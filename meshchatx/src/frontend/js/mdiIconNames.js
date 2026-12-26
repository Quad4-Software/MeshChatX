// SPDX-License-Identifier: 0BSD AND MIT

import { MDI_SHELL_PATHS } from "./mdiShellIcons.js";

export const DEFAULT_RRC_HUB_ICON = "forum-outline";

const MDI_KEY_ALIASES = {
    mdiRoute: "mdiRoutes",
    mdiEmailSendOutline: "mdiSendOutline",
};

const MATERIAL_SYMBOL_ALIASES = {
    "bug-report": "bug-outline",
    "smart-toy": "robot-outline",
    "robot-2": "robot-outline",
    "emoji-objects": "lightbulb-on",
};

let cachedIconNames = null;
let catalog = null;
let catalogPromise = null;
const catalogListeners = new Set();

function pathTable() {
    return catalog || MDI_SHELL_PATHS;
}

function iconNamesFromModule(mdi) {
    return Object.keys(mdi).map((mdiIcon) =>
        mdiIcon
            .replace(/^mdi/, "")
            .replace(/([a-z])([A-Z])/g, "$1-$2")
            .toLowerCase()
    );
}

function notifyCatalogListeners() {
    for (const listener of catalogListeners) {
        listener();
    }
}

function requestCatalogLoad() {
    if (catalog || catalogPromise) {
        return;
    }
    void loadMdiCatalog().catch(() => {});
}

export function isMdiCatalogLoaded() {
    return catalog != null;
}

export function subscribeMdiCatalog(listener) {
    catalogListeners.add(listener);
    return () => {
        catalogListeners.delete(listener);
    };
}

export async function loadMdiCatalog() {
    if (catalog) {
        return catalog;
    }
    if (!catalogPromise) {
        catalogPromise = import("@mdi/js")
            .then((mdi) => {
                catalog = mdi;
                cachedIconNames = iconNamesFromModule(mdi);
                notifyCatalogListeners();
                return catalog;
            })
            .catch((error) => {
                catalogPromise = null;
                throw error;
            });
    }
    return catalogPromise;
}

function isKebabCaseIconName(name) {
    if (!name || name.length > 64) {
        return false;
    }
    if (name.startsWith("-") || name.endsWith("-") || name.includes("--")) {
        return false;
    }
    for (let i = 0; i < name.length; i++) {
        const c = name.charCodeAt(i);
        if (c === 45) {
            continue;
        }
        if ((c >= 48 && c <= 57) || (c >= 97 && c <= 122)) {
            continue;
        }
        return false;
    }
    return true;
}

function shellHasKebabName(name) {
    const key = kebabToMdiKey(name);
    const aliasKey = MDI_KEY_ALIASES[key] || key;
    return Boolean(MDI_SHELL_PATHS[aliasKey]);
}

export function buildMdiIconNames() {
    if (cachedIconNames) {
        return cachedIconNames;
    }
    if (!catalog) {
        requestCatalogLoad();
        return iconNamesFromModule(MDI_SHELL_PATHS);
    }
    cachedIconNames = iconNamesFromModule(catalog);
    return cachedIconNames;
}

export function isValidMdiIconName(name) {
    if (typeof name !== "string" || !name) {
        return false;
    }
    const trimmed = name.trim().toLowerCase();
    if (!isKebabCaseIconName(trimmed)) {
        return false;
    }
    if (catalog) {
        return buildMdiIconNames().includes(trimmed);
    }
    if (shellHasKebabName(trimmed)) {
        return true;
    }
    requestCatalogLoad();
    return false;
}

export function normalizeMdiIconName(name) {
    if (name == null || (typeof name === "string" && !name.trim())) {
        return null;
    }
    const trimmed = String(name).trim().toLowerCase();
    if (!isKebabCaseIconName(trimmed)) {
        return null;
    }
    if (catalog) {
        return isValidMdiIconName(trimmed) ? trimmed : null;
    }
    return trimmed;
}

function splitIconParts(name) {
    return name.split(/[-_]/).filter((word) => word.length > 0);
}

function kebabToMdiKey(kebab) {
    return (
        "mdi" +
        splitIconParts(kebab)
            .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
            .join("")
    );
}

export function normalizeIconNameForLookup(name) {
    if (!name || typeof name !== "string") {
        return "";
    }
    return name.trim().toLowerCase().replace(/_/g, "-");
}

export function resolveMdiKebabIconName(iconName) {
    const normalized = normalizeIconNameForLookup(iconName);
    if (!normalized) {
        return null;
    }
    if (isValidMdiIconName(normalized)) {
        return normalized;
    }
    if (MATERIAL_SYMBOL_ALIASES[normalized]) {
        return MATERIAL_SYMBOL_ALIASES[normalized];
    }
    const withoutNumericSuffix = normalized.replace(/-\d+$/, "");
    if (withoutNumericSuffix !== normalized && isValidMdiIconName(withoutNumericSuffix)) {
        return withoutNumericSuffix;
    }
    return null;
}

function lookupIconPath(key) {
    const paths = pathTable();
    return paths[key] || "";
}

export function resolveMdiIconKey(iconName) {
    if (!iconName) {
        return "mdiAccountOutline";
    }
    if (iconName.startsWith("mdi") && /[A-Z]/.test(iconName)) {
        const aliasKey = MDI_KEY_ALIASES[iconName] || iconName;
        if (lookupIconPath(aliasKey)) {
            return aliasKey;
        }
        if (!catalog) {
            requestCatalogLoad();
            return aliasKey;
        }
        return "mdiAccountOutline";
    }
    const resolvedKebab = resolveMdiKebabIconName(iconName);
    const lookupName = resolvedKebab || normalizeIconNameForLookup(iconName);
    const mdiKey = kebabToMdiKey(lookupName);
    const aliasKey = MDI_KEY_ALIASES[mdiKey] || mdiKey;
    if (lookupIconPath(aliasKey)) {
        return aliasKey;
    }
    if (!catalog) {
        requestCatalogLoad();
        return aliasKey;
    }
    return "mdiAccountOutline";
}

export function getMdiIconPath(iconName) {
    const key = resolveMdiIconKey(iconName);
    const paths = pathTable();
    return paths[key] || paths.mdiHelpCircleOutline || paths.mdiProgressQuestion || "";
}

export function getMdiPath(iconName) {
    if (!iconName) return null;
    const path = getMdiIconPath(iconName);
    return path || null;
}
