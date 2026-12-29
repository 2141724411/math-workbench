# 发展事件历史

> **2026-12-29 · v4.6.0 界面质感与流畅度升级 + 内容扩容（1640 题 / 26 套卷 / 48 份资料）**（界面升级与内容扩容同批发布，学习数据不迁移）：
> - **界面质感与流畅度**（`src/styles/v46-polish.css` 新增 370 行）：轻转场、微交互反馈、题图骨架占位、手机端跟手滑动；桌面顶栏版本标识更新为 `v4.6 · 经典界面`；`versionName = 4.6.0`、`versionCode = 50600`、`schemaVersion = 4` 不变，不迁移/不清除学习记录。
> - **题库扩容至 1640 题**：原高数查重后 644 + 扩充 67 + 宋浩 750 + 任大源《高等数学习题集（上）》半期模拟卷一 30 + 线代/概率全卷 149。
> - **线代 / 概率 7 套卷全卷入库**：4 套线代期末模拟 + 2023—2024(1) 线代 A 卷 + 2 套概率综合测试，共 175 题次（149 张原卷切片图题 + 26 道复用旧题），套卷共 26 套。
> - **自学课堂线代 / 概率 18 章 · 54 节**（每章概念与定理 / 公式与计算 / 题型与易错三段，知识点 198 个）；闪卡 542 张，公式 246 条。
> - **资料中心上架**：新增「高数知识点总结（OCR 速查版）」资料组、高数公式表 5 篇 OCR、合订 PDF 原件，资料总数 48 份、知识库 166 节。
> - **修复：知识库公式被 HTML 解析吞掉**（`tools/content-pipeline/build-content.mjs`）：内容管线用 cheerio 解析 HTML 字符串，公式中的裸 `<`（如 `R(A)<R(A\mid b)`、`P(a<X\le b)`）被 htmlparser2 当作 HTML 标签起始，整段公式内容被静默丢弃，导致线上 6 个知识库节出现半截 `$$` 与缺字。修复方式：cheerio 解析前先把 `$...$` / `$$...$$` / `\(...\)` 区段换成 Unicode 私有区占位符，解析后原样还原并补做 HTML 实体解码。修复后 KaTeX 严检 **0 错误**、裸公式回退 **4 → 0**、`mathNodesStrictChecked` 14943 → **18571**。
> - **修复：题库查不到复用旧题的反向真题标记**：组卷时未给复用旧题追加新卷名，26 道复用题在题库里查不到自己出现在哪套卷。改为以最终卷目为准统一回填 `inExams`（覆盖 210 题、新增 56 条卷名标记），题库与卷目恢复双向一致。
> - **测试与验收**：官方总验收 `node scripts/verify-all.mjs --skip-android` 全绿；经典壳门禁 `node scripts/check-v45-gates.mjs` 全绿。门禁断言同步更新：题库总数改为五来源求和校验（新增 `rdyQuestionsCount`）、知识点数改为与 outline 条目数对账（不再两处写死）、资料合集改为「不少于下限」而非写死个数、精选转录卷（4）与线代/概率全卷（7）分开计数校验；热铁盒版本口径由 `V4.4 冻结` 对齐为 **v4.6**（README 不变项、PROMO 对外文案、门禁断言三处同步）。
> - **热铁盒**：已与在线网页版同步至 v4.6，`math-developer.rth1.xyz` 与 GitHub Pages 内容一致。

> **2026-12-28 · v4.5.0 桌面 v4.4 经典界面回归 + 手机软件级焕新**（界面命名回归，功能未回退）：
> - **命名与版本说明**：对外名称 **v4.5**，`versionName = 4.5.0`，`versionCode = 50400`（大于 5.2.0 的 50200，严格单调递增不回退），本地 git 注释标签 `v4.5.0`；本版时间线位于 v5.2.0 之后，**功能、题库、C++20 内核、OIDC 与数据逻辑完整继承 V5.2**，只是桌面外观回归 v4.4 风格。`schemaVersion = 4`、`applicationId`、`storageOrigin` 不变，不迁移/不清除用户学习记录。
> - **桌面经典 UI（`desk-classic` / `data-desktop-ui="classic-v44"`）**：回归 tag `v4.4.0` 的分组完整侧栏与主区无胶囊二级页签布局（复用原 `styles.css` 前 880 行 v4.4 原样式），21 个独立功能视图按「学习空间 / 训练 / 学习分析 / 系统」分组直达并带徽标，保留全局搜索、浅/深色、字号缩放、E时代登录按钮与导出备份；业务视图组件与 `store` 单实例复用不 fork；独立样式隔离在 `src/styles/v45-edition.css` 的 `html:not(.mw-mobile)` 作用域，手机壳零串扰。
> - **手机统一入口（`mobile.html`）**：手机/窄屏访问 `index.html` 或根路径时在首屏前 `location.replace('./mobile.html' + search + hash)`；豁免 `file://`（离线单文件）、`?desktop=1`、以及含 `code/state/error` 参数或 `/auth/` 路径的登录回调地址（双保险保留 E时代登录回调）；`mobile.html` manifest link 补 `id="app-manifest"`，桌面打开仍 430px 机框预览。
> - **PWA 安装修复（对症「点安装没反应 / 只弹文字教程」）**：新增 `src/lib/installPrompt.ts` 模块单例，在 `main.tsx` `render` 前最早捕获 `beforeinstallprompt`（解决组件挂载晚丢事件）；点击即 loading 防连点，事件取走即清只消费一次；`accepted` / `dismissed` / 抛错 / **4 秒未返回超时**四路明确文案反馈；首页横幅可关闭记忆，「我的 → 设置备份」新增常驻安装卡片；安装弹窗按 UA 分流（微信 QQ / Chrome Edge / 华为荣耀 / 小米红米 / OPPO vivo / 通用安卓 / iOS Safari 及其他），附 3 张内联 SVG 菜单位置示意图（标示意图、无外链图片）与复制链接三级降级（clipboard → execCommand → 手动全选框）。
> - **返回链路重构（`src/store.tsx`）**：`history.pushState/replaceState` 写入 `{ mwRoute, seq, view, params, navDepth, root }`；新增 `popstate` 监听精确恢复 `view` 与 `viewParams`，与 `hashchange` 配对去重防一次返回连退两页；内存 `navTrail` 用指针按 `seq` 对齐（back/forward 双向同步），会话根条目 `root:true` 保证 `goBack` 走 `history.back()` 不退出文档；统一 `backCore`（先关 modal/intro/抽屉，再退历史，最后回 home），网页 `goBack()`、`window.__v4Back`、顶栏显式返回按钮共用；移除 `MobileShell.tsx` 左边缘 28px 滑动返回手势，二级页顶栏新增 ≥44px 返回按钮；按 `seq` 记忆滚动位置返回恢复；全局清理「左边缘右滑返回」宣传文案。
> - **手机软件级 UI**：安全区 `env(safe-area-inset-*)` 与 `100dvh`、顶栏纯色紧凑（保持 52px 与底栏 62px 几何不变确保吸顶/切题条对齐）、底栏按压与选中胶囊、一题一屏卡片与 ≥50px 选项热区、底部切题条留白、长公式 `katex-display` 内部横向滚动不撑破页面、软键盘弹出输入框滚入可视区、`prefers-reduced-motion` 动效降级；离线提示与深浅主题均适配。
> - **明确不改项**：热铁盒 `math-developer.rth1.xyz` 固定 V4.4 冻结（相关部署/云函数/服务端文件 0 改动）；E时代通行证 OIDC 登录、token/session 与云同步逻辑不改（按用户决定，登录使用与云同步验证改在云电脑环境接入 e时代客户端进行）；KaTeX 0.19.1 与 C++/WASM 算法源码不改；`package.json` 依赖清单不变。
> - **测试与验收**：新增 `scripts/check-v45-gates.mjs`（`/math-workbench/` 子路径模拟伺服 + `/auth/`·`/api/` 全 mock），覆盖桌面经典壳、三档手机宽度、返回链路与参数恢复、manifest/图标子路径解析、SW 离线回退、安装事件早到缓存/单次消费/reject/超时反馈、OIDC 回调参数豁免与热铁盒零触碰；既有 `tests/v52-mobile-e2e.mjs`、`tests/deep-e2e.mjs`、`tests/v5-e2e.mjs` 中写死旧桌面 V5 导航或旧边缘手势的断言按已确认产品规则等价更新（不删测试、不 skip）。已执行官方总验收 `node scripts/verify-all.mjs --skip-android`（跳过 APK 步原因：`verify-apk.mjs` 硬编码断言 v4.0.0/versionCode 40002 历史 APK，且本轮不发 APK）。
> - **执行记录**：归档目录 `release-archive/v4.5.0/`（随交付包一并提供，含离线单文件、提示词、CHANGELOG、SHA256SUMS、RELEASE.md）。

