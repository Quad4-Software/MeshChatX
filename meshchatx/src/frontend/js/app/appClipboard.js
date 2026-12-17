// SPDX-License-Identifier: 0BSD

import ToastUtils from "../ToastUtils";

export async function copyValue(value, label) {
    if (!value) return;
    try {
        await navigator.clipboard.writeText(value);
        ToastUtils.success(`${label} copied`);
    } catch {
        ToastUtils.success(value);
    }
}
