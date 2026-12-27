#!/usr/bin/env bash
# Run a thin Playwright smoke suite in CI (backend + Vite dev server).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

export CI=1
export MESHCHAT_SKIP_STORAGE_LOCK=1
export E2E_BACKEND_PORT="${E2E_BACKEND_PORT:-18079}"
export E2E_VITE_HOST="${E2E_VITE_HOST:-127.0.0.1}"
export E2E_VITE_PORT="${E2E_VITE_PORT:-5173}"

# --with-deps assumes an apt-based runner image; self-hosted runners may be
# other distros (e.g. Arch) where it fails. Browser shared libraries are
# expected to already exist on those hosts.
if command -v apt-get >/dev/null 2>&1; then
    bash scripts/ci/github-apt-prepare.sh
    pnpm exec playwright install chromium --with-deps
else
    pnpm exec playwright install chromium
fi

if [[ $# -gt 0 ]]; then
    pnpm exec playwright test "$@"
else
    pnpm exec playwright test \
        tests/e2e/smoke.spec.js \
        tests/e2e/live-mesh.spec.js \
        tests/e2e/exploratory.spec.js \
        tests/e2e/exploratory-interactions.spec.js \
        tests/e2e/personas.spec.js \
        tests/e2e/accessibility.spec.js \
        tests/e2e/mobile-crawl.spec.js
fi
