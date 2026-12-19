# Cloudflare Pages 部署与爬虫放行核验计划（只读 Dry-Run Plan）

> 生成时间：2026-12-18T15:59:23.697Z  
> 安全声明：**本脚本仅执行只读检查与变更计划生成，绝对不会私自修改域名、DNS 解析、WAF 防火墙或 Cloudflare Pages 项目配置。以下全部变更建议均需用户审阅确认后在 Cloudflare 控制台生效。**

| 检查类别 | 本地/远端只读核验现状 | 状态 | 待用户确认操作事项 |
| :--- | :--- | :--- | :--- |
| Pages 构建配置 | 构建命令 "astro check && astro build && pagefind --site dist"，输出目录 "dist"，Node 22 | OK | 请在 Cloudflare Pages > Settings > Builds & deployments 确认 Build command = `npm run build`、Output directory = `dist`、Environment variable `NODE_VERSION=22`（且禁止配置 OPENAI/GEMINI 等 AI 密钥到 Pages 构建环境）。 |
| 运行时版本 | .node-version = "22" | OK | 确认 Cloudflare Pages 运行环境锁定 Node.js 22。 |
| 边缘响应头与 301 重定向 | public/_headers (存在) / public/_redirects (存在) | OK | Cloudflare Pages 部署后将自动生效 _headers 与 _redirects；此外建议在 Cloudflare Dashboard > Rules 手动核验 `www.jichang.cn.com/*` -> `https://jichang.cn.com/$1` (301) 与 Always Use HTTPS。 |
| Googlebot / Bingbot 爬虫放行 | public/robots.txt 放行主站并声明 Sitemap (正常) | OK | 请在 Cloudflare Dashboard > Security > Bots & WAF 中手动确认：   1) 已放行已验证爬虫 (Verified Bots: Googlebot / Bingbot / Applebot)，避免 Bot Fight Mode 拦截抓取；   2) 放行 `/sitemap-index.xml`、`/sitemap-0.xml` 与 `/jichangcncom2026indexnowkey8848.txt` 免除质询 (Skip Managed Challenge)。 |
| Cloudflare 远端只读核验 | skipped（未配置 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN） | ATTENTION | 所有域名解析（DNS）、HTTPS 规则、Pages 项目关联及 WAF 爬虫放行规则须由用户审阅本变更计划后在控制台手动确认生效。 |

## 关键合规红线核对
- [x] `npm run build` 仅执行 `astro check && astro build && pagefind --site dist`，不含任何 AI 调用或外部科研 API。
- [x] `public/robots.txt` 未误屏蔽 `Googlebot` / `Bingbot`，正确指向 `https://jichang.cn.com/sitemap-index.xml`。
- [x] IndexNow 验证文件 `/jichangcncom2026indexnowkey8848.txt` 已置于 `public/`。
