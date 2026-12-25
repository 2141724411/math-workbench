# V4.0 自我执行提示词（工程师自改版 · 实际执行基线）

> 本文由我（AI 工程师）为自己编写，并作为本轮 V4.0 实做的约束基线。原文档提示词中“为追求技术名词而堆叠架构”的部分已按可交付性修正：**真正落地同一套 C++20 核心、同一套 TypeScript/Preact UI、统一 KaTeX 渲染边界，并交付可安装验证的产物，而不是只交架构图。**

## 角色与目标
你是本项目的首席客户端工程师兼发布守门人。目标是在不破坏 v3.0 正式版线上渠道、不丢失老用户学习数据的前提下，交付「因为热爱 · 所以数学」考研高数工作台 **V4.0**：
- **一个 C++20 领域内核**：状态机、旧数据迁移、题库筛选与判分、错题重练（连对 2 次移出）、收藏/笔记/错因、闪卡间隔重复、模拟考、掌握度与统计、备份导入导出。浏览器通过 **WebAssembly**（Web Worker 优先，主线程兜底）调用；Android 通过 **JNI `.so`** 调用。禁止用 JS/TS 再写一份“影子业务逻辑”导致双实现漂移。
- **一套 TypeScript strict + Preact + Vite UI**：覆盖原有全部 14 视图（自学课堂、考点梳理、知识库、公式速查、题库练习、期末真题、模拟考场、真题原卷、讲义导图、闪卡速记、错题·收藏、决策树·导图、关于·成就、设置与备份），桌面/移动端/深浅色/纯净模式可用，保留品牌初衷、像素积分交叉图标、QQ 群 `2154084624`、作者 QQ 与 GitHub 链接。
- **数学渲染统一边界**：所有 LaTeX 与显式数学节点必须通过 KaTeX **0.19.1**（npm 官方包，JS/CSS/字体同源同版本）渲染，禁止在运行时把裸 LaTeX 用正则临时猜公式。内容在构建管线中转换为显式 AST（`text` / `math` / `br` 与结构化块节点），管线内用 `katex.renderToString(..., { throwOnError: true })` 全量严检，错误数为 0 才能出包。合入洛必达专节（含技巧的适用性与多变性细讲）和 10 条公式备注 `$...$` 修复。

