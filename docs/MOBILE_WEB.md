# 手机端网页专属（Mobile Web Edition · v4.5 焕新版）

> 手机网页不是「桌面站缩小」，而是专门为手机浏览器重做的一套壳与交互。
> v4.6 对外命名 `4.6.0`（`versionCode = 50600`），功能完整继承 V5.2；不构建新 APK，热铁盒已与在线网页版同步至 v4.6，`schemaVersion = 4` 不变，学习记录不迁移。

## 1. 入口与统一地址（v4.5）

| 地址 | 手机打开 | 桌面打开 |
|---|---|---|
| `index.html` / 主站根路径 `/` | 首屏绘制前 `location.replace('./mobile.html' + search + hash)`，落到规范入口 | **v4.5 经典桌面壳**（回归 v4.4 分组侧栏） |
| `index.html?desktop=1` | 强制桌面响应式布局（应急，不跳转） | 桌面版 |
| 带 OIDC 回调参数 `code/state/error` 或 `/auth/` 路径 | **不跳转**，保留完整 query/hash 让原有回调流程执行（手机壳样式仍生效） | 按桌面规则处理 |
| `mobile.html` | **手机专属壳**（全屏竖屏，PWA `start_url`） | 430px 手机机框预览 + 顶部提示条 |

- 手机识别规则沿用原 `index.html`：UA 含 Android / iPhone / iPod / Mobile / HarmonyOS，或视口宽度 ≤ 820px；`?desktop=1` 可跳过。
- `file://` 协议（离线单文件 HTML）**绝不跳转** `mobile.html`。
- `index.html` 兜底逻辑（未跳转时）仍会加 `html.mw-mobile` 并把 `<link rel="manifest">` 切到 `./manifest-mobile.webmanifest`；`mobile.html` 自带同一 id 的 manifest link。
- 为什么统一 `mobile.html`：消除「在 index.html 安装、从 mobile.html 启动」的双入口分裂，保证安装来源 URL 与 manifest `start_url` 一致。前端 E时代 OIDC 走后端 session cookie + `/auth/me` 查询（不在前端解析 URL token），回调豁免为额外双保险。

## 2. 手机专属壳与软件级交互（v4.5）

- **顶部应用栏**：52px + 安全区，背景纯色 `--panel` + 底边框；显示当前页标题、全局搜索（二级页显示显式返回按钮时收起搜索框给标题让位）与主题切换。
- **返回方式（v4.5 变更）**：移除屏幕最左边缘 28px 自定义滑动返回（与 Android 全面屏系统返回手势冲突）；改为：
  - 二级视图顶栏左侧显式【← 返回】按钮（`.m-back-btn`，44×44px 命中区，调 `store.goBack()`）；
  - 安卓系统返回手势/返回键（由重构后的 `popstate` 正确处理：先处理弹窗/抽屉语义，再退 history，参数与滚动位置一起恢复）。
- **返回链路与历史一致性（`src/store.tsx`）**：
  - `history.pushState/replaceState` 的 state 存 `{ mwRoute: 1, seq, view, params, navDepth, root }`；
  - 监听 `popstate` 从 `event.state` 恢复完整 `view` 与 `viewParams`；与 `hashchange` 通过 `skipNextHashFor` 配对去重，一次系统返回只退一页；
  - 内存 `navTrail` 为带 `seq` 的指针式镜像，前进后退按 `seq` 对齐；会话初始落地条目 `root: true`，非 root 时 `goBack` 走 `history.back()`，不会误退到站外页面；
  - `window.__v4Back`（原生壳桥）、`store.goBack()`、顶栏返回按钮共用同一个 `backCore()`：先关 modal → intro → 抽屉，再退页面历史，最后回主界面 home；
  - 滚动位置按条目 `seq` 存入内存 Map，`history.scrollRestoration = 'manual'`，返回时恢复滚动位置，新导航滚到顶部。
- **吸顶二级页签**：学习 / 练习 / 分析 / 我的 下的二级视图横向滑动（吸顶在应用栏下方 `top: 52px + safe-area`）。
- **底部 4 Tab**：学习 / 练习 / 分析 / 我的，62px + 安全区，激活胶囊高亮、按压反馈，`aria-current` 标记当前入口。
- **触控与视觉**：输入框 16px 防 iOS 缩放；选项行 ≥50px 整行可点；卡片圆角 18px；长公式 `.katex-display` 内部横向滚动不撑破页面；`100dvh` 与 `env(safe-area-inset-*)`；软键盘弹出时输入框滚入可视区；支持 `prefers-reduced-motion`。

## 3. 一题一屏（仅手机壳 · 题库，沿用 V5.2 逻辑）

