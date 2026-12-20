import {
  fileExists,
  finalizeStatus,
  formatIsoDate,
  isMainModule,
  loadDotEnv,
  logError,
  logInfo,
  parseCliArgs,
  parseCsv,
  printCheckReport,
  readJsonFile,
  readTextFile,
  walkFiles,
  writeTextFile,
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
  parseMdxDocument,
  stripMdxSyntax,
  type ArticleTaskEntry,
  type AutomationConfig,
  type ClientEntry,
  type ProviderEntry,
} from './lib/content.ts';
import {
  callAiCompletion,
  inspectAiAvailability,
  type AiAvailability,
} from './lib/ai-client.ts';
import { reviewSingleArticleMdx } from './review-article.ts';

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:mdx|markdown|md)?\s*\n([\s\S]*?)\n```$/i);
  if (match?.[1]) return match[1].trim();
  return trimmed;
}

function buildVerifiedContextPrompt(
  task: ArticleTaskEntry,
  providers: ProviderEntry[],
  clients: ClientEntry[]
): string {
  const activeProviders = providers
    .filter((p) => p.riskStatus === 'active')
    .slice(0, 12)
    .map(
      (p) =>
        `- ${p.name} (slug: ${p.slug}, 线路: ${p.lineType}, 协议: ${p.protocols.join('/')}, 倍率: ${p.multiplier}, 设备: ${p.deviceLimit}, 起步月价: ¥${p.startingMonthlyPrice ?? '未知'}, 优惠码: ${p.couponCode ?? '无'})`
    )
    .join('\n');

  const riskProviders = providers
    .filter((p) => p.riskStatus !== 'active')
    .map((p) => `- ${p.name} (${p.riskStatus}): ${p.riskWarning ?? '高风险警示'}`)
    .join('\n');

  const clientLines = clients
    .map(
      (c) =>
        `- ${c.name} (slug: ${c.slug}, 平台: ${c.platforms.join('/')}, 状态: ${c.maintenanceStatus}, 入口: ${c.officialRepoUrl})`
    )
    .join('\n');

  const today = formatIsoDate();

  return [
    `请为 JICHANG INDEX (https://jichang.cn.com/) 撰写一篇专业、客观、技术严谨的 MDX 文章。`,
    ``,
    `## 文章任务元信息`,
    `- 编号: ${task.code} | id: "${task.id}"`,
    `- 标题: "${task.title}"`,
    `- 所属集群: "${task.cluster}" (${task.clusterLabel})`,
    `- 主关键词: "${task.primaryKeyword}"`,
    `- 搜索意图: "${task.searchIntent}"`,
    `- canonicalPath: "${task.canonicalUrl}"`,
    `- publishedAt: "${today}" | updatedAt: "${today}"`,
    ``,
    `## 强制写作与合规约束`,
    `1. 必须输出完整合法的 MDX 文件，以 --- Frontmatter 开头，严格包含: id, title, description, cluster, primaryKeyword, secondaryKeywords, searchIntent, directAnswer, applicableConditions, relatedProviders, relatedClients, relatedTools, publishedAt, updatedAt, isSubstantiveUpdate(false), featured(false), draft(true), canonicalPath, faqItems(2-4条), sources(2-3条)。注：新增 AI 稿件默认保持 draft: true，须通过事实/原创性/意图人工复核后再改为 false 发布。`,
    `2. directAnswer 字段必须 60-280 字，第一句话直击问题核心答案，禁止废话铺垫。`,
    `3. 正文结构必须清晰包含至少 3 个二级标题 (##)，可读字数至少 1600 字，包含具体操作步骤/对比表格/决策清单。`,
    `4. 严禁虚构三网晚高峰测速延迟数字、严禁编造 "综合评分 9.8/10" 等假评分，必须明确标明本地带宽实测需读者自行结合 /tools/latency-logger/ 校验。`,
    `5. 严禁推荐购买任何已跑路/高危机场（奈云、隐云），仅可引用作避坑警示。`,
    `6. 站内链接必须遵循 trailingSlash: 'always'（例如 /airport/jilianyun/、/download/、/tools/latency-logger/、/articles/cli-01/）。`,
    ``,
    `## 可引用真实核验源数据摘要`,
    `### 精选在营机场参考`,
    activeProviders,
    `### 风险隔离警示档案`,
    riskProviders,
    `### 16 款官方客户端核验档案`,
    clientLines,
  ].join('\n');
}

