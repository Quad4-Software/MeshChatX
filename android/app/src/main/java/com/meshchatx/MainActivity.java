package com.meshchatx;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.UiModeManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.hardware.usb.UsbManager;
import android.location.Location;
import android.location.LocationManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.content.IntentFilter;
import android.provider.Settings;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.JavascriptInterface;
import android.webkit.SslErrorHandler;
import android.webkit.WebBackForwardList;
import android.webkit.WebHistoryItem;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ImageView;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AlertDialog;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;
import androidx.core.view.WindowCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import androidx.annotation.Nullable;
import androidx.annotation.RequiresApi;
import androidx.appcompat.app.AppCompatActivity;
import androidx.appcompat.app.AppCompatDelegate;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import okhttp3.Request;
import okhttp3.Response;
import org.json.JSONObject;

public class MainActivity extends AppCompatActivity {
    private static final String SHELL_PREFS = "meshchatx_shell";
    private static final String PREF_UI_THEME = "ui_theme";
    private static final String PREF_BLOCK_SCREENSHOTS = "block_screenshots";
    private static final String PREF_CLEAR_CLIPBOARD_ON_BACKGROUND = "clear_clipboard_on_background";
    private static final String PREF_REMOTE_BACKEND_URL = "remote_backend_url";
    private static final String THEME_DARK = "dark";
    private static final String THEME_LIGHT = "light";
    private static final String THEME_SYSTEM = "system";

    private static final String MULTICAST_HOLDER = "activity";
    private final MeshChatBridgeGate bridgeGate = new MeshChatBridgeGate();
    private WebView webView;
    private ProgressBar progressBar;
    private ImageView loadingLogo;
    private TextView loadingText;
    private TextView errorText;
    private static final int SERVER_PORT = 8000;
    private static final int RUNTIME_PERMISSIONS_REQUEST_CODE = 1001;
    private static final int WEB_MEDIA_PERMISSION_REQUEST_CODE = 1003;
    private static final int RNODE_BLUETOOTH_PERMISSION_REQUEST_CODE = 1004;
    private static final int WEBVIEW_GEOLOCATION_PERMISSION_REQUEST_CODE = 1006;
    private static final int NEARBY_WIFI_PERMISSION_REQUEST_CODE = 1007;
    private static final int BRIDGE_LOCATION_PERMISSION_REQUEST_CODE = 1008;
    private static final String PREFS_NAME = "meshchatx";
    private static final String PREF_BATTERY_OPT_REQUESTED = "battery_opt_requested";
    private static final int MAX_CONNECTION_ATTEMPTS = 120;
    private static final long CONNECTION_RETRY_INITIAL_DELAY_MS = 500;
    private static final long CONNECTION_RETRY_MAX_DELAY_MS = 5000;
    private static final int MESHCHAT_SERVER_START_MAX_ATTEMPTS = 4;
    private static final long MESHCHAT_SERVER_RETRY_DELAY_MS = 2000L;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private PermissionRequest pendingWebPermissionRequest = null;
    @Nullable
    private GeolocationPermissions.Callback pendingGeolocationPermissionCallback = null;
    @Nullable
    private String pendingGeolocationOrigin = null;
    private ValueCallback<Uri[]> filePathCallback = null;
    private boolean startupRequestHadLoadError = false;
    private boolean startupPageLoaded = false;
    private boolean backendFailed = false;
    private int meshchatServerStartAttempts = 0;
    private int connectionAttempts = 0;
    private String pendingIntentUri = null;
    @Nullable
    private String pendingCallNotificationAction;
    @Nullable
    TelephoneNativeAudioSession telephoneNativeSession;
    @Nullable
    WavPcmAttachmentRecorder attachmentPcmRecorder;
    private static final String[] STARTUP_PHASES = new String[] {
        "Starting MeshChatX…",
        "Getting the network ready…",
        "Almost there…",
        "Opening MeshChatX…",
        "Finishing up…"
    };
    private boolean isAllowedWebViewNavigationUri(Uri uri) {
        if (uri == null) {
            return false;
        }
        return RemoteBackendUrl.isAllowedShellNavigation(uri.toString(), resolveBackendUrl());
    }

    private static boolean isLoopbackHost(Uri uri) {
        if (uri == null || uri.getHost() == null) {
            return false;
        }
        String host = uri.getHost();
        return "127.0.0.1".equals(host)
            || "localhost".equalsIgnoreCase(host)
            || "::1".equals(host)
            || "[::1]".equals(host);
    }

    private boolean canGoBackWithinApp() {
        if (webView == null || !webView.canGoBack()) {
            return false;
        }
        // about:blank sits at the bottom of the WebView history, so an
        // unguarded goBack can strand the user on a blank page. Only go back
        // when the previous entry is a backend-origin page.
        WebBackForwardList history = webView.copyBackForwardList();
        int index = history.getCurrentIndex();
        if (index <= 0) {
            return false;
        }
        WebHistoryItem previous = history.getItemAtIndex(index - 1);
        return previous != null
            && RemoteBackendUrl.matchesBackend(previous.getUrl(), resolveBackendUrl());
    }

    private void openExternalBrowserUri(Uri uri) {
        if (uri == null) {
            return;
        }
        // Only hand browser-safe schemes to the OS. Anything the WebView was
        // denied (javascript:, data:, file:, intent:, ...) must not be
        // forwarded to another app.
        String scheme = uri.getScheme();
        if (scheme == null) {
            return;
        }
        String schemeLower = scheme.toLowerCase(Locale.ROOT);
        if (!schemeLower.equals("http") && !schemeLower.equals("https")
            && !schemeLower.equals("mailto")) {
            return;
        }
        String userInfo = uri.getUserInfo();
        if (userInfo != null && !userInfo.isEmpty()) {
            return;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException ignored) {
            // no browser installed
        }
    }

