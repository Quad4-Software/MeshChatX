package com.meshchatx;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

public class MeshChatForegroundService extends Service {
    private static final String TAG = "MeshChatFgService";
    private static final int FG_NOTIFICATION_ID = 0x4d434801;
    private static final String MULTICAST_HOLDER = "service";

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        MeshChatMulticastLock.acquire(this, MULTICAST_HOLDER);
        Notification notification = buildForegroundNotification();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    FG_NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                        | ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
                );
            } else {
                startForeground(FG_NOTIFICATION_ID, notification);
            }
        } catch (RuntimeException e) {
            Log.w(TAG, "startForeground failed", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    private Notification buildForegroundNotification() {
        PendingIntent pi = PendingIntent.getActivity(
            this,
            0,
            new Intent(this, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        return new NotificationCompat.Builder(this, MeshChatApplication.CHANNEL_ID_BACKGROUND)
            .setSmallIcon(R.drawable.ic_stat_meshchatx)
            .setContentTitle(getString(R.string.notification_background_title))
            .setContentText(getString(R.string.notification_background_text))
            .setOngoing(true)
            .setContentIntent(pi)
            .build();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        MeshChatMulticastLock.release(MULTICAST_HOLDER);
        stopForeground(STOP_FOREGROUND_REMOVE);
        super.onDestroy();
    }
}
