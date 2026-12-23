# shellcheck shell=sh
# Sourced by scripts/ci/*.sh - run commands as root when sudo is missing (e.g. Docker, act).
# Usage: . "$(dirname "$0")/priv.sh"

# /tmp can disappear mid-run on self-hosted runners (tmpfiles cleanup,
# unmounted tmpfs), so never depend on it: mktemp and friends honour
# TMPDIR. Always point TMPDIR at a user-writable per-job dir and
# propagate it to later steps via GITHUB_ENV.
_ci_tmp=""
for _ci_cand in "${RUNNER_TEMP:-}" "${HOME:-}" "${GITHUB_WORKSPACE:-}"; do
    [ -n "${_ci_cand}" ] || continue
    _ci_cand="${_ci_cand}/.meshchatx-ci-tmp"
    if mkdir -p "${_ci_cand}" 2>/dev/null && [ -w "${_ci_cand}" ]; then
        _ci_tmp="${_ci_cand}"
        break
    fi
done
if [ -n "${_ci_tmp}" ]; then
    TMPDIR="${_ci_tmp}"
    export TMPDIR
    [ -n "${GITHUB_ENV:-}" ] && echo "TMPDIR=${TMPDIR}" >> "${GITHUB_ENV}"
    echo "ci: TMPDIR=${TMPDIR}"
else
    echo "ci: WARNING: no writable temp dir available" >&2
fi
unset _ci_cand
unset _ci_tmp

run_priv() {
    if [ "$(id -u)" -eq 0 ]; then
        "$@"
    elif command -v sudo >/dev/null 2>&1; then
        sudo "$@"
    else
        echo "run_priv: need root or sudo for: $*" >&2
        exit 1
    fi
}

_ci_python() {
    if command -v python3 >/dev/null 2>&1; then
        echo python3
        return 0
    fi
    if command -v python >/dev/null 2>&1; then
        echo python
        return 0
    fi
    return 1
}

# Usage: extract_zip <archive> <dest-dir>
extract_zip() {
    _archive="$1"
    _dest="$2"
    _py=""
    mkdir -p "${_dest}"
    if _py="$(_ci_python 2>/dev/null)"; then
        "${_py}" -m zipfile -e "${_archive}" "${_dest}/"
        return 0
    fi
    if command -v unzip >/dev/null 2>&1; then
        unzip -q -o "${_archive}" -d "${_dest}"
        return 0
    fi
    echo "extract_zip: python or unzip required for ${_archive}" >&2
    return 1
}

# Install a single binary onto PATH: /usr/local/bin when writable or
# sudo-able, otherwise ${HOME}/.local/bin exported via GITHUB_PATH.
# Usage: install_tool <src-file> <binary-name>
install_tool() {
    _src="$1"
    _name="$2"
    if [ "$(id -u)" -eq 0 ] || [ -w /usr/local/bin ]; then
        install -m 0755 "${_src}" "/usr/local/bin/${_name}"
        return 0
    fi
    if sudo -n true 2>/dev/null; then
        sudo install -m 0755 "${_src}" "/usr/local/bin/${_name}"
        return 0
    fi
    _dest="${HOME}/.local/bin"
    mkdir -p "${_dest}"
    install -m 0755 "${_src}" "${_dest}/${_name}"
    if [ -n "${GITHUB_PATH:-}" ]; then
        echo "${_dest}" >> "${GITHUB_PATH}"
    fi
    PATH="${_dest}:${PATH}"
    export PATH
}
