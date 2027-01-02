import { readFileSync } from "fs";
import { join } from "path";
import { describe, it, expect } from "vitest";

function readSource(relativePath) {
    return readFileSync(join(process.cwd(), relativePath), "utf8");
}

describe("android audio packaging contracts", () => {
    it("build script pins LXST 0.6.2 and patches the Android wheel", () => {
        const script = readSource("scripts/build-android-wheels-local.sh");
        expect(script).toContain('LXST_VERSION="0.6.2"');
        expect(script).not.toContain('LXST_VERSION="0.6.1"');
        // Desktop binaries stripped from the Android wheel.
        expect(script).toContain("LXST/Codecs/libs/pyogg/libs/macos/");
        expect(script).toContain("LXST/Codecs/libs/pyogg/libs/win_amd64/");
        expect(script).toContain("LXST/filterlib.dll");
        expect(script).toContain("filterlib\\.cpython-");
        // Filters.py prefers the jniLibs copy and forces Chaquopy lazy extraction.
        expect(script).toContain("MESHCHAT_NATIVE_LIB_DIR");
        expect(script).toContain("liblxst_filterlib.so");
        expect(script).toContain("create_module(filterlib_spec)");
        // pyogg library loader gains the direct-soname fallback.
        expect(script).toContain("meshchatx-android-libfallback");
        expect(script).toContain("chaquopy");
        // Every patch must assert its needle matched.
        expect(script).toContain("LXST patch needle missing");
        // Dependency-aware recipe ordering.
        expect(script).toContain("ORDERED_RECIPES");
    });

    it("chaquopy audio recipes exist with soname normalization", () => {
        for (const [dir, pkg, soname] of [
            ["chaquopy-libogg-1.3.5", "chaquopy-libogg", "libogg.so"],
            ["chaquopy-libopus-1.5.2", "chaquopy-libopus", "libopus.so"],
            ["chaquopy-libopusfile-0.12", "chaquopy-libopusfile", "libopusfile.so"],
        ]) {
            const meta = readSource(`android/chaquopy-recipes/${dir}/meta.yaml`);
            expect(meta).toContain(`name: ${pkg}`);
            expect(meta).toContain("ftp.osuosl.org");
            const build = readSource(`android/chaquopy-recipes/${dir}/build.sh`);
            expect(build).toContain("--enable-shared --disable-static");
            expect(build).toContain(`patchelf --set-soname ${soname}`);
            expect(build).toContain(`$PREFIX/lib/${soname}`);
        }
        const opusfileMeta = readSource("android/chaquopy-recipes/chaquopy-libopusfile-0.12/meta.yaml");
        expect(opusfileMeta).toContain("chaquopy-libogg 1.3.5");
        expect(opusfileMeta).toContain("chaquopy-libopus 1.5.2");
        const opusfileBuild = readSource("android/chaquopy-recipes/chaquopy-libopusfile-0.12/build.sh");
        expect(opusfileBuild).toContain("--disable-http");
    });

    it("gradle installs and verifies the audio wheels for every ABI", () => {
        const gradle = readSource("android/app/build.gradle");
        expect(gradle).toContain("vendor/lxst-0.6.2-py3-none-any.whl");
        expect(gradle).toContain('install "lxst-filterlib-android==0.6.2"');
        expect(gradle).toContain('install "chaquopy-libogg==1.3.5"');
        expect(gradle).toContain('install "chaquopy-libopus==1.5.2"');
        expect(gradle).toContain('install "chaquopy-libopusfile==0.12"');
        for (const lib of ["chaquopy_libogg", "chaquopy_libopus", "chaquopy_libopusfile"]) {
            expect(gradle).toContain(lib);
        }
        for (const soname of ["libogg.so", "libopus.so", "libopusfile.so", "liblxst_filterlib.so"]) {
            expect(gradle).toContain(soname);
        }
    });

    it("jniLibs sync script extracts all five audio libraries", () => {
        const sync = readSource("scripts/android/sync-codec2-jni-libs.sh");
        expect(sync).toContain("chaquopy/lib/libcodec2.so");
        expect(sync).toContain("chaquopy/lib/libogg.so");
        expect(sync).toContain("chaquopy/lib/libopus.so");
        expect(sync).toContain("chaquopy/lib/libopusfile.so");
        expect(sync).toContain("LXST/filterlib.so");
        expect(sync).toContain("liblxst_filterlib.so");
    });

    it("MeshChatApplication preloads all five libraries in dependency order", () => {
        const java = readSource("android/app/src/main/java/com/meshchatx/MeshChatApplication.java");
        expect(java).toContain('"codec2", "ogg", "opus", "opusfile", "lxst_filterlib"');
        expect(java).toContain("MESHCHAT_NATIVE_LIB_DIR");
        expect(java).toContain("MESHCHAT_LIBCODEC2_PATH");
        expect(java).toContain("System.loadLibrary(name)");
        expect(java).toContain("System.load(absoluteLib.getAbsolutePath())");
    });

    it("android workflows allow xiph host and verify the audio wheels", () => {
        for (const wf of [".github/workflows/android-build.yml", ".github/workflows/android-apk-tag.yml"]) {
            const text = readSource(wf);
            expect(text).toContain("ftp.osuosl.org:443");
            expect(text).toContain("android/chaquopy-recipes/**");
            for (const prefix of [
                "chaquopy_libogg",
                "chaquopy_libopus",
                "chaquopy_libopusfile",
                "lxst_filterlib_android",
            ]) {
                expect(text).toContain(`${prefix}-*-android_24_arm64_v8a.whl`);
                expect(text).toContain(`${prefix}-*-android_24_x86_64.whl`);
                expect(text).toContain(`${prefix}-*-android_24_armeabi_v7a.whl`);
            }
        }
    });

    it("meshchat wrapper preloads opus libraries before LXST imports", () => {
        const wrapper = readSource("android/app/src/main/python/meshchat_wrapper.py");
        expect(wrapper).toContain("ensure_opus_native_libraries(force=True)");
        expect(wrapper).toContain("ensure_lxst_pyogg_ctypes_compat()");
        expect(wrapper).toContain("ensure_codec2_native_library(force=True)");
    });

    it("backend exposes opus runtime resolution hooks", () => {
        const codec2 = readSource("meshchatx/android_codec2.py");
        expect(codec2).toContain("def ensure_opus_native_libraries(");
        expect(codec2).toContain('("ogg", "opus", "opusfile")');
        const compat = readSource("meshchatx/src/backend/lxst_pyogg_ctypes_compat.py");
        expect(compat).toContain("patch_pyogg_library_loader");
        expect(compat).toContain("_fallback_load_other");
        const manager = readSource("meshchatx/src/backend/telephone_manager.py");
        expect(manager).toContain("def opus_available(");
        expect(manager).toContain("_install_caller_identified_guard");
    });
});
