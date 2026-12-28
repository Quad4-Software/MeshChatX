package main

import (
	"encoding/json"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/security"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/settings"
)

func (s *shellState) handleWindowClose() {
	if s.isQuitting() || !s.closeGuard.TryEnter() {
		return
	}
	defer s.closeGuard.Leave()

	settingsRaw := settings.LoadCloseSettings(s.storageDir)
	if settingsRaw.TrayEnabled && !trayHostAvailable() {
		settingsRaw.TrayEnabled = false
		s.logTrayUnavailable()
	}
	action := settings.ResolveCloseAction(settingsRaw)
	win := s.mainWindow

	switch action {
	case "quit":
		s.quitApp()
	case "background":
		win.Hide()
		s.onMainWindowHidden()
	case "minimize":
		win.Minimise()
	case "ask":
		result, remember, ok := s.askCloseDialog(settingsRaw.TrayEnabled)
		if !ok {
			return // cancelled: keep window open
		}
		if partial := settings.RememberedCloseSettings(result, remember); partial != nil {
			settings.SaveCloseSettings(s.storageDir, partial)
		}
		switch result {
		case "quit":
			s.quitApp()
		case "minimize":
			win.Minimise()
		case "background":
			if settingsRaw.TrayEnabled {
				win.Hide()
				s.onMainWindowHidden()
			} else {
				win.Minimise()
			}
		}
	}
}

// askCloseDialog opens close-dialog.html as a small modal-ish child window
// and waits for its window-result message. trayEnabled is the effective tray
// flag (false when no tray host is running) so the dialog does not offer a
// background option that would orphan the window.
func (s *shellState) askCloseDialog(trayEnabled bool) (action string, remember bool, ok bool) {
	_, effective := s.uiTheme()
	name := "close-dialog"
	w := s.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             name,
		Title:            "Close MeshChatX?",
		Width:            460,
		Height:           320,
		DisableResize:    true,
		URL:              "/close-dialog.html?theme=" + effective + "&tray=" + map[bool]string{true: "1", false: "0"}[trayEnabled],
		BackgroundColour: themeColour(effective),
		DevToolsEnabled:  false,
		Hidden:           false,
		AlwaysOnTop:      true,
	})
	raw, ok := s.waitForDialog(name, w, 2*time.Minute)
	var res struct {
		Action   string `json:"action"`
		Remember bool   `json:"remember"`
	}
	if !ok || json.Unmarshal([]byte(raw), &res) != nil {
		return "", false, false
	}
	switch res.Action {
	case "quit", "minimize", "background":
		return res.Action, res.Remember, true
	default:
		return "", false, false
	}
}

// shutdownPageURL is the same-origin shell page shown while the backend
// tears down, so the window never sits frozen on the last app frame.
func shutdownPageURL(origin, theme string) string {
	return origin + "/__shell/shutdown.html?theme=" + url.QueryEscape(theme)
}

// showShutdownPage swaps the main window to the shutdown status page.
// Best effort only: the window may already be gone on OS-quit paths, so a
// webview error here must never abort teardown.
func (s *shellState) showShutdownPage() {
	defer func() { _ = recover() }()
	win := s.mainWindow
	if win == nil || appServer == nil {
		return
	}
	_, effectiveTheme := s.uiTheme()
	win.SetURL(shutdownPageURL(appServer.Origin(), effectiveTheme))
	s.setPageKind("shutdown")
}

func (s *shellState) quitApp() {
	if s.isQuitting() {
		return
	}
	s.setQuitting()
	s.showShutdownPage()
	if s.app != nil {
		s.app.Quit()
	}
}

func (s *shellState) showMessageDialog(kind, title, message string) int {
	if s.app == nil {
		return 0
	}
	var dlg *application.MessageDialog
	switch kind {
	case "warning":
		dlg = s.app.Dialog.Warning()
	case "error":
		dlg = s.app.Dialog.Error()
	default:
		dlg = s.app.Dialog.Info()
	}
	if title != "" {
		dlg.SetTitle(title)
	}
	dlg.SetMessage(message)
	result := 0
	okBtn := dlg.AddButton("OK")
	okBtn.IsDefault = true
	okBtn.OnClick(func() { result = 1 })
	dlg.SetDefaultButton(okBtn)
	dlg.Show()
	return result
}

func (s *shellState) confirmDialog(message string) bool {
	if s.app == nil {
		return false
	}
	dlg := s.app.Dialog.Question()
	dlg.SetTitle(appName)
	dlg.SetMessage(message)
	result := false
	okBtn := dlg.AddButton("OK")
	okBtn.IsDefault = true
	okBtn.OnClick(func() { result = true })
	dlg.SetDefaultButton(okBtn)
	cancelBtn := dlg.AddButton("Cancel")
	cancelBtn.IsCancel = true
	cancelBtn.OnClick(func() { result = false })
	dlg.SetCancelButton(cancelBtn)
	dlg.Show()
	return result
}

