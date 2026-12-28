import { readdirSync, readFileSync, statSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const frontendRoot = path.join(process.cwd(), "meshchatx", "src", "frontend");

function vueFiles(dir) {
    const out = [];
    for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        if (statSync(full).isDirectory()) {
            out.push(...vueFiles(full));
        } else if (entry.endsWith(".vue")) {
            out.push(full);
        }
    }
    return out;
}

function toPascalName(value) {
    return value
        .split(/[-_]/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join("");
}

function scriptSetup(source) {
    return source.includes("<script setup");
}

function exposedMembers(source) {
    const members = new Set();
    for (const match of source.matchAll(/defineExpose\s*\(/g)) {
        const open = source.indexOf("{", match.index + match[0].length);
        if (open === -1) {
            continue;
        }
        let depth = 0;
        let close = -1;
        for (let index = open; index < source.length; index += 1) {
            if (source[index] === "{") {
                depth += 1;
            } else if (source[index] === "}") {
                depth -= 1;
                if (depth === 0) {
                    close = index;
                    break;
                }
            }
        }
        if (close === -1) {
            continue;
        }
        const body = source.slice(open + 1, close);
        for (const part of body.split(",")) {
            const key = part.trim().match(/^([A-Za-z_$][\w$]*)\s*(?::|$)/);
            if (key) {
                members.add(key[1]);
            }
        }
    }
    return members;
}

function vueImports(source) {
    const imports = new Map();
    const pattern = /import\s+([A-Za-z_$][\w$]*)\s*,?\s*(?:\{[^}]*\}\s*)?from\s+["']([^"']+\.vue)["']/g;
    for (const match of source.matchAll(pattern)) {
        imports.set(match[1], match[2]);
    }
    return imports;
}

function resolveVueImport(parentFile, specifier) {
    if (specifier.startsWith("@/")) {
        return path.join(frontendRoot, specifier.slice(2));
    }
    return path.resolve(path.dirname(parentFile), specifier);
}

function templateRefs(source) {
    const pattern = /<\s*([A-Za-z][\w.-]*)\b[^<>]*?\bref\s*=\s*["']([^"']+)["']/gs;
    return [...source.matchAll(pattern)].map((match) => ({ tag: match[1], refName: match[2] }));
}

const RECEIVER_DENY = new Set(
    `Utils window document console Math JSON Object Array Promise Date String Number Boolean
    router route props emit api axios i18n store localStorage sessionStorage history location
    navigator URL URLSearchParams Intl Reflect crypto performance queueMicrotask
    setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame
    GlobalEmitter ToastUtils DialogUtils DownloadUtils NotificationUtils DesktopUtils
    WebSocketConnection configStore networkStore unreadStore`
        .split(/\s+/)
        .filter(Boolean)
);

function setupFunctionNames(source) {
    const names = new Set();
    const patterns = [
        /(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g,
        /const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>/g,
    ];
    for (const pattern of patterns) {
        for (const match of source.matchAll(pattern)) {
            names.add(match[1]);
        }
    }
    return names;
}

function childMethodCalls(source, method) {
    const escaped = method.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(?:^|[^\\w$.])([A-Za-z_$][\\w$]*)\\s*(?:\\?\\.\\s*)?\\.${escaped}\\s*\\(`, "g");
    const receivers = [];
    for (const match of source.matchAll(pattern)) {
        if (!RECEIVER_DENY.has(match[1])) {
            receivers.push(match[1]);
        }
    }
    return receivers;
}

function directRefMethodCalls(source, refName) {
    const escaped = refName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const patterns = [
        new RegExp(
            `\\$refs\\s*\\[\\s*["']${escaped}["']\\s*\\]\\s*(?:\\?\\s*\\.|\\.)\\s*([A-Za-z_$][\\w$]*)\\s*\\(`,
            "g"
        ),
        new RegExp(`\\$refs\\s*\\.\\s*${escaped}\\s*(?:\\?\\s*\\.|\\.)\\s*([A-Za-z_$][\\w$]*)\\s*\\(`, "g"),
    ];
    const methods = new Set();
    for (const pattern of patterns) {
        for (const match of source.matchAll(pattern)) {
            methods.add(match[1]);
        }
    }
    return methods;
}

describe("script setup template ref expose contracts", () => {
    it("exposes every child method called directly through a template ref", () => {
        const mismatches = [];
        for (const parentFile of vueFiles(frontendRoot)) {
            const source = readFileSync(parentFile, "utf8");
            const imports = vueImports(source);
            for (const { tag, refName } of templateRefs(source)) {
                const componentName = toPascalName(tag);
                const specifier = imports.get(componentName) || imports.get(tag);
                if (!specifier) {
                    continue;
                }
                const childFile = resolveVueImport(parentFile, specifier);
                const childSource = readFileSync(childFile, "utf8");
                if (!scriptSetup(childSource)) {
                    continue;
                }
                const exposed = exposedMembers(childSource);
                for (const method of directRefMethodCalls(source, refName)) {
                    if (!exposed.has(method)) {
                        mismatches.push(
                            `${path.relative(process.cwd(), parentFile)} calls ${method} through ref ${refName}, but ${path.relative(process.cwd(), childFile)} does not expose it`
                        );
                    }
                }
            }
        }
        expect(mismatches).toEqual([]);
    });

    it("exposes setup functions a parent calls on a child instance", () => {
        const mismatches = [];
        const sources = new Map(vueFiles(frontendRoot).map((file) => [file, readFileSync(file, "utf8")]));
        for (const [parentFile, source] of sources) {
            const imports = vueImports(source);
            const refsByChild = new Map();
            for (const { tag, refName } of templateRefs(source)) {
                const componentName = toPascalName(tag);
                const specifier = imports.get(componentName) || imports.get(tag);
                if (!specifier) {
                    continue;
                }
                const childFile = resolveVueImport(parentFile, specifier);
                if (!refsByChild.has(childFile)) {
                    refsByChild.set(childFile, new Set());
                }
                refsByChild.get(childFile).add(refName);
            }
            for (const specifier of imports.values()) {
                const childFile = resolveVueImport(parentFile, specifier);
                const childSource = sources.get(childFile);
                if (!childSource || !scriptSetup(childSource)) {
                    continue;
                }
                const childRefs = refsByChild.get(childFile);
                if (!childRefs || childRefs.size === 0) {
                    continue;
                }
                const exposed = exposedMembers(childSource);
                for (const method of setupFunctionNames(childSource)) {
                    if (exposed.has(method) || method.length < 8) {
                        continue;
                    }
                    const receivers = childMethodCalls(source, method).filter((receiver) => childRefs.has(receiver));
                    if (receivers.length === 0) {
                        continue;
                    }
                    mismatches.push(
                        `${path.relative(process.cwd(), parentFile)} calls ${method} on ${receivers.join(", ")}, but ${path.relative(process.cwd(), childFile)} does not expose it`
                    );
                }
            }
        }
        expect(mismatches).toEqual([]);
    });
});
