package main

import (
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strings"
	"syscall"
	"time"

	"github.com/Quad4-Software/MeshChatX/desktop/internal/logger"
	"github.com/Quad4-Software/MeshChatX/desktop/internal/paths"
)

func (s *shellState) backendUserArgs() []string {
	args := append([]string(nil), s.userArgs...)
	// Loopback backend without user certs runs plain HTTP; the shell then
	// talks to http://127.0.0.1:9337 directly (TLS bridge only when needed).
	if s.backendStaysHTTP() && !paths.HasArgvFlag(args, "--no-https") {
		args = append(args, "--no-https")
	}
	return args
}

func (s *shellState) backendHostIsLoopback() bool {
	host := strings.TrimSpace(os.Getenv("MESHCHAT_HOST"))
	if host == "" {
		if h := paths.ParseArgvFlag(s.userArgs, "--host"); h != "" {
			host = h
		}
	}
	if host == "" {
		return true
	}
	host = strings.Trim(host, "[]")
	if i := strings.LastIndex(host, ":"); i >= 0 && !strings.Contains(host[i+1:], "]") {
		// strip port unless IPv6 literal
		if strings.Count(host, ":") == 1 {
			host = host[:i]
		}
	}
	return host == "127.0.0.1" || host == "localhost" || host == "::1"
}

func (s *shellState) backendStaysHTTP() bool {
	return s.backendHostIsLoopback() &&
		!paths.HasArgvFlag(s.userArgs, "--ssl-cert") &&
		!paths.HasArgvFlag(s.userArgs, "--ssl-key") &&
		!paths.HasArgvFlag(s.userArgs, "--https")
}

func (s *shellState) startBackendAndNavigate(backendExe string, checked []string, sysLog *logger.Logger) {
	if backendExe == "" {
		sysLog.Write("Backend executable not found; checked: " + strings.Join(checked, ", "))
		s.showStartupFailure("Backend executable not found", strings.Join(checked, "\n"))
		return
	}
	go func() {
		_, err := s.backend.SpawnBackend(backendExe, s.integrity)
		if err != nil {
			sysLog.Write("Backend spawn failed: " + err.Error())
			s.showStartupFailure("Backend failed to start", err.Error())
		}
	}()
}

func (s *shellState) showStartupFailure(title, detail string) {
	// Navigate the loading page into its failure state via crash page.
	s.showCrashPage(map[string]any{
		"code":    nil,
		"signal":  "",
		"stdout":  "",
		"stderr":  detail,
		"startup": true,
		"title":   title,
	})
}

func (s *shellState) shutdownBackend(sysLog *logger.Logger) {
	s.setQuitting()
	s.showShutdownPage()
	if s.powerBlocker != nil {
		s.powerBlocker.Stop()
	}
	if s.serialMgr != nil {
		s.serialMgr.CloseAll()
	}
	if s.backend == nil {
		return
	}
	if cmd := s.backend.ChildProcess(); cmd != nil && cmd.Process != nil {
		s.backend.KillChild(syscall.SIGTERM)
		done := make(chan struct{})
		go func() {
			_ = cmd.Wait()
			close(done)
		}()
		select {
		case <-done:
		case <-time.After(5 * time.Second):
			s.backend.KillChild(syscall.SIGKILL)
		}
	}
	if appServer != nil {
		appServer.Stop()
	}
	sysLog.Write("MeshChatX desktop shell exiting")
	sysLog.Close()
}

func (s *shellState) relaunch(extraArgs ...string) {
	s.setQuitting()
	exe, err := os.Executable()
	if err != nil {
		return
	}
	if appimage := strings.TrimSpace(os.Getenv("APPIMAGE")); appimage != "" {
		exe = appimage
	}
	args := append(append([]string(nil), s.userArgs...), extraArgs...)
	cmd := exec.Command(exe, args...)
	cmd.Dir, _ = os.Getwd()
	cmd.Stdout = nil
	cmd.Stderr = nil
	cmd.Stdin = nil
	if err := cmd.Start(); err != nil {
		return
	}
	// Detach so the child survives this process.
	if runtime.GOOS != "windows" {
		_ = cmd.Process.Release()
	}
	s.shutdownBackend(s.sysLog)
	if s.app != nil {
		s.app.Quit()
	}
}

func (s *shellState) applyUpdateAndExit() {
	// update-apply already persisted; relaunch picks up the new backend.
	s.relaunch()
}

func runHeadless(s *shellState, backendExe string, checked []string, sysLog *logger.Logger) {
	if backendExe == "" {
		fmt.Fprintln(os.Stderr, "backend executable not found; checked:")
		for _, c := range checked {
			fmt.Fprintln(os.Stderr, "  "+c)
		}
		os.Exit(1)
	}
	if _, err := s.backend.SpawnBackend(backendExe, s.integrity); err != nil {
		fmt.Fprintln(os.Stderr, "backend spawn failed:", err)
		os.Exit(1)
	}
	sysLog.Write("headless backend running")
	sigCh := make(chan os.Signal, 2)
	signal.Notify(sigCh, syscall.SIGINT, syscall.SIGTERM)
	<-sigCh
	s.shutdownBackend(sysLog)
}
