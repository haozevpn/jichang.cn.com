import {
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  readJsonFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import {
  OperationalStatusSchema,
  ProviderSchema,
  TestEvidenceSchema,
  type OperationalStatusEntry,
  type ProviderEntry,
} from './lib/content.ts';

export function runVerifyStatus(): ScriptCheckReport & { statusChangedSlugs: string[] } {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];
  const statusChangedSlugs: string[] = [];

  const providersRaw = readJsonFile<unknown[]>('data/providers.json');
  const providers: ProviderEntry[] = [];
  for (const item of providersRaw) {
    const res = ProviderSchema.safeParse(item);
    if (res.success) providers.push(res.data);
  }
  const providerMap = new Map(providers.map((p) => [p.slug, p]));

  const statusRaw = readJsonFile<unknown[]>('data/operational-status.json');
  const statuses: OperationalStatusEntry[] = [];
  const seenSlugs = new Set<string>();

  for (let i = 0; i < statusRaw.length; i += 1) {
    const parsed = OperationalStatusSchema.safeParse(statusRaw[i]);
    if (!parsed.success) {
      issues.push({
        level: 'error',
        code: 'STATUS_SCHEMA_ERROR',
        target: `operational-status[${i}]`,
        message: parsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
      });
      continue;
    }
    const entry = parsed.data;
    statuses.push(entry);

    if (seenSlugs.has(entry.providerSlug)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_STATUS_SLUG',
        target: entry.providerSlug,
        message: `运营状态表存在重复 slug: ${entry.providerSlug}`,
      });
    }
    seenSlugs.add(entry.providerSlug);

    const provider = providerMap.get(entry.providerSlug);
    if (!provider) {
      issues.push({
        level: 'error',
        code: 'ORPHAN_STATUS_RECORD',
        target: entry.providerSlug,
        message: `运营状态记录未在 data/providers.json 中找到: ${entry.providerSlug}`,
      });
      continue;
    }

    if (provider.riskStatus === 'defunct' && entry.status !== 'confirmed_defunct') {
      issues.push({
        level: 'error',
        code: 'STATUS_RISK_MISMATCH',
        target: entry.providerSlug,
        message: `跑路机场 ${entry.providerName} 状态必须为 confirmed_defunct，实际为 ${entry.status}`,
      });
    } else if (provider.riskStatus === 'high_risk' && entry.status !== 'high_risk_warning') {
      issues.push({
        level: 'error',
        code: 'STATUS_RISK_MISMATCH',
        target: entry.providerSlug,
        message: `高危机场 ${entry.providerName} 状态必须为 high_risk_warning，实际为 ${entry.status}`,
      });
    } else if (
      provider.riskStatus === 'active' &&
      (entry.status === 'confirmed_defunct' || entry.status === 'high_risk_warning')
    ) {
      issues.push({
        level: 'error',
        code: 'ACTIVE_PROVIDER_MARKED_RISK',
        target: entry.providerSlug,
        message: `在营机场 ${entry.providerName} 被标记为 ${entry.status}，请同步隔离 data/providers.json`,
      });
    }
  }

  for (const p of providers) {
    if (!seenSlugs.has(p.slug)) {
      issues.push({
        level: 'error',
        code: 'MISSING_STATUS_RECORD',
        target: p.slug,
        message: `data/operational-status.json 缺少机场记录: ${p.name}`,
      });
    }
  }

  // 交叉校验测试证据库 data/test-evidence.json
  const evidenceRaw = readJsonFile<unknown>('data/test-evidence.json');
  const evParsed = TestEvidenceSchema.safeParse(evidenceRaw);
  let screenshotRefCount = 0;
  if (!evParsed.success) {
    issues.push({
      level: 'error',
      code: 'TEST_EVIDENCE_SCHEMA_ERROR',
      target: 'data/test-evidence.json',
      message: evParsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
    });
  } else {
    const evSlugs = new Set(evParsed.data.records.map((r) => r.providerSlug));
    for (const p of providers) {
      if (!evSlugs.has(p.slug)) {
        issues.push({
          level: 'error',
          code: 'MISSING_EVIDENCE_RECORD',
          target: p.slug,
          message: `data/test-evidence.json 缺少机场记录: ${p.name}`,
        });
      }
    }
    screenshotRefCount = evParsed.data.records.filter(
      (r) => r.evidenceGrade === 'screenshot_reference' && r.screenshots.length > 0
    ).length;
  }

  const operationalCount = statuses.filter((s) => s.status === 'operational').length;
  const riskCount = statuses.filter(
    (s) => s.status === 'confirmed_defunct' || s.status === 'high_risk_warning'
  ).length;

  const status = finalizeStatus(issues);
  return {
    script: 'verify-status.ts',
    title: '48 家机场运营状态与测试证据库交叉核验',
    status,
    executedAt,
    summary: `已核验 ${statuses.length} 条运营状态记录（正常在营 ${operationalCount} 家，风险隔离 ${riskCount} 家）及测试证据库（含截图参考 ${screenshotRefCount} 家）。`,
    metrics: {
      totalStatusRecords: statuses.length,
      operationalCount,
      riskIsolatedCount: riskCount,
      screenshotRefProviders: screenshotRefCount,
      statusChangedCount: statusChangedSlugs.length,
    },
    statusChangedSlugs,
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  if (!asJson) {
    logInfo('正在核验 data/operational-status.json 与 data/test-evidence.json 一致性...');
  }
  const report = runVerifyStatus();
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
