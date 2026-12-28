// SPDX-License-Identifier: 0BSD
package com.meshchatx;

import android.net.Uri;
import android.webkit.WebView;

import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.HashSet;
import java.util.Set;

/**
 * Document-start JS bridge gate and trusted origin checks for the shell WebView.
 */
final class MeshChatBridgeOrigin {
    private MeshChatBridgeOrigin() {
    }

    static boolean isStartupRequest(String url, String backendUrl) {
        return RemoteBackendUrl.matchesBackend(url, backendUrl);
    }

    static boolean isTrustedWebOrigin(String origin, String backendUrl) {
        if (origin == null || origin.isEmpty()) {
            return false;
        }
        return RemoteBackendUrl.matchesBackend(origin, backendUrl);
    }

    static void loadBackendUrl(MainActivity activity) {
        WebView webView = activity.webView;
        if (webView == null) {
            return;
        }
        activity.bridgeGate.reset();
        webView.loadUrl(activity.resolveBackendUrl());
    }

    static boolean isBridgeCallAllowed(MainActivity activity, String token) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            return true;
        }
        return activity.bridgeGate.allows(token);
    }

    static boolean armBridge(MainActivity activity, String token) {
        return activity.bridgeGate.arm(token);
    }

    static void installBridgeOriginGate(MainActivity activity) {
        if (activity.webView == null) {
            return;
        }
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            return;
        }
        try {
            WebViewCompat.addDocumentStartJavaScript(
                activity.webView,
                bridgeGateScript(),
                bridgeOriginRules(activity)
            );
        } catch (RuntimeException ignored) {
        }
    }

    static Set<String> bridgeOriginRules(MainActivity activity) {
        Set<String> rules = new HashSet<>();
        String backend = activity.resolveBackendUrl();
        Uri uri = Uri.parse(backend);
        if (uri.getScheme() != null && uri.getHost() != null) {
            String origin = uri.getScheme() + "://" + uri.getHost();
            if (uri.getPort() != -1) {
                origin = origin + ":" + uri.getPort();
            }
            rules.add(origin);
        }
        if (!activity.isRemoteBackendMode()) {
            rules.add("https://127.0.0.1:8000");
            rules.add("https://localhost:8000");
        }
        return rules;
    }

    static String bridgeGateScript() {
        return "(function(){"
            + "if(window!==window.top){return;}"
            + "var nativeBridge=window.MeshChatXAndroid;"
            + "if(!nativeBridge||nativeBridge.__meshchatxWrapped){return;}"
            + "var token=(window.crypto&&crypto.randomUUID)?crypto.randomUUID():String(Date.now())+String(Math.random());"
            + "if(!nativeBridge.armBridge(token)){return;}"
            + "var wrapped={__meshchatxWrapped:true};"
            + "var names=["
            + "'saveDownload','saveDownloadWithId','saveDownloadBegin','saveDownloadAppend',"
            + "'saveDownloadFinish','saveDownloadFinishWithId','saveDownloadAbort',"
            + "'downloadSessionStart','downloadSessionEnd','showDownloadProgress','downloadFailed',"
            + "'cancelDownloadNotification','exitApp','getPlatform','isLocationPermissionGranted',"
            + "'requestLocationPermission','getLastKnownLocation','requestFreshLocation',"
            + "'hasAllFilesAccess','requestAllFilesAccess','getSharedDocumentsDir','getBatteryStatus',"
            + "'getPreferredUiTheme','setUiTheme','getBlockScreenshots','setBlockScreenshots',"
            + "'getClearClipboardOnBackground','setClearClipboardOnBackground','getClipboardText',"
            + "'getRemoteBackendUrl','getEffectiveBackendUrl','isRemoteBackend',"
            + "'setRemoteBackendUrlAndRestart','getSidebandPluginsDefaultPath','shareApk',"
            + "'hasBluetoothPermissions','requestBluetoothPermissions','hasUsbPermissions',"
            + "'requestUsbPermissions','hasNativeRNodeFlasher','hasNearbyWifiPermissions',"
            + "'requestNearbyWifiPermissions','openRNodeFlasher','openBluetoothSettings',"
            + "'openUsbSettings','isNativePcmAudioAvailable','isNativeWavAttachmentAvailable',"
            + "'isTelephoneNativeAudioAvailable','startTelephoneNativeAudio','stopTelephoneNativeAudio',"
            + "'isTelephoneNativeAudioActive','startNativeWavAttachment','stopNativeWavAttachment',"
            + "'cancelNativeWavAttachment','showNotification','showMessageNotification',"
            + "'cancelMessageNotifications','cancelAllMessageNotifications','setOpenConversationHashes',"
            + "'setDoNotDisturbEnabled','showIncomingCallNotification','showMissedCallNotification',"
            + "'cancelIncomingCallNotification','getAndroidStorageStatus','setAndroidStorageMode',"
            + "'markAndroidStorageSetupCompleted','scheduleCopyToExternalAndRestart',"
            + "'keepInternalStorageAndDismiss','restartApp'"
            + "];"
            + "for(var i=0;i<names.length;i++){"
            + "(function(name){"
            + "wrapped[name]=function(){"
            + "var args=[token];"
            + "for(var j=0;j<arguments.length;j++){args.push(arguments[j]);}"
            + "return nativeBridge[name].apply(nativeBridge,args);"
            + "};"
            + "})(names[i]);"
            + "}"
            + "try{Object.defineProperty(window,'MeshChatXAndroid',{configurable:true,writable:true,value:wrapped});}catch(e){}"
            + "if(!window.MeshChatXAndroid||!window.MeshChatXAndroid.__meshchatxWrapped){"
            + "try{window.MeshChatXAndroid=wrapped;}catch(e2){}"
            + "}"
            + "})();";
    }
}
