import {
  fileExists,
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  readJsonFile,
  writeJsonFile,
  writeTextFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import { loadAutomationConfig } from './lib/content.ts';
import { runVerifyProviders } from './verify-providers.ts';
import { runVerifyPricing } from './verify-pricing.ts';
import { runVerifyStatus } from './verify-status.ts';
import { runCheckCoupons } from './check-coupons.ts';
import { runCheckClientVersions } from './check-client-versions.ts';
import { runImportBenchmarks } from './import-benchmarks.ts';
import { runValidateContent } from './validate-content.ts';
import { runCheckDuplicates } from './check-duplicates.ts';
import { runReviewArticles } from './review-article.ts';
import { runResearchTopics } from './research-topics.ts';
import { runCheckLinks } from './check-links.ts';
import { runSeoAudit } from './seo-audit.ts';
import { runCloudflareInitCheck } from './cloudflare-init.ts';
import { runGenerateArticleCli } from './generate-article.ts';

export interface WeeklyExecutionBundle {
  executedAt: string;
  dryRun: boolean;
  offline: boolean;
  reports: ScriptCheckReport[];
  dateModifiedBumpedCount: number;
  changedUrls: string[];
  weeklyLimits: {
    maxNewArticles: number;
    maxReviewArticles: number;
    actualReviewedCount: number;
    actualNewTopicCandidates: number;
    actualGeneratedNewArticles: number;
  };
}

export async function collectWeeklyVerificationBundle(options?: {
  dryRun?: boolean;
  offline?: boolean;
  produceMissing?: boolean;
}): Promise<WeeklyExecutionBundle> {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();
  const dryRun = Boolean(options?.dryRun);
  const offline = Boolean(options?.offline);

  const reports: ScriptCheckReport[] = [];

  reports.push(runVerifyProviders());
  const pricingReport = runVerifyPricing({ writeSnapshot: !dryRun });
  reports.push(pricingReport);
  const statusReport = runVerifyStatus();
  reports.push(statusReport);
  reports.push(runCheckCoupons());
  reports.push(
    await runCheckClientVersions({
      offline,
      writeReportFile: !dryRun,
    })
  );
  reports.push(runImportBenchmarks());
  reports.push(runValidateContent());
  reports.push(runCheckDuplicates());

  // 复核旧文章（每周严格限制不超过 maxReviewArticles = 20 篇）
  const reviewReport = runReviewArticles({
    limit: config.weeklyLimits.maxReviewArticles,
    includeProviders: true,
  });
  reports.push(reviewReport);

  // 高价值缺口研究（最多 8 篇，无独立价值则缩减至 0）
  const researchReport = runResearchTopics({ writeOutput: !dryRun });
  reports.push(researchReport);

  // 仅当显式开启 --produce 时（且有 AI 凭据与周限额内待生成文章），才执行 <= maxNewArticles 篇生成（默认草稿待人工审核）
  let actualGeneratedNewArticles = 0;
  if (options?.produceMissing && !dryRun) {
    const genReport = await runGenerateArticleCli({
      onlyMissing: true,
      limit: config.weeklyLimits.maxNewArticles,
    });
    reports.push(genReport);
    actualGeneratedNewArticles = Number(genReport.metrics.generatedCount ?? 0);
  }

  reports.push(runCheckLinks());
  reports.push(runSeoAudit());
  reports.push(
    await runCloudflareInitCheck({
      writePlanFile: !dryRun,
    })
  );

  // 严格遵守 dateModifiedPolicy：仅当价格/运营状态等发生真实变动时才记录待推送 URL
  const changedUrls = new Set<string>();
  for (const diff of pricingReport.diffs) {
    changedUrls.add(`/airport/${diff.providerSlug}/`);
    changedUrls.add('/compare/');
  }
  for (const slug of statusReport.statusChangedSlugs) {
    changedUrls.add(`/airport/${slug}/`);
    changedUrls.add('/airport/');
  }

  const bundle: WeeklyExecutionBundle = {
    executedAt,
    dryRun,
    offline,
    reports,
    dateModifiedBumpedCount: 0, // 绝不机械批量修改 dateModified/lastmod
    changedUrls: [...changedUrls],
    weeklyLimits: {
      maxNewArticles: config.weeklyLimits.maxNewArticles,
      maxReviewArticles: config.weeklyLimits.maxReviewArticles,
      actualReviewedCount: reviewReport.reviewed.length,
      actualNewTopicCandidates: researchReport.recommendedNewArticles.length,
      actualGeneratedNewArticles,
    },
  };

  if (!dryRun) {
    writeJsonFile(config.paths.changesOutput, {
      generatedAt: executedAt,
      dateModifiedPolicyEnforced: config.dateModifiedPolicy.forbidMechanicalTimestampBump,
      mechanicalTimestampChanges: 0,
      priceDiffCount: pricingReport.diffs.length,
      priceDiffs: pricingReport.diffs,
      changedUrls: bundle.changedUrls,
      weeklyLimits: bundle.weeklyLimits,
      summaryByScript: reports.map((r) => ({
        script: r.script,
        status: r.status,
        summary: r.summary,
      })),
    });
  }

  return bundle;
}

export function buildWeeklyReportMarkdown(bundle: WeeklyExecutionBundle): string {
  const config = loadAutomationConfig();
  const statusBadge = (s: ScriptCheckReport['status']): string => {
    switch (s) {
      case 'passed':
        return '✅ 通过';
      case 'warning':
        return '⚠️ 警告';
      case 'failed':
        return '❌ 失败';
      case 'skipped':
        return '⏭️ 跳过';
    }
  };

  const failedCount = bundle.reports.filter((r) => r.status === 'failed').length;
  const warnCount = bundle.reports.filter((r) => r.status === 'warning').length;
  const skippedCount = bundle.reports.filter((r) => r.status === 'skipped').length;
  const passedCount = bundle.reports.filter((r) => r.status === 'passed').length;

  const clientVerData = fileExists('reports/client-versions-latest.json')
    ? readJsonFile<{
        items?: Array<{
          slug: string;
          name: string;
          checkStatus: string;
          latestTag: string | null;
          maintenanceStatus: string;
        }>;
      }>('reports/client-versions-latest.json')
    : null;

  const lines: string[] = [
    '# JICHANG INDEX（机场索引）每周自动化核验与内容运营周报',
    '',
    `- **生成时间 (UTC)**：\`${bundle.executedAt}\``,
    `- **计划排期**：${config.schedule.localScheduleDescription}（Cron: \`${config.schedule.cronUtc}\`）`,
    `- **运行模式**：${bundle.dryRun ? '演练 (--dry-run)' : '标准运行'} | ${bundle.offline ? '离线跳过外网 API (--offline)' : '联网校验'}`,
    `- **总览结论**：通过 **${passedCount}** 项 · 警告 **${warnCount}** 项 · 跳过 **${skippedCount}** 项 · 失败 **${failedCount}** 项`,
    `- **时间戳防机械修改声明**：本周严格遵守 \`forbidMechanicalTimestampBump: true\`，未对无实质内容修改的文件机械变更 \`updatedAt\` / \`dateModified\` / \`lastmod\`（机械更新次数 = **${bundle.dateModifiedBumpedCount}**）。`,
    '',
    '## 一、每周自动化调度流程图',
    '',
    '```mermaid',
    'flowchart LR',
    '  A["每周一 09:00 CST (01:00 UTC)"] --> B["全库机场 / 公开套餐 / 优惠码核验"]',
    '  B --> C["16款客户端版本 & 测速防伪校验"]',
    '  C --> D["BACKLOG / 集合一致性 & N-gram查重"]',
    '  D --> E["旧文复核 (<=20) & 缺口选题 (<=8)"]',
    '  E --> F["站内链接 & SEO 静态审计"]',
    '  F --> G["生成审核 PR & 周报"]',
    '  G --> H["Cloudflare Pages 构建部署成功后推送 IndexNow"]',
    '```',
    '',
    '## 二、全模块校验明细表',
    '',
    '| 脚本模块 | 职责说明 | 状态 | 真实核验摘要 |',
    '| :--- | :--- | :--- | :--- |',
    ...bundle.reports.map(
      (r) =>
        `| \`${r.script}\` | ${r.title} | ${statusBadge(r.status)} | ${r.summary.replace(/\|/g, '/')} |`
    ),
    '',
    '## 三、每周限额与内容演进指标',
    '',
    '| 指标项 | 策略上限 | 本周实际值 | 说明 |',
    '| :--- | :--- | :--- | :--- |',
    `| 复核旧文章数 | <= ${bundle.weeklyLimits.maxReviewArticles} 篇/周 | ${bundle.weeklyLimits.actualReviewedCount} 篇 | 基于 \`src/content/articles/*.mdx\` 真实审查计数 |`,
    `| 独立价值新选题建议 | <= ${bundle.weeklyLimits.maxNewArticles} 篇/周 | ${bundle.weeklyLimits.actualNewTopicCandidates} 篇 | 无新价值缺口时自动缩减以防站点内耗 |`,
    `| 本周 AI 实际新生成 | <= ${bundle.weeklyLimits.maxNewArticles} 篇/周 | ${bundle.weeklyLimits.actualGeneratedNewArticles} 篇 | 未配置 AI Key 或未启用生产参数时不虚构调用 |`,
    `| 机械更新 lastmod 次数 | 0（严格禁止） | ${bundle.dateModifiedBumpedCount} 次 | 仅实质数据或内容改动时允许更新 |`,
    '',
  ];

  if (clientVerData?.items && clientVerData.items.length > 0) {
    lines.push('## 四、16 款客户端版本核验快照', '');
    lines.push('| 客户端 | 维护状态 | 核验状态 | 实测最新 Release Tag |');
    lines.push('| :--- | :--- | :--- | :--- |');
    for (const item of clientVerData.items) {
      lines.push(
        `| ${item.name} (\`${item.slug}\`) | \`${item.maintenanceStatus}\` | \`${item.checkStatus}\` | ${item.latestTag ? `\`${item.latestTag}\`` : '— (未获取到或非 GitHub 源)'} |`
      );
    }
    lines.push('');
  }

  lines.push('## 五、真实变更 URL 清单（仅用于发布后 IndexNow 推送）', '');
  if (bundle.changedUrls.length === 0) {
    lines.push('- 本周源数据与套餐价格无实质变更，真实变更 URL 列表为空（**不触发无意义 IndexNow 提交，亦绝不对普通文章使用 Google Indexing API**）。');
  } else {
    for (const u of bundle.changedUrls) {
      lines.push(`- \`${u}\``);
    }
  }
  lines.push('');

  lines.push('## 六、外部凭据与阻塞状态诚实清单', '');
  const envChecks = [
    {
      name: 'OPENAI_API_KEY + OPENAI_MODEL',
      ok: Boolean(process.env.OPENAI_API_KEY?.trim() && process.env.OPENAI_MODEL?.trim()),
      purpose: '文章批量生产 / 修订（仅本地或 GitHub Actions，禁止进入 Cloudflare Pages 构建）',
    },
    {
      name: 'GEMINI_API_KEY + GEMINI_MODEL',
      ok: Boolean(process.env.GEMINI_API_KEY?.trim() && process.env.GEMINI_MODEL?.trim()),
      purpose: '备选 Gemini 内容研究与生产接口',
    },
    {
      name: 'INDEXNOW_KEY',
      ok: Boolean(process.env.INDEXNOW_KEY?.trim()),
      purpose: '生产发布后向 api.indexnow.org 推送真实变更 URL',
    },
    {
      name: 'BING_WEBMASTER_API_KEY / GSC_SERVICE_ACCOUNT_JSON',
      ok: Boolean(
        process.env.BING_WEBMASTER_API_KEY?.trim() ||
          process.env.GSC_SERVICE_ACCOUNT_JSON?.trim()
      ),
      purpose: '站长查询表现缺口拉取（当前未配置时自动降级为纯本地词库缺口分析）',
    },
    {
      name: 'CLOUDFLARE_ACCOUNT_ID + CLOUDFLARE_API_TOKEN',
      ok: Boolean(
        process.env.CLOUDFLARE_ACCOUNT_ID?.trim() &&
          process.env.CLOUDFLARE_API_TOKEN?.trim()
      ),
      purpose: 'Cloudflare Pages 只读项目检查（变更仅以 Dry-Run 计划供人工确认）',
    },
  ];
  lines.push('| 环境变量 / 凭据 | 当前状态 | 作用说明 |');
  lines.push('| :--- | :--- | :--- |');
  for (const e of envChecks) {
    lines.push(
      `| \`${e.name}\` | ${e.ok ? '✅ 已配置' : '⚠️ 未配置 (已安全跳过)'} | ${e.purpose} |`
    );
  }
  lines.push('');

  return `${lines.join('\n')}\n`;
}

