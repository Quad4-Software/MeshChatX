// SPDX-License-Identifier: 0BSD

import {
    NAV_PULL_MAX_PX,
    NAV_PULL_TRIGGER_PX,
    NAV_SWIPE_BACK_MAX_PX,
    NAV_SWIPE_BACK_TRIGGER_PX,
    NAV_SWIPE_EDGE_PX,
    computeNavPullDistance,
    computeNavSwipeBackDistance,
    isNavSwipeBackMotion,
} from "../../js/nomadNavGestures.js";

export function useNomadNavigationGestures(options = {}) {
    const getExposedSetupState = options.getExposedSetupState ?? (() => options.exposedSetupState);
    const {
        props,
        nodePagePathHistory,
        navTouchStartX,
        navTouchStartY,
        navTouchStartScrollTop,
        navSwipeEdgeActive,
        navSwipeBackDistance,
        navPullDistance,
        loadPreviousNodePage,
        reloadNodePage,
    } = options;

    function onNodeContainerTouchStart(e) {
        const touch = e.touches[0];
        if (!touch) {
            return;
        }
        const el = e.currentTarget;
        navTouchStartX.value = touch.clientX;
        navTouchStartY.value = touch.clientY;
        navTouchStartScrollTop.value = el.scrollTop;
        navSwipeEdgeActive.value = touch.clientX - el.getBoundingClientRect().left <= NAV_SWIPE_EDGE_PX;
        navSwipeBackDistance.value = 0;
        navPullDistance.value = 0;
    }

    function onNodeContainerTouchMove(e) {
        const touch = e.touches[0];
        if (!touch) {
            return;
        }
        const dx = touch.clientX - navTouchStartX.value;
        const dy = touch.clientY - navTouchStartY.value;
        if (navSwipeEdgeActive.value && isNavSwipeBackMotion(dx, dy) && nodePagePathHistory.value.length > 0) {
            navSwipeBackDistance.value = computeNavSwipeBackDistance(dx, dy);
            navPullDistance.value = 0;
            return;
        }
        // Reversing direction mid-gesture must cancel a swipe that had
        // already armed, otherwise touchend fires on a stale distance.
        navSwipeBackDistance.value = 0;
        const el = e.currentTarget;
        navPullDistance.value = computeNavPullDistance(dx, dy, navTouchStartScrollTop.value, el.scrollTop);
    }

    function onNodeContainerTouchEnd() {
        finishNavGesture(navSwipeBackDistance.value, navPullDistance.value);
    }

    function onNodeContainerTouchCancel() {
        // An interrupted gesture (alert, gesture conflict) is not a
        // completed swipe or pull, so it must not trigger either action.
        resetNavGestureState();
    }

    function finishNavGesture(swipeDistance, pullDistance) {
        const goBack = swipeDistance >= NAV_SWIPE_BACK_TRIGGER_PX && nodePagePathHistory.value.length > 0;
        const refresh = !goBack && pullDistance >= NAV_PULL_TRIGGER_PX;
        resetNavGestureState();
        if (goBack) {
            (getExposedSetupState()?.loadPreviousNodePage ?? loadPreviousNodePage)();
        } else if (refresh) {
            (getExposedSetupState()?.reloadNodePage ?? reloadNodePage)();
        }
    }

    function resetNavGestureState() {
        navSwipeEdgeActive.value = false;
        navSwipeBackDistance.value = 0;
        navPullDistance.value = 0;
    }

    function onCrashTabNavGesture(gesture) {
        if (!gesture || typeof gesture !== "object") {
            return;
        }
        if (!props.isActive) {
            return;
        }
        const kind = gesture.kind;
        if (kind !== "swipe-back" && kind !== "pull") {
            return;
        }
        const distance = Number(gesture.distance) || 0;
        if (gesture.phase === "progress") {
            applyFrameNavGestureProgress(kind, distance);
            return;
        }
        if (gesture.phase === "end") {
            finishNavGesture(kind === "swipe-back" ? distance : 0, kind === "pull" ? distance : 0);
            return;
        }
        if (gesture.phase === "cancel") {
            resetNavGestureState();
        }
    }

    function applyFrameNavGestureProgress(kind, distance) {
        if (kind === "swipe-back") {
            // Mirror the container path: without history the edge swipe
            // shows no feedback at all.
            navSwipeEdgeActive.value = true;
            navSwipeBackDistance.value =
                nodePagePathHistory.value.length > 0 ? Math.min(distance, NAV_SWIPE_BACK_MAX_PX) : 0;
            if (navSwipeBackDistance.value > 0) {
                navPullDistance.value = 0;
            }
            return;
        }
        navPullDistance.value = Math.min(distance, NAV_PULL_MAX_PX);
        if (navPullDistance.value > 0) {
            navSwipeBackDistance.value = 0;
        }
    }

    return {
        onNodeContainerTouchStart,
        onNodeContainerTouchMove,
        onNodeContainerTouchEnd,
        onNodeContainerTouchCancel,
        finishNavGesture,
        resetNavGestureState,
        onCrashTabNavGesture,
        applyFrameNavGestureProgress,
    };
}
