// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.content.Context;
import android.net.Uri;

import java.io.IOException;

/**
 * JS bridge download and save-session methods.
 */
final class MeshChatBridgeDownloads {
    private final MainActivity activity;

    MeshChatBridgeDownloads(MainActivity activity) {
        this.activity = activity;
    }

    private Context appContext() {
        return MeshChatBridgeSupport.appContext(activity);
    }

    private void persistAndNotify(String downloadId, String fileName, byte[] raw) {
        Context context = appContext();
        String notifId = downloadId != null ? downloadId : "save:" + fileName;
        String wakeTag = "save:" + notifId;
        MeshChatWakeLock.acquire(context, wakeTag);
        try {
            Uri uri = MeshchatDownloads.persist(context, fileName, raw);
            DownloadNotifications.showFinished(context, notifId, fileName, uri);
            activity.showDownloadToast(
                activity.getString(R.string.download_saved_meshchatx, fileName)
            );
        } catch (IOException | RuntimeException e) {
            DownloadNotifications.showFailed(context, notifId, fileName);
            activity.showDownloadToast("Save failed: " + e.getMessage());
        } finally {
            MeshChatWakeLock.release(wakeTag);
        }
    }

    void saveDownload(String fileName, String base64Data) {
        saveDownloadWithId(null, fileName, base64Data);
    }

    void saveDownloadWithId(String downloadId, String fileName, String base64Data) {
        if (base64Data == null) {
            return;
        }
        // Bridge calls run on the JavaBridge thread, not the UI thread, so
        // decode and persist inline. Safe if the Activity is already gone.
        byte[] raw;
        try {
            raw = android.util.Base64.decode(base64Data, android.util.Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            activity.showDownloadToast("Invalid download data");
            return;
        }
        if (raw.length == 0) {
            activity.showDownloadToast("Empty file");
            return;
        }
        persistAndNotify(downloadId, fileName, raw);
    }

    String saveDownloadBegin(String fileName) {
        try {
            return MeshchatDownloads.begin(appContext(), fileName);
        } catch (IOException e) {
            return null;
        }
    }

    boolean saveDownloadAppend(String saveId, String base64Data) {
        try {
            MeshchatDownloads.append(saveId, base64Data);
            return true;
        } catch (IOException | IllegalArgumentException e) {
            return false;
        }
    }

    boolean saveDownloadFinish(String saveId) {
        return saveDownloadFinishWithId(saveId, null);
    }

    boolean saveDownloadFinishWithId(String saveId, String downloadId) {
        Context context = appContext();
        String wakeTag = "save:" + saveId;
        MeshChatWakeLock.acquire(context, wakeTag);
        String pendingName = MeshchatDownloads.fileNameFor(saveId);
        try {
            MeshchatDownloads.FinishedSave saved = MeshchatDownloads.finish(context, saveId);
            String fileName = saved.fileName;
            String notifId = downloadId != null ? downloadId : "save:" + fileName;
            DownloadNotifications.showFinished(context, notifId, fileName, saved.uri);
            activity.showDownloadToast(
                activity.getString(R.string.download_saved_meshchatx, fileName)
            );
            return true;
        } catch (IOException e) {
            DownloadNotifications.showFailed(
                context,
                downloadId != null ? downloadId : "save:" + saveId,
                pendingName != null ? pendingName : "download"
            );
            activity.showDownloadToast("Save failed: " + e.getMessage());
            return false;
        } finally {
            MeshChatWakeLock.release(wakeTag);
        }
    }

    void saveDownloadAbort(String saveId) {
        MeshchatDownloads.abort(saveId);
    }

    void downloadSessionStart(String sessionId) {
        MeshChatWakeLock.acquire(appContext(), "session:" + sessionId);
    }

    void downloadSessionEnd(String sessionId) {
        MeshChatWakeLock.release("session:" + sessionId);
    }

    void showDownloadProgress(String downloadId, String fileName, int percent) {
        DownloadNotifications.showProgress(appContext(), downloadId, fileName, percent);
    }

    void downloadFailed(String downloadId, String fileName) {
        DownloadNotifications.showFailed(appContext(), downloadId, fileName);
    }

    void cancelDownloadNotification(String downloadId) {
        DownloadNotifications.cancel(appContext(), downloadId);
    }
}
