package backendproc

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"
)

type recordedEvent struct {
	channel string
	payload any
}

type testDeps struct {
	mu       sync.Mutex
	events   []recordedEvent
	logs     []string
	storage  string
	rns      string
	pageKind string
	quiting  bool
}

func (d *testDeps) Log(msg string) {
	d.mu.Lock()
	d.logs = append(d.logs, msg)
	d.mu.Unlock()
}

func (d *testDeps) eventChannels() []string {
	d.mu.Lock()
	defer d.mu.Unlock()
	out := make([]string, 0, len(d.events))
	for _, e := range d.events {
		out = append(out, e.channel)
	}
	return out
}

func (d *testDeps) hasEvent(channel string) bool {
	for _, ch := range d.eventChannels() {
		if ch == channel {
			return true
		}
	}
	return false
}

func newTestManager(t *testing.T) (*Manager, *testDeps) {
	t.Helper()
	dir := t.TempDir()
	d := &testDeps{storage: dir, rns: filepath.Join(dir, "rns"), pageKind: "app"}
	deps := Deps{
		Log:                d.Log,
		StorageDir:         func() string { return d.storage },
		ReticulumConfigDir: func() string { return d.rns },
		MainWindowPageKind: func() string { return d.pageKind },
		IsQuiting:          func() bool { return d.quiting },
		NotifyRenderer: func(channel string, payload any) {
			d.mu.Lock()
			d.events = append(d.events, recordedEvent{channel, payload})
			d.mu.Unlock()
		},
		ShowCrashPage: func(crash map[string]any) {
			d.mu.Lock()
			d.events = append(d.events, recordedEvent{"show-crash-page", crash})
			d.mu.Unlock()
		},
		SpoolStdoutToLog: false,
	}
	return NewManager(deps), d
}

func writeStubBackend(t *testing.T, dir, name, body string) string {
	t.Helper()
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	p := filepath.Join(dir, name)
	if err := os.WriteFile(p, []byte(body), 0o755); err != nil {
		t.Fatal(err)
	}
	return p
}

func waitFor(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(8 * time.Second)
	for time.Now().Before(deadline) {
		if cond() {
			return
		}
		time.Sleep(20 * time.Millisecond)
	}
	t.Fatalf("timeout waiting for %s", what)
}

func TestBuildBackendArgs(t *testing.T) {
	m, _ := newTestManager(t)
	m.SetUserProvidedArguments([]string{"--verbose"})
	args := m.buildBackendArgs([]string{"--restore-db", "/tmp/x.zip"})
	if args[0] != "--headless" || args[1] != "--port" || args[2] != "9337" {
		t.Fatalf("base args: %v", args[:3])
	}
	joined := strings.Join(args, " ")
	for _, want := range []string{"--storage-dir", "--verbose", "--restore-db"} {
		if !strings.Contains(joined, want) {
			t.Errorf("missing %s in %v", want, args)
		}
	}
	// user-provided dirs are not duplicated
	m2, _ := newTestManager(t)
	m2.SetUserProvidedArguments([]string{"--storage-dir", "/custom", "--reticulum-config-dir", "/rns"})
	args2 := m2.buildBackendArgs(nil)
	count := 0
	for _, a := range args2 {
		if a == "--storage-dir" {
			count++
		}
	}
	if count != 1 {
		t.Fatalf("--storage-dir should appear once, got %v", args2)
	}
	if strings.Contains(strings.Join(args, " "), "--reticulum-config-dir") {
		t.Fatalf("default reticulum dir should not be passed explicitly: %v", args)
	}
	countRns := 0
	for _, a := range args2 {
		if a == "--reticulum-config-dir" {
			countRns++
		}
	}
	if countRns != 1 {
		t.Fatalf("user --reticulum-config-dir should appear once, got %v", args2)
	}
}

