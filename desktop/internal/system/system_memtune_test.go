package system

import (
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

func TestBackendMemoryEnvDefaults(t *testing.T) {
	if runtime.GOOS == "windows" {
		// glibc vars are still set (harmless); no OS gate in BackendMemoryEnv.
	}
	env := BackendMemoryEnv([]string{"PATH=/bin"})
	if env["MALLOC_ARENA_MAX"] != "2" || env["MALLOC_TRIM_THRESHOLD_"] != "131072" {
		t.Fatalf("defaults missing: %v", env)
	}
}

func TestBackendMemoryEnvUserWins(t *testing.T) {
	env := BackendMemoryEnv([]string{"MALLOC_ARENA_MAX=8", "OTHER=1"})
	if _, ok := env["MALLOC_ARENA_MAX"]; ok {
		t.Fatal("user-set MALLOC_ARENA_MAX was overridden")
	}
	if env["MALLOC_TRIM_THRESHOLD_"] != "131072" {
		t.Fatalf("unset var not defaulted: %v", env)
	}
}

func TestBackendMemoryEnvOptOut(t *testing.T) {
	t.Setenv("MESHCHATX_NO_MEM_TUNING", "1")
	if env := BackendMemoryEnv([]string{}); env != nil {
		t.Fatalf("opt-out still returned env: %v", env)
	}
}

func TestApplyMemoryTuningEnv(t *testing.T) {
	if runtime.GOOS != "linux" {
		t.Skip("linux-only")
	}
	t.Setenv("MESHCHATX_NO_MEM_TUNING", "")
	t.Setenv("GSK_RENDERER", "")
	t.Setenv("WEBKIT_DISABLE_COMPOSITING_MODE", "")
	t.Setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "")
	old := hasRenderNode
	defer func() { hasRenderNode = old }()

	hasRenderNode = func() bool { return false }
	ApplyMemoryTuningEnv(nil)
	if os.Getenv("GSK_RENDERER") != "cairo" {
		t.Fatalf("software GL: GSK_RENDERER=%q", os.Getenv("GSK_RENDERER"))
	}
	if os.Getenv("WEBKIT_DISABLE_COMPOSITING_MODE") != "1" ||
		os.Getenv("WEBKIT_DISABLE_DMABUF_RENDERER") != "1" {
		t.Fatalf("software GL: webkit disables not set: %q %q",
			os.Getenv("WEBKIT_DISABLE_COMPOSITING_MODE"),
			os.Getenv("WEBKIT_DISABLE_DMABUF_RENDERER"))
	}

	// GPU present -> no override.
	t.Setenv("GSK_RENDERER", "")
	t.Setenv("WEBKIT_DISABLE_COMPOSITING_MODE", "")
	t.Setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "")
	hasRenderNode = func() bool { return true }
	ApplyMemoryTuningEnv(nil)
	if os.Getenv("GSK_RENDERER") != "" ||
		os.Getenv("WEBKIT_DISABLE_COMPOSITING_MODE") != "" ||
		os.Getenv("WEBKIT_DISABLE_DMABUF_RENDERER") != "" {
		t.Fatalf("GPU system: env touched: %q %q %q",
			os.Getenv("GSK_RENDERER"),
			os.Getenv("WEBKIT_DISABLE_COMPOSITING_MODE"),
			os.Getenv("WEBKIT_DISABLE_DMABUF_RENDERER"))
	}

	// User-set values win, including "0"; unset vars still defaulted.
	t.Setenv("GSK_RENDERER", "gl")
	t.Setenv("WEBKIT_DISABLE_COMPOSITING_MODE", "0")
	t.Setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "")
	hasRenderNode = func() bool { return false }
	ApplyMemoryTuningEnv(nil)
	if os.Getenv("GSK_RENDERER") != "gl" ||
		os.Getenv("WEBKIT_DISABLE_COMPOSITING_MODE") != "0" ||
		os.Getenv("WEBKIT_DISABLE_DMABUF_RENDERER") != "1" {
		t.Fatalf("user values not preserved per var: %q %q %q",
			os.Getenv("GSK_RENDERER"),
			os.Getenv("WEBKIT_DISABLE_COMPOSITING_MODE"),
			os.Getenv("WEBKIT_DISABLE_DMABUF_RENDERER"))
	}

	// Opt-out.
	t.Setenv("MESHCHATX_NO_MEM_TUNING", "1")
	t.Setenv("GSK_RENDERER", "")
	t.Setenv("WEBKIT_DISABLE_COMPOSITING_MODE", "")
	t.Setenv("WEBKIT_DISABLE_DMABUF_RENDERER", "")
	hasRenderNode = func() bool { return false }
	ApplyMemoryTuningEnv(nil)
	if os.Getenv("GSK_RENDERER") != "" ||
		os.Getenv("WEBKIT_DISABLE_COMPOSITING_MODE") != "" ||
		os.Getenv("WEBKIT_DISABLE_DMABUF_RENDERER") != "" {
		t.Fatalf("opt-out: env touched: %q %q %q",
			os.Getenv("GSK_RENDERER"),
			os.Getenv("WEBKIT_DISABLE_COMPOSITING_MODE"),
			os.Getenv("WEBKIT_DISABLE_DMABUF_RENDERER"))
	}
}

