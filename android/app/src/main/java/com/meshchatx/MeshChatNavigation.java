// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.webkit.WebBackForwardList;
import android.webkit.WebHistoryItem;
import android.webkit.WebView;

import java.util.Locale;

/**
 * WebView navigation guards for backend-origin pages and external browser handoff.
 */
final class MeshChatNavigation {
    private MeshChatNavigation() {
    }

    static boolean isAllowedWebViewNavigationUri(Uri uri, String backendUrl) {
        if (uri == null) {
            return false;
        }
        return RemoteBackendUrl.isAllowedShellNavigation(uri.toString(), backendUrl);
    }

    static boolean isLoopbackHost(Uri uri) {
        if (uri == null || uri.getHost() == null) {
            return false;
        }
        String host = uri.getHost();
        return "127.0.0.1".equals(host)
            || "localhost".equalsIgnoreCase(host)
            || "::1".equals(host)
            || "[::1]".equals(host);
    }

    static boolean canGoBackWithinApp(WebView webView, String backendUrl) {
        if (webView == null || !webView.canGoBack()) {
            return false;
        }
        // about:blank sits at the bottom of the WebView history, so an
        // unguarded goBack can strand the user on a blank page. Only go back
        // when the previous entry is a backend-origin page.
        WebBackForwardList history = webView.copyBackForwardList();
        int index = history.getCurrentIndex();
        if (index <= 0) {
            return false;
        }
        WebHistoryItem previous = history.getItemAtIndex(index - 1);
        return previous != null
            && RemoteBackendUrl.matchesBackend(previous.getUrl(), backendUrl);
    }

    static void openExternalBrowserUri(MainActivity activity, Uri uri) {
        if (uri == null) {
            return;
        }
        // Only hand browser-safe schemes to the OS. Anything the WebView was
        // denied (javascript:, data:, file:, intent:, ...) must not be
        // forwarded to another app.
        String scheme = uri.getScheme();
        if (scheme == null) {
            return;
        }
        String schemeLower = scheme.toLowerCase(Locale.ROOT);
        if (!schemeLower.equals("http") && !schemeLower.equals("https")
            && !schemeLower.equals("mailto")) {
            return;
        }
        String userInfo = uri.getUserInfo();
        if (userInfo != null && !userInfo.isEmpty()) {
            return;
        }
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            // no browser installed
        }
    }
}
