// MeshChatX desktop shell (Wails v3). Hosts the Python backend
// (ReticulumMeshChatX) in a Wails window and bridges renderer IPC through
// application.Options.RawMessageHandler. IPC channel names match the retired
// Electron shell 1:1 for traceability.
package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/updater"
	"io/fs"
	"log"
	"net/url"
	"os"
	"path/filepath"
	"runtime"
	"runtime/debug"
	"strings"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	"github.com/wailsapp/wails/v3/pkg/services/notifications"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/appserver"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/backendproc"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/bridge"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/integrity"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/logger"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/notify"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/paths"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/protocollink"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/security"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/serial"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/system"
)

//go:embed all:shell all:assets all:app-version.json
var embedded embed.FS

const (
	appName         = "MeshChatX"
	defaultUniqueID = "com.meshchatx.app"
	wailsVersion    = "3.1.0"
	backendBaseURL  = "127.0.0.1:9337"
)

// singleInstanceID allows tests/CI to run a second shell side-by-side via
// MESHCHATX_UNIQUE_ID; production always uses defaultUniqueID.
func singleInstanceID() string {
	if v := strings.TrimSpace(os.Getenv("MESHCHATX_UNIQUE_ID")); v != "" {
		return v
	}
	return defaultUniqueID
}

// linuxApplicationID returns the GTK application id. Inside a Flatpak
// sandbox it has to equal FLATPAK_ID: WebKit asks the portal to own
// "<app id>.Sandboxed.WebProcess-<uuid>" on the a11y bus, the portal
// refuses names not prefixed by the sandbox app id, and the web process
// aborts on launch. MESHCHATX_UNIQUE_ID keeps dev and CI shells running
// side-by-side distinct, and every other build uses the packaged id so
// the window app_id matches StartupWMClass in the desktop files.
func linuxApplicationID() string {
	if v := strings.TrimSpace(os.Getenv("FLATPAK_ID")); v != "" {
		return v
	}
	return singleInstanceID()
}

var (
	appIconPNG []byte
	appVersion string
	appServer  *appserver.Server
)

func init() {
	appIconPNG, _ = embedded.ReadFile("assets/icon.png")
	if data, err := embedded.ReadFile("app-version.json"); err == nil {
		var v struct {
			Version string `json:"version"`
		}
		if json.Unmarshal(data, &v) == nil {
			appVersion = v.Version
		}
	}
	if appVersion == "" {
		appVersion = "0.0.0"
	}
}

