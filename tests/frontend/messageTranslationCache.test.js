import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    cacheKey,
    contentFingerprint,
    getCachedTranslation,
    putCachedTranslation,
    resetMessageTranslationCacheDbHandle,
    __setMessageTranslationCacheCapForTests,
    MESSAGE_TRANSLATION_CACHE_CAP,
} from "@/js/translation/messageTranslationCache.js";

function mockIndexedDb() {
    const stores = new Map();
    const fakeDb = {
        objectStoreNames: {
            contains: (name) => name === "translations",
        },
        transaction(storeNames, mode) {
            const storeName = Array.isArray(storeNames) ? storeNames[0] : storeNames;
            if (!stores.has(storeName)) {
                stores.set(storeName, new Map());
            }
            const data = stores.get(storeName);
            const store = {
                get(key) {
                    const req = {};
                    queueMicrotask(() => {
                        req.result = data.get(key);
                        req.onsuccess?.();
                    });
                    return req;
                },
                put(value, key) {
                    data.set(key, value);
                    const req = {};
                    queueMicrotask(() => req.onsuccess?.());
                    return req;
                },
                delete(key) {
                    data.delete(key);
                    const req = {};
                    queueMicrotask(() => req.onsuccess?.());
                    return req;
                },
                count() {
                    const req = {};
                    queueMicrotask(() => {
                        req.result = data.size;
                        req.onsuccess?.();
                    });
                    return req;
                },
                getAllKeys() {
                    const req = {};
                    queueMicrotask(() => {
                        req.result = Array.from(data.keys());
                        req.onsuccess?.();
                    });
                    return req;
                },
                openCursor() {
                    const entries = Array.from(data.entries());
                    let idx = 0;
                    const req = {};
                    req.onsuccess = () => {
                        if (idx >= entries.length) {
                            req.result = null;
                            return;
                        }
                        const [key, value] = entries[idx++];
                        req.result = {
                            key,
                            value,
                            continue() {
                                queueMicrotask(() => req.onsuccess?.());
                            },
                        };
                    };
                    queueMicrotask(() => req.onsuccess?.());
                    return req;
                },
            };
            const tx = {
                objectStore: () => store,
                oncomplete: null,
                onerror: null,
            };
            queueMicrotask(() => tx.oncomplete?.());
            return tx;
        },
    };
    return {
        open() {
            const req = {
                result: fakeDb,
                onupgradeneeded: null,
                onsuccess: null,
                onerror: null,
            };
            queueMicrotask(() => {
                req.onupgradeneeded?.({ target: req });
                req.onsuccess?.({ target: req });
            });
            return req;
        },
    };
}

describe("messageTranslationCache", () => {
    const savedCap = MESSAGE_TRANSLATION_CACHE_CAP;

    beforeEach(() => {
        resetMessageTranslationCacheDbHandle();
        __setMessageTranslationCacheCapForTests(2000);
        vi.stubGlobal("indexedDB", mockIndexedDb());
    });

    afterEach(() => {
        resetMessageTranslationCacheDbHandle();
        __setMessageTranslationCacheCapForTests(savedCap);
        vi.unstubAllGlobals();
    });

    it("put then get returns the text", async () => {
        const fp = contentFingerprint("hello world");
        await putCachedTranslation({
            scope: "id|peer",
            messageHash: "abc123",
            pair: "ende",
            contentFp: fp,
            translatedText: "hallo welt",
            targetLang: "de",
            resolvedSourceLang: "en",
        });
        const hit = await getCachedTranslation({
            scope: "id|peer",
            messageHash: "abc123",
            pair: "ende",
            contentFp: fp,
        });
        expect(hit).toEqual({
            translatedText: "hallo welt",
            targetLang: "de",
            resolvedSourceLang: "en",
        });
    });

    it("different content fingerprint misses", async () => {
        const fp = contentFingerprint("original");
        await putCachedTranslation({
            scope: "id|peer",
            messageHash: "abc123",
            pair: "ende",
            contentFp: fp,
            translatedText: "übersetzt",
            targetLang: "de",
            resolvedSourceLang: "en",
        });
        const miss = await getCachedTranslation({
            scope: "id|peer",
            messageHash: "abc123",
            pair: "ende",
            contentFp: contentFingerprint("edited"),
        });
        expect(miss).toBeNull();
    });

    it("different scope misses", async () => {
        const fp = contentFingerprint("text");
        await putCachedTranslation({
            scope: "scope-a",
            messageHash: "abc123",
            pair: "ende",
            contentFp: fp,
            translatedText: "x",
            targetLang: "de",
            resolvedSourceLang: "en",
        });
        const miss = await getCachedTranslation({
            scope: "scope-b",
            messageHash: "abc123",
            pair: "ende",
            contentFp: fp,
        });
        expect(miss).toBeNull();
    });

    it("IndexedDB failure does not throw", async () => {
        resetMessageTranslationCacheDbHandle();
        vi.stubGlobal("indexedDB", undefined);
        await expect(
            putCachedTranslation({
                scope: "s",
                messageHash: "h",
                pair: "ende",
                contentFp: "fp",
                translatedText: "t",
                targetLang: "de",
                resolvedSourceLang: "en",
            })
        ).resolves.toBeUndefined();
        await expect(
            getCachedTranslation({
                scope: "s",
                messageHash: "h",
                pair: "ende",
                contentFp: "fp",
            })
        ).resolves.toBeNull();
    });

    it("evicts oldest records when over cap", async () => {
        __setMessageTranslationCacheCapForTests(3);
        const base = { scope: "cap", pair: "ende", targetLang: "de", resolvedSourceLang: "en" };
        for (let i = 0; i < 4; i++) {
            const text = `msg-${i}`;
            await putCachedTranslation({
                ...base,
                messageHash: `hash-${i}`,
                contentFp: contentFingerprint(text),
                translatedText: `tr-${i}`,
            });
            await new Promise((r) => setTimeout(r, 2));
        }
        const oldest = await getCachedTranslation({
            scope: "cap",
            messageHash: "hash-0",
            pair: "ende",
            contentFp: contentFingerprint("msg-0"),
        });
        expect(oldest).toBeNull();
        const newest = await getCachedTranslation({
            scope: "cap",
            messageHash: "hash-3",
            pair: "ende",
            contentFp: contentFingerprint("msg-3"),
        });
        expect(newest?.translatedText).toBe("tr-3");
    });

    it("cacheKey normalizes hash and pair", () => {
        expect(cacheKey("scope", "ABCD", "ENDE")).toBe("scope|abcd|ende");
    });
});