func TestBuildBackendArgsDataDirPassesDerivedReticulumDir(t *testing.T) {
	m, _ := newTestManager(t)
	m.SetUserProvidedArguments([]string{"--data-dir", "/portable"})
	args := m.buildBackendArgs(nil)
	joined := strings.Join(args, " ")
	if !strings.Contains(joined, "--reticulum-config-dir") {
		t.Fatalf("data-dir derived reticulum dir missing: %v", args)
	}
}

func TestBuildSpawnEnvMarksDesktopShellAndOverridesInheritedValues(t *testing.T) {
	t.Setenv("MESHCHATX_DESKTOP_SHELL", "0")
	t.Setenv("MESHCHAT_STORAGE_DIR", "/inherited-storage")
	m, d := newTestManager(t)

	envList := m.buildSpawnEnv()
	values := map[string]string{}
	counts := map[string]int{}
	for _, kv := range envList {
		key, value, ok := strings.Cut(kv, "=")
		if !ok {
			continue
		}
		values[key] = value
		counts[key]++
	}

	if got := values["MESHCHATX_DESKTOP_SHELL"]; got != "1" {
		t.Fatalf("MESHCHATX_DESKTOP_SHELL = %q, want 1", got)
	}
	if counts["MESHCHATX_DESKTOP_SHELL"] != 1 {
		t.Fatalf("desktop shell marker appears %d times", counts["MESHCHATX_DESKTOP_SHELL"])
	}
	if got := values["MESHCHAT_STORAGE_DIR"]; got != d.storage {
		t.Fatalf("MESHCHAT_STORAGE_DIR = %q, want %q", got, d.storage)
	}
	if counts["MESHCHAT_STORAGE_DIR"] != 1 {
		t.Fatalf("MESHCHAT_STORAGE_DIR appears %d times", counts["MESHCHAT_STORAGE_DIR"])
	}
	if got := values["MESHCHAT_LOG_DIR"]; got != filepath.Join(d.storage, "logs") {
		t.Fatalf("MESHCHAT_LOG_DIR = %q", got)
	}
	if _, ok := values["MESHCHAT_RETICULUM_CONFIG_DIR"]; ok {
		t.Fatal("default reticulum config dir should not be forced into backend env")
	}
}

func TestBuildSpawnEnvExplicitReticulumDir(t *testing.T) {
	t.Setenv("MESHCHAT_RETICULUM_CONFIG_DIR", "/explicit-rns")
	m, _ := newTestManager(t)
	envList := m.buildSpawnEnv()
	found := false
	for _, kv := range envList {
		if strings.HasPrefix(kv, "MESHCHAT_RETICULUM_CONFIG_DIR=") {
			found = true
		}
	}
	if !found {
		t.Fatal("explicit reticulum config env was not preserved")
	}
}

func TestBuildSpawnArgsAppContainer(t *testing.T) {
	m, _ := newTestManager(t)
	orig := appContainerEnabled
	defer func() { appContainerEnabled = orig }()

	appContainerEnabled = func() bool { return false }
	if got := m.buildSpawnArgs(nil); got[0] == "--meshchatx-run-module" {
		t.Fatal("unexpected appcontainer prefix")
	}
	appContainerEnabled = func() bool { return true }
	got := m.buildSpawnArgs(nil)
	if len(got) < 3 || got[0] != "--meshchatx-run-module" ||
		got[1] != "meshchatx.src.backend.appcontainer_launcher" {
		t.Fatalf("appcontainer prefix missing: %v", got)
	}
}

func TestIsHeadlessBackendArgs(t *testing.T) {
	cases := []struct {
		args string
		want bool
	}{
		{"/x/backend/ReticulumMeshChatX --headless --port 9337", true},
		{"ReticulumMeshChatX --headless", true},
		{"ReticulumMeshChatX\t--headless", true},
		{"/x/ReticulumMeshChatX --port 9337", false},
		{"/x/other --headless", false},
		{"", false},
		{"ReticulumMeshChatX --headlessish", false},
	}
	for _, tc := range cases {
		if got := isHeadlessBackendArgs(tc.args); got != tc.want {
			t.Errorf("%q: got %v want %v", tc.args, got, tc.want)
		}
	}
}

