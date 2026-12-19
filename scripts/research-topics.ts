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
  walkFiles,
  writeJsonFile,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import {
  ArticleTaskSchema,
  ClientSchema,
  ProviderSchema,
  buildCharacterNgrams,
  computeJaccardSimilarity,
  loadAutomationConfig,
  type ArticleTaskEntry,
  type ClientEntry,
  type ProviderEntry,
} from './lib/content.ts';

export interface TopicCandidate {
  proposedKeyword: string;
  proposedTitle: string;
  cluster: ArticleTaskEntry['cluster'];
  searchIntent: ArticleTaskEntry['searchIntent'];
  sourceReason: string;
  independentValueScore: number;
  maxSimilarityWithExisting: number;
}

interface SearchExportQuery {
  query: string;
  impressions: number;
  clicks: number;
  position: number;
  source: 'gsc' | 'bing';
}

function loadOptionalSearchExports(issues: CheckIssue[]): {
  queries: SearchExportQuery[];
  gscConfigured: boolean;
  bingConfigured: boolean;
} {
  const gscKeyConfigured = Boolean(process.env.GSC_SERVICE_ACCOUNT_JSON?.trim());
  const bingKeyConfigured = Boolean(process.env.BING_WEBMASTER_API_KEY?.trim());
  const gscExportPath = process.env.GSC_EXPORT_PATH?.trim();
  const bingExportPath = process.env.BING_EXPORT_PATH?.trim();

  const queries: SearchExportQuery[] = [];

  if (gscExportPath && fileExists(gscExportPath)) {
    const raw = readTextFile(gscExportPath);
    if (gscExportPath.endsWith('.json')) {
      const parsed = JSON.parse(raw) as Array<Record<string, unknown>>;
      for (const r of parsed) {
        if (typeof r.query === 'string') {
          queries.push({
            query: r.query.trim(),
            impressions: Number(r.impressions ?? 0),
            clicks: Number(r.clicks ?? 0),
            position: Number(r.position ?? 99),
            source: 'gsc',
          });
        }
      }
    } else if (gscExportPath.endsWith('.csv')) {
      for (const r of parseCsv(raw)) {
        const q = r.query || r['Top queries'] || r['热门查询'] || '';
        if (!q) continue;
        queries.push({
          query: q.trim(),
          impressions: Number(r.impressions ?? r['Impressions'] ?? r['展示次数'] ?? 0),
          clicks: Number(r.clicks ?? r['Clicks'] ?? r['点击次数'] ?? 0),
          position: Number(r.position ?? r['Position'] ?? r['平均排名'] ?? 99),
          source: 'gsc',
        });
      }
    }
  } else if (!gscKeyConfigured) {
    issues.push({
      level: 'info',
      code: 'GSC_DATA_UNCONFIGURED',
      message: '未配置 GSC_SERVICE_ACCOUNT_JSON 或 GSC_EXPORT_PATH，仅基于本地 171 词库与全库实体做缺口分析（未虚构展现/点击数据）',
    });
  }

  if (bingExportPath && fileExists(bingExportPath)) {
    const raw = readTextFile(bingExportPath);
    if (bingExportPath.endsWith('.csv')) {
      for (const r of parseCsv(raw)) {
        const q = r.query || r['Query'] || '';
        if (!q) continue;
        queries.push({
          query: q.trim(),
          impressions: Number(r.impressions ?? r['Impressions'] ?? 0),
          clicks: Number(r.clicks ?? r['Clicks'] ?? 0),
          position: Number(r.position ?? r['Avg. Position'] ?? 99),
          source: 'bing',
        });
      }
    }
  } else if (!bingKeyConfigured) {
    issues.push({
      level: 'info',
      code: 'BING_DATA_UNCONFIGURED',
      message: '未配置 BING_WEBMASTER_API_KEY 或 BING_EXPORT_PATH，跳过 Bing 搜索表现查询导入',
    });
  }

  return {
    queries,
    gscConfigured: gscKeyConfigured || Boolean(gscExportPath && fileExists(gscExportPath)),
    bingConfigured: bingKeyConfigured || Boolean(bingExportPath && fileExists(bingExportPath)),
  };
}

