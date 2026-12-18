// SPDX-License-Identifier: 0BSD

import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import RelayMessageEntry from "@/components/relay/RelayMessageEntry.vue";
import { createRelayChatPageSelfProxy } from "@/js/relay/relayChatPageSelfProxy.js";
import { createTestI18n } from "./testI18n.js";

describe("createRelayChatPageSelfProxy", () => {
    it("exposes defineExpose helpers that are absent from setupState", () => {
        const setupState = {
            displayName: () => "alice",
            messageKey: (msg) => `seq-${msg.seq}`,
            formatTime: () => "12:00",
            showDupCount: () => false,
            nameStyle: () => "",
            renderMessageHtml: (text) => text,
            handleMessageHtmlClick: () => {},
            toggleRelayMessageOriginal: () => {},
            retryRelayMessage: () => {},
            openMessageContextMenu: () => {},
            _invalidateMessageTimelineCache: () => {},
        };
        const exposed = {
            relayMessageDisplayText: (msg) => `shown:${msg.text}`,
            relayMessageTranslation: () => null,
        };
        const page = createRelayChatPageSelfProxy(
            () => setupState,
            () => exposed,
            () => null
        );
        expect(Object.prototype.hasOwnProperty.call(setupState, "relayMessageDisplayText")).toBe(false);
        expect(typeof page._invalidateMessageTimelineCache).toBe("function");
        expect(page.displayName()).toBe("alice");
        expect(page.relayMessageDisplayText({ text: "hello" })).toBe("shown:hello");
    });

    it("prefers a prop over setupState and exposed", () => {
        const page = createRelayChatPageSelfProxy(
            () => ({ selectedPeer: { destination_hash: "from-setup" } }),
            () => ({ selectedPeer: { destination_hash: "from-exposed" }, isImageOnlyMessage: () => true }),
            () => null,
            () => ({ selectedPeer: { destination_hash: "from-props" } })
        );
        expect(page.selectedPeer.destination_hash).toBe("from-props");
        expect(page.isImageOnlyMessage()).toBe(true);
    });

    it("prefers setupState when a key exists on both layers", () => {
        const setupState = { displayName: () => "from-setup" };
        const exposed = { displayName: () => "from-exposed" };
        const page = createRelayChatPageSelfProxy(
            () => setupState,
            () => exposed,
            () => null
        );
        expect(page.displayName()).toBe("from-setup");
    });

    it("falls through to exposed when setupState holds undefined for a method", () => {
        let exposedCalled = false;
        const setupState = { closeMessageMenu: undefined };
        const exposed = {
            closeMessageMenu: () => {
                exposedCalled = true;
            },
        };
        const page = createRelayChatPageSelfProxy(
            () => setupState,
            () => exposed,
            () => null
        );
        page.closeMessageMenu();
        expect(exposedCalled).toBe(true);
    });
});

describe("RelayMessageEntry with relayChatPageSelfProxy", () => {
    it("renders message text via relayMessageDisplayText on the page proxy", () => {
        const setupState = {
            formatTime: () => "12:00",
            displayName: () => "carol",
            nameStyle: () => "",
            showDupCount: () => false,
            messageKey: (msg) => `seq-${msg.seq}`,
            renderMessageHtml: (text) => text,
            handleMessageHtmlClick: () => {},
            toggleRelayMessageOriginal: () => {},
            retryRelayMessage: () => {},
            openMessageContextMenu: () => {},
        };
        const exposed = {
            relayMessageDisplayText: (msg) => msg.text,
            relayMessageTranslation: () => null,
        };
        const page = createRelayChatPageSelfProxy(
            () => setupState,
            () => exposed,
            () => null
        );
        const wrapper = mount(RelayMessageEntry, {
            props: {
                entry: {
                    type: "message",
                    msg: { kind: "msg", seq: 9, text: "proxy body", ts: 1, nick: "carol" },
                },
                page,
            },
            global: { plugins: [createTestI18n()] },
        });
        expect(wrapper.find('[data-testid="relay-message-body"]').text()).toBe("proxy body");
    });
});