- 默认开启（`mw_mobile_focus = 1`，可切回 24 题分页「列表模式」并记忆偏好）。
- 只渲染当前 1 张题卡；底部固定「上一题 / 下一题」切题条位于底栏上方（bottom: 62px + safe-area），题卡列表底部预留切题条空间不被遮挡。
- 题卡区域左右滑动切题（不触发页面返回），筛选区默认折叠；「未做」筛选下答完自动跳到下一道未做。

## 4. 安装到手机桌面（v4.5 重做）

- `public/manifest-mobile.webmanifest`：`id`/`start_url` 均为 `./mobile.html`、`display: standalone`、`orientation: portrait`、3 个快捷方式，全部相对路径解析在 `/math-workbench/` 子路径内。
- **事件单例（`src/lib/installPrompt.ts`）**：在 `src/main.tsx` 模块顶层、`render()` 前调用 `initInstallPromptCapture()`，全局只监听一次 `beforeinstallprompt` 并缓存到模块变量，组件通过 `useInstallState()` 订阅快照；解决旧实现组件挂载晚/重挂丢事件导致只能弹文字教程的问题。
- **单次消费与零静默反馈**：
  - 点击【安装】立即进入 loading（按钮禁用，文案「正在请求安装…」）；
  - 事件从单例取出后立即清空，绝不二次调用同一个 `prompt()`；
  - `accepted`：提示已请求安装；`dismissed`：提示已取消可随时重装；`prompt()` 抛错/reject：给出「浏览器拦截了快捷安装」提示并自动打开手动指南；**4 秒未返回**：提示「系统安装框未弹出」并打开手动指南（绝不重调 prompt）。
- **双入口**：首页顶部横幅（点 × 写 `mw_mobile_install_dismissed` 收起不再打扰）+「我的 → 设置备份」常驻卡片 `MobileInstallEntry`（随时可再打开安装或指南；`file://` / 单文件模式不显示）。`appinstalled` 或 `display-mode: standalone` 后显示已安装状态并隐藏安装提示。
- **图文指南弹窗**：
  - 按 UA 分流，当前浏览器卡片置顶高亮（微信/QQ 内置浏览器、安卓 Chrome/Edge、华为/荣耀、小米/红米、OPPO/vivo、通用安卓兜底、iOS Safari、iOS 其他浏览器），所有指引卡保持可见可滚动；
  - 内联 SVG 绘制右上角菜单、底部工具栏菜单、iOS 分享按钮 3 张位置示意图（标注「示意图」，零外链图片，离线可看）；
  - 底部【复制当前链接】（clipboard API → execCommand 兼容 → 手动全选输入框三级降级，均有明确可见反馈）、【重新尝试系统安装】（有未消费事件时可用）、【我知道了】。
- **离线**：`scripts/build-sw.mjs` 预缓存 `./mobile.html` 与 `./index.html`；导航网络优先、断网按入口回退；SW activate 只清旧 HTTP Cache，不碰 IndexedDB/localStorage。

## 5. 测试与门禁

- `tests/v52-mobile-e2e.mjs`（33 项）：手机访问主站统一落 `mobile.html`、手机壳与底栏触控、安装卡片关闭记忆、单题/滑动/未做筛选、屏幕边缘滑动不劫持返回、顶栏显式返回、主要视图无横向溢出、`mobile.html` 机框预览、manifest 与 SW 断网刷题。
- `scripts/check-v45-gates.mjs`：在 `/math-workbench/` 子路径下模拟部署（`/auth/**`、`/api/**` 全 mock，不打真实认证服务），检查桌面经典壳、10 路由与做题持久化、三档手机宽度溢出与安全区、返回链路（back 不连退/不乱跳/参数恢复/弹窗优先）、manifest/图标 200 与 PNG 头、OIDC 回调参数豁免、SW 离线、安装事件早到缓存/单次消费/reject/4s 超时、热铁盒部署文件零改动。
- `scripts/verify-all.mjs --skip-android`：官方总验收（跳过 APK 仅因 `verify-apk.mjs` 硬编码断言 v4.0.0/40002 历史安装包）。

## 6. 边界

- 不构建新 APK，不改 Android 工程与 v4.0.0 安装包；热铁盒 `math-developer.rth1.xyz` 已与在线网页版同步至 v4.6。
- 安装能力上限取决于浏览器：微信/QQ WebView 与部分国产浏览器不支持标准 PWA 一键安装，提供精确菜单指引与一键复制链接到系统浏览器安装；沙箱测试证明代码分支与 Chromium 行为正确，真机安装效果以「真机验收清单」实测为准。
- E时代通行证登录与云同步逻辑未改；用户已决定登录相关操作固定在云电脑环境进行。