export function buildCronReadmeMarkdown(): string {
  return [
    '# JICHANG INDEX（机场索引）Linux Crontab 备用自动执行说明',
    '',
    '当需要在自建 Linux / macOS 服务器（而非 GitHub Actions）执行每周核验与内容自动化任务时，可按以下规范配置 Crontab。',
    '',
    '## 一、推荐调度频率',
    '- **北京时间每周一上午 09:00** 对应 **UTC 每周一 01:00**：`0 1 * * 1`',
    '- 如果服务器系统时区已设为 `Asia/Shanghai`，则写作 `0 9 * * 1`；若服务器时区为 `UTC`，请务必写作 `0 1 * * 1`。',
    '',
    '## 二、Crontab 配置示例（UTC 时区服务器）',
    '',
    '```cron',
    'SHELL=/bin/bash',
    'PATH=/usr/local/bin:/usr/bin:/bin',
    '',
    '# 每周一北京时间 09:00 (UTC 01:00) 执行每周核验与周报生成，使用 flock 防止重叠运行',
    '0 1 * * 1 cd /opt/jichang.cn.com && /usr/bin/flock -n /tmp/jichang-weekly.lock bash -lc \'set -a && [ -f .env ] && source .env && set +a && npx tsx scripts/weekly-update.ts >> reports/cron-weekly.log 2>&1\'',
    '```',
    '',
    '## 三、常用运维命令速查',
    '',
    '```bash',
    '# 1. 手动执行全套每周核验与周报生成（不联网查询 GitHub 可加 --offline）',
    'npx tsx scripts/weekly-update.ts',
    '',
    '# 2. 单独重新汇总生成最新周报 (reports/weekly-report-latest.md)',
    'npx tsx scripts/weekly-report.ts',
    '',
    '# 3. 断点续跑批量内容初始化（带 .bootstrap.lock 任务锁，需配置 AI 凭据与模型 env）',
    'npx tsx scripts/bootstrap-content.ts --concurrency=2 --budget=5.0',
    '',
    '# 4. 构建静态站并校验全部生成 HTML 断链与 SEO（纯静态，不调用 AI）',
    'npm run build && npx tsx scripts/check-links.ts --strict-dist && npx tsx scripts/seo-audit.ts --strict-dist',
    '',
    '# 5. 仅在确认生产已发布后，推送真实变更 URL 至 IndexNow（先用 --dry-run 演练）',
    'npx tsx scripts/indexnow.ts --git-diff --dry-run',
    '```',
    '',
    '## 四、严格操作边界提醒',
    '1. **Cloudflare Pages 纯净构建**：严禁在 Cloudflare Pages 构建命令或环境变量中引入 AI API Key、OpenAI/Gemini 或外部科研 API。',
    '2. **严禁机械刷时间戳**：脚本在未发现价格/内容实质变动时，不会修改 `updatedAt`、`dateModified` 或 `lastmod`。',
    '3. **禁止滥用 Google Indexing API**：普通博客与机场评测文章仅通过 Sitemap 与 IndexNow 提交变更，绝不调用 Google Indexing API。',
    '4. **锁文件冲突排查**：如异常中断残留 `.bootstrap.lock`，`bootstrap-content.ts` 会校验 PID 存活状态自动清理失效锁，也可人工核查进程后删除。',
    '',
  ].join('\n');
}