> **2026-12-28 · V5.2 手机端网页专属（Mobile Web Edition）**：
> - **手机专属入口**：新增 `mobile.html`（独立 PWA 入口，`manifest-mobile.webmanifest`：standalone、竖屏、3 个快捷方式）；手机浏览器访问主站 `index.html` 自动套用手机专属壳（`html.mw-mobile`，`?desktop=1` 可强制桌面版）；桌面访问 `index.html` 保持原桌面版；桌面打开 `mobile.html` 显示 430px 机框预览 + 提示条。
> - **手机专属壳**：去掉侧栏 / 汉堡按钮 / 底部状态条 / 飞入格言；52px 应用栏（页面标题 + 搜索 + 主题，分享/导出收进「我的」）；吸顶二级页签；底部 4 Tab（62px + 安全区、毛玻璃、激活胶囊、再次点击回默认页）；内容 12px 边距、16px 圆角、输入框 16px 防 iOS 缩放、`overscroll-behavior` 与 `100dvh`。
> - **一题一屏刷题（仅手机壳）**：题库只渲染 1 张题卡，顶部「第 n / N 题」+ 进度线，底部固定「上一题 / n/N / 下一题」；左右滑动切题（|dx|≥64 且横向为主）；单题模式一次取回全部筛选 id（上限 2000，711 题全覆盖）；筛选区默认折叠、按需展开；可切回 24 题分页列表并记忆偏好（`mw_mobile_focus`）；「未做」下答完一题自动停在下一道未做。
> - **手机专属交互**：左边缘右滑返回上一视图；在线/离线状态（离线提示条）；「安装到手机桌面」卡片（可关闭并记忆；`beforeinstallprompt` 不可用时给 iOS / Android / 国产浏览器图文指引）；离线仍可刷题（SW 预缓存 `mobile.html`，导航回退区分 `mobile.html` 与 `index.html`）。
> - **版本保存机制**：新增 `scripts/archive-release.mjs`；回填 `v4.3.0 / v4.4.0 / v5.0.0 / v5.1.0` 归档并打 git 注释标签，V5.2 归档 `v5.2.0`；归档固定含离线单文件、提示词/方案、CHANGELOG、SHA256SUMS、RELEASE.md（`/workspace/版本归档/`），规则见 `docs/RELEASES.md`。
> - **测试与验收**：新增 `tests/v52-mobile-e2e.mjs` **30/30**；`deep-e2e` 移动端断言按手机专属壳更新 **107/107**；总验收脚本接入 V5.2 产物校验与专项。版本号 `5.2.0`（`versionCode 50200`，`schemaVersion=4` 不变，学习数据不迁移）；桌面版、离线单文件、C++ 内核与既有数据完全兼容。


> **2026-12-27 · V5.1 功能衔接优化**（用户确认 1A/2B/3多选全选）：
> - **题库已做/未做状态**：新增「全部 / 未做 / 已做 / 错题」页签；题卡带「未做 / 已做·对 / 已做·错」徽标；做完一题从「未做」移到「已做」；C++ `filterQuestions` 新增 `status`（untried/done/wrong/correct）；「只看错题」与「做错」合并为统一错题口径。
> - **题目→关联知识直达对应节**：构建期知识库 130 节全部补 `kpIds`（与 73 个规范知识点同口径 + 关键词兜底）；题卡「看这题的知识」按 `kpIds` 定位到具体节；知识页显示「← 回到这道题」。
> - **返回与位置记忆**：题库筛选/页码/状态持久化到 sessionStorage；从知识、真题、分析、导图返回会恢复原筛选并滚动回原题；所有跨页跳转带 `from` 上下文与可见「← 返回」按钮。
> - **知识页练这一节**：知识节「练这一节 →」带 `kpIds` 进题库并顶部显示「正在练：<节名> · 共 N 题」+「返回知识」；C++ `filterQuestions` 新增 `kpIds` 过滤。
> - **三类跨页返回**：真题同源题→题库→返回真题原卷；分析页/薄弱点/推荐→练题→返回分析；闪卡「看知识点」→知识→返回闪卡；讲义导图「去练同类题」→题库→返回导图；错题本新增「下一道错题」单题浏览与错题卡「看这题的知识」。
> - **修复**：`goBack` 时同步 hash（replaceState），修复返回后地址栏没变导致后续导航失效的问题。
> - 测试：V5.1 衔接专项 E2E **17/17**；总验收 **18/18**；深层 E2E 107/107；V5 专项 23/23；C++ 测试含状态/kpIds 断言通过。

---

> **2026-12-27 · V5.0 学习—练习—分析—巩固闭环**：按用户确认的 4A 方案（后端双实现、在线不下发答案+离线保留边界、视频具体BV+搜索兜底、知识点映射直接定稿）落地：
> - 信息层级：一级入口收敛为 4 个（学习 / 练习 / 分析 / 我的），旧 15 个视图与旧 hash 路由全部兼容；学习页新增「知识点→例题→练习→错题→推荐」路径条（5 步可点）；清理主要技术性文案；新增视频讲解页。
> - 性能：路由懒加载（15 视图分包，入口 JS gzip 279KB→约 173KB）；KaTeX 独立 chunk（78KB gzip）；MathTex 渲染缓存；单文件模式保持静态打包。
> - 流程图缩放：新增 `PanZoom`（双指缩放 0.5–4x、拖拽、双击复位、百分比提示、边界回弹、`touch-action: pan-y` 不劫持纵向滚动），接入解题决策树与讲义导图。
> - 公式与视频：42 条核心公式新增「展开基础说明」逐符号读法（默认折叠）；`videos.json` 配置 12 条 B 站视频/搜索入口，带状态与失效标记。
> - 动态图像与交互推导：Canvas 函数绘图（a/b/c 滑块、切线、定积分面积、极值点、数值读数），自写表达式解析器（无 eval/new Function）；6 个交互推导（两个重要极限、导数定义、泰勒、极坐标换元、点到平面距离）。
> - 三级提示：711 题全部有 L1 思路 / L2 关键步骤，逐级解锁，未请求 DOM 不渲染；提示请求与作答写入本地事件表。
> - 知识点与推荐：348 种自由文本归并为 73 个规范知识点（别名全保留，711 题 100% 映射）；薄弱点可解释排序 + 带理由推荐；错题/复习/收藏/薄弱点/推荐独立视图；分析页自绘 SVG 图表（7 天练习量、正确率、掌握度、薄弱点）。
> - 后端：Django 新增 AttemptEvent/HintEvent/ActivityLog 表与迁移 0002；热铁盒新增 `api/sync/events.node.js`（KV 事件日志 + clientEventId 幂等去重）；前端 `progressStore`/`progressSync` 本地 outbox + 登录后补传；契约单测、Django 9 测试、云函数 18 测试、V5 专项 E2E 23/23 通过；文档见 `docs/api.md`、`docs/schema.md`、`docs/sync-protocol.md`。
> - 边界：在线题目接口尚未移除答案字段（本轮仍走本地静态题库判分，剥离列为后续）；视频中 12 条为搜索入口（标注未逐个核对），无编造 BV 号；GitHub 推送需有效 PAT，未推送。

---

> **2026-12-27 · V4.4 高数不挂科原书回归（2025 最终版）**：用户上传的《高数不挂科（上）》2025 最终版（成都工业学院宜宾校区数学教研室，2024 年 12 月第二版，66 页）已转为 PDF 与逐页 WebP 并收录进资料库新合集 `buke-2025-pack`：站内可逐页翻阅（缩放/翻页复用图片查看器），PDF 原件由资料库链接提供（热铁盒 >4MB 文件 413，故不托管）。知识库 18 节「期末不挂科」章节全部补上真实原书页码（1.15/1.16/…/8.11，按原书印刷页码核对），章节标题可直达原书对应页；资料页可列出 18 节对应章节并跳转。补齐 2.18 缺失的开悟笔记，18 节开悟笔记现已完整。同步修复部署脚本：二进制改为分批「先删后传」，避免一次删除全部二进制后上传中断导致远端文件丢失；超过 4MB 的文件自动跳过并走资料库链接。版本号 4.4.0（`versionCode=40400`，`schemaVersion=4` 不变，旧学习数据与旧题目/考点索引不动）。

