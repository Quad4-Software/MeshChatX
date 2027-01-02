#!/usr/bin/env bash
# SPDX-License-Identifier: 0BSD
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
VENDOR_DIR="${1:-${ROOT_DIR}/android/vendor}"
JNI_LIBS_DIR="${2:-${ROOT_DIR}/android/app/src/main/jniLibs}"
ABI_LIST="${3:-arm64-v8a,x86_64,armeabi-v7a}"

abi_to_tag() {
    case "$1" in
        arm64-v8a) echo "arm64_v8a" ;;
        x86_64) echo "x86_64" ;;
        armeabi-v7a) echo "armeabi_v7a" ;;
        *) echo "Unsupported ABI: $1" >&2; exit 1 ;;
    esac
}

if [[ ! -d "${VENDOR_DIR}" ]]; then
    echo "Missing vendor directory: ${VENDOR_DIR}" >&2
    exit 1
fi

# wheel prefix -> zip entry -> output soname
LIB_SPECS=(
    "chaquopy_libcodec2|chaquopy/lib/libcodec2.so|libcodec2.so"
    "chaquopy_libogg|chaquopy/lib/libogg.so|libogg.so"
    "chaquopy_libopus|chaquopy/lib/libopus.so|libopus.so"
    "chaquopy_libopusfile|chaquopy/lib/libopusfile.so|libopusfile.so"
    "lxst_filterlib_android|LXST/filterlib.so|liblxst_filterlib.so"
)

for abi in ${ABI_LIST//,/ }; do
    tag="$(abi_to_tag "${abi}")"
    dest_dir="${JNI_LIBS_DIR}/${abi}"
    mkdir -p "${dest_dir}"
    for spec in "${LIB_SPECS[@]}"; do
        wheel_prefix="${spec%%|*}"
        rest="${spec#*|}"
        zip_entry="${rest%%|*}"
        out_name="${rest##*|}"
        lib_wheel="$(find "${VENDOR_DIR}" -maxdepth 1 -type f -name "${wheel_prefix}-*-android_*_${tag}.whl" 2>/dev/null | sort | tail -n 1 || true)"
        if [[ -z "${lib_wheel}" ]]; then
            echo "No ${wheel_prefix} wheel for ${abi} under ${VENDOR_DIR}" >&2
            exit 1
        fi
        if ! unzip -p "${lib_wheel}" "${zip_entry}" > "${dest_dir}/${out_name}" 2>/dev/null || [[ ! -s "${dest_dir}/${out_name}" ]]; then
            echo "Missing ${zip_entry} inside $(basename "${lib_wheel}")" >&2
            exit 1
        fi
        echo "Synced ${dest_dir}/${out_name} from $(basename "${lib_wheel}")"
    done
done
