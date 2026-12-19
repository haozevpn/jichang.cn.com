# JICHANG INDEX（机场索引）Linux Crontab 备用自动执行说明

当需要在自建 Linux / macOS 服务器（而非 GitHub Actions）执行每周核验与内容自动化任务时，可按以下规范配置 Crontab。

## 一、推荐调度频率
- **北京时间每周一上午 09:00** 对应 **UTC 每周一 01:00**：`0 1 * * 1`
- 如果服务器系统时区已设为 `Asia/Shanghai`，则写作 `0 9 * * 1`；若服务器时区为 `UTC`，请务必写作 `0 1 * * 1`。

## 二、Crontab 配置示例（UTC 时区服务器）

```cron
SHELL=/bin/bash
PATH=/usr/local/bin:/usr/bin:/bin

# 每周一北京时间 09:00 (UTC 01:00) 执行每周核验与周报生成，使用 flock 防止重叠运行
0 1 * * 1 cd /opt/jichang.cn.com && /usr/bin/flock -n /tmp/jichang-weekly.lock bash -lc 'set -a && [ -f .env ] && source .env && set +a && npx tsx scripts/weekly-update.ts >> reports/cron-weekly.log 2>&1'
```

## 三、常用运维命令速查

```bash
# 1. 手动执行全套每周核验与周报生成（不联网查询 GitHub 可加 --offline）
npx tsx scripts/weekly-update.ts

# 2. 单独重新汇总生成最新周报 (reports/weekly-report-latest.md)
npx tsx scripts/weekly-report.ts

# 3. 断点续跑批量内容初始化（带 .bootstrap.lock 任务锁，需配置 AI 凭据与模型 env）
npx tsx scripts/bootstrap-content.ts --concurrency=2 --budget=5.0

# 4. 构建静态站并校验全部生成 HTML 断链与 SEO（纯静态，不调用 AI）
npm run build && npx tsx scripts/check-links.ts --strict-dist && npx tsx scripts/seo-audit.ts --strict-dist

# 5. 仅在确认生产已发布后，推送真实变更 URL 至 IndexNow（先用 --dry-run 演练）
npx tsx scripts/indexnow.ts --git-diff --dry-run
```

## 四、严格操作边界提醒
1. **Cloudflare Pages 纯净构建**：严禁在 Cloudflare Pages 构建命令或环境变量中引入 AI API Key、OpenAI/Gemini 或外部科研 API。
2. **严禁机械刷时间戳**：脚本在未发现价格/内容实质变动时，不会修改 `updatedAt`、`dateModified` 或 `lastmod`。
3. **禁止滥用 Google Indexing API**：普通博客与机场评测文章仅通过 Sitemap 与 IndexNow 提交变更，绝不调用 Google Indexing API。
4. **锁文件冲突排查**：如异常中断残留 `.bootstrap.lock`，`bootstrap-content.ts` 会校验 PID 存活状态自动清理失效锁，也可人工核查进程后删除。
