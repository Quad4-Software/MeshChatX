// SPDX-License-Identifier: 0BSD

import { describe, expect, it, vi } from "vitest";
import { callConversationSpiable } from "@/components/messages/conversationLifecycle.js";

describe("callConversationSpiable", () => {
    it("uses the composable fallback when setupState holds a non-function", () => {
        const fallback = vi.fn(() => "ok");
        const exposedSetupState = { initialLoad: false };

        expect(() =>
            callConversationSpiable(null, exposedSetupState, "initialLoad", fallback, "peer-hash")
        ).not.toThrow();
        expect(fallback).toHaveBeenCalledWith("peer-hash");
    });

    it("prefers defineExpose when setupState is empty", () => {
        const exposedFn = vi.fn();
        const ownerInstance = {
            exposed: { clearAudioAttachmentCache: exposedFn },
        };

        callConversationSpiable(ownerInstance, {}, "clearAudioAttachmentCache", vi.fn());
        expect(exposedFn).toHaveBeenCalledTimes(1);
    });

    it("prefers a setupState function over defineExpose", () => {
        const stateFn = vi.fn();
        const exposedFn = vi.fn();
        const ownerInstance = {
            exposed: { initialLoad: exposedFn },
        };

        callConversationSpiable(ownerInstance, { initialLoad: stateFn }, "initialLoad", vi.fn(), "peer");
        expect(stateFn).toHaveBeenCalledWith("peer");
        expect(exposedFn).not.toHaveBeenCalled();
    });

    it("uses defineExpose when setupState holds a non-function", () => {
        const exposedFn = vi.fn(() => "exposed");
        const fallback = vi.fn();
        const ownerInstance = {
            exposed: { initialLoad: exposedFn },
        };

        const result = callConversationSpiable(ownerInstance, { initialLoad: false }, "initialLoad", fallback, "peer");
        expect(result).toBe("exposed");
        expect(exposedFn).toHaveBeenCalledWith("peer");
        expect(fallback).not.toHaveBeenCalled();
    });

    it("returns undefined when no callable handler exists", () => {
        expect(callConversationSpiable(null, {}, "missingMethod", undefined)).toBeUndefined();
    });
});
