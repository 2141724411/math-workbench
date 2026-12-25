# 因为热爱 · 所以数学

**高等数学工作台 · 数学一**

> 一个完全离线、打开就能学的随身高数教室。不登录、不联网、不付费，数据只留在你自己的设备里。

作者：**李汶泽（文森特）** ｜ 当前开发版本：**v4.0.0-rc.1（候选版 · 待真机验收）** ｜ 线上稳定版：**v3.0.0**

> **RC 边界声明**：v4.0.0-rc.1 在本地独立分支 `refactor/cpp-core` 构建与验证，**尚未替代线上 v3.0**。未经真机安装、启动、数据迁移与离线验证前，不推送远端、不覆盖 Release 与下载渠道。

---

## V4.0 架构重构（C++20 内核 + Preact UI + KaTeX）

V4.0 吸取 v3.2 仓促改动导致 WebView 启动闪退的教训（详见 [CHANGELOG.md](CHANGELOG.md)），对工程底座做分层重构：

- **C++20 统一计算与状态内核（`cpp/`）**：业务状态机、错题掌握度判定、模拟考评分、数据迁移与持久化编解码放在 C++ 核心中，通过稳定 C ABI（`mc_abi_version` / `mc_create` / `mc_destroy` / `mc_dispatch`）与统一 JSON 信封 `{ ok, rev, data | error }` 通信。
  - 浏览器 / PWA：编译为 **WebAssembly**（Web Worker 中运行，不阻塞 UI）；
  - 离线单文件 HTML（`file://`）：同一 WASM 内核在主线程直接驱动（规避 `file://` 下 Worker 限制）；
  - Android：通过 **JNI `libmathcore.so`**（`arm64-v8a` / `armeabi-v7a` / `x86_64` 三 ABI）调用，UTF-16 ↔ 标准 UTF-8（含 emoji 代理对）双向转换。
- **侧栏与导航体验**：14 个侧栏入口与移动端底部 Tab 统一使用 **4 字中文标签**；桌面折叠窄栏显示「图标 + 4 字」，手机抽屉不受折叠状态影响始终显示完整解释。
- **全站公式零裸露**：内容管线内置离线裸公式转换器（`tools/content-pipeline/math-text.mjs`），把正文中未包 `$` 的分式、次幂、积分、极限等统一编译成 KaTeX AST（10797 个数学节点严检 0 错误、裸公式转换 0 回退）。
- **模拟考场闭卷与整卷复盘**：考试期间选项可无限次修改、不提前亮答案、不自动跳题；交卷后由 C++ 计分并保存整卷快照（`mocklast`），整张卷子全部展开对照答案与解析，刷新不丢，支持筛选、自评回写与错题一键入错题本。
- **TypeScript + Preact UI（`src/`）**：只负责视图与交互，不直接改状态规则；数学公式全部由 **KaTeX 0.19.1**（`throwOnError` 严检）渲染，`dangerouslySetInnerHTML` 全项目仅保留 `MathTex` 唯一入口，`eval` / `new Function` 为 0。
- **持久化与旧版迁移**：IndexedDB 主存储 + localStorage 同源快照。APK 沿用 `https://appassets.androidplatform.net` 虚拟 HTTPS 源（与 v3.0 同源，覆盖安装可直接读取 `v2_*` 旧数据），首次启动自动迁移并安全重置旧版不兼容的进行中模考卷。
- **Android 安全与稳定性**：仅 `INTERNET` 基础权限，关闭明文流量（`usesCleartextTraffic=false`），WebView 仅放行应用内本地资源、拦截外部请求；接入 `onRenderProcessGone` 渲染进程异常自恢复、原生 Splash 与 `notifyReady` 握手；NDK 编译强制 `-Wl,-z,max-page-size=16384` 兼容 16KB 页设备。
- **构建工具链锁定**：JDK 17、Gradle 8.13、AGP 8.13.2、Kotlin 2.0.21、NDK r30（30.0.16248370）、Build-Tools 36.0.0、Vite 6 + Preact 10。

### 构建与验证

