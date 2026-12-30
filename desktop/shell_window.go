package main

import (
	"fmt"
	"sync"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/bridge"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/security"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/settings"
)

// applyMainWindowZoom reapplies the persisted zoom level; webviews can drop
// it across navigations (loading.html -> app URL -> idle/crash pages).
func (s *shellState) applyMainWindowZoom() {
	if s.mainWindow == nil {
		return
	}
	s.mainWindow.SetZoom(settings.LoadWindowZoom(s.storageDir))
}

const mainWindowMinW = 900
const mainWindowMinH = 600

type mainWindowGeometryController interface {
	SetSize(width, height int) application.Window
	SetPosition(x int, y int)
	Maximise() application.Window
	RegisterHook(eventType events.WindowEventType, callback func(event *application.WindowEvent)) func()
}

func mainWindowGeometryOptions(defaultW, defaultH int, st settings.WindowState, hasState bool, screens []settings.ScreenRect) (int, int, application.WindowStartPosition, int, int, application.WindowState, settings.WindowRestorePlan, bool) {
	width, height := defaultW, defaultH
	position := application.WindowCentered
	startState := application.WindowStateNormal
	if !hasState {
		return width, height, position, 0, 0, startState, settings.WindowRestorePlan{}, false
	}
	plan := settings.PlanWindowRestore(st, screens, mainWindowMinW, mainWindowMinH)
	if !plan.RestoreSize {
		return width, height, position, 0, 0, startState, plan, false
	}
	width, height = st.Width, st.Height
	x, y := 0, 0
	if plan.RestorePosition {
		position = application.WindowXY
		x, y = st.X, st.Y
	}
	if st.Maximized {
		startState = application.WindowStateMaximised
	}
	return width, height, position, x, y, startState, plan, true
}

func (s *shellState) initialMainWindowOptions(appName, effectiveTheme, mainLoadURL string) application.WebviewWindowOptions {
	winW, winH := 1500, 800
	if s.app != nil && s.app.Screen != nil {
		if scr := s.app.Screen.GetPrimary(); scr != nil && scr.WorkArea.Width > 0 && scr.WorkArea.Height > 0 {
			winW = min(winW, scr.WorkArea.Width*9/10)
			winH = min(winH, scr.WorkArea.Height*9/10)
		}
	}
	st, hasState := settings.LoadWindowState(s.storageDir)
	width, height, position, x, y, startState, _, _ := mainWindowGeometryOptions(winW, winH, st, hasState, s.screenRects())
	return application.WebviewWindowOptions{
		Name:             "main",
		Title:            appName,
		Width:            width,
		Height:           height,
		InitialPosition:  position,
		X:                x,
		Y:                y,
		StartState:       startState,
		MinWidth:         mainWindowMinW,
		MinHeight:        mainWindowMinH,
		URL:              mainLoadURL,
		BackgroundColour: themeColour(effectiveTheme),
		DevToolsEnabled:  false,
		Permissions: map[application.PermissionType]application.Permission{
			application.PermissionMicrophone: application.PermissionAllow,
			application.PermissionCamera:     application.PermissionAllow,
		},
	}
}

func (s *shellState) screenRects() []settings.ScreenRect {
	if s.app == nil || s.app.Screen == nil {
		return nil
	}
	all := s.app.Screen.GetAll()
	out := make([]settings.ScreenRect, 0, len(all))
	for _, sc := range all {
		out = append(out, settings.ScreenRect{
			X: sc.Bounds.X, Y: sc.Bounds.Y,
			Width: sc.Bounds.Width, Height: sc.Bounds.Height,
		})
	}
	return out
}

