import path from 'node:path';
import { z } from 'zod';
import {
  fileExists,
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  parseCsv,
  printCheckReport,
  readJsonFile,
  readTextFile,
  writeJsonFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import {
  BenchmarkSummarySchema,
  ProviderSchema,
  type BenchmarkSummary,
  type ProviderEntry,
} from './lib/content.ts';

const ExternalProbeRowSchema = z.object({
  providerSlug: z.string().min(1),
  testedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}(?:T[\d:.]+Z)?$/),
  probeRegion: z.string().min(2),
  probeIsp: z.string().min(2),
  measuredLatencyMs: z.number().min(1).max(5000),
  measuredDownloadMbps: z.number().min(0.1).max(10000),
  measuredPacketLossPct: z.number().min(0).max(100),
  sampleCount: z.number().int().min(3),
  sourceNote: z.string().min(4),
});

type ExternalProbeRow = z.infer<typeof ExternalProbeRowSchema>;

function detectSyntheticOrFakeImport(
  rows: ExternalProbeRow[],
  rawContent: string,
  providerMap: Map<string, ProviderEntry>
): string[] {
  const rejections: string[] = [];

  if (/\b(?:mock|fake|dummy|synthetic|placeholder|generated-test)\b/i.test(rawContent)) {
    rejections.push('原始测速文件包含 mock/fake/dummy/synthetic 虚假标识关键字，严禁导入');
  }

  for (const row of rows) {
    const provider = providerMap.get(row.providerSlug);
    if (!provider) {
      rejections.push(`未知机场 slug: ${row.providerSlug}`);
      continue;
    }
    if (provider.riskStatus !== 'active') {
      rejections.push(
        `禁止为已跑路或高危隔离机场 (${provider.name}) 导入正常测速数据`
      );
    }
  }

  // 检查是否大量记录出现高度雷同的“人工填充常数”
  if (rows.length >= 5) {
    const latencySet = new Set(rows.map((r) => r.measuredLatencyMs));
    const speedSet = new Set(rows.map((r) => r.measuredDownloadMbps));
    if (latencySet.size === 1 && speedSet.size === 1) {
      rejections.push(
        `所有 ${rows.length} 条记录延迟 (${rows[0]?.measuredLatencyMs}ms) 与速率 (${rows[0]?.measuredDownloadMbps}Mbps) 完全一模一样，疑似人工伪造填充`
      );
    }
  }

  return rejections;
}

function parseExternalBenchmarkInput(inputPath: string): {
  rows: ExternalProbeRow[];
  rawText: string;
  parseErrors: string[];
} {
  const rawText = readTextFile(inputPath);
  const ext = path.extname(inputPath).toLowerCase();
  const parseErrors: string[] = [];
  const rows: ExternalProbeRow[] = [];

  let candidates: unknown[] = [];
  if (ext === '.json') {
    const json = JSON.parse(rawText) as unknown;
    candidates = Array.isArray(json)
      ? json
      : typeof json === 'object' && json !== null && Array.isArray((json as { records?: unknown[] }).records)
        ? (json as { records: unknown[] }).records
        : [];
    if (candidates.length === 0) {
      parseErrors.push('JSON 文件必须为记录数组或包含 records 数组');
    }
  } else if (ext === '.csv') {
    const csvRows = parseCsv(rawText);
    candidates = csvRows.map((r) => ({
      providerSlug: r.providerSlug || r.provider_slug || '',
      testedAt: r.testedAt || r.tested_at || '',
      probeRegion: r.probeRegion || r.probe_region || '',
      probeIsp: r.probeIsp || r.probe_isp || '',
      measuredLatencyMs: Number(r.measuredLatencyMs ?? r.latency_ms),
      measuredDownloadMbps: Number(r.measuredDownloadMbps ?? r.download_mbps),
      measuredPacketLossPct: Number(r.measuredPacketLossPct ?? r.packet_loss_pct),
      sampleCount: Number(r.sampleCount ?? r.sample_count),
      sourceNote: r.sourceNote || r.source_note || '',
    }));
  } else {
    parseErrors.push(`不支持的测速导入文件扩展名: ${ext} (仅支持 .json 或 .csv)`);
  }

  for (let i = 0; i < candidates.length; i += 1) {
    const parsed = ExternalProbeRowSchema.safeParse(candidates[i]);
    if (!parsed.success) {
      parseErrors.push(
        `第 ${i + 1} 条外部样本不合规范 (必须含真实探针地域/运营商/样本数>=3/有效指标): ${parsed.error.issues
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join('; ')}`
      );
    } else {
      rows.push(parsed.data);
    }
  }

  return { rows, rawText, parseErrors };
}

