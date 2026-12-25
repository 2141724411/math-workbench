# ADR-0001：C++20 共享核心 + 薄 C ABI + 双传输通道

- 状态：已接受（2026-12-25）
- 决策：领域规则只在 `cpp/src/core.cpp` 实现一次。浏览器走 Emscripten WASM（Worker 优先、主线程兜底、单文件内嵌 WASM），Android 走 JNI `.so` 经 Kotlin `@JavascriptInterface` 暴露。传输协议统一为 JSON 字符串信封，句柄 64 位整数、ABI 版本 40000。
- 理由：避免把 WebView 稳定性押在重型跨平台 UI 框架上；保留用户熟悉的 Preact/HTML/CSS UI；把最容易出错的状态迁移、错题/闪卡规则收进可用 ASan 与单测覆盖的强类型内核。
- 后果：JS 侧只保留 UI 状态、路由、KaTeX 渲染、持久化适配与动画，不写第二份判题/SRS/迁移规则；大字段（题目 AST）留在 JS 内容表，C++ 筛选返回 ID 与统计以减少桥接序列化。

# ADR-0002：显式 RichContent AST 与 KaTeX 0.19.1 唯一渲染边界

- 状态：已接受
- 决策：内容构建管线（Node + cheerio）离线把 `$...$`、LaTeX 字段与旧 KB HTML 转成 JSON AST；所有 `math` 节点在管线中用 KaTeX 0.19.1 `renderToString` 严检（`throwOnError: true`），任何失败阻断构建。前端 `<Math>` 组件与 `<Rich>` 组件是唯一调用 KaTeX 的地方，不使用 `dangerouslySetInnerHTML` 拼接未校验 HTML（KaTeX 自身输出除外）。
- 理由：根除 LaTeX 源码裸露和运行时正则误伤普通文本的问题；KaTeX JS/CSS/字体统一来自 `katex@0.19.1` npm 包。
- 说明：旧讲义正文中大量使用 Unicode 记号（如 `f(−x)`、`√`、`→`）的中文自然语言段落被显式标记为 `text` 节点，防止把整段中文塞进 KaTeX 造成乱码；独立公式字段、行内 `$...$`、备注中的数学片段均为 `math` 节点。

# ADR-0003：Android 容器、存储源与 16 KB 对齐

- 状态：已接受
- 决策：Kotlin + `AppCompatActivity`（或 `ComponentActivity` + SplashScreen 兼容主题）+ AndroidX `WebViewAssetLoader` + `core-splashscreen` + `OnBackPressedDispatcher`，关闭 WebView 默认文件访问（`allowFileAccess=false`、`allowContentAccess=false`），网络请求在 `shouldInterceptRequest` 非白名单域名直接拒绝，外链交系统浏览器。`INTERNET` 权限保留用于兼容虚拟源资源加载。
- 对齐：CMake 传递 `-Wl,-z,max-page-size=16384`（NDK r30 默认支持 16 KB），Gradle `packaging.jniLibs.useLegacyPackaging = false` 使 `.so` 在 APK 内不压缩页对齐存储；验收执行 `zipalign -c -P 16 -v 4` 与 `llvm-readelf -lW` 检查 LOAD 段 `0x4000` 对齐。

# ADR-0004：持久化双写与 RC 发布门

- 状态：已接受
- 决策：v4 快照存 IndexedDB，成功后同步 localStorage 备份键 `v4_state_backup`；首次启动无 v4 快照时由 C++ 解析 `v2_*` 并返回迁移报告。PWA 新 SW 不自动 `skipWaiting`，弹条提示用户点击后更新，避免模考中途刷新。
- RC 门：未经用户真机验收一律命名 `4.0.0-rc.1`，versionCode 用 `40000` 保留空间，正式版再定稿；不自动 push 或改线上 `downloads/`。
