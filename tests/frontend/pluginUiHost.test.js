// SPDX-License-Identifier: 0BSD

import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import PluginSlotNode from "../../meshchatx/src/frontend/components/plugins/PluginSlotNode.vue";
import {
    validateUiDescriptor,
    KNOWN_NODE_TYPES,
    sanitizePluginAssetSrc,
} from "../../meshchatx/src/frontend/js/plugins/pluginUiDescriptor.js";
import { isKnownHostWidget } from "../../meshchatx/src/frontend/js/plugins/pluginHostWidgets.js";
import { getThemeSnapshot } from "../../meshchatx/src/frontend/theme/themeEngine.js";

describe("pluginUiDescriptor", () => {
    it("accepts known vocabulary and rejects unknown types", () => {
        expect(KNOWN_NODE_TYPES).toContain("tabs");
        expect(KNOWN_NODE_TYPES).toContain("table");
        expect(KNOWN_NODE_TYPES).toContain("code");
        const ok = validateUiDescriptor({
            type: "column",
            children: [{ type: "text", value: "hi" }],
        });
        expect(ok.ok).toBe(true);
        const bad = validateUiDescriptor({ type: "script" });
        expect(bad.ok).toBe(false);
        expect(String(bad.error)).toMatch(/Unknown UI node type/);
    });

    it("accepts tabs panels as {id, children} containers", () => {
        const ok = validateUiDescriptor({
            type: "tabs",
            active: "issues",
            tabs: [{ id: "issues", label: "Issues" }],
            panels: [
                {
                    id: "issues",
                    children: [{ type: "text", value: "hi" }],
                },
            ],
        });
        expect(ok.ok).toBe(true);
    });

    it("accepts primitive table cells alongside node cells", () => {
        const ok = validateUiDescriptor({
            type: "table",
            columns: ["Title", "Status"],
            rows: [
                ["a crash", { type: "badge", variant: "warning", label: "new" }],
                [{ type: "text", value: "x" }, "plain"],
            ],
        });
        expect(ok.ok).toBe(true);
    });

    it("still rejects unknown types nested inside panels", () => {
        const bad = validateUiDescriptor({
            type: "tabs",
            tabs: [{ id: "a", label: "A" }],
            panels: [{ id: "a", children: [{ type: "script" }] }],
        });
        expect(bad.ok).toBe(false);
        expect(String(bad.error)).toMatch(/Unknown UI node type/);
    });

    it("requires sandboxed-html permission for html-frame", () => {
        const denied = validateUiDescriptor({ type: "html-frame", srcdoc: "<p>x</p>" });
        expect(denied.ok).toBe(false);
        const allowed = validateUiDescriptor({ type: "html-frame", srcdoc: "<p>x</p>" }, { allowHtmlFrame: true });
        expect(allowed.ok).toBe(true);
    });

    it("restricts image src to plugin asset URLs", () => {
        const pluginId = "com.meshchatx.mcx-hello";
        expect(sanitizePluginAssetSrc(pluginId, `/api/v1/plugins/${pluginId}/asset/icon.png`)).toBe(
            `/api/v1/plugins/${pluginId}/asset/icon.png`
        );
        expect(sanitizePluginAssetSrc(pluginId, "https://evil.example/x.png")).toBeNull();
        expect(sanitizePluginAssetSrc(pluginId, `/api/v1/plugins/${pluginId}/asset/../secret`)).toBeNull();
    });

    it("restricts html-frame src to plugin asset URLs", () => {
        const pluginId = "com.meshchatx.mcx-hello";
        const evil = validateUiDescriptor(
            { type: "html-frame", src: "https://evil.example/exfil" },
            { allowHtmlFrame: true, pluginId }
        );
        expect(evil.ok).toBe(false);
        expect(String(evil.error)).toMatch(/html-frame src must be a plugin asset URL/);

        const asset = `/api/v1/plugins/${pluginId}/asset/frame.html`;
        const ok = validateUiDescriptor({ type: "html-frame", src: asset }, { allowHtmlFrame: true, pluginId });
        expect(ok.ok).toBe(true);
        expect(ok.descriptor.src).toBe(asset);

        const srcdocOnly = validateUiDescriptor(
            { type: "html-frame", srcdoc: "<p>ok</p>" },
            { allowHtmlFrame: true, pluginId }
        );
        expect(srcdocOnly.ok).toBe(true);
        expect(srcdocOnly.descriptor.src || "").toBe("");
    });

    it("does not fall back to unsanitized html-frame src", async () => {
        const PluginHtmlFrame = (await import("../../meshchatx/src/frontend/components/plugins/PluginHtmlFrame.vue"))
            .default;
        const wrapper = mount(PluginSlotNode, {
            props: {
                node: { type: "html-frame", src: "https://evil.example/x", srcdoc: "" },
                pluginId: "com.example.test",
                allowHtmlFrame: true,
            },
            global: {
                stubs: { PluginHtmlFrame: false },
            },
        });
        const frame = wrapper.findComponent(PluginHtmlFrame);
        expect(frame.exists()).toBe(true);
        expect(frame.props("src")).toBe("");
    });

    it("recursively renders nested plugin nodes and forwards exact action payloads", async () => {
        const wrapper = mount(PluginSlotNode, {
            props: {
                node: {
                    type: "column",
                    children: [
                        {
                            type: "section",
                            title: "Nested section",
                            children: [
                                {
                                    type: "row",
                                    children: [{ type: "button", id: "deep-action", label: "Run deep action" }],
                                },
                            ],
                        },
                    ],
                },
                pluginId: "com.example.test",
            },
        });

        expect(wrapper.text()).toContain("Nested section");
        await wrapper.get("button").trigger("click");

        expect(wrapper.emitted("action")).toEqual([["deep-action"]]);
    });

    it("knows reviewed host widgets", () => {
        expect(isKnownHostWidget("IssueStackView")).toBe(true);
        expect(isKnownHostWidget("EvilWidget")).toBe(false);
    });
});

describe("PluginSlotNode theming", () => {
    it("uses semantic action classes instead of blue-600", () => {
        const wrapper = mount(PluginSlotNode, {
            props: {
                node: { type: "button", id: "go", label: "Go" },
                pluginId: "com.example.test",
            },
        });
        const cls = wrapper.find("button").classes().join(" ");
        expect(cls).toContain("bg-sem-action-primary");
        expect(cls).not.toContain("bg-blue-600");
    });

    it("renders code blocks with surface-muted styling", () => {
        const wrapper = mount(PluginSlotNode, {
            props: {
                node: { type: "code", value: "stack\nframe" },
                pluginId: "com.example.test",
            },
        });
        const cls = wrapper.find("pre").classes().join(" ");
        expect(cls).toContain("bg-sem-surface-muted");
        expect(wrapper.text()).toContain("stack");
    });
});

describe("getThemeSnapshot", () => {
    it("returns preference effective preset and accent", () => {
        const snap = getThemeSnapshot(
            { theme: "dark", theme_preset: "nord", accent_color: "#88c0d0" },
            { prefersDark: true }
        );
        expect(snap.preference).toBe("dark");
        expect(snap.effective).toBe("dark");
        expect(snap.preset).toBe("nord");
        expect(snap.accent).toBe("#88c0d0");
    });
});
