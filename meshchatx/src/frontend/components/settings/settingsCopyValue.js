// SPDX-License-Identifier: 0BSD

import ToastUtils from "../../js/ToastUtils";

async function copyValue(value, label) {
    if (!value) {
        ToastUtils.warning(`Nothing to copy for ${label}`);
        return;
    }
    try {
        await navigator.clipboard.writeText(value);
        ToastUtils.success(`${label} copied to clipboard`);
    } catch {
        ToastUtils.info(`${label}: ${value}`);
    }
}

export { copyValue };
