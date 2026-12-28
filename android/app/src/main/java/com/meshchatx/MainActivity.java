package com.meshchatx;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.ValueCallback;
import android.webkit.WebView;
import android.widget.ImageView;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

public class MainActivity extends AppCompatActivity {
    private static final String TAG = "MainActivity";
    private static final String MULTICAST_HOLDER = "activity";
    final MeshChatBridgeGate bridgeGate = new MeshChatBridgeGate();
    final MeshChatShellPrefs shellPrefs = new MeshChatShellPrefs(this);
    final MeshChatPermissionController permissions = new MeshChatPermissionController(this);
    final MeshChatBackendController backend = new MeshChatBackendController(this);
    final MeshChatStartupUi startupUi = new MeshChatStartupUi(this);
    final MeshChatIntentRouter intents = new MeshChatIntentRouter(this);
    final MeshChatWebViewDownloads webViewDownloads = new MeshChatWebViewDownloads(this);
    WebView webView;
    ProgressBar progressBar;
    ImageView loadingLogo;
    TextView loadingText;
    TextView errorText;
    final Handler mainHandler = new Handler(Looper.getMainLooper());
    ValueCallback<Uri[]> filePathCallback = null;
    boolean startupRequestHadLoadError = false;
    boolean startupPageLoaded = false;
    boolean backendFailed = false;
    int meshchatServerStartAttempts = 0;
    int connectionAttempts = 0;
    String pendingIntentUri = null;
    @Nullable
    String pendingCallNotificationAction;
    @Nullable
    TelephoneNativeAudioSession telephoneNativeSession;
    @Nullable
    WavPcmAttachmentRecorder attachmentPcmRecorder;

