package main

import (
	"time"

	"github.com/wailsapp/wails/v3/pkg/application"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/paths"
)

func (s *shellState) handleProtocolURL(raw string) {
	// ApplicationLaunchedWithUrl delivers whatever URL the OS hands us; only
	// the registered deep-link schemes may reach the app page.
	if raw == "" || !paths.IsProtocolURL(raw) {
		return
	}
	if s.plink.Offer(raw) {
		go s.flushProtocolLinkWhenReady()
	}
}

func (s *shellState) onSecondInstance(data application.SecondInstanceData) {
	s.showMainWindow()
	if u := paths.FindProtocolUrlArg(data.Args); u != "" {
		s.handleProtocolURL(u)
	}
}

func (s *shellState) flushProtocolLinkWhenReady() {
	s.plink.Flush(500*time.Millisecond, 240)
}
