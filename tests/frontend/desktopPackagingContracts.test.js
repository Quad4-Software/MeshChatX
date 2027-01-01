// SPDX-License-Identifier: 0BSD
// Contract tests for the Wails desktop packaging tree (desktop/build).
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import os from "node:os";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DESKTOP = path.join(ROOT, "desktop");
const read = (p) => fs.readFileSync(path.join(DESKTOP, p), "utf8");

describe("desktop packaging contracts", () => {
    it("build/config.yml identifies the app and info", () => {
        const y = read("build/config.yml");
        expect(y).toContain("Reticulum MeshChatX");
        expect(y).toContain("com.meshchatx.app");
    });

    it("linux nfpm packages the binary, icon, desktop file and backend", () => {
        const nfpm = read("build/linux/nfpm/nfpm.yaml");
        expect(nfpm).toContain("./bin/meshchatx-desktop");
        expect(nfpm).toContain("./bin/backend");
        expect(nfpm).toContain("libgtk-4-1");
        expect(nfpm).toContain("libwebkitgtk-6.0-4");
        const task = read("build/linux/Taskfile.yml");
        expect(task).toContain("create:appimage");
        expect(task).toContain("create:deb");
        expect(task).toContain("create:zip");
        expect(task).toContain("x-scheme-handler/lxmf");
        expect(task).toContain("x-scheme-handler/rns");
    });

    it("linux nfpm ships the backend tree in both deb and rpm", () => {
        // nfpm silently drops contents entries whose `packager` value does not
        // match the format being built, so the backend must use `type: tree`.
        const nfpm = read("build/linux/nfpm/nfpm.yaml");
        const backendEntry = nfpm.slice(nfpm.indexOf("./bin/backend"));
        expect(backendEntry).toMatch(/type:\s*"?tree"?/);
        expect(nfpm).not.toContain('packager: "tree"');
        expect(nfpm).not.toContain("packager: tree");
    });

    it("linux build uses the purego backend so deb and rpm run on older GTK", () => {
        // cgo wails builds hard-link GTK symbols like gdk_monitor_get_scale
        // (GTK 4.14+) into DT_NEEDED and fail to start on Ubuntu 22.04's
        // GTK 4.6. purego resolves GTK through dlopen at runtime instead.
        // linkmode=external keeps the binary a conventional ELF: internally
        // linked Go binaries are corrupted by the patchelf rpath rewrite
        // linuxdeploy performs during the AppImage build.
        const task = read("build/linux/Taskfile.yml");
        const buildIdx = task.indexOf("  build:");
        const buildBlock = task.slice(buildIdx, task.indexOf("  package:", buildIdx));
        expect(buildBlock).toContain("-tags production,purego");
        expect(buildBlock).toContain("-tags purego");
        expect(buildBlock).toContain("-linkmode=external");
        expect(buildBlock).not.toContain("CGO_ENABLED: 0");
    });

    it("appimage build bundles the purego runtime libraries explicitly", () => {
        // purego binaries have no DT_NEEDED entries for the GTK stack,
        // so linuxdeploy cannot discover them. build.sh must pass each one
        // with --library or the AppImage ships without its whole UI stack.
        const build = fs.readFileSync(path.join(DESKTOP, "build/linux/appimage/build.sh"), "utf8");
        for (const soname of [
            "libgtk-4.so.1",
            "libwebkitgtk-6.0.so.4",
            "libjavascriptcoregtk-6.0.so.1",
            "libsoup-3.0.so.0",
        ]) {
            expect(build).toContain(soname);
        }
        expect(build).toContain("--library");
        expect(build).toContain("pkg-config --variable=libdir webkitgtk-6.0");
        expect(build).toContain("extra_libs");
    });

    it("linux rpm packaging requires the staged backend like deb", () => {
        const task = read("build/linux/Taskfile.yml");
        const rpmIdx = task.indexOf("create:rpm:");
        const debIdx = task.indexOf("create:deb:");
        expect(rpmIdx).toBeGreaterThan(-1);
        const rpmBlock = task.slice(rpmIdx, task.indexOf("create:zip:", rpmIdx));
        expect(rpmBlock).toContain("preconditions:");
        expect(rpmBlock).toContain("test -d {{.ROOT_DIR}}/bin/backend");
        // Taskfile deps run in parallel, so generate:deb/rpm must run in cmds
        // after build finishes copying bin/backend to avoid tar write-too-long races.
        expect(rpmBlock).toMatch(/cmds:\s*\n\s*- task: generate:rpm/);
        const debBlock = task.slice(debIdx, rpmIdx);
        expect(debBlock).toContain("test -d {{.ROOT_DIR}}/bin/backend");
        expect(debBlock).toMatch(/cmds:\s*\n\s*- task: generate:deb/);
    });

    it("linux dotdesktop generation cannot duplicate the MimeType line", () => {
        const task = read("build/linux/Taskfile.yml");
        const idx = task.indexOf("generate:dotdesktop:");
        const block = task.slice(idx, idx + 1500);
        // Repeated task runs must first drop existing MimeType lines, or each
        // run adds another copy to the desktop entry.
        expect(block).toContain("/^MimeType=/d");
    });

    it("backend build strips sibling bytecode artifacts on every platform", () => {
        // flatpak-builder zeroes the mtime header of any .pyc sitting next to
        // its .py source after the manifest is written, so the frozen backend
        // must never ship such pairs on any platform, not only on darwin.
        const buildBackend = fs.readFileSync(path.join(ROOT, "scripts/build-backend.js"), "utf8");
        const strip = buildBackend.indexOf("stripPythonBytecodeArtifacts(buildDir);");
        expect(strip).toBeGreaterThan(-1);
        const before = buildBackend.slice(Math.max(0, strip - 200), strip);
        expect(before).not.toContain("if (isDarwin)");
        const fn = buildBackend.slice(buildBackend.indexOf("function stripPythonBytecodeArtifacts"));
        expect(fn).toContain('ent.name === "__pycache__"');
        expect(fn).toContain("fs.existsSync(siblingPy)");
    });

    it("windows nsis registers lxmf/rns protocol handlers", () => {
        const nsi = read("build/windows/nsis/project.nsi");
        expect(nsi).toContain('WriteRegStr HKCR "lxmf"');
        expect(nsi).toContain('WriteRegStr HKCR "rns"');
        expect(nsi).toContain("bin\\backend");
    });

    it("windows nsis extracts the backend into $INSTDIR\\backend", () => {
        const nsi = read("build/windows/nsis/project.nsi");
        const setOut = nsi.indexOf('SetOutPath "$INSTDIR\\backend"');
        const file = nsi.indexOf('File /r "..\\..\\..\\bin\\backend\\*.*"');
        const restore = nsi.indexOf("SetOutPath $INSTDIR", file);
        expect(setOut).toBeGreaterThan(-1);
        expect(file).toBeGreaterThan(setOut);
        expect(restore).toBeGreaterThan(file);
        expect(nsi).toContain("Function CleanStrandedBackend");
    });

    it("macOS bundle declares URL schemes and backend resource dir", () => {
        const plist = read("build/darwin/Info.plist");
        expect(plist).toContain("<string>lxmf</string>");
        expect(plist).toContain("<string>rns</string>");
        expect(plist).toContain("com.meshchatx.app");
        const task = read("build/darwin/Taskfile.yml");
        expect(task).toContain("Contents/Resources/backend");
    });

    it("backend bundling lands beside the shell binary", () => {
        // paths.go must keep resolving <exeDir>/backend/ReticulumMeshChatX.
        const paths = fs.readFileSync(path.join(DESKTOP, "internal", "paths", "paths.go"), "utf8");
        expect(paths).toContain(`"backend"`);
        expect(paths).toContain("ReticulumMeshChatX");
    });

    it("appimage build ships a real AppRun, pinned tools and sane exclusions", () => {
        const dir = path.join(DESKTOP, "build/linux/appimage");
        const appRun = fs.readFileSync(path.join(dir, "AppRun"), "utf8");
        const build = fs.readFileSync(path.join(dir, "build.sh"), "utf8");
        const tools = fs.readFileSync(path.join(dir, "tools.tsv"), "utf8");
        const exclude = fs.readFileSync(path.join(dir, "excludelist.txt"), "utf8");

        // AppRun must exist, be executable, preserve $APPIMAGE and cd into
        // $APPDIR (patched WebKit helper paths are relative to it).
        expect(fs.statSync(path.join(dir, "AppRun")).mode & 0o111).toBeTruthy();
        expect(appRun).toContain("APPDIR");
        expect(appRun).toContain('cd "$APPDIR"');

        // The WebKit sandbox may only be disabled behind a guard: an
        // explicit MESHCHAT_WEBKIT_SANDBOX opt-out or a failed bwrap
        // probe, never unconditionally. Every dangerous export must be
        // indented inside a conditional block.
        expect(appRun).toContain("MESHCHAT_WEBKIT_SANDBOX");
        expect(appRun).toContain("bwrap");
        const dangerousExports = appRun
            .split("\n")
            .filter((line) => line.includes("WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1"));
        expect(dangerousExports.length).toBeGreaterThan(0);
        for (const line of dangerousExports) {
            expect(line).toMatch(/^\s+export\s/);
        }

        // Tools are pinned by sha256 in tools.tsv; build.sh verifies before use.
        expect(tools).toContain("linuxdeploy\tfile\thttps://github.com/linuxdeploy/");
        expect(tools).toContain("appimagetool\tfile\thttps://github.com/AppImage/");
        expect(tools).toMatch(/[0-9a-f]{64}/);
        expect(build).toContain("sha256sum");

        // Pins only stay valid when URLs are immutable: no moving release or branch.
        for (const line of tools.split("\n").filter((l) => l && !l.startsWith("#"))) {
            const [name, , ...rest] = line.split("\t");
            const urls = rest.filter((c) => c.startsWith("http"));
            expect(urls.length, name).toBe(2);
            for (const url of urls) {
                expect(url, name).not.toMatch(/\/download\/continuous\/|\/master\/|\/main\//);
            }
        }
        expect(build).toContain("ALLOW_UNPINNED_TOOLS");

        // Heavy scratch must stay out of the shared /tmp tmpfs.
        expect(build).toContain("TMPDIR=");

        // Excludelist documents the no-glibc / no-GPU-driver policy.
        expect(exclude).toMatch(/libc\.so/);
        expect(exclude).toMatch(/libGL|libEGL/);

        // The generated .desktop entry registers both URL schemes.
        expect(build).toContain("x-scheme-handler/lxmf");
        expect(build).toContain("x-scheme-handler/rns");

        // WebKitGTK helper path patching is part of the pipeline.
        expect(fs.existsSync(path.join(dir, "patch-webkitgtk.py"))).toBe(true);
    });

    it("backend manifest-only mode regenerates a verifiable manifest", () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "meshchatx-manifest-"));
        fs.mkdirSync(path.join(tmp, "lib"), { recursive: true });
        fs.writeFileSync(path.join(tmp, "lib", "module.txt"), "module payload");
        fs.writeFileSync(path.join(tmp, ".gitkeep"), "");
        fs.writeFileSync(path.join(tmp, "backend-manifest.json"), '{"stale":true}');

        const generate = spawnSync("node", [path.join(ROOT, "scripts/build-backend.js"), "--manifest-only", tmp], {
            cwd: ROOT,
            encoding: "utf8",
        });
        expect(generate.status, generate.stderr).toBe(0);

        const manifest = JSON.parse(fs.readFileSync(path.join(tmp, "backend-manifest.json"), "utf8"));
        expect(manifest.files["lib/module.txt"]).toMatch(/^[0-9a-f]{64}$/);
        expect(manifest.files["backend-manifest.json"]).toBeUndefined();
        expect(manifest.files[".gitkeep"]).toBeUndefined();

        const verify = spawnSync("node", [path.join(ROOT, "scripts/ci/github-verify-backend-manifest.mjs"), tmp], {
            cwd: ROOT,
            encoding: "utf8",
        });
        expect(verify.status, verify.stderr).toBe(0);
        expect(verify.stdout).toContain("Backend manifest verified");
    });

    it("backend packaging strips static archives and refreshes the AppImage manifest", () => {
        const buildBackend = fs.readFileSync(path.join(ROOT, "scripts/build-backend.js"), "utf8");
        expect(buildBackend).toContain('ent.name.endsWith(".a")');
        expect(buildBackend).toContain('"--manifest-only"');
        expect(buildBackend.indexOf("stripFrozenPythonBloat(buildDir)")).toBeLessThan(
            buildBackend.indexOf("generateManifest(buildDir, manifestPath)")
        );

        const appimage = read("build/linux/appimage/build.sh");
        const prune = appimage.indexOf("prune_shadowed_backend_libs\n");
        const regenerate = appimage.indexOf(
            'node "$REPO_DIR/scripts/build-backend.js" --manifest-only "$backend_root"'
        );
        const verify = appimage.indexOf(
            'node "$REPO_DIR/scripts/ci/github-verify-backend-manifest.mjs" "$backend_root"'
        );
        expect(prune).toBeGreaterThan(-1);
        expect(regenerate).toBeGreaterThan(prune);
        expect(verify).toBeGreaterThan(regenerate);
    });

    it("linux GTK application id stays com.meshchatx.app across packaging", () => {
        // WebKit names the a11y bus "<app id>.Sandboxed.WebProcess-<uuid>"
        // and the flatpak portal refuses names outside the sandbox app id,
        // so the shell's GApplication id must equal the manifest app-id.
        const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "packaging/flatpak/manifest.json"), "utf8"));
        expect(manifest["app-id"]).toBe("com.meshchatx.app");

        // The WebKit sandbox stays enabled; the a11y fix is the correct id,
        // not WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS.
        expect(manifest["finish-args"]).toContain("--env=WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=0");
        expect(manifest["finish-args"].join(" ")).not.toContain("WEBKIT_DISABLE_SANDBOX_THIS_IS_DANGEROUS=1");
        expect(manifest["finish-args"]).toContain("--persist=.reticulum-meshchatx");
        expect(manifest["finish-args"]).toContain("--persist=.reticulum");
        expect(manifest["finish-args"]).not.toContain("--talk-name=org.freedesktop.Flatpak");

        // StartupWMClass in every shipped desktop file matches the id so
        // windows group with the launcher on Wayland and X11.
        const flatpakDesktop = fs.readFileSync(path.join(ROOT, "packaging/flatpak/com.meshchatx.app.desktop"), "utf8");
        const archDesktop = fs.readFileSync(path.join(ROOT, "packaging/arch/reticulum-meshchatx.desktop"), "utf8");
        for (const desktop of [flatpakDesktop, archDesktop]) {
            expect(desktop).toContain("StartupWMClass=com.meshchatx.app");
        }

        // main.go must pass the env-aware id to Wails, with FLATPAK_ID
        // winning inside a sandbox and the packaged id everywhere else.
        const mainGo = read("main.go");
        expect(mainGo).toContain("ApplicationID: linuxApplicationID()");
        expect(mainGo).toContain('os.Getenv("FLATPAK_ID")');
        expect(mainGo).toContain('defaultUniqueID = "com.meshchatx.app"');
    });

    it("no electron packaging remains in package.json", () => {
        const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
        const blob = JSON.stringify({
            scripts: pkg.scripts,
            devDependencies: pkg.devDependencies,
            dependencies: pkg.dependencies,
            build: pkg.build,
        });
        expect(blob).not.toMatch(
            /electron-builder|electron-builder-squirrel|@electron\/fuses|electron-prompt|"electron"/
        );
        expect(pkg.scripts["desktop:build"]).toBeTruthy();
        expect(pkg.scripts["dist:linux"]).toBeTruthy();
    });

    it("python packaging bakes release metadata and bundles the changelog", () => {
        // The v5.0.0 GitHub wheel and pyz files fell back to the `local`
        // channel because nothing ran bake_build_meta.js before packaging,
        // and /api/v1/app/changelog served the fallback text because the
        // changelog never made it into meshchatx/public.
        const ciAssets = fs.readFileSync(path.join(ROOT, "scripts/ci/github-build-linux-release-assets.sh"), "utf8");
        expect(ciAssets).toContain("node scripts/bake_build_meta.js");
        expect(ciAssets).toContain("cp -f CHANGELOG.md meshchatx/public/CHANGELOG.md");

        const pypi = fs.readFileSync(path.join(ROOT, ".github/workflows/pypi.yml"), "utf8");
        expect(pypi).toContain("node scripts/bake_build_meta.js");
        expect(pypi).toContain("cp -f CHANGELOG.md meshchatx/public/CHANGELOG.md");
        expect(pypi).toContain('"meshchatx/src/_build_meta_baked.py" not in names');
        expect(pypi).toContain('"meshchatx/public/CHANGELOG.md" not in names');
    });

    it("pyproject excludes backend data bytecode from wheels", () => {
        const pyproject = fs.readFileSync(path.join(ROOT, "pyproject.toml"), "utf8");
        expect(pyproject).toContain('"src/backend/data/**/__pycache__/*"');
        expect(pyproject).toContain('"src/backend/data/**/*.pyc"');
        expect(pyproject).toContain('"src/backend/data/**/*.pyo"');
    });
});
