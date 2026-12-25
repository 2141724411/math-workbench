#!/usr/bin/env bash
# 真机 / 模拟器一键冒烟验收脚本
# 用法：
#   bash tools/device-smoke.sh                       # 安装并启动 release RC（保留旧数据覆盖安装）
#   bash tools/device-smoke.sh --clean               # 先清除应用数据再安装（全新安装测试）
#   bash tools/device-smoke.sh --upgrade-from <v3.apk>  # 先装 v3.0 启动生成数据，再同签名覆盖安装 v4 RC
#   bash tools/device-smoke.sh --apk <apk路径> --serial <设备序列号>
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APK="$ROOT/android/app/build/outputs/apk/release/app-release.apk"
BASELINE=""
CLEAN=0
SERIAL=""
WAIT_SECS=8

while [[ $# -gt 0 ]]; do
  case "$1" in
    --apk) APK="$2"; shift 2 ;;
    --serial|-s) SERIAL="$2"; shift 2 ;;
    --clean) CLEAN=1; shift ;;
    --upgrade-from) BASELINE="$2"; shift 2 ;;
    --wait) WAIT_SECS="$2"; shift 2 ;;
    *) echo "未知参数: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "${ANDROID_HOME:-}" ]]; then
  LOCAL_SDK="$(sed -n 's/^sdk.dir=//p' "$ROOT/android/local.properties" 2>/dev/null | tail -n1 | sed 's/\\://g')"
  [[ -n "$LOCAL_SDK" && -d "$LOCAL_SDK" ]] && ANDROID_HOME="$LOCAL_SDK"
fi
ADB="${ADB:-${ANDROID_HOME:+$ANDROID_HOME/platform-tools/adb}}"
[[ -x "$ADB" ]] || ADB="$(command -v adb || true)"
[[ -n "$ADB" ]] || { echo "未找到 adb，请安装 Android platform-tools 或设置 ANDROID_HOME" >&2; exit 1; }

A=("$ADB")
[[ -n "$SERIAL" ]] && A+=("-s" "$SERIAL")

echo "[device-smoke] adb 设备列表："
"${A[@]}" devices
[[ -f "$APK" ]] || { echo "APK 不存在: $APK" >&2; exit 1; }

PKG="$("${A[@]}" shell pm list packages com.vincent.mathworkbench 2>/dev/null | tr -d '\r' | grep -x 'package:com.vincent.mathworkbench' | head -n1 | sed 's/package://')"
PKG="${PKG:-com.vincent.mathworkbench}"

if [[ -n "$BASELINE" ]]; then
  echo "[device-smoke] 1) 安装 v3.0 基线包：$BASELINE"
  "${A[@]}" install -r "$BASELINE" || { echo "v3.0 安装失败" >&2; exit 1; }
  "${A[@]}" shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 5
  echo "[device-smoke] 2) 用同签名 v4 RC 覆盖安装（不加 -d，验证 versionCode 升级路径）"
  "${A[@]}" install -r "$APK" || { echo "覆盖安装失败（请检查签名是否一致或 versionCode 是否递增）" >&2; exit 1; }
elif [[ "$CLEAN" == "1" ]]; then
  echo "[device-smoke] 全新安装模式：清除应用数据"
  "${A[@]}" shell pm clear "$PKG" >/dev/null 2>&1 || true
  "${A[@]}" uninstall "$PKG" >/dev/null 2>&1 || true
  "${A[@]}" install "$APK" || { echo "安装失败" >&2; exit 1; }
else
  echo "[device-smoke] 覆盖/安装 APK：$APK"
  "${A[@]}" install -r "$APK" || { echo "安装失败（若设备已存在 debug 后缀不同包名不受影响；若签名冲突请先备份数据）" >&2; exit 1; }
fi

TS="$(date +%Y%m%d-%H%M%S)"
OUT="$ROOT/artifacts/device-$TS"
mkdir -p "$OUT"

echo "[device-smoke] 清空 logcat 并冷启动应用"
"${A[@]}" logcat -c
"${A[@]}" shell am force-stop "$PKG"
"${A[@]}" shell am start -n "$PKG/com.vincent.mathworkbench.MainActivity" >/dev/null

sleep "$WAIT_SECS"
"${A[@]}" exec-out screencap -p > "$OUT/screen.png" 2>/dev/null || true
"${A[@]}" logcat -d -t 800 > "$OUT/logcat.txt" 2>/dev/null || true

PID="$("${A[@]}" shell pidof "$PKG" 2>/dev/null | tr -d '\r')"
FOCUS="$("${A[@]}" shell dumpsys window 2>/dev/null | grep -m1 -E 'mCurrentFocus|mFocusedApp' || true)"
CRASH_COUNT="$(grep -cE 'FATAL EXCEPTION|Fatal signal|SIGABRT|SIGSEGV' "$OUT/logcat.txt" || true)"

cat > "$OUT/report.txt" <<TXT
时间: $TS
APK: $APK ($(stat -c%s "$APK") bytes)
包名: $PKG
进程 PID: ${PID:-<未运行>}
当前焦点: $FOCUS
崩溃/Fatal 日志条数: $CRASH_COUNT
TXT

cat "$OUT/report.txt"
if [[ -n "$PID" && "$CRASH_COUNT" == "0" ]]; then
  echo "[device-smoke] 初步结果：进程存活且未捕获原生崩溃 → $OUT/screen.png"
  exit 0
else
  echo "[device-smoke] 警告：进程未存活或捕获到崩溃日志，请查看 $OUT/logcat.txt" >&2
  grep -E -B2 -A15 'FATAL EXCEPTION|Fatal signal' "$OUT/logcat.txt" | head -n 60 >&2 || true
  exit 1
fi
