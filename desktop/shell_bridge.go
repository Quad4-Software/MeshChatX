package main

import (
	"runtime"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/bridge"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/integrity"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/security"
)

// armBridgeToken registers the per-page-load capability token rotation for a
// window (main frame only via ExecJS).
func (s *shellState) armBridgeToken(w application.Window) {
	// Per-OS "page finished loading" events (no common one exists).
	for _, ev := range []events.WindowEventType{
		events.Linux.WindowLoadFinished,
		events.Mac.WebViewDidFinishNavigation,
		events.Windows.WebViewNavigationCompleted,
	} {
		ev := ev
		w.RegisterHook(ev, func(e *application.WindowEvent) {
			if s.bridge != nil {
				s.bridge.RotateToken(w)
			}
			if w == s.mainWindow {
				s.applyMainWindowZoom()
			}
			if w == s.mainWindow && s.getPageKind() == "app" {
				go s.flushProtocolLinkWhenReady()
			}
			if s.navGuard != nil {
				s.navGuard.onPageFinished(w.ID())
			}
		})
	}
	w.RegisterHook(events.Common.WindowClosing, func(e *application.WindowEvent) {
		// The main window's close is always intercepted (hide-to-tray /
		// close dialog), so invalidating here would brick the bridge for a
		// page that stays alive. Only real child-window closes invalidate.
		if w == s.mainWindow {
			return
		}
		// Popouts/dialogs closed via their own close button never pass
		// through closeChildWindow; drop the map entry here so it can't leak.
		s.mu.Lock()
		for name, cw := range s.childWindows {
			if cw == w {
				delete(s.childWindows, name)
				break
			}
		}
		s.mu.Unlock()
		if s.bridge != nil {
			s.bridge.InvalidateWindow(w)
		}
	})
}

func (s *shellState) bridgeDeps() bridge.Deps {
	return bridge.Deps{
		MainWindow:         func() application.Window { return s.mainWindow },
		WindowByName:       func(name string) application.Window { s.mu.Lock(); defer s.mu.Unlock(); return s.childWindows[name] },
		AllWindows:         s.allWindows,
		PageKind:           s.getPageKind,
		ShowMainWindow:     s.showMainWindow,
		FocusMainWindow:    s.showMainWindow,
		StorageDir:         func() string { return s.storageDir },
		DownloadsDir:       func() string { return s.downloadsDir },
		ReticulumConfigDir: func() string { return s.reticulumDir },
		UserProvidedArgs:   func() []string { return s.userArgs },
		IntegrityStatus: func() *integrity.Result {
			s.integrityMu.Lock()
			defer s.integrityMu.Unlock()
			if s.integrity == nil {
				res := integrity.VerifyBackendIntegrity("")
				s.integrity = &res
			}
			return s.integrity
		},
		SetIntegrityStatus: func(r integrity.Result) {
			s.integrityMu.Lock()
			s.integrity = &r
			s.integrityMu.Unlock()
		},
		Backend:         s.backend,
		AppVersion:      func() string { return appVersion },
		WailsVersion:    func() string { return wailsVersion },
		IsHardwareAccel: func() bool { return s.hardwareAccel },
		AppURL:          func() string { return s.appURL },
		WebViewKind: func() string {
			switch runtime.GOOS {
			case "windows":
				return "webview2"
			case "darwin":
				return "webkit"
			default:
				return "webkitgtk-6.0"
			}
		},
		Quit:               s.quitApp,
		Relaunch:           s.relaunch,
		ApplyUpdateAndExit: s.applyUpdateAndExit,
		OpenExternal:       s.openExternal,
		OnHeartbeat:        s.noteRendererBeat,
		OpenChildWindow:    s.openChildWindow,
		CloseChildWindow:   s.closeChildWindow,
		NotifyShow: func(title, body string, silent bool, hash string) {
			if s.notifyMgr != nil {
				s.notifyMgr.Show(title, body, silent, hash)
			}
		},
		NotifyClose: func(hash *string) int {
			if s.notifyMgr == nil {
				return 0
			}
			return s.notifyMgr.CloseMessageNotifications(hash)
		},
		PowerSaveBlocker:     s.powerBlocker,
		PickFile:             s.pickFile,
		PickDirectory:        s.pickDirectory,
		PickDatabaseBackup:   s.pickDatabaseBackup,
		RevealPath:           s.revealPath,
		OpenPath:             s.openPath,
		PathGuard:            s.pathGuard,
		ShowMessage:          s.showMessageDialog,
		ConfirmDialog:        s.confirmDialog,
		PromptDialog:         s.promptDialog,
		SetContentProtection: s.setContentProtection,
		PrivacyPlatform:      func() string { return runtime.GOOS },
		SetUiTheme:           s.setUiTheme,
		GetUiTheme:           s.getUiTheme,
		SetWindowZoom: func(level float64) {
			for _, w := range s.allWindows() {
				w.SetZoom(level)
			}
		},
		IsHeadless: func() bool { return s.headless },
		SetWindowURL: func(win application.Window, rawurl string) {
			if win == s.mainWindow {
				s.navMu.Lock()
				win.SetURL(rawurl)
				if security.IsAppPageURL(rawurl) {
					s.setPageKind("app")
				}
				s.navMu.Unlock()
				return
			}
			win.SetURL(rawurl)
		},
		ShowCrashPage:          s.showCrashPage,
		OnCloseSettingsChanged: func() { s.syncTray() },
		OnUiThemeChanged:       func(effective string) { s.setUiThemeEffective(effective) },
		Serial:                 s.serialMgr,
		PickSerialPort:         s.pickSerialPort,
		Log: func(msg string) {
			if s.sysLog != nil {
				s.sysLog.Write(msg)
			}
		},
	}
}
