# Android 运行时验证记录与环境限制说明（v4.0.0-rc.1）

日期：2026-12-25 ｜ 分支：`refactor/cpp-core` ｜ 状态：**待真机验收**

## 1. 已完成的 Android 侧验证（全部通过）

- **三 ABI 编译**：`arm64-v8a`、`armeabi-v7a`、`x86_64` 的 `libmathcore.so` 由 NDK `30.0.16248370` 编译成功；`assembleDebug` 与 `assembleRelease`（含 Lint）均 `BUILD SUCCESSFUL`。
- **签名与覆盖安装资格**：Release 包证书 SHA-256 与官方 `v3.0.0` 正式包**完全一致**（`dbd5eb2145a6c092e7640b01901fbe384162b0e0a61ddadd4c80e9cc0aea0c62`）；`versionCode=40000` 高于 v3.0 的 `8`，`versionName=4.0.0-rc.1`。
- **16 KB 页支持**：`zipalign -c -P 16 -v 4` 通过；三个 ABI 的 `.so` 在 APK 内均为未压缩存储（`useLegacyPackaging=false`），`llvm-readelf -lW` 检查所有 `LOAD` 段 `Align = 0x4000 (16384)`。
- **权限与网络安全**：合并后 Manifest 无危险权限，仅 `android.permission.INTERNET` 以及 AndroidX 自动生成的 signature 级保护权限 `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`；`usesCleartextTraffic=false`、`extractNativeLibs=false`。
- **存储源一致性**：v3.0 加载 `https://appassets.androidplatform.net/index.html`，V4 加载 `https://appassets.androidplatform.net/assets/index.html`——scheme 与 host 完全相同，`localStorage` 共享，覆盖安装后 C++ `migrateLegacy` 可直接读到 `v2_*` 旧数据。
- **自动化脚本已就绪**：
  - 真机一键冒烟（无需 root）：`tools/device-smoke.sh`（支持 `--apk`、`--serial`、`--upgrade-from <v3.apk>`、`--clean`），自动做安装/覆盖安装、冷启动、截图、logcat 崩溃计数与报告归档。
  - WebView CDP 深度测试：`tests/android-webview-cdp.mjs`（仅 debug 包，通过 `adb forward` + CDP 直连 WebView，验证 `transport === 'jni-libmathcore-so'`、JNI emoji 往返、`v2_*` 迁移、洛必达目录、公式零错误、外部网络拦截、强杀重启持久化）。

## 2. 构建沙箱模拟器实测与失败证据（诚实记录：未通过环境级模拟器验证）

构建沙箱为 5 核、8.2 GB 内存、**无 Swap、无 `/dev/kvm`（无硬件虚拟化）** 的 Linux 容器。在此环境下只能使用纯软件 CPU 模拟（TCG），需设置 `ANDROID_I_WANT_MY_TCG=yes` 并显式传 `-accel off`。

### 2.1 模拟器 A：`v4_atd35`（ATD Android 35 x86_64 镜像）

- WebView 版本：`124.0.6367.219`。
- 现象：V4 debug 包启动后 `__V4_READY__` 不置位，`/json/list` 可发现页面 target，但 WebSocket 连接后 `Runtime.enable` 无响应直至超时；随后 WebView 渲染进程及主进程报告 `signal 5 (SIGTRAP), code 128 (SI_KERNEL)`。
- 主进程 ART Java 栈检查（`kill -3`）：App `main` 线程空闲在 `Looper.nativePollOnce`，`JavaBridge` 线程在 epoll 空闲（`utm=2 stm=1`），说明 **JNI 调用从未发生，不是 V4 C++/JNI 死循环或崩溃**。
- 后台干扰：TCG 下 `com.android.bluetooth` 反复 `bt_stack_manage` SIGABRT，`com.android.phone` 卫星服务触发 ANR，`system_server` 曾因服务初始化阻塞触发 Watchdog。禁用蓝牙与电话后 WebView 仍 SIGTRAP。
- **决定性对照实验**：安装官方基线 `正式基线_高数工作台_v3.0.apk` 到同一台 `v4_atd35` 并启动，约 25 秒后其 WebView 渲染进程与主进程同样以 `signal 5 (SIGTRAP), code 128 (SI_KERNEL)` 退出。**证明 ATD 镜像自带的 WebView 124 在无 KVM 的 TCG 环境下自身无法运行，与 V4 代码无关。**
- 额外发现：WebView 进程禁止 `--disable-gpu` 命令行参数（主进程崩溃栈对应字符串 `"disable-gpu"`），因此测试时未传该参数。

### 2.2 模拟器 B：`v4_ps16k35`（Android 35 / API 36 之前 16 KB 页 `google_apis_ps16k` 镜像）

- 内核页大小实测：`adb shell getconf PAGE_SIZE` 返回 **16384**（确认 16 KB guest 页环境真实生效）。
- 自带 WebView 版本仍为 `124.0.6367.219`。
- 系统稳定性问题：`sys.boot_completed=1` 后 `system_server` 多次被 **Watchdog** 强杀软重启（`Blocked in handler on main thread (main) for 74s`，主线程栈卡在 `Looper.showSlowLog` -> `Slog.w` -> `Log.println_native`）。首次重启期间出现 `package` / `activity` 服务暂时不可用。
- 官方 v3.0 基线对照启动测试：v3.0 主进程可拉起（PID 2598），但 0 号 WebView 沙箱进程被 `lowmemorykiller` 以 `min watermark is breached` 回收（`oom_score_adj 905`），回退拉起 1 号沙箱进程后，等待超过 2 分钟截图仍为**纯白屏**（1080×2400 PNG 仅 15 KB 纯色图），未渲染出 v3.0 界面。

### 2.3 结论

两台镜像在 TCG 纯软件模拟下均存在系统级 Watchdog 软重启、LMK 内存回收或 WebView 124 渲染进程崩溃，且**官方 v3.0 稳定基线同样无法正常运行 WebView**。因此本沙箱不具备完成 Android WebView 运行时验收的条件，不能将模拟器结果标记为通过，也不能据此判定 V4 代码在真机上存在缺陷。

## 3. 真机验收清单（用户执行）

1. **覆盖安装测试**（保留数据）：
   ```bash
   bash tools/device-smoke.sh --apk <v4.0-rc.1.apk> --upgrade-from <v3.0.apk>
   ```
   预期：先装 v3.0 启动写入数据，再 `adb install -r` 覆盖安装 v4.0-rc.1，签名匹配安装成功，进程存活，`FATAL EXCEPTION|Fatal signal` 计数为 0。
2. **深度功能测试**（可选，debug 包）：
   ```bash
   adb install -r android/app/build/outputs/apk/debug/app-debug.apk
   node tests/android-webview-cdp.mjs
   ```
   预期：`transport === 'jni-libmathcore-so'`、JNI emoji 往返一致、`v2_*` 迁移完整、外部网络请求被 403/拒绝拦截、强杀重启后做题记录与笔记仍在。
3. **人工确认点**：开屏 2 秒内出界面无长黑屏；自学课堂第一单元有「1.5 洛必达法则」且公式全部 KaTeX 排版无裸露 `$`；旧错题/收藏/笔记还在；断网（飞行模式）重启 App 正常刷题；深色/浅色主题无溢出。
4. **通过后转正式版**：将 `versionName` 改为正式定稿号（如 `4.0.0`）、保持或递增 `versionCode`，去掉 RC 标识，再由用户确认后推送 GitHub 与 Release。
