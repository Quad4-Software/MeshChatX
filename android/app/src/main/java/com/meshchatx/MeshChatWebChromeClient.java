// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.Manifest;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Toast;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * WebChromeClient for geolocation, media permissions, and the file chooser.
 */
final class MeshChatWebChromeClient extends WebChromeClient {
    private final MainActivity activity;

    MeshChatWebChromeClient(MainActivity activity) {
        this.activity = activity;
    }

    @Override
    public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
        activity.runOnUiThread(() -> {
            if (callback == null) {
                return;
            }
            if (!activity.isTrustedWebOrigin(origin)) {
                callback.invoke(origin, false, false);
                return;
            }
            if (ContextCompat.checkSelfPermission(activity, Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(activity, Manifest.permission.ACCESS_COARSE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED) {
                callback.invoke(origin, true, false);
                return;
            }
            activity.permissions.pendingGeolocationOrigin = origin;
            activity.permissions.pendingGeolocationPermissionCallback = callback;
            ActivityCompat.requestPermissions(
                activity,
                new String[] {
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                },
                MeshChatPermissionController.WEBVIEW_GEOLOCATION_PERMISSION_REQUEST_CODE
            );
        });
    }

    @Override
    public void onGeolocationPermissionsHidePrompt() {
        activity.runOnUiThread(() -> {
            activity.permissions.pendingGeolocationPermissionCallback = null;
            activity.permissions.pendingGeolocationOrigin = null;
        });
    }

    @Override
    public void onPermissionRequest(final PermissionRequest request) {
        activity.runOnUiThread(() -> {
            if (request == null) {
                return;
            }
            if (!activity.isTrustedWebOrigin(request.getOrigin() != null ? request.getOrigin().toString() : null)) {
                request.deny();
                return;
            }

            boolean needsAudioCapture = false;
            boolean needsVideoCapture = false;
            for (String resource : request.getResources()) {
                if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                    needsAudioCapture = true;
                } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                    needsVideoCapture = true;
                }
            }

            if (!needsAudioCapture && !needsVideoCapture) {
                request.grant(request.getResources());
                return;
            }

            List<String> missingPermissions = new ArrayList<>();
            if (
                needsAudioCapture &&
                ContextCompat.checkSelfPermission(activity, Manifest.permission.RECORD_AUDIO)
                    != PackageManager.PERMISSION_GRANTED
            ) {
                missingPermissions.add(Manifest.permission.RECORD_AUDIO);
            }
            if (
                needsVideoCapture &&
                ContextCompat.checkSelfPermission(activity, Manifest.permission.CAMERA)
                    != PackageManager.PERMISSION_GRANTED
            ) {
                missingPermissions.add(Manifest.permission.CAMERA);
            }
            if (missingPermissions.isEmpty()) {
                String[] allowed = activity.permissions.grantableWebPermissionResources(request);
                if (allowed.length > 0) {
                    request.grant(allowed);
                } else {
                    request.deny();
                }
                return;
            }

            activity.permissions.pendingWebPermissionRequest = request;
            ActivityCompat.requestPermissions(
                activity,
                missingPermissions.toArray(new String[0]),
                MeshChatPermissionController.WEB_MEDIA_PERMISSION_REQUEST_CODE
            );
        });
    }

    @Override
    public void onPermissionRequestCanceled(PermissionRequest request) {
        activity.runOnUiThread(() -> {
            if (activity.permissions.pendingWebPermissionRequest == request) {
                activity.permissions.pendingWebPermissionRequest = null;
            }
        });
    }

    @Override
    public boolean onShowFileChooser(
        WebView webView,
        ValueCallback<Uri[]> filePathCallback,
        WebChromeClient.FileChooserParams fileChooserParams
    ) {
        if (activity.filePathCallback != null) {
            activity.filePathCallback.onReceiveValue(null);
        }
        activity.filePathCallback = filePathCallback;

        Intent chooserIntent;
        try {
            chooserIntent = fileChooserParams != null
                ? fileChooserParams.createIntent()
                : new Intent(Intent.ACTION_GET_CONTENT);
        } catch (Exception e) {
            chooserIntent = new Intent(Intent.ACTION_GET_CONTENT);
        }
        chooserIntent.addCategory(Intent.CATEGORY_OPENABLE);
        if (chooserIntent.getType() == null) {
            chooserIntent.setType("*/*");
        }
        if (fileChooserParams != null && fileChooserParams.getAcceptTypes() != null) {
            String[] acceptTypes = fileChooserParams.getAcceptTypes();
            ArrayList<String> mimeTypes = new ArrayList<>();
            for (String acceptType : acceptTypes) {
                if (acceptType == null || acceptType.isEmpty()) {
                    continue;
                }
                String trimmed = acceptType.trim();
                if (trimmed.startsWith(".")) {
                    // Extension filters are not valid MIME types for EXTRA_MIME_TYPES.
                    // Use octet-stream so identity backups without a MIME mapping remain selectable.
                    if (!mimeTypes.contains("application/octet-stream")) {
                        mimeTypes.add("application/octet-stream");
                    }
                    if (!mimeTypes.contains("*/*")) {
                        mimeTypes.add("*/*");
                    }
                } else if (!mimeTypes.contains(trimmed)) {
                    mimeTypes.add(trimmed);
                }
            }
            if (!mimeTypes.isEmpty()) {
                chooserIntent.putExtra(
                    Intent.EXTRA_MIME_TYPES,
                    mimeTypes.toArray(new String[0])
                );
            } else {
                chooserIntent.setType("*/*");
            }
        }
        boolean allowMultiple = fileChooserParams != null && fileChooserParams.getMode()
            == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        chooserIntent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowMultiple);

        try {
            activity.filePickerLauncher.launch(chooserIntent);
        } catch (ActivityNotFoundException e) {
            if (activity.filePathCallback != null) {
                activity.filePathCallback.onReceiveValue(null);
                activity.filePathCallback = null;
            }
            Toast.makeText(activity, "No file picker available", Toast.LENGTH_SHORT).show();
            return false;
        }
        return true;
    }
}
