// SPDX-License-Identifier: 0BSD

import { classifyGetUserMediaError, isBraveBrowser, queryMicrophonePermissionState } from "../webAudioMicPermission";

export function resizeAudioVisualizerCanvas(canvas) {
    if (!canvas) return false;
    const cssWidth = Math.max(160, Math.floor(canvas.clientWidth || 256));
    const cssHeight = Math.max(56, Math.floor(canvas.clientHeight || 72));
    const dpr = Math.max(1, Number(window.devicePixelRatio) || 1);
    const targetWidth = Math.floor(cssWidth * dpr);
    const targetHeight = Math.floor(cssHeight * dpr);
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
    }
    return true;
}

export async function resolveMissingMicErrorKey(error) {
    const permissionState = await queryMicrophonePermissionState();
    if (error) {
        return classifyGetUserMediaError(error, {
            permissionState,
            isBrave: isBraveBrowser(),
        });
    }
    if (permissionState === "denied") {
        return "call.microphone_permission_denied";
    }
    if (permissionState === "prompt") {
        return isBraveBrowser() ? "call.microphone_prompt_blocked" : "call.microphone_permission_needed";
    }
    return isBraveBrowser() ? "call.microphone_prompt_blocked" : "call.no_audio_input_found";
}

export function isEditableEventTarget(target) {
    if (!target || !(target instanceof Element)) return false;
    const tag = (target.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return true;
    return Boolean(target.isContentEditable);
}