func TestPushLogLineCap(t *testing.T) {
	var buf []string
	for i := 0; i < LogLineCap+50; i++ {
		buf = pushLogLine(buf, "x")
	}
	if len(buf) != LogLineCap {
		t.Fatalf("cap: %d", len(buf))
	}
}

func TestSpawnAndExit(t *testing.T) {
	m, d := newTestManager(t)
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX", "#!/bin/sh\nsleep 30\n")
	res, err := m.SpawnBackend(exe, nil)
	if err != nil {
		t.Fatal(err)
	}
	if res["ok"] != true {
		t.Fatalf("spawn: %v", res)
	}
	pid, _ := res["pid"].(int)
	if pid <= 0 {
		t.Fatalf("pid: %v", res)
	}
	state := m.GetRuntimeState()
	if !state.Started || !state.Running || state.Pid == nil || *state.Pid != pid {
		t.Fatalf("runtime state: %+v", state)
	}

	// already-running guard
	res2, err2 := m.SpawnBackend(exe, nil)
	if err2 != nil || res2["alreadyRunning"] != true {
		t.Fatalf("second spawn: %v %v", res2, err2)
	}

	// kill child -> exit handling -> backend-process-exited event
	m.KillChild(syscall.SIGTERM)
	waitFor(t, "child exit", func() bool { return !m.IsRunning() })
	waitFor(t, "backend-process-exited event", func() bool {
		return d.hasEvent("backend-process-exited")
	})
}

func TestSpawnFailure(t *testing.T) {
	m, _ := newTestManager(t)
	if _, err := m.SpawnBackend("", nil); err == nil {
		t.Fatal("empty exe should fail")
	}
	if _, err := m.SpawnBackend(filepath.Join(t.TempDir(), "nope"), nil); err == nil {
		t.Fatal("missing exe should fail")
	}
}

func TestCrashReportPersistedOnExit(t *testing.T) {
	m, d := newTestManager(t)
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX",
		"#!/bin/sh\necho out-line\necho err-line >&2\nexit 3\n")
	if _, err := m.SpawnBackend(exe, nil); err != nil {
		t.Fatal(err)
	}
	waitFor(t, "crash recorded", func() bool { return m.GetLastCrash() != nil })

	crash := m.GetLastCrash()
	if crash["signal"] != "" {
		t.Fatalf("expected exit code not signal: %v", crash)
	}
	if _, err := os.Stat(filepath.Join(d.storage, "logs", "last-backend-crash.json")); err != nil {
		t.Fatalf("crash report not persisted: %v", err)
	}
	logs := m.GetJoinedLogs()
	if !strings.Contains(logs["stdout"], "out-line") || !strings.Contains(logs["stderr"], "err-line") {
		t.Fatalf("logs: %+v", logs)
	}
	m.MarkBackendHealthy()
	if m.GetLastCrash() != nil {
		t.Fatal("crash not cleared")
	}
	if _, err := os.Stat(filepath.Join(d.storage, "logs", "last-backend-crash.json")); !os.IsNotExist(err) {
		t.Fatal("crash report file not removed")
	}
}

func TestSpawnBackendConcurrentSingleProcess(t *testing.T) {
	m, _ := newTestManager(t)
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX", "#!/bin/sh\nsleep 30\n")
	var wg sync.WaitGroup
	results := make([]map[string]any, 2)
	errs := make([]error, 2)
	for i := 0; i < 2; i++ {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			results[i], errs[i] = m.SpawnBackend(exe, nil)
		}(i)
	}
	wg.Wait()
	spawned, already := 0, 0
	for i := range results {
		if errs[i] != nil {
			t.Fatalf("spawn %d: %v", i, errs[i])
		}
		if results[i]["alreadyRunning"] == true {
			already++
		} else if results[i]["ok"] == true && results[i]["pid"] != nil {
			spawned++
		}
	}
	if spawned != 1 || already != 1 {
		t.Fatalf("expected one spawn + one alreadyRunning, got %+v", results)
	}
	m.KillChild(syscall.SIGKILL)
	waitFor(t, "child exit", func() bool { return !m.IsRunning() })
}

