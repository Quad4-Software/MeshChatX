// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;

/**
 * JS bridge storage mode, plugin path, APK share, and process restart.
 */
final class MeshChatBridgeStorage {
    private final MainActivity activity;

    MeshChatBridgeStorage(MainActivity activity) {
        this.activity = activity;
    }

    String getSidebandPluginsDefaultPath() {
        try {
            File dir = new File(
                AndroidStorageManager.resolveActiveBaseDir(activity),
                "meshchatx/sideband-plugins"
            );
            if (!dir.isDirectory() && !dir.mkdirs()) {
                return AndroidStorageManager.resolveActiveBaseDir(activity).getAbsolutePath();
            }
            return dir.getAbsolutePath();
        } catch (Exception e) {
            return "";
        }
    }

    void shareApk() {
        activity.runOnUiThread(() -> {
            try {
                String srcPath = activity.getApplicationInfo().sourceDir;
                File src = new File(srcPath);
                if (!src.isFile()) {
                    Toast.makeText(activity, R.string.share_apk_unavailable, Toast.LENGTH_LONG).show();
                    return;
                }
                File cacheDir = new File(activity.getCacheDir(), "apk_share");
                if (!cacheDir.isDirectory() && !cacheDir.mkdirs()) {
                    Toast.makeText(activity, R.string.share_apk_failed, Toast.LENGTH_LONG).show();
                    return;
                }
                String ver = "unknown";
                try {
                    android.content.pm.PackageInfo pi =
                        activity
                            .getPackageManager()
                            .getPackageInfo(activity.getPackageName(), 0);
                    if (pi.versionName != null && !pi.versionName.isEmpty()) {
                        ver = pi.versionName.replaceAll("[^A-Za-z0-9._-]+", "_");
                    }
                } catch (PackageManager.NameNotFoundException ignored) {
                }
                File dest = new File(cacheDir, "meshchatx-" + ver + ".apk");
                try (FileInputStream in = new FileInputStream(src);
                    FileOutputStream out = new FileOutputStream(dest, false)) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                    out.flush();
                }
                Uri uri =
                    FileProvider.getUriForFile(
                        activity, activity.getPackageName() + ".fileprovider", dest);
                Intent share = new Intent(Intent.ACTION_SEND);
                share.setType("application/vnd.android.package-archive");
                share.putExtra(Intent.EXTRA_STREAM, uri);
                share.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                share.setClipData(
                    ClipData.newUri(
                        activity.getContentResolver(),
                        activity.getString(R.string.share_apk_chooser_title),
                        uri));
                activity.startActivity(
                    Intent.createChooser(
                        share, activity.getString(R.string.share_apk_chooser_title)));
            } catch (Exception e) {
                String msg = activity.getString(R.string.share_apk_failed);
                if (e.getMessage() != null && !e.getMessage().isEmpty()) {
                    msg = msg + ": " + e.getMessage();
                }
                Toast.makeText(activity, msg, Toast.LENGTH_LONG).show();
            }
        });
    }

    String getAndroidStorageStatus() {
        try {
            int versionCode = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionCode;
            return AndroidStorageManager.statusJson(activity, versionCode);
        } catch (PackageManager.NameNotFoundException e) {
            return "{}";
        } catch (Exception e) {
            return "{}";
        }
    }

    void setAndroidStorageMode(String mode) {
        AndroidStorageManager.setConfiguredMode(activity, mode);
    }

    void markAndroidStorageSetupCompleted() {
        AndroidStorageManager.markSetupCompleted(activity);
    }

    void scheduleCopyToExternalAndRestart() {
        AndroidStorageManager.scheduleCopyToExternal(activity);
    }

    void keepInternalStorageAndDismiss() {
        try {
            int versionCode =
                activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionCode;
            AndroidStorageManager.keepInternalAndDismissUpgrade(activity, versionCode);
        } catch (PackageManager.NameNotFoundException ignored) {
            AndroidStorageManager.setConfiguredMode(activity, AndroidStorageManager.MODE_INTERNAL);
            AndroidStorageManager.markSetupCompleted(activity);
        }
    }

    void restartApp() {
        activity.runOnUiThread(() -> {
            activity.finishAffinity();
            android.os.Process.killProcess(android.os.Process.myPid());
        });
    }

    void exitApp() {
        activity.runOnUiThread(() -> {
            activity.finishAffinity();
            android.os.Process.killProcess(android.os.Process.myPid());
        });
    }

    String getPlatform() {
        return "android";
    }
}
