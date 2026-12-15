// SPDX-License-Identifier: 0BSD

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

/**
 * @param {WebAssembly.Memory} memory
 * @param {number} ptr
 * @param {number} len
 */
function readUtf8(memory, ptr, len) {
    const view = new Uint8Array(memory.buffer);
    if (ptr < 0 || len < 0 || ptr + len > view.byteLength) {
        throw new Error("invalid wasm memory range");
    }
    return TEXT_DECODER.decode(view.subarray(ptr, ptr + len));
}

/**
 * @param {WebAssembly.Memory} memory
 * @param {number} ptr
 * @param {number} cap
 * @param {string} text
 * @returns {number}
 */
function writeUtf8(memory, ptr, cap, text) {
    const bytes = TEXT_ENCODER.encode(text);
    const view = new Uint8Array(memory.buffer);
    if (ptr < 0 || cap < 0 || bytes.length > cap || ptr + bytes.length > view.byteLength) {
        return -1;
    }
    view.set(bytes, ptr);
    return bytes.length;
}

/**
 * @param {string} json
 */
function parseGuestRequest(json) {
    let record;
    try {
        record = JSON.parse(json);
    } catch {
        return null;
    }
    if (!record || typeof record !== "object" || typeof record.op !== "string") {
        return null;
    }
    return record;
}

/**
 * @param {Record<string, unknown>} req
 * @param {{ setUi: (descriptor: unknown) => void, hasPermission: (id: string) => boolean, t: (key: string) => string, getTheme: () => unknown }} api
 * @param {WebAssembly.Memory} memory
 * @param {number} outPtr
 * @param {number} outCap
 * @returns {number}
 */
function handleSyncGuestCall(req, api, memory, outPtr, outCap) {
    try {
        /** @type {Record<string, unknown>} */
        let result;
        if (req.op === "setUi") {
            api.setUi(req.descriptor);
            result = { ok: true };
        } else if (req.op === "hasPermission") {
            result = {
                ok: true,
                granted: api.hasPermission(String(req.permission ?? "")),
            };
        } else if (req.op === "t") {
            result = { ok: true, text: api.t(String(req.key ?? "")) };
        } else if (req.op === "getTheme") {
            result = { ok: true, theme: api.getTheme() };
        } else {
            return -1;
        }
        return writeUtf8(memory, outPtr, outCap, JSON.stringify(result));
    } catch {
        return -1;
    }
}

/**
 * @param {Record<string, unknown>} req
 * @param {{ setUi: (descriptor: unknown) => void, hasPermission: (id: string) => boolean, t: (key: string) => string, getTheme: () => unknown }} api
 * @param {(kind: string, payload: Record<string, unknown>) => Promise<unknown>} postRequest
 * @returns {Promise<unknown> | null}
 */
function buildAsyncGuestPromise(req, api, postRequest) {
    if (req.op === "invoke") {
        if (typeof req.method !== "string") {
            return null;
        }
        const args = req.args;
        if (args !== undefined && (typeof args !== "object" || args === null || Array.isArray(args))) {
            return null;
        }
        const invokeArgs = args ?? {};
        if (typeof api.invoke === "function") {
            return api.invoke(req.method, invokeArgs);
        }
        return postRequest("invoke", { method: req.method, args: invokeArgs });
    }
    if (req.op === "storage") {
        if (!api.hasPermission("storage:isolated")) {
            return Promise.reject(new Error("storage:isolated permission not granted"));
        }
        const action = String(req.action ?? "");
        if (action === "get") {
            return postRequest("storage", {
                action: "get",
                key: String(req.key ?? ""),
            }).then((value) => value?.value ?? null);
        }
        if (action === "set") {
            const raw = req.value;
            const value = typeof raw === "string" ? raw : JSON.stringify(raw ?? null);
            return postRequest("storage", {
                action: "set",
                key: String(req.key ?? ""),
                value,
            });
        }
        if (action === "delete") {
            return postRequest("storage", {
                action: "delete",
                key: String(req.key ?? ""),
            }).then((value) => Boolean(value?.deleted));
        }
        if (action === "keys") {
            return postRequest("storage", { action: "list" }).then((value) =>
                Array.isArray(value?.keys) ? value.keys : []
            );
        }
        if (action === "clear") {
            return postRequest("storage", { action: "clear" }).then((value) => Number(value?.removed || 0));
        }
        return null;
    }
    if (req.op === "clipboardWrite") {
        if (!api.hasPermission("clipboard:write")) {
            return Promise.reject(new Error("clipboard:write permission not granted"));
        }
        return postRequest("clipboard", { text: String(req.text ?? "") });
    }
    if (req.op === "clipboardRead") {
        if (!api.hasPermission("clipboard:read")) {
            return Promise.reject(new Error("clipboard:read permission not granted"));
        }
        return postRequest("clipboard-read", {}).then((value) => value?.text ?? "");
    }
    if (req.op === "navigate") {
        const params = req.params;
        if (params !== undefined && (typeof params !== "object" || params === null || Array.isArray(params))) {
            return null;
        }
        return postRequest("navigate", {
            route: String(req.route ?? ""),
            params: params ?? {},
        });
    }
    return null;
}