---

> **2026-12-27 · V4.2 热铁盒（Retinbox）全栈支持**：新增 `server-rth/` 与 `scripts/build-rth-functions.mjs`，支持把 E时代通行证 OIDC 登录与云端学习备份部署到热铁盒自研云函数沙箱（纯 JS SHA-256、原生 BigInt 实现 RS256 PKCS#1 v1.5 验签、`getRandomValues` 安全随机数，零 Buffer/零第三方库依赖；Client Secret 存 KV 运行时读取；备份按字符/字节双上限分片、保留 10 版）。前端新增构建期 `VITE_OIDC_FILE_SUFFIX` 支持云函数后缀直连，以及无后缀 `/auth/callback` 静态桥接页方案。官方 CLI 分批补丁完成部署上线（APK 与 `schemaVersion=4` 不变）。
> **2026-12-27 · V4.2.0（网页版直接更新上线）**：按「HTML+CSS+JS 三件套 → 前端框架加速器（React 同生态 Preact）→ 后端 Django」的顺序做**微分重构**（小步抽离原生纯函数基础层 → 框架薄壳调用 → Python Django 接管登录与云端备份），不推倒重写，直接合并 `main` 上线。APK 仍为 v4.0.0（`versionCode=40002`、`schemaVersion=4` 不变，学习记录不受影响）。

---

## V4.2.0（微分重构：三件套 → 框架薄壳 → Django 后端，2026-12-27）

### Phase 1 · HTML + CSS + JavaScript 三件套基础层
- 新增 `src/core/vanilla/`（原生 `.mjs` 纯函数，无框架/DOM 依赖，浏览器 ES Module 与 Node 均可直接 import）：`viewer-math.mjs`（缩放/锚点补偿/双指捏合计算）、`hash-route.mjs`（hash 解析白名单与构造）、`safe-storage.mjs`（localStorage 容错读写）、`backup-envelope.mjs`（云备份信封格式与 12MB 体积校验）。配 `.d.mts` 类型声明。
- 新增 Node 原生单测 `tests/vanilla-core.test.mjs`（10/10 通过，零编译直跑）。
- CSS 基础层：`styles.css` 的 `:root` 与 `[data-theme="dark"]` 设计令牌**原样迁移**至 `src/styles/vanilla-tokens.css`（变量值零改动），新增 `src/styles/vanilla-base.css`（`:focus-visible` 焦点环、`.sr-only` 无障碍类、`prefers-reduced-motion` 动画降级），通过 `styles.css` 顶部 `@import` 引入。
- HTML：更新 `index.html` meta description（V4.2）与 `<noscript>` 原生 HTML 兜底提示；新增免构建纯三件套实验页 `public/trio/`（`index.html`/`trio.css`/`trio.js`），线上路径 `/math-workbench/trio/`：原生 JS 长图缩放、CSS 变量一键换肤 + localStorage 记忆、原生 `hashchange` 路由实验。

### Phase 2 · 前端框架加速器薄壳化（React 同生态 Preact）
- 保留 Preact（React Hooks/API 同源的轻量加速器），不迁 Vue、不重写 14 个视图：`ImageViewer.tsx` 删除本地重复的缩放公式、`anchoredScroll` 与 `pinchMetrics` 计算，改为调用 `viewer-math.mjs`；`store.tsx` 的 hash 解析与构造改为调用 `hash-route.mjs`（`PURE_VIEWS` 白名单逻辑仍在 store 层不变）。
- `version.json` → `versionName=4.2.0`（`versionCode=40002`、`schemaVersion=4` 不动）；`package.json` → `4.2.0`（`pnpm install --frozen-lockfile` 通过，`pnpm-lock.yaml` 零 diff）；界面 V4.1 文案升级 V4.2；`scripts/build-single.mjs` 单文件输出名改为读取 `version.json` 的 `versionName`（产物为 `高数工作台_v4.2.0_离线单文件.html`）。

### Phase 3 · 后端 Django（登录 + 存数据）
- 新增 `server-django/`（Django 5.1 项目 `mwserver`，app：`oidc_auth` 与 `sync`）：
  - **登录**：Authorization Code + 一次性 `state` + `nonce` + PKCE(S256)；Token 交换严格使用 `application/x-www-form-urlencoded`（线上只认表单），兼容 `{code,data:{accessToken,idToken}}` 包裹与蛇形键；`cryptography` 实现 RS256 验签（拒绝 `none`/`HS256`）、JWKS TTL 缓存 + 未知 `kid` 强制重拉（支持密钥轮换）、校验 `iss/aud/exp/iat/nonce` 与 `UserInfo.sub == ID Token.sub`；Session Cookie `HttpOnly/SameSite=Lax`；`/auth/me` 契约与原前端完全一致（含 `user:{sub,name,email,picture}`）并附带 `csrfToken`。
  - **存数据**：`/api/sync/{status,state,history}`，SQLite `StudySnapshot` 按 `owner_sub` 严格隔离，PUT 强制 CSRF `X-CSRFToken`（12MB 上限、信封校验、事务内 `revision` 自增、仅保留最近 10 版），`GET ?revision=N` 可取历史版；Django 后台 `django-admin/` 只读审计。
  - 部署件：`requirements.txt`、`.env.example`、`deploy-django.sh`（venv + gunicorn 127.0.0.1:8000 + systemd）、`nginx-django.conf`（`/auth/`、`/api/sync/` 反代）、`README.md`。
- 前端云同步：新增 `src/lib/cloudSync.ts`（`probeCloud` 识别 `backend==='django'` 才显示云端功能；Pages/旧 Node 后端自动静默隐藏）；设置页账号卡片在 Django 后端可用时提供「☁️ 云端备份」「⬇️ 从云端合并恢复」（复用 C++ `exportBackup`/`importBackup` 内核，不触发本地下载文件、不破坏合并逻辑）。
- `scripts/build-sw.mjs`：Service Worker fetch 拦截显式跳过 `/auth/` 与 `/api/` 路径，避免登录态与云同步 GET 被 SW 缓存污染（已用 `node --check dist/sw.js` 验证模板生成脚本无转义语法错误）。

### 验证记录
- 原生单测 `tests/vanilla-core.test.mjs` 10/10；Django `manage.py test` **22/22**（离线 RSA 签名模拟 IdP，覆盖 PKCE/state 重放/alg=none/HS256/篡改/aud/nonce/exp/sub 不一致/JWKS 轮换/表单 Content-Type/CSRF 403/用户隔离/10 版上限/防开放重定向）。
- 内容管线：`katexErrors=0`、`bareMathFallbackCount=0`、Ajv PASS、644 题/42 精卡/7 导图不变；公式严检 2132/2132、数值抽检 92/92。
- 浏览器 E2E：`ui-smoke` 通过、`deep-e2e` **89/89**（含 PWA 离线刷新）、`v2-resources-e2e` **14/14**、`v41-buke-lightbox` **33/33**、新增 `v42-cloud-sync` **14/14**（静态降级/Django 已登录云备份恢复/Django 未登录提示/`/trio/` 四组实验全通过）。
- 安全扫描：`dangerouslySetInnerHTML` 仅 `src/components/ui.tsx` 1 处（KaTeX 渲染），`eval` / `new Function` 均为 0；`android/`、`cpp/`、`downloads/`、`pnpm-lock.yaml` 零改动。

---


> **2026-12-27 · V4.1.0（网页版升级）**：本次仅更新网页版，Android APK 仍为 v4.0.0（`versionCode=40002`）未重新发布；`version.json` 的 `versionCode` 保持 `40002`、`schemaVersion` 保持 `4` 不变（不清空用户学习记录）。

---

## V4.1.0（网页版，2026-12-27）

**主题：融合《高数不挂科（上）》（成都工业学院宜宾校区数学教研室，经授权）+ 全新高清图片查看器**

### 一、资料融合（licensed_full · merge_append）
- 按跨章映射只**向目标章末尾追加**，不改原有章节顺序与任何原有小节：
  - 自学课堂（STUDY_BOOK）：第 1 章新增 4 节（1.8–1.11）、第 2 章新增 5 节（2.7–2.11，含原书第 5 章「极值与最值应用问题」）、第 3 章新增 5 节（3.7–3.11，含原书第 5 章「微元法物理应用」）、第 8 章（常微分方程）新增 3 节（8.6–8.8）；原 1.5 洛必达（`c1s4b`）位置仍在第 1 章下标 4。
  - 知识手册（KB）：对应 4 章各追加带 `【期末不挂科】` 前缀的小节：第 1 章 5 节（1.15–1.19）、第 2 章 5 节（2.15–2.19）、第 3 章 5 节（3.17–3.21）、第 8 章 3 节（8.9–8.11），KB 总节数 94 → 112；study 总节数 42 → 59。
