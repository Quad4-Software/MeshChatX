// SPDX-License-Identifier: 0BSD
import { isIndexedDbAccessError, openIndexedDb } from "../idbOpen.js";

const DB_NAME = "meshchatx-message-translations";
const DB_VERSION = 1;
const STORE_NAME = "translations";

/** @type {number} */
let translationCacheCap = 2000;

export const MESSAGE_TRANSLATION_CACHE_CAP = 2000;

let dbPromise = null;

/**
 * @param {number} cap
 */
export function __setMessageTranslationCacheCapForTests(cap) {
    translationCacheCap = cap;
}

/** Test helper to reset the open handle between tests. */
export function resetMessageTranslationCacheDbHandle() {
    dbPromise = null;
}

/**
 * Synchronous FNV-1a 32-bit fingerprint of plain text.
 * @param {string} text
 * @returns {string}
 */
export function contentFingerprint(text) {
    const s = String(text ?? "");
    let hash = 2166136261;
    for (let i = 0; i < s.length; i++) {
        hash ^= s.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * @param {string} scope
 * @param {string} messageHash
 * @param {string} pair
 * @returns {string}
 */
export function cacheKey(scope, messageHash, pair) {
    const s = String(scope || "");
    const h = String(messageHash || "").toLowerCase();
    const p = String(pair || "")
        .toLowerCase()
        .slice(0, 4);
    return `${s}|${h}|${p}`;
}

function openDb() {
    if (dbPromise) {
        return dbPromise;
    }
    dbPromise = openIndexedDb(DB_NAME, DB_VERSION, {
        onUpgrade: (db) => {
            if (!db.objectStoreNames.contains(STORE_NAME)) {
                db.createObjectStore(STORE_NAME);
            }
        },
    }).catch((err) => {
        dbPromise = null;
        if (isIndexedDbAccessError(err)) {
            throw err;
        }
        throw err;
    });
    return dbPromise;
}

/**
 * @param {IDBDatabase} db
 * @param {string} key
 * @returns {Promise<object|null>}
 */
function idbGet(db, key) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
    });
}

/**
 * @param {IDBDatabase} db
 * @param {string} key
 * @param {object} value
 * @returns {Promise<void>}
 */
function idbPut(db, key, value) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.objectStore(STORE_NAME).put(value, key);
    });
}

/**
 * @param {IDBDatabase} db
 * @returns {Promise<string[]>}
 */
function idbGetAllKeys(db) {
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const store = tx.objectStore(STORE_NAME);
        if (typeof store.getAllKeys === "function") {
            const req = store.getAllKeys();
            req.onsuccess = () => resolve((req.result || []).map((k) => String(k)));
            req.onerror = () => reject(req.error);
            return;
        }
        const req = store.openCursor();
        /** @type {string[]} */
        const keys = [];
        req.onsuccess = () => {
            const cursor = req.result;
            if (!cursor) {
                resolve(keys);
                return;
            }
            keys.push(String(cursor.key));
            cursor.continue();
        };
        req.onerror = () => reject(req.error);
    });
}

/**
 * @param {IDBDatabase} db
 * @returns {Promise<{ key: string, updatedAt: number }[]>}
 */
async function idbGetAllMeta(db) {
    const keys = await idbGetAllKeys(db);
    const meta = [];
    for (const key of keys) {
        const row = await idbGet(db, key);
        meta.push({
            key,
            updatedAt: row && typeof row.updatedAt === "number" ? row.updatedAt : 0,
        });
    }
    return meta;
}

/**
 * @param {IDBDatabase} db
 * @param {string[]} keys
 * @returns {Promise<void>}
 */
function idbDeleteKeys(db, keys) {
    if (!keys.length) {
        return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        for (const key of keys) {
            store.delete(key);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

/**
 * @param {IDBDatabase} db
 * @param {string} skipKey
 * @returns {Promise<void>}
 */
async function enforceCap(db, skipKey) {
    const cap = translationCacheCap;
    if (!cap || cap < 1) {
        return;
    }
    const meta = await idbGetAllMeta(db);
    if (meta.length <= cap) {
        return;
    }
    meta.sort((a, b) => a.updatedAt - b.updatedAt);
    const excess = meta.length - cap;
    const toDelete = [];
    for (let i = 0; i < excess; i++) {
        const row = meta[i];
        if (row.key !== skipKey) {
            toDelete.push(row.key);
        }
    }
    if (toDelete.length < excess) {
        for (let i = 0; i < meta.length && toDelete.length < excess; i++) {
            const row = meta[i];
            if (row.key !== skipKey && !toDelete.includes(row.key)) {
                toDelete.push(row.key);
            }
        }
    }
    await idbDeleteKeys(db, toDelete.slice(0, excess));
}

/**
 * @param {{ scope: string, messageHash: string, pair: string, contentFp: string }} query
 * @returns {Promise<{ translatedText: string, targetLang: string, resolvedSourceLang: string }|null>}
 */
export async function getCachedTranslation({ scope, messageHash, pair, contentFp }) {
    if (!scope || !messageHash || !pair || !contentFp) {
        return null;
    }
    try {
        const db = await openDb();
        const key = cacheKey(scope, messageHash, pair);
        const row = await idbGet(db, key);
        if (!row || typeof row !== "object") {
            return null;
        }
        if (row.contentFp !== contentFp) {
            return null;
        }
        const translatedText = typeof row.translatedText === "string" ? row.translatedText : "";
        if (!translatedText) {
            return null;
        }
        return {
            translatedText,
            targetLang: typeof row.targetLang === "string" ? row.targetLang : "",
            resolvedSourceLang: typeof row.resolvedSourceLang === "string" ? row.resolvedSourceLang : "",
        };
    } catch {
        return null;
    }
}

/**
 * @param {{ scope: string, messageHash: string, pair: string, contentFp: string, translatedText: string, targetLang: string, resolvedSourceLang: string }} record
 * @returns {Promise<void>}
 */
export async function putCachedTranslation({
    scope,
    messageHash,
    pair,
    contentFp,
    translatedText,
    targetLang,
    resolvedSourceLang,
}) {
    if (!scope || !messageHash || !pair || !contentFp) {
        return;
    }
    const text = typeof translatedText === "string" ? translatedText : "";
    if (!text) {
        return;
    }
    try {
        const db = await openDb();
        const key = cacheKey(scope, messageHash, pair);
        await idbPut(db, key, {
            contentFp,
            translatedText: text,
            targetLang: String(targetLang || ""),
            resolvedSourceLang: String(resolvedSourceLang || ""),
            updatedAt: Date.now(),
        });
        await enforceCap(db, key);
    } catch {
        /* empty */
    }
}
