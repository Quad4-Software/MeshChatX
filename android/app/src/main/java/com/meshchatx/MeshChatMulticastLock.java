// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.util.Log;

import java.io.File;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Process-wide Wi-Fi MulticastLock for AutoInterface discovery.
 *
 * The lock is held while AutoInterface is enabled, both in the foreground
 * and while the background service is running. Android drops inbound
 * multicast without this lock, and AutoInterface peering depends on it.
 */
final class MeshChatMulticastLock {
    private static final String TAG = "MeshChatMcastLock";
    private static final Set<String> holders = ConcurrentHashMap.newKeySet();
    private static WifiManager.MulticastLock multicastLock;

    private MeshChatMulticastLock() {}

    static synchronized void acquire(Context context, String tag) {
        if (context == null || tag == null) {
            return;
        }
        if (!shouldHold(context)) {
            release(tag);
            return;
        }
        holders.add(tag);
        if (multicastLock != null && multicastLock.isHeld()) {
            return;
        }
        try {
            WifiManager wifiManager =
                (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wifiManager == null) {
                return;
            }
            multicastLock = wifiManager.createMulticastLock("meshchatx:autointerface");
            multicastLock.setReferenceCounted(false);
            multicastLock.acquire();
        } catch (Throwable t) {
            Log.w(TAG, "Unable to acquire Wi-Fi multicast lock", t);
            multicastLock = null;
        }
    }

    static synchronized void release(String tag) {
        if (tag != null) {
            holders.remove(tag);
        }
        if (!holders.isEmpty() || multicastLock == null) {
            return;
        }
        try {
            if (multicastLock.isHeld()) {
                multicastLock.release();
            }
        } catch (Throwable t) {
            Log.w(TAG, "Unable to release Wi-Fi multicast lock", t);
        }
        multicastLock = null;
    }

    static boolean shouldHold(Context context) {
        File meshchatRoot = new File(
            AndroidStorageManager.resolveActiveBaseDir(context),
            AndroidStorageManager.MESHCHAT_DIR
        );
        File configFile = new File(meshchatRoot, "reticulum/config");
        return AutoInterfaceConfig.shouldHoldMulticastLock(configFile);
    }
}
