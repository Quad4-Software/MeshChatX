package main

import (
	"runtime"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/settings"
)

func (s *shellState) syncTray() {
	s.trayMu.Lock()
	defer s.trayMu.Unlock()
	if s.app == nil {
		return
	}
	want := settings.LoadCloseSettings(s.storageDir).TrayEnabled
	if want && s.tray == nil {
		tray := s.app.SystemTray.New()
		if len(appIconPNG) > 0 {
			tray.SetIcon(scaledTrayIconPNG())
		}
		if runtime.GOOS == "linux" {
			tray.SetLabel(appName)
		}
		tray.SetTooltip(appName)
		tray.OnClick(func() { s.toggleMainWindow() })
		menu := s.app.NewMenu()
		show := menu.Add("Show App")
		show.OnClick(func(*application.Context) { s.showMainWindow() })
		menu.AddSeparator()
		quit := menu.Add("Quit")
		quit.OnClick(func(*application.Context) { s.quitApp() })
		tray.SetMenu(menu)
		s.tray = tray
	} else if !want && s.tray != nil {
		s.tray.Destroy()
		s.tray = nil
	}
}

// logTrayUnavailable records once, in the app log, that the tray setting is
// on but no tray host is running, so the window will not hide on close.
func (s *shellState) logTrayUnavailable() {
	if !s.trayWarned.CompareAndSwap(false, true) {
		return
	}
	if s.sysLog != nil {
		s.sysLog.Write("tray unavailable: no StatusNotifierWatcher on the session bus (GNOME needs the AppIndicator extension)")
	}
}

func (s *shellState) toggleMainWindow() {
	win := s.mainWindow
	if win == nil {
		return
	}
	if win.IsVisible() {
		win.Hide()
		s.onMainWindowHidden()
	} else {
		s.showMainWindow()
	}
}

// idleReleaseDelay is how long the main window must stay hidden to the tray
// before its heavy app page is swapped for the tiny idle page.
const idleReleaseDelay = 10 * time.Minute

// onMainWindowHidden arms the idle-release timer. Only fires while the
// window remains hidden (never on minimise/visible) and only on the app
// page. Loading and crash pages are already tiny.
func (s *shellState) onMainWindowHidden() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.hiddenAt = time.Now()
	if s.idleTimer != nil || s.idleReleased || appServer == nil || s.pageKind != "app" {
		return
	}
	s.idleTimer = time.AfterFunc(idleReleaseDelay, func() {
		// navMu serializes this swap against showMainWindow's restore: without
		// it a concurrent show could interleave SetURL calls and leave a
		// visible window parked on idle.html.
		s.navMu.Lock()
		defer s.navMu.Unlock()
		if s.mainWindow == nil || s.mainWindow.IsVisible() {
			s.mu.Lock()
			s.idleTimer = nil
			s.mu.Unlock()
			return
		}
		s.mu.Lock()
		if s.pageKind != "app" {
			s.idleTimer = nil
			s.mu.Unlock()
			return
		}
		s.idleTimer = nil
		s.idleReleased = true
		s.mu.Unlock()
		s.mainWindow.SetURL(appServer.Origin() + "/__shell/idle.html")
		s.setPageKind("other")
	})
}
