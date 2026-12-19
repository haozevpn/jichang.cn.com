# JICHANG INDEX（机场索引）每周自动化核验与内容运营周报

- **生成时间 (UTC)**：`2026-12-19T04:07:16.876Z`
- **计划排期**：北京时间每周一上午 09:00 (UTC 01:00)（Cron: `0 1 * * 1`）
- **运行模式**：标准运行 | 联网校验
- **总览结论**：通过 **12** 项 · 警告 **0** 项 · 跳过 **0** 项 · 失败 **0** 项
- **时间戳防机械修改声明**：本周严格遵守 `forbidMechanicalTimestampBump: true`，未对无实质内容修改的文件机械变更 `updatedAt` / `dateModified` / `lastmod`（机械更新次数 = **0**）。

## 一、每周自动化调度流程图

```mermaid
flowchart LR
  A["每周一 09:00 CST (01:00 UTC)"] --> B["47家机场 / 194套餐 / 优惠码核验"]
  B --> C["16款客户端版本 & 测速防伪校验"]
  C --> D["BACKLOG / 集合一致性 & N-gram查重"]
  D --> E["旧文复核 (<=20) & 缺口选题 (<=8)"]
  E --> F["站内链接 & SEO 静态审计"]
  F --> G["生成审核 PR & 周报"]
  G --> H["Cloudflare Pages 构建部署成功后推送 IndexNow"]
```

## 二、全模块校验明细表

| 脚本模块 | 职责说明 | 状态 | 真实核验摘要 |
| :--- | :--- | :--- | :--- |
| `verify-providers.ts` | 47 家机场源数据与风险隔离校验 | ✅ 通过 | 全部 47 家机场校验通过（在营 45 家，风险隔离 2 家；前 8 位合作排序准确；39 家确定性排序完整；无凭据泄漏）。 |
| `verify-pricing.ts` | 套餐每 GB 算术成本、周期折算与价格异动校验 | ✅ 通过 | 已复算全部 194 档套餐每 GB 成本与周期折算；对比快照 data/price-history/2026-12.json 共发现 0 项价格/流量异动。 |
| `check-coupons.ts` | 优惠码格式、折扣率与在营状态校验 | ✅ 通过 | 全部 11 条优惠信息（含 9 个专属优惠码）格式、折扣率与在营状态双向校验通过。 |
| `check-client-versions.ts` | 16 款代理客户端官方入口与 GitHub Releases 版本核验 | ✅ 通过 | 已核验全部 16 款客户端官方链接及维护状态；GitHub 实时 Release 成功获取 11 款，离线/限流跳过 0 款，非 GitHub 商店/官网 5 款（绝不伪造版本号）。 |
| `import-benchmarks.ts` | 测速基准结构校验与真实外部报告导入 | ✅ 通过 | benchmarks/summary.json 结构与防虚假评分底线校验通过（已实测 0 家，待真实探针补录 45 家，风险隔离 2 家）。 |
| `validate-content.ts` | 内容集合、任务库与 BACKLOG 交叉一致性校验 | ✅ 通过 | 已核验 BACKLOG(150) / article-tasks(150) / providers(47 数据, 47 MDX) / clients(16 数据, 16 MDX) / articles(150 已落地 MDX)。 |
| `check-duplicates.ts` | 站内关键词、文章标题与正文 N-gram Jaccard 查重 | ✅ 通过 | 已核验 171 条关键词映射、150 个文章任务标题及 150 篇 MDX 正文（标题高相似对: 0，正文高相似对: 0）。 |
| `review-article.ts` | MDX 文章严格质量审查（直答、字数、Schema、凭据与重复度） | ✅ 通过 | 已审查 20 篇文章 MDX（平均 1577 字）与 47 篇机场评测 MDX：错误 0 条，警告 0 条。 |
| `research-topics.ts` | 高价值选题缺口分析与防内耗筛选（周上限 8 篇） | ✅ 通过 | 已完成 171 条词库与 150 项任务库缺口扫描（当前尚未生成正文任务 0 篇）；识别真正独立价值新候选 0 篇（周上限 8 篇）。 |
| `check-links.ts` | 全站内部链接完整性与 trailingSlash 规范检查 | ✅ 通过 | 已扫描 248 个构建 HTML（19396 条链接）及 1303 条源码链接：断链 0 条，尾斜杠违规 0 条。 |
| `seo-audit.ts` | 全站 SEO 审计（Title/Description/Canonical/H1/Sitemap/JSON-LD/防虚假评分） | ✅ 通过 | 已完成 248 个生成 HTML 页面、248 条 Sitemap URL 与 1116 段 JSON-LD 审计。 |
| `cloudflare-init.ts` | Cloudflare Pages / Bingbot / Googlebot 只读核验与变更计划 | ✅ 通过 | 已完成只读核验并输出待确认计划至 reports/cloudflare-dry-run-plan.md（远端只读查询: 未配置凭据已跳过；未执行任何 DNS/项目修改）。 |

