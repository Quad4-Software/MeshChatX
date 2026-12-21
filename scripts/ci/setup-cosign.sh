#!/bin/sh
# Install cosign from GitHub releases with SHA256 verification.
# Usage: setup-cosign.sh [version]
set -eu

# shellcheck source=priv.sh disable=SC1091
. "$(dirname "$0")/priv.sh"

COSIGN_VERSION="${1:-3.1.7}"

ARCH="$(uname -m)"
case "$ARCH" in
    x86_64)  ARCH="amd64" ;;
    aarch64) ARCH="arm64" ;;
    *)       echo "Unsupported architecture: $ARCH" >&2; exit 1 ;;
esac

BASE_URL="https://github.com/sigstore/cosign/releases/download/v${COSIGN_VERSION}"
BINARY="cosign-linux-${ARCH}"
CHECKSUMS_URL="${BASE_URL}/cosign_checksums.txt"

# GitHub release downloads intermittently return 5xx; retry transient
# failures including HTTP/2 stream resets (--http1.1 + --retry-all-errors).
_fetch() {
    curl -fsSL --http1.1 \
        --retry 8 \
        --retry-all-errors \
        --retry-delay 4 \
        --retry-max-time 240 \
        --connect-timeout 20 \
        --max-time 300 \
        "$@"
}

workdir="$(mktemp -d)"
trap 'rm -f "$workdir/cosign" "$workdir/checksums" && rmdir "$workdir"' EXIT
_fetch "$CHECKSUMS_URL" -o "$workdir/checksums"
_fetch "${BASE_URL}/${BINARY}" -o "$workdir/cosign"

EXPECTED="$(awk -v file="$BINARY" '$2 == file {print $1}' "$workdir/checksums")"
ACTUAL="$(sha256sum "$workdir/cosign" | awk '{print $1}')"
if [ -z "$EXPECTED" ] || [ "$EXPECTED" != "$ACTUAL" ]; then
    echo "SHA256 verification failed for ${BINARY}" >&2
    exit 1
fi

install_tool "$workdir/cosign" cosign
cosign version
