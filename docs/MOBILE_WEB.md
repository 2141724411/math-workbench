# V5.2 手机端网页专属（Mobile Web Edition）

> 手机网页不是「桌面站缩小」，而是专门为手机浏览器重做的一套壳与交互。
> 不构建 APK；桌面版保持不变。`schemaVersion = 4` 不变，学习记录不迁移。

## 1. 三个入口

| 地址 | 手机打开 | 桌面打开 |
|---|---|---|
| `index.html`（主站） | 自动加 `html.mw-mobile` → **手机专属壳** | 原桌面版（侧栏 + 顶栏） |
| `index.html?desktop=1` | 强制桌面响应式布局（应急） | 桌面版 |
| `mobile.html` | **手机专属壳**（全屏竖屏，独立 PWA 入口） | 430px 手机机框预览 + 顶部提示条 |

- 识别规则：UA 含 Android / iPhone / iPod / Mobile / HarmonyOS，或视口宽度 ≤ 820px；`?desktop=1` 可跳过。
- 手机访问主站时 `<link rel="manifest">` 自动切到 `./manifest-mobile.webmanifest`。
- `mobile.html` 的 `<html>` 同时带 `mw-mobile` 与 `mw-mobile-only`；`mw-mobile-only` 只用于「桌面机框预览」样式。

## 2. 手机专属壳

- **顶部应用栏**：52px + 安全区，当前页标题 + 全局搜索 + 主题切换；分享 / 导出收进「我的」（设置页）。
- **吸顶二级页签**：学习 / 练习 / 分析 / 我的 下的二级视图横向滑动，滚动时固定在应用栏下方。
- **底部 4 Tab**：学习 / 练习 / 分析 / 我的，62px + 安全区，毛玻璃、激活胶囊底；`aria-current` 标记当前入口。
- **移除的桌面元素**：侧栏、汉堡按钮、遮罩、底部状态条、飞入格言（DOM 保留兼容锚点 `[data-nav]`，不占布局）。
- **触控细节**：按钮 ≥ 38–44px、输入框统一 16px（避免 iOS 聚焦放大）、`overscroll-behavior-y: contain`、`100dvh`、卡片 16px 圆角。
- **手势**：屏幕最左侧 28px 起手、横向右滑 ≥ 70px（600ms 内）→ `store.goBack()`。

## 3. 一题一屏（仅手机壳 · 题库）

- 默认开启（`mw_mobile_focus = 1`，可切换「列表模式」，沿用原 24 题分页并记忆偏好）。
- 只渲染当前 1 张题卡；顶部显示「第 n / N 题」+ 进度条；底部固定「上一题 · n/N · 下一题」，紧贴底部 Tab 上方。
- 左右滑动切题：`|dx| ≥ 64` 且横向位移大于纵向 1.4 倍才触发，不劫持纵向滚动。
- 单题模式一次向内核请求筛选结果全部 id（`limit 2000`，当前题库 711 题全覆盖），不再分页。
- 筛选区默认折叠，点「筛选 / 搜索」展开（学科、搜索、全部/未做/已做/错题、模块、难度、题型、数类、收藏）。
- 「未做」筛选下答完一题，该题即时离开列表，界面自动停在下一道未做（仍显示第 1 题）。

## 4. 安装到手机桌面与离线

- `public/manifest-mobile.webmanifest`：`start_url: ./mobile.html`、`display: standalone`、`orientation: portrait`、三个快捷方式（继续刷题 / 错题本 / 学习分析）。
- 手机壳顶部显示「安装到手机桌面」卡片（`file://` 或已安装时自动隐藏）；点 × 写入 `mw_mobile_install_dismissed`，刷新不再出现。
- 支持 `beforeinstallprompt` 时点「安装」直接拉起系统安装；否则弹出 iOS Safari / Android Chrome / 国产浏览器图文指引。
- 离线：`scripts/build-sw.mjs` 预缓存包含 `./mobile.html`；导航请求按路径回退（`mobile.html` → `./mobile.html`，其余 → `./index.html`），断网刷新仍可进入手机壳并刷题。
- 离线时内容区顶部显示「离线模式」提示条（`online` / `offline` 事件监听）。

## 5. 测试

- `tests/v52-mobile-e2e.mjs`（30 项）：手机自动进壳、底栏触控、应用栏高度、manifest 切换、安装卡片关闭记忆、单题模式/上下题/滑动、未做筛选答题自动跳下一题、筛选折叠、列表切换、右滑返回、主要视图无横向溢出、桌面主站不变、`mobile.html` 机框预览、manifest 字段、SW 预缓存与断网刷新。
- `tests/deep-e2e.mjs`：移动端巡检改为断言手机专属壳（不再有抽屉），其余 107 项保持。
- `scripts/verify-all.mjs`：构建后校验 `dist/mobile.html`、手机 manifest、SW 预缓存，并接入 V5.2 专项。

## 6. 边界

- 不构建 APK，不改 Android 工程与 v4.0.0 安装包；桌面主站与离线单文件保持可用。
- 单题模式一次最多 2000 条 id（当前 711 题足够；超过会截断，届时需回到列表模式）。
- `mobile.html` 在桌面仅作机框预览，不提供桌面布局。
- 安装能力取决于浏览器是否支持 PWA（iOS 需 Safari「添加到主屏幕」）；热铁盒/GitHub Pages 上均以 HTTPS 提供。
