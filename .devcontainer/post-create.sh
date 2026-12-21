#!/bin/bash
# SPDX-License-Identifier: 0BSD
# Post-create setup for the MeshChatX devcontainer.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

echo "==> Installing pnpm"
npm install -g --ignore-scripts "$(node -p 'require("./package.json").packageManager')"

echo "==> Installing uv"
UV_INSTALL_DIR="$HOME/.local/bin" bash scripts/ci/github-install-uv.sh
export PATH="$HOME/.local/bin:$PATH"

echo "==> Installing Task"
sh scripts/ci/setup-task.sh 3.55.0 || sudo sh scripts/ci/setup-task.sh 3.55.0

echo "==> Installing TinyGo"
sh scripts/ci/setup-tinygo.sh 0.45.0
export PATH="/usr/local/tinygo/bin:$HOME/.local/meshchatx-ci/tinygo/bin:$PATH"

echo "==> Installing Python deps"
uv sync --locked --group dev

echo "==> Installing Node deps"
pnpm install --frozen-lockfile

echo "==> Building WASM artifacts"
node scripts/build-geo-wasm.mjs
node scripts/build-visualiser-wasm.mjs

echo "==> Fetching micron WASM"
node scripts/fetch-micron-wasm.mjs || echo "micron wasm fetch skipped (offline or missing)"

echo ""
echo "Dev container ready. Useful commands:"
echo "  task dev          - run backend + vite"
echo "  task test:quick   - fast test loop"
echo "  task test:ui:selfcheck - crawl all routes"
echo "  npm run typecheck - vue-tsc check"