## 三、每周限额与内容演进指标

| 指标项 | 策略上限 | 本周实际值 | 说明 |
| :--- | :--- | :--- | :--- |
| 复核旧文章数 | <= 20 篇/周 | 20 篇 | 基于 `src/content/articles/*.mdx` 真实审查计数 |
| 独立价值新选题建议 | <= 8 篇/周 | 0 篇 | 无新价值缺口时自动缩减以防站点内耗 |
| 本周 AI 实际新生成 | <= 8 篇/周 | 0 篇 | 未配置 AI Key 或未启用生产参数时不虚构调用 |
| 机械更新 lastmod 次数 | 0（严格禁止） | 0 次 | 仅实质数据或内容改动时允许更新 |

## 四、16 款客户端版本核验快照

| 客户端 | 维护状态 | 核验状态 | 实测最新 Release Tag |
| :--- | :--- | :--- | :--- |
| Clash Verge Rev (`clash-verge-rev`) | `active` | `verified_release` | `v2.6.0` |
| Clash Nyanpasu (`clash-nyanpasu`) | `active` | `verified_release` | `v2.0.1` |
| Clash Mi (`clash-mi`) | `active` | `verified_release` | `v1.0.34.2003` |
| Mihomo (Clash.Meta 内核) (`mihomo`) | `active` | `verified_release` | `v1.19.35` |
| FlClash (`flclash`) | `active` | `verified_release` | `v0.9.6` |
| Clash Meta for Android (`clash-meta-for-android`) | `archived` | `verified_release` | `v2.11.38` |
| Shadowrocket (小火箭) (`shadowrocket`) | `active` | `non_github_skipped` | — (未获取到或非 GitHub 源) |
| Quantumult X (圈X) (`quantumult-x`) | `active` | `non_github_skipped` | — (未获取到或非 GitHub 源) |
| Surge (`surge`) | `active` | `non_github_skipped` | — (未获取到或非 GitHub 源) |
| Stash (`stash`) | `active` | `non_github_skipped` | — (未获取到或非 GitHub 源) |
| Loon (`loon`) | `active` | `non_github_skipped` | — (未获取到或非 GitHub 源) |
| v2rayN (`v2rayn`) | `active` | `verified_release` | `7.25.6` |
| v2rayNG (`v2rayng`) | `active` | `verified_release` | `2.3.15` |
| sing-box (`sing-box`) | `active` | `verified_release` | `v1.14.10` |
| Hiddify (Hiddify-app) (`hiddify`) | `active` | `verified_release` | `v5.9.15` |
| NekoBox / NekoRay (`nekobox`) | `caution` | `verified_release` | `1.4.2` |

## 五、真实变更 URL 清单（仅用于发布后 IndexNow 推送）

- 本周源数据与套餐价格无实质变更，真实变更 URL 列表为空（**不触发无意义 IndexNow 提交，亦绝不对普通文章使用 Google Indexing API**）。

## 六、外部凭据与阻塞状态诚实清单

| 环境变量 / 凭据 | 当前状态 | 作用说明 |
| :--- | :--- | :--- |
| `OPENAI_API_KEY + OPENAI_MODEL` | ⚠️ 未配置 (已安全跳过) | 文章批量生产 / 修订（仅本地或 GitHub Actions，禁止进入 Cloudflare Pages 构建） |
| `GEMINI_API_KEY + GEMINI_MODEL` | ⚠️ 未配置 (已安全跳过) | 备选 Gemini 内容研究与生产接口 |
| `INDEXNOW_KEY` | ⚠️ 未配置 (已安全跳过) | 生产发布后向 api.indexnow.org 推送真实变更 URL |
| `BING_WEBMASTER_API_KEY / GSC_SERVICE_ACCOUNT_JSON` | ⚠️ 未配置 (已安全跳过) | 站长查询表现缺口拉取（当前未配置时自动降级为纯本地词库缺口分析） |
| `CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN` | ⚠️ 未配置 (已安全跳过) | Cloudflare Pages 只读项目检查（变更仅以 Dry-Run 计划供人工确认） |

