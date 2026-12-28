// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.widget.Toast;

import androidx.annotation.Nullable;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * Runtime permission prompts and WebView permission callbacks for the Android shell.
 */
final class MeshChatPermissionController {
    static final int RUNTIME_PERMISSIONS_REQUEST_CODE = 1001;
    static final int WEB_MEDIA_PERMISSION_REQUEST_CODE = 1003;
    static final int RNODE_BLUETOOTH_PERMISSION_REQUEST_CODE = 1004;
    static final int WEBVIEW_GEOLOCATION_PERMISSION_REQUEST_CODE = 1006;
    static final int NEARBY_WIFI_PERMISSION_REQUEST_CODE = 1007;
    static final int BRIDGE_LOCATION_PERMISSION_REQUEST_CODE = 1008;
    static final String PREFS_NAME = "meshchatx";
    static final String PREF_BATTERY_OPT_REQUESTED = "battery_opt_requested";
    private static final String PREF_BT_PERM_PROMPTED_PREFIX = "bt_perm_prompted_";
    private static final String PREF_NEARBY_WIFI_PERM_PROMPTED = "nearby_wifi_perm_prompted";

    private final MainActivity activity;
    PermissionRequest pendingWebPermissionRequest = null;
    @Nullable
    GeolocationPermissions.Callback pendingGeolocationPermissionCallback = null;
    @Nullable
    String pendingGeolocationOrigin = null;

    MeshChatPermissionController(MainActivity activity) {
        this.activity = activity;
    }