- 内容含：原书知识框架原图（3 张，WebP，点击可放大）、基本积分表 / 导数表 / 等价无穷小表（含进阶公式）、12 种极限情形、换元/分部/泰勒/单调凹凸极值/微分方程三根型、零点定理、渐近线、易错点十条等。
- 新增「开悟笔记」（整理者补充）：每节 4–6 条【口诀】【要领】【破题】，合计 64 条；原书无文字详解的练习补写「AI 补解（非原书答案，已验算，建议核对）」，并配 `https://search.bilibili.com` 可点击搜索链接直达 `CDTU高数不挂科` 老师讲解（未编造 BV 号）。
- 明确标注来源：每个新增 KB 小节末尾注明「资料来源：成都工业学院宜宾校区数学教研室《高数不挂科（上）》（主编张乾荣等，2024年12月第二版），经授权整理上线」。

### 二、内容管线与前端渲染扩展
- 内容管线 `tools/content-pipeline/build-content.mjs`：支持 `<a href="https://…">` → 链接 Inline、`<img src="media/buke/…">` → 独立图片 Block、`<div class="insight">` → insight Block；新增 `media/buke/` 图片登记（`tools/content-pipeline/raw/buke-webp/`，构建期同步进 `public/media/buke/` 并写入 `media.json`），并在构建期校验所有被引用图片均已登记（缺图直接失败）。
- 类型：`Inline` 新增 `link`；`Block` 新增 `insight`、`img`；`StudySection` 新增 `notes`、`links`。
- 界面：自学课堂新增「💡 开悟笔记」卡与底部 B 站外链按钮；知识手册支持 insight 框、可点击链接与可点击放大的图片块；`mediaUrl` 兼容离线单文件内联。

### 三、高清图片查看器（修复导图细条与原卷看不清）
- 新增 `src/components/ImageViewer.tsx`：适应宽度 / 适应整页 / 100% 原图、`−`/`+` 缩放与百分比显示、上一页/下一页与 `n / N` 页码、键盘（←/→ 翻页、`+`/`-` 缩放、`0` 适宽、`1` 100%）、Ctrl/Alt+滚轮以光标为锚点缩放、双击切换、鼠标拖拽平移、触屏单指平移与双指捏合；尺寸以内联像素宽高写死，彻底绕开旧 `.lightbox-body img { max-height: 68vh }` 把 1280×7846 导图压成细条的根因。
- 弹窗支持 `xl` 尺寸与 `bodyClass: 'iv-modal-body'`，`flex:1/min-height:0` 链路完整，消除双滚动条。
- 三处入口统一替换：第 5/6/7 讲导图「教材导图原图全图」、讲义精卡「放大 / 全屏放大」（修复原页码分母 `list.length - 1` 与硬编码初始 `1/N` 的 bug → 现为正确的 `3 / 42`、`2 / 42`）、真题原卷阅读（支持 3969×5613 原图缩放与整页阅读）。
- 版本与文案：`version.json` → `versionName 4.1.0`（`versionCode 40002`、`schemaVersion 4` 不变）；`package.json` → `4.1.0`（`pnpm install --frozen-lockfile` 通过，`pnpm-lock.yaml` 零改动）；界面 V4.0 字样更新为 V4.1，知识手册「94 节」与侧栏徽标改为按当前 KB 节数动态显示。

### 四、验证记录
- 内容管线：`katexErrors=0`、`bareMathFallbackCount=0`、`schemaValidation='Ajv draft-07 PASS'`、`questionsCount=644`、`lectureCardsCount=42`、`lectureMapsCount=7`、`dedupAliasCount=10`。
- `tools/buke-import/verify-formulas.mjs`：新增节全部公式/文本片段 KaTeX 严检 `2132/2132` 通过；`numeric_check.py`：数值抽检 `92/92` 通过。
- 构建：`pnpm run build:wasm`、`typecheck`、`build:web`、`build:single` 全部通过；`dist/media/lectures/cards/*.webp=42`、`maps-ref/*.webp=3`、`dist/sw.js` 含 `4.1.0`；`dist-single/index.html` 内联全部 `media/buke/*` 键。
- 浏览器 E2E：`tests/ui-smoke.mjs` 通过；`tests/deep-e2e.mjs` 89/89；`tests/v2-resources-e2e.mjs` 14/14；新增 `tests/v41-buke-lightbox.mjs` 33/33（含第 5 讲导图适宽 1254px / 100% 时 1280×7846 / 滚轮缩放 / 精卡页 3-2-3 / 原卷 3969 宽与整页 / 移动端零溢出 / pageerror=0）。
- 安全扫描：`dangerouslySetInnerHTML` 仅 1 处且位于 `src/components/ui.tsx`；`eval(` / `new Function(` 计数 0。
- 说明：`libreoffice` 转出 PDF 共 66 页（原书约 56 页，版面由 LibreOffice 重排所致），仅作公式字形视觉参照，结构以 `word/document.xml` 解析骨架为准。
- 本次仅交分支 `feat/v4.1-buke`（未直接推 `main`），由本地会话复核后合并上线。

---


本文件记录「因为热爱 · 所以数学」高数工作台的版本演进与重要事件，包含做过的事、出过的问题和得到的教训。

---

## 版本时间线

| 时间 | 版本 | 说明 |
|---|---|---|
| 2026-12-25（正式发布，`main` 与 GitHub Pages 已切换） | **v4.0.0（正式版）** | 作者完成 rc.2 真机覆盖安装验收并确认「没问题」；转正递增 `versionCode=40002`、`versionName=4.0.0`（高于 rc.1 `40000` 与 rc.2 `40001`，装过候选包的手机也能平滑覆盖升级）；`main` 快进合并至 V4 源码；GitHub Pages 改用独立 `gh-pages` 分支托管 `dist/` 构建产物与 `downloads/`（避免源码 `index.html` 白屏问题）；发布正式 Release `v4.0.0`（GitHub Latest）；保留 `backup/pages-v3.0` 分支与 Release `v3.0.0` 作为一键回退点 |
| 2026-12-25（分支与 Pre-release 已推送） | v4.0.0-rc.2（候选版） | 讲义资源体系 v2：50 张新图逐张核对，42 张 KaTeX 公式精卡与教材无损 WebP 原图双层对照，下线旧 85 张截图与网盘脑图 `<pre>`，保留 13 篇经典公式；第 1–7 讲全新 KaTeX 结构化思维导图（默认展开主干、+N 折叠徽标、考纲筛选、导图/大纲双视图、搜索自动展开高亮、详情联动精卡与去练同类题）；题库保守查重 654→644（10 组真重复合并、46 组变式人工复核保留，C++ `dedupAlias` 自动迁移 records/wrong/fav/notes/wronghits/mocksave 并跨库标记 `inExams`）；versionCode 40001；已推送远端分支 `feat/resource-system-v2` 与 Pre-release `v4.0.0-rc.2`，未覆盖 `main`/Pages/Release v3.0.0 |
| 2026-12-25（本地分支） | v4.0.0-rc.1（候选版·未发布） | C++20 内核（WASM + JNI）+ Preact/TS + KaTeX 0.19.1 全量公式重构；补齐 1.5 洛必达与 1.4 技巧细讲；APK 16KB 页对齐与 `onRenderProcessGone` 保护；严格本地验证，未经真机验收不合并 main |
| 2026-12-22 | v2.9 / v2.9.1 | 考研数学学习工作台基础版：题库、模拟考、错题、闪卡、知识库等；首次公开仓库与 Release |
| 2026-12-24 14:59 | v3.0.0 | 全新 UI、新图标（像素积分符号版）、品牌文案「因为热爱 · 所以数学」；三端适配、PWA、离线单文件 + 安卓 APK |
| 2026-12-24 15:28 | v3.1（已回退） | 图标改为照片玩偶、支持作者处加 GitHub 仓库与 QQ 群、「跟作者一起开发」卡片、三端图标、安卓启动主题改动 |
| 2026-12-24 17:31 | v3.2（已回退） | 数学公式统一美化渲染（纯文本 → LaTeX → KaTeX）、图标换成像素 X（X2 方案） |
| 2026-12-24 19:56 | **回退至 v3.0.0** | 线上仓库、Pages、Release、下载渠道全部回退到 v3.0；v3.1 / v3.2 视为未发布 |

