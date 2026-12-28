// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AlertDialog;

import com.chaquo.python.Python;

/**
 * Local Python backend startup, connection retry, and remote backend switching.
 */
final class MeshChatBackendController {
    static final int SERVER_PORT = 8000;
    static final int MAX_CONNECTION_ATTEMPTS = 120;
    static final long CONNECTION_RETRY_INITIAL_DELAY_MS = 500;
    static final long CONNECTION_RETRY_MAX_DELAY_MS = 5000;
    static final int MESHCHAT_SERVER_START_MAX_ATTEMPTS = 4;
    static final long MESHCHAT_SERVER_RETRY_DELAY_MS = 2000L;

    private final MainActivity activity;

    MeshChatBackendController(MainActivity activity) {
        this.activity = activity;
    }

    @Nullable
    String resolveStoredRemoteBackendUrl() {
        SharedPreferences prefs = activity.getSharedPreferences(
            MeshChatShellPrefs.SHELL_PREFS,
            Context.MODE_PRIVATE
        );
        return RemoteBackendUrl.normalize(
            prefs.getString(MeshChatShellPrefs.PREF_REMOTE_BACKEND_URL, null)
        );
    }

    String resolveBackendUrl() {
        return RemoteBackendUrl.resolveEffectiveUrl(resolveStoredRemoteBackendUrl());
    }

    boolean isRemoteBackendMode() {
        return resolveStoredRemoteBackendUrl() != null;
    }

    void persistRemoteBackendUrl(@Nullable String normalizedOrNull) {
        SharedPreferences.Editor editor = activity.getSharedPreferences(
            MeshChatShellPrefs.SHELL_PREFS,
            Context.MODE_PRIVATE
        ).edit();
        if (normalizedOrNull == null || normalizedOrNull.isEmpty()) {
            editor.remove(MeshChatShellPrefs.PREF_REMOTE_BACKEND_URL);
        } else {
            editor.putString(MeshChatShellPrefs.PREF_REMOTE_BACKEND_URL, normalizedOrNull);
        }
        editor.apply();
    }

    void restartAppForBackendChange() {
        Intent intent = activity.getPackageManager().getLaunchIntentForPackage(activity.getPackageName());
        if (intent != null) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
            activity.startActivity(intent);
        }
        activity.finishAffinity();
        android.os.Process.killProcess(android.os.Process.myPid());
    }

    void offerSwitchToLocalBackend(String title, @Nullable String detail) {
        final String message = StartupErrorReport.format(
            title,
            detail,
            StartupErrorReport.collect(activity)
        );
        activity.runOnUiThread(() -> {
            activity.mainHandler.removeCallbacksAndMessages(null);
            if (activity.webView != null) {
                activity.webView.setVisibility(android.view.View.INVISIBLE);
            }
            if (activity.loadingLogo != null) {
                activity.loadingLogo.setVisibility(android.view.View.GONE);
            }
            if (activity.progressBar != null) {
                activity.progressBar.setVisibility(android.view.View.GONE);
            }
            if (activity.loadingText != null) {
                activity.loadingText.setVisibility(android.view.View.GONE);
            }
            if (activity.errorText != null) {
                activity.errorText.setText(message);
                activity.errorText.setVisibility(android.view.View.VISIBLE);
            }
            if (activity.isFinishing()) {
                return;
            }
            new AlertDialog.Builder(activity)
                .setTitle(R.string.remote_backend_unreachable_title)
                .setMessage(R.string.remote_backend_unreachable_message)
                .setPositiveButton(R.string.remote_backend_use_local, (dialog, which) -> {
                    persistRemoteBackendUrl(null);
                    restartAppForBackendChange();
                })
                .setNegativeButton(R.string.remote_backend_keep_trying, (dialog, which) -> {
                    activity.backendFailed = false;
                    activity.startupPageLoaded = false;
                    activity.startupRequestHadLoadError = false;
                    activity.connectionAttempts = 0;
                    if (activity.errorText != null) {
                        activity.errorText.setVisibility(android.view.View.GONE);
                    }
                    activity.loadBackendUrl();
                    scheduleConnectionRetry("Connecting to remote backend…");
                })
                .setCancelable(true)
                .show();
        });
    }

    void startMeshChatServer() {
        new Thread(() -> {
            try {
                Python py = Python.getInstance();
                String appFilesDir = AndroidStorageManager.resolveActiveBaseDir(activity).getAbsolutePath();
                // Pass Activity so usb4a / org.able.BLE can open RNode USB and BLE.
                py.getModule("meshchat_wrapper").callAttr(
                    "start_server", SERVER_PORT, appFilesDir, activity);
            } catch (Exception e) {
                final String stack = MeshChatStartupUi.toStackTrace(e);
                activity.runOnUiThread(() -> {
                    if (activity.startupPageLoaded) {
                        return;
                    }
                    activity.meshchatServerStartAttempts += 1;
                    if (activity.meshchatServerStartAttempts < MESHCHAT_SERVER_START_MAX_ATTEMPTS) {
                        activity.backendFailed = false;
                        activity.showLoading("Having trouble starting. Trying again…");
                        activity.mainHandler.postDelayed(
                            () -> startMeshChatServer(),
                            MESHCHAT_SERVER_RETRY_DELAY_MS
                        );
                    } else {
                        activity.backendFailed = true;
                        activity.showStartupError("MeshChatX backend failed:", stack);
                    }
                });
            }
        }).start();
    }

    void loadBackendUrl() {
        MeshChatBridgeOrigin.loadBackendUrl(activity);
    }

    void scheduleConnectionRetry(String message) {
        if (activity.startupPageLoaded || activity.backendFailed) {
            return;
        }
        activity.showLoading(message);
        long retryDelayMs = Math.min(
            CONNECTION_RETRY_MAX_DELAY_MS,
            CONNECTION_RETRY_INITIAL_DELAY_MS + (activity.connectionAttempts * 250L)
        );
        activity.mainHandler.postDelayed(() -> {
            if (activity.startupPageLoaded || activity.backendFailed) {
                return;
            }
            activity.connectionAttempts += 1;
            if (activity.connectionAttempts > MAX_CONNECTION_ATTEMPTS) {
                if (isRemoteBackendMode()) {
                    activity.backendFailed = true;
                    offerSwitchToLocalBackend(
                        "Failed to connect to remote MeshChatX backend after waiting for startup.",
                        resolveBackendUrl()
                    );
                } else {
                    activity.showStartupError(
                        "Failed to connect to local MeshChatX server after waiting for startup.",
                        null
                    );
                }
                return;
            }
            loadBackendUrl();
            scheduleConnectionRetry(
                isRemoteBackendMode() ? "Still connecting to remote backend…" : "Still starting…"
            );
        }, retryDelayMs);
    }
}
