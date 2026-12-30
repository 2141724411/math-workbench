#!/usr/bin/env bash
# 编译 C++20 数学内核为 WebAssembly（生成 src/core/wasm/mathcore.js）
# emsdk 查找优先级：
#   1. 外部显式指定且有效的 EMSDK_ROOT（且包含 emsdk_env.sh）
#   2. 当前 PATH 中已激活的 emcmake / emcc（例如已 source emsdk_env.sh）
#   3. 常见安装目录自动探测（/opt/emsdk、~/emsdk、项目内或同级 emsdk/ 等）
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

have_emscripten() {
  command -v emcmake >/dev/null 2>&1 && command -v emcc >/dev/null 2>&1
}

try_source_emsdk() {
  local dir="$1"
  [[ -n "$dir" && -f "$dir/emsdk_env.sh" ]] || return 1
  # emsdk_env.sh 会清除并自行重设 EMSDK_ROOT，也可能引用未初始化变量；
  # 因此临时关闭 nounset，且调用后不得再读取原 EMSDK_ROOT（由局部变量保存传入路径）
  set +u
  source "$dir/emsdk_env.sh" >/dev/null 2>&1 || true
  set -u
  have_emscripten
}

resolved=""
# 1) 外部显式 EMSDK_ROOT 优先（路径无效时不直接报错，继续自动回退探测）
explicit_dir="${EMSDK_ROOT:-}"
if [[ -n "$explicit_dir" && -f "$explicit_dir/emsdk_env.sh" ]]; then
  if try_source_emsdk "$explicit_dir"; then
    resolved="$(cd "$explicit_dir" && pwd)"
  else
    echo "[build-wasm] 提示：EMSDK_ROOT=${explicit_dir} 未能提供可用的 emcmake，继续尝试自动探测..." >&2
  fi
elif [[ -n "$explicit_dir" ]]; then
  echo "[build-wasm] 提示：EMSDK_ROOT=${explicit_dir} 下未找到 emsdk_env.sh，改为自动探测 emsdk..." >&2
fi

# 2) 当前 shell 已激活的 Emscripten 环境
if [[ -z "$resolved" ]] && have_emscripten; then
  resolved="$(dirname "$(command -v emcmake)")"
fi

# 3) 常见安装目录自动探测
if [[ -z "$resolved" ]]; then
  candidates=(
    "/opt/emsdk"
    "${HOME:-/nonexistent}/emsdk"
    "${HOME:-/nonexistent}/.codebuddy/toolchains/emsdk"
    "/usr/local/emsdk"
    "$ROOT/emsdk"
    "$ROOT/../emsdk"
    "/root/.codebuddy/toolchains/emsdk"
  )
  for dir in "${candidates[@]}"; do
    if try_source_emsdk "$dir"; then
      resolved="$(cd "$dir" && pwd)"
      break
    fi
  done
fi

if [[ -z "$resolved" ]] || ! have_emscripten; then
  cat >&2 << 'EOF'
[build-wasm] 未找到 Emscripten SDK (emcc / emcmake)，无法编译 C++ WASM 内核。
请先安装与项目一致的 emsdk 7.0.5（参考 .github/workflows/deploy-pages.yml）：
  git clone --depth 1 https://github.com/emscripten-core/emsdk.git ~/emsdk
  ~/emsdk/emsdk install 7.0.5
  ~/emsdk/emsdk activate 7.0.5
安装后任选一种方式让脚本找到它，再重跑 pnpm run build:wasm：
  1) export EMSDK_ROOT=/你的/emsdk路径
  2) source ~/emsdk/emsdk_env.sh
  3) 或将 emsdk 放在 /opt/emsdk、~/emsdk 或本项目目录内/同级目录的 emsdk/（脚本会自动探测）
EOF
  exit 1
fi

echo "[build-wasm] 使用 emsdk：$resolved"
cd "$ROOT"
emcmake cmake -S cpp -B build/wasm -DCMAKE_BUILD_TYPE=Release -G Ninja
cmake --build build/wasm --target mathcore_wasm -j 4
mkdir -p src/core/wasm
cp build/wasm/mathcore.js src/core/wasm/mathcore.js
echo "WASM built -> src/core/wasm/mathcore.js ($(du -h src/core/wasm/mathcore.js | cut -f1))"
