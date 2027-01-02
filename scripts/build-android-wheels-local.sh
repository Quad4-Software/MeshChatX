#!/usr/bin/env bash
set -euo pipefail

usage() {
    cat <<'EOF'
Build Android wheels locally for Chaquopy (Linux x86_64 host).

This script:
1) Clones/updates Chaquopy sources locally
2) Downloads a matching Chaquopy Python target toolchain
3) Builds pycodec2 Android wheels with Chaquopy's build-wheel tool
4) Optionally patches LXST wheel metadata for local Android constraints
5) Vendors the bleak pure-python wheel from PyPI
6) Vendors httpx[http2] and its pure-python dependency wheels from PyPI
   (RNS-over-HTTP / HTTPInterface client support)
7) Patches the rns wheel so its Android RNodeInterface never calls
   RNS.panic() (os._exit) when usbserial4a/jnius are missing
8) Builds every recipe under android/chaquopy-recipes/ for each requested
   ABI (currently: cryptography, miniaudio, aiohttp, cborx, aioquic, ...)
9) Vendors aioquic pure-python runtime deps (pyopenssl, service-identity, attrs)
10) Builds the usbserial4a wheel from its PyPI sdist (Chaquopy's pip no
    longer builds sdists during cross installs)
11) Copies outputs to android/vendor

Usage:
  scripts/build-android-wheels-local.sh [options]

Options:
  --python-minor X.Y         Python minor for target wheels (default: 3.11)
  --target-version V         Explicit Chaquopy target version (default: auto latest for python minor)
  --chaquopy-ref REF         Chaquopy git ref/commit to checkout (default: master)
  --abis LIST                Comma-separated ABIs (default: arm64-v8a,x86_64,armeabi-v7a)
  --api-level N              Android API level for wheel tag (default: 24)
  --pycodec2-version V       pycodec2 version to build (default: 4.1.1)
  --numpy-version V          NumPy version used during pycodec2 build (default: 1.26.2)
  --lxst-version V           LXST wheel version for metadata patch (default: 0.6.2)
  --bleak-version V          bleak pure-python wheel version to vendor (default: 3.0.2)
  --httpx-version V          httpx pure-python wheel version to vendor (default: 0.28.1)
  --usbserial4a-version V    usbserial4a version to build from sdist (default: 0.4.0)
  --rns-version V            rns wheel version to patch (default: 1.6.2)
  --no-lxst-patch            Skip LXST metadata patch
  --no-rns-patch             Skip RNS Android RNodeInterface patch
  --only-recipes LIST        Comma-separated recipe directory names under
                             android/chaquopy-recipes to build. When set, the
                             NumPy, pycodec2/chaquopy-libcodec2 and LXST steps
                             are skipped and only matching custom recipes run.
  --work-dir PATH            Working directory (default: ./.local/chaquopy-build-wheel)
  --out-dir PATH             Output wheel directory (default: ./android/vendor)
  -h, --help                 Show this help
EOF
}

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [ "${MESHCHATX_OFFLINE_BUILD:-}" = "1" ]; then
    echo "MESHCHATX_OFFLINE_BUILD=1: Android wheel build requires network access. Pre-build wheels offline or unset MESHCHATX_OFFLINE_BUILD." >&2
    exit 1
fi

PYTHON_MINOR="3.11"
TARGET_VERSION=""
CHAQUOPY_REF="${CHAQUOPY_REF:-master}"
ABI_LIST="arm64-v8a,x86_64,armeabi-v7a"
API_LEVEL="24"
PYCODEC2_VERSION="4.1.1"
LIBCODEC2_VERSION="1.2.0"
NUMPY_VERSION="1.26.2"
LXST_VERSION="0.6.2"
BLEAK_VERSION="3.0.2"
HTTPX_VERSION="0.28.1"
USBSERIAL4A_VERSION="0.4.0"
PYOPENSSL_VERSION="26.4.0"
CERTIFI_VERSION="2026.10.23"
SERVICE_IDENTITY_VERSION="26.1.0"
ATTRS_VERSION="26.1.0"
RNS_VERSION="1.6.2"
PATCH_LXST="1"
PATCH_RNS="1"
ONLY_RECIPES=""
WORK_DIR="${ROOT_DIR}/.local/chaquopy-build-wheel"
OUT_DIR="${ROOT_DIR}/android/vendor"

while [[ $# -gt 0 ]]; do
    case "$1" in
        --python-minor)
            PYTHON_MINOR="${2:?missing value for --python-minor}"
            shift 2
            ;;
        --target-version)
            TARGET_VERSION="${2:?missing value for --target-version}"
            shift 2
            ;;
        --chaquopy-ref)
            CHAQUOPY_REF="${2:?missing value for --chaquopy-ref}"
            shift 2
            ;;
        --abis)
            ABI_LIST="${2:?missing value for --abis}"
            shift 2
            ;;
        --api-level)
            API_LEVEL="${2:?missing value for --api-level}"
            shift 2
            ;;
        --pycodec2-version)
            PYCODEC2_VERSION="${2:?missing value for --pycodec2-version}"
            shift 2
            ;;
        --numpy-version)
            NUMPY_VERSION="${2:?missing value for --numpy-version}"
            shift 2
            ;;
        --lxst-version)
            LXST_VERSION="${2:?missing value for --lxst-version}"
            shift 2
            ;;
        --bleak-version)
            BLEAK_VERSION="${2:?missing value for --bleak-version}"
            shift 2
            ;;
        --httpx-version)
            HTTPX_VERSION="${2:?missing value for --httpx-version}"
            shift 2
            ;;
        --usbserial4a-version)
            USBSERIAL4A_VERSION="${2:?missing value for --usbserial4a-version}"
            shift 2
            ;;
        --rns-version)
            RNS_VERSION="${2:?missing value for --rns-version}"
            shift 2
            ;;
        --no-lxst-patch)
            PATCH_LXST="0"
            shift
            ;;
        --no-rns-patch)
            PATCH_RNS="0"
            shift
            ;;
        --only-recipes)
            ONLY_RECIPES="${2:?missing value for --only-recipes}"
            shift 2
            ;;
        --work-dir)
            WORK_DIR="${2:?missing value for --work-dir}"
            shift 2
            ;;
        --out-dir)
            OUT_DIR="${2:?missing value for --out-dir}"
            shift 2
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "Unknown argument: $1" >&2
            usage
            exit 1
            ;;
    esac
done

require_cmd() {
    if ! command -v "$1" >/dev/null 2>&1; then
        echo "Missing required command: $1" >&2
        exit 1
    fi
}

abi_to_platform_tag() {
    case "$1" in
        arm64-v8a) echo "android_21_arm64_v8a" ;;
        x86_64) echo "android_21_x86_64" ;;
        armeabi-v7a) echo "android_21_armeabi_v7a" ;;
        x86) echo "android_16_x86" ;;
        *)
            echo "Unsupported ABI: $1" >&2
            exit 1
            ;;
    esac
}

# pip picks the best wheel candidate on PyPI, which may carry a build tag
# (name-VERSION-BUILD-py3-none-any.whl). Resolve whatever single matching
# file was downloaded instead of assuming the untagged filename.
resolve_downloaded_wheel() {
    local dir="$1" name="$2" version="$3"
    local found="" candidate
    for candidate in \
        "${dir}/${name}-${version}-py3-none-any.whl" \
        "${dir}/${name}-${version}-"*-py3-none-any.whl
    do
        [[ -f "${candidate}" ]] || continue
        if [[ -n "${found}" ]]; then
            echo "Multiple ${name} ${version} wheels in ${dir}" >&2
            return 1
        fi
        found="${candidate}"
    done
    if [[ -z "${found}" ]]; then
        echo "No ${name} ${version} wheel found in ${dir}" >&2
        return 1
    fi
    printf '%s\n' "${found}"
}

discover_latest_target() {
    local python_minor="$1"
    local metadata versions latest
    metadata="$(curl -fsSL --retry 6 --retry-delay 10 --retry-all-errors "https://repo.maven.apache.org/maven2/com/chaquo/python/target/maven-metadata.xml")"
    versions="$(printf '%s\n' "$metadata" \
        | sed -n 's|.*<version>\(.*\)</version>.*|\1|p' \
        | awk -v p="${python_minor}." 'index($0, p)==1')"
    latest="$(printf '%s\n' "$versions" | sort -V | tail -n 1)"
    if [[ -z "${latest}" ]]; then
        echo "Could not discover Chaquopy target version for Python ${python_minor}" >&2
        exit 1
    fi
    printf '%s\n' "$latest"
}

require_cmd git
require_cmd curl
require_cmd sed
require_cmd awk
require_cmd sort
require_cmd patchelf

