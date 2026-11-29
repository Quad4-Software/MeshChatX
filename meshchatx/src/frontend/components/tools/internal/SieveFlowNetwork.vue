<!-- SPDX-License-Identifier: 0BSD AND MIT -->

<template>
    <div ref="host" class="sieve-flow-host rounded-xl border border-sem-border bg-sem-surface" />
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import "vis-network/styles/vis-network.css";
import { DataSet } from "vis-data";
import { Network } from "vis-network";

defineOptions({ name: "SieveFlowNetwork" });

interface SieveRule {
    id?: string;
    enabled?: boolean;
    scope?: string;
    terms?: string[];
    match_peer_fields?: boolean;
    match_message?: boolean;
    match_mode?: string;
    action?: string;
    folder_id?: string | number | null;
}

interface SieveFolder {
    id: string | number;
    name: string;
}

const props = withDefaults(
    defineProps<{
        filters?: SieveRule[];
        folders?: SieveFolder[];
        labels?: Record<string, string>;
    }>(),
    {
        filters: () => [],
        folders: () => [],
        labels: () => ({}),
    }
);

const host = ref<HTMLElement | null>(null);

let network: Network | null = null;
let rebuildTimer: ReturnType<typeof setTimeout> | null = null;
let resizeRaf: number | null = null;

watch(
    () => props.filters,
    () => {
        scheduleRebuild();
    },
    { deep: true }
);
watch(
    () => props.folders,
    () => {
        scheduleRebuild();
    },
    { deep: true }
);
watch(
    () => props.labels,
    () => {
        scheduleRebuild();
    },
    { deep: true }
);

function scheduleRebuild() {
    if (rebuildTimer != null) {
        clearTimeout(rebuildTimer);
    }
    rebuildTimer = setTimeout(() => {
        rebuildTimer = null;
        rebuild();
    }, 150);
}

function destroyNetwork() {
    if (network) {
        network.destroy();
        network = null;
    }
}

function onResize() {
    if (resizeRaf != null) {
        return;
    }
    resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        try {
            network?.redraw();
            network?.fit({ animation: false });
        } catch (error) {
            console.warn("SieveFlowNetwork resize failed:", error);
            destroyNetwork();
        }
    });
}

function folderName(folderId: string | number) {
    const f = props.folders.find((x) => x.id === folderId);
    return f ? f.name : String(folderId);
}

