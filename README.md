# 因为热爱 · 所以数学

**高等数学工作台 · 数学一**

> 一个完全离线、打开就能学的随身高数教室。不登录、不联网、不付费，数据只留在你自己的设备里。

作者：**李汶泽（文森特）** ｜ 在线网页版本：**v4.6（v4.6.0 · 桌面 v4.4 经典界面 + 手机软件级焕新 + UI 精致度 / 流畅度优化，`versionCode=50600`，功能基线继承 V5.2）** ｜ APK 正式版：**2026.3（versionCode 40130）** ｜ 历史回退：**v5.3.0 / v4.0.0**

## 在哪里用 · 三入口

| 入口 | 地址 | 版本 | 说明 |
|---|---|---|---|
| 在线网页版（桌面 + 手机） | https://2141724411.github.io/math-workbench/ | **v4.6** | 打开即用；电脑回归 v4.4 经典分组侧栏（功能完整保留 V5.2），手机自动进入焕新手机专属版（底部 4 栏、一题一屏左右滑动刷题、安装指引、离线可用） |
| 手机专属直达 | https://2141724411.github.io/math-workbench/mobile.html | **v4.6** | 手机网页规范入口，可安装到手机桌面；电脑打开为 430px 手机机框预览 |
| GitHub 仓库 | https://github.com/2141724411/math-workbench | **v4.6** | 源码、更新日志、[离线单文件与安装包 Release](https://github.com/2141724411/math-workbench/releases) |
| 热铁盒网页 | https://math-developer.rth1.xyz/ | **v4.6** | 国内访问更稳（带 `/about.html` 了解我们页）。热铁盒版构建用 `pnpm run build:rth`、上传用 `pnpm run deploy:rth` |

> 三入口宣传语与可直接复制的文案见 [`PROMO.md`](PROMO.md)。
>
> 个人介绍页（了解我们）：热铁盒 https://math-developer.rth1.xyz/about.html · GitHub Pages https://2141724411.github.io/math-workbench/about.html 。主应用里的入口：引导页「了解我们 · 初衷与新人引导 →」、侧栏「关于我们」页里的同名按钮。源码在 `public/about.html`（配 `about.css`、`about.js`）。

## v4.6 体验升级（UI 精修 + 流畅度优化）

- **视觉精修**：统一设计变量（圆角 / 阴影 / 间距 / 缓动），侧栏、顶栏、按钮、输入框、分段控件、标签、卡片、统计卡统一质感；亮暗双主题同步打磨，按钮 / 题卡 / 弹窗层级更清晰。
- **克制丝滑**：路由切入轻量转场（只动 transform / opacity，约 200ms）、按钮与选项按压反馈、侧栏 / 底部导航指示条、弹窗与 Toast 入场、题图骨架屏与淡入；系统性尊重 `prefers-reduced-motion`。
- **列表与渲染性能**：长列表题卡屏外跳过布局绘制（`content-visibility: auto` + `contain-intrinsic-size`），统一 `content-visibility` / 图片尺寸占位减少布局抖动；手机一题一屏支持跟手横向位移与松手吸附；CSS 样式独立为 `src/styles/v46-polish.css`，不改业务逻辑与数据结构。
- **题库**：同步包含宋浩高数 750（上册）题图题库，总题量 1461 题。
- **宋浩 750 精修**：题图按「题号蓝标 → 下一题 / 下一个原书知识点标题」重切，去掉混入题干的教材知识文字与页边点阵；原书夹在题目之间的 **81 个知识精讲切片**按 40 个原书小节并入自学课堂 ch1 / ch2 / ch3 / ch8（追加在各章目录末尾，如「1.12 宋浩750 · 第1章 第一节 函数」，节内以「原书知识精讲 · 宋浩 750」卡片展示原书切片，可点击放大）。

## v4.5 双端焕新（桌面 v4.4 经典界面回归 + 手机软件级焕新）

