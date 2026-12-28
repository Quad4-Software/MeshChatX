package main

import (
	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/settings"
)

func (s *shellState) uiTheme() (pref, effective string) {
	pref = settings.LoadUiThemePreference(s.storageDir)
	effective = settings.ResolveEffectiveUiTheme(pref, s.app != nil && s.app.Env.IsDarkMode())
	return pref, effective
}

func themeColour(theme string) application.RGBA {
	if theme == "dark" {
		return application.NewRGBA(24, 24, 27, 255)
	}
	return application.NewRGBA(245, 245, 245, 255)
}

func (s *shellState) getUiTheme() (pref, effective string) {
	return s.uiTheme()
}

func (s *shellState) setUiTheme(pref string) (saved, effective string) {
	saved = settings.SaveUiThemePreference(s.storageDir, pref)
	effective = settings.ResolveEffectiveUiTheme(saved, s.app != nil && s.app.Env.IsDarkMode())
	colour := themeColour(effective)
	for _, w := range s.allWindows() {
		w.SetBackgroundColour(colour)
	}
	return saved, effective
}

func (s *shellState) setContentProtection(enabled bool) {
	for _, w := range s.allWindows() {
		w.SetContentProtection(enabled)
	}
}

func (s *shellState) setUiThemeEffective(effective string) {
	colour := themeColour(effective)
	for _, w := range s.allWindows() {
		w.SetBackgroundColour(colour)
	}
}
