// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.webkit.JavascriptInterface;

final class MeshChatXAndroidBridge {
    private final MainActivity activity;
    private final MeshChatBridgeDownloads downloads;
    private final MeshChatBridgeLocation location;
    private final MeshChatBridgeDevice device;
    private final MeshChatBridgeNotifications notifications;
    private final MeshChatBridgeStorage storage;
    private final MeshChatBridgeAudio audio;
    private final MeshChatBridgeShell shell;

    MeshChatXAndroidBridge(MainActivity activity) {
        this.activity = activity;
        this.downloads = new MeshChatBridgeDownloads(activity);
        this.location = new MeshChatBridgeLocation(activity);
        this.device = new MeshChatBridgeDevice(activity);
        this.notifications = new MeshChatBridgeNotifications();
        this.storage = new MeshChatBridgeStorage(activity);
        this.audio = new MeshChatBridgeAudio(activity);
        this.shell = new MeshChatBridgeShell(activity);
    }

    @JavascriptInterface
    public boolean armBridge(String token) {
        return activity.armBridge(token);
    }

    @JavascriptInterface
    public void saveDownload(String bridgeToken, String fileName, String base64Data) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        downloads.saveDownload(fileName, base64Data);
    }

    @JavascriptInterface
    public void saveDownloadWithId(String bridgeToken, String downloadId, String fileName, String base64Data) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        downloads.saveDownloadWithId(downloadId, fileName, base64Data);
    }

    @JavascriptInterface
    public String saveDownloadBegin(String bridgeToken, String fileName) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return downloads.saveDownloadBegin(fileName);
    }

    @JavascriptInterface
    public boolean saveDownloadAppend(String bridgeToken, String saveId, String base64Data) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return downloads.saveDownloadAppend(saveId, base64Data);
    }

    @JavascriptInterface
    public boolean saveDownloadFinish(String bridgeToken, String saveId) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return downloads.saveDownloadFinish(saveId);
    }

    @JavascriptInterface
    public boolean saveDownloadFinishWithId(String bridgeToken, String saveId, String downloadId) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return downloads.saveDownloadFinishWithId(saveId, downloadId);
    }

    @JavascriptInterface
    public void saveDownloadAbort(String bridgeToken, String saveId) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        downloads.saveDownloadAbort(saveId);
    }

    @JavascriptInterface
    public void downloadSessionStart(String bridgeToken, String sessionId) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        downloads.downloadSessionStart(sessionId);
    }

    @JavascriptInterface
    public void downloadSessionEnd(String bridgeToken, String sessionId) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        downloads.downloadSessionEnd(sessionId);
    }

    @JavascriptInterface
    public void showDownloadProgress(String bridgeToken, String downloadId, String fileName, int percent) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        downloads.showDownloadProgress(downloadId, fileName, percent);
    }

    @JavascriptInterface
    public void downloadFailed(String bridgeToken, String downloadId, String fileName) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        downloads.downloadFailed(downloadId, fileName);
    }

    @JavascriptInterface
    public void cancelDownloadNotification(String bridgeToken, String downloadId) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        downloads.cancelDownloadNotification(downloadId);
    }

    @JavascriptInterface
    public void exitApp(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        storage.exitApp();
    }

    @JavascriptInterface
    public String getPlatform(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return storage.getPlatform();
    }

    @JavascriptInterface
    public boolean isLocationPermissionGranted(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return location.isLocationPermissionGranted();
    }

    @JavascriptInterface
    public void requestLocationPermission(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        location.requestLocationPermission();
    }

    @JavascriptInterface
    public String getLastKnownLocation(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return location.getLastKnownLocation();
    }

    @JavascriptInterface
    public void requestFreshLocation(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        location.requestFreshLocation();
    }

    @JavascriptInterface
    public boolean hasAllFilesAccess(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return device.hasAllFilesAccess();
    }

    @JavascriptInterface
    public boolean requestAllFilesAccess(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return device.requestAllFilesAccess();
    }

    @JavascriptInterface
    public String getSharedDocumentsDir(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return device.getSharedDocumentsDir();
    }

    @JavascriptInterface
    public String getBatteryStatus(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return device.getBatteryStatus();
    }

    @JavascriptInterface
    public String getPreferredUiTheme(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return shell.getPreferredUiTheme();
    }

    @JavascriptInterface
    public void setUiTheme(String bridgeToken, String theme) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        shell.setUiTheme(theme);
    }

    @JavascriptInterface
    public boolean getBlockScreenshots(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return shell.getBlockScreenshots();
    }

    @JavascriptInterface
    public void setBlockScreenshots(String bridgeToken, boolean enabled) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        shell.setBlockScreenshots(enabled);
    }

    @JavascriptInterface
    public boolean getClearClipboardOnBackground(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return shell.getClearClipboardOnBackground();
    }

    @JavascriptInterface
    public void setClearClipboardOnBackground(String bridgeToken, boolean enabled) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        shell.setClearClipboardOnBackground(enabled);
    }

    @JavascriptInterface
    public String getClipboardText(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return shell.getClipboardText();
    }

    @JavascriptInterface
    public String getRemoteBackendUrl(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return shell.getRemoteBackendUrl();
    }

    @JavascriptInterface
    public String getEffectiveBackendUrl(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return shell.getEffectiveBackendUrl();
    }

    @JavascriptInterface
    public boolean isRemoteBackend(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return shell.isRemoteBackend();
    }

    @JavascriptInterface
    public String setRemoteBackendUrlAndRestart(String bridgeToken, String url) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return shell.setRemoteBackendUrlAndRestart(url);
    }

    @JavascriptInterface
    public String getSidebandPluginsDefaultPath(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return storage.getSidebandPluginsDefaultPath();
    }

    @JavascriptInterface
    public void shareApk(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        storage.shareApk();
    }

    @JavascriptInterface
    public boolean hasBluetoothPermissions(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return device.hasBluetoothPermissions();
    }

    @JavascriptInterface
    public String requestBluetoothPermissions(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return device.requestBluetoothPermissions();
    }

    @JavascriptInterface
    public boolean hasUsbPermissions(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return device.hasUsbPermissions();
    }

    @JavascriptInterface
    public String requestUsbPermissions(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return device.requestUsbPermissions();
    }

    @JavascriptInterface
    public boolean hasNativeRNodeFlasher(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return device.hasNativeRNodeFlasher();
    }

    @JavascriptInterface
    public boolean hasNearbyWifiPermissions(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return device.hasNearbyWifiPermissions();
    }

    @JavascriptInterface
    public String requestNearbyWifiPermissions(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return device.requestNearbyWifiPermissions();
    }

    @JavascriptInterface
    public String openRNodeFlasher(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return device.openRNodeFlasher();
    }

    @JavascriptInterface
    public String openBluetoothSettings(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return device.openBluetoothSettings();
    }

    @JavascriptInterface
    public String openUsbSettings(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return device.openUsbSettings();
    }

    @JavascriptInterface
    public boolean isNativePcmAudioAvailable(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return audio.isNativePcmAudioAvailable();
    }

    @JavascriptInterface
    public boolean isNativeWavAttachmentAvailable(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return audio.isNativeWavAttachmentAvailable();
    }

    @JavascriptInterface
    public boolean isTelephoneNativeAudioAvailable(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return audio.isTelephoneNativeAudioAvailable();
    }

    @JavascriptInterface
    public String startTelephoneNativeAudio(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return audio.startTelephoneNativeAudio();
    }

    @JavascriptInterface
    public void stopTelephoneNativeAudio(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        audio.stopTelephoneNativeAudio();
    }

    @JavascriptInterface
    public boolean isTelephoneNativeAudioActive(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return false;
        }

        return audio.isTelephoneNativeAudioActive();
    }

    @JavascriptInterface
    public String startNativeWavAttachment(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return audio.startNativeWavAttachment();
    }

    @JavascriptInterface
    public void stopNativeWavAttachment(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        audio.stopNativeWavAttachment();
    }

    @JavascriptInterface
    public void cancelNativeWavAttachment(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        audio.cancelNativeWavAttachment();
    }

    @JavascriptInterface
    public void showNotification(String bridgeToken, String title, String body) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.showNotification(title, body);
    }

    @JavascriptInterface
    public void showMessageNotification(String bridgeToken, String title, String body, String destinationHash) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.showMessageNotification(title, body, destinationHash);
    }

    @JavascriptInterface
    public void cancelMessageNotifications(String bridgeToken, String destinationHash) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.cancelMessageNotifications(destinationHash);
    }

    @JavascriptInterface
    public void cancelAllMessageNotifications(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.cancelAllMessageNotifications();
    }

    @JavascriptInterface
    public void setOpenConversationHashes(String bridgeToken, String csv) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.setOpenConversationHashes(csv);
    }

    @JavascriptInterface
    public void setDoNotDisturbEnabled(String bridgeToken, boolean enabled) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.setDoNotDisturbEnabled(enabled);
    }

    @JavascriptInterface
    public void showIncomingCallNotification(String bridgeToken, String callerName) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.showIncomingCallNotification(callerName);
    }

    @JavascriptInterface
    public void showMissedCallNotification(String bridgeToken, String title, String body) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.showMissedCallNotification(title, body);
    }

    @JavascriptInterface
    public void cancelIncomingCallNotification(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        notifications.cancelIncomingCallNotification();
    }

    @JavascriptInterface
    public String getAndroidStorageStatus(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return null;
        }

        return storage.getAndroidStorageStatus();
    }

    @JavascriptInterface
    public void setAndroidStorageMode(String bridgeToken, String mode) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        storage.setAndroidStorageMode(mode);
    }

    @JavascriptInterface
    public void markAndroidStorageSetupCompleted(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        storage.markAndroidStorageSetupCompleted();
    }

    @JavascriptInterface
    public void scheduleCopyToExternalAndRestart(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        storage.scheduleCopyToExternalAndRestart();
    }

    @JavascriptInterface
    public void keepInternalStorageAndDismiss(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        storage.keepInternalStorageAndDismiss();
    }

    @JavascriptInterface
    public void restartApp(String bridgeToken) {
        if (!activity.isBridgeCallAllowed(bridgeToken)) {
            return;
        }

        storage.restartApp();
    }

    @JavascriptInterface
    public void saveDownload(String fileName, String base64Data) {
        saveDownload(null, fileName, base64Data);
    }

    @JavascriptInterface
    public void saveDownloadWithId(String downloadId, String fileName, String base64Data) {
        saveDownloadWithId(null, downloadId, fileName, base64Data);
    }

    @JavascriptInterface
    public String saveDownloadBegin(String fileName) {
        return saveDownloadBegin(null, fileName);
    }

    @JavascriptInterface
    public boolean saveDownloadAppend(String saveId, String base64Data) {
        return saveDownloadAppend(null, saveId, base64Data);
    }

    @JavascriptInterface
    public boolean saveDownloadFinish(String saveId) {
        return saveDownloadFinish(null, saveId);
    }

    @JavascriptInterface
    public boolean saveDownloadFinishWithId(String saveId, String downloadId) {
        return saveDownloadFinishWithId(null, saveId, downloadId);
    }

    @JavascriptInterface
    public void saveDownloadAbort(String saveId) {
        saveDownloadAbort(null, saveId);
    }

    @JavascriptInterface
    public void downloadSessionStart(String sessionId) {
        downloadSessionStart(null, sessionId);
    }

    @JavascriptInterface
    public void downloadSessionEnd(String sessionId) {
        downloadSessionEnd(null, sessionId);
    }

    @JavascriptInterface
    public void showDownloadProgress(String downloadId, String fileName, int percent) {
        showDownloadProgress(null, downloadId, fileName, percent);
    }

    @JavascriptInterface
    public void downloadFailed(String downloadId, String fileName) {
        downloadFailed(null, downloadId, fileName);
    }

    @JavascriptInterface
    public void cancelDownloadNotification(String downloadId) {
        cancelDownloadNotification(null, downloadId);
    }

    @JavascriptInterface
    public void exitApp() {
        exitApp(null);
    }

    @JavascriptInterface
    public String getPlatform() {
        return getPlatform(null);
    }

    @JavascriptInterface
    public boolean isLocationPermissionGranted() {
        return isLocationPermissionGranted(null);
    }

    @JavascriptInterface
    public void requestLocationPermission() {
        requestLocationPermission(null);
    }

    @JavascriptInterface
    public String getLastKnownLocation() {
        return getLastKnownLocation(null);
    }

    @JavascriptInterface
    public void requestFreshLocation() {
        requestFreshLocation(null);
    }

    @JavascriptInterface
    public boolean hasAllFilesAccess() {
        return hasAllFilesAccess(null);
    }

    @JavascriptInterface
    public boolean requestAllFilesAccess() {
        return requestAllFilesAccess(null);
    }

    @JavascriptInterface
    public String getSharedDocumentsDir() {
        return getSharedDocumentsDir(null);
    }

    @JavascriptInterface
    public String getBatteryStatus() {
        return getBatteryStatus(null);
    }

    @JavascriptInterface
    public String getPreferredUiTheme() {
        return getPreferredUiTheme(null);
    }

    @JavascriptInterface
    public void setUiTheme(String theme) {
        setUiTheme(null, theme);
    }

    @JavascriptInterface
    public boolean getBlockScreenshots() {
        return getBlockScreenshots(null);
    }

    @JavascriptInterface
    public void setBlockScreenshots(boolean enabled) {
        setBlockScreenshots(null, enabled);
    }

    @JavascriptInterface
    public boolean getClearClipboardOnBackground() {
        return getClearClipboardOnBackground(null);
    }

    @JavascriptInterface
    public void setClearClipboardOnBackground(boolean enabled) {
        setClearClipboardOnBackground(null, enabled);
    }

    @JavascriptInterface
    public String getClipboardText() {
        return getClipboardText(null);
    }

    @JavascriptInterface
    public String getRemoteBackendUrl() {
        return getRemoteBackendUrl(null);
    }

    @JavascriptInterface
    public String getEffectiveBackendUrl() {
        return getEffectiveBackendUrl(null);
    }

    @JavascriptInterface
    public boolean isRemoteBackend() {
        return isRemoteBackend(null);
    }

    @JavascriptInterface
    public String setRemoteBackendUrlAndRestart(String url) {
        return setRemoteBackendUrlAndRestart(null, url);
    }

    @JavascriptInterface
    public String getSidebandPluginsDefaultPath() {
        return getSidebandPluginsDefaultPath(null);
    }

    @JavascriptInterface
    public void shareApk() {
        shareApk(null);
    }

    @JavascriptInterface
    public boolean hasBluetoothPermissions() {
        return hasBluetoothPermissions(null);
    }

    @JavascriptInterface
    public String requestBluetoothPermissions() {
        return requestBluetoothPermissions(null);
    }

    @JavascriptInterface
    public boolean hasUsbPermissions() {
        return hasUsbPermissions(null);
    }

    @JavascriptInterface
    public String requestUsbPermissions() {
        return requestUsbPermissions(null);
    }

    @JavascriptInterface
    public boolean hasNativeRNodeFlasher() {
        return hasNativeRNodeFlasher(null);
    }

    @JavascriptInterface
    public boolean hasNearbyWifiPermissions() {
        return hasNearbyWifiPermissions(null);
    }

    @JavascriptInterface
    public String requestNearbyWifiPermissions() {
        return requestNearbyWifiPermissions(null);
    }

    @JavascriptInterface
    public String openRNodeFlasher() {
        return openRNodeFlasher(null);
    }

    @JavascriptInterface
    public String openBluetoothSettings() {
        return openBluetoothSettings(null);
    }

    @JavascriptInterface
    public String openUsbSettings() {
        return openUsbSettings(null);
    }

    @JavascriptInterface
    public boolean isNativePcmAudioAvailable() {
        return isNativePcmAudioAvailable(null);
    }

    @JavascriptInterface
    public boolean isNativeWavAttachmentAvailable() {
        return isNativeWavAttachmentAvailable(null);
    }

    @JavascriptInterface
    public boolean isTelephoneNativeAudioAvailable() {
        return isTelephoneNativeAudioAvailable(null);
    }

    @JavascriptInterface
    public String startTelephoneNativeAudio() {
        return startTelephoneNativeAudio(null);
    }

    @JavascriptInterface
    public void stopTelephoneNativeAudio() {
        stopTelephoneNativeAudio(null);
    }

    @JavascriptInterface
    public boolean isTelephoneNativeAudioActive() {
        return isTelephoneNativeAudioActive(null);
    }

    @JavascriptInterface
    public String startNativeWavAttachment() {
        return startNativeWavAttachment(null);
    }

    @JavascriptInterface
    public void stopNativeWavAttachment() {
        stopNativeWavAttachment(null);
    }

    @JavascriptInterface
    public void cancelNativeWavAttachment() {
        cancelNativeWavAttachment(null);
    }

    @JavascriptInterface
    public void showNotification(String title, String body) {
        showNotification(null, title, body);
    }

    @JavascriptInterface
    public void showMessageNotification(String title, String body, String destinationHash) {
        showMessageNotification(null, title, body, destinationHash);
    }

    @JavascriptInterface
    public void cancelMessageNotifications(String destinationHash) {
        cancelMessageNotifications(null, destinationHash);
    }

    @JavascriptInterface
    public void cancelAllMessageNotifications() {
        cancelAllMessageNotifications(null);
    }

    @JavascriptInterface
    public void setOpenConversationHashes(String csv) {
        setOpenConversationHashes(null, csv);
    }

    @JavascriptInterface
    public void setDoNotDisturbEnabled(boolean enabled) {
        setDoNotDisturbEnabled(null, enabled);
    }

    @JavascriptInterface
    public void showIncomingCallNotification(String callerName) {
        showIncomingCallNotification(null, callerName);
    }

    @JavascriptInterface
    public void showMissedCallNotification(String title, String body) {
        showMissedCallNotification(null, title, body);
    }

    @JavascriptInterface
    public void cancelIncomingCallNotification() {
        cancelIncomingCallNotification(null);
    }

    @JavascriptInterface
    public String getAndroidStorageStatus() {
        return getAndroidStorageStatus(null);
    }

    @JavascriptInterface
    public void setAndroidStorageMode(String mode) {
        setAndroidStorageMode(null, mode);
    }

    @JavascriptInterface
    public void markAndroidStorageSetupCompleted() {
        markAndroidStorageSetupCompleted(null);
    }

    @JavascriptInterface
    public void scheduleCopyToExternalAndRestart() {
        scheduleCopyToExternalAndRestart(null);
    }

    @JavascriptInterface
    public void keepInternalStorageAndDismiss() {
        keepInternalStorageAndDismiss(null);
    }

    @JavascriptInterface
    public void restartApp() {
        restartApp(null);
    }
}