- **桌面回归 v4.4 经典 UI（对外 v4.5）**：电脑访问在线网页恢复 v4.4 风格的分组完整侧栏（学习空间 / 训练 / 学习分析 / 系统，21 个功能入口直达，含数字徽标与 E时代登录按钮），不再只有 4 个聚合入口；主区域不再叠 V5 二级胶囊页签。**功能与数据逻辑完整继承 V5.2，学习记录不受影响**。
- **手机统一规范入口**：手机访问主站自动进入 `mobile.html` 手机专属壳（保留 `#/` 路由与 query；带 `code/state/error` 登录回调参数时不跳转以保护 E时代登录回调）；`?desktop=1` 仍可强制桌面版，桌面打开 `mobile.html` 仍为 430px 机框预览。
- **安装到桌面链路重做**：安装事件全局单例缓存（早到事件不丢、一次事件只用一次）；点击安装有 loading 与结果提示（取消、异常、4 秒未弹出系统框都有明确反馈，绝不静默）；图文指南按浏览器分流（微信/QQ、Chrome/Edge、华为荣耀、小米红米、OPPO/vivo、通用安卓、iOS）并附内联菜单示意图与一键复制链接；关闭首页横幅后仍可在「我的 → 设置备份」找到常驻安装入口。
- **返回像 App**：移除与安卓全面屏手势冲突的屏幕左边缘滑动返回；改为顶栏显式返回按钮 + 系统返回手势。修复了浏览器历史与内存栈双轨导致的“系统返回后再返回乱跳/丢参数”问题，支持返回恢复 `viewParams` 与页面滚动位置。
- **版本命名与构建号说明**：对外命名 **v4.5**（`versionName=4.5.0`），`versionCode` 单调递增为 **50400**（不回退）；git tag 为 `v4.5.0`，代表时间线在 v5.2.0 之后的界面回归版本，功能未回退。
- **不变项**：C++20 内核、KaTeX 0.19.1、E时代通行证（OIDC）登录与云同步代码逻辑不变；`schemaVersion = 4` 不变，不迁移学习记录。热铁盒已与在线网页版同步至 v4.6。归档规则见 [`docs/RELEASES.md`](docs/RELEASES.md)，手机说明见 [`docs/MOBILE_WEB.md`](docs/MOBILE_WEB.md)。

---

> **V4.2 在线更新**：网页版已融合教研室授权的《高数不挂科（上）》内容（知识手册 94 → 112 节、自学课堂新增 17 节与开悟笔记/AI 补解）并升级高清图片查看器（修复导图细条），同时按「三件套 → React 同生态框架薄壳 → Django 后端」完成微分重构。APK 安装包仍为 v4.0.0，可在下方 Release 下载。