```bash
pnpm install
pnpm run typecheck        # TypeScript strict 类型检查
pnpm run test:cpp         # C++20 原生单元测试（可另开 MATHCORE_ENABLE_ASAN=ON 跑 ASan/UBSan）
pnpm run content          # 内容管线：Schema 校验 + KaTeX 全量严检（1131 个公式节点 0 错误）
pnpm run build:web        # Web 分包 + Service Worker 预缓存清单（哈希同步）
pnpm run build:single     # 离线单文件 HTML（dist-single/）
pnpm run build:android    # 三 ABI debug/release APK（隔离 GRADLE_USER_HOME，自动强制 JDK 17）
node scripts/verify-apk.mjs  # 证书、签名方案、versionCode、权限、zipalign -P 16、.so 16KB 对齐静态验收
node scripts/verify-all.mjs  # 一键总验收（C++/ASan/tsc/KaTeX/安全审计/Web E2E/APK 静态检查）
```

真机一键冒烟脚本：`bash tools/device-smoke.sh --apk <apk路径> --upgrade-from <v3.0.apk>`（完成覆盖安装、冷启动、截图与 logcat 崩溃扫描）。

---

## 为什么要做这个网站

刚开始刷高数时，我给自己排了一串练习：从极限、导数、积分，一路啃到无穷级数。后来发现，真正让人崩溃的往往不是某道题不会，而是错题散在十几页草稿纸里、公式要用时翻半天找不到、做完一整套卷却说不清自己到底弱在哪一块。

于是把这串练习、讲义导图、历年原卷和踩过的坑，一点一点装进同一个离线网页。初衷很简单：**别让认真刷题的人，输在资料乱、复盘难上。**

> 「聪明在于勤奋，天才在于积累。」—— 华罗庚

## 它有什么

| 模块 | 内容 |
| --- | --- |
| 自学课堂 | 按数学一全纲编排，逐节讲「为什么学」、拆概念、给必记公式、配例题精讲，学完可标记进度 |
| 考点梳理 | 134 个核心考点，支持跨章定位与掌握度追踪 |
| 知识库 | 94 节结构化知识条目，配合全局搜索（⌘K / Ctrl+K）随手查 |
| 公式速查 | 按章节分类的公式卡，KaTeX 渲染，支持一键检索 |
| 题库练习 | 644 道精选习题（保守查重合并 10 组完全重复题），含经典题解法二、错因归类、收藏与笔记 |
| 期末真题 | 分套真题训练，考后自动汇总薄弱模块 |
| 模拟考场 | 计时组卷、主观题自评后自动跳题、进度本地保存 |
| 真题原卷 | 14 套真题与原卷影印件，按需加载高清大图 |
| 讲义导图 | 考研第 1–7 讲全新 KaTeX 结构化思维导图（简洁主干 + 展开全部 + 考纲筛选）、42 张公式精卡与教材原图对照、13 篇经典公式精编 |
| 闪卡速记 | 自测式记忆卡，按掌握程度安排复现 |
| 错题·收藏 | 错题本、收藏夹、错因分析，按错误类型回看 |
| 考前计划 | 填上考试日期自动生成倒计时与最弱模块主攻计划 |
| 纯净专注模式 | 介绍页主动开启后仅保留「知识库」和「刷题」，零引导、无干扰 |
| 设置与备份 | 一键导出 / 导入全部本地数据，支持重看介绍与教学引导 |

## 界面一览

### 开场与引导

介绍页写清楚作者、做站初衷和一句名言；数学名言飘字**默认关闭**，只有主动打开才会飘。纯净专注模式也在介绍页底部，选了它就零引导直接进工作台；没选则走 5 步教学引导，最后一步是支持作者与共同创作。

<p align="center">
  <img src="screenshots/01-intro.png" width="49%" alt="介绍页：做站初衷、名言开关与纯净专注模式"/>
  <img src="screenshots/02-guide-support.png" width="49%" alt="教学引导最后一步：支持作者与共同创作 QQ"/>
</p>

### 学：课堂、知识库、考点与公式

<p align="center">
  <img src="screenshots/03-study.png" width="49%" alt="自学课堂：章节目录、考前冲刺计划与概念拆解"/>
  <img src="screenshots/04-kb.png" width="49%" alt="知识库：94 节结构化内容"/>
</p>