    final ActivityResultLauncher<Intent> filePickerLauncher = registerForActivityResult(
        new ActivityResultContracts.StartActivityForResult(),
        result -> {
            Uri[] selection = null;
            if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                Intent data = result.getData();
                if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    selection = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        selection[i] = data.getClipData().getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    selection = new Uri[] { data.getData() };
                }
            }
            if (filePathCallback != null) {
                filePathCallback.onReceiveValue(selection);
                filePathCallback = null;
            }
        }
    );

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        String preferredUiTheme = shellPrefs.resolvePreferredUiTheme();
        getDelegate().setLocalNightMode(shellPrefs.nightModeForUiTheme(preferredUiTheme));
        getTheme().applyStyle(R.style.OptOutEdgeToEdgeEnforcement, false);
        super.onCreate(savedInstanceState);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        try {
            setContentView(R.layout.activity_main);
        } catch (Throwable layoutError) {
            // WebView inflation throws when the provider is missing, disabled,
            // or mid-update (Vanadium/System WebView). Show a readable error
            // instead of letting the tap-to-open die silently.
            backendFailed = true;
            TextView fallback = new TextView(this);
            int pad = (int) (24 * getResources().getDisplayMetrics().density);
            fallback.setPadding(pad, pad, pad, pad);
            fallback.setText(
                StartupErrorReport.format(
                    "MeshChatX UI failed to load:",
                    MeshChatStartupUi.toStackTrace(layoutError),
                    StartupErrorReport.collect(this)
                )
            );
            try {
                setContentView(fallback);
            } catch (Throwable ignored) {
                finish();
            }
            return;
        }
        // Mitigate overlay tapjacking without changing user-visible behavior.
        getWindow().getDecorView().setFilterTouchesWhenObscured(true);
        shellPrefs.applyBlockScreenshots(shellPrefs.isBlockScreenshotsEnabled());

        webView = findViewById(R.id.webView);
        progressBar = findViewById(R.id.progressBar);
        loadingLogo = findViewById(R.id.loadingLogo);
        loadingText = findViewById(R.id.loadingText);
        errorText = findViewById(R.id.errorText);
        // Match MeshChatX canvas so WebView never flashes default white during Chaquopy boot
        // or keyboard/resize gaps. Prefer last saved UI theme (default dark).
        shellPrefs.applyShellCanvasTheme(shellPrefs.resolvePreferredUiTheme());
        webView.setVisibility(android.view.View.INVISIBLE);
        final boolean remoteBackend = isRemoteBackendMode();
        showLoading(remoteBackend ? "Connecting to remote backend…" : "Starting MeshChatX…");

        if (!remoteBackend) {
            if (!Python.isStarted()) {
                try {
                    Python.start(new AndroidPlatform(this));
                } catch (Throwable e) {
                    // UnsatisfiedLinkError is an Error, not an Exception: a bad
                    // native lib load would escape an Exception catch and kill
                    // the process with no message.
                    backendFailed = true;
                    showStartupError("MeshChatX Python runtime failed to start:", MeshChatStartupUi.toStackTrace(e));
                    return;
                }
            }
            try {
                org.able.BLE.setAppContext(this);
            } catch (Exception ignored) {
                // BLE class may be unavailable in incomplete builds.
            }
        }
        permissions.requestRuntimePermissionsIfNeeded();

        MeshChatWebViewBinder.bind(this);
        intents.handleIncomingIntent(getIntent());
        intents.consumeCallIntentForPending(getIntent());

        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (canGoBackWithinApp()) {
                        webView.goBack();
                    } else {
                        setEnabled(false);
                        MainActivity.this.getOnBackPressedDispatcher().onBackPressed();
                        setEnabled(true);
                    }
                }
            }
        );

        try {
            AndroidStorageManager.runPendingMigration(this);
        } catch (Exception migrationError) {
            showStartupError(
                "MeshChatX could not copy data to file-manager storage:",
                migrationError.getMessage()
            );
            return;
        }

        if (isRemoteBackendMode()) {
            loadBackendUrl();
            scheduleConnectionRetry("Connecting to remote backend…");
        } else {
            startMeshChatServer();
            scheduleConnectionRetry("Connecting to local server...");
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (webView != null) {
            webView.onResume();
        }
        MeshChatMulticastLock.acquire(this, MULTICAST_HOLDER);
        stopService(new Intent(this, MeshChatForegroundService.class));
    }

    private boolean canRunBackgroundSync() {
        if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    protected void onStop() {
        if (webView != null && telephoneNativeSession == null && attachmentPcmRecorder == null) {
            webView.onPause();
        }
        if (shellPrefs.isClearClipboardOnBackgroundEnabled()) {
            shellPrefs.clearPrimaryClipboard();
        }
        if (!isFinishing() && !backendFailed && canRunBackgroundSync()) {
            try {
                ContextCompat.startForegroundService(this, new Intent(this, MeshChatForegroundService.class));
            } catch (IllegalStateException | SecurityException e) {
                Log.w(TAG, "Unable to start foreground service from onStop", e);
            }
        }
        MeshChatMulticastLock.release(MULTICAST_HOLDER);
        super.onStop();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (webView != null && level >= TRIM_MEMORY_UI_HIDDEN) {
            webView.clearCache(false);
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        intents.handleIncomingIntent(intent);
        intents.consumeCallIntentForPending(intent);
        if (startupPageLoaded) {
            dispatchPendingIntentUri();
            dispatchCallNotificationAction();
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        this.permissions.onRequestPermissionsResult(requestCode, permissions, grantResults);
    }

    boolean isAllowedWebViewNavigationUri(Uri uri) {
        return MeshChatNavigation.isAllowedWebViewNavigationUri(uri, resolveBackendUrl());
    }

    boolean canGoBackWithinApp() {
        return MeshChatNavigation.canGoBackWithinApp(webView, resolveBackendUrl());
    }

    void openExternalBrowserUri(Uri uri) {
        MeshChatNavigation.openExternalBrowserUri(this, uri);
    }

    boolean isStartupRequest(String url) {
        return MeshChatBridgeOrigin.isStartupRequest(url, resolveBackendUrl());
    }

    void loadBackendUrl() {
        backend.loadBackendUrl();
    }

    boolean isTrustedWebOrigin(String origin) {
        return MeshChatBridgeOrigin.isTrustedWebOrigin(origin, resolveBackendUrl());
    }

    boolean isBridgeCallAllowed(String token) {
        return MeshChatBridgeOrigin.isBridgeCallAllowed(this, token);
    }

    boolean armBridge(String token) {
        return MeshChatBridgeOrigin.armBridge(this, token);
    }

    String resolveBackendUrl() {
        return backend.resolveBackendUrl();
    }

    boolean isRemoteBackendMode() {
        return backend.isRemoteBackendMode();
    }

    void startMeshChatServer() {
        backend.startMeshChatServer();
    }

    void scheduleConnectionRetry(String message) {
        backend.scheduleConnectionRetry(message);
    }

    void hideStartupLoadingOverlay() {
        startupUi.hideStartupLoadingOverlay();
    }

    void showStartupError(String title, @Nullable String detail) {
        startupUi.showStartupError(title, detail);
    }

    void showLoading(String message) {
        startupUi.showLoading(message);
    }

    void dispatchPendingIntentUri() {
        intents.dispatchPendingIntentUri();
    }

    void dispatchCallNotificationAction() {
        intents.dispatchCallNotificationAction();
    }

    void showDownloadToast(String message) {
        webViewDownloads.showDownloadToast(message);
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        if (webView != null) {
            webView.post(() -> {
                if (webView != null) {
                    webView.requestLayout();
                }
            });
        }
    }

    @Override
    protected void onDestroy() {
        if (telephoneNativeSession != null) {
            telephoneNativeSession.onDestroy();
            telephoneNativeSession = null;
        }
        if (attachmentPcmRecorder != null) {
            attachmentPcmRecorder.cancel();
            attachmentPcmRecorder = null;
        }
        stopService(new Intent(this, MeshChatForegroundService.class));
        super.onDestroy();
        mainHandler.removeCallbacksAndMessages(null);
        permissions.denyPendingOnDestroy();
        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }
        if (webView != null) {
            webView.destroy();
        }
    }

    WebView getWebViewForNativeBridge() {
        return webView;
    }
}