---

---

## 2026-12-25：v4.0.0 正式发布（真机验收通过，正式版接管线上渠道）

### 一、转正依据与版本号规则

- **真机验收依据**：作者在安卓真机上覆盖安装 `v4.0.0-rc.2` 候选包完成验收后回复「没问题嗷」确认通过，按既定约定启动正式版发布流程。本文如实记录验收依据来自作者反馈，沙箱自身仍无 KVM、未运行模拟器。
- **版本与 versionCode**：正式版 `versionName = "4.0.0"`、`versionCode = 40002`、`releaseStage = "stable"`。特意高于 rc.1（`40000`）和 rc.2（`40001`），确保已经安装了任一 V4 候选包的真机都能**平滑覆盖升级到正式版**（同证书签名，无需卸载清数据）。
- 同步修改：`version.json`、`package.json`、`android/app/build.gradle.kts`、`scripts/verify-apk.mjs` 断言、`scripts/build-single.mjs` 产物文件名（`高数工作台_v4.0.0_离线单文件.html`）。

### 二、线上发布拓扑（解决「源码仓 vs 静态 Pages」冲突）

1. **保留旧版一键回退点**：推送远端分支 `backup/pages-v3.0` 指向旧 `main` 提交 `4eaf817`（原封不动保存线上 v3.0 静态站点全部文件）。若线上新版本出现异常，只需把 GitHub Pages 源切回 `backup/pages-v3.0` 根目录即可在 1 分钟内整体回退到 v3.0。
2. **`main` 分支**：快进合并（fast-forward）至 V4 最新正式提交，仓库主页默认展示完整 V4 源码、文档与更新日志。
3. **GitHub Pages 改为 `gh-pages` 分支托管**：新建独立分支 `gh-pages`，根目录只放 Vite 构建产物 `dist/`（`index.html`、带哈希的 `assets/`、`content/`、`media/`、`icons/`、`sw.js`、`manifest.webmanifest`）加 `.nojekyll`，并附带 `downloads/` 目录（新版 `高数工作台_v4.0.apk` / `高数工作台_v4.0.html` 以及保留的旧版 `高数工作台_v3.0.apk` / `高等数学工作台_v2.html`，防止历史下载链接失效）。通过 GitHub Pages API 将 `source` 从 `main /` 切换为 `gh-pages /`（`legacy` 模式）。这样 `main` 保持纯源码、`gh-pages` 保持纯构建产物，互不污染。
4. **正式 Release `v4.0.0`**：创建 Git Tag `v4.0.0` 与正式 Release（`prerelease: false`、GitHub Latest），附件命名沿用历史规范：`math-workbench-v4.0.0.apk`、`math-workbench-v4.0.0.html`、`math-workbench-v4.0.0-web-pwa.zip`。原 Release `v3.0.0` 与 Pre-release `v4.0.0-rc.2` 及其附件全部保留不删，作为历史与回退存档。
5. **发布前后验证**：正式构建前完整重跑 `verify-all.mjs`（C++ Debug 与 ASan/UBSan、tsc、内容管线 KaTeX 严检、安全审计、WASM/Web/单文件构建、UI 冒烟、深层 E2E、资源 v2 专项 E2E、Android 三 ABI debug+release 打包、APK 静态 16 项检查）；Pages 切换后验证线上 URL 返回新版构建产物并实测页面加载。

### 三、正式发布执行实录与线上验收（补充日志）

- **实际远端动作**：
  - 推送 `main` 从 `4eaf817` 快进合并至正式代码提交 `b4fcacf`（后续仅追加本文档日志提交，代码与 tag `v4.0.0` 完全一致）；
  - 新建 `backup/pages-v3.0` 指向 `4eaf817`；新建独立静态站点分支 `gh-pages`（首个提交 `e876ba39`，含 `dist/` 构建产物、`.nojekyll` 与 `downloads/` 新旧安装包/离线文件）；
  - 通过 GitHub API 将 Pages `source` 改为 `gh-pages` `/`（`legacy` 模式）。
- **踩到并解决的 Pages 缓存/触发坑（如实记录）**：推 `main` 时旧 Pages 源（`main /`）自动触发了一次针对 `b4fcacf` 的 legacy 构建，把源码入口 `index.html`（引用 `/src/main.tsx`）短暂发布到了线上；随后通过 API 切换 `source` 到 `gh-pages` 并不会自动入队新构建。解决办法：显式调用 `POST /repos/2141724411/math-workbench/pages/builds` 触发一次构建，`gh-pages` 提交 `e876ba39` 约 40 秒构建完成（`status=built`），线上首页随即返回 `./assets/index-*.js` 正式构建入口。**以后更新正式网页只需向 `gh-pages` 推送新构建产物（或手动调一次 Pages builds 接口），推送 `main` 源码不会再影响线上。**
- **线上公网实跑验收（真实 Chromium 访问 `https://2141724411.github.io/math-workbench/`）**：
  - C++ WASM 内核启动成功，底部状态栏显示「本地离线内核就绪」，14 个侧栏四字标签与 644 题库计数正常；
  - 「讲义导图」三个 Tab（`思维导图 (7)` / `讲义精卡 (42)` / `经典公式 (13)`）全部在线可用，第 5 讲默认展开主干（37 精炼节点可见）公式渲染正常；
  - 讲义精卡点击「原图对照」后，卡片原图直接从线上 `/math-workbench/media/lectures/cards/*.webp` 加载成功（懒加载滚动到视口后 3/3 `naturalWidth > 0`）；
  - 全页面 `pageErrors = 0`、`katex-error = 0`、HTTP ≥400 响应为 0；线上 `sw.js` 缓存版本为 `4.0.0`；`downloads/高数工作台_v4.0.apk`、`downloads/高数工作台_v3.0.apk` 及 Release 新旧 APK 链接均返回 HTTP 200；
  - Release `v4.0.0` 为正式版（`prerelease=false`、GitHub Latest，附件 3 个均 `state=uploaded`），Release `v3.0.0` 及其原有两个附件未改动。


### 四、PWA 缓存策略修正（2026-12-26，删旧缓存并防旧 HTML 残留）

- **根因**：v3 旧缓存桶名为 `wb-v30-*`，而 v4 原 SW 激活时只清理 `math-wb-v4-*`，导致 v3 旧缓存长期残留；且页面导航请求走缓存优先，旧 SW 未退出前一直返回旧 HTML。
- **修改**（`scripts/build-sw.mjs`，重新生成 `dist/sw.js` 并部署 `gh-pages`）：
  1. SW `activate` 时清除 Cache Storage 中除当前版本缓存桶外的**全部**缓存桶（含 `wb-v30-*` 与历史 `math-wb-v4-*`），不触碰 IndexedDB / localStorage 学习数据；
  2. 页面导航（`req.mode === 'navigate'`）改为**网络优先（network-first）**，在线直接拉最新 HTML 并回写 `./index.html` 缓存，仅断网失败时回退预缓存；带哈希静态资源与媒体仍走缓存优先；
  3. 保留「模考途中不自动 skipWaiting、由页面弹条确认后更新」的防打断保护。
- **验证**：`deep-e2e.mjs` 89/89 通过（含断网刷新完整启动）；专项实测预置 `wb-v30-*` 与旧 v4 缓存桶后激活，缓存桶由 3 个清至仅剩当前 1 个，服务端 HTML 更新后导航请求直接返回最新内容。

---

## 2026-12-25：v4.0.0-rc.2 资源体系 V2、思维导图重构与题库保守查重

> 状态：**RC 候选版 · 待真机验收**。应作者指示（「按默认执行，更新GitHub仓库，记得写日志」），已将代码分支与候选预发布（Pre-release）同步到 GitHub；**线上 `main`、GitHub Pages、Release v3.0.0 与 `downloads/` 稳定下载渠道均保持不变**。

### 一、为什么重做讲义与题库资源

作者提供 50 张新版讲义 PNG 资源图，指出旧讲义资源「不成体系且杂乱无章」。只读核查发现三类根因：