func main() {
	log.SetFlags(0)
	// Keep the Go shell's heap small; the heavy lifting is WebKit + backend.
	debug.SetGCPercent(50)
	debug.SetMemoryLimit(256 << 20)
	argv := os.Args[1:]

	s := &shellState{childWindows: map[string]application.Window{}}
	s.headless = paths.HasArgvFlag(argv, "--headless")
	s.userArgs = paths.GetUserProvidedArguments(os.Args)

	home, _ := os.UserHomeDir()
	portableDir := strings.TrimSpace(os.Getenv("PORTABLE_EXECUTABLE_DIR"))
	s.storageDir, s.reticulumDir = paths.ResolvePortableStorageRoots(
		os.Args, environMap(), home, runtime.GOOS == "windows", portableDir)
	// The backend is no longer told the config dir unless the user picked one,
	// so it may resolve a first-run choice marker or a system Reticulum config
	// instead of the home fallback. Mirror that resolution here or the path
	// guard and crash screen would point at a dir the backend never uses.
	explicitRnsDir := paths.HasArgvFlag(s.userArgs, "--reticulum-config-dir") ||
		paths.HasArgvFlag(s.userArgs, "--data-dir") ||
		os.Getenv("MESHCHAT_RETICULUM_CONFIG_DIR") != "" ||
		os.Getenv("MESHCHAT_DATA_DIR") != "" ||
		(runtime.GOOS == "windows" && portableDir != "")
	s.reticulumDir = paths.ResolveEffectiveReticulumConfigDir(
		s.storageDir, s.reticulumDir, home, explicitRnsDir)
	s.downloadsDir = filepath.Join(home, "Downloads")

	logDir := filepath.Join(s.storageDir, "logs")
	sysLog := logger.New(func() string { return logDir })
	s.sysLog = sysLog
	sysLog.Write("MeshChatX desktop shell starting")

	// GPU/software-rasterizer disable flags must be applied before WebKit init.
	gpuDisabled := system.HardwareAccelerationDisabled(s.storageDir, s.userArgs)
	system.ApplyWebKitGpuEnv(gpuDisabled)
	s.hardwareAccel = !gpuDisabled
	system.ApplyMemoryTuningEnv(s.userArgs)

	// Locate the backend executable (dev override via MESHCHATX_BACKEND_EXE).
	selfPath, err := os.Executable()
	if err != nil {
		selfPath = os.Args[0]
	}
	devRepoRoot := devRepoRootFor(selfPath)
	backendExe, checked := paths.FindBackendExecutable(selfPath, "", devRepoRoot)
	if backendExe == "" && strings.TrimSpace(os.Getenv("MESHCHATX_BACKEND_EXE")) == "" {
		// Checked list is only interesting when no override was given.
		_ = checked
	}

	s.pathGuard = &security.PathGuardRoots{
		StorageDir:            s.storageDir,
		ReticulumConfigDir:    s.reticulumDir,
		DownloadsDir:          s.downloadsDir,
		DocumentsDir:          filepath.Join(home, "Documents"),
		PicturesDir:           filepath.Join(home, "Pictures"),
		TempDir:               os.TempDir(),
		PortableExecutableDir: portableDir,
		UserArgv:              s.userArgs,
		HomeDir:               home,
	}

	// Integrity check on the backend install dir.
	if backendExe != "" {
		res := integrity.VerifyBackendIntegrity(filepath.Dir(backendExe))
		s.integrity = &res
	}

	s.backend = backendproc.NewManager(backendproc.Deps{
		Log:                func(msg string) { sysLog.Write(msg) },
		StorageDir:         func() string { return s.storageDir },
		ReticulumConfigDir: func() string { return s.reticulumDir },
		MainWindowPageKind: func() string { return s.getPageKind() },
		IsQuiting:          s.isQuitting,
		NotifyRenderer: func(channel string, payload any) {
			if s.bridge != nil {
				s.bridge.EmitMain(channel, payload)
			}
		},
		ShowCrashPage:    s.showCrashPage,
		SpoolStdoutToLog: true,
	})
	s.backend.SetUserProvidedArguments(s.backendUserArgs())

	// The app server is the shell's loopback front door: it serves the
	// embedded shell pages under /__shell/ and reverse-proxies everything
	// else to the backend, so loading -> app navigation stays same-origin
	// (one WebKit web process, no retained loading-page process).
	// Apply policy "on_restart": swap in a staged update before anything
	// else starts, then relaunch into the new payload. Kinds that cannot
	// self-apply report their staged status and never block startup.
	if updater.PendingApplyPolicy(s.storageDir) == "on_restart" {
		if res := updater.ApplyPending(s.storageDir); res["applied"] == true {
			s.relaunch()
			return
		} else {
			sysLog.Write(fmt.Sprintf("Staged update not applied on restart: %v", res))
		}
	}

	if s.headless {
		runHeadless(s, backendExe, checked, sysLog)
		return
	}
	upstreamScheme := "http"
	if !s.backendStaysHTTP() {
		upstreamScheme = "https"
	}
	shellFS, err := fs.Sub(embedded, "shell")
	if err != nil {
		log.Fatalf("shell assets: %v", err)
	}
	appSrv, err := appserver.Start(shellFS, &url.URL{Scheme: upstreamScheme, Host: backendBaseURL})
	if err != nil {
		log.Fatalf("app server failed to start: %v", err)
	}
	appServer = appSrv
	appSrv.SetShutdownStatusFile(filepath.Join(s.storageDir, "logs", "shutdown-status.json"))
	s.appURL = appSrv.Origin()

	notifSvc := notifications.New()
	app := application.New(application.Options{
		Name:        appName,
		Description: "Reticulum MeshChatX desktop shell",
		Icon:        appIconPNG,
		Assets: application.AssetOptions{
			Handler: application.BundledAssetFileServer(embedded),
		},
		RawMessageHandler: func(window application.Window, message string, originInfo *application.OriginInfo) {
			if s.bridge != nil {
				s.bridge.Handle(window, message, originInfo)
			}
		},
		SingleInstance: &application.SingleInstanceOptions{
			UniqueID: singleInstanceID(),
			OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
				s.onSecondInstance(data)
			},
		},
		// The shell lives in the tray when its window is hidden; never let
		// the last-window-closed path kill the app (macOS already defaults
		// ApplicationShouldTerminateAfterLastWindowClosed to false).
		Linux:    application.LinuxOptions{DisableQuitOnLastWindowClosed: true, ApplicationID: linuxApplicationID()},
		Windows:  application.WindowsOptions{DisableQuitOnLastWindowClosed: true},
		Services: []application.Service{application.NewService(notifSvc)},
		OnShutdown: func() {
			s.shutdownBackend(sysLog)
		},
	})
	s.app = app
	app.Event.OnApplicationEvent(events.Common.ApplicationLaunchedWithUrl, func(e *application.ApplicationEvent) {
		s.showMainWindow()
		s.handleProtocolURL(e.Context().URL())
	})

	// Main window starts on the app-server loading page; the page probes the
	// backend and asks Go to navigate to the app URL when ready. Both live on
	// the same loopback origin so WebKit keeps a single web process.
	_, effectiveTheme := s.uiTheme()
	winW, winH := 1500, 800
	if scr := app.Screen.GetPrimary(); scr != nil && scr.WorkArea.Width > 0 && scr.WorkArea.Height > 0 {
		winW = min(winW, scr.WorkArea.Width*9/10)
		winH = min(winH, scr.WorkArea.Height*9/10)
	}
	mainLoadURL := appSrv.Origin() + "/__shell/loading.html?theme=" + effectiveTheme
	win := app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             "main",
		Title:            appName,
		Width:            winW,
		Height:           winH,
		InitialPosition:  application.WindowCentered,
		MinWidth:         900,
		MinHeight:        600,
		URL:              mainLoadURL,
		BackgroundColour: themeColour(effectiveTheme),
		DevToolsEnabled:  false,
		Permissions: map[application.PermissionType]application.Permission{
			application.PermissionMicrophone: application.PermissionAllow,
			application.PermissionCamera:     application.PermissionAllow,
		},
	})
	s.armBridgeToken(win)
	s.mainWindow = win
	s.setPageKind("loading")
	s.applyMainWindowZoom()
	s.restoreWindowState(win)
	s.armWindowStateSaver(win)
	win.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		e.Cancel()
		go s.handleWindowClose()
	})

	// System tray driven by close settings.
	s.syncTray()

	// Notifications service.
	s.notifyMgr = notify.NewManager(notifSvc)
	s.notifyMgr.SetOnClick(func() { s.showMainWindow() })
	if notifSvc != nil {
		notifSvc.OnNotificationResponse(func(result notifications.NotificationResult) {
			if result.Error == nil {
				s.showMainWindow()
			}
		})
	}

	s.powerBlocker = system.NewPowerSaveBlocker()

	// Wire the bridge.
	s.serialMgr = serial.NewManager(serial.Deps{})
	s.bridge = bridge.New(s.bridgeDeps())
	s.armNavGuard(mainLoadURL)
	s.plink = protocollink.New(s.getPageKind, func(u string) {
		if s.bridge != nil {
			s.bridge.EmitMain("open-protocol-link", map[string]any{"url": u})
		}
	})

	// Start the backend, then decide the app URL (plain HTTP loopback or the
	// in-process TLS bridge on :9338).
	s.startBackendAndNavigate(backendExe, checked, sysLog)

	// Flush a pending protocol link once the app page is showing.
	if u := paths.FindProtocolUrlArg(os.Args); u != "" {
		s.plink.Offer(u)
	}
	go s.flushProtocolLinkWhenReady()

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}

func environMap() map[string]string {
	env := map[string]string{}
	for _, kv := range os.Environ() {
		if i := strings.Index(kv, "="); i > 0 {
			env[kv[:i]] = kv[i+1:]
		}
	}
	return env
}

func devRepoRootFor(selfPath string) string {
	// <repo>/desktop/bin/<exe> or <repo>/desktop/<exe> → <repo>
	dir := filepath.Dir(selfPath)
	for _, candidate := range []string{
		filepath.Join(dir, "..", ".."),
		filepath.Join(dir, ".."),
	} {
		root := filepath.Clean(candidate)
		if st, err := os.Stat(filepath.Join(root, "meshchatx")); err == nil && st.IsDir() {
			if _, err := os.Stat(filepath.Join(root, "desktop", "go.mod")); err == nil {
				return root
			}
		}
	}
	return ""
}
