import {
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  writeTextFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import { loadAutomationConfig } from './lib/content.ts';
import {
  buildCronReadmeMarkdown,
  buildWeeklyReportMarkdown,
  collectWeeklyVerificationBundle,
} from './weekly-update.ts';

export async function runWeeklyReport(options?: {
  offline?: boolean;
  dryRun?: boolean;
}): Promise<ScriptCheckReport> {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();

  const bundle = await collectWeeklyVerificationBundle({
    dryRun: true, // weekly-report 自身专注于聚合检验与输出报表，不改动其他业务状态
    offline: options?.offline,
  });

  const mdReport = buildWeeklyReportMarkdown({
    ...bundle,
    dryRun: Boolean(options?.dryRun),
  });
  const cronReadme = buildCronReadmeMarkdown();

  if (!options?.dryRun) {
    writeTextFile(config.paths.reportOutput, mdReport);
    writeTextFile(config.paths.cronReadme, cronReadme);
  }

  const issues: CheckIssue[] = bundle.reports
    .filter((r) => r.status === 'failed' || r.status === 'warning')
    .map((r) => ({
      level: r.status === 'failed' ? 'error' : 'warning',
      code: r.status === 'failed' ? 'REPORT_SUB_FAILED' : 'REPORT_SUB_WARNING',
      target: r.script,
      message: r.summary,
    }));

  const status = finalizeStatus(issues);
  return {
    script: 'weekly-report.ts',
    title: '图文周报与 Linux Crontab 运维文档生成器',
    status,
    executedAt,
    summary: options?.dryRun
      ? `演练模式已生成报告预览（共汇总 ${bundle.reports.length} 项校验结果），未写入磁盘。`
      : `已汇总 ${bundle.reports.length} 项真实校验结果并生成 ${config.paths.reportOutput} 与 ${config.paths.cronReadme}。`,
    metrics: {
      aggregatedChecks: bundle.reports.length,
      passedChecks: bundle.reports.filter((r) => r.status === 'passed').length,
      warningChecks: bundle.reports.filter((r) => r.status === 'warning').length,
      failedChecks: bundle.reports.filter((r) => r.status === 'failed').length,
      reportPath: config.paths.reportOutput,
      cronReadmePath: config.paths.cronReadme,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const offline = args.flags.has('offline');
  const dryRun = args.flags.has('dry-run');

  if (!asJson) {
    logInfo('正在汇总全部校验结果并生成每周图文报告与 Crontab 文档...');
  }
  const report = await runWeeklyReport({ offline, dryRun });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
