// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import androidx.annotation.Nullable;

/**
 * One-shot token that keeps the Android JS bridge on the top-level app frame.
 *
 * addJavascriptInterface injects the bridge into every frame, including
 * sandboxed Nomad, docs, and plugin iframes. The top frame arms a token
 * before app scripts run. Bridge methods reject calls that omit that token.
 */
final class MeshChatBridgeGate {
    private String token;
    private boolean armed;

    synchronized void reset() {
        token = null;
        armed = false;
    }

    synchronized boolean arm(@Nullable String candidate) {
        if (candidate == null || candidate.isEmpty() || armed) {
            return false;
        }
        token = candidate;
        armed = true;
        return true;
    }

    synchronized boolean allows(@Nullable String candidate) {
        return armed && token != null && token.equals(candidate);
    }

    synchronized boolean isArmed() {
        return armed;
    }
}
