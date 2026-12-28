package main

import (
	"sync"
	"sync/atomic"
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/backendproc"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/bridge"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/integrity"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/logger"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/notify"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/protocollink"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/renderwatch"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/security"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/serial"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/settings"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/system"
)

// shellState holds the mutable application state shared by callbacks.
type shellState struct {
	mu            sync.Mutex
	app           *application.App
	mainWindow    application.Window
	childWindows  map[string]application.Window
	pageKind      string // "loading" | "app" | "crash"
	idleTimer     *time.Timer
	idleReleased  bool // main window was parked on /__shell/idle.html
	storageDir    string
	reticulumDir  string
	downloadsDir  string
	userArgs      []string
	headless      bool
	quitting      bool
	plink         *protocollink.Forwarder
	appURL        string
	hardwareAccel bool
	integrity     *integrity.Result
	integrityMu   sync.Mutex // guards integrity (hashing must not hold s.mu)
	backend       *backendproc.Manager
	bridge        *bridge.Bridge
	notifyMgr     *notify.Manager
	powerBlocker  system.PowerSaveBlocker
	pathGuard     *security.PathGuardRoots
	closeGuard    settings.CloseRequestGuard
	tray          *application.SystemTray
	trayMu        sync.Mutex  // serializes syncTray (called from several goroutines)
	trayWarned    atomic.Bool // logs the missing-tray-host warning once
	navMu         sync.Mutex  // serializes main-window SetURL+pageKind swaps
	sysLog        *logger.Logger
	serialMgr     *serial.Manager
	navGuard      *navGuard
	watchdog      *renderwatch.Watchdog
	hiddenAt      time.Time
	windowGeomMu  sync.Mutex
	windowPersist struct {
		allowed    bool
		suppressTo time.Time
		restoredX  int
		restoredY  int
		restoredOK bool
		landed     bool
	}
}

func (s *shellState) setPageKind(kind string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.pageKind = kind
}

func (s *shellState) getPageKind() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.pageKind
}

func (s *shellState) isQuitting() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.quitting
}

func (s *shellState) setQuitting() {
	s.mu.Lock()
	s.quitting = true
	s.mu.Unlock()
}