// applySavedMainWindowGeometry reapplies persisted size and position when the
// restore plan allows. Size is restored even with no known displays.
func (s *shellState) applySavedMainWindowGeometry(win mainWindowGeometryController) (settings.WindowRestorePlan, bool) {
	st, ok := settings.LoadWindowState(s.storageDir)
	if !ok {
		return settings.WindowRestorePlan{}, false
	}
	plan := settings.PlanWindowRestore(st, s.screenRects(), mainWindowMinW, mainWindowMinH)
	if !plan.RestoreSize {
		return plan, false
	}
	win.SetSize(st.Width, st.Height)
	if plan.RestorePosition {
		win.SetPosition(st.X, st.Y)
	}
	if st.Maximized {
		win.Maximise()
	}
	return plan, true
}

func (s *shellState) noteWindowGeometryRestored(plan settings.WindowRestorePlan, st settings.WindowState) {
	s.windowGeomMu.Lock()
	defer s.windowGeomMu.Unlock()
	s.windowPersist.allowed = false
	s.windowPersist.landed = false
	s.windowPersist.restoredOK = plan.RestorePosition
	if plan.RestorePosition {
		s.windowPersist.restoredX = st.X
		s.windowPersist.restoredY = st.Y
	}
	s.windowPersist.suppressTo = time.Now().Add(800 * time.Millisecond)
}

func (s *shellState) noteMainWindowShownAfterRestore() {
	s.windowGeomMu.Lock()
	defer s.windowGeomMu.Unlock()
	s.windowPersist.allowed = true
	s.windowPersist.suppressTo = time.Now().Add(500 * time.Millisecond)
}

func windowPositionsNear(ax, ay, bx, by int) bool {
	const slack = 8
	dx, dy := ax-bx, ay-by
	if dx < 0 {
		dx = -dx
	}
	if dy < 0 {
		dy = -dy
	}
	return dx <= slack && dy <= slack
}

func centeredMainWindowPosition(app *application.App, width, height int) (int, int, bool) {
	if app == nil || app.Screen == nil {
		return 0, 0, false
	}
	scr := app.Screen.GetPrimary()
	if scr == nil || scr.WorkArea.Width <= 0 || scr.WorkArea.Height <= 0 {
		return 0, 0, false
	}
	wa := scr.WorkArea
	x := wa.X + (wa.Width-width)/2
	y := wa.Y + (wa.Height-height)/2
	return x, y, true
}

func (s *shellState) skipStartupWindowPersist(x, y, width, height int) bool {
	s.windowGeomMu.Lock()
	defer s.windowGeomMu.Unlock()
	if !s.windowPersist.allowed {
		if time.Now().Before(s.windowPersist.suppressTo) {
			return true
		}
		if s.windowPersist.restoredOK {
			return true
		}
		return false
	}
	if time.Now().Before(s.windowPersist.suppressTo) {
		return true
	}
	if !s.windowPersist.restoredOK || s.windowPersist.landed {
		return false
	}
	rx, ry := s.windowPersist.restoredX, s.windowPersist.restoredY
	if windowPositionsNear(x, y, rx, ry) {
		s.windowPersist.landed = true
		return false
	}
	if cx, cy, ok := centeredMainWindowPosition(s.app, width, height); ok && windowPositionsNear(x, y, cx, cy) {
		return true
	}
	s.windowPersist.landed = true
	return false
}

// restoreWindowState reapplies the persisted main-window geometry when safe.
func (s *shellState) restoreWindowState(win mainWindowGeometryController) {
	st, ok := settings.LoadWindowState(s.storageDir)
	if !ok {
		return
	}
	plan := settings.PlanWindowRestore(st, s.screenRects(), mainWindowMinW, mainWindowMinH)
	if !plan.RestoreSize {
		return
	}
	s.noteWindowGeometryRestored(plan, st)
	var firstShow sync.Once
	win.RegisterHook(events.Common.WindowShow, func(*application.WindowEvent) {
		firstShow.Do(func() {
			s.applySavedMainWindowGeometry(win)
			s.noteMainWindowShownAfterRestore()
		})
	})
}

