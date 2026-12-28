package main

import (
	"encoding/base64"
	"fmt"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/crashreport"
)

func (s *shellState) showCrashPage(crash map[string]any) {
	if s.mainWindow == nil || s.app == nil {
		return
	}
	_, effective := s.uiTheme()
	logPath := crashreport.GetBackendLogPath(s.storageDir)
	crashPath := crashreport.GetCrashReportPath(s.storageDir)

	str := func(key string) string {
		if v, ok := crash[key].(string); ok {
			return v
		}
		return ""
	}
	code := ""
	switch v := crash["code"].(type) {
	case float64:
		code = fmt.Sprintf("%d", int(v))
	case int:
		code = fmt.Sprintf("%d", v)
	case string:
		code = v
	}
	if code == "" {
		code = str("signal")
	}
	enc := func(v string) string { return base64.StdEncoding.EncodeToString([]byte(v)) }
	tail := func(v string, n int) string {
		if len(v) > n {
			return v[len(v)-n:]
		}
		return v
	}

	q := "?theme=" + effective +
		"&code=" + urlQueryEscape(code) +
		"&logPath=" + urlQueryEscape(logPath) +
		"&crashReportPath=" + urlQueryEscape(crashPath) +
		"&stdout=" + urlQueryEscape(enc(tail(str("stdout"), 2048))) +
		"&stderr=" + urlQueryEscape(enc(tail(str("stderr"), 2048)))
	crashURL := "/__shell/crash.html" + q
	if appServer != nil {
		crashURL = appServer.Origin() + crashURL
	}
	s.navMu.Lock()
	s.mainWindow.SetURL(crashURL)
	s.setPageKind("crash")
	s.navMu.Unlock()
}
