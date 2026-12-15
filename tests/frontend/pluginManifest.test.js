// SPDX-License-Identifier: 0BSD

import { describe, expect, it } from "vitest";
import {
    validatePluginManifest,
    manifestPermissionSummary,
} from "../../meshchatx/src/frontend/js/plugins/pluginManifest.js";
import {
    declaredPermissionIds,
    grantedPluginPermissions,
    hasGrantedPluginPermission,
    permissionLabel,
} from "../../meshchatx/src/frontend/js/plugins/pluginPermissions.js";

describe("pluginManifest", () => {
    it("validates a minimal manifest", () => {
        const manifest = validatePluginManifest({
            id: "com.example.demo",
            version: "1.0.0",
            apiVersion: 1,
            frontend: { entry: "frontend/main.js", type: "js" },
        });
        expect(manifest.id).toBe("com.example.demo");
    });

    it("rejects unsupported api versions", () => {
        expect(() =>
            validatePluginManifest({
                id: "com.example.demo",
                version: "1.0.0",
                apiVersion: 99,
            })
        ).toThrow(/apiVersion/);
    });

    it("summarizes permissions with labels", () => {
        const lines = manifestPermissionSummary(
            {
                permissions: {
                    hooks: ["announce.received"],
                    managers: ["destinationPath.read"],
                    storage: "isolated",
                    network: "fetch",
                },
            },
            (key) => (key === "plugins.permissions.network.fetch" ? "Make outbound internet HTTP requests" : key)
        );
        expect(lines.join(" ")).toContain("hooks:announce.received");
        expect(lines.join(" ")).toContain("Make outbound internet HTTP requests");
    });

    it("builds declared permission ids including network.fetch", () => {
        const ids = declaredPermissionIds({
            permissions: {
                hooks: ["rns.link.event"],
                network: "http",
            },
        });
        expect(ids).toContain("hooks:rns.link.event");
        expect(ids).toContain("network:fetch");
    });

    it("builds declared permission ids for map modes", () => {
        expect(declaredPermissionIds({ permissions: { map: "read" } })).toEqual(["map:read"]);
        expect(declaredPermissionIds({ permissions: { map: "write" } })).toEqual(["map:write"]);
        expect(declaredPermissionIds({ permissions: { map: "read-write" } })).toEqual(["map:read", "map:write"]);
        expect(declaredPermissionIds({ permissions: { map: "none" } })).toEqual([]);
        expect(declaredPermissionIds({ permissions: {} })).toEqual([]);
    });

    it("requires both declaration and user grant for plugin permissions", () => {
        const plugin = {
            manifest: { permissions: { ui: "sandboxed-html" } },
            granted_permissions: [],
        };
        expect(grantedPluginPermissions(plugin)).toEqual([]);
        expect(hasGrantedPluginPermission(plugin, "ui:sandboxed-html")).toBe(false);

        plugin.granted_permissions = ["ui:sandboxed-html"];
        expect(grantedPluginPermissions(plugin)).toEqual(["ui:sandboxed-html"]);
        expect(hasGrantedPluginPermission(plugin, "ui:sandboxed-html")).toBe(true);
        expect(hasGrantedPluginPermission(plugin, "network:fetch")).toBe(false);
        expect(grantedPluginPermissions({ manifest: plugin.manifest })).toEqual([]);
    });

    it("filters grants to permissions declared by the manifest", () => {
        expect(
            grantedPluginPermissions({
                manifest: { permissions: { network: "fetch" } },
                granted_permissions: ["network:fetch", "managers:identity.export", 1],
            })
        ).toEqual(["network:fetch"]);
    });

    it("labels unknown permissions with the raw id", () => {
        expect(permissionLabel("custom:thing", (key) => key)).toBe("custom:thing");
    });

    it("accepts frontend.type wasm with an entry", () => {
        const manifest = validatePluginManifest({
            id: "com.example.wasm",
            version: "1.0.0",
            apiVersion: 1,
            frontend: { entry: "frontend/main.wasm", type: "wasm" },
        });
        expect(manifest.frontend.type).toBe("wasm");
    });

    it("rejects unknown frontend types", () => {
        expect(() =>
            validatePluginManifest({
                id: "com.example.bad",
                version: "1.0.0",
                apiVersion: 1,
                frontend: { entry: "main.rb", type: "ruby" },
            })
        ).toThrow(/js or wasm/);
    });

    it("accepts backend.type python", () => {
        const manifest = validatePluginManifest({
            id: "com.example.python",
            version: "1.0.0",
            apiVersion: 1,
            backend: { entry: "backend/main.py", type: "python" },
        });
        expect(manifest.backend.type).toBe("python");
        expect(declaredPermissionIds(manifest)).toContain("backend:python");
    });
});
