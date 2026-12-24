# 上线到 GitHub 的操作步骤（约 3 分钟）

本压缩包解压后的目录就是完整的仓库内容，可直接拖拽上传到 GitHub。

## 1. 新建仓库

打开 <https://github.com/new>，填写：

- Repository name：`math-workbench`
- 选 **Public**（公开，别人才能直接打开网页和下载 APK）
- 勾选 **Add a README file** 可以先不勾，直接创建空仓库即可

## 2. 上传文件

在新建好的空仓库页面点 **uploading an existing file**（或 `Add file → Upload files`），把本目录里的**全部文件和文件夹**拖进上传框：

- `index.html`、`core.js`、`katex.css`、`qr.js`、`assets.js`、`papers.js`、`shots.js`、`manifest.json`、`sw.js`
- `downloads/`、`docs/`、`screenshots/`、`README.md`、`ABOUT.md`

点 **Commit changes** 提交。单文件最大 30 MB，在 GitHub 网页拖拽上传上限（100 MB）之内。

## 3. 开启 GitHub Pages（网页直接访问）

仓库顶部 → **Settings** → 左侧 **Pages** → Build and deployment：

- Source 选 **Deploy from a branch**
- Branch 选 **main**，目录选 **/ (root)**，点 **Save**

等 1～2 分钟，访问：<https://2141724411.github.io/math-workbench/>

这就是线上秒开版（首屏约 85 KB），支持添加到主屏幕和离线缓存。

## 4. 下载入口

上传后这两个链接可以直接发给别人：

- 离线单文件 HTML：`https://github.com/2141724411/math-workbench/raw/main/downloads/高等数学工作台_v2.html`
- 安卓 APK：`https://github.com/2141724411/math-workbench/raw/main/downloads/高数工作台_v2.9.apk`

更推荐在仓库 **Releases → Draft a new release** 里把 APK 作为附件上传，别人能直接在 Release 页面下载，也方便以后发新版。

## 重要提醒

- **签名密钥 `高数工作台签名密钥.jks` 没有放进这个包，千万不要上传到公开仓库**。丢了它以后就无法覆盖安装新版 APK，请本地妥善保存。
- 以后更新 APK：网页里进 `downloads/` → 点铅笔图标替换 `高数工作台_v2.9.apk` → Commit；或者用 Git 命令行 `git add && git commit && git push`。
- 网页版和 APK 内的数据都存在用户本机，换机前用「一键导出备份」保存 JSON。
