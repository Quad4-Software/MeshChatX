// SPDX-License-Identifier: 0BSD

import { describe, expect, it, vi } from "vitest";
import { activateWasmPlugin } from "../../meshchatx/src/frontend/js/plugins/pluginWasmGuest.js";

const WASM_SETUI_HEX =
    "0061736d0100000001120360047f7f7f7f017f60017f017f6000017f02100103656e76086d63785f63616c6c000003030201020503010002072503066d656d6f72790200096d63785f616c6c6f6300010c6d63785f616374697661746500020a42020600418080040b3901017f41800421004100413c20004180021000410048044041010f0b4180062100418001413620004180021000410048044041020f0b41000b0b7e020041000b3c7b226f70223a227365745569222c2264657363726970746f72223a7b2274797065223a2274657874222c2274657874223a227761736d2d6869227d7d004180010b367b226f70223a226861735065726d697373696f6e222c227065726d697373696f6e223a2273746f726167653a69736f6c61746564227d001a046e616d65010b0100086d63785f63616c6c020601020100016e";

const WASM_STORAGE_HEX =
    "0061736d01000000011f0560047f7f7f7f017f60027f7f017f60017f017f6000017f60047f7f7f7f0002200203656e76086d63785f63616c6c000003656e76096d63785f626567696e00010305040203040305030100020606017f0141000b074105066d656d6f72790200096d63785f616c6c6f6300020c6d63785f616374697661746500030c6d63785f636f6d706c65746500040a6d63785f6661696c656400050a34040600418080040b1901017f41004129100121002000410148044041010f0b41000b0c002001450440410124000b0b040023000b0b2f010041000b297b226f70223a2273746f72616765222c22616374696f6e223a22676574222c226b6579223a226b227d002f046e616d6501160200086d63785f63616c6c01096d63785f626567696e02070103010002696407070100046661696c";

function bytesFromHex(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i += 1) {
        out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
}

function makeApi(overrides = {}) {
    return {
        setUi: vi.fn(),
        hasPermission: vi.fn(() => false),
        t: vi.fn((key) => key),
        getTheme: vi.fn(() => ({ id: "dark" })),
        ...overrides,
    };
}

describe("pluginWasmGuest", () => {
    it("runs mcx_activate setUi and reports hasPermission as false", async () => {
        const api = makeApi();
        const postRequest = vi.fn();

        await activateWasmPlugin(bytesFromHex(WASM_SETUI_HEX), { api, postRequest });

        expect(api.setUi).toHaveBeenCalledWith({ type: "text", text: "wasm-hi" });
        expect(api.hasPermission).toHaveBeenCalledWith("storage:isolated");
        expect(postRequest).not.toHaveBeenCalled();
    });

    it("completes storage get with error when storage:isolated is not granted", async () => {
        const api = makeApi();
        const postRequest = vi.fn();

        const exports = await activateWasmPlugin(bytesFromHex(WASM_STORAGE_HEX), { api, postRequest });
        await new Promise((resolve) => setTimeout(resolve, 0));

        expect(postRequest).not.toHaveBeenCalled();
        expect(exports.mcx_failed()).toBe(1);
    });
});