func TestAcceleratedGPU(t *testing.T) {
	virgl := uint64(1)
	edidOnly := uint64(2)
	if acceleratedGPU(nil) {
		t.Fatal("no render node should not count as a GPU")
	}
	if !acceleratedGPU([]renderDevice{{driver: "i915"}}) {
		t.Fatal("i915 should count as a GPU")
	}
	if !acceleratedGPU([]renderDevice{{driver: ""}}) {
		t.Fatal("unreadable driver should stay on the GPU path")
	}
	if acceleratedGPU([]renderDevice{{driver: "bochs-drm"}, {driver: "qxl"}}) {
		t.Fatal("framebuffer VM devices should not count as a GPU")
	}
	if acceleratedGPU([]renderDevice{{driver: "virtio-gpu", virtioFeatures: &edidOnly}}) {
		t.Fatal("virtio without 3D should not count as a GPU")
	}
	if !acceleratedGPU([]renderDevice{{driver: "virtio_gpu", virtioFeatures: &virgl}}) {
		t.Fatal("virtio 3D should count as a GPU")
	}
	if !acceleratedGPU([]renderDevice{{driver: "virtio-gpu"}}) {
		t.Fatal("virtio with unreadable features should stay on the GPU path")
	}
	if !acceleratedGPU([]renderDevice{{driver: "bochs-drm"}, {driver: "amdgpu"}}) {
		t.Fatal("a real GPU beside a framebuffer device should win")
	}
}

func TestParseVirtioFeatures(t *testing.T) {
	value, ok := parseVirtioFeatures("0x0000000000000001\n")
	if !ok || value != 1 {
		t.Fatalf("virgl mask: %d %v", value, ok)
	}
	value, ok = parseVirtioFeatures("0x0000000000000002")
	if !ok || value != 2 {
		t.Fatalf("edid mask: %d %v", value, ok)
	}
	if _, ok := parseVirtioFeatures("nope"); ok {
		t.Fatal("non-hex features parsed")
	}
}

func TestClassifyRenderNodes(t *testing.T) {
	root := t.TempDir()
	bochs := filepath.Join(root, "renderD128", "device")
	if err := os.MkdirAll(filepath.Join(root, "drivers"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(bochs, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(root, "drivers", "bochs-drm"), filepath.Join(bochs, "driver")); err != nil {
		t.Fatal(err)
	}
	virtio := filepath.Join(root, "renderD129", "device", "virtio0")
	if err := os.MkdirAll(virtio, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(root, "drivers", "virtio-gpu"), filepath.Join(root, "renderD129", "device", "driver")); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(virtio, "features"), []byte("0x0000000000000002\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	devices := classifyRenderNodes([]string{"renderD128", "renderD129"}, root)
	if acceleratedGPU(devices) {
		t.Fatalf("bochs plus virtio without 3D classified as a GPU: %+v", devices)
	}
	if err := os.WriteFile(filepath.Join(virtio, "features"), []byte("0x0000000000000001\n"), 0o644); err != nil {
		t.Fatal(err)
	}
	devices = classifyRenderNodes([]string{"renderD128", "renderD129"}, root)
	if !acceleratedGPU(devices) {
		t.Fatalf("virtio 3D not classified as a GPU: %+v", devices)
	}
}
