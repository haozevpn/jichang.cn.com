# JICHANG INDEX（机场索引）全栈静态门户

> **官方网站**：[https://jichang.cn.com/](https://jichang.cn.com/)  
> **定位**：专业机场推荐、梯子推荐、深度评测、套餐对比、客户端官方资源下载与网络技术教程门户。  
> **核心理念**：发现优质连接，建立自己的网络选择标准。

---

## 一、核心技术栈

- **构建框架**：Astro 5 (Static SSG, `output: "static"`, `trailingSlash: "always"`)
- **语言与校验**：TypeScript + `@astrojs/check` + Zod Content Collections
- **样式架构**：Tailwind CSS v4 + CSS Design Tokens (`src/styles/tokens.css`, `light-dark()` + `prefers-color-scheme`)
- **交互岛屿**：React 19 Islands + Motion (`motion/react`, 全程遵循 `prefers-reduced-motion`)
- **全站检索**：Pagefind 静态全文引擎 (`Ctrl/Cmd + K`) + 结构化降级检索
- **测试验收**：Playwright 端到端功能与多宽度响应式回归测试

---

## 二、Cloudflare Pages 永久构建配置

请保持以下 Cloudflare Pages 生产环境配置，切勿更改：

| 配置项 | 固定配置值 |
| :--- | :--- |
| Framework preset | `Astro` |
| Build command | `npm run build`（即 `astro check && astro build && pagefind --site dist`） |
| Build output directory | `dist` |
| Node.js version | `22`（见 `.node-version`） |
| Production branch | `main` |
| Root directory | 仓库根目录 |

> **重要合规说明**：Cloudflare Pages 构建流程绝不运行任何 AI 文章生成脚本、外部网络抓取或不可控 API 请求。所有数据更新与内容审核仅在本地开发或 GitHub Actions 每周运营流程中完成后合入 `main`。

---

## 三、全站结构与数据库清单

- `data/providers.json`：全库 47 家机场档案（#01–#08 按合作序固定排列，#09–#47 采用确定性随机种子 `20261218` 排序，并隔离标注跑路主体“奈云”及高危主体“隐云”）。
- `data/plans.json`：全库 194 档公开套餐与算术每 GB 单价统一数据库。
- `data/coupons.json`：已核验优惠码与多周期自动减免规则。
- `data/clients.json`：16 款主流代理客户端官方开源与 App Store 档案（标注 Clash Meta for Android 已归档）。
- `data/benchmarks/summary.json` & `data/price-history/2026-12.json`：透明评测口径与价格历史基线。
- `data/keyword-map.csv`：171 条搜索关键词到权威承接 URL 的映射表，防近义词门页内耗。
- `src/content/articles/`：6 大集群共 150 篇深度评测、百科与排障文章。
- `src/content/providers/`：47 家机场深度评测与档案 MDX（含 5000 字级核心专题 `jilianyun.mdx`）。
- `src/content/clients/`：16 款客户端深度教程与安装指南 MDX。

---

## 四、本地开发、测试与部署流程

```bash
# 1. 安装依赖（Node.js 22+）
npm ci

# 2. 启动本地开发服务器
npm run dev

# 3. 完整静态类型与 Astro Schema 检查
npm run check

# 4. 完整构建与 Pagefind 静态索引生成
npm run build

# 5. 运行 Playwright 全站功能与多视口测试
npm run test
```

---

## 五、自动化每周内容运营与脚本

- GitHub Actions 定时任务位于 `.github/workflows/weekly-content.yml`（北京时间每周一上午 9 点 / UTC `0 1 * * 1`）。
- 全部 17 个自动化运营与审计脚本位于 `scripts/`：
  - 内容管理：`bootstrap-content.ts`, `weekly-update.ts`, `generate-article.ts`, `review-article.ts`, `research-topics.ts`
  - 数据核验：`verify-providers.ts`, `verify-pricing.ts`, `check-coupons.ts`, `check-client-versions.ts`, `import-benchmarks.ts`
  - 质量与 SEO：`check-duplicates.ts`, `check-links.ts`, `validate-content.ts`, `seo-audit.ts`, `indexnow.ts`, `weekly-report.ts`, `cloudflare-init.ts`
- Linux Crontab 备用部署文档详见 `scripts/README-CRON.md`。
- 如需接入自动 AI 扩写或站长数据 API，请在 GitHub Secrets 中配置 `.env.example` 内对应密钥（严禁将密钥提交至仓库）。

---

## 六、已知阻塞项与待补齐外部资源

1. 本仓库初始无外部 `历史五个博客源码`、`极连云评测截图`、`关键字优先级.txt` 与独立 `150篇文章标题库` 文件；已依据用户提供的 47 家完整资料、合作排序与 200+ 长尾问题库全面补齐 `ARTICLE-BACKLOG.md` 及对应 150 篇文章，并实现站内交叉查重保护。
2. 当前离线/静态构建环境尚未挂载三网跨境实测代理探针，遵循严禁伪造评测结果的准则，全站未生成虚假评分与虚构测速数字；可通过 `scripts/import-benchmarks.ts` 接入真实探针日志或利用 `/tools/latency-logger/` 本地记录。
3. GSC、Bing Webmaster 与 Cloudflare 生产部署 Token 需用户配置环境变量后启用在线自动提交。
