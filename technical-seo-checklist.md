# 技术 SEO、GEO、AEO 与内容治理检查表（Technical SEO Checklist）

> 适用站点：`https://jichang.cn.com/`（机场索引）  
> 架构基线：Astro 5 静态生成（`output: 'static'`, `trailingSlash: 'always'`, `build.format: 'directory'`）+ Cloudflare Pages + Pagefind  
> 核验时间：2026-12-20

## 一、信息架构与关键词治理（Google SEO / Bing SEO）

- [x] 全站 248 个可索引 URL（24 静态页 + 48 品牌 + 16 客户端 + 10 工具 + 150 文章）全部录入 `keyword-map.csv`（并同步 `data/keyword-map.csv`），无缺失页面。
- [x] 每个可索引页面拥有唯一主关键词、明确搜索意图（`commercial` / `informational` / `transactional` / `navigational`）及内容职责，零主关键词冲突。
- [x] 核心入口职责边界清晰：首页（`机场推荐`）、`/ladder/`（`梯子推荐`）、`/ranking/`（`机场排行榜`）、`/airport/`（`机场大全`）彼此去蚕食且清理双重年份堆砌。
- [x] 跨集合去蚕食完成：`rec-01..04` 与 `/stable/`、`/cheap/`、`/dedicated/`、`/traffic/` 分化；`rev-01..12` 与 `/airport/<slug>/` 分化，并同步更新 `ARTICLE-BACKLOG.md`、`data/article-tasks.json` 及 MDX Frontmatter。
- [x] 建立六大内容集群：`商业推荐`、`品牌测评`、`细分选购需求`、`客户端兼容性`、`技术教程`、`故障排查`（权威映射文件：`src/utils/clusters.ts`）。
- [x] 验证命令：`npx tsx scripts/validate-content.ts`、`npx tsx scripts/check-duplicates.ts`

## 二、统一 SEO Layout 与结构化数据

- [x] 建立统一 `src/components/seo/SeoHead.astro` 与 `src/layouts/SeoLayout.astro`（`BaseLayout.astro` 作为兼容薄封装委托至 `SeoLayout.astro`）。
- [x] 统一管理 `<title>`、`<meta name="description">`、`<meta name="keywords">`、`<link rel="canonical">`、`<meta name="robots">`、Open Graph（含 `article:*`）与 Twitter Card。
- [x] `404.astro` 设置 `noindex, follow` 并省略自指 `canonical`。
- [x] `BreadcrumbList` JSON-LD 仅通过 `SeoHead.astro` 统一输出一次，各内页 `<Breadcrumbs emitSchema={false} />` 避免重复结构化数据。
- [x] 输出可追溯实体图谱引用：`Organization`（`@id: #organization`）、`WebSite`（`@id: #website`）、`Brand`、`SoftwareApplication`、`Dataset`（`/ranking/` 与 `/compare/`）、`ItemList`、`FAQPage`（仅真实问答，绝无 `AggregateRating` / `ratingValue` 虚假评分）。
- [x] 验证命令：`npx tsx scripts/seo-audit.ts --strict-dist`

## 三、五大统一数据库与数据溯源（E-E-A-T / GEO）

- [x] 品牌数据库 `data/providers.json`（48 家：46 在营 + 2 风险隔离），新增 `dataProvenance`、`supportedSubscriptionFormats`、`compatibleClientSlugs`。
- [x] 套餐数据库 `data/plans.json`（204 档：202 在营 + 2 归档），新增 `sourceType`、`priceBasisNote`，每 GB 单价经算术复算核验。
- [x] 优惠码数据库 `data/coupons.json`（14 条），新增 `sourceType`、`verificationMethod`、`lastCheckedAt`、`expiryPolicy`。
- [x] 测试证据数据库 `data/test-evidence.json`（48 条）与 `data/benchmarks/summary.json` 同步：极连云 4 组历史 SpeedCentre+ 截图已从硬编码迁移至统一数据源，其余 45 家标注 `public_spec_only`，2 家风险主体标注 `suspended_risk`，绝不虚构延迟/带宽数值。
- [x] 运营状态数据库 `data/operational-status.json`（48 条）：46 `operational`、1 `confirmed_defunct`（`naiyun`）、1 `high_risk_warning`（`yinyun`）。
- [x] 品牌实体图谱 `brand-entities.json`：包含 1 个 Publisher、48 个 Brand、16 个 SoftwareApplication 与 8 个核心线路/协议实体。
- [x] 验证命令：`npx tsx scripts/verify-providers.ts`、`npx tsx scripts/verify-pricing.ts`、`npx tsx scripts/verify-status.ts`、`npx tsx scripts/check-coupons.ts`、`npx tsx scripts/import-benchmarks.ts`

