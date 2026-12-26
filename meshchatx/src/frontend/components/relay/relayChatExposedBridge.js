// SPDX-License-Identifier: 0BSD

/** @type {{ exposedSetupState: object | null }} */
export const relayChatExposedHolder = { exposedSetupState: null };

/** Mutable relay page internals shared across composables. */
export const relayChatInternal = {
    _suppressRelayLayoutPersist: true,
    _viewBeforeRoomOpen: null,
    _hubRefreshTimer: null,
    _readMarkTimers: null,
    _composerOverlayObserver: null,
    _hubsFetchSeq: 0,
    _serversFetchSeq: 0,
    _discoveredFetchSeq: 0,
};

export function setRelayChatExposedSetupState(state) {
    relayChatExposedHolder.exposedSetupState = state;
}

export function invokeRelayChatExposedMethod(methodName, args) {
    const fn = relayChatExposedHolder.exposedSetupState?.[methodName];
    if (typeof fn === "function") {
        return fn(...args);
    }
    return undefined;
}

/**
 * Proxy so moved RelayChatPage handlers can keep `exposedSetupState?.fn` calls
 * without each composable holding a stale reference after onMounted assigns setupState.
 */
export const relayChatExposedProxy = new Proxy(
    {},
    {
        get(_target, prop) {
            const state = relayChatExposedHolder.exposedSetupState;
            if (prop === "then") {
                return undefined;
            }
            return state?.[prop];
        },
    }
);
