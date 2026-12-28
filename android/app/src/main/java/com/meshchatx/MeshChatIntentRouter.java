// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.Intent;
import android.net.Uri;

import org.json.JSONObject;

/**
 * Incoming VIEW intents and trusted call-notification actions for the WebView.
 */
final class MeshChatIntentRouter {
    private final MainActivity activity;

    MeshChatIntentRouter(MainActivity activity) {
        this.activity = activity;
    }

    void handleIncomingIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }
        Uri data = intent.getData();
        if (data == null || data.getScheme() == null) {
            return;
        }
        String scheme = data.getScheme().toLowerCase();
        if ("meshchatx".equals(scheme)) {
            if (data.getHost() == null) {
                return;
            }
            if (!"app".equalsIgnoreCase(data.getHost())) {
                return;
            }
            activity.pendingIntentUri = data.toString();
            return;
        }
        if (!"lxma".equals(scheme) && !"lxmf".equals(scheme) && !"lxm".equals(scheme)) {
            return;
        }
        activity.pendingIntentUri = data.toString();
    }

    void consumeCallIntentForPending(Intent intent) {
        // Answer / decline / open are queued only by CallNotificationTrampolineActivity
        // (exported=false). Ignore CALL_ANSWER / CALL_DECLINE on this exported activity.
        String trusted = AndroidNotificationBridge.takeTrustedCallAction();
        if (trusted != null) {
            activity.pendingCallNotificationAction = trusted;
        }
    }

    void dispatchCallNotificationAction() {
        if (activity.webView == null) {
            return;
        }
        if (activity.pendingCallNotificationAction == null) {
            return;
        }
        String action = activity.pendingCallNotificationAction;
        activity.pendingCallNotificationAction = null;
        String js;
        if ("decline".equals(action)) {
            js =
                "(function(){" +
                "fetch('/api/v1/telephone/hangup', { credentials: 'include' }).catch(function(){});})();";
        } else if ("answer".equals(action)) {
            js =
                "(function(){" +
                "fetch('/api/v1/telephone/answer', { credentials: 'include' })" +
                ".then(function(){ try { window.location.hash = '#/call?tab=phone'; } catch (e) {}})" +
                ".catch(function(){});})();";
        } else if ("open".equals(action)) {
            js = "(function(){" + "try { window.location.hash = '#/call?tab=phone'; } catch (e) {}" + "})();";
        } else {
            return;
        }
        activity.webView.evaluateJavascript(js, null);
    }

    void dispatchPendingIntentUri() {
        if (activity.webView == null || activity.pendingIntentUri == null || activity.pendingIntentUri.isEmpty()) {
            return;
        }
        String uri = activity.pendingIntentUri;
        activity.pendingIntentUri = null;
        String js =
            "window.dispatchEvent(new CustomEvent('meshchatx-intent-uri',{detail:" +
            JSONObject.quote(uri) +
            "}));";
        activity.webView.evaluateJavascript(js, null);
    }
}