<p align="center">
  <img src="screenshots/12-outline.png" width="49%" alt="考点梳理：134 个核心考点"/>
  <img src="screenshots/11-formula.png" width="49%" alt="公式速查：KaTeX 渲染的公式卡"/>
</p>

### 练：题库、模拟考场与讲义导图

<p align="center">
  <img src="screenshots/05-bank.png" width="49%" alt="题库练习：644 道精选习题（保守查重合并 10 组完全重复题）"/>
  <img src="screenshots/07-mock.png" width="49%" alt="模拟考场：计时组卷与主观题自评"/>
</p>

<p align="center">
  <img src="screenshots/06-maps.png" width="49%" alt="讲义导图：第 1–4 讲思维导图和公式速查"/>
</p>

### 记：闪卡、成就与备份

<p align="center">
  <img src="screenshots/08-flash.png" width="49%" alt="闪卡速记"/>
  <img src="screenshots/09-settings.png" width="49%" alt="设置与备份：考试日期、一键导出导入"/>
</p>

<p align="center">
  <img src="screenshots/10-about.png" width="49%" alt="关于与成就"/>
</p>

## 下载与安装（版本边界说明）

| 渠道 | 当前状态 | 说明 |
| --- | --- | --- |
| [在线版（GitHub Pages）](https://2141724411.github.io/math-workbench/) | **v3.0.0（线上正式稳定版）** | 未受 V4 RC 开发影响 |
| Release `v3.0.0` / `downloads/` | **v3.0.0（线上正式稳定版）** | 用户当前正式下载渠道，继续沿用 |
| V4.0.0-rc.1 安卓 APK | **本地候选包（未发布）** | `versionName=4.0.0-rc.1`、`versionCode=40000`，沿用正式签名证书（SHA-256 与 v3.0 相同），支持覆盖安装；**待真机验收通过后才转正式版** |
| V4.0.0-rc.1 离线单文件 HTML | **本地候选产物** | `高数工作台_v4.0-rc.1_离线单文件.html`，内置 WASM 内核、内容与 KaTeX，双击离线可用 |

> **签名密钥说明**：Android 正式签名密钥库与 `keystore.properties` 均已被 `.gitignore` 排除，绝不提交到公开仓库。任何后续正式更新必须沿用同一签名证书，才能让用户覆盖安装而不丢数据。

## 数据备份

错题、收藏、笔记、闪卡、错因、考试日期、模考进度、设置等全部存在本机 IndexedDB 与 localStorage（不联网上传）。APK 与旧版共用 `https://appassets.androidplatform.net` 源，从 v3.0 覆盖安装到 v4.0-rc.1 时自动迁移 `v2_*` 历史记录（若存在旧版未交卷的中途模考卷，会安全清空并提示重新开考，避免旧题型结构不兼容导致白屏）。网页版和 APK 内均保留「一键导出 / 导入备份」。

## 发展事件历史

版本演进与重要事件（含 2026-12-24「公式渲染美化与 v3.2 启动闪退」的完整复盘与回退记录）见 [CHANGELOG.md](CHANGELOG.md)。

## 一起改进

欢迎提 Issue 或 PR。有一手错题、讲义、真题资料，或想一起打磨题库与知识点，可加作者 QQ：**2720389941**。

## 目录结构

```
.
├── cpp/                     # C++20 核心：状态机、迁移、评分、C ABI 与 JNI 桥
├── src/                     # Preact + TypeScript UI、KaTeX 组件、WASM/JNI 路由
├── tools/content-pipeline/  # 内容构建管线：Schema 校验、KaTeX 严检、媒体索引
├── public/                  # 内容 JSON 与本地媒体（构建时生成）
├── scripts/                 # WASM/Android 构建、SW 构建、APK 验收、总验收脚本
├── tests/                   # C++ 单测以外的 UI 冒烟、深层 E2E、Android CDP 测试
├── tools/device-smoke.sh    # 真机一键冒烟测试脚本
├── android/                 # Android 工程（Kotlin + JNI + WebViewAssetLoader）
├── docs/                    # PRD、自执行提示词、ADR 架构决策记录
├── version.json             # 版本、versionCode、releaseStage 与发布门禁约束
├── README.md
└── CHANGELOG.md             # 发展事件历史与事故复盘
```
