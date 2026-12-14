package settings

import (
	"encoding/json"
	"math"
	"os"
	"path/filepath"
)

// WindowState is the persisted main-window geometry.
type WindowState struct {
	Width     int  `json:"width"`
	Height    int  `json:"height"`
	X         int  `json:"x"`
	Y         int  `json:"y"`
	Maximized bool `json:"maximized"`
}

// ScreenRect is the subset of display geometry the validator needs, kept
// Wails-free so the logic stays unit-testable.
type ScreenRect struct {
	X      int
	Y      int
	Width  int
	Height int
}

// WindowRestorePlan decides which parts of a saved geometry may be reapplied.
type WindowRestorePlan struct {
	RestoreSize     bool
	RestorePosition bool
}

func WindowStatePath(storageDir string) string {
	return filepath.Join(storageDir, "desktop-window-state.json")
}

func LoadWindowState(storageDir string) (WindowState, bool) {
	data, err := os.ReadFile(WindowStatePath(storageDir))
	if err != nil {
		return WindowState{}, false
	}
	var raw map[string]any
	if err := json.Unmarshal(data, &raw); err != nil {
		return WindowState{}, false
	}
	num := func(key string) (int, bool) {
		v, ok := raw[key].(float64)
		if !ok || math.IsNaN(v) || math.IsInf(v, 0) {
			return 0, false
		}
		return int(v), true
	}
	var st WindowState
	var ok bool
	if st.Width, ok = num("width"); !ok {
		return WindowState{}, false
	}
	if st.Height, ok = num("height"); !ok {
		return WindowState{}, false
	}
	if st.X, ok = num("x"); !ok {
		return WindowState{}, false
	}
	if st.Y, ok = num("y"); !ok {
		return WindowState{}, false
	}
	st.Maximized, _ = raw["maximized"].(bool)
	return st, true
}

func SaveWindowState(storageDir string, st WindowState) {
	writeJSON(WindowStatePath(storageDir), st)
}

func rectsIntersect(x, y, w, h int, s ScreenRect) bool {
	return x < s.X+s.Width && x+w > s.X && y < s.Y+s.Height && y+h > s.Y
}

// ValidWindowSize reports whether the saved width and height meet the shell minimums.
func ValidWindowSize(st WindowState, minW, minH int) bool {
	return st.Width >= minW && st.Height >= minH
}

// ShouldRestoreWindowPosition reports whether a saved origin is safe to reapply.
// With no known displays the position cannot be ruled off-screen, so it is restored.
// When displays are known the window rect must intersect at least one of them.
func ShouldRestoreWindowPosition(st WindowState, screens []ScreenRect) bool {
	if len(screens) == 0 {
		return true
	}
	for _, s := range screens {
		if rectsIntersect(st.X, st.Y, st.Width, st.Height, s) {
			return true
		}
	}
	return false
}

// PlanWindowRestore splits size and position decisions for partial restore when
// displays are missing or the saved origin is off every known screen.
func PlanWindowRestore(st WindowState, screens []ScreenRect, minW, minH int) WindowRestorePlan {
	var p WindowRestorePlan
	if !ValidWindowSize(st, minW, minH) {
		return p
	}
	p.RestoreSize = true
	p.RestorePosition = ShouldRestoreWindowPosition(st, screens)
	return p
}

// ValidateWindowState reports whether the full saved geometry (size and position)
// is a safe restore candidate on the given display layout.
func ValidateWindowState(st WindowState, screens []ScreenRect, minW, minH int) bool {
	plan := PlanWindowRestore(st, screens, minW, minH)
	return plan.RestoreSize && plan.RestorePosition
}
