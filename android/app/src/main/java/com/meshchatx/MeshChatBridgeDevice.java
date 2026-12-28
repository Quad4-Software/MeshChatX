// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.hardware.usb.UsbManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.widget.Toast;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * JS bridge device, storage-access, Bluetooth, USB, and RNode helpers.
 */
final class MeshChatBridgeDevice {
    private final MainActivity activity;

    MeshChatBridgeDevice(MainActivity activity) {
        this.activity = activity;
    }

    boolean hasAllFilesAccess() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return Environment.isExternalStorageManager();
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // Scoped storage applies on Android 10 for this app's target SDK.
            return false;
        }
        return ContextCompat.checkSelfPermission(
                activity,
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            )
            == PackageManager.PERMISSION_GRANTED;
    }

    boolean requestAllFilesAccess() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            && Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            activity.runOnUiThread(
                () ->
                    Toast.makeText(
                        activity,
                        "Android 10 does not allow direct access to shared Documents. Use an app-private sync folder.",
                        Toast.LENGTH_LONG
                    ).show()
            );
            return false;
        }
        activity.runOnUiThread(
            () -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                    if (hasAllFilesAccess()) {
                        Toast.makeText(
                            activity,
                            "Shared storage is already available.",
                            Toast.LENGTH_SHORT
                        ).show();
                        return;
                    }
                    ActivityCompat.requestPermissions(
                        activity,
                        new String[] {Manifest.permission.WRITE_EXTERNAL_STORAGE},
                        MeshChatPermissionController.RUNTIME_PERMISSIONS_REQUEST_CODE
                    );
                    return;
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    && Environment.isExternalStorageManager()) {
                    Toast.makeText(
                        activity,
                        "All files access is already granted.",
                        Toast.LENGTH_SHORT
                    ).show();
                    return;
                }
                try {
                    Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                    intent.setData(Uri.parse("package:" + activity.getPackageName()));
                    activity.startActivity(intent);
                } catch (ActivityNotFoundException e) {
                    try {
                        Intent intent = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                        activity.startActivity(intent);
                    } catch (ActivityNotFoundException e2) {
                        Toast.makeText(
                            activity,
                            "Open system settings and grant All files access for MeshChatX.",
                            Toast.LENGTH_LONG
                        ).show();
                    }
                }
            }
        );
        return true;
    }

    String getSharedDocumentsDir() {
        java.io.File docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
        if (docs == null) {
            return "";
        }
        return docs.getAbsolutePath();
    }

    String getBatteryStatus() {
        try {
            int level = -1;
            boolean charging = false;
            BatteryManager batteryManager =
                (BatteryManager) activity.getSystemService(Context.BATTERY_SERVICE);
            if (batteryManager != null) {
                level = batteryManager.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                // BatteryManager may return Integer.MIN_VALUE when unsupported.
                if (level < 0 || level > 100) {
                    level = -1;
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    charging = batteryManager.isCharging();
                }
            }
            IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent batteryStatus = activity.registerReceiver(null, filter);
            if (batteryStatus != null) {
                if (level < 0) {
                    int rawLevel = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                    int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
                    if (rawLevel >= 0 && scale > 0) {
                        level = Math.round((rawLevel * 100f) / scale);
                    }
                }
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                    int status =
                        batteryStatus.getIntExtra(
                            BatteryManager.EXTRA_STATUS,
                            BatteryManager.BATTERY_STATUS_UNKNOWN);
                    charging =
                        status == BatteryManager.BATTERY_STATUS_CHARGING
                            || status == BatteryManager.BATTERY_STATUS_FULL;
                }
            }
            if (level < 0) {
                return "";
            }
            if (level > 100) {
                level = 100;
            }
            return "{\"level\":"
                + level
                + ",\"charging\":"
                + (charging ? "true" : "false")
                + ",\"source\":\"android\"}";
        } catch (Exception e) {
            return "";
        }
    }

    boolean hasBluetoothPermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        return ContextCompat.checkSelfPermission(activity, Manifest.permission.BLUETOOTH_CONNECT)
                == PackageManager.PERMISSION_GRANTED
            && ContextCompat.checkSelfPermission(activity, Manifest.permission.BLUETOOTH_SCAN)
                == PackageManager.PERMISSION_GRANTED;
    }

    String requestBluetoothPermissions() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return "granted";
        }
        if (hasBluetoothPermissions()) {
            return "granted";
        }
        if (activity.permissions.isBluetoothPermanentlyDenied()) {
            activity.runOnUiThread(() -> {
                activity.permissions.openBluetoothPermissionSettings();
                Toast.makeText(
                    activity,
                    "Bluetooth blocked. Enable it in app settings.",
                    Toast.LENGTH_LONG
                ).show();
            });
            return "settings";
        }
        activity.runOnUiThread(() -> {
            List<String> missing = new ArrayList<>();
            activity.permissions.addIfMissing(missing, Manifest.permission.BLUETOOTH_CONNECT);
            activity.permissions.addIfMissing(missing, Manifest.permission.BLUETOOTH_SCAN);
            if (missing.isEmpty()) {
                return;
            }
            for (String permission : missing) {
                activity.permissions.markBluetoothPermissionPrompted(permission);
            }
            ActivityCompat.requestPermissions(
                activity,
                missing.toArray(new String[0]),
                MeshChatPermissionController.RNODE_BLUETOOTH_PERMISSION_REQUEST_CODE
            );
        });
        return "requested";
    }

    boolean hasUsbPermissions() {
        UsbManager manager = (UsbManager) activity.getSystemService(Context.USB_SERVICE);
        if (manager == null) {
            return false;
        }
        java.util.HashMap<String, android.hardware.usb.UsbDevice> devices =
            manager.getDeviceList();
        if (devices == null || devices.isEmpty()) {
            return true;
        }
        for (android.hardware.usb.UsbDevice device : devices.values()) {
            if (!manager.hasPermission(device)) {
                return false;
            }
        }
        return true;
    }

    String requestUsbPermissions() {
        return openRNodeFlasher();
    }

    boolean hasNativeRNodeFlasher() {
        return true;
    }

    boolean hasNearbyWifiPermissions() {
        String permission = Build.VERSION.SDK_INT >= 33
            ? Manifest.permission.NEARBY_WIFI_DEVICES
            : Manifest.permission.ACCESS_FINE_LOCATION;
        return ContextCompat.checkSelfPermission(activity, permission)
            == PackageManager.PERMISSION_GRANTED;
    }

    String requestNearbyWifiPermissions() {
        if (hasNearbyWifiPermissions()) {
            return "granted";
        }
        if (activity.permissions.isNearbyWifiPermanentlyDenied()) {
            activity.runOnUiThread(() -> {
                activity.permissions.openAppPermissionSettings();
                Toast.makeText(
                    activity,
                    "Nearby devices blocked. Enable it in app settings.",
                    Toast.LENGTH_LONG
                ).show();
            });
            return "settings";
        }
        activity.runOnUiThread(() -> {
            String permission = Build.VERSION.SDK_INT >= 33
                ? Manifest.permission.NEARBY_WIFI_DEVICES
                : Manifest.permission.ACCESS_FINE_LOCATION;
            activity.permissions.markNearbyWifiPermissionPrompted();
            ActivityCompat.requestPermissions(
                activity,
                new String[] { permission },
                MeshChatPermissionController.NEARBY_WIFI_PERMISSION_REQUEST_CODE
            );
        });
        return "requested";
    }

    String openRNodeFlasher() {
        try {
            final java.util.concurrent.CountDownLatch latch =
                new java.util.concurrent.CountDownLatch(1);
            final String[] result = new String[] {"error:unknown"};
            activity.runOnUiThread(() -> {
                try {
                    Intent intent =
                        new Intent(activity, com.meshchatx.rnode.RNodeFlasherActivity.class);
                    intent.addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    activity.startActivity(intent);
                    result[0] = "ok";
                } catch (Exception e) {
                    String msg =
                        e.getMessage() != null && !e.getMessage().isEmpty()
                            ? e.getMessage()
                            : "Could not open native RNode flasher";
                    result[0] = "error:" + msg;
                    Toast.makeText(activity, msg, Toast.LENGTH_LONG).show();
                } finally {
                    latch.countDown();
                }
            });
            if (!latch.await(3, java.util.concurrent.TimeUnit.SECONDS)) {
                return "timeout";
            }
            return result[0];
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "interrupted";
        }
    }

    String openBluetoothSettings() {
        try {
            final java.util.concurrent.CountDownLatch latch =
                new java.util.concurrent.CountDownLatch(1);
            final boolean[] launched = new boolean[] {false};
            activity.runOnUiThread(() -> {
                try {
                    launched[0] = activity.permissions.openBluetoothPermissionSettings();
                } finally {
                    latch.countDown();
                }
            });
            if (!latch.await(2, java.util.concurrent.TimeUnit.SECONDS)) {
                return "timeout";
            }
            return launched[0] ? "ok" : "unavailable";
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "interrupted";
        }
    }

    String openUsbSettings() {
        try {
            final java.util.concurrent.CountDownLatch latch =
                new java.util.concurrent.CountDownLatch(1);
            final boolean[] launched = new boolean[] {false};
            activity.runOnUiThread(() -> {
                try {
                    launched[0] = AppSettingsLauncher.openAppDetails(activity);
                } finally {
                    latch.countDown();
                }
            });
            if (!latch.await(2, java.util.concurrent.TimeUnit.SECONDS)) {
                return "timeout";
            }
            return launched[0] ? "ok" : "unavailable";
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "interrupted";
        }
    }
}