1. 旧讲义原图（85 张）与网盘脑图 `<pre>` 纯文本堆叠，缺乏章节层级与考纲归属，和精编内容脱节；
2. 新图**文件名数字编号不等于画面实际讲解顺序**（如具体型收敛域 `seq9` 应排在抽象型收敛域 `seq5` 之后；傅里叶应按「定理与系数 → 和函数分段取值 → 正弦余弦展开」而非文件号排序）；
3. 题库存在跨年份完全重题与轻微措辞差异的同题，直接删题会造成做题记录、错题本、收藏夹和笔记的悬挂引用。

### 二、讲义资源体系 v2（全新 UI 与展示效果）

1. **旧资源彻底下线**：`LECTURE_SHOTS`（旧 85 张讲义原图）、`NETDISK_MINDMAP`（网盘脑图 `<pre>`）及 `shot-*.webp` 全部从数据包与前端移除；13 篇 `LECTURE_DOCS` 经典公式精编保留为独立 Tab。「讲义导图」页内部重构为三个清晰 Tab：**思维导图 (7) / 讲义精卡 (42) / 经典公式 (13)**；侧栏 14 个四字标签（含「讲义导图」）与底部四字 Tab 保持不变。
2. **42 张双层讲义精卡**：逐张高清肉眼核对上下标、矩阵行列与条件范围后，转录为结构化 HTML（蓝框公式 `.fml`、绿框例解 `.ex`、橙框易错 `.warn`、普通表格），经内容管线 `htmlToBlocks` 构建期 AST 解析与 KaTeX `throwOnError` 严检，前端复用 `<Blocks>` 渲染（**零新增 `innerHTML`**）。每张卡片支持「KaTeX 精编 + 教材无损 WebP 原图」并排对照、原图弹窗放大（适应宽度/原始像素）与前后翻页；另 3 张整图作「教材导图原图全图」弹窗参考，5 张局部冗余图不重复打包。
   - 讲次分布：第 5 讲 25 张、第 6 讲 7 张（差分方程仅数三）、第 7 讲 10 张（傅里叶仅数一）；支持讲次、专题、考纲（含「仅公共」）与关键词搜索，点击卡片与原图弹窗均支持上一张/下一张联动。
   - 顺序勘误按画面内容纠正（收敛域、傅里叶三组顺序）；差分方程表 `rowspan` 手工展开为 7×3 标准单元格。
   - 可复现机制：45 张无损 WebP 源文件入库跟踪于 `tools/content-pipeline/raw/lec-v2-webp/`（`cards/` 42 + `maps-ref/` 3），构建时复制到 `public/media/` 并计算 `sha256/bytes`；离线单文件把全部 89 项媒体 base64 内嵌进 `__MEDIA_INLINE__`。
3. **第 1~7 讲全新 KaTeX 思维导图**（`LECTURE_MINDMAPS_V2.json`，非根节点共 190 个）：
   - 前 4 讲旧导图一并升级为带 KaTeX 公式的结构化导图，与新增第 5、6、7 讲组成完整第 1–7 讲；顺带修复旧 `lec4` 43 节点 1 分支错位与「洛必达法则则」脏文本；散度统一 `\operatorname{div}`、旋度 `\operatorname{rot}`、梯度 `\operatorname{grad}`。
   - 默认展开第 1 级专题、深层折叠显示「+ N」徽标；提供「展开主干 / 展开全部 / 全部收起」、数一/数二/数三考纲筛选、「导图卡片 / 大纲笔记」双视图与整图原图弹窗。
   - 搜索时自动展开命中节点的祖先链，并在 `mindmapRich`（构建期 KaTeX AST）的纯文本节点内插入 `<mark class="mm-hl">` 高亮（绝不改 KaTeX HTML）；纯 HTML 卡片树 + CSS 连线，无 `<foreignObject>`、无 emoji 唯一标识。
   - 节点详情速览卡内联在选中节点下方，显示面包屑路径与注记，一键跳转关联精卡（平滑滚动并高亮）、查看整图参考或「去练同类题」（携带 `topic`/`query` 跳转题库）。

### 三、题库保守查重（654 → 644）与 C++ 记录自动映射

- **候选规则收紧**：同题型、归一化题干长度 ≥6 且长度比 ≥0.72，且满足题干完全相同（`sameStem`）或编辑距离相似度 `levSim >= 0.85`；去掉容易误伤填空题和通用四选项的「仅选项集合相同」条件。
- **人工裁决门禁**：共 70 组候选对全部裁决，**0 未裁决**。`dedup-questions.mjs` 接入 `build-content.mjs` 前置门禁，若出现未裁决新候选立即以 `BLOCKED_UNREVIEWED_CANDIDATES`（exit 2）中断构建。
- **10 组真重复合并**（`remove → keep`，保留题 `id` 不变、不重编号）：
  `2023-09→2022-09`、`2024-10→2022-10`、`2023-12→2022-12`、`2024-19→2022-19`、`245→2022-21`、`247→2022-23`、`257→2023-06`、`258→2023-07`、`260→2023-14`、`252→2024-07`（最后一组带干扰项差异附注）。多解题把被并题的不同解法以「同源题补充解法」并入保留题（`247→2022-23`、`258→2023-07`）。
- **46 组变式/同干异问题保留**：条件、选项或问法不同的题目一律保留并在 `dedup-report.json` 写明理由。跨库与 `EXAMS` 真题卷的重复只打 `inExams`「真题同源」标签展示，不删改真题卷。
- **C++ 内核层 `dedupAlias` 映射**：`Engine::remapQuestionIdsImpl()` 在 `setContent`、`importBackup`、`migrateLegacy` 与新增 `remapQuestionIds` 方法中统一执行：
  - `records` 冲突按 `time` 取较新记录并删除旧键；`wrong`/`fav` 原位替换并去重；`notes` 无冲突迁移、有冲突用换行拼接；`reasons` 无则迁移；`wronghits` 取最大值；`mocksave.qs` 只改题目 `id` 不删卷面元素。
  - 前端启动时在初始状态加载后调用 `remapQuestionIds` 并在发生变更或来自旧版迁移时立即持久化快照，实测浏览器 `v2_*` 旧数据（如 `258/257/260`）自动合并到 `2023-07/2023-06/2023-14` 且不丢记录。

### 四、本地验证与 APK 静态验收结果

| 项目 | 结果 |
|---|---|
| 一键总验收 `scripts/verify-all.mjs` | **17/17 通过**（exit 0） |
| C++ 原生单测（Debug 全量重编 + ASan/UBSan） | 全部通过（含查重别名映射专项断言） |
| KaTeX 0.19.1 构建期严检 | **10797 个数学节点 0 错误、裸公式转换 0 回退** |
| 浏览器 E2E（`deep-e2e` / `v2-resources-e2e` / `ui-smoke`） | **89/89、14/14、全部通过**（含旧数据迁移、375px 浅/深主题零横向溢出、离线 base64 原图加载） |
| TypeScript `tsc --noEmit` 与前端安全审计 | 0 错误；`dangerouslySetInnerHTML` 全项目仍仅 `MathTex` 1 处，`eval`/`new Function` 为 0 |
| APK 静态验收 `verify-apk.mjs` | **16/16 通过**：`versionName=4.0.0-rc.2`、`versionCode=40001`、v2/v3 签名、16KB 页对齐与 zipalign 通过、无危险权限 |
| 签名证书 SHA-256 | `dbd5eb2145a6c092e7640b01901fbe384162b0e0a61ddadd4c80e9cc0aea0c62`，与 v3.0 正式包完全一致，支持覆盖安装 |

### 五、GitHub 同步记录与线上边界（重要日志）

1. **本次已同步到 GitHub 的内容**：
   - 远端分支：`origin/feat/resource-system-v2`（包含 `1d592b4` 起的全部 V4 重构、rc.1 三项修订 `050c906`、rc.2 资源与查重 `c9d4a8a`/`b5a6225` 以及本次日志文档提交）；
   - 标签与预发布：Git Tag `v4.0.0-rc.2` 与 GitHub **Pre-release** `v4.0.0-rc.2`（`prerelease: true`，标题与正文明确标注「候选版 · 待真机验收」），附件为 APK 安装包、离线单文件 HTML 与分包 Web PWA zip；
   - 仓库文档：更新 `CHANGELOG.md`、`README.md`（修正此前残留的 rc.1/654/旧模拟考描述，补充 rc.2 实拍截图与候选预发布下载入口）。