// armWindowStateSaver persists the main-window geometry on a debounce so
// resizes/moves are not written on every event.
func (s *shellState) armWindowStateSaver(win *application.WebviewWindow) {
	var mu sync.Mutex
	var timer *time.Timer
	persist := func(force bool) {
		if !force && win.IsMinimised() {
			return
		}
		width, height := win.Size()
		x, y := win.Position()
		if !force && s.skipStartupWindowPersist(x, y, width, height) {
			return
		}
		settings.SaveWindowState(s.storageDir, settings.WindowState{
			Width: width, Height: height, X: x, Y: y,
			Maximized: win.IsMaximised(),
		})
	}
	schedule := func() {
		mu.Lock()
		defer mu.Unlock()
		if timer != nil {
			timer.Stop()
		}
		timer = time.AfterFunc(500*time.Millisecond, func() {
			mu.Lock()
			timer = nil
			mu.Unlock()
			persist(false)
		})
	}
	for _, ev := range []events.WindowEventType{
		events.Common.WindowDidResize,
		events.Common.WindowDidMove,
		events.Common.WindowMaximise,
		events.Common.WindowUnMaximise,
		events.Common.WindowRestore,
	} {
		win.RegisterHook(ev, func(*application.WindowEvent) { schedule() })
	}
	win.RegisterHook(events.Common.WindowClosing, func(*application.WindowEvent) {
		mu.Lock()
		if timer != nil {
			timer.Stop()
			timer = nil
		}
		mu.Unlock()
		persist(true)
	})
}

func (s *shellState) showMainWindow() {
	win := s.mainWindow
	if win == nil {
		return
	}
	s.navMu.Lock()
	s.mu.Lock()
	if s.idleTimer != nil {
		s.idleTimer.Stop()
		s.idleTimer = nil
	}
	released := s.idleReleased
	s.idleReleased = false
	s.mu.Unlock()
	if released && appServer != nil {
		win.SetURL(s.appURL + "/?nocache=" + fmt.Sprint(time.Now().UnixMilli()))
		s.setPageKind("app")
	}
	s.navMu.Unlock()
	win.Show()
	win.Focus()
	win.UnMinimise()
	if w, ok := win.(*application.WebviewWindow); ok {
		s.applySavedMainWindowGeometry(w)
	}
	s.noteMainWindowShownAfterRestore()
}

func (s *shellState) openChildWindow(spec bridge.ChildWindowSpec) (application.Window, error) {
	if !security.IsTrustedShellPageURL(spec.URL) && !security.IsLocalBackendURL(spec.URL) {
		return nil, fmt.Errorf("window URL is not trusted")
	}
	width, height := spec.Width, spec.Height
	if width <= 0 {
		width = 800
	}
	if height <= 0 {
		height = 600
	}
	if width > 4000 {
		width = 4000
	}
	if height > 4000 {
		height = 4000
	}
	name := fmt.Sprintf("child-%d", time.Now().UnixNano())
	w := s.app.Window.NewWithOptions(application.WebviewWindowOptions{
		Name:            name,
		Title:           appName,
		Width:           width,
		Height:          height,
		MinWidth:        320,
		MinHeight:       240,
		URL:             spec.URL,
		DevToolsEnabled: false,
		Permissions: map[application.PermissionType]application.Permission{
			application.PermissionMicrophone: application.PermissionAllow,
			application.PermissionCamera:     application.PermissionAllow,
		},
	})
	w.SetZoom(settings.LoadWindowZoom(s.storageDir))
	s.armBridgeToken(w)
	s.mu.Lock()
	s.childWindows[name] = w
	s.mu.Unlock()
	return w, nil
}

func (s *shellState) closeChildWindow(name string) {
	s.mu.Lock()
	w := s.childWindows[name]
	delete(s.childWindows, name)
	s.mu.Unlock()
	if w != nil {
		w.Close()
	}
}

func (s *shellState) allWindows() []application.Window {
	s.mu.Lock()
	defer s.mu.Unlock()
	out := make([]application.Window, 0, len(s.childWindows)+1)
	if s.mainWindow != nil {
		out = append(out, s.mainWindow)
	}
	for _, w := range s.childWindows {
		out = append(out, w)
	}
	return out
}
