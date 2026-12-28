// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.annotation.SuppressLint;
import android.net.Uri;
import android.os.Build;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.annotation.RequiresApi;

/**
 * WebViewClient that pins loopback TLS, gates navigation, and tracks startup load.
 */
final class MeshChatWebViewClient extends WebViewClient {
    private final MainActivity activity;

    MeshChatWebViewClient(MainActivity activity) {
        this.activity = activity;
    }

    @Override
    @RequiresApi(api = Build.VERSION_CODES.N)
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        Uri uri = request != null ? request.getUrl() : null;
        if (activity.isAllowedWebViewNavigationUri(uri)) {
            return false;
        }
        activity.openExternalBrowserUri(uri);
        return true;
    }

    @Override
    @SuppressWarnings("deprecation")
    public boolean shouldOverrideUrlLoading(WebView view, String url) {
        Uri uri = url != null ? Uri.parse(url) : null;
        if (activity.isAllowedWebViewNavigationUri(uri)) {
            return false;
        }
        activity.openExternalBrowserUri(uri);
        return true;
    }

    @Override
    public void onPageFinished(WebView view, String url) {
        super.onPageFinished(view, url);
        if (view != null && activity.isStartupRequest(url)) {
            view.evaluateJavascript(MeshChatBridgeOrigin.bridgeGateScript(), null);
        }
        if (!activity.startupPageLoaded) {
            if (!activity.isStartupRequest(url)) {
                return;
            }
            if (activity.startupRequestHadLoadError) {
                return;
            }
            activity.startupPageLoaded = true;
            activity.mainHandler.removeCallbacksAndMessages(null);
            activity.hideStartupLoadingOverlay();
            activity.dispatchPendingIntentUri();
            activity.dispatchCallNotificationAction();
            return;
        }
        activity.hideStartupLoadingOverlay();
    }

    @Override
    public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
        super.onPageStarted(view, url, favicon);
        if (!activity.startupPageLoaded && activity.isStartupRequest(url)) {
            activity.startupRequestHadLoadError = false;
            activity.webView.setVisibility(android.view.View.INVISIBLE);
            activity.progressBar.setVisibility(android.view.View.VISIBLE);
            return;
        }
        if (!activity.startupPageLoaded) {
            activity.progressBar.setVisibility(android.view.View.VISIBLE);
        }
    }

    @Override
    @RequiresApi(api = Build.VERSION_CODES.O)
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        // Without this callback the whole process dies when the
        // renderer crashes or is killed (OOM). Returning true marks the
        // view dead. Pending retries are cancelled so nothing reuses it.
        String reason =
            detail != null && detail.didCrash() ? "renderer crashed" : "renderer was killed";
        try {
            view.stopLoading();
        } catch (Throwable ignored) {
        }
        activity.backendFailed = true;
        activity.startupRequestHadLoadError = true;
        activity.showStartupError("MeshChatX WebView failed:", reason);
        return true;
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
        super.onReceivedError(view, request, error);
        if (request != null && request.isForMainFrame() && activity.isStartupRequest(request.getUrl().toString())) {
            activity.startupRequestHadLoadError = true;
            view.stopLoading();
            view.loadUrl("about:blank");
            if (activity.backendFailed && !activity.startupPageLoaded) {
                String description = (error != null) ? error.getDescription().toString() : "Unknown error";
                activity.showStartupError("WebView failed to load MeshChatX:", description);
            }
        }
    }

    @Override
    public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
        super.onReceivedError(view, errorCode, description, failingUrl);
        if (activity.isStartupRequest(failingUrl) && !activity.startupPageLoaded) {
            activity.startupRequestHadLoadError = true;
            view.stopLoading();
            view.loadUrl("about:blank");
            if (activity.backendFailed) {
                activity.showStartupError("WebView failed to load MeshChatX:", description);
            }
        }
    }

    @SuppressLint("WebViewClientOnReceivedSslError")
    @Override
    public void onReceivedSslError(WebView view, SslErrorHandler handler, android.net.http.SslError error) {
        if (handler == null) {
            return;
        }
        String errorUrl = error != null ? error.getUrl() : null;
        Uri uri = errorUrl != null ? Uri.parse(errorUrl) : null;
        if (
            activity.isAllowedWebViewNavigationUri(uri)
                && MeshChatNavigation.isLoopbackHost(uri)
                && error != null
                && LocalBackendCert.matchesPinned(activity, error.getCertificate())
        ) {
            handler.proceed();
            return;
        }
        handler.cancel();
    }
}
