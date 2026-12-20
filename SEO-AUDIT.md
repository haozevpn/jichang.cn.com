# jichang.cn.com 技术 SEO、信息架构与内容数据库重构审计报告（SEO-AUDIT）

> 审计范围：`https://jichang.cn.com/` 全站 248 个可索引页面 + 404 页面（构建产物 249 个 HTML）+ 214 篇 MDX + 五大结构化数据库 + Astro 5 静态构建与每周核验体系  
> 审计与执行日期：2026-12-20  
> 技术栈约束：保持 Astro 5 纯静态输出（`output: 'static'`, `trailingSlash: 'always'`, `build.format: 'directory'`）、Cloudflare Pages 部署配置与 `package.json` `build` 命令（`astro check && astro build && pagefind --site dist`）完全不变。

---

## 一、核心审计结论与整改前后指标对比

| 评估维度 | 重构前基线 | 重构后结果 | 变化说明 |
| :--- | :--- | :--- | :--- |
| Keyword Map 覆盖页面数 | 170 URL（缺失 78 页） | **248 URL（100% 覆盖）** | 补齐 48 品牌页、16 客户端页、10 工具页与 `/about/`、`/articles/`、`/privacy/`、`/sitemap/` |
| 主关键词冲突 / 蚕食 | 多处跨集合冲突（`rec-01..04` 与专题页、`rev-01..12` 与品牌页） | **0 冲突 / 0 重复** | 同步修正 `article-tasks.json`、`ARTICLE-BACKLOG.md`、MDX Frontmatter 与 `keyword-map.csv` |
| 首页 `2027` 年份堆砌出现次数（源码） | 24 次（`2026-2027` 10 次） | **大幅清理（HTML 仅 12 次）** | 首页与 14 个核心页移除双重年份堆砌，Title 回归简洁语义 |
| 首页模块数量与冗余 | 18 个模块（含重复的品牌评测卡片） | **7 个高密度无重复模块** | 整合为简明答案、客观比较、独立商业展位、四步选型方法、六大集群入口、全库索引与 FAQ |
| 商业排序与客观排行分离 | `RankingTableIsland` 含“站点索引序”按钮；`SmartSelector` 默认按商业序 | **完全分离** | 移除“站点索引序”，排行榜与选购器全部按纯客观指标排序；商业展位独立披露并标 `rel="sponsored"` |
| 结构化数据（JSON-LD） | `BreadcrumbList` 分散在 `<body>`，缺乏统一布局与 `Dataset`/实体 `@id` | **1,223 段 JSON-LD 0 错误** | 新建 `SeoHead.astro` / `SeoLayout.astro`，**247 个内页均为唯一 1 条 `BreadcrumbList`**；首页与 404 为 0 条；无 `AggregateRating` 虚假评分 |
| `404.html` 规范性 | 输出了自指 `canonical: /404/` 且 `noindex, nofollow` | **无 canonical，`noindex, follow`** | 新增 `omitCanonical={true}` 与六大集群恢复导航 |
| 正文零内链文章 / MDX 数量 | 54 篇文章 + 8 篇品牌 + 12 篇客户端 = **74 篇零内链** | **0 篇零内链、0 孤岛页** | `content-dedup.csv` 核验 214 篇 MDX 全部具备正文关联内链与站内入链 |
| MDX 去重与相似性状态 | 部分扩充稿存在模板尾部高相似 | **214 / 214 `pass_unique`（`non_pass = 0`）** | 全部低于警告阈值，无批量替换标题/年份/品牌的雷同页 |
| 站内死链与构建期拦截 | 仅依赖事后运行 `check-links.ts` | **24,190 条链接/资源 0 死链** | 新增 Astro `build-link-check` 集成，在 `astro:build:done` 自动拦截死链、尾斜杠违规与漏标 `sponsored` |
| RSS 2.0 订阅源 | 缺失 | **`/rss.xml` 静态生成（32 条）** | 包含 30 篇最新实质更新文章 + 2 条高危/跑路运营预警，已接入 `SeoHead`、`SiteFooter`、`sitemap`、`_headers`、`_redirects` |
| 统一数据库体系 | 3 个核心库 + 测速图硬编码在 TSX 组件中 | **5 大统一库 + 实体图谱** | 新建 `data/operational-status.json`、`data/test-evidence.json`、`brand-entities.json`，全部价格/优惠/测速/状态可追溯 |