2. **本次刻意未动的线上稳定内容（保持 v3.0.0 不受冲击）**：
   - `main` 分支（仍停留在 `4eaf817`）、GitHub Pages 在线站点（`main` `/` 根目录部署）、Release `v3.0.0` 及其附件、仓库 `downloads/` 目录（含 `高数工作台_v3.0.apk`）。
   - **为什么不直接把 V4 分支合并进 `main` 发布 Pages**：
     - 当前 GitHub Pages 配置为 `legacy` 模式直接托管 `main` 根目录；而 V4 仓库根目录的 `index.html` 是 **Vite 源码入口**（引用 `/src/main.tsx`），未经构建直接放到 `main` 根目录会让线上网页直接白屏；
     - V4 分支的 `downloads/` 已不含 `高数工作台_v3.0.apk`，若直接合并 `main` 会删除线上 `downloads/` 正式 APK 下载文件，触碰 `version.json` 中「不得覆盖线上 v3.0 下载渠道」的发布门禁；
     - 沙箱无 KVM，模拟器连官方 v3.0 基线也崩溃白屏，V4 **尚未完成真实手机安装与使用验收**。按「未经真机验证不标正式版」铁律，本次只发布分支与 Pre-release 供下载真机验收。
3. **下一步转正式版的路径（待真机验收通过后执行）**：真机用 `device-smoke.sh` 或手动覆盖安装验证通过后，递增正式版本号与 `versionCode`（`releaseStage` 改为正式），将 Vite 构建产物 `dist/` 部署到 Pages（例如改用 `gh-pages` 分支托管 `dist/`，或在发布分支中放置构建后静态产物而非源码 `index.html`），同步恢复/保留 `downloads/` 稳定下载文件，再合并 `main` 并发布正式 Release。

---

## 2026-12-25：v4.0.0-rc.1 工程级架构重构（候选版，待真机验收）

### 一、为什么推倒重来而不是再补一层 JS

v3.2 闪退后，社区与作者都明确了一个共识：在未经严格工程分层的旧 HTML/JS 堆栈上继续快速堆叠公式转换与主题改动，风险不可控。V4.0 以 v3.0 稳定版的数据格式与用户资产为基线，把「软件基础」下沉到 **C++20 内核**，前端 UI 只负责展示，公式统一交给 **KaTeX 0.19.1** 渲染。

### 二、核心改动

1. **C++20 单一事实内核**：
   - 统一 C ABI 与 JSON 协议（`{ok, rev, data}` / `{ok:false, error}`）；
   - 三端产物：Web Worker WASM（在线/PWA）、主线程 WASM（离线单文件 `file://`）、JNI `libmathcore.so`（Android 三 ABI，链接 16KB 页对齐标志）；
   - C++ 原生单元测试覆盖正常流程与边界输入，并通过 AddressSanitizer + UndefinedBehaviorSanitizer（ASan/UBSan）检查。
2. **公式与内容质量闭环**：
   - 第一单元补齐 **1.5 洛必达法则专节**（适用条件、七种未定式转化、使用节奏与失效反例），细讲 **1.4 解题技巧的适用性与多变性**；
   - 修复旧版 LaTeX 源码未编译直出问题，内容管线对 **1131 个数学节点执行 KaTeX 严格模式编译（0 错误）**，并通过 JSON Schema（Ajv draft-07）校验；
   - 前端全局唯一 `dangerouslySetInnerHTML` 位于 `MathTex` 组件，`eval` / `new Function` 均为 0。
3. **修复三个旧版隐藏 bug**：
   - 部分真题 `EXAMS` 答案为字母（如 `"B"`）导致按数字索引比对时 33 道题误判；
   - 学习热力图分母计算口径错误导致比例失真；
   - 成就徽章对 base64 图片字符串误按字符数组遍历取值。
4. **Android 稳定性与安全加固**：
   - 版本 `4.0.0-rc.1`（`versionCode=40000`），高于线上 v3.0 的 `versionCode=8`，正式证书 SHA-256 与 v3.0 完全一致（支持覆盖安装）；
   - 保留与 v3.0 相同的 `https://appassets.androidplatform.net` 源，保证 `localStorage` / IndexedDB 覆盖安装后可读；自动迁移 `v2_*` 数据，并检测旧版 `{q, options}` 结构的中途模考存档，主动清理防止结构不兼容白屏；
   - `onRenderProcessGone` 原生捕获渲染进程异常并安全重建 WebView（避免 v3.2 式渲染崩溃直接拖垮整个 App）；启动页与 `notifyReady` 握手结束，避免长时间黑屏/白屏；
   - 锁定 JDK 17、Gradle 8.13、AGP 8.13.2、NDK 30.0.16248370、Build-Tools 36.0.0；`zipalign -P 16` 与 ELF `LOAD` 段 16384 对齐校验全部通过；明文流量关闭，仅保留 `INTERNET` 权限与 AndroidX 自动注入的 signature 级内部广播保护权限。
5. **PWA 与移动端体验修复**：
   - Service Worker 预缓存清单随 `build:web` 同步重建哈希，安装阶段任一预缓存 404/失败即拒绝激活，杜绝半新半旧缓存；导航离线回退到缓存的 `index.html`；
   - 修复移动端宽公式 flex 居中导致左侧被裁切（改为可横向滑动且居中不溢出）、网格子项 `min-width:0` 防撑破、底部状态栏与导航栏重叠及文字换行溢出。


### 四、4.0.0-rc.1 体验与内容修订批次（依据真机候选包截图反馈）

1. **侧栏与底部导航统一 4 字解释**：14 个侧栏入口标签全部统一为 4 个汉字（知识手册、错题收藏、解题导图、关于我们、设置备份等）；修复 `.sidebar-collapsed` 规则穿透到手机抽屉导致「只剩图标、文字全部消失」的 bug。桌面折叠窄栏改为「图标在上 + 4 字小字在下」，手机抽屉强制显示图标+4 字标签；手机底部 Tab 同步统一为 4 字。
2. **全站裸公式离线管线转换（运行时零正则猜替换）**：新增 `tools/content-pipeline/math-text.mjs`，在内容构建期识别 `$...$` 之外的中文混排公式——斜杠分式（`dy/g(y)`、`lim(x→0)(sin x−x)/x³`）转为真正的 `\frac{}{}` 上下分数线、Unicode 次幂/上下标（`y²`、`uₙ₊₁`）、LaTeX 裸命令与 `^{}` 花括号、积分/根式/极限/希腊字母统一转为 KaTeX AST；**累计 8654 处裸公式片段自动转 AST、0 回退，全站 9785 个数学节点全部通过 KaTeX 0.19.1 `throwOnError` 严检**。恢复知识库原 HTML 中 71 个 `fml` 公式框、83 个 `ex` 例题块、46 个 `warn` 警示块的结构与专属卡片样式；知识库核心结论/易踩陷阱、考点梳理、讲义导图节点、SYS 主线等此前直接输出纯字符串的字段也一并改为 AST 渲染。
3. **模拟考场改为真正闭卷考试 + 整卷复盘**：
   - 修复旧版「选项答后锁死、650ms 强制跳题、旧 `session` 闭包在定时器里回滚覆盖新作答导致选了 B 却显示已答 0 题」的状态 bug；全部改为函数式 `setSession(prev => ...)`；
   - 考试中选项随时反复改选，只高亮蓝色「已选」，不提前显示对错和解析，答题卡只区分已答/未答/当前；
   - 非选择题支持直接输入填空结果自动判分，或标记「已在纸上作答」交卷后对照解析自评；
   - 交卷后由 C++ 内核计算百分制成绩，并把**整张卷子 1~N 题全部平铺复盘**（你的选择 vs 正确答案、逐题解析），支持「全部题目 / 错题与未答 / 只看答对」筛选；最近一次的整卷复盘存入 C++ 状态 `mocklast` 并持久化，刷新或重启 App 后仍可查看；纸面自评会回写总成绩与最近一条模考历史；提供「错题一键加入错题本」（只写 `wrong` 集合、不污染日常练习 `records`）。

### 三、验证与发布边界（如实记录）

- **已完成本地验证**：C++ 单元测试（含 ASan/UBSan）通过、TypeScript strict 检查通过、Web 与离线单文件全量冒烟通过、深层 E2E（旧数据迁移含 emoji 代理对笔记、错题连对移出、模考百分制且不污染练习记录、28 个移动端浅深色视图零 `katex-error`/零裸 LaTeX/零横向溢出、PWA 断网刷新恢复）全部通过、APK 静态验收（签名、权限、版本、16KB 页对齐）17/17 通过。
- **未完成 / 不夸大的边界**：**本版本未在真实手机上完成安装启动与使用验收**。无硬件加速（KVM）的纯软件模拟器（TCG）环境下部分镜像 WebView 自身存在兼容性崩溃（详见验证报告中的 v3.0 基线对照实验）。因此严格遵守铁律：**未经真机验证，不标正式版、不 `git push`、不覆盖线上 v3.0、不动 Release 与 `downloads/`**。


