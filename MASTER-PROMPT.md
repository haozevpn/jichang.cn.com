# JICHANG INDEX (机场索引) 项目主规范与阻塞项记录

## 一、核心工程定位
- 正式域名：`https://jichang.cn.com/`
- 英文名称：JICHANG INDEX
- 中文名称：机场索引
- 宣传语：发现优质连接，建立自己的网络选择标准。
- 构建与托管：Cloudflare Pages（`npm run build` -> `astro check && astro build && pagefind --site dist`，输出目录 `dist`，Node.js 22，`trailingSlash: 'always'`）。

## 二、已导入真实资料与源数据核验状态
1. **47 家机场完整资料**：已全量录入 `data/providers.json`、`data/plans.json`、`data/coupons.json`（含全部注册推广链接、优惠码、套餐价格、流量与设备限制；前 8 位按极连云→光年梯→快狸→大佬云→速界→瞬云→环球梯→神行加速固定排序，其余 39 家采用固定种子 `20261218` 随机排列；奈云标红已跑路、隐云标红高危预警并隔离购买诱导）。
2. **16 款主流客户端**：已核验官方开源仓库或 App Store 入口，收录于 `data/clients.json`（明确标注 Clash Meta for Android 已归档及 NekoRay/NekoBox 分支状况）。
3. **200+ 长尾问题库与 150 篇文章库**：已梳理并去重合并为 `ARTICLE-BACKLOG.md` 与 `data/article-tasks.json`，覆盖 6 大集群（30+30+30+20+25+15=150篇）。

## 三、阻塞项与未提供资源真实记录
为遵守严谨工程与真实性要求，以下未在工作区中直接提供或无法在无凭据静态构建环境中运行的项目，已如实记录，未进行虚假编造：
1. **历史五个博客源码 / UI 与内容查重外源样本**：工作区初始为空，未提供历史博客源码或站点域名；站内已实现完整交叉查重脚本 `scripts/check-duplicates.ts` 保护 150 篇文章互不雷同，待接入历史站点目录后可直接比对。
2. **极连云评测截图原图**：未附图片文件；评测页 `/airport/jilianyun/` 已基于用户提供的真实文字资料 + 原创技术架构矢量图与数据可视化组件深度编写（目标约 5000 字）。
3. **真实三网晚高峰跨境测速数据**：当前本地构建节点未配置跨境三网实测代理探针，遵循“缺少真实实测数据时，不生成虚假综合评分”原则，全站不展示捏造评分或虚构测速数字；已开发 `data/benchmarks/summary.json` 结构与“网络延迟记录工具”留待真实测速后导入。
4. **外部密钥与服务凭据**：`OPENAI_API_KEY` / `GEMINI_API_KEY`、Cloudflare API Token、Google Search Console 与 Bing Webmaster API Key、`INDEXNOW_KEY` 生产验证状态未配置；自动化脚本均已具备完整逻辑、安全密钥读取及清晰跳过/待配置提示。
