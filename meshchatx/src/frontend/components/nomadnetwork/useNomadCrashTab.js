// SPDX-License-Identifier: 0BSD

import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, ref, watch } from "vue";
import { nomadCrashTabRendererUrl, NOMAD_CRASH_TAB_CHANNEL } from "../../js/nomadCrashTabShell";
import { getNomadDisplayMode, NOMAD_DISPLAY_MODE_EVENT } from "../../js/nomadDisplayMode";
import { readTextFromClipboard } from "../../js/clipboardUtils";
import ContextMenuItem from "../contextmenu/ContextMenuItem.vue";
import ContextMenuPanel from "../contextmenu/ContextMenuPanel.vue";
import MaterialDesignIcon from "../MaterialDesignIcon.vue";

export function useNomadCrashTab(props, emit) {
    const WATCHDOG_MS = 12000;
    const PING_INTERVAL_MS = 2000;
    /**
     * A frame whose boot never posts ready poisons every render until a manual
     * reload. Retry the boot a few times before surfacing the crash overlay.
     */
    const FRAME_BOOT_WATCHDOG_MS = 8000;
    const MAX_FRAME_BOOT_RETRIES = 2;
    /**
     * Coalesced wake after a freeze often skips the 1s watchdog ticks. Silence
     * larger than this is a stall, not a live hang.
     */
    const WATCHDOG_STALL_MS = 20000;
    /** Wall-clock cap for one paint. Ping liveness alone cannot clear a hung import. */
    const RENDER_DEADLINE_MS = 20000;
    const RENDER_DEADLINE_MIN_RESUME_MS = 1000;
    /**
     * Transition or animation property names that can move or resize the host
     * slot without producing a resize or scroll event. Filtered so paint-only
     * transitions (color, opacity) never start the rect poll.
     */
    const GEOMETRY_TRANSITION_RE =
        /transform|translate|scale|rotate|inset|^top$|^left$|^right$|^bottom$|width|height|margin|padding|gap|flex|grid/;
    /** How long the rect poll keeps running after the last geometry transition. */
    const RECT_POLL_TAIL_MS = 700;

    /**
     * In-frame touch gestures forwarded by the renderer. Touches inside the
     * sandboxed frame never reach the shell document, so the frame detects edge
     * swipe-back and pull-to-refresh itself and posts progress here.
     */
    const NAV_GESTURE_MESSAGE_TYPES = {
        "nav-swipe-back-progress": { kind: "swipe-back", phase: "progress" },
        "nav-swipe-back-end": { kind: "swipe-back", phase: "end" },
        "nav-swipe-back-cancel": { kind: "swipe-back", phase: "cancel" },
        "nav-pull-progress": { kind: "pull", phase: "progress" },
        "nav-pull-end": { kind: "pull", phase: "end" },
        "nav-pull-cancel": { kind: "pull", phase: "cancel" },
    };

    const hostEl = ref(null);
    const frame = ref(null);

    const frameSrc = ref(nomadCrashTabRendererUrl());
    const frameAllow = typeof navigator !== "undefined" && navigator.userAgentData ? "local-network-access" : "";
    const status = ref("loading");
    const frameGeneration = ref(0);
    const pendingPingId = ref(0);
    const lastPongAt = ref(0);
    const frameReady = ref(false);
    const framePainted = ref(false);
    const watchdogTimer = ref(null);
    const pingTimer = ref(null);
    const renderEpoch = ref(0);
    const pushRenderQueued = ref(false);
    const skipRenderUntilPropChange = ref(false);
    const renderDeadlineTimer = ref(null);
    const lastPostedRenderKey = ref("");
    const chromePushQueued = ref(false);
    const livenessPaused = ref(false);
    const renderDeadlineParked = ref(false);
    const renderDeadlineRemainingMs = ref(0);
    const renderDeadlineArmedAt = ref(0);
    const bootWatchdogTimer = ref(null);
    const frameBootRetries = ref(0);
    const pendingTextRequestId = ref(0);
    const pendingTextRequests = ref({});
    const fieldContextMenu = ref({
        show: false,
        justOpened: false,
        x: 0,
        y: 0,
    });
    const frameRect = ref({ left: 0, top: 0, width: 0, height: 0 });

    let displayModeMedia = null;
    let rectObserver = null;
    let rectPollUntil = 0;
    let rectPollRaf = null;

    const frameStyle = computed(() => {
        const bg = props.background && props.background !== "transparent" ? props.background : "#000000";
        const show = props.reveal && framePainted.value && status.value !== "rendering" && status.value !== "loading";
        const rect = frameRect.value;
        return {
            position: "fixed",
            left: `${rect.left}px`,
            top: `${rect.top}px`,
            width: `${rect.width}px`,
            height: `${rect.height}px`,
            backgroundColor: bg,
            opacity: show ? "1" : "0",
            visibility: frameVisible.value ? "visible" : "hidden",
            pointerEvents: frameVisible.value && props.reveal ? "auto" : "none",
        };
    });

    const frameVisible = computed(() => {
        return (
            props.active &&
            status.value !== "hung" &&
            status.value !== "crashed" &&
            frameRect.value.width > 0 &&
            frameRect.value.height > 0
        );
    });

    const crashTabTitle = computed(() => props.path || "Nomad");

    const renderOptionsKey = computed(() => {
        try {
            return JSON.stringify(props.renderOptions || {});
        } catch {
            return "";
        }
    });

    const pagePartialsKey = computed(() => {
        try {
            return JSON.stringify(props.pagePartials || {});
        } catch {
            return "";
        }
    });

    const contentRenderKey = computed(() => {
        return [
            props.path || "",
            props.showSource ? "1" : "0",
            props.content || "",
            renderOptionsKey.value,
            pagePartialsKey.value,
        ].join("\u0001");
    });

    /**
     * postMessage requires the structured clone algorithm. Vue reactive
     * proxies in pagePartials / renderOptions are not cloneable.
     */
    function toCloneableMessage(msg) {
        if (typeof structuredClone === "function") {
            try {
                return structuredClone({ channel: NOMAD_CRASH_TAB_CHANNEL, ...msg });
            } catch {
                // Fall through to JSON for Proxy-backed objects.
            }
        }
        try {
            return JSON.parse(JSON.stringify({ channel: NOMAD_CRASH_TAB_CHANNEL, ...msg }));
        } catch {
            return null;
        }
    }

    function onDisplayModeChanged() {
        pushDisplayMode();
    }

    function pushDisplayMode() {
        // The toggle only exists below 768px. Larger screens keep the
        // historical clipped layout, so tell the frame the mode is off.
        const small =
            typeof window !== "undefined" &&
            typeof window.matchMedia === "function" &&
            window.matchMedia("(max-width: 767px)").matches;
        const mode = small ? getNomadDisplayMode() : "off";
        postToFrame({ type: "display-mode", mode });
    }

    function postToFrame(msg) {
        const frameEl = frame.value;
        if (!frameEl || !frameEl.contentWindow) {
            return false;
        }
        const payload = toCloneableMessage(msg);
        if (!payload) {
            return false;
        }
        // Opaque-origin targets only accept "*" as targetOrigin (HTML postMessage).
        // Receive-side still requires event.origin === "null".
        frameEl.contentWindow.postMessage(payload, "*");
        return true;
    }

    function onFrameLoad() {
        // Readiness comes from the frame's "ready" postMessage. The iframe load
        // event can fire after that and must not clobber frameReady / cancel a
        // pending nextTick pushRender (that left Loading page stuck forever).
        lastPongAt.value = Date.now();
    }

    function schedulePushRender() {
        if (pushRenderQueued.value) {
            return;
        }
        pushRenderQueued.value = true;
        queueMicrotask(() => {
            pushRenderQueued.value = false;
            pushRender();
        });
    }

    function schedulePushChrome() {
        if (chromePushQueued.value) {
            return;
        }
        chromePushQueued.value = true;
        queueMicrotask(() => {
            chromePushQueued.value = false;
            pushChrome();
        });
    }

    function pushChrome() {
        if (!frameReady.value || skipRenderUntilPropChange.value) {
            return;
        }
        if (props.content == null || props.content === "") {
            return;
        }
        // Full paint still pending: chrome rides along with the next render.
        if (status.value === "rendering" || status.value === "loading") {
            return;
        }
        postToFrame({
            type: "chrome",
            className: props.contentClass || "",
            color: props.color || "#dddddd",
            background: props.background || "#000000",
            showSource: props.showSource === true,
        });
    }

    function isDocumentHidden() {
        if (typeof document === "undefined") {
            return false;
        }
        if (document.visibilityState === "hidden") {
            return true;
        }
        return document.hidden === true;
    }

    function onVisibilityChange() {
        if (isDocumentHidden()) {
            pauseLivenessForBackground();
            return;
        }
        resumeLivenessFromBackground();
    }

    function onPageFreeze() {
        pauseLivenessForBackground();
    }

    function onPageResume() {
        if (isDocumentHidden()) {
            return;
        }
        resumeLivenessFromBackground();
    }

    function pauseLivenessForBackground() {
        if (livenessPaused.value) {
            parkRenderDeadline();
            stopWatchdog();
            return;
        }
        livenessPaused.value = true;
        stopWatchdog();
        parkRenderDeadline();
    }

    function resumeLivenessFromBackground() {
        livenessPaused.value = false;
        lastPongAt.value = Date.now();
        if (props.active) {
            startWatchdog();
            pingNow();
        }
        unparkRenderDeadline();
    }

    function clearRenderDeadline() {
        if (renderDeadlineTimer.value != null) {
            clearTimeout(renderDeadlineTimer.value);
            renderDeadlineTimer.value = null;
        }
        renderDeadlineParked.value = false;
        renderDeadlineRemainingMs.value = 0;
        renderDeadlineArmedAt.value = 0;
    }

    function parkRenderDeadline() {
        if (renderDeadlineTimer.value != null) {
            clearTimeout(renderDeadlineTimer.value);
            renderDeadlineTimer.value = null;
            const elapsed = Date.now() - (renderDeadlineArmedAt.value || Date.now());
            const left = (renderDeadlineRemainingMs.value || RENDER_DEADLINE_MS) - elapsed;
            renderDeadlineRemainingMs.value = Math.max(RENDER_DEADLINE_MIN_RESUME_MS, left);
            renderDeadlineParked.value = true;
            return;
        }
        if (status.value === "rendering" || status.value === "loading") {
            renderDeadlineParked.value = true;
            if (!renderDeadlineRemainingMs.value) {
                renderDeadlineRemainingMs.value = RENDER_DEADLINE_MS;
            }
        }
    }

    function unparkRenderDeadline() {
        if (!renderDeadlineParked.value) {
            return;
        }
        renderDeadlineParked.value = false;
        if (status.value !== "rendering" && status.value !== "loading") {
            renderDeadlineRemainingMs.value = 0;
            return;
        }
        armRenderDeadline(renderDeadlineRemainingMs.value || RENDER_DEADLINE_MS);
    }

    function armRenderDeadline(timeoutMs) {
        clearRenderDeadline();
        const wait = timeoutMs == null ? RENDER_DEADLINE_MS : timeoutMs;
        renderDeadlineRemainingMs.value = wait;
        if (livenessPaused.value || isDocumentHidden() || !props.active) {
            renderDeadlineParked.value = true;
            return;
        }
        const epoch = renderEpoch.value;
        renderDeadlineArmedAt.value = Date.now();
        renderDeadlineTimer.value = setTimeout(() => {
            renderDeadlineTimer.value = null;
            if (epoch !== renderEpoch.value) {
                return;
            }
            if (status.value !== "rendering" && status.value !== "loading") {
                return;
            }
            if (livenessPaused.value || isDocumentHidden() || !props.active) {
                renderDeadlineParked.value = true;
                if (!renderDeadlineRemainingMs.value) {
                    renderDeadlineRemainingMs.value = RENDER_DEADLINE_MS;
                }
                return;
            }
            status.value = "hung";
            framePainted.value = false;
            emit("hung");
        }, wait);
    }

    function pushRender() {
        if (skipRenderUntilPropChange.value) {
            return;
        }
        if (!frameReady.value) {
            // Content is waiting on a frame that has not posted ready yet.
            if (props.content && status.value === "loading") {
                armRenderDeadline();
            }
            return;
        }
        if (props.content == null || props.content === "") {
            framePainted.value = false;
            lastPostedRenderKey.value = "";
            clearRenderDeadline();
            postToFrame({ type: "clear" });
            status.value = "ready";
            // Do not emit render-done for clears. That raced with
            // beginCrashTabRenderWait and could clear the busy banner early,
            // or interact badly with a following real render.
            return;
        }
        const renderKey = contentRenderKey.value;
        if (renderKey === lastPostedRenderKey.value && status.value === "ready" && framePainted.value) {
            pushChrome();
            emit("render-done");
            return;
        }
        renderEpoch.value += 1;
        const epoch = renderEpoch.value;
        framePainted.value = false;
        status.value = "rendering";
        lastPongAt.value = Date.now();
        lastPostedRenderKey.value = renderKey;
        emit("render-started");
        armRenderDeadline();
        // Let the shell paint the loading banner before heavy iframe work.
        nextTick(() => {
            if (skipRenderUntilPropChange.value || epoch !== renderEpoch.value) {
                return;
            }
            const posted = postToFrame({
                type: "render",
                path: props.path || "",
                content: props.content || "",
                showSource: props.showSource === true,
                pagePartials: props.pagePartials || {},
                renderOptions: props.renderOptions || {},
                className: props.contentClass || "",
                color: props.color || "#dddddd",
                background: props.background || "#000000",
            });
            if (!posted) {
                clearRenderDeadline();
                status.value = "crashed";
                emit("hung");
            }
        });
    }

    function onWindowMessage(event) {
        const frameEl = frame.value;
        if (!frameEl || event.source !== frameEl.contentWindow) {
            return;
        }
        // Opaque sandboxed renderer posts with origin "null".
        if (event.origin !== "null") {
            return;
        }
        const data = event.data;
        if (!data || data.channel !== NOMAD_CRASH_TAB_CHANNEL) {
            return;
        }
        if (data.type === "ready") {
            frameReady.value = true;
            frameBootRetries.value = 0;
            clearBootWatchdog();
            lastPostedRenderKey.value = "";
            clearRenderDeadline();
            status.value = skipRenderUntilPropChange.value ? "aborted" : "ready";
            lastPongAt.value = Date.now();
            pushDisplayMode();
            emit("ready");
            schedulePushRender();
            return;
        }
        if (data.type === "page-text") {
            const pending = pendingTextRequests.value[data.id];
            if (pending) {
                delete pendingTextRequests.value[data.id];
                clearTimeout(pending.timer);
                pending.resolve(typeof data.text === "string" ? data.text : "");
            }
            return;
        }
        if (data.type === "pong") {
            lastPongAt.value = Date.now();
            // A live ping is not a successful paint. Recover only if we
            // already showed a page and the sandbox stalled briefly.
            if (status.value === "hung" && framePainted.value) {
                status.value = "ready";
            }
            return;
        }
        if (data.type === "render-started") {
            if (skipRenderUntilPropChange.value) {
                return;
            }
            status.value = "rendering";
            lastPongAt.value = Date.now();
            return;
        }
        if (data.type === "render-done") {
            if (skipRenderUntilPropChange.value) {
                return;
            }
            clearRenderDeadline();
            status.value = "ready";
            framePainted.value = true;
            lastPongAt.value = Date.now();
            emit("render-done");
            emit("partials", Array.isArray(data.partials) ? data.partials : []);
            emit("images", Array.isArray(data.images) ? data.images : []);
            return;
        }
        if (data.type === "render-error") {
            if (skipRenderUntilPropChange.value) {
                return;
            }
            clearRenderDeadline();
            status.value = "crashed";
            framePainted.value = false;
            emit("hung");
            return;
        }
        if (data.type === "shell-background") {
            emit("shell-background", data.background || null);
            return;
        }
        if (data.type === "aborted") {
            clearRenderDeadline();
            status.value = "aborted";
            framePainted.value = false;
            // abortRender already emitted. Ignore the frame echo after hard cancel.
            if (!skipRenderUntilPropChange.value) {
                emit("aborted");
            }
            return;
        }
        if (data.type === "navigate") {
            emit("navigate", {
                kind: data.kind,
                url: data.url,
                fields: data.fields,
                fieldSpec: data.fieldSpec,
                button: data.button,
                ctrlKey: data.ctrlKey,
                metaKey: data.metaKey,
            });
        }
        if (data.type === "field-contextmenu") {
            openFieldContextMenu(data);
            return;
        }
        if (data.type === "page-contextmenu") {
            forwardPageContextMenu(data);
            return;
        }
        if (NAV_GESTURE_MESSAGE_TYPES[data.type]) {
            forwardNavGesture(NAV_GESTURE_MESSAGE_TYPES[data.type], data);
            return;
        }
        if (data.type === "images-added") {
            emit("images-added", Array.isArray(data.images) ? data.images : []);
            return;
        }
        if (data.type === "image-action") {
            emit("image-action", {
                action: data.action,
                index: data.index,
                url: data.url,
                alt: data.alt,
                w: data.w,
                h: data.h,
                size: data.size,
                key: data.key,
                align: data.align,
                profile: data.profile,
                dataUrl: data.dataUrl,
            });
        }
    }

    function setImage(index, state, payload = {}) {
        postToFrame({ type: "set-image", index, state, ...payload });
    }

    function frameOffsetCoords(data) {
        const frameEl = frame.value;
        const rect =
            frameEl && typeof frameEl.getBoundingClientRect === "function" ? frameEl.getBoundingClientRect() : null;
        return {
            x: Math.round((rect ? rect.left : 0) + (Number(data.x) || 0)),
            y: Math.round((rect ? rect.top : 0) + (Number(data.y) || 0)),
        };
    }

    function forwardPageContextMenu(data) {
        const { x, y } = frameOffsetCoords(data);
        emit("contextmenu", { clientX: x, clientY: y });
    }

    function forwardNavGesture(gesture, data) {
        // Stale input must not drive the live page: a gesture from an
        // inactive tab or a hung/crashed renderer is dropped here. The
        // frame only posts distances it measured against its own document,
        // so no further validation is needed on this side of the channel.
        if (!props.active || status.value === "hung" || status.value === "crashed") {
            return;
        }
        emit("nav-gesture", {
            kind: gesture.kind,
            phase: gesture.phase,
            distance: Number(data.distance) || 0,
        });
    }

    function openFieldContextMenu(data) {
        const { x, y } = frameOffsetCoords(data);
        fieldContextMenu.value = {
            show: true,
            justOpened: true,
            x,
            y,
        };
        setTimeout(() => {
            fieldContextMenu.value.justOpened = false;
        }, 50);
    }

    async function pasteIntoFrameField() {
        fieldContextMenu.value.show = false;
        const res = await readTextFromClipboard();
        let text = res.ok ? res.text : null;
        if (text == null) {
            const bridge = typeof window !== "undefined" ? window.MeshChatXAndroid : null;
            if (bridge && typeof bridge.getClipboardText === "function") {
                try {
                    text = bridge.getClipboardText();
                } catch {
                    text = null;
                }
            }
        }
        if (text == null || text === "") {
            return;
        }
        postToFrame({ type: "paste-text", text });
    }

    function pingNow() {
        if (!props.active || !frameReady.value) {
            return;
        }
        if (livenessPaused.value || isDocumentHidden()) {
            return;
        }
        pendingPingId.value += 1;
        postToFrame({ type: "ping", id: pendingPingId.value });
    }

    function checkWatchdog() {
        if (!props.active || !frameReady.value) {
            return;
        }
        if (livenessPaused.value || isDocumentHidden()) {
            return;
        }
        if (status.value !== "ready") {
            return;
        }
        const silentMs = Date.now() - lastPongAt.value;
        if (silentMs <= WATCHDOG_MS) {
            return;
        }
        if (silentMs > WATCHDOG_STALL_MS) {
            lastPongAt.value = Date.now();
            pingNow();
            return;
        }
        if (status.value !== "hung") {
            clearRenderDeadline();
            status.value = "hung";
            emit("hung");
        }
    }

    function startWatchdog() {
        stopWatchdog();
        if (!props.active || livenessPaused.value || isDocumentHidden()) {
            return;
        }
        lastPongAt.value = Date.now();
        pingTimer.value = setInterval(() => {
            pingNow();
        }, PING_INTERVAL_MS);
        watchdogTimer.value = setInterval(() => {
            checkWatchdog();
        }, 1000);
    }

    function stopWatchdog() {
        if (pingTimer.value != null) {
            clearInterval(pingTimer.value);
            pingTimer.value = null;
        }
        if (watchdogTimer.value != null) {
            clearInterval(watchdogTimer.value);
            watchdogTimer.value = null;
        }
    }

    function updateFrameRect() {
        const host = hostEl.value;
        const rect = host && typeof host.getBoundingClientRect === "function" ? host.getBoundingClientRect() : null;
        const next = rect
            ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
            : { left: 0, top: 0, width: 0, height: 0 };
        const prev = frameRect.value;
        // Skip the write when nothing moved. Assigning a fresh object in
        // updated() would re-render and loop forever on identical rects.
        if (
            next.left === prev.left &&
            next.top === prev.top &&
            next.width === prev.width &&
            next.height === prev.height
        ) {
            return;
        }
        frameRect.value = next;
    }

    function setupFrameRectTracking() {
        const host = hostEl.value;
        if (typeof window === "undefined" || !host) {
            return;
        }
        if (typeof ResizeObserver === "function") {
            rectObserver = new ResizeObserver(() => updateFrameRect());
            rectObserver.observe(host);
            rectObserver.observe(document.documentElement);
        }
        window.addEventListener("resize", updateFrameRect);
        document.addEventListener("scroll", updateFrameRect, true);
        document.addEventListener("transitionrun", onGeometryTransition, true);
        document.addEventListener("animationstart", onGeometryTransition, true);
    }

    function teardownFrameRectTracking() {
        if (rectObserver) {
            rectObserver.disconnect();
            rectObserver = null;
        }
        rectPollUntil = 0;
        if (rectPollRaf != null && typeof cancelAnimationFrame === "function") {
            cancelAnimationFrame(rectPollRaf);
            rectPollRaf = null;
        }
        if (typeof window !== "undefined") {
            window.removeEventListener("resize", updateFrameRect);
        }
        if (typeof document !== "undefined") {
            document.removeEventListener("scroll", updateFrameRect, true);
            document.removeEventListener("transitionrun", onGeometryTransition, true);
            document.removeEventListener("animationstart", onGeometryTransition, true);
        }
    }

    function onGeometryTransition(event) {
        const prop = event ? event.propertyName : null;
        if (prop != null && !GEOMETRY_TRANSITION_RE.test(prop)) {
            return;
        }
        rectPollUntil = Date.now() + RECT_POLL_TAIL_MS;
        if (rectPollRaf != null) {
            return;
        }
        const step = () => {
            rectPollRaf = null;
            if (Date.now() >= (rectPollUntil || 0)) {
                return;
            }
            updateFrameRect();
            rectPollRaf = requestAnimationFrame(step);
        };
        rectPollRaf = requestAnimationFrame(step);
    }

    function clearBootWatchdog() {
        if (bootWatchdogTimer.value != null) {
            clearTimeout(bootWatchdogTimer.value);
            bootWatchdogTimer.value = null;
        }
    }

    function armBootWatchdog() {
        clearBootWatchdog();
        bootWatchdogTimer.value = setTimeout(() => {
            bootWatchdogTimer.value = null;
            if (frameReady.value) {
                return;
            }
            if (livenessPaused.value || isDocumentHidden() || !props.active) {
                // Retry the boot once the tab returns instead of firing
                // reloads into a frozen frame.
                armBootWatchdog();
                return;
            }
            if (frameBootRetries.value >= MAX_FRAME_BOOT_RETRIES) {
                // Boot retries exhausted: the frame genuinely cannot boot.
                if (status.value === "loading" || status.value === "rendering") {
                    status.value = "hung";
                    framePainted.value = false;
                    emit("hung");
                }
                return;
            }
            frameBootRetries.value += 1;
            reloadFrame();
        }, FRAME_BOOT_WATCHDOG_MS);
    }

    function reloadFrame() {
        clearRenderDeadline();
        status.value = "loading";
        frameReady.value = false;
        framePainted.value = false;
        lastPostedRenderKey.value = "";
        frameSrc.value = `${nomadCrashTabRendererUrl()}?t=${Date.now()}`;
        frameGeneration.value += 1;
        lastPongAt.value = Date.now();
        armBootWatchdog();
    }

    function abortRender() {
        renderEpoch.value += 1;
        skipRenderUntilPropChange.value = true;
        framePainted.value = false;
        lastPostedRenderKey.value = "";
        clearRenderDeadline();
        postToFrame({ type: "abort" });
        // Hard cancel: tear down the sandboxed renderer process/context.
        reloadFrame();
        status.value = "aborted";
        emit("render-done");
        emit("aborted");
    }

    function setPartialHtml(partialId, html) {
        if (skipRenderUntilPropChange.value) {
            return;
        }
        postToFrame({ type: "set-partial", id: partialId, html: html || "" });
    }

    function getPageText(timeoutMs = 3000) {
        return new Promise((resolve) => {
            if (!frameReady.value) {
                resolve("");
                return;
            }
            pendingTextRequestId.value += 1;
            const id = pendingTextRequestId.value;
            const timer = setTimeout(() => {
                delete pendingTextRequests.value[id];
                resolve("");
            }, timeoutMs);
            pendingTextRequests.value[id] = { resolve, timer };
            if (!postToFrame({ type: "extract-text", id })) {
                delete pendingTextRequests.value[id];
                clearTimeout(timer);
                resolve("");
            }
        });
    }

    watch(
        () => props.path,
        () => {
            skipRenderUntilPropChange.value = false;
            schedulePushRender();
        }
    );
    watch(
        () => props.content,
        () => {
            skipRenderUntilPropChange.value = false;
            schedulePushRender();
        }
    );
    watch(
        () => props.showSource,
        () => {
            skipRenderUntilPropChange.value = false;
            schedulePushRender();
        }
    );
    watch(renderOptionsKey, () => {
        skipRenderUntilPropChange.value = false;
        schedulePushRender();
    });
    watch(pagePartialsKey, () => {
        skipRenderUntilPropChange.value = false;
        schedulePushRender();
    });
    watch(
        () => props.contentClass,
        () => {
            schedulePushChrome();
        }
    );
    watch(
        () => props.color,
        () => {
            schedulePushChrome();
        }
    );
    watch(
        () => props.background,
        () => {
            schedulePushChrome();
        }
    );
    watch(
        () => props.active,
        (isActive) => {
            if (isActive && !livenessPaused.value && !isDocumentHidden()) {
                startWatchdog();
                unparkRenderDeadline();
            } else {
                stopWatchdog();
                parkRenderDeadline();
            }
            nextTick(() => updateFrameRect());
        }
    );

    onMounted(() => {
        window.addEventListener("message", onWindowMessage);
        window.addEventListener("visibilitychange", onVisibilityChange);
        window.addEventListener(NOMAD_DISPLAY_MODE_EVENT, onDisplayModeChanged);
        setupFrameRectTracking();
        updateFrameRect();
        if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
            displayModeMedia = window.matchMedia("(max-width: 767px)");
            if (typeof displayModeMedia.addEventListener === "function") {
                displayModeMedia.addEventListener("change", onDisplayModeChanged);
            }
        }
        if (typeof document !== "undefined") {
            document.addEventListener("freeze", onPageFreeze);
            document.addEventListener("resume", onPageResume);
        }
        if (isDocumentHidden()) {
            pauseLivenessForBackground();
        } else if (props.active) {
            startWatchdog();
        }
        if (!frameReady.value) {
            armBootWatchdog();
        }
        if (props.content && status.value === "loading") {
            armRenderDeadline();
        }
    });

    onUpdated(() => {
        updateFrameRect();
    });

    onBeforeUnmount(() => {
        window.removeEventListener("message", onWindowMessage);
        window.removeEventListener("visibilitychange", onVisibilityChange);
        window.removeEventListener(NOMAD_DISPLAY_MODE_EVENT, onDisplayModeChanged);
        if (displayModeMedia && typeof displayModeMedia.removeEventListener === "function") {
            displayModeMedia.removeEventListener("change", onDisplayModeChanged);
        }
        displayModeMedia = null;
        teardownFrameRectTracking();
        if (typeof document !== "undefined") {
            document.removeEventListener("freeze", onPageFreeze);
            document.removeEventListener("resume", onPageResume);
        }
        stopWatchdog();
        clearRenderDeadline();
        clearBootWatchdog();
        for (const pending of Object.values(pendingTextRequests.value)) {
            clearTimeout(pending.timer);
            pending.resolve("");
        }
        pendingTextRequests.value = {};
    });

    return {
        toCloneableMessage,
        onDisplayModeChanged,
        pushDisplayMode,
        postToFrame,
        onFrameLoad,
        schedulePushRender,
        schedulePushChrome,
        pushChrome,
        isDocumentHidden,
        onVisibilityChange,
        onPageFreeze,
        onPageResume,
        pauseLivenessForBackground,
        resumeLivenessFromBackground,
        clearRenderDeadline,
        parkRenderDeadline,
        unparkRenderDeadline,
        armRenderDeadline,
        pushRender,
        onWindowMessage,
        setImage,
        frameOffsetCoords,
        forwardPageContextMenu,
        forwardNavGesture,
        openFieldContextMenu,
        pasteIntoFrameField,
        pingNow,
        checkWatchdog,
        startWatchdog,
        stopWatchdog,
        updateFrameRect,
        setupFrameRectTracking,
        teardownFrameRectTracking,
        onGeometryTransition,
        clearBootWatchdog,
        armBootWatchdog,
        reloadFrame,
        abortRender,
        setPartialHtml,
        getPageText,
        WATCHDOG_MS,
        PING_INTERVAL_MS,
        FRAME_BOOT_WATCHDOG_MS,
        MAX_FRAME_BOOT_RETRIES,
        WATCHDOG_STALL_MS,
        RENDER_DEADLINE_MS,
        RENDER_DEADLINE_MIN_RESUME_MS,
        GEOMETRY_TRANSITION_RE,
        RECT_POLL_TAIL_MS,
        NAV_GESTURE_MESSAGE_TYPES,
        hostEl,
        frame,
        frameSrc,
        frameAllow,
        status,
        frameGeneration,
        pendingPingId,
        lastPongAt,
        frameReady,
        framePainted,
        watchdogTimer,
        pingTimer,
        renderEpoch,
        pushRenderQueued,
        skipRenderUntilPropChange,
        renderDeadlineTimer,
        lastPostedRenderKey,
        chromePushQueued,
        livenessPaused,
        renderDeadlineParked,
        renderDeadlineRemainingMs,
        renderDeadlineArmedAt,
        bootWatchdogTimer,
        frameBootRetries,
        pendingTextRequestId,
        pendingTextRequests,
        fieldContextMenu,
        frameRect,
        displayModeMedia,
        rectObserver,
        rectPollUntil,
        rectPollRaf,
        frameStyle,
        frameVisible,
        crashTabTitle,
        renderOptionsKey,
        pagePartialsKey,
        contentRenderKey,
    };
}