/**
 * @param {Uint8Array | ArrayBuffer} wasmBytes
 * @param {{
 *   api: { setUi: (descriptor: unknown) => void, hasPermission: (id: string) => boolean, t: (key: string) => string, getTheme: () => unknown },
 *   postRequest: (kind: string, payload: Record<string, unknown>) => Promise<unknown>,
 * }} options
 * @returns {Promise<WebAssembly.Exports>}
 */
export async function activateWasmPlugin(wasmBytes, { api, postRequest }) {
    const bytes =
        wasmBytes instanceof ArrayBuffer
            ? new Uint8Array(wasmBytes)
            : wasmBytes instanceof Uint8Array
              ? wasmBytes
              : new Uint8Array(wasmBytes);
    /** @type {WebAssembly.Exports | null} */
    let guestExports = null;
    let nextCallId = 1;

    /**
     * @param {number} callId
     * @param {boolean} ok
     * @param {string} json
     */
    function deliverCompletion(callId, ok, json) {
        const complete = guestExports?.mcx_complete;
        if (typeof complete !== "function" || !guestExports?.memory || typeof guestExports.mcx_alloc !== "function") {
            return;
        }
        const memory = /** @type {WebAssembly.Memory} */ (guestExports.memory);
        const needed = TEXT_ENCODER.encode(json).length;
        const ptr = guestExports.mcx_alloc(needed);
        const written = writeUtf8(memory, ptr, needed, json);
        if (written < 0) {
            return;
        }
        try {
            complete(callId, ok ? 1 : 0, ptr, written);
        } catch {
            // Guest completion handler failed.
        }
    }

    /** @type {WebAssembly.Imports} */
    const imports = {
        env: {
            mcx_call(ptr, len, outPtr, outCap) {
                try {
                    if (!guestExports?.memory) {
                        return -1;
                    }
                    const memory = /** @type {WebAssembly.Memory} */ (guestExports.memory);
                    const json = readUtf8(memory, ptr, len);
                    const req = parseGuestRequest(json);
                    if (!req) {
                        return -1;
                    }
                    return handleSyncGuestCall(req, api, memory, outPtr, outCap);
                } catch {
                    return -1;
                }
            },
            mcx_begin(ptr, len) {
                try {
                    if (!guestExports?.memory) {
                        return -1;
                    }
                    const memory = /** @type {WebAssembly.Memory} */ (guestExports.memory);
                    const json = readUtf8(memory, ptr, len);
                    const req = parseGuestRequest(json);
                    if (!req) {
                        return -1;
                    }
                    const promise = buildAsyncGuestPromise(req, api, postRequest);
                    if (promise === null) {
                        return -1;
                    }
                    const callId = nextCallId++;
                    void promise
                        .then((result) => {
                            deliverCompletion(callId, true, JSON.stringify({ ok: true, result }));
                        })
                        .catch((error) => {
                            const message = error?.message || String(error);
                            deliverCompletion(callId, false, JSON.stringify({ ok: false, error: message }));
                        });
                    return callId;
                } catch {
                    return -1;
                }
            },
        },
    };

    const module = await WebAssembly.compile(bytes);
    const instance = await WebAssembly.instantiate(module, imports);
    guestExports = instance.exports;

    if (typeof guestExports.mcx_activate !== "function") {
        throw new Error("WASM plugin must export mcx_activate");
    }

    const status = guestExports.mcx_activate();
    if (status !== 0) {
        throw new Error(`WASM plugin activation failed (${status})`);
    }

    return guestExports;
}
