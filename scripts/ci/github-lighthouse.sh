#!/usr/bin/env bash
# CI subset: page smoke + Lighthouse budgets on core routes with simulated data.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

export CI=1
export MESHCHAT_SKIP_STORAGE_LOCK=1
export MESHCHAT_UI_CI=1
# Serve the prebuilt frontend artifact through the backend so smoke, perf,
# heap, and Lighthouse all measure the production bundle. Without this the
# ui config falls back to the Vite dev server, where Vue devtools retention
# inflates listener and DOM-node counts in the heap profile.
export MESHCHAT_UI_PROD=1
export MESHCHAT_LH_SKIP_BUILD="${MESHCHAT_LH_SKIP_BUILD:-0}"
export E2E_BACKEND_PORT="${E2E_BACKEND_PORT:-18079}"
export LH_DEBUG_PORT="${LH_DEBUG_PORT:-9222}"

# --with-deps assumes an apt-based runner image; self-hosted runners may be
# other distros (e.g. Arch) where it fails. Browser shared libraries are
# expected to already exist on those hosts.
if command -v apt-get >/dev/null 2>&1; then
    bash scripts/ci/github-apt-prepare.sh
    pnpm exec playwright install chromium --with-deps
else
    pnpm exec playwright install chromium
fi

pnpm exec playwright test --config playwright.ui.config.js tests/ui/pages.smoke.spec.js
pnpm exec playwright test --config playwright.ui.config.js tests/ui/perf.spec.js
MESHCHAT_HEAP_CYCLES="${MESHCHAT_HEAP_CYCLES:-3}" \
    pnpm exec playwright test --config playwright.ui.config.js tests/ui/heap-profile.spec.js
pnpm exec playwright test --config playwright.lighthouse.config.js

# Aggregate perf/heap/lighthouse results, append to metrics history, and fail
# on regressions versus the checked-in baseline. Report-only when no baseline
# exists yet so the check introduces itself gradually.
if [ -f tests/ui/baseline.json ]; then
    node scripts/ui/metrics-check.mjs
else
    node scripts/ui/metrics-check.mjs --report || true
fi
