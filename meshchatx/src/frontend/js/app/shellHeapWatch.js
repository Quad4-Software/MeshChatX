// SPDX-License-Identifier: 0BSD

import { HEAP_SAMPLE_MS, documentIsHidden } from "../idlePower.js";
import { evaluateClientHeapSample, showMemoryWarningToastIfNeeded } from "../healthMemoryWarning.js";
import ToastUtils from "../ToastUtils";

let _clientHeapMemoryTimer;

export function startClientHeapMemoryWatch() {
    stopClientHeapMemoryWatch();
    if (documentIsHidden()) {
        return;
    }
    _clientHeapMemoryTimer = setInterval(() => {
        sampleClientHeapMemory();
    }, HEAP_SAMPLE_MS);
    sampleClientHeapMemory();
}

export function stopClientHeapMemoryWatch() {
    if (_clientHeapMemoryTimer != null) {
        clearInterval(_clientHeapMemoryTimer);
        _clientHeapMemoryTimer = null;
    }
}

export function sampleClientHeapMemory() {
    if (documentIsHidden()) {
        return;
    }
    let memoryInfo;
    try {
        memoryInfo = performance?.memory ?? null;
    } catch {
        memoryInfo = null;
    }
    const result = evaluateClientHeapSample(memoryInfo);
    if (result.shouldWarn) {
        showMemoryWarningToastIfNeeded(ToastUtils, {
            fromClientHeap: true,
        });
    }
}