---

## 2026-12-24 事件复盘：公式渲染美化与 v3.2 启动闪退

### 一、背景与动机

v3.0 发布后，使用者反馈：应用里的数学公式**渲染效果差**。大量本该是公式的内容（如 `e^x`、`sin x/x`、`lim(x→0)`、`∫(0→1)`、`xₙ₊₁` 等）以纯文本形式直接显示，上下标、分式、积分符号都没有排版，阅读体验严重受影响。

当时的诉求很明确：**所有数学公式都要按公式的美化方式渲染**。

### 二、v3.1 与 v3.2 做了什么

**v3.1（2026-12-24 15:28）**

- 图标改成使用者提供的哆啦A梦玩偶照片，做了 iOS 方形版、Android 自适应图标、网页圆角带渐变环版；
- 「支持作者」处加入 GitHub 仓库地址与 QQ 群号，「跟作者一起开发」入口；
- 安卓端此前打开时图标周围黑色，定位为全屏黑底启动主题，改为浅色启动主题 `AppTheme` + 渐变启动背景 `splash_bg.xml`；
- 版本号 versionCode 5 / versionName 3.1.0。

**v3.2（2026-12-24 17:31）**

- 新增 `mathify.js`：把纯文本数学自动转成 LaTeX（幂、下标、根号、分式、极限、积分、希腊字母、Unicode 上下标等），统一接入渲染入口 `texHTML()` / `expHTML()`；
- 覆盖自学课堂、知识体系、题库题干与选项与解析、错题本、重练、导图、闪卡等 30 余处渲染点；
- 浏览器端做了全量文本校验：4355 段文本中 2898 段被自动美化，逐段 KaTeX 渲染 0 错误；
- 图标换成像素 X（X2 方案）；版本号 versionCode 7 / versionName 3.2.0；
- 创建了 Release v3.2.0 并上传网页与 APK 附件。

### 三、出了什么问题

- 使用者安装 v3.2 APK 后反馈：**打开软件就闪退，根本进不去**；
- 同一天稍早，浏览器端在**遍历全部 15 个视图**时也出现过页面崩溃（`Target crashed`），当时只完成了常用 6 个视图的冒烟，没有覆盖全部视图，属于漏测。

### 四、定位过程（如实记录，包括走过的弯路）

1. 起初看到的是浏览器端崩溃现象，先在网页侧逐视图排查（怀疑渲染死循环等），
   期间确认 `mathify.js` 全量处理 1779 段数据不到 0.1 秒，不是死循环；
2. 使用者明确「是软件（APK）进不去、闪退」后，把排查重点转到 APK 启动链路；
3. 对比 v3.0 与 v3.2 的 APK 结构，发现 v3.0 里**没有** `splash_bg.xml`、`styles.xml`、`ic_launcher.xml`，
   这三样是 v3.1 才引入的；
4. 定位到直接原因：`res/drawable/splash_bg.xml` 中 `<bitmap android:src="@mipmap/ic_launcher">`，
   而 Android 8.0（API 26）以上的 `@mipmap/ic_launcher` 会解析为 **自适应图标 XML**（`<adaptive-icon>`），
   而 `<bitmap>` 只能引用位图资源；启动时系统加载窗口背景直接抛异常 → **一打开就闪退**；
5. 第一次尝试修复：为启动页单独生成位图 `ic_launcher_splash.png`、把 `splash_bg.xml` 的引用改为该位图，
   删掉 API 31 专属的 SplashScreen 属性，并把 versionCode 提到 7 重新打包；
6. 使用者重新安装后反馈：**还是闪退**。由于当时没有真机/模拟器环境，无法继续在设备上取日志闭环，
   该修复是否生效无法验证；
7. 使用者决策：**放弃 v3.2，回退到 v3.0**，v3.1 / v3.2 视为没有存在过。

> 结论说明：`<bitmap>` 引用自适应图标是已确认的明确缺陷；但「修复后仍闪退」说明要么还有未发现的第二原因，
> 要么修复包未真正生效。两种可能性都没有在真机上验证闭环，因此这里不宣称「已彻底修好」。

### 五、处置：全面回退到 v3.0

- GitHub `main` 分支强制回退到 v3.0.0 的内容，v3.1 / v3.2 的提交从历史中移除；
- 删除 Release v3.2.0 及其附件、删除 `v3.2.0` 标签，Release 只保留 `v3.0.0` 与 `v2.9.1`；
- GitHub Pages 重新构建为 v3.0，线上验证：公式渲染 192 处、0 个 KaTeX 错误、无 JS 错误、无 404；
- 仓库 `downloads/` 里的 APK 与单文件恢复为 v3.0，并同步更新 Release v3.0.0 附件；
- 本地成品恢复为 v3.0 单文件与 APK；v3.1 / v3.2 的安装包移出交付目录，仅作本地备份；
- 为了让已经装了 v3.2（versionCode 7）的手机能**直接覆盖安装**，把 v3.0 的 APK 仅提升 versionCode 到 8（内容与 v3.0 完全一致，签名同源），其余内容一字未改。

### 六、影响

- v3.1 / v3.2 的全部改动（含公式渲染美化、玩偶图标、协作卡片、X2 图标）都**没有**保留在线上，线上回到 v3.0；
- 公式以纯文本显示的问题在 v3.0 中依然存在，属于未解决的问题，后续需要重新做、并且重做时要带真机验证；
- 没有造成数据损失：使用者数据存在本地 localStorage / 备份文件中，版本回退不涉及数据结构变更。

### 七、教训与以后必须遵守的规则

1. **改系统级资源必须在真机验证**：启动主题、自定义图标、`AndroidManifest`、splash 背景这类改动，浏览器冒烟和 `aapt2 dump` 静态检查都替代不了真机安装启动，**未经真机验证的 APK 不发布**；
2. **不留未验证的修复包**：第一次修复后仍闪退，说明不能凭「看起来对」就发新包；没有设备时应当直接回退，而不是继续叠版本号；
3. **测试要覆盖全部视图**：这次浏览器端漏测了 9 个视图（15 个里只走了 6 个），所谓「冒烟通过」并不完整；以后测试脚本必须遍历全部视图并断言无崩溃、无未渲染公式；
4. **改动要小而可回退**：同一个版本里塞进了 UI 改版 + 图标替换 + 主题改动 + 公式渲染改造，出问题时很难定位是哪一个引入的；以后一个版本只做一个主题，出一处问题只改一处并单独验证；
5. **发布前有回退点意识**：保留上一个稳定版本的完整成品（网页 + APK + Release），出问题能立刻整体回退，减少在故障版本上反复试错；
6. **结论必须如实**：没验证过的不能说成通过，是回退就写回退，是未闭环就写未闭环。

---

## 后续计划（尚未执行）

- [x] 公式渲染重做立项：以 v3.0 数据格式与同源存储为基线，在独立分支 `refactor/cpp-core` 完成（v4.0.0-rc.1）；
- [x] 建立可复跑测试集：KaTeX 全量严检、移动端多视口遍历、离线单文件与 PWA 离线测试、APK 签名/16KB/权限静态校验、C++ ASan/UBSan；
- [x] 建立 PRD、ADR 与发布门禁文档（`docs/`、`version.json`），明确「未经真机验收不得转正式版」；
- [x] 资源体系 V2 与题库保守查重：42 张 KaTeX 精卡 + 原图对照、第 1–7 讲结构化导图、654→644 查重与 C++ `dedupAlias` 自动合并（v4.0.0-rc.2）；
- [x] 同步候选代码与预发布到 GitHub：推送远端分支 `feat/resource-system-v2` 与 Pre-release `v4.0.0-rc.2`（不触碰 `main`、Pages、Release v3.0.0 与 `downloads/`）；
- [x] 用户真机验收：`v4.0.0-rc.2` 候选 APK 真机覆盖安装与使用验收完成（作者确认「没问题」）；
- [x] **v4.0.0 正式发布**：递增 `versionCode=40002`、全量 `verify-all` 通过后合并 `main`、切换 GitHub Pages 到 `gh-pages` 分支并发布正式 Release `v4.0.0`（保留 `backup/pages-v3.0` 与 Release `v3.0.0` 回退渠道）。
