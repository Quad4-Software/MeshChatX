// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.widget.Toast;

/**
 * JS bridge theme, privacy, clipboard, and remote backend methods.
 */
final class MeshChatBridgeShell {
    private final MainActivity activity;

    MeshChatBridgeShell(MainActivity activity) {
        this.activity = activity;
    }

    String getPreferredUiTheme() {
        return activity.shellPrefs.resolvePreferredUiTheme();
    }

    void setUiTheme(String theme) {
        activity.runOnUiThread(() -> activity.shellPrefs.setUiThemeFromBridge(theme));
    }

    boolean getBlockScreenshots() {
        return activity.shellPrefs.isBlockScreenshotsEnabled();
    }

    void setBlockScreenshots(boolean enabled) {
        activity.runOnUiThread(() -> activity.shellPrefs.setBlockScreenshotsEnabled(enabled));
    }

    boolean getClearClipboardOnBackground() {
        return activity.shellPrefs.isClearClipboardOnBackgroundEnabled();
    }

    void setClearClipboardOnBackground(boolean enabled) {
        activity.runOnUiThread(() -> activity.shellPrefs.setClearClipboardOnBackgroundEnabled(enabled));
    }

    /**
     * Read the system clipboard for the in-app Paste menu. Android WebView
     * cannot raise the paste ActionMode for fields inside iframes (nomad
     * crash tab), so the frontend shows its own menu and reads through here.
     */
    String getClipboardText() {
        return activity.shellPrefs.getClipboardText();
    }

    String getRemoteBackendUrl() {
        String stored = activity.backend.resolveStoredRemoteBackendUrl();
        return stored != null ? stored : "";
    }

    String getEffectiveBackendUrl() {
        return activity.backend.resolveBackendUrl();
    }

    boolean isRemoteBackend() {
        return activity.backend.isRemoteBackendMode();
    }

    /**
     * Persist a remote backend URL and restart the app.
     * Pass empty string to clear and use the on-device local backend.
     * Returns ok, invalid, or unsupported.
     */
    String setRemoteBackendUrlAndRestart(String url) {
        final String normalized = RemoteBackendUrl.normalize(url);
        if (url != null && !url.trim().isEmpty() && normalized == null) {
            return "invalid";
        }
        String current = activity.backend.resolveStoredRemoteBackendUrl();
        boolean same =
            (normalized == null && current == null)
                || (normalized != null && normalized.equals(current));
        if (same) {
            return "unchanged";
        }
        activity.runOnUiThread(() -> {
            activity.backend.persistRemoteBackendUrl(normalized);
            Toast.makeText(
                    activity,
                    normalized == null
                        ? R.string.remote_backend_switching_local
                        : R.string.remote_backend_switching_remote,
                    Toast.LENGTH_SHORT)
                .show();
            activity.backend.restartAppForBackendChange();
        });
        return "ok";
    }
}