case ",${ABI_LIST}," in
    *,armeabi-v7a,*)
        if [[ -z "${ONLY_RECIPES}" ]]; then
            if [[ -z "${ANDROID_HOME:-}" && -z "${ANDROID_SDK_ROOT:-}" ]]; then
                echo "armeabi-v7a: NumPy is built from source and needs the Android SDK/NDK (Chaquopy android-env.sh)." >&2
                echo "Set ANDROID_HOME or ANDROID_SDK_ROOT to your SDK root (with cmdline-tools/latest/bin/sdkmanager)." >&2
                exit 1
            fi
            export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT}}"
            export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME}}"
            if [[ ! -x "${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager" ]]; then
                echo "armeabi-v7a: expected sdkmanager at ${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager" >&2
                exit 1
            fi
        else
            export ANDROID_HOME="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
            export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"
        fi
        ;;
esac

PYTHON_BIN="${PYTHON_BIN:-python${PYTHON_MINOR}}"
if ! command -v "${PYTHON_BIN}" >/dev/null 2>&1; then
    echo "Required interpreter not found: ${PYTHON_BIN}" >&2
    echo "Install Python ${PYTHON_MINOR} (e.g. uv python install ${PYTHON_MINOR}) or set PYTHON_BIN." >&2
    exit 1
fi

mkdir -p "${WORK_DIR}" "${OUT_DIR}"

CHAQUOPY_DIR="${WORK_DIR}/chaquopy"
if [[ ! -d "${CHAQUOPY_DIR}/.git" ]]; then
    git clone --depth 1 https://github.com/chaquo/chaquopy.git "${CHAQUOPY_DIR}"
fi
git -C "${CHAQUOPY_DIR}" fetch --depth 1 origin "${CHAQUOPY_REF}"
# Hard reset so a restored wheel-build cache cannot leave a half-patched
# build-wheel.py that breaks the idempotent libpython3.so markers below.
git -C "${CHAQUOPY_DIR}" checkout --detach --force FETCH_HEAD
git -C "${CHAQUOPY_DIR}" reset --hard FETCH_HEAD
git -C "${CHAQUOPY_DIR}" clean -fd -- server/pypi/build-wheel.py

if [[ -z "${TARGET_VERSION}" ]]; then
    TARGET_VERSION="$(discover_latest_target "${PYTHON_MINOR}")"
fi
echo "Using Chaquopy git ref: ${CHAQUOPY_REF}"
echo "Using Chaquopy target version: ${TARGET_VERSION}"

apply_chaquopy_libpython3_link_fix() {
    "${PYTHON_BIN}" - <<'PY'
from pathlib import Path
import os
import sys

path = Path(os.environ["BUILD_WHEEL_PY"])
text = path.read_text()
changed = False

if "chaquopy_python_link_guard" not in text:
    needle = '                    run(f"ln -s {filename} {reqs_lib_dir}/{link_filename}")'
    if needle not in text:
        print("Could not find SONAME symlink loop in build-wheel.py", file=sys.stderr)
        sys.exit(1)
    # Newer target zips ship both libpython3.so and libpythonX.Y.so. Both map
    # to libpython.so, so the second ln fails. Only the real soname may link.
    insert = (
        '                    if link_filename == "libpython.so" and filename != f"libpython{self.python}.so":\n'
        '                        continue  # chaquopy_python_link_guard\n'
        + needle
    )
    text = text.replace(needle, insert, 1)
    changed = True

if "chaquopy_python_abi3_link" not in text:
    needle = '                    run(f"ln -s {filename} {reqs_lib_dir}/{link_filename}")'
    if needle not in text:
        print("Could not find SONAME symlink loop in build-wheel.py", file=sys.stderr)
        sys.exit(1)
    insert = needle + """

        # chaquopy_python_abi3_link: PyO3 0.29 abi3 Android builds link libpython3.so (PEP 738).
        # Newer target zips ship libpython3.so as a real shim library which
        # exports nothing and only NEEDEDs libpythonX.Y.so. lld does not
        # resolve symbols through transitive NEEDED entries with
        # --no-undefined, so cryptography/rust linking fails. Replace the
        # shim with a symlink to the real interpreter library so -lpython3
        # resolves every Py* symbol directly.
        python_soname = f"libpython{self.python}.so"
        python_abi3_link = "libpython3.so"
        if exists(f"{reqs_lib_dir}/{python_soname}"):
            abi3_path = f"{reqs_lib_dir}/{python_abi3_link}"
            if exists(abi3_path) and not os.path.islink(abi3_path):
                run(f"rm {abi3_path}")
            if not exists(abi3_path):
                run(f"ln -s {python_soname} {abi3_path}")"""
    text = text.replace(needle, insert, 1)
    changed = True

if "chaquopy_python_abi3_needed" not in text:
    needle = """                elif tag.needed in available_libs:
                    pass
                else:
                    raise CommandError(f"{filename} is linked against unknown library "
                                       f"'{tag.needed}'.")"""
    if needle not in text:
        print("Could not find check_requirements validation in build-wheel.py", file=sys.stderr)
        sys.exit(1)
    insert = """                elif tag.needed in available_libs:
                    pass
                elif (
                    tag.needed == "libpython3.so"  # chaquopy_python_abi3_needed
                    and exists(self.python_lib)
                ):
                    pass
                else:
                    raise CommandError(f"{filename} is linked against unknown library "
                                       f"'{tag.needed}'.")"""
    text = text.replace(needle, insert, 1)
    changed = True

if "chaquopy_python_abi3_available_lib" not in text:
    needle = "                            available_libs.add(name)\n\n        reqs = set()"
    if needle not in text:
        print("Could not find available_libs loop in build-wheel.py fix_wheel", file=sys.stderr)
        sys.exit(1)
    insert = """                            available_libs.add(name)

        # chaquopy_python_abi3_available_lib: treat libpython3.so as satisfied by libpythonX.Y.so
        python_soname = f"libpython{self.python}.so"
        if python_soname in available_libs:
            available_libs.add("libpython3.so")

        reqs = set()"""
    text = text.replace(needle, insert, 1)
    changed = True

if changed:
    path.write_text(text)
    print("Applied libpython3.so Chaquopy build-wheel fixes")
else:
    print("libpython3.so Chaquopy build-wheel fixes already present")
PY
}

pushd "${CHAQUOPY_DIR}" >/dev/null
TARGET_PATH="maven/com/chaquo/python/target/${TARGET_VERSION}"
if [[ ! -d "${TARGET_PATH}" ]]; then
    ./target/download-target.sh "${TARGET_PATH}"
else
    echo "Chaquopy target already present: ${TARGET_PATH}"
fi
popd >/dev/null

PYPIDIR="${CHAQUOPY_DIR}/server/pypi"
export BUILD_WHEEL_PY="${PYPIDIR}/build-wheel.py"
apply_chaquopy_libpython3_link_fix
VENV_DIR="${PYPIDIR}/.venv-local"
rm -rf "${VENV_DIR}"
"${PYTHON_BIN}" -m venv "${VENV_DIR}"
# Some Python images only provide python3/python3.X in venv bin, while the
# script below invokes the venv bin/python entrypoint.
if [[ ! -e "${VENV_DIR}/bin/python" && -e "${VENV_DIR}/bin/python3" ]]; then
    ln -sf python3 "${VENV_DIR}/bin/python"
fi
"${VENV_DIR}/bin/pip" install --upgrade pip
"${VENV_DIR}/bin/pip" install -r "${PYPIDIR}/requirements.txt"
"${VENV_DIR}/bin/pip" install "numpy==${NUMPY_VERSION}"
# Chaquopy build-wheel.py shells out to wheel pack, so ensure the venv scripts are first on PATH.
export PATH="${VENV_DIR}/bin:${PATH}"
if ! command -v wheel >/dev/null 2>&1; then
    echo "Missing required wheel CLI in virtualenv at ${VENV_DIR}" >&2
    exit 1
fi

NUMPY_DIST_DIR="${PYPIDIR}/dist/numpy"
mkdir -p "${NUMPY_DIST_DIR}"
PYTHON_ABI_TAG="cp${PYTHON_MINOR/./}"

# Chaquopy's numpy recipe lists chaquopy-openblas as a host requirement. build-wheel.py
# only loads it from ${PYPIDIR}/dist/chaquopy-openblas/ (it does not fetch from the index).
# Official wheels: https://chaquo.com/pypi-13.1/chaquopy-openblas/
cache_chaquopy_openblas_for_abi() {
    local abi="$1"
    local name url
    mkdir -p "${PYPIDIR}/dist/chaquopy-openblas"
    case "${abi}" in
        armeabi-v7a) name="chaquopy_openblas-0.2.20-5-py3-none-android_16_armeabi_v7a.whl" ;;
        arm64-v8a)   name="chaquopy_openblas-0.2.20-5-py3-none-android_21_arm64_v8a.whl" ;;
        x86_64)      name="chaquopy_openblas-0.2.20-5-py3-none-android_21_x86_64.whl" ;;
        *) return 0 ;;
    esac
    url="https://chaquo.com/pypi-13.1/chaquopy-openblas/${name}"
    if [[ -f "${PYPIDIR}/dist/chaquopy-openblas/${name}" ]]; then
        return 0
    fi
    echo "Caching Chaquopy OpenBLAS wheel for ${abi}"
    curl -fsSL --retry 6 --retry-delay 10 --retry-all-errors -o "${PYPIDIR}/dist/chaquopy-openblas/${name}" "${url}"
}