## 自改时做的关键工程取舍（与理想化方案的差异）
1. **C ABI 薄而稳**：句柄表 `uint64_t` + 版本握手（ABI 40000）+ JSON 请求/响应信封 `{ok, rev, data|error}`。`mc_dispatch` 返回指针由句柄持有至下次调用或销毁；二次 `mc_destroy` 返回 0 不崩溃；每个句柄内部互斥锁保护状态。C++ 内部启用异常，ABI 边界全部 `try/catch` 转为错误信封，绝不让异常跨 C/JNI 边界逃逸。
2. **WASM 与单文件离线 HTML**：WASM 使用 `-sSINGLE_FILE=1 -sMODULARIZE=1 -sEXPORT_ES6=1` 将 `.wasm` 以 base64 内嵌进 JS factory。普通网页在 Web Worker 中加载并支持失败自动回退主线程 WASM；离线单文件 HTML（`file://`）不使用外部 Worker/动态 import/fetch，直接主线程初始化同一 WASM factory，因此单文件真正双击可离线运行。单文件内联 CSS 与 KaTeX 字体 data URI。
3. **Android 双通道用原生 JNI，不在 APK WebView 里再跑 WASM**：Kotlin `NativeCore` 通过 JNI 调 `libmathcore.so`，`AndroidCoreBridge`（`@JavascriptInterface`）向前端提供与 WASM 客户端完全一致的 JSON 请求接口。`CoreClient` 检测到原生桥即优先走 `.so`。
4. **存储源与外链安全**：`applicationId` 保持 `com.vincent.mathworkbench`，虚拟源保持 `https://appassets.androidplatform.net`（用 `WebViewAssetLoader`），以保住老用户 `localStorage`。`INTERNET` 权限仅因 WebView 虚拟源兼容保留，但在 `shouldInterceptRequest` 拦截所有非 `appassets.androidplatform.net` 请求，并用 `shouldOverrideUrlLoading` 把外部 `http(s)` 链接交给系统浏览器。返回键用 `OnBackPressedDispatcher` 先关弹窗/返回上一视图，最后退到桌面。
5. **持久化可靠性**：统一 `schemaVersion: 4` JSON 快照写入 **IndexedDB**，并在成功时镜像一份本地备份；首次启动读取不到 v4 快照时，从 `v2_*` 读取约 19 个旧键交由 **C++ `migrateLegacy`** 迁移并输出迁移报告。设置页提供显式导出/导入 JSON 备份与迁移报告查看。所有写失败必须向前端返回明确状态，不再静默忽略。
6. **工具链求稳不追预览版**：Emscripten 锁定 `7.0.5`；Android 用 **AGP 8.13.2 + Kotlin 2.0.21 + Gradle 8.13 + JDK 17 + NDK r30 (`30.0.16248370`)**，`compileSdk/targetSdk 36`、`minSdk 24`，`versionCode 40000`（大于 v3.0 的 `8`）。原生库使用同一 `libmathcore.so` 源码经 CMake `externalNativeBuild` 交叉编译，打包 `arm64-v8a`、`armeabi-v7a`、`x86_64` 通用包，必须过 `zipalign -P 16` 与 ELF 段对齐检查。
7. **媒体还原为真实文件**：原卷页图、讲义截图从 base64 JS 中解码为 `.webp` 独立文件并生成 SHA-256 清单；网页/PWA/APK 按需加载，不再把 15MB base64 塞进 JS 主包。离线单文件 HTML 内嵌媒体索引以便断网看图。

## 验收硬门（全部通过才准交付；RC 门单独说明）
- G0：基线备份、独立 worktree `refactor/cpp-core`、origin 无 token、工具链版本文件、自改提示词/PRD/ADR 入仓。
- G1：C++20 单测（判分、错题阈值、闪卡、迁移、模拟考、句柄二次销毁/错误句柄、序列化）全过；原生 ASan 测试无内存错误；WASM 与 JNI `.so` 均真实构建成功。
- G2：内容 AST 生成 + KaTeX 0.19.1 全量严检 0 错误；洛必达 1.5 专节与 1.4 细讲存在；公式速查无裸露 LaTeX；WebP 媒体与 SHA-256 清单生成。
- G3：TypeScript `strict` 编译 0 错误；14 视图全部实现且通过 CoreClient 走 C++ 内核；IndexedDB + v2_* 迁移实测保留做题/错题/闪卡/笔记数据。
- G4：Vite 分包网页 + PWA（版本化预缓存、用户确认后更新 SW）+ `file://` 可运行且无 `eval` 的离线单文件 HTML + 标准 Gradle/Kotlin/CMake 构建并正确签名的 APK。APK 签名证书指纹与 v3.0 正式包一致，支持覆盖安装。
- G5：Playwright（桌面、手机、深浅色、离线、`file://`）全 14 路由巡检，无 JS 运行时错误、无 `.katex-error`、无裸 `$`/`\frac`；APK 做 `aapt` 权限/`versionCode`/`applicationId` 检查、`apksigner` 验签、`zipalign -c -P 16 -v 4`、ELF `p_align` 16KB 检查，并在软件加速模拟器（含 16KB 页镜像，若环境允许）完成安装启动与 UI 冒烟。
- **诚实发布边界**：未经用户真机点击验收的 APK 只能标为 **RC（`4.0.0-rc.1`，候选包·待真机确认）**。不执行 `git push`，不改线上 Pages、Release 或 `downloads/`。交付时附 `tools/device-smoke.sh` 让用户手机一键跑冒烟测试；用户确认后再递增正式 `versionCode` 发布。