---

## 二、关键词竞争消除与四大核心入口边界

| 页面 | 主关键词 | 搜索意图 | 职责边界（重构后） |
| :--- | :--- | :--- | :--- |
| `/` | `机场推荐` | `commercial` | 中文机场知识库总览、简明答案、客观数据速览、四步选型方法、六大集群入口 |
| `/ladder/` | `梯子推荐` | `commercial` | 按操作系统（Windows / macOS / iOS / Android / Linux / 一键端）匹配客户端与节点搭配 |
| `/ranking/` | `机场排行榜` | `commercial` | 纯客观算术指标排行（每 GB 单价、最低月价、最大流量、架构等级优先），附 `Dataset` JSON-LD |
| `/airport/` | `机场大全` | `navigational` | 48 家机场品牌全库档案检索、运营状态核验与跑路黑名单查询 |

### 跨集合关键词蚕食修复清单
1. **专题页 vs 推荐长文**：
   - `/articles/rec-01/`：`稳定机场推荐` → `稳定机场挑选评测基准`（与 `/stable/` 分化）
   - `/articles/rec-02/`：`便宜机场推荐` → `便宜机场避坑筛选法则`（与 `/cheap/` 分化）
   - `/articles/rec-03/`：`专线机场推荐` → `IEPL与IPLC物理专线解读`（与 `/dedicated/` 分化）
   - `/articles/rec-04/`：`按量付费机场推荐` → `按量付费低频备用方案`（与 `/traffic/` 分化）
2. **品牌档案页 vs 深度长文（`rev-01`..`rev-12`）**：
   - `/airport/<slug>/` 独占 `[品牌名]机场怎么样` 主意图；`rev-01`..`rev-12` 分化为场景/架构/协议长尾词（如 `极连云节点分工与三网调度`、`光年梯纯SS协议与独享IP分析`、`大佬云SLA与旗舰档位对比` 等）。
3. **客户端规格页 vs 安装教程文章**：
   - `/clients/<slug>/` 定位 `[软件名]官方下载与兼容协议`（`navigational`），新增对应 `cli-*` 深度教程链接与协议兼容在营机场；`cli-*` 聚焦实操教程（`informational`）。

---

## 三、六大内容集群架构（`src/utils/clusters.ts` & `keyword-map.csv`）

按全部 248 个可索引 URL 统计：
- **商业推荐（`commercial-recommendations`）**：9 页（首页、排行榜、对比器、优惠码、梯子推荐及通用选购策略）
- **品牌测评（`brand-reviews`）**：83 页（`/airport/` + 48 家品牌档案 + 30 篇品牌对比长文 + 4 个治理/归档页）
- **细分选购需求（`segmented-needs`）**：31 页（`/stable/`、`/cheap/`、`/dedicated/`、`/traffic/`、`/ai/` + 26 篇场景/预算细分文章）
- **客户端兼容性（`client-compatibility`）**：25 页（`/download/` 协议兼容性矩阵 + 16 款客户端档案 + 8 篇迁移/协议/安全校验文章）
- **技术教程（`technical-tutorials`）**：70 页（`/clash/`、`/shadowrocket/`、`/wiki/`、`/tools/`、10 款在线工具、`/websites/`、`/apps/`、`/accounts/` 及配套协议/配置教程）
- **故障排查（`troubleshooting`）**：30 页（`/faq/` + 25 篇 FAQ 排障文章 + 4 篇 AI/账号报错排障文章）

---

## 四、五大统一数据库与来源溯源体系

1. **品牌数据库 `data/providers.json`**（48 家：46 在营、2 风险隔离）：补充 `dataProvenance`、`supportedSubscriptionFormats`、`compatibleClientSlugs`。
2. **套餐数据库 `data/plans.json`**（204 档：202 在营、2 归档）：补充 `sourceType`、`priceBasisNote`，全量每 GB 单价与折合月均价通过算术复算。
3. **优惠码数据库 `data/coupons.json`**（14 条）：补充 `sourceType`、`verificationMethod`、`lastCheckedAt`、`expiryPolicy`。
4. **测试证据数据库 `data/test-evidence.json` + `data/benchmarks/summary.json`**（48 条）：将硬编码在 `JilianyunInteractiveSuite.tsx` 的极连云 4 组 SpeedCentre+ 历史测速图迁移为单一事实源（`screenshot_reference`，明示白天单次测试边界），其余 45 家标注 `public_spec_only`，2 家风险主体标注 `suspended_risk`，拒绝任何虚构延迟/速率均值或假评分。
5. **运营状态数据库 `data/operational-status.json`**（48 条）：46 `operational`、1 `confirmed_defunct`（`naiyun` 2026-06 跑路失联）、1 `high_risk_warning`（`yinyun` 同主体预警）。
6. **品牌实体图谱 `brand-entities.json`**：完整输出 1 Publisher + 48 Brands + 16 SoftwareApplications + 8 Protocols。

