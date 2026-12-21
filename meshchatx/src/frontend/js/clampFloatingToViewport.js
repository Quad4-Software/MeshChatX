// SPDX-License-Identifier: 0BSD

import { ref, watch } from "vue";

export function useAnchoredDropdown(trigger, panel, close, align = "right") {
    const panelStyle = ref({});
    const caretStyle = ref(null);
    const opensUp = ref(false);

    watch(
        panel,
        (el, _, cleanup) => {
            if (!el) return;
            function position() {
                if (!trigger.value) return;
                const rect = trigger.value.getBoundingClientRect();
                const width = el.offsetWidth;
                const above = rect.top - 16;
                const below = window.innerHeight - rect.bottom - 16;
                opensUp.value = above > below && el.scrollHeight + 2 > below;
                const edge = opensUp.value ? rect.top - 8 : rect.bottom + 8;
                const x = align === "left" ? rect.left : rect.right - width;
                const { left } = clampFloatingToViewport(x, edge, width, 0);
                const center = rect.left + rect.width / 2;
                const tip = Math.max(left + 18, Math.min(center, left + width - 18));
                const nextStyle = {
                    left: `${left}px`,
                    ...(opensUp.value ? { bottom: `${window.innerHeight - edge}px` } : { top: `${edge}px` }),
                    maxHeight: `${Math.max(0, opensUp.value ? above : below)}px`,
                    maxWidth: "calc(100vw - 16px)",
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                };
                if (Object.keys(nextStyle).some((key) => nextStyle[key] !== panelStyle.value[key])) {
                    panelStyle.value = nextStyle;
                }
                const caretLeft = `${tip - 5}px`;
                const caretTop = `${edge - 5}px`;
                if (caretStyle.value?.left !== caretLeft || caretStyle.value?.top !== caretTop) {
                    caretStyle.value = { left: caretLeft, top: caretTop };
                }
            }
            function onScroll(event) {
                if (!el.contains(event.target)) position();
            }
            function onKey(event) {
                if (event.key === "Escape") close();
            }
            position();
            const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(position);
            observer?.observe(el);
            window.addEventListener("resize", position);
            document.addEventListener("scroll", onScroll, true);
            document.addEventListener("keydown", onKey);
            cleanup(() => {
                observer?.disconnect();
                window.removeEventListener("resize", position);
                document.removeEventListener("scroll", onScroll, true);
                document.removeEventListener("keydown", onKey);
            });
        },
        { flush: "post" }
    );
    return { panelStyle, caretStyle, opensUp };
}

/**
 * Clamp top-left coordinates for a fixed-position panel so it stays on-screen.
 *
 * @param {number} preferredLeft
 * @param {number} preferredTop
 * @param {number} width
 * @param {number} height
 * @param {{ margin?: number }} [options]
 * @returns {{ left: number, top: number, maxHeight: number | null }}
 */
export function clampFloatingToViewport(preferredLeft, preferredTop, width, height, options = {}) {
    const margin = options.margin ?? 8;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const maxW = Math.max(0, vw - 2 * margin);
    const maxH = Math.max(0, vh - 2 * margin);

    let left = preferredLeft;
    let top = preferredTop;

    if (width <= maxW) {
        left = Math.min(Math.max(margin, left), vw - width - margin);
    } else {
        left = margin;
    }

    let maxHeight = null;
    if (height <= maxH) {
        top = Math.min(Math.max(margin, top), vh - height - margin);
    } else {
        top = margin;
        maxHeight = maxH;
    }

    return { left, top, maxHeight };
}
