# 高数工作台 V4.0 PRD（C++ 内核重构版）

## 1. 背景与问题
- v3.2 字符美化风波源于仓促迭代、渲染路径不统一、WebView 兼容性与稳定性失控，最终回退 v3.0。
- v3.0 单仓库前端为 1.24MB `core.js` + 15MB base64 `papers.js` + 5MB `shots.js`，业务逻辑、数据、DOM 字符串拼接耦合；`writeStore` 失败被调用方忽略；`FORMULA_SHEET` 10 条备注未加 `$...$` 导致 LaTeX 裸露；自学课堂第一章缺少洛必达专节，技巧适用性/多变性讲解过浅。
- 用户明确要求：C++ 作为软件基础、前端 UI 保留并现代化、所有数学公式用 KaTeX 渲染、采用现代工程方法。

## 2. 产品范围（14 视图全部保留）
| ID | 名称 | 核心能力 | 关键 C++ 领域方法 |
| --- | --- | --- | --- |
| `study` | 自学课堂 | 8 章切换、1.1–1.7（含洛必达 1.5）、公式/例题/易错点 KaTeX 渲染、打卡、考前计划、掌握勾选、自学完成 | `toggleStudyDone`, `toggleMastered`, `stats` |
| `outline` | 考点梳理 | 8 章考点树、搜索、掌握状态热力、前置/易错提示 | `toggleMastered`, `stats` |
| `kb` | 知识库 | 8 章小节 HTML 结构化块 AST 渲染、公式 KaTeX、掌握标记 | `toggleMastered` |
| `formula` | 公式速查 | 分组筛选、公式搜索、备注内 LaTeX 渲染、加入闪卡 | `gradeCard` |
| `bank` | 题库练习 | 644 题、知识点/难度/题型/错题/收藏筛选、搜索、选择/填空作答、主观题自评、笔记/错因/收藏、一题多解、分页 | `filterQuestions`, `recordAnswer`, `toggleFav`, `setNote`, `setReason` |
| `exam` | 期末真题 | 14 套期末/考研模拟卷文本与答案解析、KaTeX 公式 | `filterQuestions` |
| `mock` | 模拟考场 | 限时整卷、题号导航、键盘快捷键、断点续考、交卷出分、历史成绩 | `saveMock`, `finishMock`, `clearMockSave` |
| `papers` | 真题原卷 | 14 份原卷文本/独立 WebP 原图浏览、页码切换 | 只读媒体清单 |
| `maps` | 讲义导图 | 第 1–7 讲结构化 KaTeX 思维导图（主干/全展开/收起、考纲筛选、卡片/大纲双视图、详情速览联动）、42 张精卡与无损原图对照、13 篇经典公式 | `setSetting` |
| `flash` | 闪卡速记 | 公式卡 + 概念结论/易错坑卡（约 330+ 张）、翻转、三档评分、等级分布 | `gradeCard`, `stats` |
| `collection` | 错题·收藏 | 错题本/收藏夹、错因分布、连对 2 次移出重练、复习计划 | `recordAnswer(mode=wrong)`, `filterQuestions` |
| `tree` | 决策树·导图 | 极限/积分/中值定理/级数决策树节点图与详情 | 只读内容 |
| `about` | 关于 · 成就 | 品牌初衷、像素积分图标、徽章墙（WebP/PNG 真实资源）、打卡日历、开发者信息与 QQ 群 `2154084624`、GitHub、支持作者 | `stats` |
| `settings` | 设置与备份 | 主题（浅/深/跟随系统）、字号、纯净模式、公式渲染开关、名言飘字（默认关）、考试日期、每日目标、导出/导入备份、v2 迁移报告、关于内核信息 | `setSetting`, `exportBackup`, `importBackup`, `migrateLegacy` |

## 3. 兼容与数据规则
- 旧考点掌握键：`"ci-ii"`（存于 `mastered`）。
- 旧题 ID：`String(q.id ?? q.sid ?? String(q.q).slice(0,20))`。
- 普通练习 `mode=bank`：答错加入 `wrong`，答对立即移出；`wrong` 模式：答对 `wronghits+1`，达到 2 次移出，答错清零连对。
- 闪卡 `grade=3` 升级（上限 4），`grade=1` 等级不变稍后重练，`grade=0` 重置为 0；等级名 `["新卡","见过","熟悉","熟练","已掌握"]`。
- Android `applicationId` 与存储源不变，正式版签名证书与 v3.0 一致；`versionCode=40000 > 8`。
- 迁移保留全部 `v2_*` 原始键不删除，C++ 迁移报告可审计。

## 4. 非目标与发布门
- 本轮不自动上线、不覆盖线上 v3.0 下载渠道。
- 模拟器测试不能替代真机点击验收；交付物标记 `4.0.0-rc.1`，附一键真机测试脚本。
