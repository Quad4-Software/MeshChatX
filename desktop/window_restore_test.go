package main

import (
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/settings"
)

func TestMainWindowGeometryOptions(t *testing.T) {
	screens := []settings.ScreenRect{{X: 0, Y: 0, Width: 1920, Height: 1080}}
	tests := []struct {
		name           string
		state          settings.WindowState
		hasState       bool
		wantWidth      int
		wantHeight     int
		wantPosition   application.WindowStartPosition
		wantX          int
		wantY          int
		wantStartState application.WindowState
		wantApplied    bool
	}{
		{
			name:           "no saved state uses centered defaults",
			wantWidth:      1500,
			wantHeight:     800,
			wantPosition:   application.WindowCentered,
			wantStartState: application.WindowStateNormal,
		},
		{
			name:           "saved size and position",
			state:          settings.WindowState{Width: 1200, Height: 700, X: 30, Y: 40},
			hasState:       true,
			wantWidth:      1200,
			wantHeight:     700,
			wantPosition:   application.WindowXY,
			wantX:          30,
			wantY:          40,
			wantStartState: application.WindowStateNormal,
			wantApplied:    true,
		},
		{
			name:           "saved maximized state",
			state:          settings.WindowState{Width: 1200, Height: 700, X: 30, Y: 40, Maximized: true},
			hasState:       true,
			wantWidth:      1200,
			wantHeight:     700,
			wantPosition:   application.WindowXY,
			wantX:          30,
			wantY:          40,
			wantStartState: application.WindowStateMaximised,
			wantApplied:    true,
		},
		{
			name:           "off-screen position restores size only",
			state:          settings.WindowState{Width: 1200, Height: 700, X: 5000, Y: 4000},
			hasState:       true,
			wantWidth:      1200,
			wantHeight:     700,
			wantPosition:   application.WindowCentered,
			wantStartState: application.WindowStateNormal,
			wantApplied:    true,
		},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			width, height, position, x, y, startState, _, applied := mainWindowGeometryOptions(1500, 800, tc.state, tc.hasState, screens)
			if width != tc.wantWidth || height != tc.wantHeight {
				t.Fatalf("size = %dx%d, want %dx%d", width, height, tc.wantWidth, tc.wantHeight)
			}
			if position != tc.wantPosition || x != tc.wantX || y != tc.wantY {
				t.Fatalf("position = %v,%d,%d, want %v,%d,%d", position, x, y, tc.wantPosition, tc.wantX, tc.wantY)
			}
			if startState != tc.wantStartState {
				t.Fatalf("start state = %v, want %v", startState, tc.wantStartState)
			}
			if applied != tc.wantApplied {
				t.Fatalf("applied = %v, want %v", applied, tc.wantApplied)
			}
		})
	}
}

type geometryWindowMock struct {
	calls []string
	hook  func(*application.WindowEvent)
}

func (m *geometryWindowMock) SetSize(_, _ int) application.Window {
	m.calls = append(m.calls, "SetSize")
	return nil
}

func (m *geometryWindowMock) SetPosition(_, _ int) {
	m.calls = append(m.calls, "SetPosition")
}

func (m *geometryWindowMock) Maximise() application.Window {
	m.calls = append(m.calls, "Maximise")
	return nil
}

func (m *geometryWindowMock) RegisterHook(eventType events.WindowEventType, callback func(*application.WindowEvent)) func() {
	if eventType == events.Common.WindowShow {
		m.hook = callback
	}
	return func() {}
}

func TestRestoreWindowStateDefersGeometryUntilWindowShow(t *testing.T) {
	dir := t.TempDir()
	settings.SaveWindowState(dir, settings.WindowState{Width: 1200, Height: 700, X: 30, Y: 40, Maximized: true})
	s := &shellState{storageDir: dir}
	win := &geometryWindowMock{}

	s.restoreWindowState(win)
	if len(win.calls) != 0 {
		t.Fatalf("geometry was applied before WindowShow: %v", win.calls)
	}
	if win.hook == nil {
		t.Fatal("WindowShow hook was not registered")
	}

	win.hook(&application.WindowEvent{})
	want := []string{"SetSize", "SetPosition", "Maximise"}
	if len(win.calls) != len(want) {
		t.Fatalf("calls after WindowShow = %v, want %v", win.calls, want)
	}
	for i := range want {
		if win.calls[i] != want[i] {
			t.Fatalf("calls after WindowShow = %v, want %v", win.calls, want)
		}
	}
}