export function runImportBenchmarks(options?: {
  inputPath?: string;
  dryRun?: boolean;
}): ScriptCheckReport {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];

  const providersRaw = readJsonFile<unknown[]>('data/providers.json');
  const providers: ProviderEntry[] = [];
  for (const item of providersRaw) {
    const parsed = ProviderSchema.safeParse(item);
    if (parsed.success) providers.push(parsed.data);
  }
  const providerMap = new Map(providers.map((p) => [p.slug, p]));

  const rawSummary = readJsonFile<unknown>('data/benchmarks/summary.json');
  const parsedSummary = BenchmarkSummarySchema.safeParse(rawSummary);

  if (!parsedSummary.success) {
    return {
      script: 'import-benchmarks.ts',
      title: '测速基准结构校验与真实外部报告导入',
      status: 'failed',
      executedAt,
      summary: 'data/benchmarks/summary.json 结构校验失败',
      metrics: {},
      issues: parsedSummary.error.issues.map((e) => ({
        level: 'error',
        code: 'BENCHMARK_SCHEMA_ERROR',
        target: e.path.join('.'),
        message: e.message,
      })),
    };
  }

  const summary: BenchmarkSummary = parsedSummary.data;

  // 校验现有基准文件完整性与防伪底线
  const recordSlugs = new Set(summary.records.map((r) => r.providerSlug));
  for (const provider of providers) {
    if (!recordSlugs.has(provider.slug)) {
      issues.push({
        level: 'error',
        code: 'MISSING_BENCHMARK_RECORD',
        target: provider.slug,
        message: `benchmarks/summary.json 缺少机场记录: ${provider.name}`,
      });
    }
  }

  for (const rec of summary.records) {
    const p = providerMap.get(rec.providerSlug);
    if (p && p.riskStatus !== 'active' && rec.fieldTestStatus !== 'suspended') {
      issues.push({
        level: 'error',
        code: 'RISK_BENCHMARK_NOT_SUSPENDED',
        target: rec.providerSlug,
        message: `风险机场 ${rec.providerName} 必须标记 fieldTestStatus="suspended"`,
      });
    }

    const hasNumericMetrics =
      rec.measuredLatencyMs !== null ||
      rec.measuredDownloadMbps !== null ||
      rec.measuredPacketLossPct !== null;

    if (rec.fieldTestStatus === 'pending_verification' && hasNumericMetrics) {
      issues.push({
        level: 'error',
        code: 'UNVERIFIED_NUMERIC_BENCHMARK',
        target: rec.providerSlug,
        message: '状态为 pending_verification 却存在数值测速指标，涉嫌未实测造假',
      });
    }

    if (
      rec.fieldTestStatus === 'verified' &&
      (!rec.testedAt || !rec.probeRegion || !rec.probeIsp || !rec.sampleCount)
    ) {
      issues.push({
        level: 'error',
        code: 'MISSING_BENCHMARK_PROVENANCE',
        target: rec.providerSlug,
        message: '已标记 verified 的测速数据必须具备 testedAt、probeRegion、probeIsp 与 sampleCount 溯源',
      });
    }
  }

  // 若用户传入真实外部测速报告，执行导入检验与合并
  let importedCount = 0;
  if (options?.inputPath) {
    if (!fileExists(options.inputPath)) {
      issues.push({
        level: 'error',
        code: 'INPUT_FILE_NOT_FOUND',
        target: options.inputPath,
        message: `指定导入文件不存在: ${options.inputPath}`,
      });
    } else {
      const { rows, rawText, parseErrors } = parseExternalBenchmarkInput(
        options.inputPath
      );
      for (const err of parseErrors) {
        issues.push({
          level: 'error',
          code: 'INVALID_EXTERNAL_BENCHMARK_ROW',
          target: options.inputPath,
          message: err,
        });
      }

      const fakeRejections = detectSyntheticOrFakeImport(rows, rawText, providerMap);
      for (const msg of fakeRejections) {
        issues.push({
          level: 'error',
          code: 'REJECTED_SYNTHETIC_BENCHMARK',
          target: options.inputPath,
          message: msg,
        });
      }

      if (parseErrors.length === 0 && fakeRejections.length === 0 && rows.length > 0) {
        const rowMap = new Map(rows.map((r) => [r.providerSlug, r]));
        if (!options.dryRun) {
          const updatedRecords = summary.records.map((rec) => {
            const incoming = rowMap.get(rec.providerSlug);
            if (!incoming) return rec;
            importedCount += 1;
            return {
              ...rec,
              fieldTestStatus: 'verified' as const,
              measuredLatencyMs: incoming.measuredLatencyMs,
              measuredDownloadMbps: incoming.measuredDownloadMbps,
              measuredPacketLossPct: incoming.measuredPacketLossPct,
              testedAt: incoming.testedAt,
              probeRegion: incoming.probeRegion,
              probeIsp: incoming.probeIsp,
              sampleCount: incoming.sampleCount,
              note: `${incoming.probeRegion} ${incoming.probeIsp} 实测 (${incoming.sampleCount} 样本): ${incoming.sourceNote}`,
            };
          });
          writeJsonFile('data/benchmarks/summary.json', {
            ...summary,
            generatedAt: executedAt,
            records: updatedRecords,
          });
        } else {
          importedCount = rows.length;
        }
      }
    }
  }

  const verifiedCount = summary.records.filter(
    (r) => r.fieldTestStatus === 'verified'
  ).length;
  const pendingCount = summary.records.filter(
    (r) => r.fieldTestStatus === 'pending_verification'
  ).length;
  const suspendedCount = summary.records.filter(
    (r) => r.fieldTestStatus === 'suspended'
  ).length;

  const status = finalizeStatus(issues);
  return {
    script: 'import-benchmarks.ts',
    title: '测速基准结构校验与真实外部报告导入',
    status,
    executedAt,
    summary: options?.inputPath
      ? status === 'failed'
        ? `外部测速报告 (${options.inputPath}) 未通过反造假与结构核验，已严格拒绝导入。`
        : `已通过核验${options.dryRun ? '（dry-run 演练未写入）' : '并写入'} ${importedCount} 条真实外部测速样本。`
      : `benchmarks/summary.json 结构与防虚假评分底线校验通过（已实测 ${verifiedCount} 家，待真实探针补录 ${pendingCount} 家，风险隔离 ${suspendedCount} 家）。`,
    metrics: {
      totalRecords: summary.records.length,
      verifiedCount,
      pendingVerificationCount: pendingCount,
      suspendedCount,
      importedCount,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const dryRun = args.flags.has('dry-run');
  const inputPath = args.options.get('input');
  if (!asJson) {
    logInfo(
      inputPath
        ? `正在校验并导入外部测速报告: ${inputPath}...`
        : '正在校验 data/benchmarks/summary.json 结构与防虚假跑分规则...'
    );
  }
  const report = runImportBenchmarks({ inputPath, dryRun });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