func TestMaintenanceTaskTimeout(t *testing.T) {
	orig := maintenanceTaskTimeout
	maintenanceTaskTimeout = 300 * time.Millisecond
	defer func() { maintenanceTaskTimeout = orig }()

	m, _ := newTestManager(t)
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX", "#!/bin/sh\nsleep 60\n")
	m.ResolveExecutablePath(func() string { return exe })
	start := time.Now()
	res := m.RunMaintenanceTask(nil)
	if res["ok"] != false {
		t.Fatalf("hung task should fail: %v", res)
	}
	if !strings.Contains(fmt.Sprint(res["error"]), "timed out") {
		t.Fatalf("expected timeout error: %v", res["error"])
	}
	if elapsed := time.Since(start); elapsed > 20*time.Second {
		t.Fatalf("kill escalation took too long: %v", elapsed)
	}
	// Manager must be usable again after the kill.
	m.mu.Lock()
	stillRunning := m.isMaintenanceRunningLocked()
	m.mu.Unlock()
	if stillRunning {
		t.Fatal("maintenance still marked running after timeout")
	}
}

func TestMaintenanceTask(t *testing.T) {
	m, _ := newTestManager(t)
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX",
		"#!/bin/sh\necho maint-out\nexit 0\n")
	m.ResolveExecutablePath(func() string { return exe })
	res := m.RunMaintenanceTask([]string{"--restore-db", "/tmp/b.zip"})
	if res["ok"] != true {
		t.Fatalf("maintenance: %v", res)
	}
	if !strings.Contains(res["stdout"].(string), "maint-out") {
		t.Fatalf("stdout: %v", res["stdout"])
	}
}

func TestMaintenanceTaskFailure(t *testing.T) {
	m, _ := newTestManager(t)
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX", "#!/bin/sh\nexit 7\n")
	m.ResolveExecutablePath(func() string { return exe })
	res := m.RunMaintenanceTask(nil)
	if res["ok"] != false || res["exitCode"] != 7 {
		t.Fatalf("maintenance failure: %v", res)
	}
}

func TestRestartBackend(t *testing.T) {
	m, _ := newTestManager(t)
	if res := m.RestartBackend(nil); res["ok"] != false {
		t.Fatalf("restart without exe: %v", res)
	}
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX", "#!/bin/sh\nsleep 30\n")
	m.ResolveExecutablePath(func() string { return exe })
	res := m.RestartBackend(nil)
	if res["ok"] != true {
		t.Fatalf("restart: %v", res)
	}
	if !m.IsRunning() {
		t.Fatal("backend not running after restart")
	}
	if res := m.RestartBackend(nil); res["ok"] != false {
		t.Fatalf("restart while running: %v", res)
	}
	m.KillChild(syscall.SIGKILL)
	waitFor(t, "child exit after kill", func() bool { return !m.IsRunning() })
}