func (s *shellState) promptDialog(message, def string) (string, bool) {
	name := "prompt-dialog"
	_, effective := s.uiTheme()
	w := s.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             name,
		Title:            appName,
		Width:            520,
		Height:           240,
		DisableResize:    true,
		URL:              "/prompt.html?theme=" + effective + "&message=" + urlQueryEscape(message) + "&default=" + urlQueryEscape(def),
		BackgroundColour: themeColour(effective),
		DevToolsEnabled:  false,
		AlwaysOnTop:      true,
	})
	raw, ok := s.waitForDialog(name, w, 2*time.Minute)
	var res struct {
		Value *string `json:"value"`
	}
	if !ok || json.Unmarshal([]byte(raw), &res) != nil || res.Value == nil {
		return "", false
	}
	return *res.Value, true
}

// pickSerialPort opens the serial-picker.html modal and resolves with the
// chosen port's JSON ({"path": ...}) or "" on cancel/timeout.
func (s *shellState) pickSerialPort(filtersJSON string) (string, bool) {
	name := "serial-picker"
	_, effective := s.uiTheme()
	w := s.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:             name,
		Title:            "Select serial port",
		Width:            440,
		Height:           380,
		DisableResize:    true,
		URL:              "/serial-picker.html?theme=" + effective + "&filters=" + urlQueryEscape(filtersJSON),
		BackgroundColour: themeColour(effective),
		DevToolsEnabled:  false,
		AlwaysOnTop:      true,
	})
	return s.waitForDialog(name, w, 5*time.Minute)
}

func (s *shellState) waitForDialog(name string, w *application.WebviewWindow, timeout time.Duration) (string, bool) {
	ch := s.bridge.RegisterPendingWindow(name, w)
	defer s.bridge.UnregisterPendingWindow(name)
	closed := make(chan struct{})
	notifyClosed := sync.OnceFunc(func() { close(closed) })
	w.RegisterHook(events.Common.WindowClosing, func(*application.WindowEvent) { notifyClosed() })
	s.armBridgeToken(w)
	s.mainWindow.AttachModal(w)
	s.mu.Lock()
	s.childWindows[name] = w
	s.mu.Unlock()
	defer func() {
		s.mu.Lock()
		delete(s.childWindows, name)
		s.mu.Unlock()
	}()
	select {
	case raw := <-ch:
		w.Close()
		return raw, true
	case <-closed:
		return "", false
	case <-time.After(timeout):
		w.Close()
		return "", false
	}
}

func urlQueryEscape(s string) string {
	return strings.NewReplacer("%", "%25", "&", "%26", "=", "%3D", "#", "%23", " ", "%20", "+", "%2B").Replace(s)
}

func (s *shellState) pickFile() (string, error) {
	dlg := s.app.Dialog.OpenFile()
	dlg.SetTitle("Choose file")
	return dlg.PromptForSingleSelection()
}

func (s *shellState) pickDirectory() (string, error) {
	dlg := s.app.Dialog.OpenFile()
	dlg.SetTitle("Choose folder")
	dlg.CanChooseFiles(false)
	dlg.CanChooseDirectories(true)
	return dlg.PromptForSingleSelection()
}

func (s *shellState) pickDatabaseBackup() (string, error) {
	dlg := s.app.Dialog.OpenFile()
	dlg.SetTitle("Choose database backup")
	dlg.AddFilter("Zip archives", "*.zip")
	if s.storageDir != "" {
		dlg.SetDirectory(filepath.Join(s.storageDir, "backups"))
	}
	p, err := dlg.PromptForSingleSelection()
	if err == nil && p != "" && s.pathGuard != nil {
		// The picker can return paths outside the guard roots (~/Desktop,
		// ~/, other volumes); bless this exact pick once so restore accepts it.
		s.pathGuard.BlessPath(p)
	}
	return p, err
}

func (s *shellState) revealPath(target string) {
	if target == "" {
		return
	}
	abs, err := filepath.Abs(target)
	if err != nil {
		return
	}
	info, err := os.Stat(abs)
	if err != nil {
		return
	}
	dir := abs
	if !info.IsDir() {
		dir = filepath.Dir(abs)
	}
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		if info.IsDir() {
			cmd = exec.Command("explorer", abs)
		} else {
			cmd = exec.Command("explorer", "/select,", abs)
		}
	case "darwin":
		if info.IsDir() {
			cmd = exec.Command("open", abs)
		} else {
			cmd = exec.Command("open", "-R", abs)
		}
	default:
		cmd = exec.Command("xdg-open", dir)
	}
	_ = cmd.Start()
}

func (s *shellState) openPath(target string) string {
	if target == "" || s.pathGuard == nil || !s.pathGuard.IsAllowedShellPath(target, false) {
		return "Path is not allowed"
	}
	abs, err := filepath.Abs(target)
	if err != nil {
		return "Path is not allowed"
	}
	if _, err := os.Stat(abs); err != nil {
		return "Path not found"
	}
	if err := s.app.Browser.OpenFile(abs); err != nil {
		return err.Error()
	}
	return ""
}

func (s *shellState) openExternal(rawurl string) bool {
	safe := security.NormalizeExternalURLForOpen(rawurl)
	if safe == "" || s.app == nil {
		return false
	}
	return s.app.Browser.OpenURL(safe) == nil
}
