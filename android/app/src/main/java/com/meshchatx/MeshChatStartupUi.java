// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import androidx.annotation.Nullable;

import java.io.PrintWriter;
import java.io.StringWriter;

/**
 * Startup overlay, loading copy, and error presentation for the Android shell.
 */
final class MeshChatStartupUi {
    private static final String[] STARTUP_PHASES = new String[] {
        "Starting MeshChatX…",
        "Getting the network ready…",
        "Almost there…",
        "Opening MeshChatX…",
        "Finishing up…"
    };

    private final MainActivity activity;

    MeshChatStartupUi(MainActivity activity) {
        this.activity = activity;
    }

    static String toStackTrace(Throwable error) {
        StringWriter sw = new StringWriter();
        PrintWriter pw = new PrintWriter(sw);
        error.printStackTrace(pw);
        pw.flush();
        return sw.toString();
    }

    void hideStartupLoadingOverlay() {
        if (activity.webView != null) {
            activity.webView.setVisibility(android.view.View.VISIBLE);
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
        if (activity.errorText != null && !activity.backendFailed) {
            activity.errorText.setVisibility(android.view.View.GONE);
        }
    }

    void showStartupError(String title, @Nullable String detail) {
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
        });
    }

    void showLoading(String message) {
        activity.runOnUiThread(() -> {
            if (activity.startupPageLoaded) {
                return;
            }
            activity.webView.setVisibility(android.view.View.INVISIBLE);
            if (activity.loadingLogo != null) {
                activity.loadingLogo.setVisibility(android.view.View.VISIBLE);
            }
            activity.progressBar.setVisibility(android.view.View.VISIBLE);
            activity.errorText.setVisibility(android.view.View.GONE);
            if (activity.loadingText != null) {
                activity.loadingText.setText(formatLoadingMessage(message));
                activity.loadingText.setVisibility(android.view.View.VISIBLE);
            }
        });
    }

    String formatLoadingMessage(String fallbackMessage) {
        int phaseIndex = Math.min(
            STARTUP_PHASES.length - 1,
            (activity.connectionAttempts * STARTUP_PHASES.length)
                / Math.max(1, MeshChatBackendController.MAX_CONNECTION_ATTEMPTS)
        );
        // Prefer friendly phase copy over technical/counter messages.
        if (fallbackMessage == null || fallbackMessage.isEmpty()) {
            return STARTUP_PHASES[phaseIndex];
        }
        String trimmed = fallbackMessage.trim();
        if (trimmed.startsWith("Starting MeshChatX")
            || trimmed.startsWith("Still starting")
            || trimmed.startsWith("Retrying")
            || trimmed.startsWith("Having trouble")) {
            return STARTUP_PHASES[phaseIndex];
        }
        return trimmed;
    }
}
