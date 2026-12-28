// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.app.UiModeManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.os.Build;
import android.view.WindowManager;

import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.content.ContextCompat;

/**
 * Shell preferences for theme, screenshot blocking, and clipboard privacy.
 */
final class MeshChatShellPrefs {
    static final String SHELL_PREFS = "meshchatx_shell";
    static final String PREF_UI_THEME = "ui_theme";
    static final String PREF_BLOCK_SCREENSHOTS = "block_screenshots";
    static final String PREF_CLEAR_CLIPBOARD_ON_BACKGROUND = "clear_clipboard_on_background";
    static final String PREF_REMOTE_BACKEND_URL = "remote_backend_url";
    static final String THEME_DARK = "dark";
    static final String THEME_LIGHT = "light";
    static final String THEME_SYSTEM = "system";

    private final MainActivity activity;

    MeshChatShellPrefs(MainActivity activity) {
        this.activity = activity;
    }

    static String normalizeUiThemePreference(String theme) {
        if (THEME_LIGHT.equals(theme) || THEME_DARK.equals(theme) || THEME_SYSTEM.equals(theme)) {
            return theme;
        }
        return THEME_SYSTEM;
    }

    String resolvePreferredUiTheme() {
        SharedPreferences prefs = activity.getSharedPreferences(SHELL_PREFS, Context.MODE_PRIVATE);
        return normalizeUiThemePreference(prefs.getString(PREF_UI_THEME, null));
    }

    boolean isSystemDarkMode() {
        // UiModeManager reports the OS-level night flag (API 29+). Below
        // that the app configuration already tracks the system while local
        // night mode follows the system.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            UiModeManager uiModeManager = activity.getSystemService(UiModeManager.class);
            if (uiModeManager != null) {
                int nightMode = uiModeManager.getNightMode();
                if (nightMode == UiModeManager.MODE_NIGHT_YES) {
                    return true;
                }
                if (nightMode == UiModeManager.MODE_NIGHT_NO) {
                    return false;
                }
            }
        }
        int nightMode =
            activity.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightMode == Configuration.UI_MODE_NIGHT_YES;
    }

    boolean resolvesToDarkUiTheme(String theme) {
        if (THEME_LIGHT.equals(theme)) {
            return false;
        }
        if (THEME_DARK.equals(theme)) {
            return true;
        }
        return isSystemDarkMode();
    }

    int nightModeForUiTheme(String theme) {
        if (THEME_SYSTEM.equals(theme)) {
            return AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM;
        }
        return resolvesToDarkUiTheme(theme)
            ? AppCompatDelegate.MODE_NIGHT_YES
            : AppCompatDelegate.MODE_NIGHT_NO;
    }

    void persistPreferredUiTheme(String theme) {
        activity.getSharedPreferences(SHELL_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putString(PREF_UI_THEME, normalizeUiThemePreference(theme))
            .apply();
    }

    void applyShellCanvasTheme(String theme) {
        boolean dark = resolvesToDarkUiTheme(theme);
        int canvasColor = ContextCompat.getColor(
            activity,
            dark ? R.color.meshchat_canvas_dark : R.color.meshchat_canvas_light
        );
        activity.getWindow().getDecorView().setBackgroundColor(canvasColor);
        android.view.View content = activity.findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(canvasColor);
        }
        if (activity.webView != null) {
            activity.webView.setBackgroundColor(canvasColor);
        }
        if (activity.loadingText != null) {
            activity.loadingText.setTextColor(
                ContextCompat.getColor(activity, dark ? R.color.white : R.color.black)
            );
        }
    }

    void setUiThemeFromBridge(String theme) {
        String normalized = normalizeUiThemePreference(theme);
        persistPreferredUiTheme(normalized);
        applyShellCanvasTheme(normalized);
        // Update night mode without forcing an immediate recreate mid-session.
        // Next cold start applies local night mode before setContentView.
        int desired = nightModeForUiTheme(normalized);
        if (activity.getDelegate().getLocalNightMode() != desired) {
            activity.getDelegate().setLocalNightMode(desired);
        }
    }

    boolean isBlockScreenshotsEnabled() {
        return activity.getSharedPreferences(SHELL_PREFS, Context.MODE_PRIVATE)
            .getBoolean(PREF_BLOCK_SCREENSHOTS, false);
    }

    void setBlockScreenshotsEnabled(boolean enabled) {
        activity.getSharedPreferences(SHELL_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_BLOCK_SCREENSHOTS, enabled)
            .apply();
        applyBlockScreenshots(enabled);
    }

    void applyBlockScreenshots(boolean enabled) {
        if (enabled) {
            activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        } else {
            activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
    }

    boolean isClearClipboardOnBackgroundEnabled() {
        return activity.getSharedPreferences(SHELL_PREFS, Context.MODE_PRIVATE)
            .getBoolean(PREF_CLEAR_CLIPBOARD_ON_BACKGROUND, false);
    }

    void setClearClipboardOnBackgroundEnabled(boolean enabled) {
        activity.getSharedPreferences(SHELL_PREFS, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_CLEAR_CLIPBOARD_ON_BACKGROUND, enabled)
            .apply();
    }

    void clearPrimaryClipboard() {
        try {
            ClipboardManager clipboard =
                (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
            if (clipboard == null) {
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                clipboard.clearPrimaryClip();
            } else {
                clipboard.setPrimaryClip(ClipData.newPlainText("", ""));
            }
        } catch (Exception ignored) {
            // Clipboard access can fail on locked devices or OEM builds.
        }
    }

    String getClipboardText() {
        try {
            ClipboardManager clipboard =
                (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
            if (clipboard == null || !clipboard.hasPrimaryClip()) {
                return null;
            }
            ClipData clip = clipboard.getPrimaryClip();
            if (clip == null || clip.getItemCount() < 1) {
                return null;
            }
            CharSequence text = clip.getItemAt(0).coerceToText(activity);
            return text != null ? text.toString() : null;
        } catch (Exception ignored) {
            // Clipboard access can fail on locked devices or OEM builds.
            return null;
        }
    }
}