export async function generateSingleArticle(options: {
  task: ArticleTaskEntry;
  config: AutomationConfig;
  availability: AiAvailability;
  providers: ProviderEntry[];
  clients: ClientEntry[];
  overwrite?: boolean;
  dryRun?: boolean;
}): Promise<{
  id: string;
  status: 'generated' | 'skipped_exists' | 'dry_run_ready' | 'failed';
  filePath: string;
  message: string;
  costUsd?: number;
}> {
  const filePath = `src/content/articles/${options.task.id}.mdx`;
  if (fileExists(filePath) && !options.overwrite) {
    return {
      id: options.task.id,
      status: 'skipped_exists',
      filePath,
      message: `目标文章已存在且未指定 --overwrite，跳过生成`,
    };
  }

  if (options.dryRun) {
    return {
      id: options.task.id,
      status: 'dry_run_ready',
      filePath,
      message: `演练模式就绪 (${options.task.code}: ${options.task.title})`,
    };
  }

  const userPrompt = buildVerifiedContextPrompt(
    options.task,
    options.providers,
    options.clients
  );

  const aiResp = await callAiCompletion(options.availability, {
    systemPrompt:
      '你是 JICHANG INDEX（机场索引）首席网络架构师与技术编辑。你只基于已核验事实撰写客观、工程化、无水分、无虚假评分与无违禁词的高价值中文技术文章 MDX，严格遵守 YAML Frontmatter 规范。',
    userPrompt,
    temperature: 0.25,
    maxTokens: 4800,
  });

  let mdxContent = `${stripCodeFences(aiResp.content)}\n`;
  // 强制所有新增 AI 生成稿件以 draft: true 落盘，须经事实/原创性/意图复核后才可发布
  mdxContent = mdxContent.replace(/^(draft:\s*)false\b/m, '$1true');
  if (!/^draft:\s*true\b/m.test(mdxContent)) {
    mdxContent = mdxContent.replace(/^---\r?\n/, '---\ndraft: true\n');
  }

  const review = reviewSingleArticleMdx(filePath, mdxContent, options.config);
  const errors = review.issues.filter((i) => i.level === 'error');
  if (errors.length > 0) {
    return {
      id: options.task.id,
      status: 'failed',
      filePath,
      message: `AI 生成稿未通过质量审查 (${errors.map((e) => e.code).join(', ')}): ${errors[0]?.message}`,
      costUsd: aiResp.estimatedCostUsd,
    };
  }

  // 原创性查重门禁：与现有文章比较正文 3-gram / 标题 2-gram Jaccard 相似度
  try {
    const parsedNew = parseMdxDocument(mdxContent);
    const newTitle = String(parsedNew.frontmatter.title ?? options.task.title);
    const newTitleNg = buildCharacterNgrams(newTitle, 2);
    const newBodyNg = buildCharacterNgrams(stripMdxSyntax(parsedNew.body), 3);
    for (const existingPath of walkFiles('src/content/articles', ['.md', '.mdx'])) {
      if (existingPath === filePath) continue;
      const existingParsed = parseMdxDocument(readTextFile(existingPath));
      const exTitle = String(existingParsed.frontmatter.title ?? '');
      const tSim = computeJaccardSimilarity(newTitleNg, buildCharacterNgrams(exTitle, 2));
      const bSim = computeJaccardSimilarity(
        newBodyNg,
        buildCharacterNgrams(stripMdxSyntax(existingParsed.body), 3)
      );
      if (bSim >= options.config.qualityThresholds.bodyJaccardWarnThreshold) {
        return {
          id: options.task.id,
          status: 'failed',
          filePath,
          message: `原创性门禁拦截：与 ${existingPath} 正文 3-gram 相似度 ${(bSim * 100).toFixed(1)}% >= ${(options.config.qualityThresholds.bodyJaccardWarnThreshold * 100).toFixed(0)}%`,
          costUsd: aiResp.estimatedCostUsd,
        };
      }
      if (tSim >= options.config.qualityThresholds.titleJaccardWarnThreshold) {
        return {
          id: options.task.id,
          status: 'failed',
          filePath,
          message: `原创性门禁拦截：与 ${existingPath} 标题 2-gram 相似度 ${(tSim * 100).toFixed(1)}% >= ${(options.config.qualityThresholds.titleJaccardWarnThreshold * 100).toFixed(0)}%`,
          costUsd: aiResp.estimatedCostUsd,
        };
      }
    }

    // 搜索意图/主关键词冲突门禁：校验 primaryKeyword 不与 data/keyword-map.csv 其他 URL 冲突
    const newKw = String(parsedNew.frontmatter.primaryKeyword ?? options.task.primaryKeyword)
      .trim()
      .toLowerCase();
    if (fileExists('data/keyword-map.csv') && newKw) {
      const kmRows = parseCsv(readTextFile('data/keyword-map.csv'));
      const conflict = kmRows.find(
        (r) =>
          (r.keyword ?? '').trim().toLowerCase() === newKw &&
          (r.canonical_url ?? '').trim() !== options.task.canonicalUrl
      );
      if (conflict) {
        return {
          id: options.task.id,
          status: 'failed',
          filePath,
          message: `搜索意图门禁拦截：主关键词 "${newKw}" 已被 ${conflict.canonical_url} 占用`,
          costUsd: aiResp.estimatedCostUsd,
        };
      }
    }
  } catch (err) {
    return {
      id: options.task.id,
      status: 'failed',
      filePath,
      message: `发布前门禁校验异常: ${err instanceof Error ? err.message : String(err)}`,
      costUsd: aiResp.estimatedCostUsd,
    };
  }

  writeTextFile(filePath, mdxContent);
  return {
    id: options.task.id,
    status: 'generated',
    filePath,
    message: `成功生成草稿并通过原创性/意图门禁 (draft: true, ${review.readableChars} 字, 模型 ${aiResp.model}, 预估 $${aiResp.estimatedCostUsd.toFixed(4)})`,
    costUsd: aiResp.estimatedCostUsd,
  };
}

