# 数学工作台 Android · 2026.3 正式版（资料扩充版）

基于 Preview 6 原生 Android 工程源码整理正式化的官方源码工程（Jetpack Compose + 系统 WebView + C++20 JNI 内核）。

## 2026 正式版规格

- **包名**：`com.vincent.mathworkbench.v5preview`
- **版本**：`versionName = "2026.3"`，`versionCode = 40130`
- **桌面应用名**：`数学工作台`（已移除「· 预览」后缀）
- **构建类型**：正式 `Release`（`debuggable = false`，`minifyEnabled = false` 保持稳定性，启用 v2/v3 签名与 zipalign）
- **三套内容模式**：
  1. **正式站**：联网访问 `https://math-developer.rth1.xyz/`（1833 题在线题库，支持 E时代通行证登录与云备份，域名固定以匹配 OIDC 回调白名单）。
  2. **内置完整版**：随 APK 内置的离线单文件网页（1833 题 + 542 闪卡 + 讲义/资料本地资源，飞行模式可用，WASM 主线程运行，支持合并 Preview 3 学习记录）。
  3. **原生离线版**：Compose 原生界面 + C++ JNI 内核（711 题，记录独立存放，支持外观设置与去几何装饰方角风格）。

## 相对 Preview 6 源码的正式化变更

- **源码原生实现 Web 模式目录与路由**：`Portal.kt` 直接实现 `menu()` 优先调用 `window.mwModeMenu()`（失败回退原生列表对话框）与 `/__mw_android_action?target=...` 动作路由（`local` / `root` / `legacy` / `migrate`），不再依赖 apktool 逆向补丁。
- **原生离线版视觉统一**：`HeroArt`/`SubjectMark` 不绘制装饰几何、卡片与按钮圆角归零（保留进度环 `CircleShape`）、渐变统一为同色纯色。
- **内置离线包升级**：内置完整版由 1461 题升级至当前主线 1833 题与 542 闪卡，使用 `__SINGLE_FILE__` 主线程模式构建并通过源码注入 `mwImportP3`，补齐 `brand/`、`trio/` 等静态资源映射。
- **口径清理**：`android-ui.js`、内置 HTML 与关于页统一清理旧预览版本标签及「候选包」残留文案。

## 构建环境要求

- JDK 17（或兼容 JDK 20 运行 Gradle 8.13，字节码目标 17）
- Android SDK Platform `36`、Build Tools `36.0.0`
- NDK `30.0.16248370`、CMake `3.22.1`
- Gradle `8.13`（使用项目根目录 `gradlew` 或本机 `gradle 8.13`）

## 签名与构建命令

为防止误用测试证书发布正式包，Gradle 强制要求通过环境变量提供签名信息（**密钥库与口令绝不提交进仓库**）：

- `PREVIEW_KEYSTORE_PATH`：密钥库文件路径（`.keystore` / `.jks` / PKCS12）
- `PREVIEW_STORE_PASS`：密钥库密码
- `PREVIEW_KEY_PASS`：私钥密码
- `PREVIEW_KEY_ALIAS`：密钥别名（可选，默认 `preview`）

设置环境变量后执行：

```bash
./gradlew :app:assembleRelease :app:lintDebug
```

产物路径：`app/build/outputs/apk/release/app-release.apk`。

若对 APK 内 `sh750/packs/pack-01.bin`、内置单文件等运行 Robolectric 单元测试，可执行：

```bash
./gradlew :app:testDebugUnitTest
```

（注：Robolectric 首次运行需从 Maven Central 拉取 Android SDK 镜像依赖；若内网无法访问，以 `assembleRelease`、APK 验签和 Web 层真浏览器离线门禁为准。）

## 2026.1 更新（网页外观同步）

内置离线网页同步升级至带「晴空 / 青砚 / 星轨」三套配色、数学名言缓飘与名言条的新版网页外观（内置题库保持 1799 题、闪卡 542 张）；修复全局扁平样式中误禁 CSS 动画导致名言不动的问题。

## 2026.3 更新（真题与讲义扩充）

- 新增 34 道浙江大学高数期末 A 卷 OCR LaTeX 主观题（总题库 1799 → 1833），附 SymPy 核验详解与完整 KaTeX 公式。
- 「真题原卷」新增 3 份浙大期末原卷高清 WebP（共 16 页），「资料中心」新增 3 份原卷 PDF 与 31 页期末突击讲义（PDF 原件 + 逐页在线翻阅），离线包同步内置。

## 2026.2 历史更新（题库扩充）

在线与内置离线完整版题库新增宋浩线性代数精选 159 题（纯文本 LaTeX 公式，含 23 道自动判分选择题与完整解析），总题数由 1640 升至 1799（线代 141 → 300）；外观三套配色与名言效果保持 2026.1 正式版规格。
