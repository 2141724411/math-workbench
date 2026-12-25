#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EMSDK_ROOT="${EMSDK_ROOT:-/root/.codebuddy/toolchains/emsdk}"
source "$EMSDK_ROOT/emsdk_env.sh" >/dev/null
cd "$ROOT"
emcmake cmake -S cpp -B build/wasm -DCMAKE_BUILD_TYPE=Release -G Ninja
cmake --build build/wasm --target mathcore_wasm -j 4
mkdir -p src/core/wasm
cp build/wasm/mathcore.js src/core/wasm/mathcore.js
echo "WASM built -> src/core/wasm/mathcore.js ($(du -h src/core/wasm/mathcore.js | cut -f1))"