---

## 五、发现并修复的具体问题

1. **薄弱页面扩充与去模板化**：扩充了 8 篇原 325–523 字零内链品牌档案（`xingdaomeng`, `jisucloud`, `lizione`, `qingyunti`, `shanhaijichang`, `jinyun`, `guangsuyun`, `kedajiasuqi`）与 12 篇原 167–632 字零内链客户端档案；首轮导出 `content-dedup.csv` 检出 8 篇品牌与 7 篇客户端存在模板相似度偏高，随即按各品牌真实套餐/协议/地区与客户端定位逐篇改写，最终实现 **214/214 `pass_unique`**。
2. **内链均衡度修复**：为 54 篇零内链文章补入 4–5 条自然语境关联内链；将 `airport/[slug].astro` 同类替代从固定指向前 4 家改为“同线路类别 + 相近月价”客观匹配；将 `articles/[id].astro` 相关阅读从固定取集群前 6 篇改为循环邻接选取，实现 **0 零入链孤岛页**。
3. **相对导入路径与构建门禁修复**：修复了 `src/pages/articles/index.astro`（`../` → `../../`）与 `src/utils/seo.ts`（`../../../brand-entities.json` → `../../brand-entities.json`）的导入错误，`astro check && tsc --noEmit` 达到 **0 errors, 0 warnings**。
4. **每周自动化与 AI 审核门禁升级**：新增 `scripts/verify-status.ts` 并接入 `scripts/weekly-update.ts` 与 `.github/workflows/weekly-content.yml`（同时修正过时的 `47/194` 为 `48/204`）；升级 `scripts/generate-article.ts` 强制新增 AI 稿件以 `draft: true` 落盘并通过正文 3-gram/标题 2-gram Jaccard 原创性查重与 `keyword-map.csv` 冲突拦截；升级 `scripts/review-article.ts` 检查可追溯 `sources` 与正文内链数量；升级 `scripts/indexnow.ts` 支持 `operational-status.json`、`test-evidence.json`、`benchmarks/summary.json` 及静态页路径映射。

---

## 六、验证结果汇总

- `npm run check`：`0 errors, 0 warnings, 23 hints`
- `npm run build`：`249 page(s) built`，`[jichang-build-link-check]` 扫描 249 HTML / 24,190 条链接与资源（0 死链、0 尾斜杠违规、0 漏标 `sponsored`），Pagefind 索引 248 页 / 85,823 词。
- `verify-providers.ts` / `verify-pricing.ts` / `verify-status.ts` / `check-coupons.ts` / `import-benchmarks.ts` / `validate-content.ts` / `check-duplicates.ts`：**全部 `PASSED`（0 errors）**。
- `check-links.ts --strict-dist`：249 HTML / 22,194 条 dist 链接 + 1,792 条源码链接，0 断链、0 尾斜杠违规。
- `seo-audit.ts --strict-dist`：249 HTML、249 Sitemap URL、1,223 段 JSON-LD，0 errors, 0 warnings。
- `weekly-update.ts --dry-run --offline`：13 项调度完成（12 通过，1 警告：`review-article.ts` 检出 1 条非阻塞建议警告，0 失败，0 机械修改时间戳）。
- `indexnow.ts --git-diff --dry-run`：就绪并通过演练（仅针对真实变更构造 Payload，不调用 Google Indexing API）。
- `export-seo-reports.ts`：`internal-links.csv` 6,517 条记录（0 broken），`content-dedup.csv` 214 篇 MDX（0 `non_pass`、0 零正文内链、0 零入链）。
- 交付物核验：`SEO-AUDIT.md`、`keyword-map.csv`、`internal-links.csv`、`content-dedup.csv`、`brand-entities.json`、`technical-seo-checklist.md` 全部就绪。
