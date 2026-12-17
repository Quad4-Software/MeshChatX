// SPDX-License-Identifier: 0BSD

import { computed } from "vue";
import { useConfigStore } from "../../js/stores/configStore";
import { useIdentityStore } from "../../js/stores/identityStore";
import MicronParser from "../../js/MicronParser";
import Utils from "../../js/Utils";
import { isMicronWasmBundled } from "../../js/MicronWasmLoader";
import {
    formatShortDuration,
    getHashPopoutValue,
    isFailedPageContent,
    sanitizeImagePolicy,
} from "../../js/nomadnet/nomadPageFormat.js";
import { nomadDownloads } from "../../js/nomadnet/nomadDownloadsManager.js";

export function useNomadPageComputeds(options) {
    const {
        t,
        uiI18nRef,
        currentRoute,
        selectedNode,
        nodePagePath,
        nodePageContent,
        pageRenderAborted,
        isLoadingNodePage,
        isCrashTabRendering,
        identifiesOnConnect,
        isCancelledPageContent,
        pageDownloadIds,
        nomadImagePerNodePolicies,
        getNomadImagePolicy,
        nomadMicronWasmReady,
        micronWasmReleaseLabel,
        isShowingNodePageSource,
        wasmBundled,
        lastPageLoadDurationMs,
        lastPageContentBytes,
        selectedNodePath,
        nodePageLoadPhase,
        nodePageProgress,
        pageShellBackground,
    } = options;

    const defaultNodePagePath = computed(() => {
        const p = useConfigStore().config?.nomad_default_page_path;
        return typeof p === "string" && p.startsWith("/page/") ? p : "/page/index.mu";
    });

    const standaloneContextHasActivePage = computed(() => {
        return Boolean(selectedNode.value && nodePagePath.value);
    });

    const selectedNodeIdentifiesOnConnect = computed(() => {
        const hash = selectedNode.value?.destination_hash;
        if (!hash) {
            return false;
        }
        return identifiesOnConnect(hash);
    });

    const standaloneContextCanDownloadPage = computed(() => {
        return Boolean(
            nodePageContent.value &&
            nodePagePath.value &&
            !isFailedPageContent(nodePageContent.value) &&
            !isCancelledPageContent(nodePageContent.value) &&
            !pageRenderAborted.value
        );
    });

    const activePageFileDownloads = computed(() => {
        void nomadDownloads.now;
        const ids = pageDownloadIds.value;
        return nomadDownloads.items.filter(
            (item) => ids.includes(item.id) && (item.status === "downloading" || item.status === "queued")
        );
    });

    const showCancelledPageState = computed(() => {
        if (isLoadingNodePage.value || isCrashTabRendering.value) {
            return false;
        }
        return pageRenderAborted.value || isCancelledPageContent(nodePageContent.value);
    });

    const showEmptyPageState = computed(() => {
        if (isLoadingNodePage.value || isCrashTabRendering.value || showCancelledPageState.value) {
            return false;
        }
        if (isFailedPageContent(nodePageContent.value)) {
            return false;
        }
        return nodePageContent.value == null || nodePageContent.value === "";
    });

    const showPageBusyBanner = computed(() => {
        return isLoadingNodePage.value || isCrashTabRendering.value;
    });

    const pageBusyBannerLine = computed(() => {
        if (isLoadingNodePage.value) {
            return nomadnetPageLoadingLine.value;
        }
        return t("nomadnet.load_phase_default");
    });

    const showCrashTabHost = computed(() => {
        if (!selectedNode.value || !nodePagePath.value) {
            return false;
        }
        if (showCancelledPageState.value) {
            return false;
        }
        if (isFailedPageContent(nodePageContent.value)) {
            return false;
        }
        if (showEmptyPageState.value) {
            return false;
        }
        // Keep the iframe mounted during download/render so it stays warm and dark.
        // Keep the iframe mounted during download/render so it stays warm and dark.
        return true;
    });

    const crashTabPageContent = computed(() => {
        if (isLoadingNodePage.value) {
            return "";
        }
        if (isCancelledPageContent(nodePageContent.value) || isFailedPageContent(nodePageContent.value)) {
            return "";
        }
        return nodePageContent.value || "";
    });

    const canRetryCrashTabRender = computed(() => {
        return Boolean(
            pageRenderAborted.value &&
            nodePageContent.value &&
            !isCancelledPageContent(nodePageContent.value) &&
            !isFailedPageContent(nodePageContent.value)
        );
    });

    const selectedNodeImageLoadingPolicy = computed({
        get() {
            const hash = selectedNode.value?.destination_hash;
            if (!hash) {
                return "inherit";
            }
            const override = nomadImagePerNodePolicies.value[hash];
            return sanitizeImagePolicy(override) || "inherit";
        },
        set(value) {
            const hash = selectedNode.value?.destination_hash;
            if (!hash) {
                return;
            }
            const safe = sanitizeImagePolicy(value) || "inherit";
            const next = { ...nomadImagePerNodePolicies.value };
            if (safe === "inherit") {
                delete next[hash];
            } else {
                next[hash] = safe;
            }
            nomadImagePerNodePolicies.value = next;
        },
    });

    const imagePolicyOptions = computed(() => {
        return [
            {
                value: "inherit",
                label: t("nomadnet.image_loading_policy_inherit"),
            },
            {
                value: "never",
                label: t("nomadnet.image_loading_policy_never_short"),
            },
            {
                value: "manual",
                label: t("nomadnet.image_loading_policy_manual_short"),
            },
            {
                value: "auto",
                label: t("nomadnet.image_loading_policy_auto_short"),
            },
            {
                value: "always",
                label: t("nomadnet.image_loading_policy_always_short"),
            },
        ];
    });

    const selectedNodeImagePolicyLabel = computed(() => {
        const active = imagePolicyOptions.value.find((o) => o.value === selectedNodeImageLoadingPolicy.value);
        return active ? active.label : "";
    });

    const selectedNodeImagesAutoLoad = computed(() => {
        const hash = selectedNode.value?.destination_hash;
        if (!hash) {
            return false;
        }
        return ["auto", "always"].includes(getNomadImagePolicy(hash));
    });

    const nomadMicronWasmFeatureEffective = computed(() => {
        return isMicronWasmBundled() && (useConfigStore().config || {}).nomad_micron_wasm_enabled === true;
    });

    const micronParserGoRepoUrl = computed(() => {
        return "https://github.com/Quad4-Software/micron-parser-go";
    });

    const nomadMicronWasmActive = computed(() => {
        const engineWasm = (useConfigStore().config?.nomad_micron_default_engine || "js") === "wasm";
        return (
            nomadMicronWasmFeatureEffective.value &&
            nomadMicronWasmReady.value === true &&
            typeof globalThis.micronConvert === "function" &&
            engineWasm
        );
    });

    const nomadRenderOptions = computed(() => {
        const c = useConfigStore().config || {};
        const engineWasm = (c.nomad_micron_default_engine || "js") === "wasm";
        return {
            renderMarkdown: c.nomad_render_markdown_enabled !== false,
            renderHtml: c.nomad_render_html_enabled !== false,
            renderPlaintext: c.nomad_render_plaintext_enabled !== false,
            nomadDestinationHash: selectedNode.value?.destination_hash || null,
            nomad_micron_wasm_use:
                nomadMicronWasmFeatureEffective.value && nomadMicronWasmReady.value === true && engineWasm,
            locale: typeof uiI18nRef?.locale === "string" ? uiI18nRef.locale : "en",
        };
    });

    const nomadBrowserRendererChip = computed(() => {
        if (!selectedNode.value || !nodePagePath.value) {
            return null;
        }
        if (isShowingNodePageSource.value) {
            return null;
        }
        const [p] = nodePagePath.value.split("`");
        const pathLower = (p || "").toLowerCase();
        const micronGoRelease = micronWasmReleaseLabel.value || "\u2014";
        const plainChip = (labelKey, detailKey, detailParams) => {
            const detail = detailKey ? t(detailKey, detailParams ?? {}) : "";
            return {
                label: t(labelKey),
                popoverVariant: null,
                tooltipBody: detail,
            };
        };
        if (pathLower.endsWith(".mu")) {
            if (nomadMicronWasmActive.value) {
                return {
                    label: t("nomadnet.renderer_chip_micron_wasm"),
                    popoverVariant: "wasm_active",
                    micronGoRelease,
                };
            }
            const wasmPreferred =
                nomadMicronWasmFeatureEffective.value &&
                (useConfigStore().config?.nomad_micron_default_engine || "js") === "wasm";
            if (wasmPreferred && !nomadMicronWasmReady.value) {
                return {
                    label: t("nomadnet.renderer_chip_micron_js"),
                    popoverVariant: "wasm_pending",
                    micronGoRelease,
                };
            }
            return plainChip("nomadnet.renderer_chip_micron_js", "nomadnet.renderer_hint_micron_js");
        }
        if (pathLower.endsWith(".md")) {
            return plainChip("nomadnet.renderer_chip_markdown", "nomadnet.renderer_hint_markdown");
        }
        if (pathLower.endsWith(".html")) {
            return plainChip("nomadnet.renderer_chip_html", "nomadnet.renderer_hint_html");
        }
        if (pathLower.endsWith(".txt")) {
            return plainChip("nomadnet.renderer_chip_plaintext", "nomadnet.renderer_hint_plaintext");
        }
        return null;
    });

    const nodePagePathIsMicronMu = computed(() => {
        if (!nodePagePath.value) {
            return false;
        }
        const [p] = nodePagePath.value.split("`");
        return (p || "").toLowerCase().endsWith(".mu");
    });

    const showMicronRendererInMobileMenu = computed(() => {
        if (!wasmBundled.value || !selectedNode.value || !nodePagePath.value || isShowingNodePageSource.value) {
            return false;
        }
        return nodePagePathIsMicronMu.value;
    });

    const blockedDestinations = computed(() => {
        return useIdentityStore().blockedDestinations;
    });

    const popoutRouteType = computed(() => {
        if (currentRoute()?.meta?.popoutType) {
            return currentRoute().meta.popoutType;
        }
        return currentRoute()?.query?.popout ?? getHashPopoutValue();
    });

    const isPopoutMode = computed(() => {
        return popoutRouteType.value === "nomad";
    });

    const navbarPageStats = computed(() => {
        if (lastPageLoadDurationMs.value == null || lastPageContentBytes.value == null || !selectedNodePath.value) {
            return null;
        }
        return {
            duration: formatShortDuration(lastPageLoadDurationMs.value),
            sizeLabel: Utils.formatBytes(lastPageContentBytes.value),
        };
    });

    const nomadnetPageLoadingLine = computed(() => {
        const phase = nodePageLoadPhase.value;
        if (!phase) {
            return t("nomadnet.load_phase_default");
        }
        const key = `nomadnet.load_phase_${phase}`;
        const translated = t(key);
        const base =
            typeof translated === "string" && translated !== key ? translated : t("nomadnet.load_phase_default");
        if (nodePageProgress.value > 0 && (phase === "transferring" || phase === "requesting_page")) {
            return `${base} (${nodePageProgress.value}%)`;
        }
        return base;
    });

    const crashTabContentKey = computed(() => {
        // Change detector only. Do not Micron-parse on the shell thread.
        if (!nodePagePath.value || nodePageContent.value == null) {
            return "";
        }
        return `${isShowingNodePageSource.value ? "src" : "page"}:${nodePagePath.value}:${nodePageContent.value.length}`;
    });

    const nomadCrashTabContentClass = computed(() => {
        if (isShowingNodePageSource.value) {
            return "source bg-black";
        }
        if (!nodePagePath.value) {
            return "";
        }
        const [p] = nodePagePath.value.split("`");
        const pl = (p || "").toLowerCase();
        const classes = [];
        if (pl.endsWith(".mu") || pl.endsWith(".md") || pl.endsWith(".html")) {
            classes.push("nomad-page-rich");
        }
        if (pl.endsWith(".html")) {
            classes.push("nomad-page-html-host");
        } else if (pl.endsWith(".md")) {
            classes.push("nomad-markdown-host");
        } else if (pl.endsWith(".mu")) {
            classes.push("bg-black");
        } else {
            classes.push("plaintext-page");
        }
        if (nomadRenderedShellFullBleed.value) {
            classes.push("pad");
            if (nomadShellDark.value) {
                classes.push("nomad-shell-dark");
            }
        }
        return classes.join(" ");
    });

    const nomadCrashTabColor = computed(() => {
        if (isShowingNodePageSource.value) {
            return "#dddddd";
        }
        if (nomadRenderedShellFullBleed.value) {
            return nomadShellDark.value ? "#f3f4f6" : "#111827";
        }
        if (!nodePagePath.value) {
            return "#dddddd";
        }
        const [p] = nodePagePath.value.split("`");
        const pl = (p || "").toLowerCase();
        if (pl.endsWith(".mu")) {
            // Match micron-parser DEFAULT_FG_DARK.
            return "#dddddd";
        }
        return "#f3f4f6";
    });

    const nomadCrashTabBackground = computed(() => {
        // Do not feed pageShellBackground (from shell-background postMessage) back
        // into the iframe. That re-triggered full renders and stuck Loading page.
        if (isShowingNodePageSource.value) {
            return "#000000";
        }
        if (!nodePagePath.value) {
            return "#000000";
        }
        const [p] = nodePagePath.value.split("`");
        const pl = (p || "").toLowerCase();
        if (pl.endsWith(".mu")) {
            const fromHeader = micronHeaderBackgroundCss.value;
            if (fromHeader) {
                return fromHeader;
            }
            return "#000000";
        }
        if (pl.endsWith(".txt") || !pl.includes(".")) {
            return "#000000";
        }
        return "transparent";
    });

    const micronHeaderBackgroundCss = computed(() => {
        if (!nodePageContent.value || typeof nodePageContent.value !== "string") {
            return null;
        }
        if (!nodePagePath.value) {
            return null;
        }
        const [p] = nodePagePath.value.split("`");
        if (!(p || "").toLowerCase().endsWith(".mu")) {
            return null;
        }
        try {
            const { bg } = MicronParser.prototype.parseHeaderTags.call(null, nodePageContent.value);
            if (!bg || bg === "default") {
                return null;
            }
            return MicronParser.prototype.colorToCss.call(null, bg);
        } catch (e) {
            console.warn("nomadnet: parse micron #!bg= failed", e);
        }
        return null;
    });

    const hasPageLoadFailed = computed(() => {
        if (isLoadingNodePage.value) {
            return false;
        }
        if (!selectedNode.value) {
            return false;
        }
        return isFailedPageContent(nodePageContent.value);
    });

    const nodeContainerOverflowClass = computed(() => {
        // The rendered page lives in the crash-tab frame and scrolls
        // inside itself. If the shell container stays scrollable here,
        // padding and subpixel layout can make it a hair taller than its
        // slot and surface a second slider next to the frame's (and the
        // fixed frame tracks the oversized host rect). Keep scrolling
        // only for the state banners, which are real flow content.
        const stateShown =
            showPageBusyBanner.value ||
            showCancelledPageState.value ||
            isFailedPageContent(nodePageContent.value) ||
            showEmptyPageState.value;
        if (showCrashTabHost.value && !stateShown) {
            return "overflow-y-hidden";
        }
        return "overflow-y-auto";
    });

    const nodeContainerShellStyle = computed(() => {
        if (nomadRenderedShellFullBleed.value && pageShellBackground.value) {
            return {
                background: pageShellBackground.value,
            };
        }
        const muBg = micronHeaderBackgroundCss.value;
        if (muBg) {
            return {
                background: muBg,
            };
        }
        return null;
    });

    const nomadShellDark = computed(() => {
        if (!nomadRenderedShellFullBleed.value) {
            return true;
        }
        const bg = pageShellBackground.value;
        if (!bg || typeof bg !== "string") {
            return false;
        }
        const lower = bg.toLowerCase().replace(/\s/g, "");
        if (lower === "#000" || lower === "#000000" || lower === "black" || lower === "rgb(0,0,0)") {
            return true;
        }
        const rgbMatch = lower.match(/^rgba?\((\d+),(\d+),(\d+)/);
        if (rgbMatch) {
            const r = Number(rgbMatch[1]);
            const g = Number(rgbMatch[2]);
            const b = Number(rgbMatch[3]);
            const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            return luminance < 0.45;
        }
        return false;
    });

    const nomadRenderedShellFullBleed = computed(() => {
        if (!nodePagePath.value || isShowingNodePageSource.value) {
            return false;
        }
        if (isLoadingNodePage.value) {
            return false;
        }
        if (isFailedPageContent(nodePageContent.value) || isCancelledPageContent(nodePageContent.value)) {
            return false;
        }
        if (pageRenderAborted.value) {
            return false;
        }
        const [p] = nodePagePath.value.split("`");
        if ((p || "").toLowerCase().endsWith(".mu")) {
            return false;
        }
        return true;
    });

    return {
        defaultNodePagePath,
        standaloneContextHasActivePage,
        selectedNodeIdentifiesOnConnect,
        standaloneContextCanDownloadPage,
        activePageFileDownloads,
        showCancelledPageState,
        showEmptyPageState,
        showPageBusyBanner,
        pageBusyBannerLine,
        showCrashTabHost,
        crashTabPageContent,
        canRetryCrashTabRender,
        selectedNodeImageLoadingPolicy,
        imagePolicyOptions,
        selectedNodeImagePolicyLabel,
        selectedNodeImagesAutoLoad,
        nomadMicronWasmFeatureEffective,
        micronParserGoRepoUrl,
        nomadMicronWasmActive,
        nomadRenderOptions,
        nomadBrowserRendererChip,
        nodePagePathIsMicronMu,
        showMicronRendererInMobileMenu,
        blockedDestinations,
        popoutRouteType,
        isPopoutMode,
        navbarPageStats,
        nomadnetPageLoadingLine,
        crashTabContentKey,
        nomadCrashTabContentClass,
        nomadCrashTabColor,
        nomadCrashTabBackground,
        micronHeaderBackgroundCss,
        hasPageLoadFailed,
        nodeContainerOverflowClass,
        nodeContainerShellStyle,
        nomadShellDark,
        nomadRenderedShellFullBleed,
    };
}