function rebuild() {
    try {
        destroyNetwork();
        const el = host.value;
        if (!el) {
            return;
        }
        const L = props.labels || {};
        const nodes: any[] = [];
        const edges: any[] = [];
        const palette = {
            src: { background: "#2563eb", border: "#1d4ed8", font: "#ffffff" },
            rule: { background: "#f4f4f5", border: "#a1a1aa", font: "#18181b" },
            ruleDark: { background: "#27272a", border: "#52525b", font: "#fafafa" },
            hide: { background: "#b91c1c", border: "#991b1b", font: "#ffffff" },
            ignore: { background: "#ca8a04", border: "#a16207", font: "#ffffff" },
            folder: { background: "#15803d", border: "#166534", font: "#ffffff" },
            banish: { background: "#4c1d95", border: "#5b21b6", font: "#ffffff" },
        };
        const isDark = typeof document !== "undefined" && document.documentElement.classList.contains("dark");
        const ruleColors = isDark ? palette.ruleDark : palette.rule;

        nodes.push({
            id: "sieve-src",
            label: L.sourceNode || "Peers",
            title: L.sourceHint || "",
            level: 0,
            shape: "box",
            margin: 12,
            font: { color: palette.src.font, multi: true },
            color: {
                background: palette.src.background,
                border: palette.src.border,
                highlight: palette.src,
            },
        });

        const enabled = (props.filters || []).filter((r) => r && r.enabled !== false);
        const outcomes = new Set<string>();

        enabled.forEach((rule, ruleIndex) => {
            const rid = `sieve-rule-${rule.id || ruleIndex}`;
            const sc = rule.scope === "contacts" || rule.scope === "non_contacts" ? rule.scope : "everyone";
            const scopeLine =
                sc === "contacts"
                    ? L.graphScopeContacts || "Contacts"
                    : sc === "non_contacts"
                      ? L.graphScopeNonContacts || "Non-contacts"
                      : L.graphScopeEveryone || "Everyone";
            const terms = (rule.terms || []).slice(0, 4).join(", ");
            const more = (rule.terms || []).length > 4 ? "…" : "";
            const matchPeer = rule.match_peer_fields !== false;
            const matchMsg = !!rule.match_message;
            const modeLine =
                rule.match_mode === "regex"
                    ? L.graphMatchModeRegex || "regex"
                    : L.graphMatchModeSubstring || "substring";
            const targetBits = [];
            if (matchPeer) {
                targetBits.push(L.graphMatchPeer || "peer");
            }
            if (matchMsg) {
                targetBits.push(L.graphMatchMessage || "msg");
            }
            const targetLine = targetBits.length ? targetBits.join("+") : L.graphMatchPeer || "peer";
            nodes.push({
                id: rid,
                label: `${scopeLine}\n${targetLine} · ${modeLine}\n${L.rulePrefix || "If"}:\n${terms || "…"}${more}`,
                title: (rule.terms || []).join("\n"),
                level: 1,
                shape: "box",
                margin: 10,
                font: { color: ruleColors.font, multi: true, size: 13 },
                color: {
                    background: ruleColors.background,
                    border: ruleColors.border,
                    highlight: ruleColors,
                },
            });
            edges.push({
                from: "sieve-src",
                to: rid,
                arrows: "to",
                color: { color: "#94a3b8" },
            });

            let outId = "sieve-out-hide";
            let outLabel = L.hide || "Hide";
            let outColor = palette.hide;
            const act = rule.action === "block" ? "hide" : rule.action;
            if (act === "ignore") {
                outId = "sieve-out-ignore";
                outLabel = L.ignore || "Ignore";
                outColor = palette.ignore;
            } else if (act === "banish") {
                outId = "sieve-out-banish";
                outLabel = L.banish || "Banish";
                outColor = palette.banish;
            } else if (act === "folder" && rule.folder_id != null) {
                outId = `sieve-out-folder-${rule.folder_id}`;
                outLabel = `${L.folder || "Folder"}:\n${folderName(rule.folder_id)}`;
                outColor = palette.folder;
            }
            outcomes.add(
                JSON.stringify({
                    id: outId,
                    label: outLabel,
                    bg: outColor.background,
                    bd: outColor.border,
                    fg: outColor.font,
                })
            );
            edges.push({
                from: rid,
                to: outId,
                arrows: "to",
                color: { color: "#64748b" },
            });
        });

        outcomes.forEach((enc) => {
            const o = JSON.parse(enc);
            nodes.push({
                id: o.id,
                label: o.label,
                level: 2,
                shape: "box",
                margin: 12,
                font: { color: o.fg, multi: true },
                color: {
                    background: o.bg,
                    border: o.bd,
                    highlight: { background: o.bg, border: o.bd },
                },
            });
        });

        if (enabled.length === 0) {
            nodes.push({
                id: "sieve-out-none",
                label: L.noRules || "No rules",
                level: 2,
                shape: "box",
                margin: 12,
                font: { color: "#64748b" },
                color: { background: "#f1f5f9", border: "#cbd5e1" },
            });
            edges.push({
                from: "sieve-src",
                to: "sieve-out-none",
                arrows: "to",
                color: { color: "#94a3b8" },
            });
        }

        const data = { nodes: new DataSet(nodes), edges: new DataSet(edges) };
        network = new Network(el, data, {
            layout: {
                hierarchical: {
                    direction: "LR",
                    sortMethod: "directed",
                    levelSeparation: 140,
                    nodeSpacing: 110,
                },
            },
            physics: false,
            interaction: { hover: true, zoomView: true, dragView: true },
            edges: { smooth: { type: "cubicBezier", forceDirection: "horizontal" } as any },
        });
        network.once("stabilizationIterationsDone", () => {
            network?.fit({ animation: false });
        });
    } catch (error) {
        console.warn("SieveFlowNetwork rebuild failed:", error);
        destroyNetwork();
    }
}

onMounted(() => {
    nextTick(() => rebuild());
    window.addEventListener("resize", onResize);
});

onBeforeUnmount(() => {
    window.removeEventListener("resize", onResize);
    if (rebuildTimer != null) {
        clearTimeout(rebuildTimer);
        rebuildTimer = null;
    }
    if (resizeRaf != null) {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = null;
    }
    destroyNetwork();
});

defineExpose({ rebuild, scheduleRebuild });
</script>

<style scoped>
.sieve-flow-host {
    width: 100%;
    height: min(420px, 55vh);
    min-height: 280px;
}
</style>
