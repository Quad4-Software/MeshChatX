// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.Context;

/**
 * Shared helpers for the Android JS bridge implementations.
 */
final class MeshChatBridgeSupport {
    private MeshChatBridgeSupport() {
    }

    static Context appContext(MainActivity activity) {
        Context appContext = MeshChatApplication.getAppContext();
        return appContext != null ? appContext : activity.getApplicationContext();
    }
}