export async function runWeeklyUpdate(options?: {
  dryRun?: boolean;
  offline?: boolean;
  produceMissing?: boolean;
}): Promise<ScriptCheckReport> {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();
  const bundle = await collectWeeklyVerificationBundle(options);

  if (!options?.dryRun) {
    writeTextFile(config.paths.reportOutput, buildWeeklyReportMarkdown(bundle));
    writeTextFile(config.paths.cronReadme, buildCronReadmeMarkdown());
  }

  const issues: CheckIssue[] = [];
  for (const r of bundle.reports) {
    if (r.status === 'failed') {
      issues.push({
        level: 'error',
        code: 'SUB_CHECK_FAILED',
        target: r.script,
        message: r.summary,
      });
    } else if (r.status === 'warning') {
      issues.push({
        level: 'warning',
        code: 'SUB_CHECK_WARNING',
        target: r.script,
        message: r.summary,
      });
    } else {
      issues.push({
        level: 'info',
        code: 'SUB_CHECK_OK',
        target: r.script,
        message: r.summary,
      });
    }
  }

  const status = finalizeStatus(issues);
  return {
    script: 'weekly-update.ts',
    title: 'JICHANG INDEX 每周运营自动化总控调度',
    status,
    executedAt,
    summary: `已调度 ${bundle.reports.length} 项自动化核验任务（通过 ${bundle.reports.filter((r) => r.status === 'passed').length}，跳过 ${bundle.reports.filter((r) => r.status === 'skipped').length}，警告 ${bundle.reports.filter((r) => r.status === 'warning').length}，失败 ${bundle.reports.filter((r) => r.status === 'failed').length}）；周报已写入 ${config.paths.reportOutput}。`,
    metrics: {
      totalTasksExecuted: bundle.reports.length,
      reviewedArticlesCount: bundle.weeklyLimits.actualReviewedCount,
      newTopicCandidatesCount: bundle.weeklyLimits.actualNewTopicCandidates,
      generatedNewArticlesCount: bundle.weeklyLimits.actualGeneratedNewArticles,
      mechanicalDateBumps: bundle.dateModifiedBumpedCount,
      changedUrlsCount: bundle.changedUrls.length,
      dryRun: bundle.dryRun,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const dryRun = args.flags.has('dry-run');
  const offline = args.flags.has('offline');
  const produceMissing = args.flags.has('produce');

  if (!asJson) {
    logInfo('正在启动 JICHANG INDEX 每周自动化运营核验与调度总控...');
  }
  const report = await runWeeklyUpdate({ dryRun, offline, produceMissing });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
