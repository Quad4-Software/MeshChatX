#!/usr/bin/env bash
# Prepare apt on GitHub Actions Ubuntu runners before any update or install.
#
# GitHub images sometimes point at a regional EC2 mirror. Harden-runner
# blocks hosts that are not on the allow list, and apt then waits on each
# index until the job is cancelled. Point archive entries at the Azure
# mirror the allow list already permits, stop background apt from holding
# the dpkg lock, and bound each fetch so a dead host fails the step.
set -euo pipefail

# shellcheck source=priv.sh disable=SC1091
. "$(dirname "$0")/priv.sh"

apt_root="${MESHCHATX_APT_ROOT:-/etc/apt}"
live_root=0
if [[ "${apt_root}" == "/etc/apt" ]]; then
    live_root=1
fi

run_apt() {
    if [[ "${live_root}" -eq 1 ]]; then
        run_priv "$@"
    else
        "$@"
    fi
}

stop_background_apt() {
    if [[ "${live_root}" -ne 1 ]]; then
        return 0
    fi
    if command -v systemctl >/dev/null 2>&1; then
        run_priv systemctl stop unattended-upgrades.service apt-daily.service \
            apt-daily-upgrade.service >/dev/null 2>&1 || true
        run_priv systemctl disable --now apt-daily.timer apt-daily-upgrade.timer \
            >/dev/null 2>&1 || true
    fi
    run_priv dpkg --configure -a >/dev/null 2>&1 || true
}

rewrite_archive_mirrors() {
    local apt_file
    shopt -s nullglob
    for apt_file in "${apt_root}/sources.list" "${apt_root}/apt-mirrors.txt" \
        "${apt_root}/sources.list.d/"*.sources "${apt_root}/sources.list.d/"*.list; do
        [[ -f "${apt_file}" ]] || continue
        run_apt sed -i \
            -e 's#https\?://[^[:space:]]*archive\.ubuntu\.com/ubuntu#http://azure.archive.ubuntu.com/ubuntu#g' \
            "${apt_file}"
    done
    shopt -u nullglob
}

write_acquire_limits() {
    run_apt mkdir -p "${apt_root}/apt.conf.d"
    run_apt tee "${apt_root}/apt.conf.d/99-meshchatx-ci-timeout" >/dev/null <<'EOF'
Acquire::http::Timeout "20";
Acquire::https::Timeout "20";
Acquire::Retries "2";
Acquire::ForceIPv4 "true";
DPkg::Lock::Timeout "120";
EOF
}

if [[ "${live_root}" -eq 1 ]] && ! command -v apt-get >/dev/null 2>&1; then
    echo "ci: apt-get is not present, skipping Ubuntu mirror prepare"
    exit 0
fi

stop_background_apt
rewrite_archive_mirrors
write_acquire_limits
echo "ci: apt is pinned to azure.archive.ubuntu.com"
