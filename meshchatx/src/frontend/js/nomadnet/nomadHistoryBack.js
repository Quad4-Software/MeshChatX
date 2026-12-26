// SPDX-License-Identifier: 0BSD

// Vue Router writes the new history entry before leave guards on a browser
// back, and only after those guards succeed on a link or router.push.
// A lower history position during beforeRouteLeave is a back gesture.
// A push still shows the Nomad entry, so sidebar navigation is left alone.

export const HISTORY_REWIND_FALLBACK_MS = 64;

export function readHistoryPosition() {
    const state = window.history.state;
    const pos = state && typeof state === "object" ? state.position : null;
    return typeof pos === "number" ? pos : null;
}

export function captureHistoryPosition(savedPosition) {
    const pos = readHistoryPosition();
    if (pos == null) {
        return savedPosition ?? null;
    }
    if (savedPosition == null || pos >= savedPosition) {
        return pos;
    }
    return savedPosition;
}

export function isNomadHistoryBack(savedPosition) {
    const state = window.history.state;
    if (!state || typeof state !== "object") {
        return false;
    }
    const nextPos = typeof state.position === "number" ? state.position : null;
    if (nextPos != null && typeof savedPosition === "number") {
        return nextPos < savedPosition;
    }
    const current = typeof state.current === "string" ? state.current : "";
    if (!current) {
        return false;
    }
    return current.indexOf("/nomadnetwork") === -1;
}

export function shouldConsumeNomadBack(savedPosition, hasTarget) {
    return Boolean(hasTarget) && isNomadHistoryBack(savedPosition);
}

// A cancelled back is rewound with history.go after the guard promise
// settles. Wait for that pop so an in-page replace does not overwrite
// the entry the gesture just left.
export function afterHistoryRewind(action) {
    let done = false;
    let timer = 0;
    const finish = () => {
        if (done) {
            return;
        }
        done = true;
        window.removeEventListener("popstate", onPop);
        window.clearTimeout(timer);
        action();
    };
    const onPop = () => finish();
    window.addEventListener("popstate", onPop);
    timer = window.setTimeout(finish, HISTORY_REWIND_FALLBACK_MS);
    return () => {
        if (done) {
            return;
        }
        done = true;
        window.removeEventListener("popstate", onPop);
        window.clearTimeout(timer);
    };
}
