// SPDX-License-Identifier: 0BSD

import { isRef, unref } from "vue";

/**
 * Stable page API for Relay message list children. Script setup only puts
 * template-referenced bindings on setupState. defineExpose lives on exposed.
 */
export function createRelayChatPageSelfProxy(getSetupState, getExposed, getProxy, getProps) {
    return new Proxy(
        {},
        {
            get(_target, prop) {
                if (prop === "__v_isRef" || prop === "__v_isShallow") {
                    return false;
                }
                if (typeof prop === "string" && typeof getProps === "function") {
                    const props = getProps();
                    if (props && prop in props) {
                        return props[prop];
                    }
                }
                const setup = getSetupState();
                if (typeof prop === "string" && setup && Object.prototype.hasOwnProperty.call(setup, prop)) {
                    const value = setup[prop];
                    if (typeof value === "function") {
                        return value.bind(setup);
                    }
                    return isRef(value) ? value.value : value;
                }
                const exposed = getExposed() ?? getProxy();
                if (typeof prop === "string" && exposed && Object.prototype.hasOwnProperty.call(exposed, prop)) {
                    const value = exposed[prop];
                    if (typeof value === "function") {
                        return value.bind(exposed);
                    }
                    return isRef(value) ? unref(value) : value;
                }
                return undefined;
            },
        }
    );
}