> **正式发布说明**：V4.0 已完成真机覆盖安装与使用验收并转为正式版。`main` 分支保存完整 V4 源码；GitHub Pages 在线网页从独立 [`gh-pages`](https://github.com/2141724411/math-workbench/tree/gh-pages) 分支加载构建后的静态产物（避免直接托管 Vite 源码入口导致白屏），正式安装包与离线单文件发布在 [Release `v4.0.0`](https://github.com/2141724411/math-workbench/releases/tag/v4.0.0)（GitHub Latest）。旧版 v3.0 完整静态站点保留在 `backup/pages-v3.0` 分支、旧版 APK/HTML 保留在 Release `v3.0.0` 与 `downloads/` 中，可随时一键回退。

---

## V4.2 三层微分架构（三件套基础层 → React 同生态薄壳 → Django 后端）

按「先 HTML+CSS+JavaScript 三件套，再前端框架加速器，最后 Django 后端」的顺序逐层解耦，每层可独立测试：

1. **三件套基础层（`src/core/vanilla/` + `src/styles/vanilla-*.css` + `public/trio/`）**：缩放/锚点/双指计算、hash 路由、localStorage 容错、云备份信封均为原生 `.mjs` 纯函数，零框架依赖，Node 直接跑单测；CSS 设计令牌独立成文件；另有免构建纯三件套实验页 [`/trio/`](https://2141724411.github.io/math-workbench/trio/) 可直接打开学习原生三件套原理。
2. **前端框架薄壳（Preact，React 同 API/Hooks 加速器）**：视图组件与 store 路由只绑定 UI 事件与渲染，计算逻辑委托给 `vanilla/` 纯模块；C++20 WASM 内核继续负责学习状态机、模考评分与错题迁移。
3. **Python Django 后端（`server-django/`）**：接管 E时代通行证 OIDC 登录（PKCE + state + nonce + RS256 验签，form 格式 Token 交换）与学习数据云端备份/恢复（`/api/sync/*`，CSRF 保护、按用户隔离、保留最近 10 版）。同源 Nginx 反代后自动启用；部署在 GitHub Pages 纯静态环境时前端自动隐藏云同步按钮并提示「未检测到登录服务」，本地学习完全不受影响。部署方法见 `server-django/README.md`。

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
- **讲义资源体系 v2 与题库保守查重**：50 张新讲义图逐张核对整理为 **42 张 KaTeX 公式精卡 + 教材原图双层对照**（另 3 张整图参考）与 **第 1–7 讲全新结构化思维导图**，下线旧 85 张截图与网盘脑图 `<pre>`；题库由 654 题保守查重至 **644 题**（合并 10 组完全重复题，C++ 内核 `dedupAlias` 自动迁移做题记录、错题、收藏、笔记与模考存档，防止覆盖安装后丢记录）。
- **TypeScript + Preact UI（`src/`）**：只负责视图与交互，不直接改状态规则；数学公式全部由 **KaTeX 0.19.1**（`throwOnError` 严检）渲染，`dangerouslySetInnerHTML` 全项目仅保留 `MathTex` 唯一入口，`eval` / `new Function` 为 0。
- **持久化与旧版迁移**：IndexedDB 主存储 + localStorage 同源快照。APK 沿用 `https://appassets.androidplatform.net` 虚拟 HTTPS 源（与 v3.0 同源，覆盖安装可直接读取 `v2_*` 旧数据），首次启动自动迁移并安全重置旧版不兼容的进行中模考卷。
- **Android 安全与稳定性**：仅 `INTERNET` 基础权限，关闭明文流量（`usesCleartextTraffic=false`），WebView 仅放行应用内本地资源、拦截外部请求；接入 `onRenderProcessGone` 渲染进程异常自恢复、原生 Splash 与 `notifyReady` 握手；NDK 编译强制 `-Wl,-z,max-page-size=16384` 兼容 16KB 页设备。
- **构建工具链锁定**：JDK 17、Gradle 8.13、AGP 8.13.2、Kotlin 2.0.21、NDK r30（30.0.16248370）、Build-Tools 36.0.0、Vite 6 + Preact 10。

### 构建与验证

```bash
pnpm install
pnpm run typecheck        # TypeScript strict 类型检查
pnpm run test:cpp         # C++20 原生单元测试（可另开 MATHCORE_ENABLE_ASAN=ON 跑 ASan/UBSan）
pnpm run content          # 内容管线：查重门禁 + Schema 校验 + KaTeX 全量严检（10797 个数学节点 0 错误）
pnpm run build:web        # Web 分包 + Service Worker 预缓存清单（哈希同步；GitHub Pages 用这个）
pnpm run build:rth        # 热铁盒版：VITE_OIDC_FILE_SUFFIX=.node.js 构建 + 生成云函数到 dist（auth/*.node.js、api/sync/*.node.js、healthz.node.js、check.html）
pnpm run deploy:rth       # 上传 dist 到热铁盒（RTH_SITE_DOMAIN 定站点，RTH_API_KEY 鉴权）
pnpm run build:single     # 离线单文件 HTML（dist-single/）
pnpm run build:android    # 三 ABI debug/release APK（隔离 GRADLE_USER_HOME，自动强制 JDK 17）
node scripts/verify-apk.mjs  # 证书、签名方案、versionCode、权限、zipalign -P 16、.so 16KB 对齐静态验收
node scripts/verify-all.mjs  # 一键总验收（C++/ASan/tsc/KaTeX/安全审计/Web E2E/APK 静态检查）
```

热铁盒版说明：`build:rth` 必须带 `VITE_OIDC_FILE_SUFFIX=.node.js`（vite.config.ts 注入 `__OIDC_FILE_SUFFIX__`，前端才会请求 `/auth/*.node.js` 与 `/api/sync/*.node.js`）；GitHub Pages 的 `build:web` 不设这个变量。OIDC Client Secret 用 `node scripts/deploy-rth.mjs set-secret` 只写进热铁盒 KV 键 `cfg_oidc_secret`，**绝不写进代码或提交仓库**。

真机一键冒烟脚本：`bash tools/device-smoke.sh --apk <apk路径> --upgrade-from <v3.0.apk>`（完成覆盖安装、冷启动、截图与 logcat 崩溃扫描）。

---

## 部署到自己的服务器（自托管）

> **先记住最重要的一点：部署到服务器的是「构建产物」，不是 `main` 分支根目录。**
> `main` 根目录是 Vite 源码，直接丢给 Nginx 会白屏。题库 JSON、讲义 WebP 图片和 C++ 编译出的 WASM 内核由构建管线现场生成，部署时必须使用构建生成的 `dist/`（或已构建好的静态包）。
> 项目前端使用 `#/` 哈希路由、`base: './'` 相对路径，因此**放在服务器根目录或任意子目录都可以直接跑**，不需要额外的前端路由重写规则。

三种常见需求对应三种做法：

### 方式 A：免编译直接部署（推荐，最省事）

适合只想把现成网站放到自己的服务器（Nginx / 宝塔 / Apache / 对象存储）上跑起来，不改代码、不在服务器上装编译工具链的情况。

- 任选一种现成静态产物来源：
  1. 直接下载仓库的 **`gh-pages` 分支 zip**（该分支就是最新 `main` 自动构建好的完整静态站点，含 `index.html`、`mobile.html`、`sw.js`、`content/`、`media/` 等全部文件）；
  2. 或使用作者提供的「数学工作台-网站免编译部署包.zip」（内容同最新 `dist/`，不含历史 APK 大文件，体积更轻）。
- 把压缩包里的网站文件全部放进网站根目录（例如 `/var/www/math-workbench`），让 Nginx 的 `root` 指向该目录即可。
- 想放在子目录下（如 `https://你的域名/math/`）：把文件放进对应子目录（如 `/var/www/html/math/`）即可，无需改配置。

Nginx 参考配置（以根目录部署为例）：

```nginx
server {
    listen 80;
    server_name 你的域名或IP;
    root /var/www/math-workbench;
    index index.html;

    # 前端为 #/ 哈希路由，不存在的文件直接返回 404，不要把 JSON/图片请求回退成 index.html
    location / {
        try_files $uri $uri/ =404;
    }

    # Service Worker 不缓存，确保发新版能及时生效
    location = /sw.js {
        add_header Cache-Control "no-cache";
        expires off;
    }

    location /assets/ {
        expires 30d;
        add_header Cache-Control "public, immutable";
    }

    gzip on;
    gzip_types text/plain text/css application/javascript application/json image/svg+xml;
}
```

纯静态部署下的功能边界（前端已内置自动降级，无需改代码）：
- **完全可用**：自学课堂、1640 道题库练习、模拟考、期末真题、知识手册、公式速查、讲义图片、资料中心、错题收藏、本地学习记录、导入导出备份、添加到手机桌面（PWA 离线缓存）。数据存在访问者自己的浏览器（IndexedDB / localStorage）中。
- **默认关闭**：E时代通行证登录与云端备份同步。前端探测不到 `/auth/me` 与 `/api/sync` 后端时会自动降级，点击登录会弹出「纯静态网页版，本地刷题与导出备份不受影响」的说明弹窗，不会报错或白屏。

### 方式 B：从 `main` 源码自己构建

适合需要修改界面、题库内容或二次开发后部署到自己服务器的团队。

1. **准备构建环境**（建议在本地电脑或 CI 构建好，再把 `dist/` 传到服务器）：
   - Node.js 22 + pnpm 12.16.1（可运行 `corepack enable` 或 `npm i -g pnpm@12.16.1`）
   - Python 3、cmake、ninja、g++（内容管线与 C++ 构建需要）
   - Emscripten SDK（emsdk）**7.0.5**（与 `.github/workflows/deploy-pages.yml` 锁定版本一致）：

     ```bash
     git clone --depth 1 https://github.com/emscripten-core/emsdk.git ~/emsdk
     ~/emsdk/emsdk install 7.0.5
     ~/emsdk/emsdk activate 7.0.5
     ```

2. **执行构建**：

   ```bash
   git clone https://github.com/2141724411/math-workbench.git
   cd math-workbench
   pnpm install --frozen-lockfile
   pnpm run build:wasm    # 编译 C++ 内核为 WASM；脚本会自动探测 emsdk
   pnpm run content       # 内容管线：生成题库 JSON、讲义 WebP、图标到 public/
   pnpm run build:web     # 构建纯静态 Web 产物到 dist/（含 sw.js）
   ```

   **关于 emsdk 路径**：`scripts/build-wasm.sh` 按以下顺序自动寻找 emsdk，一般无需手动配置：
   1. 外部显式指定且有效的 `EMSDK_ROOT`（如 `export EMSDK_ROOT=/你的/emsdk路径`）；
   2. 当前终端 PATH 中已激活的 `emcmake`（例如已执行 `source ~/emsdk/emsdk_env.sh`）；
   3. 常见目录自动探测：`/opt/emsdk`、`~/emsdk`、项目目录内 `emsdk/`、项目同级目录 `../emsdk` 等。

   如果 emsdk 装在其它位置，构建前执行 `export EMSDK_ROOT=/你的实际/emsdk路径` 即可。

3. **部署产物**：把生成的 `dist/` 目录里的**所有文件**上传到服务器站点目录，按方式 A 的 Nginx 配置指向它即可。`dist/` 约 80 MB，纯静态、无 Node 服务端进程依赖。

### 方式 C：在自己的服务器上启用 E时代通行证登录与云同步（可选后端）

如果需要让访问者在**你的服务器域名下**用 E时代通行证登录并自动云端备份学习记录，需额外部署仓库自带的 Django 后端（`server-django/`），仓库已提供一键脚本和 Nginx 反代配置：

1. 先在 **E时代通行证开发者后台**为你的应用登记回调地址：`https://你的域名/auth/callback`（或新建一个 OAuth 应用获取新的 Client ID / Secret）。
2. 按 `server-django/README.md` 部署（Ubuntu/Debian 可直接运行 `sudo bash deploy-django.sh`）：
   - 在 `/opt/math-workbench-django/.env` 中填写 `OIDC_CLIENT_SECRET`（**切勿提交到 Git**）、`OIDC_REDIRECT_URI`、`DJANGO_ALLOWED_HOSTS`、`CSRF_TRUSTED_ORIGINS`；启用 HTTPS 后设 `DJANGO_SECURE_COOKIES=1`。
   - 把 `server-django/nginx-django.conf` 中的 `location /auth/`、`location /api/sync/`、`location = /healthz` 三段合并进你站点的 HTTPS `server {}` 块（与前端同源反代到 `127.0.0.1:8000`），`sudo nginx -t && sudo systemctl reload nginx`。
3. 前端默认使用同源相对路径请求 `/auth/*` 与 `/api/sync/*`，`pnpm run build:web` 构建出的产物即可自动识别后端并开启登录与云同步，**不需要设置 `VITE_OIDC_BASE`**（跨域部署后端时才设置 `VITE_OIDC_BASE=https://后端域名` 重新构建）。
4. 小提示：纯静态模式登录弹窗里的「打开热铁盒版」按钮默认跳转项目官方热铁盒主站（定义在 `src/lib/loginEntry.tsx` 的 `RTH_HOME`）。如果你部署的是纯静态站且不希望按钮跳到原站，可自行修改该常量或只保留「继续离线使用」。

### 关于安卓 APK（和网站部署的关系）

- **网站部署完全不需要编译 APK**。用户访问网站即可在手机浏览器刷题；需要安装安卓包时，页面下载按钮会指向官方下载页与 GitHub Release，照常能下载。
- 如果想让**你自己的服务器也提供 APK 文件下载**：把正式版安装包 `MathWorkbench-2026.3.apk` 放进网站目录下的 `downloads/` 子目录（若沿用自带下载页，文件名需与 `public/download.html` 中的链接一致，包已签名，无需重打包）。
- 仓库里有两个原生安卓工程目录，注意区分：
  - **`android-v5/`**：当前线上 **2026.2 正式版 APK**（包名 `com.vincent.mathworkbench.v5preview`，`versionName=2026.3`、`versionCode=40130`）对应的 **Kotlin / Jetpack Compose + WebView + C++ JNI 源码工程**，已原生实现三套模式目录路由与非调试 Release 构建配置（内含 `README.md` 说明构建环境 JDK 17 / SDK 36 / NDK 30 / CMake 3.22.1 与签名环境变量 `PREVIEW_KEYSTORE_PATH` 等）。
  - **`android/`**：更早的 **v4.0.0 原生离线壳工程**（包名 `com.vincent.mathworkbench`），保留作历史参考，不是当前发布的 2026 正式版包。
- 自行编译 Android 工程需配自己的签名私钥（私钥不入 Git）；他人自签的包不能覆盖安装官方签名包，官方 2026 正式版与 v5.3.0 证书相同可互相覆盖（降级需先备份卸载）。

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
| 知识库 | 112 节结构化知识条目（含 18 节期末不挂科专题），配合全局搜索（⌘K / Ctrl+K）随手查 |
| 公式速查 | 按章节分类的公式卡，KaTeX 渲染，支持一键检索 |
| 题库练习 | 644 道精选习题（保守查重合并 10 组完全重复题），含经典题解法二、错因归类、收藏与笔记 |
| 期末真题 | 分套真题训练，考后自动汇总薄弱模块 |
| 模拟考场 | 计时闭卷组卷、选项随时改选不自动跳题、交卷后整卷平铺复盘与纸面自评、进度与复盘本地保存 |
| 真题原卷 | 14 套真题与原卷影印件，按需加载高清大图 |
| 讲义导图 | 考研第 1–7 讲全新 KaTeX 结构化思维导图（简洁主干 + 展开全部 + 考纲筛选）、42 张公式精卡与教材原图对照、13 篇经典公式精编 |
| 闪卡速记 | 自测式记忆卡，按掌握程度安排复现 |
| 错题·收藏 | 错题本、收藏夹、错因分析，按错误类型回看 |
| 考前计划 | 填上考试日期自动生成倒计时与最弱模块主攻计划 |
| 纯净专注模式 | 介绍页主动开启后仅保留「知识库」和「刷题」，零引导、无干扰 |
| 设置与备份 | 一键导出 / 导入全部本地数据，支持重看介绍与教学引导 |

## 界面一览

### V4.0 新界面实拍

<p align="center">
  <img src="screenshots/v4-rc2/01-桌面浅色-第5讲思维导图与详情速览.png" width="49%" alt="V4.0-rc.2 第5讲思维导图与节点详情速览"/>
  <img src="screenshots/v4-rc2/02-桌面浅色-讲义精卡与原图对照.png" width="49%" alt="V4.0-rc.2 讲义精卡与教材原图并排对照"/>
</p>

<p align="center">
  <img src="screenshots/v4-rc2/03-手机深色-思维导图主干视图.png" width="32%" alt="V4.0-rc.2 手机深色模式思维导图主干视图"/>
</p>

> 以下 12 张为早期 v2.9.1 存档截图（当时侧栏尚未统一四字标签、讲义导图尚未改版），保留作演进对照。

### 开场与引导（早期存档截图）

介绍页写清楚作者、做站初衷和一句名言；数学名言飘字**默认关闭**，只有主动打开才会飘。纯净专注模式也在介绍页底部，选了它就零引导直接进工作台；没选则走 5 步教学引导，最后一步是支持作者与共同创作。

<p align="center">
  <img src="screenshots/01-intro.png" width="49%" alt="介绍页：做站初衷、名言开关与纯净专注模式"/>
  <img src="screenshots/02-guide-support.png" width="49%" alt="教学引导最后一步：支持作者与共同创作 QQ"/>
</p>

### 学：课堂、知识库、考点与公式

<p align="center">
  <img src="screenshots/03-study.png" width="49%" alt="自学课堂：章节目录、考前冲刺计划与概念拆解"/>
  <img src="screenshots/04-kb.png" width="49%" alt="知识库：112 节结构化内容"/>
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
| [在线版（GitHub Pages）](https://2141724411.github.io/math-workbench/) | **v4.0.0（线上正式版）** | 由 `gh-pages` 分支托管构建产物；原 v3.0 静态站点完整保留在 `backup/pages-v3.0` 分支可随时切回 |
| [Release `v4.0.0`（安卓 APK）](https://github.com/2141724411/math-workbench/releases/tag/v4.0.0) | **v4.0.0 正式版（Latest）** | `math-workbench-v4.0.0.apk`（`versionName=4.0.0`、`versionCode=40002`），正式签名证书（SHA-256 `dbd5eb21…0aea0c62` 与 v3.0 一致），可直接覆盖 v3.0 或任一 V4 候选包 |
| [Release `v4.0.0`（离线单文件 / Web PWA）](https://github.com/2141724411/math-workbench/releases/tag/v4.0.0) | **v4.0.0 正式产物** | `math-workbench-v4.0.0.html`（双击离线可用，内嵌 WASM、KaTeX 与全部媒体）与 `math-workbench-v4.0.0-web-pwa.zip` |
| 历史回退版 [Release `v3.0.0`](https://github.com/2141724411/math-workbench/releases/tag/v3.0.0) | 历史稳定版存档（保留不删） | 旧正式 APK/HTML 附件与 `gh-pages` 分支 `downloads/高数工作台_v3.0.apk` 均保留可用 |

> **签名密钥说明**：Android 正式签名密钥库与 `keystore.properties` 均已被 `.gitignore` 排除，绝不提交到公开仓库。任何后续正式更新必须沿用同一签名证书，才能让用户覆盖安装而不丢数据。

## 宋浩高数 750 题（上册）题图题库

- **数据形态**：`sh750-001` ~ `sh750-750` 共 750 题，题干与答案解析均为原书高清切片图（WebP，灰度、宽约 800–900px），不重写 LaTeX，避免 OCR 误识破坏公式；按原书 7 章分别并入现有高数「极限 / 微分 / 积分 / 微分方程」模块。
- **判分方式**：106 道选择题的答案字母由「答案区切片 OCR + PDF 文本层`故选/应选`」双源交叉校验后写入 `ans`（0–3），在刷题卡里按 A–D 自动判分；填空、解答、证明共 644 题统一走「对照解析自评」（✓ 我答对了 / ✗ 我答错了）。
- **文件与构建**：元数据在 `tools/content-pipeline/raw/SH750_META.json`（由 `sh750-content.mjs` 接入内容管线）；切片以二进制拼接为 `public/sh750/packs/pack-01.bin` ~ `pack-08.bin`（每个 <3.2MB、合计约 22.6MB）并配 `manifest.json`（题图路径 → 分包文件名 + 字节偏移/长度）。构建门禁校验 750 个连续题号、答案下标/字母一致、1500 张图的偏移合法且 WebP 头正确、分包不超过热铁盒 4MB 二进制上限。
- **按需加载**：网页版首屏不加载题图，`<Rich>` 遇到 `img` 节点时由 `QuestionImage` 组件按 manifest 拉取对应二进制分包，切片生成 Blob URL（避免把 base64 当文本上传，体积也小 1/3）；Service Worker 不把 `sh750/` 放进 install 预缓存，首次加载后按需缓存。离线单文件在 `build:single` 时按偏移还原全部 1500 张 data URI 内嵌为 `window.__SH750_PACKS__`，本地 `file://` 可直接出图。
- **版权提示**：题图来自原书扫描切片，仅供个人学习自用；公开部署或再分发前请自行确认版权授权。

## 数据备份

错题、收藏、笔记、闪卡、错因、考试日期、模考进度、设置等全部存在本机 IndexedDB 与 localStorage（不联网上传）。APK 与旧版共用 `https://appassets.androidplatform.net` 源，从 v3.0 或 V4 候选版覆盖安装到 v4.0.0 正式版时自动迁移 `v2_*` 历史记录（若存在旧版未交卷的中途模考卷，会安全清空并提示重新开考，避免旧题型结构不兼容导致白屏）；题库查重删除的重复题 `id` 会通过 C++ 内核 `dedupAlias` 自动映射合并到保留题（记录按时间取新、错题/收藏去重、笔记拼接），覆盖安装不丢刷题痕迹。网页版和 APK 内均保留「一键导出 / 导入备份」。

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
