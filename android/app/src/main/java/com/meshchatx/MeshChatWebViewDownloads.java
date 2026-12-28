// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.Context;
import android.net.Uri;
import android.webkit.CookieManager;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import okhttp3.Request;
import okhttp3.Response;

/**
 * WebView download listener that fetches backend-origin files into MeshChatX storage.
 */
final class MeshChatWebViewDownloads {
    private final MainActivity activity;

    MeshChatWebViewDownloads(MainActivity activity) {
        this.activity = activity;
    }

    void onWebViewDownloadStart(
        String url,
        String userAgent,
        String contentDisposition,
        String mimeType,
        long contentLength
    ) {
        if (url == null || url.isEmpty()) {
            return;
        }
        Uri uri = Uri.parse(url);
        if (!activity.isAllowedWebViewNavigationUri(uri)) {
            return;
        }
        String scheme = uri.getScheme();
        if (scheme == null) {
            return;
        }
        String s = scheme.toLowerCase(Locale.ROOT);
        if (!"http".equals(s) && !"https".equals(s)) {
            return;
        }
        String fileName = parseDownloadFileName(contentDisposition, uri);
        new Thread(() -> fetchAndPersistWebViewDownload(url, fileName), "meshchatx-webview-dl").start();
    }

    static String parseDownloadFileName(String contentDisposition, Uri uri) {
        if (contentDisposition != null && !contentDisposition.isEmpty()) {
            Matcher star = Pattern.compile("filename\\*=UTF-8''([^;\\s]+)", Pattern.CASE_INSENSITIVE)
                .matcher(contentDisposition);
            if (star.find()) {
                try {
                    return java.net.URLDecoder.decode(star.group(1), "UTF-8");
                } catch (Exception ignored) {
                    // fall through
                }
            }
            Matcher plain = Pattern.compile("filename=\"?([^\";\\n]+)\"?", Pattern.CASE_INSENSITIVE)
                .matcher(contentDisposition);
            if (plain.find()) {
                return plain.group(1).trim();
            }
        }
        String segment = uri != null ? uri.getLastPathSegment() : null;
        if (segment != null && !segment.isEmpty()) {
            return segment;
        }
        return "download.bin";
    }

    void fetchAndPersistWebViewDownload(String url, String fileName) {
        Context appContext = activity.getApplicationContext();
        String notifId = "webview:" + fileName;
        String wakeTag = "webview-dl:" + fileName;
        MeshChatWakeLock.acquire(appContext, wakeTag);
        File tempFile = null;
        try {
            Request.Builder builder = new Request.Builder().url(url);
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null && !cookie.isEmpty()) {
                builder.addHeader("Cookie", cookie);
            }
            try (Response response = LocalhostTrustOkHttpClient.get(appContext).newCall(builder.build()).execute()) {
                if (!response.isSuccessful() || response.body() == null) {
                    DownloadNotifications.showFailed(appContext, notifId, fileName);
                    showDownloadToast("Download failed: HTTP " + response.code());
                    return;
                }
                DownloadNotifications.showProgress(appContext, notifId, fileName, 0);
                long total = response.body().contentLength();
                tempFile = File.createTempFile("mcx-webview-", ".part", appContext.getCacheDir());
                try (java.io.InputStream in = response.body().byteStream();
                     FileOutputStream out = new FileOutputStream(tempFile)) {
                    byte[] buffer = new byte[64 * 1024];
                    long written = 0;
                    int lastPercent = 0;
                    int read;
                    while ((read = in.read(buffer)) >= 0) {
                        out.write(buffer, 0, read);
                        written += read;
                        if (total > 0) {
                            int percent = (int) (written * 100 / total);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                DownloadNotifications.showProgress(appContext, notifId, fileName, percent);
                            }
                        }
                    }
                }
                Uri saved = MeshchatDownloads.persist(appContext, fileName, tempFile);
                DownloadNotifications.showFinished(appContext, notifId, fileName, saved);
                showDownloadToast(activity.getString(R.string.download_saved_meshchatx, fileName));
            }
        } catch (Exception e) {
            DownloadNotifications.showFailed(appContext, notifId, fileName);
            showDownloadToast("Download failed: " + e.getMessage());
        } finally {
            if (tempFile != null) {
                tempFile.delete();
            }
            MeshChatWakeLock.release(wakeTag);
        }
    }

    void showDownloadToast(String message) {
        if (activity.isFinishing() || activity.isDestroyed()) {
            return;
        }
        activity.runOnUiThread(() -> {
            if (!activity.isFinishing() && !activity.isDestroyed()) {
                Toast.makeText(activity, message, Toast.LENGTH_LONG).show();
            }
        });
    }
}