export function runResearchTopics(options?: {
  writeOutput?: boolean;
}): ScriptCheckReport & {
  recommendedNewArticles: TopicCandidate[];
  unlandedTaskCount: number;
} {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();
  const issues: CheckIssue[] = [];

  const csvRows = parseCsv(readTextFile('data/keyword-map.csv'));
  const tasks = readJsonFile<unknown[]>('data/article-tasks.json')
    .map((x) => ArticleTaskSchema.safeParse(x))
    .filter((r) => r.success)
    .map((r) => r.data);

  const providers = readJsonFile<unknown[]>('data/providers.json')
    .map((x) => ProviderSchema.safeParse(x))
    .filter((r) => r.success)
    .map((r) => r.data);

  const clients = readJsonFile<unknown[]>('data/clients.json')
    .map((x) => ClientSchema.safeParse(x))
    .filter((r) => r.success)
    .map((r) => r.data);

  const existingKeywords = new Set<string>([
    ...csvRows.map((r) => (r.keyword ?? '').trim().toLowerCase()),
    ...tasks.map((t) => t.primaryKeyword.trim().toLowerCase()),
  ]);

  const existingTitles = [
    ...csvRows.map((r) => (r.title ?? '').trim()),
    ...tasks.map((t) => t.title.trim()),
  ].filter(Boolean);
  const existingTitleNgrams = existingTitles.map((t) => ({
    title: t,
    ngrams: buildCharacterNgrams(t, 2),
  }));

  // 统计当前 article-tasks.json 中尚未生成 MDX 文件的任务数
  const unlandedTasks = tasks.filter(
    (t) => !fileExists(`src/content/articles/${t.id}.mdx`)
  );

  // 检查可选外部 GSC/Bing 真实数据
  const searchData = loadOptionalSearchExports(issues);

  const rawCandidates: Array<Omit<TopicCandidate, 'maxSimilarityWithExisting'>> = [];

  // 1. 若有真实 GSC/Bing 搜索表现导出，从中发掘排名 4-25 且高展现尚未建立权威承接词的新缺口
  for (const q of searchData.queries) {
    if (q.impressions < 50 || q.position > 30) continue;
    if (existingKeywords.has(q.query.toLowerCase())) continue;
    rawCandidates.push({
      proposedKeyword: q.query,
      proposedTitle: `${q.query} 深度解析与实操指南`,
      cluster: 'faq',
      searchIntent: 'informational',
      sourceReason: `来自真实 ${q.source.toUpperCase()} 导出数据 (展示=${q.impressions}, 平均排名=${q.position})`,
      independentValueScore: Math.min(100, Math.round(50 + q.impressions / 20)),
    });
  }

  // 2. 检查核心前 8 家合作机场在 src/content/providers/ 中是否已落地独立评测 MDX
  const landedProviderMdx = new Set(
    walkFiles('src/content/providers', ['.md', '.mdx']).map((f) =>
      f.split('/').pop()?.replace(/\.(md|mdx)$/, '') ?? ''
    )
  );
  for (const p of providers.filter((x) => x.displayOrder <= 8)) {
    if (!landedProviderMdx.has(p.slug)) {
      const kw = `${p.name}评测`;
      if (!existingKeywords.has(kw.toLowerCase())) {
        rawCandidates.push({
          proposedKeyword: kw,
          proposedTitle: `${p.name}机场深度评测：线路架构、套餐价格与性价比拆解`,
          cluster: 'reviews',
          searchIntent: 'commercial',
          sourceReason: `核心合作前 8 位 (${p.name}) 尚缺少独立 providers MDX 评测页`,
          independentValueScore: 90,
        });
      }
    }
  }

  // 3. 检查 16 款客户端在文章任务库与词库中的核心词覆盖度
  const allCombinedText = [
    ...tasks.map((t) => `${t.title} ${t.primaryKeyword}`),
    ...csvRows.map((r) => `${r.title} ${r.keyword}`),
  ]
    .join('\n')
    .toLowerCase();

  for (const client of clients) {
    const simpleName = client.name.split('(')[0]?.trim().toLowerCase() ?? client.slug;
    if (
      !allCombinedText.includes(client.slug) &&
      !allCombinedText.includes(simpleName)
    ) {
      rawCandidates.push({
        proposedKeyword: `${client.name}教程`,
        proposedTitle: `${client.name} 下载安装与机场订阅配置教程`,
        cluster: 'clients',
        searchIntent: 'informational',
        sourceReason: `clients.json 收录客户端 "${client.name}" 尚未在专题文章中被充分覆盖`,
        independentValueScore: 80,
      });
    }
  }

  // 4. 严格查重过滤与宁缺毋滥控制（无独立价值选题时主动减少至 0 篇）
  const accepted: TopicCandidate[] = [];
  for (const cand of rawCandidates) {
    if (existingKeywords.has(cand.proposedKeyword.toLowerCase())) continue;
    const candNgrams = buildCharacterNgrams(cand.proposedTitle, 2);
    let maxSim = 0;
    for (const ex of existingTitleNgrams) {
      const sim = computeJaccardSimilarity(candNgrams, ex.ngrams);
      if (sim > maxSim) maxSim = sim;
    }
    if (maxSim >= config.qualityThresholds.titleJaccardWarnThreshold) {
      issues.push({
        level: 'info',
        code: 'CANDIDATE_REJECTED_SIMILARITY',
        target: cand.proposedKeyword,
        message: `候选 "${cand.proposedTitle}" 与既有标题相似度 ${(maxSim * 100).toFixed(1)}% 过高，已过滤以防站内门页内耗`,
      });
      continue;
    }
    accepted.push({
      ...cand,
      maxSimilarityWithExisting: Number(maxSim.toFixed(4)),
    });
  }

  accepted.sort((a, b) => b.independentValueScore - a.independentValueScore);
  const maxNew = config.weeklyLimits.maxNewArticles;
  const recommended = accepted.slice(0, maxNew);

  if (recommended.length === 0) {
    issues.push({
      level: 'info',
      code: 'REDUCED_NEW_ARTICLES_TO_ZERO',
      message: `既有 171 条词库与 150 篇集群任务库（待落地正文 ${unlandedTasks.length} 篇）已严密覆盖全部核心机场与客户端，本周无新独立价值选题缺口，已按规范主动将新增建议缩减为 0 篇（拒绝凑数水文）。`,
    });
  }

  if (options?.writeOutput !== false) {
    writeJsonFile('reports/topic-research-latest.json', {
      researchedAt: executedAt,
      weeklyMaxLimit: maxNew,
      recommendedNewCount: recommended.length,
      unlandedBacklogTasksCount: unlandedTasks.length,
      unlandedTopSampleIds: unlandedTasks.slice(0, maxNew).map((t) => t.id),
      gscConfigured: searchData.gscConfigured,
      bingConfigured: searchData.bingConfigured,
      recommendedNewArticles: recommended,
    });
  }

  const status = finalizeStatus(issues);
  return {
    script: 'research-topics.ts',
    title: '高价值选题缺口分析与防内耗筛选（周上限 8 篇）',
    status,
    executedAt,
    summary: `已完成 171 条词库与 150 项任务库缺口扫描（当前尚未生成正文任务 ${unlandedTasks.length} 篇）；识别真正独立价值新候选 ${recommended.length} 篇（周上限 ${maxNew} 篇）。`,
    metrics: {
      keywordMapCount: csvRows.length,
      articleTaskCount: tasks.length,
      unlandedTaskCount: unlandedTasks.length,
      providersChecked: providers.length,
      clientsChecked: clients.length,
      gscConfigured: searchData.gscConfigured,
      bingConfigured: searchData.bingConfigured,
      recommendedNewArticles: recommended.length,
      weeklyCap: maxNew,
    },
    issues,
    recommendedNewArticles: recommended,
    unlandedTaskCount: unlandedTasks.length,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  if (!asJson) {
    logInfo('正在分析关键词缺口、实体覆盖度及站内查重阈值...');
  }
  const report = runResearchTopics();
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