func TestKillOrphanBackendProcesses(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("unix-only test")
	}
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX", "#!/bin/sh\nsleep 60\n")
	// Spawn a process whose cmdline matches the headless-backend pattern.
	cmd := exec.Command(exe, "--headless")
	if err := cmd.Start(); err != nil {
		t.Skipf("cannot spawn marker process: %v", err)
	}
	markerPid := cmd.Process.Pid
	defer func() {
		_ = cmd.Process.Kill()
		_ = cmd.Wait()
	}()
	otherExe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX", "#!/bin/sh\nsleep 60\n")
	other := exec.Command(otherExe, "--headless")
	if err := other.Start(); err != nil {
		t.Skipf("cannot spawn other-install process: %v", err)
	}
	otherPid := other.Process.Pid
	defer func() {
		_ = other.Process.Kill()
		_ = other.Wait()
	}()
	time.Sleep(100 * time.Millisecond)

	// self pid must be excluded
	selfPid := os.Getpid()
	pids := listUnixBackendPids(map[int]bool{selfPid: true}, exe)
	found := false
	for _, p := range pids {
		if p == markerPid {
			found = true
		}
		if p == otherPid {
			t.Fatalf("other install's pid %d must not be reaped", otherPid)
		}
	}
	if !found {
		t.Fatalf("marker pid %d not found in %v", markerPid, pids)
	}

	removed, err := KillOrphanBackendProcesses(nil, exe)
	if err != nil {
		t.Fatal(err)
	}
	if removed < 1 {
		t.Fatal("no orphans removed")
	}
	// The killed bash becomes a zombie until reaped; Wait() collects it.
	waitDone := make(chan struct{})
	go func() { _ = cmd.Wait(); close(waitDone) }()
	select {
	case <-waitDone:
	case <-time.After(3 * time.Second):
		t.Fatal("marker process did not exit after orphan sweep")
	}
	if cmd.ProcessState == nil || cmd.ProcessState.Success() {
		t.Fatalf("marker should have been killed: %v", cmd.ProcessState)
	}
}

func TestCappedWriterKeepsTail(t *testing.T) {
	w := &cappedWriter{max: 8}
	if _, err := w.Write([]byte("12345678")); err != nil {
		t.Fatal(err)
	}
	if _, err := w.Write([]byte("ab")); err != nil {
		t.Fatal(err)
	}
	if got := w.String(); got != "345678ab" {
		t.Fatalf("tail: %q", got)
	}
}

func TestNotifyStartupFailureUsesInt64CrashAt(t *testing.T) {
	m, d := newTestManager(t)
	m.mu.Lock()
	m.lastCrash = map[string]any{
		"code": nil, "signal": "", "stdout": "o", "stderr": "e",
		"at": int64(1234), "platform": "linux", "pid": nil,
	}
	m.mu.Unlock()
	m.notifyStartupFailure(nil, "")
	d.mu.Lock()
	defer d.mu.Unlock()
	for _, e := range d.events {
		if e.channel == "backend-startup-failed" {
			payload, _ := e.payload.(map[string]any)
			if payload["at"] != int64(1234) {
				t.Fatalf("crash at: %v (%T)", payload["at"], payload["at"])
			}
			return
		}
	}
	t.Fatal("backend-startup-failed event not emitted")
}

func TestMaintenanceTaskOutputCapped(t *testing.T) {
	m, _ := newTestManager(t)
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX",
		"#!/bin/sh\nyes | head -c 700000\nexit 0\n")
	m.ResolveExecutablePath(func() string { return exe })
	res := m.RunMaintenanceTask(nil)
	if res["ok"] != true {
		t.Fatalf("maintenance: %v", res)
	}
	if len(res["stdout"].(string)) > maintenanceOutputCap {
		t.Fatalf("stdout not capped: %d", len(res["stdout"].(string)))
	}
}

func TestChildDoneChannelCapturedAtSpawnCloses(t *testing.T) {
	m, _ := newTestManager(t)
	exe := writeStubBackend(t, t.TempDir(), "ReticulumMeshChatX", "#!/bin/sh\nsleep 30\n")
	if _, err := m.SpawnBackend(exe, nil); err != nil {
		t.Fatal(err)
	}
	m.mu.Lock()
	done := m.childDone
	m.mu.Unlock()
	if done == nil {
		t.Fatal("childDone not set at spawn")
	}
	m.KillChild(syscall.SIGKILL)
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("captured childDone channel never closed")
	}
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.childDone != done {
		t.Fatal("childDone was replaced after spawn")
	}
}