    private final ActivityResultLauncher<Intent> filePickerLauncher = registerForActivityResult(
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

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        String preferredUiTheme = resolvePreferredUiTheme();
        getDelegate().setLocalNightMode(nightModeForUiTheme(preferredUiTheme));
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
                    toStackTrace(layoutError),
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
        applyBlockScreenshots(isBlockScreenshotsEnabled());

        webView = findViewById(R.id.webView);
        progressBar = findViewById(R.id.progressBar);
        loadingLogo = findViewById(R.id.loadingLogo);
        loadingText = findViewById(R.id.loadingText);
        errorText = findViewById(R.id.errorText);
        // Match MeshChatX canvas so WebView never flashes default white during Chaquopy boot
        // or keyboard/resize gaps. Prefer last saved UI theme (default dark).
        applyShellCanvasTheme(resolvePreferredUiTheme());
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
                    showStartupError("MeshChatX Python runtime failed to start:", toStackTrace(e));
                    return;
                }
            }
            try {
                org.able.BLE.setAppContext(this);
            } catch (Exception ignored) {
                // BLE class may be unavailable in incomplete builds.
            }
        }
        requestRuntimePermissionsIfNeeded();

        WebSettings webSettings = webView.getSettings();
        webSettings.setJavaScriptEnabled(true);
        webSettings.setDomStorageEnabled(true);
        webSettings.setDatabaseEnabled(true);
        webSettings.setAllowFileAccess(false);
        webSettings.setAllowContentAccess(true);
        webSettings.setAllowFileAccessFromFileURLs(false);
        webSettings.setAllowUniversalAccessFromFileURLs(false);
        webSettings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        webSettings.setMediaPlaybackRequiresUserGesture(false);
        webSettings.setGeolocationEnabled(true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            @RequiresApi(api = Build.VERSION_CODES.N)
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request != null ? request.getUrl() : null;
                if (isAllowedWebViewNavigationUri(uri)) {
                    return false;
                }
                openExternalBrowserUri(uri);
                return true;
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri uri = url != null ? Uri.parse(url) : null;
                if (isAllowedWebViewNavigationUri(uri)) {
                    return false;
                }
                openExternalBrowserUri(uri);
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (view != null && isStartupRequest(url)) {
                    view.evaluateJavascript(bridgeGateScript(), null);
                }
                if (!startupPageLoaded) {
                    if (!isStartupRequest(url)) {
                        return;
                    }
                    if (startupRequestHadLoadError) {
                        return;
                    }
                    startupPageLoaded = true;
                    mainHandler.removeCallbacksAndMessages(null);
                    hideStartupLoadingOverlay();
                    dispatchPendingIntentUri();
                    dispatchCallNotificationAction();
                    return;
                }
                hideStartupLoadingOverlay();
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (!startupPageLoaded && isStartupRequest(url)) {
                    startupRequestHadLoadError = false;
                    webView.setVisibility(android.view.View.INVISIBLE);
                    progressBar.setVisibility(android.view.View.VISIBLE);
                    return;
                }
                if (!startupPageLoaded) {
                    progressBar.setVisibility(android.view.View.VISIBLE);
                }
            }

            @Override
            @RequiresApi(api = Build.VERSION_CODES.O)
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                // Without this callback the whole process dies when the
                // renderer crashes or is killed (OOM). Returning true marks the
                // view dead; pending retries are cancelled so nothing reuses it.
                String reason =
                    detail != null && detail.didCrash() ? "renderer crashed" : "renderer was killed";
                try {
                    view.stopLoading();
                } catch (Throwable ignored) {
                }
                backendFailed = true;
                startupRequestHadLoadError = true;
                showStartupError("MeshChatX WebView failed:", reason);
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame() && isStartupRequest(request.getUrl().toString())) {
                    startupRequestHadLoadError = true;
                    view.stopLoading();
                    view.loadUrl("about:blank");
                    if (backendFailed && !startupPageLoaded) {
                        String description = (error != null) ? error.getDescription().toString() : "Unknown error";
                        showStartupError("WebView failed to load MeshChatX:", description);
                    }
                }
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                if (isStartupRequest(failingUrl) && !startupPageLoaded) {
                    startupRequestHadLoadError = true;
                    view.stopLoading();
                    view.loadUrl("about:blank");
                    if (backendFailed) {
                        showStartupError("WebView failed to load MeshChatX:", description);
                    }
                }
            }

            @SuppressLint("WebViewClientOnReceivedSslError")
            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, android.net.http.SslError error) {
                if (handler == null) {
                    return;
                }
                String errorUrl = error != null ? error.getUrl() : null;
                Uri uri = errorUrl != null ? Uri.parse(errorUrl) : null;
                if (
                    isAllowedWebViewNavigationUri(uri)
                        && isLoopbackHost(uri)
                        && error != null
                        && LocalBackendCert.matchesPinned(MainActivity.this, error.getCertificate())
                ) {
                    handler.proceed();
                    return;
                }
                handler.cancel();
            }
        });
        webView.addJavascriptInterface(new MeshChatXAndroidBridge(this), "MeshChatXAndroid");
        installBridgeOriginGate();
        webView.setDownloadListener(this::onWebViewDownloadStart);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                runOnUiThread(() -> {
                    if (callback == null) {
                        return;
                    }
                    if (!isTrustedWebOrigin(origin)) {
                        callback.invoke(origin, false, false);
                        return;
                    }
                    if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.ACCESS_FINE_LOCATION)
                            == PackageManager.PERMISSION_GRANTED
                        || ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.ACCESS_COARSE_LOCATION)
                            == PackageManager.PERMISSION_GRANTED) {
                        callback.invoke(origin, true, false);
                        return;
                    }
                    pendingGeolocationOrigin = origin;
                    pendingGeolocationPermissionCallback = callback;
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[] {
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                        },
                        WEBVIEW_GEOLOCATION_PERMISSION_REQUEST_CODE
                    );
                });
            }

            @Override
            public void onGeolocationPermissionsHidePrompt() {
                runOnUiThread(() -> {
                    pendingGeolocationPermissionCallback = null;
                    pendingGeolocationOrigin = null;
                });
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                runOnUiThread(() -> {
                    if (request == null) {
                        return;
                    }
                    if (!isTrustedWebOrigin(request.getOrigin() != null ? request.getOrigin().toString() : null)) {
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
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO)
                            != PackageManager.PERMISSION_GRANTED
                    ) {
                        missingPermissions.add(Manifest.permission.RECORD_AUDIO);
                    }
                    if (
                        needsVideoCapture &&
                        ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA)
                            != PackageManager.PERMISSION_GRANTED
                    ) {
                        missingPermissions.add(Manifest.permission.CAMERA);
                    }
                    if (missingPermissions.isEmpty()) {
                        String[] allowed = grantableWebPermissionResources(request);
                        if (allowed.length > 0) {
                            request.grant(allowed);
                        } else {
                            request.deny();
                        }
                        return;
                    }

                    pendingWebPermissionRequest = request;
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        missingPermissions.toArray(new String[0]),
                        WEB_MEDIA_PERMISSION_REQUEST_CODE
                    );
                });
            }

            @Override
            public void onPermissionRequestCanceled(PermissionRequest request) {
                runOnUiThread(() -> {
                    if (pendingWebPermissionRequest == request) {
                        pendingWebPermissionRequest = null;
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(
                WebView webView,
                ValueCallback<Uri[]> filePathCallback,
                WebChromeClient.FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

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
                    filePickerLauncher.launch(chooserIntent);
                } catch (ActivityNotFoundException e) {
                    if (MainActivity.this.filePathCallback != null) {
                        MainActivity.this.filePathCallback.onReceiveValue(null);
                        MainActivity.this.filePathCallback = null;
                    }
                    Toast.makeText(MainActivity.this, "No file picker available", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });
        handleIncomingIntent(getIntent());
        consumeCallIntentForPending(getIntent());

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
        MeshChatMulticastLock.acquire(this, MULTICAST_HOLDER);
        stopService(new Intent(this, MeshChatForegroundService.class));
    }

    private boolean canRunBackgroundSync() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return true;
        }
        return ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    @Override
    protected void onStop() {
        if (isClearClipboardOnBackgroundEnabled()) {
            clearPrimaryClipboard();
        }
        if (!isFinishing() && !backendFailed && canRunBackgroundSync()) {
            ContextCompat.startForegroundService(this, new Intent(this, MeshChatForegroundService.class));
        }
        MeshChatMulticastLock.release(MULTICAST_HOLDER);
        super.onStop();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
        consumeCallIntentForPending(intent);
        if (startupPageLoaded) {
            dispatchPendingIntentUri();
            dispatchCallNotificationAction();
        }
    }

    private void requestRuntimePermissionsIfNeeded() {
        List<String> missingPermissions = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            addIfMissing(missingPermissions, Manifest.permission.POST_NOTIFICATIONS);
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            addIfMissing(missingPermissions, Manifest.permission.WRITE_EXTERNAL_STORAGE);
        }
        if (!missingPermissions.isEmpty()) {
            ActivityCompat.requestPermissions(
                this,
                missingPermissions.toArray(new String[0]),
                RUNTIME_PERMISSIONS_REQUEST_CODE
            );
        } else {
            requestBatteryOptimizationExemptionIfNeeded();
        }
    }

    private void requestBatteryOptimizationExemptionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return;
        }

        PowerManager powerManager = (PowerManager) getSystemService(POWER_SERVICE);
        if (powerManager != null && powerManager.isIgnoringBatteryOptimizations(getPackageName())) {
            return;
        }

        boolean requestedBefore = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).getBoolean(PREF_BATTERY_OPT_REQUESTED, false);
        if (requestedBefore) {
            return;
        }
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putBoolean(PREF_BATTERY_OPT_REQUESTED, true).apply();

        Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
        intent.setData(Uri.parse("package:" + getPackageName()));
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException e) {
            try {
                startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS));
            } catch (ActivityNotFoundException ignored) {
                Toast.makeText(this, "Open battery settings and allow unrestricted background usage for MeshChatX", Toast.LENGTH_LONG).show();
            }
        }
    }

    void addIfMissing(List<String> missingPermissions, String permission) {
        if (ContextCompat.checkSelfPermission(this, permission) != PackageManager.PERMISSION_GRANTED) {
            missingPermissions.add(permission);
        }
    }

    void openAppPermissionSettings() {
        AppSettingsLauncher.openAppDetails(this);
    }

    boolean openBluetoothPermissionSettings() {
        return AppSettingsLauncher.openBluetoothSettings(this);
    }

    private static final String PREF_BT_PERM_PROMPTED_PREFIX = "bt_perm_prompted_";

    boolean wasBluetoothPermissionDeniedPermanently(String permission) {
        if (ContextCompat.checkSelfPermission(this, permission)
            == PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        // No rationale means either never asked or permanently denied. Once we have
        // prompted (startup or explicit), treat no-rationale as permanent deny.
        boolean prompted =
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .getBoolean(PREF_BT_PERM_PROMPTED_PREFIX + permission, false);
        if (!prompted) {
            return false;
        }
        return !ActivityCompat.shouldShowRequestPermissionRationale(this, permission);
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
            if (ContextCompat.checkSelfPermission(this, permission)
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
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_BT_PERM_PROMPTED_PREFIX + permission, true)
            .apply();
    }

    private static final String PREF_NEARBY_WIFI_PERM_PROMPTED = "nearby_wifi_perm_prompted";

    boolean isNearbyWifiPermanentlyDenied() {
        boolean prompted =
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .getBoolean(PREF_NEARBY_WIFI_PERM_PROMPTED, false);
        if (!prompted) {
            return false;
        }
        String permission = Build.VERSION.SDK_INT >= 33
            ? Manifest.permission.NEARBY_WIFI_DEVICES
            : Manifest.permission.ACCESS_FINE_LOCATION;
        if (ContextCompat.checkSelfPermission(this, permission)
            == PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        return !ActivityCompat.shouldShowRequestPermissionRationale(this, permission);
    }

    void markNearbyWifiPermissionPrompted() {
        getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_NEARBY_WIFI_PERM_PROMPTED, true)
            .apply();
    }

    private String[] grantableWebPermissionResources(PermissionRequest request) {
        if (request == null) {
            return new String[0];
        }
        List<String> allowed = new ArrayList<>();
        for (String resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO)
                    == PackageManager.PERMISSION_GRANTED) {
                    allowed.add(resource);
                }
            } else if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) {
                if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA)
                    == PackageManager.PERMISSION_GRANTED) {
                    allowed.add(resource);
                }
            } else {
                allowed.add(resource);
            }
        }
        return allowed.toArray(new String[0]);
    }

    private void completePendingWebPermissionRequestFromRuntimeState() {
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

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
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
                boolean allow = granted && isTrustedWebOrigin(pendingGeolocationOrigin);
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
                    this,
                    "Bluetooth blocked. Enable it in app settings.",
                    Toast.LENGTH_LONG
                ).show();
            }
            if (webView != null) {
                webView.evaluateJavascript(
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
                    this,
                    "Nearby devices blocked. Enable it in app settings.",
                    Toast.LENGTH_LONG
                ).show();
            }
            if (webView != null) {
                webView.evaluateJavascript(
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
                    this,
                    "Location blocked. Enable it in app settings.",
                    Toast.LENGTH_LONG
                ).show();
            }
            if (webView != null) {
                webView.evaluateJavascript(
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

    private void startMeshChatServer() {
        new Thread(() -> {
            try {
                Python py = Python.getInstance();
                String appFilesDir = AndroidStorageManager.resolveActiveBaseDir(MainActivity.this).getAbsolutePath();
                // Pass Activity so usb4a / org.able.BLE can open RNode USB and BLE.
                py.getModule("meshchat_wrapper").callAttr(
                    "start_server", SERVER_PORT, appFilesDir, MainActivity.this);
            } catch (Exception e) {
                final String stack = toStackTrace(e);
                runOnUiThread(() -> {
                    if (startupPageLoaded) {
                        return;
                    }
                    meshchatServerStartAttempts += 1;
                    if (meshchatServerStartAttempts < MESHCHAT_SERVER_START_MAX_ATTEMPTS) {
                        backendFailed = false;
                        showLoading("Having trouble starting. Trying again…");
                        mainHandler.postDelayed(() -> startMeshChatServer(), MESHCHAT_SERVER_RETRY_DELAY_MS);
                    } else {
                        backendFailed = true;
                        showStartupError("MeshChatX backend failed:", stack);
                    }
                });
            }
        }).start();
    }

    private boolean isStartupRequest(String url) {
        return RemoteBackendUrl.matchesBackend(url, resolveBackendUrl());
    }

    private void loadBackendUrl() {
        if (webView == null) {
            return;
        }
        bridgeGate.reset();
        webView.loadUrl(resolveBackendUrl());
    }

    private boolean isTrustedWebOrigin(String origin) {
        if (origin == null || origin.isEmpty()) {
            return false;
        }
        return RemoteBackendUrl.matchesBackend(origin, resolveBackendUrl());
    }

    boolean isBridgeCallAllowed(String token) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            return true;
        }
        return bridgeGate.allows(token);
    }

    boolean armBridge(String token) {
        return bridgeGate.arm(token);
    }

    private void installBridgeOriginGate() {
        if (webView == null) {
            return;
        }
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            return;
        }
        try {
            WebViewCompat.addDocumentStartJavaScript(
                webView,
                bridgeGateScript(),
                bridgeOriginRules()
            );
        } catch (RuntimeException ignored) {
        }
    }

    private Set<String> bridgeOriginRules() {
        Set<String> rules = new HashSet<>();
        String backend = resolveBackendUrl();
        Uri uri = Uri.parse(backend);
        if (uri.getScheme() != null && uri.getHost() != null) {
            String origin = uri.getScheme() + "://" + uri.getHost();
            if (uri.getPort() != -1) {
                origin = origin + ":" + uri.getPort();
            }
            rules.add(origin);
        }
        if (!isRemoteBackendMode()) {
            rules.add("https://127.0.0.1:8000");
            rules.add("https://localhost:8000");
        }
        return rules;
    }

    private static String bridgeGateScript() {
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

    @Nullable
    private String resolveStoredRemoteBackendUrl() {
        SharedPreferences prefs = getSharedPreferences(SHELL_PREFS, MODE_PRIVATE);
        return RemoteBackendUrl.normalize(prefs.getString(PREF_REMOTE_BACKEND_URL, null));
    }

    private String resolveBackendUrl() {
        return RemoteBackendUrl.resolveEffectiveUrl(resolveStoredRemoteBackendUrl());
    }

    private boolean isRemoteBackendMode() {
        return resolveStoredRemoteBackendUrl() != null;
    }

    private void persistRemoteBackendUrl(@Nullable String normalizedOrNull) {
        SharedPreferences.Editor editor = getSharedPreferences(SHELL_PREFS, MODE_PRIVATE).edit();
        if (normalizedOrNull == null || normalizedOrNull.isEmpty()) {
            editor.remove(PREF_REMOTE_BACKEND_URL);
        } else {
            editor.putString(PREF_REMOTE_BACKEND_URL, normalizedOrNull);
        }
        editor.apply();
    }

    private void restartAppForBackendChange() {
        Intent intent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (intent != null) {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
            startActivity(intent);
        }
        finishAffinity();
        android.os.Process.killProcess(android.os.Process.myPid());
    }

    private void offerSwitchToLocalBackend(String title, @Nullable String detail) {
        final String message = StartupErrorReport.format(
            title,
            detail,
            StartupErrorReport.collect(this)
        );
        runOnUiThread(() -> {
            mainHandler.removeCallbacksAndMessages(null);
            if (webView != null) {
                webView.setVisibility(android.view.View.INVISIBLE);
            }
            if (loadingLogo != null) {
                loadingLogo.setVisibility(android.view.View.GONE);
            }
            if (progressBar != null) {
                progressBar.setVisibility(android.view.View.GONE);
            }
            if (loadingText != null) {
                loadingText.setVisibility(android.view.View.GONE);
            }
            if (errorText != null) {
                errorText.setText(message);
                errorText.setVisibility(android.view.View.VISIBLE);
            }
            if (isFinishing()) {
                return;
            }
            new AlertDialog.Builder(this)
                .setTitle(R.string.remote_backend_unreachable_title)
                .setMessage(R.string.remote_backend_unreachable_message)
                .setPositiveButton(R.string.remote_backend_use_local, (dialog, which) -> {
                    persistRemoteBackendUrl(null);
                    restartAppForBackendChange();
                })
                .setNegativeButton(R.string.remote_backend_keep_trying, (dialog, which) -> {
                    backendFailed = false;
                    startupPageLoaded = false;
                    startupRequestHadLoadError = false;
                    connectionAttempts = 0;
                    if (errorText != null) {
                        errorText.setVisibility(android.view.View.GONE);
                    }
                    loadBackendUrl();
                    scheduleConnectionRetry("Connecting to remote backend…");
                })
                .setCancelable(true)
                .show();
        });
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction())) {
            return;
        }
        Uri data = intent.getData();
        if (data == null || data.getScheme() == null) {
            return;
        }
        String scheme = data.getScheme().toLowerCase();
        if ("meshchatx".equals(scheme)) {
            if (data.getHost() == null) {
                return;
            }
            if (!"app".equalsIgnoreCase(data.getHost())) {
                return;
            }
            pendingIntentUri = data.toString();
            return;
        }
        if (!"lxma".equals(scheme) && !"lxmf".equals(scheme) && !"lxm".equals(scheme)) {
            return;
        }
        pendingIntentUri = data.toString();
    }

    private void consumeCallIntentForPending(Intent intent) {
        // Answer / decline / open are queued only by CallNotificationTrampolineActivity
        // (exported=false). Ignore CALL_ANSWER / CALL_DECLINE on this exported activity.
        String trusted = AndroidNotificationBridge.takeTrustedCallAction();
        if (trusted != null) {
            pendingCallNotificationAction = trusted;
        }
    }

    private void dispatchCallNotificationAction() {
        if (webView == null) {
            return;
        }
        if (pendingCallNotificationAction == null) {
            return;
        }
        String action = pendingCallNotificationAction;
        pendingCallNotificationAction = null;
        String js;
        if ("decline".equals(action)) {
            js =
                "(function(){" +
                "fetch('/api/v1/telephone/hangup', { credentials: 'include' }).catch(function(){});})();";
        } else if ("answer".equals(action)) {
            js =
                "(function(){" +
                "fetch('/api/v1/telephone/answer', { credentials: 'include' })" +
                ".then(function(){ try { window.location.hash = '#/call?tab=phone'; } catch (e) {}})" +
                ".catch(function(){});})();";
        } else if ("open".equals(action)) {
            js = "(function(){" + "try { window.location.hash = '#/call?tab=phone'; } catch (e) {}" + "})();";
        } else {
            return;
        }
        webView.evaluateJavascript(js, null);
    }

    private void dispatchPendingIntentUri() {
        if (webView == null || pendingIntentUri == null || pendingIntentUri.isEmpty()) {
            return;
        }
        String uri = pendingIntentUri;
        pendingIntentUri = null;
        String js =
            "window.dispatchEvent(new CustomEvent('meshchatx-intent-uri',{detail:" +
            JSONObject.quote(uri) +
            "}));";
        webView.evaluateJavascript(js, null);
    }

    private void scheduleConnectionRetry(String message) {
        if (startupPageLoaded || backendFailed) {
            return;
        }
        showLoading(message);
        long retryDelayMs = Math.min(
            CONNECTION_RETRY_MAX_DELAY_MS,
            CONNECTION_RETRY_INITIAL_DELAY_MS + (connectionAttempts * 250L)
        );
        mainHandler.postDelayed(() -> {
            if (startupPageLoaded || backendFailed) {
                return;
            }
            connectionAttempts += 1;
            if (connectionAttempts > MAX_CONNECTION_ATTEMPTS) {
                if (isRemoteBackendMode()) {
                    backendFailed = true;
                    offerSwitchToLocalBackend(
                        "Failed to connect to remote MeshChatX backend after waiting for startup.",
                        resolveBackendUrl()
                    );
                } else {
                    showStartupError(
                        "Failed to connect to local MeshChatX server after waiting for startup.",
                        null
                    );
                }
                return;
            }
            loadBackendUrl();
            scheduleConnectionRetry(
                isRemoteBackendMode() ? "Still connecting to remote backend…" : "Still starting…"
            );
        }, retryDelayMs);
    }

    private static String normalizeUiThemePreference(String theme) {
        if (THEME_LIGHT.equals(theme) || THEME_DARK.equals(theme) || THEME_SYSTEM.equals(theme)) {
            return theme;
        }
        return THEME_SYSTEM;
    }

    private String resolvePreferredUiTheme() {
        SharedPreferences prefs = getSharedPreferences(SHELL_PREFS, MODE_PRIVATE);
        return normalizeUiThemePreference(prefs.getString(PREF_UI_THEME, null));
    }

    private boolean isSystemDarkMode() {
        // UiModeManager reports the OS-level night flag (API 29+); below
        // that the app configuration already tracks the system while local
        // night mode follows the system.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            UiModeManager uiModeManager = getSystemService(UiModeManager.class);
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
            getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return nightMode == Configuration.UI_MODE_NIGHT_YES;
    }

    private boolean resolvesToDarkUiTheme(String theme) {
        if (THEME_LIGHT.equals(theme)) {
            return false;
        }
        if (THEME_DARK.equals(theme)) {
            return true;
        }
        return isSystemDarkMode();
    }

    private int nightModeForUiTheme(String theme) {
        if (THEME_SYSTEM.equals(theme)) {
            return AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM;
        }
        return resolvesToDarkUiTheme(theme)
            ? AppCompatDelegate.MODE_NIGHT_YES
            : AppCompatDelegate.MODE_NIGHT_NO;
    }

    private void persistPreferredUiTheme(String theme) {
        getSharedPreferences(SHELL_PREFS, MODE_PRIVATE)
            .edit()
            .putString(PREF_UI_THEME, normalizeUiThemePreference(theme))
            .apply();
    }

    private void applyShellCanvasTheme(String theme) {
        boolean dark = resolvesToDarkUiTheme(theme);
        int canvasColor = ContextCompat.getColor(
            this,
            dark ? R.color.meshchat_canvas_dark : R.color.meshchat_canvas_light
        );
        getWindow().getDecorView().setBackgroundColor(canvasColor);
        android.view.View content = findViewById(android.R.id.content);
        if (content != null) {
            content.setBackgroundColor(canvasColor);
        }
        if (webView != null) {
            webView.setBackgroundColor(canvasColor);
        }
        if (loadingText != null) {
            loadingText.setTextColor(
                ContextCompat.getColor(this, dark ? R.color.white : R.color.black)
            );
        }
    }

    private void setUiThemeFromBridge(String theme) {
        String normalized = normalizeUiThemePreference(theme);
        persistPreferredUiTheme(normalized);
        applyShellCanvasTheme(normalized);
        // Update night mode without forcing an immediate recreate mid-session.
        // Next cold start applies local night mode before setContentView.
        int desired = nightModeForUiTheme(normalized);
        if (getDelegate().getLocalNightMode() != desired) {
            getDelegate().setLocalNightMode(desired);
        }
    }

    private boolean isBlockScreenshotsEnabled() {
        return getSharedPreferences(SHELL_PREFS, MODE_PRIVATE)
            .getBoolean(PREF_BLOCK_SCREENSHOTS, false);
    }

    private void setBlockScreenshotsEnabled(boolean enabled) {
        getSharedPreferences(SHELL_PREFS, MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_BLOCK_SCREENSHOTS, enabled)
            .apply();
        applyBlockScreenshots(enabled);
    }

    private void applyBlockScreenshots(boolean enabled) {
        if (enabled) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
    }

    private boolean isClearClipboardOnBackgroundEnabled() {
        return getSharedPreferences(SHELL_PREFS, MODE_PRIVATE)
            .getBoolean(PREF_CLEAR_CLIPBOARD_ON_BACKGROUND, false);
    }

    private void setClearClipboardOnBackgroundEnabled(boolean enabled) {
        getSharedPreferences(SHELL_PREFS, MODE_PRIVATE)
            .edit()
            .putBoolean(PREF_CLEAR_CLIPBOARD_ON_BACKGROUND, enabled)
            .apply();
    }

    private void clearPrimaryClipboard() {
        try {
            ClipboardManager clipboard =
                (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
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

    private String toStackTrace(Throwable error) {
        StringWriter sw = new StringWriter();
        PrintWriter pw = new PrintWriter(sw);
        error.printStackTrace(pw);
        pw.flush();
        return sw.toString();
    }

    private void hideStartupLoadingOverlay() {
        if (webView != null) {
            webView.setVisibility(android.view.View.VISIBLE);
        }
        if (loadingLogo != null) {
            loadingLogo.setVisibility(android.view.View.GONE);
        }
        if (progressBar != null) {
            progressBar.setVisibility(android.view.View.GONE);
        }
        if (loadingText != null) {
            loadingText.setVisibility(android.view.View.GONE);
        }
        if (errorText != null && !backendFailed) {
            errorText.setVisibility(android.view.View.GONE);
        }
    }

    private void showStartupError(String title, @Nullable String detail) {
        final String message = StartupErrorReport.format(
            title,
            detail,
            StartupErrorReport.collect(this)
        );
        runOnUiThread(() -> {
            mainHandler.removeCallbacksAndMessages(null);
            if (webView != null) {
                webView.setVisibility(android.view.View.INVISIBLE);
            }
            if (loadingLogo != null) {
                loadingLogo.setVisibility(android.view.View.GONE);
            }
            if (progressBar != null) {
                progressBar.setVisibility(android.view.View.GONE);
            }
            if (loadingText != null) {
                loadingText.setVisibility(android.view.View.GONE);
            }
            if (errorText != null) {
                errorText.setText(message);
                errorText.setVisibility(android.view.View.VISIBLE);
            }
        });
    }

    private void showLoading(String message) {
        runOnUiThread(() -> {
            if (startupPageLoaded) {
                return;
            }
            webView.setVisibility(android.view.View.INVISIBLE);
            if (loadingLogo != null) {
                loadingLogo.setVisibility(android.view.View.VISIBLE);
            }
            progressBar.setVisibility(android.view.View.VISIBLE);
            errorText.setVisibility(android.view.View.GONE);
            if (loadingText != null) {
                loadingText.setText(formatLoadingMessage(message));
                loadingText.setVisibility(android.view.View.VISIBLE);
            }
        });
    }

    private String formatLoadingMessage(String fallbackMessage) {
        int phaseIndex = Math.min(
            STARTUP_PHASES.length - 1,
            (connectionAttempts * STARTUP_PHASES.length) / Math.max(1, MAX_CONNECTION_ATTEMPTS)
        );
        // Prefer friendly phase copy over technical/counter messages.
        if (fallbackMessage == null || fallbackMessage.isEmpty()) {
            return STARTUP_PHASES[phaseIndex];
        }
        String trimmed = fallbackMessage.trim();
        if (trimmed.startsWith("Starting MeshChatX")
            || trimmed.startsWith("Still starting")
            || trimmed.startsWith("Retrying")
            || trimmed.startsWith("Having trouble")) {
            return STARTUP_PHASES[phaseIndex];
        }
        return trimmed;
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
        if (pendingWebPermissionRequest != null) {
            pendingWebPermissionRequest.deny();
            pendingWebPermissionRequest = null;
        }
        if (pendingGeolocationPermissionCallback != null) {
            pendingGeolocationPermissionCallback.invoke(pendingGeolocationOrigin, false, false);
            pendingGeolocationPermissionCallback = null;
            pendingGeolocationOrigin = null;
        }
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

    private void onWebViewDownloadStart(
        String url,
        String userAgent,
        String contentDisposition,
        String mimeType,
        long contentLength
    ) {
        if (url == null || url.isEmpty()) {
            return;
        }
        Uri uri = Uri.parse(url);
        if (!isAllowedWebViewNavigationUri(uri)) {
            return;
        }
        String scheme = uri.getScheme();
        if (scheme == null) {
            return;
        }
        String s = scheme.toLowerCase(Locale.ROOT);
        if (!"http".equals(s) && !"https".equals(s)) {
            return;
        }
        String fileName = parseDownloadFileName(contentDisposition, uri);
        new Thread(() -> fetchAndPersistWebViewDownload(url, fileName), "meshchatx-webview-dl").start();
    }

    private static String parseDownloadFileName(String contentDisposition, Uri uri) {
        if (contentDisposition != null && !contentDisposition.isEmpty()) {
            Matcher star = Pattern.compile("filename\\*=UTF-8''([^;\\s]+)", Pattern.CASE_INSENSITIVE)
                .matcher(contentDisposition);
            if (star.find()) {
                try {
                    return java.net.URLDecoder.decode(star.group(1), "UTF-8");
                } catch (Exception ignored) {
                    // fall through
                }
            }
            Matcher plain = Pattern.compile("filename=\"?([^\";\\n]+)\"?", Pattern.CASE_INSENSITIVE)
                .matcher(contentDisposition);
            if (plain.find()) {
                return plain.group(1).trim();
            }
        }
        String segment = uri != null ? uri.getLastPathSegment() : null;
        if (segment != null && !segment.isEmpty()) {
            return segment;
        }
        return "download.bin";
    }

    private void fetchAndPersistWebViewDownload(String url, String fileName) {
        Context appContext = getApplicationContext();
        String notifId = "webview:" + fileName;
        String wakeTag = "webview-dl:" + fileName;
        MeshChatWakeLock.acquire(appContext, wakeTag);
        File tempFile = null;
        try {
            Request.Builder builder = new Request.Builder().url(url);
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null && !cookie.isEmpty()) {
                builder.addHeader("Cookie", cookie);
            }
            try (Response response = LocalhostTrustOkHttpClient.get(appContext).newCall(builder.build()).execute()) {
                if (!response.isSuccessful() || response.body() == null) {
                    DownloadNotifications.showFailed(appContext, notifId, fileName);
                    showDownloadToast("Download failed: HTTP " + response.code());
                    return;
                }
                DownloadNotifications.showProgress(appContext, notifId, fileName, 0);
                long total = response.body().contentLength();
                tempFile = File.createTempFile("mcx-webview-", ".part", appContext.getCacheDir());
                try (java.io.InputStream in = response.body().byteStream();
                     FileOutputStream out = new FileOutputStream(tempFile)) {
                    byte[] buffer = new byte[64 * 1024];
                    long written = 0;
                    int lastPercent = 0;
                    int read;
                    while ((read = in.read(buffer)) >= 0) {
                        out.write(buffer, 0, read);
                        written += read;
                        if (total > 0) {
                            int percent = (int) (written * 100 / total);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                DownloadNotifications.showProgress(appContext, notifId, fileName, percent);
                            }
                        }
                    }
                }
                Uri saved = MeshchatDownloads.persist(appContext, fileName, tempFile);
                DownloadNotifications.showFinished(appContext, notifId, fileName, saved);
                showDownloadToast(getString(R.string.download_saved_meshchatx, fileName));
            }
        } catch (Exception e) {
            DownloadNotifications.showFailed(appContext, notifId, fileName);
            showDownloadToast("Download failed: " + e.getMessage());
        } finally {
            if (tempFile != null) {
                tempFile.delete();
            }
            MeshChatWakeLock.release(wakeTag);
        }
    }

    private void showDownloadToast(String message) {
        if (isFinishing() || isDestroyed()) {
            return;
        }
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed()) {
                Toast.makeText(this, message, Toast.LENGTH_LONG).show();
            }
        });
    }

    private static class MeshChatXAndroidBridge {
        private final MainActivity activity;

        MeshChatXAndroidBridge(MainActivity activity) {
            this.activity = activity;
        }

        private Context appContext() {
            Context appContext = MeshChatApplication.getAppContext();
            return appContext != null ? appContext : activity.getApplicationContext();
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


        @JavascriptInterface
        public boolean armBridge(String token) {
            return activity.armBridge(token);
        }

        @JavascriptInterface
        public void saveDownload(String bridgeToken, String fileName, String base64Data) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            saveDownloadWithId(bridgeToken, null, fileName, base64Data);
        }

        @JavascriptInterface
        public void saveDownloadWithId(String bridgeToken, String downloadId, String fileName, String base64Data) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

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

        @JavascriptInterface
        public String saveDownloadBegin(String bridgeToken, String fileName) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            try {
                return MeshchatDownloads.begin(appContext(), fileName);
            } catch (IOException e) {
                return null;
            }
        }

        @JavascriptInterface
        public boolean saveDownloadAppend(String bridgeToken, String saveId, String base64Data) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            try {
                MeshchatDownloads.append(saveId, base64Data);
                return true;
            } catch (IOException | IllegalArgumentException e) {
                return false;
            }
        }

        @JavascriptInterface
        public boolean saveDownloadFinish(String bridgeToken, String saveId) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return saveDownloadFinishWithId(bridgeToken, saveId, null);
        }

        @JavascriptInterface
        public boolean saveDownloadFinishWithId(String bridgeToken, String saveId, String downloadId) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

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

        @JavascriptInterface
        public void saveDownloadAbort(String bridgeToken, String saveId) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            MeshchatDownloads.abort(saveId);
        }

        @JavascriptInterface
        public void downloadSessionStart(String bridgeToken, String sessionId) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            MeshChatWakeLock.acquire(appContext(), "session:" + sessionId);
        }

        @JavascriptInterface
        public void downloadSessionEnd(String bridgeToken, String sessionId) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            MeshChatWakeLock.release("session:" + sessionId);
        }

        @JavascriptInterface
        public void showDownloadProgress(String bridgeToken, String downloadId, String fileName, int percent) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            DownloadNotifications.showProgress(appContext(), downloadId, fileName, percent);
        }

        @JavascriptInterface
        public void downloadFailed(String bridgeToken, String downloadId, String fileName) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            DownloadNotifications.showFailed(appContext(), downloadId, fileName);
        }

        @JavascriptInterface
        public void cancelDownloadNotification(String bridgeToken, String downloadId) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            DownloadNotifications.cancel(appContext(), downloadId);
        }

        @JavascriptInterface
        public void exitApp(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            activity.runOnUiThread(() -> {
                activity.finishAffinity();
                android.os.Process.killProcess(android.os.Process.myPid());
            });
        }

        @JavascriptInterface
        public String getPlatform(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            return "android";
        }

        @JavascriptInterface
        public boolean isLocationPermissionGranted(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            Context context = appContext();
            return ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED
                || ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION)
                    == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void requestLocationPermission(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            activity.runOnUiThread(
                () ->
                    ActivityCompat.requestPermissions(
                        activity,
                        new String[] {
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION,
                        },
                        BRIDGE_LOCATION_PERMISSION_REQUEST_CODE
                    )
            );
        }

        @SuppressLint("MissingPermission")
        @JavascriptInterface
        public String getLastKnownLocation(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            if (!isLocationPermissionGranted(bridgeToken)) {
                return null;
            }
            try {
                LocationManager manager =
                    (LocationManager) appContext().getSystemService(Context.LOCATION_SERVICE);
                if (manager == null) {
                    return null;
                }
                Location best = null;
                String[] providers = {
                    LocationManager.GPS_PROVIDER,
                    LocationManager.NETWORK_PROVIDER,
                    LocationManager.PASSIVE_PROVIDER,
                };
                for (String provider : providers) {
                    try {
                        Location location = manager.getLastKnownLocation(provider);
                        if (location != null && (best == null || location.getTime() > best.getTime())) {
                            best = location;
                        }
                    } catch (RuntimeException ignored) {
                    }
                }
                return best == null ? null : locationToJson(best);
            } catch (RuntimeException e) {
                return null;
            }
        }

        @SuppressLint("MissingPermission")
        @JavascriptInterface
        public void requestFreshLocation(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            if (!isLocationPermissionGranted(bridgeToken)) {
                dispatchLocationError("permission_denied");
                return;
            }
            activity.runOnUiThread(
                () -> {
                    try {
                        LocationManager manager =
                            (LocationManager) appContext().getSystemService(Context.LOCATION_SERVICE);
                        if (manager == null) {
                            dispatchLocationError("unavailable");
                            return;
                        }
                        boolean hasGps = manager.isProviderEnabled(LocationManager.GPS_PROVIDER);
                        boolean hasNetwork = manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
                        if (!hasGps && !hasNetwork) {
                            dispatchLocationError("location_disabled");
                            return;
                        }
                        String provider = hasGps ? LocationManager.GPS_PROVIDER : LocationManager.NETWORK_PROVIDER;
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                            manager.getCurrentLocation(
                                provider, null, activity.getMainExecutor(), this::dispatchLocationResult
                            );
                        } else {
                            manager.requestSingleUpdate(
                                provider, this::dispatchLocationResult, Looper.getMainLooper()
                            );
                        }
                    } catch (RuntimeException e) {
                        dispatchLocationError("unavailable");
                    }
                }
            );
        }

        private static String locationToJson(Location location) {
            try {
                JSONObject o = new JSONObject();
                o.put("latitude", location.getLatitude());
                o.put("longitude", location.getLongitude());
                o.put("altitude", location.hasAltitude() ? location.getAltitude() : 0);
                o.put("accuracy", location.hasAccuracy() ? location.getAccuracy() : 0);
                o.put("speed", location.hasSpeed() ? location.getSpeed() : 0);
                o.put("bearing", location.hasBearing() ? location.getBearing() : 0);
                o.put("time", location.getTime());
                return o.toString();
            } catch (Exception e) {
                return null;
            }
        }

        private void dispatchLocationResult(Location location) {
            String detail = location == null ? null : locationToJson(location);
            if (detail == null) {
                dispatchLocationError("unavailable");
                return;
            }
            dispatchLocationScript("{detail:" + detail + "}");
        }

        private void dispatchLocationError(String code) {
            dispatchLocationScript("{detail:{error:" + JSONObject.quote(code) + "}}");
        }

        private void dispatchLocationScript(String detailLiteral) {
            WebView view = activity.webView;
            if (view == null) {
                return;
            }
            activity.runOnUiThread(
                () ->
                    view.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('meshchatx-android-location',"
                            + detailLiteral
                            + "));",
                        null
                    )
            );
        }

        @JavascriptInterface
        public boolean hasAllFilesAccess(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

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

        @JavascriptInterface
        public boolean requestAllFilesAccess(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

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
                        if (hasAllFilesAccess(bridgeToken)) {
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
                            RUNTIME_PERMISSIONS_REQUEST_CODE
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

        @JavascriptInterface
        public String getSharedDocumentsDir(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            File docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
            if (docs == null) {
                return "";
            }
            return docs.getAbsolutePath();
        }

        @JavascriptInterface
        public String getBatteryStatus(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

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

        @JavascriptInterface
        public String getPreferredUiTheme(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            return activity.resolvePreferredUiTheme();
        }

        @JavascriptInterface
        public void setUiTheme(String bridgeToken, String theme) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            activity.runOnUiThread(() -> activity.setUiThemeFromBridge(theme));
        }

        @JavascriptInterface
        public boolean getBlockScreenshots(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return activity.isBlockScreenshotsEnabled();
        }

        @JavascriptInterface
        public void setBlockScreenshots(String bridgeToken, boolean enabled) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            activity.runOnUiThread(() -> activity.setBlockScreenshotsEnabled(enabled));
        }

        @JavascriptInterface
        public boolean getClearClipboardOnBackground(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return activity.isClearClipboardOnBackgroundEnabled();
        }

        @JavascriptInterface
        public void setClearClipboardOnBackground(String bridgeToken, boolean enabled) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            activity.runOnUiThread(() -> activity.setClearClipboardOnBackgroundEnabled(enabled));
        }

        /**
         * Read the system clipboard for the in-app Paste menu. Android WebView
         * cannot raise the paste ActionMode for fields inside iframes (nomad
         * crash tab), so the frontend shows its own menu and reads through here.
         */
        @JavascriptInterface
        public String getClipboardText(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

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

        @JavascriptInterface
        public String getRemoteBackendUrl(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            String stored = activity.resolveStoredRemoteBackendUrl();
            return stored != null ? stored : "";
        }

        @JavascriptInterface
        public String getEffectiveBackendUrl(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            return activity.resolveBackendUrl();
        }

        @JavascriptInterface
        public boolean isRemoteBackend(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return activity.isRemoteBackendMode();
        }

        /**
         * Persist a remote backend URL and restart the app.
         * Pass empty string to clear and use the on-device local backend.
         * Returns ok, invalid, or unsupported.
         */
        @JavascriptInterface
        public String setRemoteBackendUrlAndRestart(String bridgeToken, String url) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            final String normalized = RemoteBackendUrl.normalize(url);
            if (url != null && !url.trim().isEmpty() && normalized == null) {
                return "invalid";
            }
            String current = activity.resolveStoredRemoteBackendUrl();
            boolean same =
                (normalized == null && current == null)
                    || (normalized != null && normalized.equals(current));
            if (same) {
                return "unchanged";
            }
            activity.runOnUiThread(() -> {
                activity.persistRemoteBackendUrl(normalized);
                Toast.makeText(
                        activity,
                        normalized == null
                            ? R.string.remote_backend_switching_local
                            : R.string.remote_backend_switching_remote,
                        Toast.LENGTH_SHORT)
                    .show();
                activity.restartAppForBackendChange();
            });
            return "ok";
        }

        @JavascriptInterface
        public String getSidebandPluginsDefaultPath(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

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

        @JavascriptInterface
        public void shareApk(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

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

        @JavascriptInterface
        public boolean hasBluetoothPermissions(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                return true;
            }
            return ContextCompat.checkSelfPermission(activity, Manifest.permission.BLUETOOTH_CONNECT)
                    == PackageManager.PERMISSION_GRANTED
                && ContextCompat.checkSelfPermission(activity, Manifest.permission.BLUETOOTH_SCAN)
                    == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public String requestBluetoothPermissions(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
                return "granted";
            }
            if (hasBluetoothPermissions(bridgeToken)) {
                return "granted";
            }
            if (activity.isBluetoothPermanentlyDenied()) {
                activity.runOnUiThread(() -> {
                    activity.openBluetoothPermissionSettings();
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
                activity.addIfMissing(missing, Manifest.permission.BLUETOOTH_CONNECT);
                activity.addIfMissing(missing, Manifest.permission.BLUETOOTH_SCAN);
                if (missing.isEmpty()) {
                    return;
                }
                for (String permission : missing) {
                    activity.markBluetoothPermissionPrompted(permission);
                }
                ActivityCompat.requestPermissions(
                    activity,
                    missing.toArray(new String[0]),
                    RNODE_BLUETOOTH_PERMISSION_REQUEST_CODE
                );
            });
            return "requested";
        }

        @JavascriptInterface
        public boolean hasUsbPermissions(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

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

        @JavascriptInterface
        public String requestUsbPermissions(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            return openRNodeFlasher(bridgeToken);
        }

        @JavascriptInterface
        public boolean hasNativeRNodeFlasher(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return true;
        }

        @JavascriptInterface
        public boolean hasNearbyWifiPermissions(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            String permission = Build.VERSION.SDK_INT >= 33
                ? Manifest.permission.NEARBY_WIFI_DEVICES
                : Manifest.permission.ACCESS_FINE_LOCATION;
            return ContextCompat.checkSelfPermission(activity, permission)
                == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public String requestNearbyWifiPermissions(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            if (hasNearbyWifiPermissions(bridgeToken)) {
                return "granted";
            }
            if (activity.isNearbyWifiPermanentlyDenied()) {
                activity.runOnUiThread(() -> {
                    activity.openAppPermissionSettings();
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
                activity.markNearbyWifiPermissionPrompted();
                ActivityCompat.requestPermissions(
                    activity,
                    new String[] { permission },
                    NEARBY_WIFI_PERMISSION_REQUEST_CODE
                );
            });
            return "requested";
        }

        @JavascriptInterface
        public String openRNodeFlasher(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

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

        @JavascriptInterface
        public String openBluetoothSettings(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            try {
                final java.util.concurrent.CountDownLatch latch =
                    new java.util.concurrent.CountDownLatch(1);
                final boolean[] launched = new boolean[] {false};
                activity.runOnUiThread(() -> {
                    try {
                        launched[0] = activity.openBluetoothPermissionSettings();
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

        @JavascriptInterface
        public String openUsbSettings(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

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

        @JavascriptInterface
        public boolean isNativePcmAudioAvailable(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return TelephoneNativeAudioSession.canRun(activity)
                && WavPcmAttachmentRecorder.canStart(activity);
        }

        /**
         * Voice-note attachment capture (PCM WAV) only checks the attachment recorder,
         * independent of telephone native audio, so the WebView can always prefer
         * native 48 kHz mono PCM for LXST Opus encoding on the server.
         */
        @JavascriptInterface
        public boolean isNativeWavAttachmentAvailable(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return WavPcmAttachmentRecorder.canStart(activity);
        }

        @JavascriptInterface
        public boolean isTelephoneNativeAudioAvailable(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return TelephoneNativeAudioSession.canRun(activity);
        }

        @JavascriptInterface
        public String startTelephoneNativeAudio(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            try {
                if (activity.telephoneNativeSession == null) {
                    activity.telephoneNativeSession = new TelephoneNativeAudioSession(activity);
                }
                activity.telephoneNativeSession.start();
                return "ok";
            } catch (Exception e) {
                return e.getMessage() != null ? e.getMessage() : "err";
            }
        }

        @JavascriptInterface
        public void stopTelephoneNativeAudio(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            try {
                if (activity.telephoneNativeSession != null) {
                    activity.telephoneNativeSession.stop();
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public boolean isTelephoneNativeAudioActive(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return false;
            }

            return activity.telephoneNativeSession != null && activity.telephoneNativeSession.isActive();
        }

        @JavascriptInterface
        public String startNativeWavAttachment(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            try {
                if (activity.attachmentPcmRecorder == null) {
                    activity.attachmentPcmRecorder = new WavPcmAttachmentRecorder(activity);
                }
                return activity.attachmentPcmRecorder.start();
            } catch (Exception e) {
                return e.getMessage() != null ? e.getMessage() : "err";
            }
        }

        @JavascriptInterface
        public void stopNativeWavAttachment(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            if (activity.attachmentPcmRecorder == null) {
                return;
            }
            final WavPcmAttachmentRecorder r = activity.attachmentPcmRecorder;
            new Thread(
                () -> {
                    String b64 = r.stopBase64Wav();
                    activity.runOnUiThread(
                        () -> {
                            try {
                                if (activity.webView == null) {
                                    return;
                                }
                                org.json.JSONObject o = new org.json.JSONObject();
                                if (b64 == null) {
                                    o.put("ok", false);
                                    o.put("error", "out_of_memory");
                                } else if (b64.isEmpty()) {
                                    o.put("ok", false);
                                    o.put("error", "empty");
                                } else {
                                    o.put("ok", true);
                                    o.put("data", b64);
                                }
                                String p = o.toString();
                                activity.webView.evaluateJavascript(
                                    "try{if(window.__meshchatXNative&&typeof window.__meshchatXNative.onWav==='function'){"
                                        + "var p=" + p
                                        + "; window.__meshchatXNative.onWav(p);}}catch(e){}",
                                    null
                                );
                            } catch (Exception ignored) {
                            } finally {
                                activity.attachmentPcmRecorder = null;
                            }
                        }
                    );
                },
                "meshchatx-attach-stop"
            ).start();
        }

        @JavascriptInterface
        public void cancelNativeWavAttachment(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            if (activity.attachmentPcmRecorder != null) {
                activity.attachmentPcmRecorder.cancel();
                activity.attachmentPcmRecorder = null;
            }
        }

        @JavascriptInterface
        public void showNotification(String bridgeToken, String title, String body) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.showInboundMessage(title, body, null, null);
        }

        @JavascriptInterface
        public void showMessageNotification(String bridgeToken, String title, String body, String destinationHash) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.showInboundMessage(title, body, null, destinationHash);
        }

        @JavascriptInterface
        public void cancelMessageNotifications(String bridgeToken, String destinationHash) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.cancelMessageNotifications(destinationHash);
        }

        @JavascriptInterface
        public void cancelAllMessageNotifications(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.cancelAllMessageNotifications();
        }

        @JavascriptInterface
        public void setOpenConversationHashes(String bridgeToken, String csv) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.setOpenConversationHashes(csv);
        }

        @JavascriptInterface
        public void setDoNotDisturbEnabled(String bridgeToken, boolean enabled) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.setDoNotDisturbEnabled(enabled);
        }

        @JavascriptInterface
        public void showIncomingCallNotification(String bridgeToken, String callerName) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.showIncomingCall(callerName, null);
        }

        @JavascriptInterface
        public void showMissedCallNotification(String bridgeToken, String title, String body) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.showMissedCall(title, body, null);
        }

        @JavascriptInterface
        public void cancelIncomingCallNotification(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidNotificationBridge.cancelIncomingCallNotification();
        }

        @JavascriptInterface
        public String getAndroidStorageStatus(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return null;
            }

            try {
                int versionCode = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionCode;
                return AndroidStorageManager.statusJson(activity, versionCode);
            } catch (PackageManager.NameNotFoundException e) {
                return "{}";
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void setAndroidStorageMode(String bridgeToken, String mode) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidStorageManager.setConfiguredMode(activity, mode);
        }

        @JavascriptInterface
        public void markAndroidStorageSetupCompleted(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidStorageManager.markSetupCompleted(activity);
        }

        @JavascriptInterface
        public void scheduleCopyToExternalAndRestart(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            AndroidStorageManager.scheduleCopyToExternal(activity);
        }

        @JavascriptInterface
        public void keepInternalStorageAndDismiss(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            try {
                int versionCode =
                    activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionCode;
                AndroidStorageManager.keepInternalAndDismissUpgrade(activity, versionCode);
            } catch (PackageManager.NameNotFoundException ignored) {
                AndroidStorageManager.setConfiguredMode(activity, AndroidStorageManager.MODE_INTERNAL);
                AndroidStorageManager.markSetupCompleted(activity);
            }
        }

        @JavascriptInterface
        public void restartApp(String bridgeToken) {
            if (!activity.isBridgeCallAllowed(bridgeToken)) {
                return;
            }

            activity.runOnUiThread(() -> {
                activity.finishAffinity();
                android.os.Process.killProcess(android.os.Process.myPid());
            });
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
}
