// SPDX-License-Identifier: 0BSD

/**
 * Live view of a component instance's callable bindings.
 * Production builds can leave setupState empty, and defineExpose then
 * holds the methods the page composables need. Test spies usually land
 * on the public proxy, so that layer is checked first.
 */
export function createComponentBindingsProxy(getInstance) {
    return new Proxy(
        {},
        {
            get(_target, prop) {
                if (typeof prop !== "string") {
                    return undefined;
                }
                const instance = typeof getInstance === "function" ? getInstance() : null;
                if (!instance) {
                    return undefined;
                }
                const layers = [instance.proxy, instance.setupState, instance.exposed];
                for (const layer of layers) {
                    if (!layer) {
                        continue;
                    }
                    let value;
                    try {
                        value = layer[prop];
                    } catch {
                        continue;
                    }
                    if (value != null) {
                        return value;
                    }
                }
                return undefined;
            },
        }
    );
}