cache_chaquopy_libffi_for_abi() {
    local abi="$1"
    local name url
    mkdir -p "${PYPIDIR}/dist/chaquopy-libffi"
    case "${abi}" in
        armeabi-v7a) name="chaquopy_libffi-3.3-2-py3-none-android_16_armeabi_v7a.whl" ;;
        arm64-v8a)   name="chaquopy_libffi-3.3-3-py3-none-android_24_arm64_v8a.whl" ;;
        x86_64)      name="chaquopy_libffi-3.3-3-py3-none-android_24_x86_64.whl" ;;
        *) return 0 ;;
    esac
    url="https://chaquo.com/pypi-13.1/chaquopy-libffi/${name}"
    if [[ -f "${PYPIDIR}/dist/chaquopy-libffi/${name}" ]]; then
        return 0
    fi
    echo "Caching Chaquopy libffi wheel for ${abi}"
    curl -fsSL --retry 6 --retry-delay 10 --retry-all-errors -o "${PYPIDIR}/dist/chaquopy-libffi/${name}" "${url}"
}

vendor_aioquic_pure_python_deps() {
    echo "Fetching aioquic pure-python runtime deps"
    local tmp_dir
    tmp_dir="$(mktemp -d)"
    "${VENV_DIR}/bin/pip" download \
        --only-binary=:all: \
        --no-deps \
        "pyopenssl==${PYOPENSSL_VERSION}" \
        "service-identity==${SERVICE_IDENTITY_VERSION}" \
        "attrs==${ATTRS_VERSION}" \
        "certifi==${CERTIFI_VERSION}" \
        --dest "${tmp_dir}" \
        --index-url https://pypi.org/simple
    for dep_wheel in "${tmp_dir}"/*.whl; do
        cp -f "${dep_wheel}" "${OUT_DIR}/"
    done
    rm -rf "${tmp_dir}"
    for required_name in \
        "pyopenssl-${PYOPENSSL_VERSION}-" \
        "service_identity-${SERVICE_IDENTITY_VERSION}-" \
        "attrs-${ATTRS_VERSION}-" \
        "certifi-${CERTIFI_VERSION}-"
    do
        if ! ls "${OUT_DIR}/${required_name}"*.whl >/dev/null 2>&1; then
            echo "Expected ${required_name}*.whl in ${OUT_DIR} (aioquic runtime dep)" >&2
            exit 1
        fi
    done
}

if [[ -z "${ONLY_RECIPES}" ]]; then
    for abi in ${ABI_LIST//,/ }; do
        platform_tag="$(abi_to_platform_tag "${abi}")"
        echo "Resolving NumPy wheel for ABI ${abi} (${platform_tag})"
        if ! "${VENV_DIR}/bin/pip" download \
            --only-binary=:all: \
            --no-deps \
            --platform "${platform_tag}" \
            --python-version "${PYTHON_MINOR/./}" \
            --implementation cp \
            --abi "${PYTHON_ABI_TAG}" \
            "numpy==${NUMPY_VERSION}" \
            --index-url https://pypi.org/simple \
            --extra-index-url https://chaquo.com/pypi-13.1 \
            --dest "${NUMPY_DIST_DIR}"; then
            echo "No prebuilt NumPy wheel for ${abi}; building locally via Chaquopy recipe"
            cache_chaquopy_openblas_for_abi "${abi}"
            "${VENV_DIR}/bin/python" "${PYPIDIR}/build-wheel.py" \
                --python "${PYTHON_MINOR}" \
                --api-level "${API_LEVEL}" \
                --abi "${abi}" \
                "${PYPIDIR}/packages/numpy"
        fi
    done
else
    echo "Skipping NumPy wheel resolution (--only-recipes set)"
fi

if [[ -z "${ONLY_RECIPES}" ]]; then

RECIPE_DIR="${WORK_DIR}/recipes/pycodec2-local"
LIBCODEC2_RECIPE_DIR="${WORK_DIR}/recipes/chaquopy-libcodec2-local"
SOURCE_DIR="${WORK_DIR}/sources/pycodec2-${PYCODEC2_VERSION}"
rm -rf "${RECIPE_DIR}" "${LIBCODEC2_RECIPE_DIR}"
mkdir -p "${RECIPE_DIR}" "${LIBCODEC2_RECIPE_DIR}" "${WORK_DIR}/sources"

rm -rf "${SOURCE_DIR}"
"${VENV_DIR}/bin/python" - <<PY
import json
import tarfile
import urllib.request
from pathlib import Path

version = "${PYCODEC2_VERSION}"
work_dir = Path("${WORK_DIR}")
sources_dir = Path("${WORK_DIR}/sources")
sdist_path = work_dir / f"pycodec2-{version}.tar.gz"

with urllib.request.urlopen(f"https://pypi.org/pypi/pycodec2/{version}/json") as resp:
    payload = json.load(resp)

sdist_url = None
for file_entry in payload.get("urls", []):
    if file_entry.get("packagetype") == "sdist":
        sdist_url = file_entry.get("url")
        break

if not sdist_url:
    raise SystemExit(f"No sdist URL found for pycodec2 {version}")

urllib.request.urlretrieve(sdist_url, sdist_path)
with tarfile.open(sdist_path, "r:gz") as tf:
    tf.extractall(path=sources_dir)
sdist_path.unlink()
PY

"${VENV_DIR}/bin/python" - <<PY
from pathlib import Path

pyproject = Path("${SOURCE_DIR}/pyproject.toml")
text = pyproject.read_text()
text = text.replace('numpy==2.1.*', 'numpy==${NUMPY_VERSION}')
text = text.replace('numpy>=2.00, <3.0.0', 'numpy==${NUMPY_VERSION}')
pyproject.write_text(text)

setup_py = Path("${SOURCE_DIR}/setup.py")
setup_text = setup_py.read_text()
if "from pathlib import Path" not in setup_text:
    setup_text = setup_text.replace("import sys\n", "import sys\nfrom pathlib import Path\n")
setup_text = setup_text.replace(
    'libraries=["libcodec2"] if sys.platform == "win32" else ["codec2"],',
    'libraries=["libcodec2"] if sys.platform == "win32" else [],'
)
if "extra_objects=[] if sys.platform == \"win32\"" not in setup_text:
    setup_text = setup_text.replace(
        'libraries=["libcodec2"] if sys.platform == "win32" else [],',
        'libraries=["libcodec2"] if sys.platform == "win32" else [],\n'
        '        extra_objects=[] if sys.platform == "win32" else [str((Path(__file__).resolve().parent / "pycodec2" / "libcodec2.so"))],'
    )
if "class ChaquopyBuildExt" not in setup_text:
    setup_text = setup_text.replace(
        "setup(",
        "class ChaquopyBuildExt(Cython.Build.build_ext):\n"
        "    def build_extensions(self):\n"
        "        c_file = Path(__file__).resolve().parent / \"pycodec2\" / \"pycodec2.c\"\n"
        "        if c_file.exists():\n"
        "            text = c_file.read_text()\n"
        "            text = text.replace(\n"
        "                \"#ifndef CYTHON_NO_PYINIT_EXPORT\",\n"
        "                \"#undef CYTHON_NO_PYINIT_EXPORT\\\\n#ifndef CYTHON_NO_PYINIT_EXPORT\",\n"
        "            )\n"
        "            text = text.replace(\n"
        "                \"#define __Pyx_PyMODINIT_FUNC PyMODINIT_FUNC\",\n"
        '                \'#define __Pyx_PyMODINIT_FUNC __attribute__((visibility("default"))) PyObject *\',\n'
        "            )\n"
        "            c_file.write_text(text)\n"
        "        if sys.platform != \"win32\":\n"
        "            self.compiler.linker_so = [\n"
        "                arg for arg in self.compiler.linker_so\n"
        "                if \"python3\" not in arg and arg != \"-Wl,--no-undefined\"\n"
        "            ]\n"
        "        super().build_extensions()\n\n"
        "setup("
    )
setup_text = setup_text.replace(
    'cmdclass={"build_ext": Cython.Build.build_ext},',
    'cmdclass={"build_ext": ChaquopyBuildExt},'
)
setup_py.write_text(setup_text)

import shutil
import numpy as np
import re

numpy_headers = Path(np.get_include()) / "numpy"
vendored_numpy = Path("${SOURCE_DIR}/pycodec2/numpy")
if vendored_numpy.exists():
    shutil.rmtree(vendored_numpy)
shutil.copytree(numpy_headers, vendored_numpy)

include_pattern = re.compile(r'#include\s+<numpy/([^>]+)>')
for header in vendored_numpy.rglob("*.h"):
    content = header.read_text()
    content = include_pattern.sub(r'#include "\1"', content)
    header.write_text(content)
PY

cat > "${LIBCODEC2_RECIPE_DIR}/meta.yaml" <<EOF
package:
  name: chaquopy-libcodec2
  version: "${LIBCODEC2_VERSION}"

source:
  git_url: "https://github.com/drowe67/codec2.git"
  git_rev: "${LIBCODEC2_VERSION}"

requirements:
  build:
    - cmake 3.22.1

about:
  license_file: COPYING
EOF

cat > "${LIBCODEC2_RECIPE_DIR}/build.sh" <<'EOF'
#!/bin/bash
set -eu

# Build a host-native codebook generator and patch CMake to use it while cross-compiling.
cc src/generate_codebook.c -lm -o src/generate_codebook_host
python3 - <<'PY'
from pathlib import Path

cmake_file = Path("src/CMakeLists.txt")
text = cmake_file.read_text()
old_block = """# when crosscompiling we need a native executable
if(CMAKE_CROSSCOMPILING)
    set(CMAKE_DISABLE_SOURCE_CHANGES OFF)
    include(ExternalProject)
    ExternalProject_Add(codec2_native
       SOURCE_DIR ${CMAKE_CURRENT_SOURCE_DIR}/..
       BINARY_DIR ${CMAKE_CURRENT_BINARY_DIR}/codec2_native
       BUILD_COMMAND ${CMAKE_COMMAND} --build . --target generate_codebook
       INSTALL_COMMAND ${CMAKE_COMMAND} -E copy ${CMAKE_CURRENT_BINARY_DIR}/codec2_native/src/generate_codebook ${CMAKE_CURRENT_BINARY_DIR}
       BUILD_BYPRODUCTS ${CMAKE_CURRENT_BINARY_DIR}/generate_codebook
    )
    add_executable(generate_codebook IMPORTED)
    set_target_properties(generate_codebook PROPERTIES
        IMPORTED_LOCATION ${CMAKE_CURRENT_BINARY_DIR}/generate_codebook)
    add_dependencies(generate_codebook codec2_native)
    set(CMAKE_DISABLE_SOURCE_CHANGES ON)
else(CMAKE_CROSSCOMPILING)
# Build code generator binaries. These do not get installed.
    # generate_codebook
    add_executable(generate_codebook generate_codebook.c)
    target_link_libraries(generate_codebook m)
    # Make native builds available for cross-compiling.
    export(TARGETS generate_codebook
        FILE ${CMAKE_BINARY_DIR}/ImportExecutables.cmake)
endif(CMAKE_CROSSCOMPILING)
"""
new_block = """# Use host-native generator to avoid nested cross-compilation recursion.
set(HOST_GENERATE_CODEBOOK ${CMAKE_CURRENT_SOURCE_DIR}/generate_codebook_host)
"""
if old_block not in text:
    raise SystemExit("Could not find expected generate_codebook block in CMakeLists.txt")
text = text.replace(old_block, new_block)
text = text.replace("COMMAND generate_codebook", "COMMAND ${HOST_GENERATE_CODEBOOK}")
text = text.replace("DEPENDS generate_codebook ", "DEPENDS ")
cmake_file.write_text(text)

codec2_h = Path("src/codec2.h")
codec2_text = codec2_h.read_text()
codec2_text = codec2_text.replace("#include <codec2/version.h>", '#include "version.h"')
codec2_h.write_text(codec2_text)

Path("src/version.h").write_text(
    "#ifndef CODEC2_VERSION_H\n"
    "#define CODEC2_VERSION_H\n"
    "#define CODEC2_VERSION_MAJOR 1\n"
    "#define CODEC2_VERSION_MINOR 2\n"
    "#define CODEC2_VERSION_PATCH 0\n"
    "#define CODEC2_VERSION \"1.2.0\"\n"
    "#endif\n"
)

root_cmake = Path("CMakeLists.txt")
root_text = root_cmake.read_text()
root_text = root_text.replace("add_subdirectory(demo)\n", "")
root_cmake.write_text(root_text)
PY

mkdir -p build-chaquopy
cd build-chaquopy
cmake .. \
    -DCMAKE_BUILD_TYPE=Release \
    -DCMAKE_INSTALL_PREFIX="$PREFIX" \
    -DBUILD_SHARED_LIBS=ON
mkdir -p src
cp -f ../src/defines.h src/defines.h
make -j "$CPU_COUNT"
make install
mkdir -p "$PREFIX/include/codec2"
cp -f ../src/version.h "$PREFIX/include/codec2/version.h"

rm -f "$PREFIX"/lib/*.a || true
rm -rf "$PREFIX"/lib/cmake || true
rm -rf "$PREFIX"/share || true
EOF
chmod +x "${LIBCODEC2_RECIPE_DIR}/build.sh"

cat > "${RECIPE_DIR}/meta.yaml" <<EOF
package:
  name: pycodec2
  version: "${PYCODEC2_VERSION}"

source:
  path: "${SOURCE_DIR}"

requirements:
  build:
    - cython 3.0.11
  host:
    - chaquopy-libcodec2 ${LIBCODEC2_VERSION}
    - python

about:
  license_file: LICENSE
EOF

pushd "${PYPIDIR}" >/dev/null
for abi in ${ABI_LIST//,/ }; do
    abi_tag="${abi//-/_}"

    echo "Building chaquopy-libcodec2 ${LIBCODEC2_VERSION} for ${abi}"
    "${VENV_DIR}/bin/python" "${PYPIDIR}/build-wheel.py" \
        --python "${PYTHON_MINOR}" \
        --api-level "${API_LEVEL}" \
        --abi "${abi}" \
        "${LIBCODEC2_RECIPE_DIR}"

    LIBCODEC2_PREFIX="${LIBCODEC2_RECIPE_DIR}/build/${LIBCODEC2_VERSION}/py3-none-android_${API_LEVEL}_${abi_tag}/prefix/chaquopy"
    if [[ ! -f "${LIBCODEC2_PREFIX}/lib/libcodec2.so" ]]; then
        echo "Missing libcodec2 output for ${abi}: ${LIBCODEC2_PREFIX}/lib/libcodec2.so" >&2
        exit 1
    fi
    mkdir -p "${SOURCE_DIR}/pycodec2/codec2"
    cp -f "${LIBCODEC2_PREFIX}/include/codec2/codec2.h" "${SOURCE_DIR}/pycodec2/codec2/codec2.h"
    cp -f "${LIBCODEC2_PREFIX}/include/codec2/version.h" "${SOURCE_DIR}/pycodec2/codec2/version.h"
    cp -f "${LIBCODEC2_PREFIX}/lib/libcodec2.so" "${SOURCE_DIR}/pycodec2/libcodec2.so"
    sed -i 's|#include <codec2/version.h>|#include "version.h"|' "${SOURCE_DIR}/pycodec2/codec2/codec2.h"

    PYCODEC2_PREFIX="${RECIPE_DIR}/build/${PYCODEC2_VERSION}/${PYTHON_ABI_TAG}-${PYTHON_ABI_TAG}-android_${API_LEVEL}_${abi_tag}/requirements/chaquopy"
    PY_INCLUDE_DIR="${PYCODEC2_PREFIX}/include/python${PYTHON_MINOR}"
    mkdir -p "${PY_INCLUDE_DIR}/numpy" "${PY_INCLUDE_DIR}/codec2" "${PYCODEC2_PREFIX}/lib"
    cp -f "${SOURCE_DIR}/pycodec2/codec2/codec2.h" "${PY_INCLUDE_DIR}/codec2/codec2.h"
    cp -f "${SOURCE_DIR}/pycodec2/codec2/version.h" "${PY_INCLUDE_DIR}/codec2/version.h"
    cp -rf "${SOURCE_DIR}/pycodec2/numpy/." "${PY_INCLUDE_DIR}/numpy/"
    cp -f "${SOURCE_DIR}/pycodec2/libcodec2.so" "${PYCODEC2_PREFIX}/lib/libcodec2.so"

    echo "Building pycodec2 ${PYCODEC2_VERSION} for ${abi}"
    C_INCLUDE_PATH="${PY_INCLUDE_DIR}" CPLUS_INCLUDE_PATH="${PY_INCLUDE_DIR}" LIBRARY_PATH="${PYCODEC2_PREFIX}/lib" "${VENV_DIR}/bin/python" "${PYPIDIR}/build-wheel.py" \
        --python "${PYTHON_MINOR}" \
        --api-level "${API_LEVEL}" \
        --abi "${abi}" \
        "${RECIPE_DIR}"
done
popd >/dev/null

mkdir -p "${OUT_DIR}"
shopt -s nullglob
_codec2_wheels=("${PYPIDIR}/dist/chaquopy-libcodec2/chaquopy_libcodec2-${LIBCODEC2_VERSION}-"*.whl)
_pycodec2_wheels=("${PYPIDIR}/dist/pycodec2/pycodec2-${PYCODEC2_VERSION}-"*.whl)
shopt -u nullglob
cp -f "${_codec2_wheels[@]}" "${OUT_DIR}/"
cp -f "${_pycodec2_wheels[@]}" "${OUT_DIR}/"

echo "Bundling libcodec2.so into pycodec2 wheels (Android dlopen)"
"${VENV_DIR}/bin/python" "${ROOT_DIR}/scripts/repack-android-pycodec2-wheels.py" --vendor-dir "${OUT_DIR}"

else
    echo "Skipping pycodec2/chaquopy-libcodec2 builds (--only-recipes set)"
fi

mkdir -p "${OUT_DIR}"

if [[ "${PATCH_LXST}" == "1" && -z "${ONLY_RECIPES}" ]]; then
    TMP_DIR="$(mktemp -d)"
    trap 'rm -rf "${TMP_DIR}"' EXIT

    "${VENV_DIR}/bin/pip" download \
        --only-binary=:all: \
        --no-deps \
        "lxst==${LXST_VERSION}" \
        --dest "${TMP_DIR}" \
        --index-url https://pypi.org/simple

    LXST_WHEEL="$(resolve_downloaded_wheel "${TMP_DIR}" lxst "${LXST_VERSION}")"
    PATCHED_LXST_WHEEL="${OUT_DIR}/lxst-${LXST_VERSION}-py3-none-any.whl"

    "${VENV_DIR}/bin/python" - <<PY
import csv
import io
import re
import zipfile
from pathlib import Path

src = Path("${LXST_WHEEL}")
dst = Path("${PATCHED_LXST_WHEEL}")
patched_codecs_init = """from .Codec import CodecError as CodecError
from .Codec import Codec as Codec
from .Codec import Null as Null
from .Raw import Raw as Raw
from .Opus import Opus as Opus

_CODEC2_IMPORT_ERROR = None
try:
    from .Codec2 import Codec2 as Codec2
except Exception as _codec2_exc:
    Codec2 = None
    _CODEC2_IMPORT_ERROR = _codec2_exc

NULL   = 0xFF
RAW    = 0x00
OPUS   = 0x01
CODEC2 = 0x02

def _raise_codec2_unavailable():
    if _CODEC2_IMPORT_ERROR is not None:
        raise CodecError(f"Codec2 backend unavailable: {_CODEC2_IMPORT_ERROR}")
    raise CodecError("Codec2 backend unavailable")

def codec_header_byte(codec):
    if codec == Raw:
        return RAW.to_bytes()
    elif codec == Opus:
        return OPUS.to_bytes()
    elif Codec2 is not None and codec == Codec2:
        return CODEC2.to_bytes()

    raise TypeError(f"No header mapping for codec type {codec}")

def codec_type(header_byte):
    if header_byte == RAW:
        return Raw
    elif header_byte == OPUS:
        return Opus
    elif header_byte == CODEC2:
        if Codec2 is None:
            _raise_codec2_unavailable()
        return Codec2
"""

# Desktop-only binary payloads are dead weight inside the Android APK: the
# macOS/Windows pyogg helper binaries and the desktop filterlib artifacts.
# Android gets its own filterlib through lxst_filterlib_android.
def is_desktop_binary(name):
    if name.startswith("LXST/Codecs/libs/pyogg/libs/macos/"):
        return True
    if name.startswith("LXST/Codecs/libs/pyogg/libs/win_amd64/"):
        return True
    if name == "LXST/filterlib.dll":
        return True
    return re.fullmatch(r"LXST/filterlib\.cpython-[^/]+\.so", name) is not None

stripped = []
applied = []

def require(needle, text, what):
    if needle not in text:
        raise SystemExit(f"LXST patch needle missing for {what}; upstream layout changed")
    applied.append(what)

with zipfile.ZipFile(src, "r") as zin, zipfile.ZipFile(dst, "w", compression=zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        if is_desktop_binary(item.filename):
            stripped.append(item.filename)
            continue
        data = zin.read(item.filename)
        if item.filename == "LXST/Codecs/__init__.py":
            text = data.decode("utf-8")
            require("from .Codec2 import Codec2 as Codec2", text, "Codecs soft-import")
            data = patched_codecs_init.encode("utf-8")
        elif item.filename == "LXST/Filters.py":
            text = data.decode("utf-8")
            # Prefer the jniLibs copy in the app native library directory: on
            # GrapheneOS with strict storage DCL policies, dlopen from
            # nativeLibraryDir works even when execute permission on writable
            # app storage is blocked. Fall back to the Chaquopy wheel asset,
            # whose lazy extraction must be forced through create_module.
            old_block = (
                '            if not RNS.vendor.platformutils.is_windows():\n'
                '                filterlib_spec = find_spec("LXST.filterlib")\n'
                '                if not filterlib_spec or filterlib_spec.origin == None: raise ImportError("Could not locate pre-compiled LXST.filterlib module")\n'
                '                with open(os.path.join(c_src_path, "Filters.h"), "r") as f: ffi.cdef(f.read())\n'
                '                native_functions = ffi.dlopen(filterlib_spec.origin)\n'
                '                USE_NATIVE_FILTERS = True\n'
            )
            new_block = (
                '            if not RNS.vendor.platformutils.is_windows():\n'
                '                with open(os.path.join(c_src_path, "Filters.h"), "r") as f: ffi.cdef(f.read())\n'
                '                native_filterlib_path = None\n'
                '                for env_key in ("MESHCHAT_NATIVE_LIB_DIR", "ANDROID_NATIVE_LIBRARY_DIR"):\n'
                '                    env_dir = os.environ.get(env_key)\n'
                '                    if env_dir and os.path.isfile(os.path.join(env_dir, "liblxst_filterlib.so")):\n'
                '                        native_filterlib_path = os.path.join(env_dir, "liblxst_filterlib.so")\n'
                '                        break\n'
                '                if native_filterlib_path:\n'
                '                    native_functions = ffi.dlopen(native_filterlib_path)\n'
                '                else:\n'
                '                    filterlib_spec = find_spec("LXST.filterlib")\n'
                '                    if not filterlib_spec or filterlib_spec.origin == None: raise ImportError("Could not locate pre-compiled LXST.filterlib module")\n'
                '                    if not os.path.exists(filterlib_spec.origin):\n'
                '                        try: filterlib_spec.loader.create_module(filterlib_spec)\n'
                '                        except Exception: pass\n'
                '                    native_functions = ffi.dlopen(filterlib_spec.origin)\n'
                '                USE_NATIVE_FILTERS = True\n'
            )
            require(old_block, text, "Filters.py native loader")
            text = text.replace(old_block, new_block)
            data = text.encode("utf-8")
        elif item.filename == "LXST/Codecs/libs/pyogg/library_loader.py":
            text = data.decode("utf-8")
            # ctypes.util.find_library relies on ldconfig/gcc/objdump, none of
            # which exist on Android, so it returns None even when the shared
            # libraries are present. Fall back to direct soname resolution
            # through the app native library directory (jniLibs), the Chaquopy
            # lib folder on sys.path, and the plain linker namespace.
            old_loader = (
                '    @staticmethod\n'
                '    def load_other(name, paths = None, tests = []):\n'
                '        os.environ["PATH"] += ";" + ";".join((os.getcwd(), _here))\n'
                '        if paths: os.environ["PATH"] += ";" + ";".join(paths)\n'
                '\n'
                '        for style in _other_styles:\n'
                '            candidate = style.format(name)\n'
                '            library = ctypes.util.find_library(candidate)\n'
                '            if library:\n'
                '                try:\n'
                '                    lib = ctypes.CDLL(library)\n'
                '                    if tests and all(run_tests(lib, tests)):\n'
                '                        return lib\n'
                '                except:\n'
                '                    pass\n'
            )
            new_loader = (
                '    @staticmethod\n'
                '    def load_other(name, paths = None, tests = []):\n'
                '        os.environ["PATH"] = os.environ.get("PATH", "") + ";" + ";".join((os.getcwd(), _here))\n'
                '        if paths: os.environ["PATH"] += ";" + ";".join(paths)\n'
                '\n'
                '        for style in _other_styles:\n'
                '            candidate = style.format(name)\n'
                '            library = ctypes.util.find_library(candidate)\n'
                '            if library:\n'
                '                try:\n'
                '                    lib = ctypes.CDLL(library)\n'
                '                    if tests and all(run_tests(lib, tests)):\n'
                '                        return lib\n'
                '                except:\n'
                '                    pass\n'
                '\n'
                '        # meshchatx-android-libfallback: direct soname resolution for\n'
                '        # platforms where ctypes.util.find_library returns None even\n'
                '        # when the libraries are present (Android, minimal Linux).\n'
                '        rtld_mode = getattr(ctypes, "RTLD_GLOBAL", 0) or 0\n'
                '        direct_candidates = []\n'
                '        for env_key in ("MESHCHAT_NATIVE_LIB_DIR", "ANDROID_NATIVE_LIBRARY_DIR"):\n'
                '            native_dir = os.environ.get(env_key)\n'
                '            if native_dir:\n'
                '                direct_candidates.append(os.path.join(native_dir, "lib{}.so".format(name)))\n'
                '        for entry in sys.path:\n'
                '            if entry:\n'
                '                direct_candidates.append(os.path.join(entry, "chaquopy", "lib", "lib{}.so".format(name)))\n'
                '                direct_candidates.append(os.path.join(entry, "lib{}.so".format(name)))\n'
                '        direct_candidates.append("lib{}.so".format(name))\n'
                '        direct_candidates.append("lib{}.so.0".format(name))\n'
                '        for candidate in direct_candidates:\n'
                '            try:\n'
                '                if rtld_mode:\n'
                '                    lib = ctypes.CDLL(candidate, mode=rtld_mode)\n'
                '                else:\n'
                '                    lib = ctypes.CDLL(candidate)\n'
                '                if not tests or all(run_tests(lib, tests)):\n'
                '                    return lib\n'
                '            except (OSError, TypeError):\n'
                '                pass\n'
            )
            require(old_loader, text, "pyogg library_loader fallback")
            text = text.replace(old_loader, new_loader)
            data = text.encode("utf-8")
        elif item.filename == "LXST/Primitives/Telephony.py":
            text = data.decode("utf-8")
            old_get_codec = """    @staticmethod
    def get_codec(profile):
        if   profile == Profiles.BANDWIDTH_ULTRA_LOW: return Codec2(mode=Codec2.CODEC2_700C)
        elif profile == Profiles.BANDWIDTH_VERY_LOW:  return Codec2(mode=Codec2.CODEC2_1600)
        elif profile == Profiles.BANDWIDTH_LOW:       return Codec2(mode=Codec2.CODEC2_3200)
        elif profile == Profiles.QUALITY_MEDIUM:      return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.QUALITY_HIGH:        return Opus(profile=Opus.PROFILE_VOICE_HIGH)
        elif profile == Profiles.QUALITY_MAX:         return Opus(profile=Opus.PROFILE_VOICE_MAX)
        elif profile == Profiles.LATENCY_LOW:         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.LATENCY_ULTRA_LOW:   return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.STREAM_BALANCED:     return Opus(profile=Opus.PROFILE_AUDIO_MEDIUM)
        elif profile == Profiles.STREAM_HIGH:         return Opus(profile=Opus.PROFILE_AUDIO_HIGH)
        else:                                         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
"""
            new_get_codec = """    @staticmethod
    def get_codec(profile):
        if Codec2 is not None:
            if   profile == Profiles.BANDWIDTH_ULTRA_LOW: return Codec2(mode=Codec2.CODEC2_700C)
            elif profile == Profiles.BANDWIDTH_VERY_LOW:  return Codec2(mode=Codec2.CODEC2_1600)
            elif profile == Profiles.BANDWIDTH_LOW:       return Codec2(mode=Codec2.CODEC2_3200)
        if   profile == Profiles.QUALITY_MEDIUM:      return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.QUALITY_HIGH:        return Opus(profile=Opus.PROFILE_VOICE_HIGH)
        elif profile == Profiles.QUALITY_MAX:         return Opus(profile=Opus.PROFILE_VOICE_MAX)
        elif profile == Profiles.LATENCY_LOW:         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.LATENCY_ULTRA_LOW:   return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
        elif profile == Profiles.STREAM_BALANCED:     return Opus(profile=Opus.PROFILE_AUDIO_MEDIUM)
        elif profile == Profiles.STREAM_HIGH:         return Opus(profile=Opus.PROFILE_AUDIO_HIGH)
        else:                                         return Opus(profile=Opus.PROFILE_VOICE_MEDIUM)
"""
            require(old_get_codec, text, "Telephony get_codec Codec2 guard")
            text = text.replace(old_get_codec, new_get_codec)
            # LXST declares destination-type interest via Reticulum.get_instance()
            # unguarded; skip it when no instance exists so Telephone() still
            # constructs in bare environments.
            unguarded_wants = '        RNS.Reticulum.get_instance().wants_destination_type(f"{APP_NAME}.{PRIMITIVE_NAME}")\n'
            guarded_wants = (
                '        _reticulum_instance = RNS.Reticulum.get_instance()\n'
                '        if _reticulum_instance is not None:\n'
                '            _reticulum_instance.wants_destination_type(f"{APP_NAME}.{PRIMITIVE_NAME}")\n'
            )
            require(unguarded_wants, text, "Telephony Reticulum.get_instance guard")
            text = text.replace(unguarded_wants, guarded_wants)
            data = text.encode("utf-8")
        elif item.filename.endswith(".dist-info/METADATA"):
            text = data.decode("utf-8")
            text = text.replace("Requires-Dist: numpy>=2.3.4", "Requires-Dist: numpy==${NUMPY_VERSION}")
            text = text.replace("Requires-Dist: cffi==1.15.1", "Requires-Dist: cffi>=1.15.1")
            # LXST pins cffi>=2.0.0. Chaquopy Android may resolve older
            # cffi wheels, so keep the lower bound flexible like prior releases.
            text = text.replace("Requires-Dist: cffi>=2.0.0", "Requires-Dist: cffi>=1.15.1")
            data = text.encode("utf-8")
        elif item.filename.endswith(".dist-info/RECORD"):
            # Stripped desktop binaries must also leave RECORD: Chaquopy's
            # pip_install trusts RECORD paths when moving pure requirements
            # into the common tree and fails on entries missing from the
            # archive.
            record_text = data.decode("utf-8")
            rows_out = io.StringIO()
            writer = csv.writer(rows_out, lineterminator="\n")
            for row in csv.reader(io.StringIO(record_text)):
                if not row or not row[0]:
                    continue
                if is_desktop_binary(row[0]):
                    continue
                writer.writerow(row)
            data = rows_out.getvalue().encode("utf-8")
        zout.writestr(item, data)

if len(applied) < 5:
    raise SystemExit(f"LXST patch incomplete, only applied: {applied}")
if not stripped:
    raise SystemExit("LXST desktop binary strip matched nothing; upstream layout changed")
print(f"LXST patch applied {len(applied)} patches, stripped {len(stripped)} desktop binaries")

PY

    # Cross-compile LXST Filters.c with the NDK into per-ABI wheels carrying
    # LXST/filterlib.so so find_spec("LXST.filterlib") resolves on Android
    # instead of attempting a runtime source compile.
    "${VENV_DIR}/bin/python" \
        "${ROOT_DIR}/scripts/build-android-lxst-filterlib.py" \
        --out-dir "${OUT_DIR}" \
        --abis "${ABI_LIST}" \
        --api "${API_LEVEL}" \
        --version "${LXST_VERSION}" \
        --lxst-wheel "${PATCHED_LXST_WHEEL}"
fi

if [[ -z "${ONLY_RECIPES}" ]]; then
    echo "Fetching bleak ${BLEAK_VERSION} pure-python wheel"
    BLEAK_TMP_DIR="$(mktemp -d)"

    "${VENV_DIR}/bin/pip" download \
        --only-binary=:all: \
        --no-deps \
        "bleak==${BLEAK_VERSION}" \
        --dest "${BLEAK_TMP_DIR}" \
        --index-url https://pypi.org/simple

    BLEAK_WHEEL="$(resolve_downloaded_wheel "${BLEAK_TMP_DIR}" bleak "${BLEAK_VERSION}")"
    PATCHED_BLEAK_WHEEL="${OUT_DIR}/bleak-${BLEAK_VERSION}-py3-none-any.whl"

    # Android uses bleak's p4android backend (pyjnius). The platform-specific
    # backend requirements (dbus-fast on Linux, pyobjc on macOS, winrt on
    # Windows) are useless on Android and dbus-fast has no Android wheel, so
    # strip them from the wheel metadata before bundling.
    "${VENV_DIR}/bin/python" - <<PY
import zipfile
from pathlib import Path

src = Path("${BLEAK_WHEEL}")
dst = Path("${PATCHED_BLEAK_WHEEL}")

def keep(line):
    if not line.startswith("Requires-Dist:"):
        return True
    return "sys_platform ==" not in line

with zipfile.ZipFile(src, "r") as zin, zipfile.ZipFile(dst, "w", compression=zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename.endswith(".dist-info/METADATA"):
            text = data.decode("utf-8")
            text = "\n".join(line for line in text.splitlines() if keep(line)) + "\n"
            data = text.encode("utf-8")
        zout.writestr(item, data)
PY

    rm -rf "${BLEAK_TMP_DIR}"

    if ! ls "${PATCHED_BLEAK_WHEEL}" >/dev/null 2>&1; then
        echo "Expected bleak-${BLEAK_VERSION}-py3-none-any.whl in ${OUT_DIR}" >&2
        exit 1
    fi

    echo "Fetching httpx[http2] ${HTTPX_VERSION} pure-python wheels (and deps)"
    HTTPX_TMP_DIR="$(mktemp -d)"
    "${VENV_DIR}/bin/pip" download \
        --only-binary=:all: \
        "httpx[http2]==${HTTPX_VERSION}" \
        --dest "${HTTPX_TMP_DIR}" \
        --index-url https://pypi.org/simple

    HTTPX_WHEEL="$(resolve_downloaded_wheel "${HTTPX_TMP_DIR}" httpx "${HTTPX_VERSION}")"
    cp -f "${HTTPX_WHEEL}" "${OUT_DIR}/"
    # Vendor transitive pure-python deps so offline/find-links builds resolve.
    for dep_wheel in "${HTTPX_TMP_DIR}"/*.whl; do
        base="$(basename "${dep_wheel}")"
        if [[ "${base}" == httpx-* ]]; then
            continue
        fi
        cp -f "${dep_wheel}" "${OUT_DIR}/"
    done
    rm -rf "${HTTPX_TMP_DIR}"

    if ! resolve_downloaded_wheel "${OUT_DIR}" httpx "${HTTPX_VERSION}" >/dev/null 2>&1; then
        echo "Expected httpx-${HTTPX_VERSION} wheel in ${OUT_DIR}" >&2
        exit 1
    fi
    for required_prefix in httpcore- h2- h11- anyio- hpack- hyperframe-; do
        if ! ls "${OUT_DIR}/${required_prefix}"*.whl >/dev/null 2>&1; then
            echo "Expected ${required_prefix}*.whl in ${OUT_DIR} (httpx[http2] dependency)" >&2
            exit 1
        fi
    done

    vendor_aioquic_pure_python_deps

    echo "Building usbserial4a ${USBSERIAL4A_VERSION} wheel from sdist"
    # usbserial4a ships an sdist only and Chaquopy's pip no longer builds
    # sdists during the cross install, so a prebuilt wheel must be vendored.
    "${VENV_DIR}/bin/pip" wheel \
        --no-deps \
        --no-binary usbserial4a \
        "usbserial4a==${USBSERIAL4A_VERSION}" \
        --wheel-dir "${OUT_DIR}" \
        --index-url https://pypi.org/simple

    if ! ls "${OUT_DIR}/usbserial4a-${USBSERIAL4A_VERSION}-py3-none-any.whl" >/dev/null 2>&1; then
        echo "Expected usbserial4a-${USBSERIAL4A_VERSION}-py3-none-any.whl in ${OUT_DIR}" >&2
        exit 1
    fi
fi

if [[ -n "${ONLY_RECIPES}" && " ${ONLY_RECIPES//,/ } " == *" aioquic-1.7 "* ]]; then
    vendor_aioquic_pure_python_deps
fi

if [[ "${PATCH_RNS}" == "1" && -z "${ONLY_RECIPES}" ]]; then
    echo "Fetching and patching rns ${RNS_VERSION} for Android"
    RNS_TMP_DIR="$(mktemp -d)"

    "${VENV_DIR}/bin/pip" download \
        --only-binary=:all: \
        --no-deps \
        "rns==${RNS_VERSION}" \
        --dest "${RNS_TMP_DIR}" \
        --index-url https://pypi.org/simple

    RNS_WHEEL="$(resolve_downloaded_wheel "${RNS_TMP_DIR}" rns "${RNS_VERSION}")"
    PATCHED_RNS_WHEEL="${OUT_DIR}/rns-${RNS_VERSION}-py3-none-any.whl"

    # RNS's Android-specific RNodeInterface calls RNS.panic() (os._exit) when
    # usbserial4a/jnius aren't importable, even for RNode over TCP, which
    # needs neither. Since Reticulum.py also panics on any exception raised
    # from an interface's __init__, the fix is to never raise/panic there:
    # leave serial/bt_manager as None and let the transport-specific code
    # (open_port/configure_device) fail into RNodeInterface's own existing
    # reconnect-loop instead of crashing the whole app.
    "${VENV_DIR}/bin/python" - <<PY
import zipfile
from pathlib import Path

src = Path("${RNS_WHEEL}")
dst = Path("${PATCHED_RNS_WHEEL}")

start_marker = (
    "        import importlib.util\n"
    "        if RNS.vendor.platformutils.is_android():\n"
)
end_marker = (
    '            raise SystemError("Android-specific interface was used on non-Android OS")\n'
)

new_block = '''        import importlib.util
        serial = None
        self.bt_manager = None
        self.bt_target_device_name = target_device_name
        self.bt_target_device_address = target_device_address
        if RNS.vendor.platformutils.is_android():
            self.on_android  = True
            if importlib.util.find_spec('usbserial4a') != None:
                if importlib.util.find_spec('jnius') == None:
                    RNS.log("Could not load jnius API wrapper for Android. USB serial and classic Bluetooth are unavailable for "+str(name)+".", RNS.LOG_ERROR)
                    RNS.log("This probably means you are trying to use an USB-based interface from within Termux or similar, or", RNS.LOG_ERROR)
                    RNS.log("that the running app does not bundle jnius. RNode over TCP is not affected by this.", RNS.LOG_ERROR)

                else:
                    from usbserial4a import serial4a as serial
                    self.parity = "N"

                    if allow_bluetooth:
                        try:
                            self.bt_manager = AndroidBluetoothManager(
                                owner = self,
                                target_device_name = self.bt_target_device_name,
                                target_device_address = self.bt_target_device_address
                            )
                        except Exception as e:
                            RNS.log("Could not initialise classic Bluetooth support: "+str(e), RNS.LOG_ERROR)
                            self.bt_manager = None

            else:
                RNS.log("Could not load USB serial module for Android. USB serial RNode transport is unavailable for "+str(name)+".", RNS.LOG_ERROR)
                RNS.log("You can install this module by issuing: pip install usbserial4a", RNS.LOG_ERROR)
        else:
            raise SystemError("Android-specific interface was used on non-Android OS")
'''

bt_enabled_marker = '''    def bt_enabled(self):
        return self.bt_adapter.getDefaultAdapter().isEnabled()
'''
bt_enabled_new = '''    def bt_enabled(self):
        try:
            adapter = self.bt_adapter.getDefaultAdapter()
            return adapter != None and adapter.isEnabled()
        except Exception:
            return False
'''

# Paired devices can carry a null name (BLE-only or partially populated
# bonding records). An unguarded .lower() kills device enumeration, so the
# manager reports "no suitable bluetooth devices" forever.
get_name_replacements = [
    (
        "if device.getName().lower() == self.target_device_name.lower():",
        'if str(device.getName() or "").lower() == self.target_device_name.lower():',
    ),
    (
        'if device.getName().lower().startswith("rnode "):',
        'if str(device.getName() or "").lower().startswith("rnode "):',
    ),
    (
        "if device.getName().lower() == self.target_name.lower():",
        'if str(device.getName() or "").lower() == self.target_name.lower():',
    ),
    (
        'if device.getName().startswith("RNode "):',
        'if str(device.getName() or "").startswith("RNode "):',
    ),
]

# getBondedDevices() needs BLUETOOTH_CONNECT on API 31+. A denied grant raises
# SecurityException, which propagates out of open_port and the BLE connection
# thread, leaving the interface offline with no retry path. It also returns a
# java.util.Set, which pyjnius does not iterate, so convert it to a list.
paired_devices_marker = '''    def get_paired_devices(self):
        if self.bt_enabled():
            return self.bt_adapter.getDefaultAdapter().getBondedDevices()
'''
paired_devices_new = '''    def get_paired_devices(self):
        if self.bt_enabled():
            try:
                devices = self.bt_adapter.getDefaultAdapter().getBondedDevices()
                return list(devices.toArray())
            except Exception as e:
                RNS.log("Could not query paired Bluetooth devices: "+str(e), RNS.LOG_ERROR)
                return []
'''

def patch_rnode_interface(data):
    text = data.decode("utf-8")
    start_idx = text.index(start_marker)
    end_idx = text.index(end_marker, start_idx) + len(end_marker)
    text = text[:start_idx] + new_block + text[end_idx:]
    # getDefaultAdapter() returns null on devices without Bluetooth and every
    # Bluetooth call can raise SecurityException when the runtime permission
    # was denied. An unhandled raise here would kill the connection thread.
    if bt_enabled_marker not in text:
        raise SystemExit("bt_enabled marker not found in RNodeInterface.py")
    text = text.replace(bt_enabled_marker, bt_enabled_new, 1)
    for marker, replacement in get_name_replacements:
        if marker not in text:
            raise SystemExit("getName marker not found in RNodeInterface.py: " + marker)
        # The target_device_name match appears in both the address-with-name
        # and name-only branches, so replace every occurrence.
        text = text.replace(marker, replacement)
    if paired_devices_marker not in text:
        raise SystemExit("get_paired_devices marker not found in RNodeInterface.py")
    text = text.replace(paired_devices_marker, paired_devices_new, 1)
    return text.encode("utf-8")

patched_target = "RNS/Interfaces/Android/RNodeInterface.py"
found = False
with zipfile.ZipFile(src, "r") as zin, zipfile.ZipFile(dst, "w", compression=zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename == patched_target:
            data = patch_rnode_interface(data)
            found = True
        zout.writestr(item, data)

if not found:
    raise SystemExit(f"Could not find {patched_target} in {src}")
PY

    rm -rf "${RNS_TMP_DIR}"

    if ! ls "${PATCHED_RNS_WHEEL}" >/dev/null 2>&1; then
        echo "Expected rns-${RNS_VERSION}-py3-none-any.whl in ${OUT_DIR}" >&2
        exit 1
    fi
fi

fix_wheel_libpython_needed() {
    local wheel="$1"
    local python_soname="$2"
    PYTHON_SONAME="${python_soname}" "${VENV_DIR}/bin/python" - "${wheel}" <<'PY'
import os
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

wheel = Path(sys.argv[1])
old_soname = "libpython3.so"
new_soname = os.environ["PYTHON_SONAME"]

def patch_so(data):
    with tempfile.NamedTemporaryFile(suffix=".so", delete=False) as handle:
        handle.write(data)
        so_path = handle.name
    try:
        result = subprocess.run(
            ["patchelf", "--print-needed", so_path],
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            return None
        needed = result.stdout.split()
        changed = False
        if old_soname in needed:
            subprocess.run(
                ["patchelf", "--replace-needed", old_soname, new_soname, so_path],
                check=True,
            )
            changed = True
        if not any(entry.startswith("libpython") for entry in needed):
            # Maturin/abi3 builds (e.g. cryptography's _rust.so) can emit an
            # extension whose Py* symbols stay undefined with no libpython
            # DT_NEEDED entry at all. Chaquopy's importer then fails with
            # "cannot locate symbol PyModule_Type", so link libpython the
            # same way every other Chaquopy wheel does.
            try:
                syms = subprocess.run(
                    ["readelf", "--dyn-syms", so_path],
                    capture_output=True,
                    text=True,
                )
            except OSError:
                syms = None
            if syms is not None and syms.returncode == 0:
                has_py_undef = False
                for line in syms.stdout.splitlines():
                    if " UND " not in line:
                        continue
                    symbol = line.split()[-1].split("@", 1)[0]
                    if symbol.startswith("Py") or symbol.startswith("_Py"):
                        has_py_undef = True
                        break
                if has_py_undef:
                    subprocess.run(
                        ["patchelf", "--add-needed", new_soname, so_path],
                        check=True,
                    )
                    changed = True
        if not changed:
            return None
        return Path(so_path).read_bytes()
    finally:
        Path(so_path).unlink(missing_ok=True)

changed = False
tmp = wheel.with_suffix(".tmp.whl")
with zipfile.ZipFile(wheel, "r") as zin, zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED) as zout:
    for item in zin.infolist():
        data = zin.read(item.filename)
        if item.filename.endswith(".so"):
            patched = patch_so(data)
            if patched is not None:
                data = patched
                changed = True
        zout.writestr(item, data)

if changed:
    tmp.replace(wheel)
    print(f"Fixed libpython linkage ({old_soname} -> {new_soname}) in {wheel.name}")
else:
    tmp.unlink(missing_ok=True)
PY
}

CUSTOM_RECIPES_DIR="${ROOT_DIR}/android/chaquopy-recipes"
ONLY_RECIPES_FILTER=""
if [[ -n "${ONLY_RECIPES}" ]]; then
    ONLY_RECIPES_FILTER=" ${ONLY_RECIPES//,/ } "
fi
if [[ -d "${CUSTOM_RECIPES_DIR}" ]]; then
    echo "Building custom Android recipes from ${CUSTOM_RECIPES_DIR}"
    # Order recipes so host requirements on sibling custom recipes build first
    # (e.g. chaquopy-libogg/chaquopy-libopus before chaquopy-libopusfile).
    # Glob order alone is locale-dependent, so sort topologically.
    mapfile -t ORDERED_RECIPES < <("${VENV_DIR}/bin/python" - "${CUSTOM_RECIPES_DIR}" <<'PYORDER'
import re
import sys
from pathlib import Path

recipes_dir = Path(sys.argv[1])
entries = {}
for recipe in sorted(recipes_dir.iterdir()):
    if not recipe.is_dir():
        continue
    meta_path = recipe / "meta.yaml"
    if not meta_path.is_file():
        entries[recipe.name] = (recipe.name, [])
        continue
    meta = meta_path.read_text()
    name_match = re.search(r'(?m)^\s*name:\s*"?(.*?)"?\s*$', meta)
    package = name_match.group(1) if name_match else recipe.name
    host_block = re.search(r'(?ms)^\s*host:\s*\n((?:\s+-[^\n]+\n?)*)', meta)
    hosts = []
    if host_block:
        for line in host_block.group(1).splitlines():
            dep = re.match(r'\s+-\s*"?([A-Za-z0-9_.+-]+?)"?(?:\s|$)', line)
            if dep:
                hosts.append(dep.group(1))
    entries[recipe.name] = (package, hosts)

by_package = {pkg: recipe for recipe, (pkg, _hosts) in entries.items()}
ordered = []
visiting = set()
done = set()

def visit(recipe):
    if recipe in done:
        return
    if recipe in visiting:
        raise SystemExit(f"dependency cycle involving {recipe}")
    visiting.add(recipe)
    for host in entries[recipe][1]:
        dep_recipe = by_package.get(host)
        if dep_recipe and dep_recipe != recipe:
            visit(dep_recipe)
    visiting.discard(recipe)
    done.add(recipe)
    ordered.append(recipe)

for recipe in entries:
    visit(recipe)
for recipe in ordered:
    print(str(recipes_dir / recipe))
PYORDER
)
    for RECIPE_SRC in "${ORDERED_RECIPES[@]}"; do
        if [[ ! -d "${RECIPE_SRC}" ]]; then
            continue
        fi

        RECIPE_NAME="$(basename "${RECIPE_SRC}")"
        if [[ -n "${ONLY_RECIPES_FILTER}" && "${ONLY_RECIPES_FILTER}" != *" ${RECIPE_NAME} "* ]]; then
            echo "Skipping recipe ${RECIPE_NAME} (not in --only-recipes list)"
            continue
        fi
        RECIPE_DST="${PYPIDIR}/packages/${RECIPE_NAME}-local"
        rm -rf "${RECIPE_DST}"
        mkdir -p "${RECIPE_DST}"
        cp -a "${RECIPE_SRC}/." "${RECIPE_DST}/"

        read -r PACKAGE_NAME PACKAGE_VERSION < <("${VENV_DIR}/bin/python" - <<PY
from pathlib import Path
import re
meta = Path("${RECIPE_DST}/meta.yaml").read_text()
name = re.search(r'(?m)^\\s*name:\\s*"?(.*?)"?\\s*$', meta)
version = re.search(r'(?m)^\\s*version:\\s*"?(.*?)"?\\s*$', meta)
if not name or not version:
    raise SystemExit("Failed parsing name/version from meta.yaml")
print(name.group(1), version.group(1))
PY
)

        echo "Building ${PACKAGE_NAME} ${PACKAGE_VERSION} from recipe ${RECIPE_NAME}"
        for abi in ${ABI_LIST//,/ }; do
            abi_tag="${abi//-/_}"
            if [[ "${PACKAGE_NAME}" == "cffi" ]]; then
                cache_chaquopy_libffi_for_abi "${abi}"
            fi
            echo "Building ${PACKAGE_NAME} ${PACKAGE_VERSION} for ${abi}"
            "${VENV_DIR}/bin/python" "${PYPIDIR}/build-wheel.py" \
                --python "${PYTHON_MINOR}" \
                --api-level "${API_LEVEL}" \
                --abi "${abi}" \
                "${RECIPE_DST}"

            shopt -s nullglob
            wheels=("${PYPIDIR}/dist/${PACKAGE_NAME}/"*android_"${API_LEVEL}_${abi_tag}".whl)
            shopt -u nullglob
            if [[ ${#wheels[@]} -eq 0 ]]; then
                echo "Missing wheel output for ${PACKAGE_NAME} ${PACKAGE_VERSION} ${abi}" >&2
                exit 1
            fi
            for built_wheel in "${wheels[@]}"; do
                cp -f "${built_wheel}" "${OUT_DIR}/"
                fix_wheel_libpython_needed "${OUT_DIR}/$(basename "${built_wheel}")" "libpython${PYTHON_MINOR}.so"
            done
        done

        if [[ "${PACKAGE_NAME}" == "cryptography" ]]; then
            "${VENV_DIR}/bin/python" - <<PY
import zipfile
from pathlib import Path

version = "${PACKAGE_VERSION}"
out_dir = Path("${OUT_DIR}")
for wheel in sorted(out_dir.glob(f"cryptography-{version}-*.whl")):
    tmp = wheel.with_suffix(".tmp.whl")
    with zipfile.ZipFile(wheel, "r") as zin, zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED) as zout:
        for item in zin.infolist():
            data = zin.read(item.filename)
            if item.filename.endswith(".dist-info/METADATA"):
                text = data.decode("utf-8")
                text = text.replace("Requires-Dist: cffi>=2.0.0 ;", "Requires-Dist: cffi>=1.15.1 ;")
                data = text.encode("utf-8")
            zout.writestr(item, data)
    tmp.replace(wheel)
PY
        fi
    done
fi

echo "Done."
echo "Built wheels in: ${OUT_DIR}"
find "${OUT_DIR}" -mindepth 1 -maxdepth 1 -printf '%f\n' | sort