## 四、商业推广分离与内容质量

- [x] 商业合作推广外链全部标注 `rel="sponsored noopener noreferrer"` 并在页面显著披露。
- [x] `RankingTableIsland.tsx` 彻底移除“站点索引序/商业默认序”排序按钮，仅保留纯客观指标（每 GB 单价、最低月价、最大配额、架构等级优先）。
- [x] `SmartSelectorIsland.tsx` 默认按每 GB 算术成本升序排序，支持切换按折合月价/流量配额排序。
- [x] 首页重构为 7 个高密度无重复区块（简明答案、客观比较、独立披露商业展位、四步选型方法、六大集群入口、全库索引与更新日志、真实 FAQ）。
- [x] `/download/` 新增静态 HTML「16 款客户端 × 协议兼容性矩阵」。
- [x] 扩充 8 篇薄弱品牌档案 MDX 与 12 篇薄弱客户端档案 MDX，所有内容基于真实数据库参数，无虚构跑分。
- [x] 全站 54 篇零内链文章补全自然上下文关联内链，并在 `airport/[slug].astro`、`clients/[slug].astro`、`articles/[id].astro` 实现均衡互链（消除仅链向固定前几项的孤岛效应）。
- [x] GEO / AEO 优化：每篇长文配备直答结论（`directAnswer`）、适用前提、标准术语、来源列表与真实 FAQ；`public/llms.txt` 同步更新无年份堆砌版本。

## 五、抓取、索引、分发与构建期死链拦截

- [x] `public/robots.txt` 放行 `/_astro/` CSS/JS 资产及 Bingbot / Googlebot / AI 搜索爬虫，声明 `Sitemap: https://jichang.cn.com/sitemap-index.xml`。
- [x] `astro.config.mjs` 基于五大数据库真实 `verifiedAt`/`lastCheckedAt` 计算核心页 Sitemap `lastmod`，过滤 `/404/` 与 `/draft/`。
- [x] 新增纯静态 RSS 2.0 订阅源 `src/pages/rss.xml.ts`（含最新文章与运营风险预警），并在 `SeoHead.astro`、`SiteFooter.astro`、`sitemap.astro`、`public/_headers` 正确声明。
- [x] 完善 `public/_redirects`：新增 `/feed`、`/feed.xml`、`/providers/`、`/benchmarks/`、`/status/` 等 301 重定向规则，所有页面目标严格尾斜杠且无循环。
- [x] 新增构建期集成 `src/integrations/build-link-check.mjs`：在 `astro:build:done` 阶段检查关键产物存在性、全站死链、尾斜杠规范、静态资源及 `rel="sponsored"`，未改变 `package.json` `build` 命令与 Cloudflare Pages 设置。
- [x] IndexNow（`scripts/indexnow.ts`）仅提交真实变更 URL，已支持 `data/operational-status.json`、`data/test-evidence.json` 与静态页路径映射；绝不对普通文章滥用 Google Indexing API。
- [x] 验证命令：`npm run check`、`npm run build`、`npx tsx scripts/check-links.ts --strict-dist`、`npx tsx scripts/indexnow.ts --git-diff --dry-run`

## 六、每周自动化核验与 AI 发布前审核门禁

- [x] 每周核验总控 `scripts/weekly-update.ts` 已接入 `verify-status.ts`，仅在套餐、优惠码、客户端版本、运营状态或文章确实发生实质变化时记录变更 URL，严禁机械刷新时间戳。
- [x] `scripts/generate-article.ts` 强制所有新增 AI 稿件以 `draft: true` 落盘，并内置正文 3-gram / 标题 2-gram Jaccard 查重与 `keyword-map.csv` 主词冲突门禁。
- [x] `scripts/review-article.ts` 增强事实来源（`sources`）与正文内链数量检查。
- [x] `.github/workflows/weekly-content.yml` 修正过时文案（`47/194` → `48/204`）并加入 `verify-status.ts` 步骤。
- [x] 验证命令：`npx tsx scripts/weekly-update.ts --dry-run --offline`
