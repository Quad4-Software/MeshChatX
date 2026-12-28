// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.annotation.SuppressLint;
import android.webkit.WebSettings;
import android.webkit.WebView;

/**
 * Applies locked-down WebView settings and attaches shell clients plus the JS bridge.
 */
final class MeshChatWebViewBinder {
    private MeshChatWebViewBinder() {
    }

    @SuppressLint("SetJavaScriptEnabled")
    static void bind(MainActivity activity) {
        WebView webView = activity.webView;
        WebSettings webSettings = webView.getSettings();
        webSettings.setJavaScriptEnabled(true);
        webSettings.setDomStorageEnabled(true);
        webSettings.setDatabaseEnabled(true);
        webSettings.setAllowFileAccess(false);
        webSettings.setAllowContentAccess(true);
        webSettings.setAllowFileAccessFromFileURLs(false);
        webSettings.setAllowUniversalAccessFromFileURLs(false);
        webSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webSettings.setMediaPlaybackRequiresUserGesture(false);
        webSettings.setGeolocationEnabled(true);

        webView.setWebViewClient(new MeshChatWebViewClient(activity));
        webView.addJavascriptInterface(new MeshChatXAndroidBridge(activity), "MeshChatXAndroid");
        MeshChatBridgeOrigin.installBridgeOriginGate(activity);
        webView.setDownloadListener(activity.webViewDownloads::onWebViewDownloadStart);
        webView.setWebChromeClient(new MeshChatWebChromeClient(activity));
    }
}
