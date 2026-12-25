#!/usr/bin/env bash
# 构建 V4 Android APK（debug 测试包 + 正式签名 release RC 包）
# 前提：已执行 pnpm content 与 pnpm build:wasm；脚本会先重打 Web dist 再同步进 assets。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [[ -x /opt/jdk17/bin/java ]]; then
  export JAVA_HOME=/opt/jdk17
elif [[ -z "${JAVA_HOME:-}" || ! -x "${JAVA_HOME}/bin/java" ]]; then
  echo "[android] 未找到 /opt/jdk17，使用当前 JAVA_HOME=$JAVA_HOME（建议 JDK 17）" >&2
fi
export JAVA_HOME

# 避开机器上可能损坏的全局 ~/.gradle/init.gradle，使用项目隔离的 GRADLE_USER_HOME
export GRADLE_USER_HOME="${GRADLE_USER_HOME:-$ROOT/.gradle-home}"
mkdir -p "$GRADLE_USER_HOME"

if [[ -z "${ANDROID_HOME:-}" && -f android/local.properties ]]; then
  SDK_DIR="$(sed -n 's/^sdk.dir=//p' android/local.properties | tail -n1 | sed 's/\\://g; s/\\\\/\\/g')"
  if [[ -n "$SDK_DIR" && -d "$SDK_DIR" ]]; then export ANDROID_HOME="$SDK_DIR"; fi
fi
export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-}}"

echo "[android] JAVA_HOME=$JAVA_HOME"
echo "[android] ANDROID_HOME=${ANDROID_HOME:-<from local.properties>}"
echo "[android] GRADLE_USER_HOME=$GRADLE_USER_HOME"

if [[ ! -f "$ROOT/node_modules/.bin/vite" ]]; then
  echo "[android] 缺少 node_modules，请先运行 pnpm install" >&2
  exit 1
fi

echo "[android] 1/2 构建 Web dist..."
"$ROOT/node_modules/.bin/vite" build --mode web
node "$ROOT/scripts/build-sw.mjs"

echo "[android] 2/2 Gradle assembleDebug + assembleRelease..."
"$ROOT/android/gradlew" -p "$ROOT/android" -g "$GRADLE_USER_HOME" --no-daemon \
  :app:assembleDebug :app:assembleRelease "$@"

echo "[android] 产物："
find "$ROOT/android/app/build/outputs/apk" -name '*.apk' -printf '%p  %s bytes\n' | sort