    void requestRuntimePermissionsIfNeeded() {
        List<String> missingPermissions = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            addIfMissing(missingPermissions, Manifest.permission.POST_NOTIFICATIONS);
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            addIfMissing(missingPermissions, Manifest.permission.WRITE_EXTERNAL_STORAGE);
        }
        if (!missingPermissions.isEmpty()) {
            ActivityCompat.requestPermissions(
                activity,
                missingPermissions.toArray(new String[0]),
                RUNTIME_PERMISSIONS_REQUEST_CODE
            );
        } else {
            requestBatteryOptimizationExemptionIfNeeded();
        }
    }

    void requestBatteryOptimizationExemptionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return;
        }

        PowerManager powerManager = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
        if (powerManager != null && powerManager.isIgnoringBatteryOptimizations(activity.getPackageName())) {
            return;
        }

        boolean requestedBefore = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(PREF_BATTERY_OPT_REQUESTED, false);
        if (requestedBefore) {
            return;
        }
        activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_BATTERY_OPT_REQUESTED, true)
            .apply();

        Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
        intent.setData(Uri.parse("package:" + activity.getPackageName()));
        try {
            activity.startActivity(intent);
        } catch (ActivityNotFoundException e) {
            try {
                activity.startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
            } catch (ActivityNotFoundException ignored) {
                Toast.makeText(
                    activity,
                    "Open battery settings and allow unrestricted background usage for MeshChatX",
                    Toast.LENGTH_LONG
                ).show();
            }
        }
    }

    void addIfMissing(List<String> missingPermissions, String permission) {
        if (ContextCompat.checkSelfPermission(activity, permission) != PackageManager.PERMISSION_GRANTED) {
            missingPermissions.add(permission);
        }
    }

    void openAppPermissionSettings() {
        AppSettingsLauncher.openAppDetails(activity);
    }

    boolean openBluetoothPermissionSettings() {
        return AppSettingsLauncher.openBluetoothSettings(activity);
    }

    boolean wasBluetoothPermissionDeniedPermanently(String permission) {
        if (ContextCompat.checkSelfPermission(activity, permission)
            == PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        // No rationale means either never asked or permanently denied. Once we have
        // prompted (startup or explicit), treat no-rationale as permanent deny.
        boolean prompted =
            activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(PREF_BT_PERM_PROMPTED_PREFIX + permission, false);
        if (!prompted) {
            return false;
        }
        return !ActivityCompat.shouldShowRequestPermissionRationale(activity, permission);
    }

    boolean isBluetoothPermanentlyDenied() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return false;
        }
        String[] needed = new String[] {
            Manifest.permission.BLUETOOTH_CONNECT,
            Manifest.permission.BLUETOOTH_SCAN,
        };
        for (String permission : needed) {
            if (ContextCompat.checkSelfPermission(activity, permission)
                == PackageManager.PERMISSION_GRANTED) {
                continue;
            }
            // After we have prompted once, denied + no rationale means permanent deny.
            // requestPermissions would show no dialog.
            if (wasBluetoothPermissionDeniedPermanently(permission)) {
                return true;
            }
        }
        return false;
    }

    void markBluetoothPermissionPrompted(String permission) {
        activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_BT_PERM_PROMPTED_PREFIX + permission, true)
            .apply();
    }

    boolean isNearbyWifiPermanentlyDenied() {
        boolean prompted =
            activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(PREF_NEARBY_WIFI_PERM_PROMPTED, false);
        if (!prompted) {
            return false;
        }
        String permission = Build.VERSION.SDK_INT >= 33
            ? Manifest.permission.NEARBY_WIFI_DEVICES
            : Manifest.permission.ACCESS_FINE_LOCATION;
        if (ContextCompat.checkSelfPermission(activity, permission)
            == PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        return !ActivityCompat.shouldShowRequestPermissionRationale(activity, permission);
    }

    void markNearbyWifiPermissionPrompted() {
        activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_NEARBY_WIFI_PERM_PROMPTED, true)
            .apply();
    }

    String[] grantableWebPermissionResources(PermissionRequest request) {
        if (request == null) {
            return new String[0];
        }
        List<String> allowed = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                if (ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO)
                    == PackageManager.PERMISSION_GRANTED) {
                    allowed.add(resource);
                }
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                if (ContextCompat.checkSelfPermission(activity, Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) {
                    allowed.add(resource);
                }
            } else {
                allowed.add(resource);
            }
        }
        return allowed.toArray(new String[0]);
    }

    void completePendingWebPermissionRequestFromRuntimeState() {
        if (pendingWebPermissionRequest == null) {
            return;
        }
        String[] allowed = grantableWebPermissionResources(pendingWebPermissionRequest);
        if (allowed.length > 0) {
            pendingWebPermissionRequest.grant(allowed);
        } else {
            pendingWebPermissionRequest.deny();
        }
        pendingWebPermissionRequest = null;
    }

    void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        if (requestCode == WEBVIEW_GEOLOCATION_PERMISSION_REQUEST_CODE) {
            boolean granted = false;
            if (permissions != null && grantResults != null) {
                for (int i = 0; i < permissions.length && i < grantResults.length; i++) {
                    if (grantResults[i] != PackageManager.PERMISSION_GRANTED) {
                        continue;
                    }
                    if (Manifest.permission.ACCESS_FINE_LOCATION.equals(permissions[i])
                        || Manifest.permission.ACCESS_COARSE_LOCATION.equals(permissions[i])) {
                        granted = true;
                        break;
                    }
                }
            }
            if (pendingGeolocationPermissionCallback != null) {
                boolean allow = granted && activity.isTrustedWebOrigin(pendingGeolocationOrigin);
                pendingGeolocationPermissionCallback.invoke(pendingGeolocationOrigin, allow, false);
                pendingGeolocationPermissionCallback = null;
                pendingGeolocationOrigin = null;
            }
            return;
        }
        if (requestCode == WEB_MEDIA_PERMISSION_REQUEST_CODE) {
            if (pendingWebPermissionRequest == null) {
                return;
            }
            boolean granted = grantResults != null && grantResults.length > 0;
            if (granted) {
                for (int result : grantResults) {
                    if (result != PackageManager.PERMISSION_GRANTED) {
                        granted = false;
                        break;
                    }
                }
            }
            if (granted) {
                String[] allowed = grantableWebPermissionResources(pendingWebPermissionRequest);
                if (allowed.length > 0) {
                    pendingWebPermissionRequest.grant(allowed);
                } else {
                    pendingWebPermissionRequest.deny();
                }
            } else {
                pendingWebPermissionRequest.deny();
            }
            pendingWebPermissionRequest = null;
            return;
        }
        if (requestCode == RNODE_BLUETOOTH_PERMISSION_REQUEST_CODE) {
            boolean granted = true;
            if (grantResults == null || grantResults.length == 0) {
                granted = false;
            } else {
                for (int result : grantResults) {
                    if (result != PackageManager.PERMISSION_GRANTED) {
                        granted = false;
                        break;
                    }
                }
            }
            final boolean ok = granted;
            if (!ok && isBluetoothPermanentlyDenied()) {
                openBluetoothPermissionSettings();
                Toast.makeText(
                    activity,
                    "Bluetooth blocked. Enable it in app settings.",
                    Toast.LENGTH_LONG
                ).show();
            }
            if (activity.webView != null) {
                activity.webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('meshchatx-android-permission',"
                        + "{detail:{group:'bluetooth',granted:"
                        + ok
                        + "}}));",
                    null
                );
            }
            return;
        }
        if (requestCode == NEARBY_WIFI_PERMISSION_REQUEST_CODE) {
            boolean granted = grantResults != null && grantResults.length > 0;
            if (granted) {
                for (int result : grantResults) {
                    if (result != PackageManager.PERMISSION_GRANTED) {
                        granted = false;
                        break;
                    }
                }
            }
            final boolean ok = granted;
            if (!ok && isNearbyWifiPermanentlyDenied()) {
                openAppPermissionSettings();
                Toast.makeText(
                    activity,
                    "Nearby devices blocked. Enable it in app settings.",
                    Toast.LENGTH_LONG
                ).show();
            }
            if (activity.webView != null) {
                activity.webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('meshchatx-android-permission',"
                        + "{detail:{group:'nearby_wifi',granted:"
                        + ok
                        + "}}));",
                    null
                );
            }
            return;
        }
        if (requestCode == BRIDGE_LOCATION_PERMISSION_REQUEST_CODE) {
            boolean granted = false;
            if (grantResults != null) {
                for (int result : grantResults) {
                    if (result == PackageManager.PERMISSION_GRANTED) {
                        granted = true;
                        break;
                    }
                }
            }
            final boolean ok = granted;
            if (!ok) {
                Toast.makeText(
                    activity,
                    "Location blocked. Enable it in app settings.",
                    Toast.LENGTH_LONG
                ).show();
            }
            if (activity.webView != null) {
                activity.webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('meshchatx-android-permission',"
                        + "{detail:{group:'location',granted:"
                        + ok
                        + "}}));",
                    null
                );
            }
            return;
        }
        if (requestCode != RUNTIME_PERMISSIONS_REQUEST_CODE) {
            return;
        }
        // Startup BT deny with no rationale: mark permanent path so later Allow
        // Bluetooth opens settings instead of a silent no-op request.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            && permissions != null
            && grantResults != null) {
            for (int i = 0; i < permissions.length && i < grantResults.length; i++) {
                String permission = permissions[i];
                if (!Manifest.permission.BLUETOOTH_CONNECT.equals(permission)
                    && !Manifest.permission.BLUETOOTH_SCAN.equals(permission)) {
                    continue;
                }
                markBluetoothPermissionPrompted(permission);
            }
        }
        requestBatteryOptimizationExemptionIfNeeded();
        completePendingWebPermissionRequestFromRuntimeState();
    }

    void denyPendingOnDestroy() {
        if (pendingWebPermissionRequest != null) {
            pendingWebPermissionRequest.deny();
            pendingWebPermissionRequest = null;
        }
        if (pendingGeolocationPermissionCallback != null) {
            pendingGeolocationPermissionCallback.invoke(pendingGeolocationOrigin, false, false);
            pendingGeolocationPermissionCallback = null;
            pendingGeolocationOrigin = null;
        }
    }
}
