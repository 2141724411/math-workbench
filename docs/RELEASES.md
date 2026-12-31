# 版本归档规则：每个版本都要保存

> 从 V4.3.0 起生效。用户明确要求「每个版本都要保存」。

## 一、保存到哪里

- 根目录：`/workspace/版本归档/`
- 每个版本一个目录：`/workspace/版本归档/vX.Y.Z/`
- 索引：`/workspace/版本归档/README.md`（按版本号倒序，自动生成）

每个版本目录固定包含：

| 文件 | 说明 |
|---|---|
| `RELEASE.md` | 版本号、提交、日期、验收结论、文件清单与 SHA-256、重新获取方式 |
| `SHA256SUMS.txt` | 全部归档文件校验和（`sha256sum -c SHA256SUMS.txt` 可验证） |
| `meta.json` | 供索引脚本读取的结构化元信息 |
| `数学工作台_VX.Y.Z_离线单文件.html` | 本版离线单文件（如有构建） |
| 提示词 / 方案文档 | 本版对应的 `*提示词*.md`、`*方案*.md` |
| `CHANGELOG.md` | 截止本版的变更日志快照 |
| `verify-all-report.json` / `.log` | 本版总验收报告（若有） |

同时给每个版本打 git 注释标签 `vX.Y.Z`（本地保留，推送时 `git push --tags` 一并带上）。标签 + 归档双保险：标签可随时 `git checkout vX.Y.Z` 重现源码，归档目录即使不联网也能直接打开 HTML。

## 二、每个版本的操作

发版、验收、提交之后，在仓库 `/root/math-workbench` 执行：

```bash
# 自动归档当前 version.json 对应版本，并打 git 注释标签
node scripts/archive-release.mjs --tag
```

脚本会：

1. 读取 `version.json`、当前 `HEAD`、`artifacts/verify-all-report.json`；
2. 收集 `/workspace/数学工作台_V<版本>_离线单文件.html`、`/workspace` 下本版本提示词/方案、`CHANGELOG.md`、验收报告；
3. 写入 `RELEASE.md`、`SHA256SUMS.txt`、`meta.json` 并重建索引 `README.md`；
4. 若尚无 `v<版本>` 标签，创建注释标签。

历史版本回填（已执行一次）：

```bash
node scripts/archive-release.mjs --version 4.3.0 --commit 231d944 --date 2026-12-27 \
  --html "/workspace/数学工作台_V4.3_离线单文件.html" \
  --notes "/workspace/V4.3-知识库题库与资料同步-Kimi提示词.md" --no-report --tag
# 4.4.0 / 5.0.0 / 5.1.0 同理
```

## 三、当前已归档版本

| 版本 | 提交 | 备注 |
|---|---|---|
| v4.5.0 | 见交付归档 `v4.5.0/RELEASE.md` | 桌面 v4.4 经典界面回归 + 手机软件级焕新（versionCode 50400，功能基线 V5.2） |
| v5.2.0 | 见 `v5.2.0/RELEASE.md` | 手机端网页专属版 |
| v5.1.0 | `717c601` | 功能衔接优化 |
| v5.0.0 | `8613605` | 学习—练习—分析—巩固闭环 |
| v4.4.0 | `d468848` | 高数不挂科原书回归 |
| v4.3.0 | `231d944` | 三科资料库与知识体系 |

更早的 v2.9.1 / v3.0.0 / v4.0.0 / v4.0.0-rc.2 已有 git 标签与 GitHub Release，未重复生成离线 HTML 归档。

### 安卓原生正式版发布记录

| Release tag | APK versionName / versionCode | 说明 |
|---|---|---|
| `v2026.1` | `2026.1` / `40110` | 外观焕新正式版：晴空/青砚/星轨三套配色、名言缓飘与名言条、桌面侧栏完全收纳，内置 1640 题同步带新外观，证书同 v5.3.0 |
| `v2026` | `2026` / `40100` | 2026 正式版：基于 `android-v5/` Kotlin 源码构建的非调试 Release 包，内置离线题库升级至 1640 题 / 542 闪卡，证书指纹 `1af11bbd…8ddd8`（与 v5.3.0 相同，可覆盖安装） |
| `v5.3.0` | `5.3.0` / `40005` | 上一正式版（保留作历史回退存档，附件与 Pages 下载文件不覆盖） |

## 四、约定

- 归档目录不进 git（体积大，且 `/workspace` 本身是用户可见交付区），仓库里只保留脚本与本说明。
- 不覆盖旧版本目录：脚本只刷新同版本内容与索引；升级版本号后自然新增目录。
- 每次发版在提示词/CHANGELOG 的「执行记录」里写一句「已归档 vX.Y.Z（见 /workspace/版本归档/vX.Y.Z）」，便于追溯。