export async function runGenerateArticleCli(options: {
  id?: string;
  code?: string;
  cluster?: string;
  limit?: number;
  onlyMissing?: boolean;
  overwrite?: boolean;
  dryRun?: boolean;
  checkOnly?: boolean;
  budgetUsd?: number;
}): Promise<ScriptCheckReport> {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();
  const issues: CheckIssue[] = [];

  const tasks = readJsonFile<unknown[]>('data/article-tasks.json')
    .map((item) => ArticleTaskSchema.safeParse(item))
    .filter((r) => r.success)
    .map((r) => r.data);

  const providers = readJsonFile<unknown[]>('data/providers.json')
    .map((item) => ProviderSchema.safeParse(item))
    .filter((r) => r.success)
    .map((r) => r.data);

  const clients = readJsonFile<unknown[]>('data/clients.json')
    .map((item) => ClientSchema.safeParse(item))
    .filter((r) => r.success)
    .map((r) => r.data);

  const availability = inspectAiAvailability(config, options.budgetUsd);

  let selected = tasks;
  if (options.id) {
    selected = selected.filter((t) => t.id === options.id);
  }
  if (options.code) {
    selected = selected.filter((t) => t.code === options.code);
  }
  if (options.cluster) {
    selected = selected.filter((t) => t.cluster === options.cluster);
  }
  if (options.onlyMissing) {
    selected = selected.filter(
      (t) => !fileExists(`src/content/articles/${t.id}.mdx`)
    );
  }
  const limit = options.limit && options.limit > 0 ? options.limit : 1;
  selected = selected.slice(0, limit);

  if (selected.length === 0) {
    issues.push({
      level: 'info',
      code: 'NO_MATCHING_TASKS',
      message: '未找到符合筛选条件的待生成文章任务',
    });
    return {
      script: 'generate-article.ts',
      title: '单篇/批量文章 AI 生产脚本',
      status: 'passed',
      executedAt,
      summary: '当前筛选条件下无待生成文章任务。',
      metrics: {
        selectedTasks: 0,
        aiConfigured: availability.configured,
        remainingBudgetUsd: availability.remainingBudgetUsd,
      },
      issues,
    };
  }

  if (!availability.configured && !options.dryRun) {
    for (const reason of availability.blockingReasons) {
      issues.push({
        level: options.checkOnly ? 'info' : 'error',
        code: 'AI_CREDENTIAL_OR_MODEL_MISSING',
        message: reason,
      });
    }
    return {
      script: 'generate-article.ts',
      title: '单篇/批量文章 AI 生产脚本',
      status: options.checkOnly ? 'skipped' : 'failed',
      executedAt,
      summary: `阻塞退出：${availability.blockingReasons.join('；')}。请配置环境变量后再运行（绝不硬编码模型名或伪造正文）。`,
      metrics: {
        selectedTasks: selected.length,
        aiConfigured: false,
        dailyBudgetUsd: availability.dailyBudgetUsd,
        spentTodayUsd: availability.spentTodayUsd,
        remainingBudgetUsd: availability.remainingBudgetUsd,
      },
      issues,
    };
  }

  let generatedCount = 0;
  let skippedExists = 0;
  let failedCount = 0;
  let totalCostUsd = 0;

  for (const task of selected) {
    const latestAvail = inspectAiAvailability(config, options.budgetUsd);
    if (!options.dryRun && !latestAvail.configured) {
      issues.push({
        level: 'warning',
        code: 'BUDGET_EXHAUSTED_MID_RUN',
        target: task.id,
        message: `预算校验未通过，中止后续任务: ${latestAvail.blockingReasons.join('；')}`,
      });
      break;
    }

    try {
      const result = await generateSingleArticle({
        task,
        config,
        availability: latestAvail,
        providers,
        clients,
        overwrite: options.overwrite,
        dryRun: options.dryRun,
      });
      totalCostUsd += result.costUsd ?? 0;

      if (result.status === 'generated') {
        generatedCount += 1;
        issues.push({
          level: 'info',
          code: 'ARTICLE_GENERATED',
          target: result.filePath,
          message: result.message,
        });
      } else if (result.status === 'skipped_exists') {
        skippedExists += 1;
        issues.push({
          level: 'info',
          code: 'ARTICLE_ALREADY_EXISTS',
          target: result.filePath,
          message: result.message,
        });
      } else if (result.status === 'dry_run_ready') {
        issues.push({
          level: 'info',
          code: 'ARTICLE_DRY_RUN_READY',
          target: result.filePath,
          message: result.message,
        });
      } else {
        failedCount += 1;
        issues.push({
          level: 'error',
          code: 'ARTICLE_GENERATION_FAILED',
          target: result.filePath,
          message: result.message,
        });
      }
    } catch (err) {
      failedCount += 1;
      issues.push({
        level: 'error',
        code: 'AI_REQUEST_EXCEPTION',
        target: task.id,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const status = finalizeStatus(issues);
  return {
    script: 'generate-article.ts',
    title: '单篇/批量文章 AI 生产脚本',
    status,
    executedAt,
    summary: options.dryRun
      ? `演练检查 ${selected.length} 项生产任务（AI 配置状态: ${availability.configured ? `就绪 (${availability.provider}/${availability.model})` : '未配置密钥'}）。`
      : `已完成 ${selected.length} 项文章生产调度：成功 ${generatedCount} 篇，已存在跳过 ${skippedExists} 篇，失败 ${failedCount} 篇。`,
    metrics: {
      selectedTasks: selected.length,
      generatedCount,
      skippedExists,
      failedCount,
      aiConfigured: availability.configured,
      estimatedSessionCostUsd: Number(totalCostUsd.toFixed(4)),
      remainingBudgetUsd: inspectAiAvailability(config, options.budgetUsd).remainingBudgetUsd,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const id = args.options.get('id');
  const code = args.options.get('code');
  const cluster = args.options.get('cluster');
  const limitRaw = args.options.get('limit');
  const budgetRaw = args.options.get('budget');

  if (!asJson) {
    logInfo('正在检查文章生产环境、预算限额与目标任务队列...');
  }

  const report = await runGenerateArticleCli({
    id,
    code,
    cluster,
    limit: limitRaw ? Number(limitRaw) : undefined,
    onlyMissing: args.flags.has('only-missing'),
    overwrite: args.flags.has('overwrite'),
    dryRun: args.flags.has('dry-run'),
    checkOnly: args.flags.has('check-only'),
    budgetUsd: budgetRaw ? Number(budgetRaw) : undefined,
  });

  if (!asJson && report.status === 'failed') {
    logError(report.summary);
  }
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
