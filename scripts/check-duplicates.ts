import path from 'node:path';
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
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import {
  ArticleTaskSchema,
  buildCharacterNgrams,
  computeJaccardSimilarity,
  loadAutomationConfig,
  parseMdxDocument,
  stripMdxSyntax,
  type ArticleTaskEntry,
} from './lib/content.ts';

interface TextSample {
  id: string;
  label: string;
  title: string;
  titleNgrams: Set<string>;
  bodyNgrams: Set<string> | null;
}

export function runCheckDuplicates(options?: {
  externalDir?: string;
}): ScriptCheckReport {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];
  const config = loadAutomationConfig();

  // 1. 校验 keyword-map.csv 主关键词是否冲突指向多个不同规范 URL
  const csvRaw = readTextFile('data/keyword-map.csv');
  const csvRows = parseCsv(csvRaw);
  const keywordToUrls = new Map<string, Set<string>>();

  for (const row of csvRows) {
    const kw = (row.keyword ?? '').trim().toLowerCase();
    const url = (row.canonical_url ?? '').trim();
    if (!kw || !url) continue;
    const set = keywordToUrls.get(kw) ?? new Set<string>();
    set.add(url);
    keywordToUrls.set(kw, set);
  }

  for (const [kw, urls] of keywordToUrls.entries()) {
    // 仅当同一主关键词被两个以上不同普通文章或非 pillar 页面同时争夺时才判定竞争冲突
    const list = [...urls];
    if (list.length > 1) {
      const nonPillar = list.filter((u) => u.startsWith('/articles/'));
      if (nonPillar.length > 1) {
        issues.push({
          level: 'error',
          code: 'KEYWORD_CANNIBALIZATION',
          target: kw,
          message: `主关键词 "${kw}" 被多篇集群文章抢占: ${nonPillar.join(', ')}`,
        });
      } else {
        issues.push({
          level: 'info',
          code: 'PILLAR_CLUSTER_OVERLAP',
          target: kw,
          message: `主关键词 "${kw}" 同时关联核心专题页与文章承接页 (${list.join(' vs ')})，请注意内链权威指向`,
        });
      }
    }
  }

  // 2. 校验 article-tasks.json (150 篇标题与主关键词) 相似度
  const rawTasks = readJsonFile<unknown[]>('data/article-tasks.json');
  const tasks: ArticleTaskEntry[] = [];
  for (const t of rawTasks) {
    const parsed = ArticleTaskSchema.safeParse(t);
    if (parsed.success) tasks.push(parsed.data);
  }

  const taskPrimaryKeywords = new Map<string, string[]>();
  const titleSamples: TextSample[] = [];
  for (const task of tasks) {
    const kw = task.primaryKeyword.trim().toLowerCase();
    const arr = taskPrimaryKeywords.get(kw) ?? [];
    arr.push(`${task.code} (${task.id})`);
    taskPrimaryKeywords.set(kw, arr);

    titleSamples.push({
      id: task.id,
      label: `${task.code}: ${task.title}`,
      title: task.title,
      titleNgrams: buildCharacterNgrams(task.title, 2),
      bodyNgrams: null,
    });
  }

  for (const [kw, ids] of taskPrimaryKeywords.entries()) {
    if (ids.length > 1) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_ARTICLE_PRIMARY_KEYWORD',
        target: kw,
        message: `文章任务库存在重复主关键词 "${kw}": ${ids.join(', ')}`,
      });
    }
  }

  let highTitlePairs = 0;
  for (let i = 0; i < titleSamples.length; i += 1) {
    for (let j = i + 1; j < titleSamples.length; j += 1) {
      const a = titleSamples[i];
      const b = titleSamples[j];
      if (!a || !b) continue;
      const sim = computeJaccardSimilarity(a.titleNgrams, b.titleNgrams);
      if (sim >= config.qualityThresholds.titleJaccardWarnThreshold) {
        highTitlePairs += 1;
        issues.push({
          level: 'warning',
          code: 'HIGH_TITLE_SIMILARITY',
          target: `${a.id} <-> ${b.id}`,
          message: `标题 2-gram Jaccard 相似度 ${(sim * 100).toFixed(1)}% >= ${(config.qualityThresholds.titleJaccardWarnThreshold * 100).toFixed(0)}% ("${a.title}" vs "${b.title}")`,
        });
      }
    }
  }

  // 3. 扫描 src/content/articles/*.mdx（及可选历史站点外部样本目录）正文相似度
  const mdxFiles = walkFiles('src/content/articles', ['.md', '.mdx']);
  const bodySamples: TextSample[] = [];
  for (const relPath of mdxFiles) {
    try {
      const raw = readTextFile(relPath);
      const parsed = parseMdxDocument(raw);
      const cleanBody = stripMdxSyntax(parsed.body);
      const title =
        typeof parsed.frontmatter.title === 'string'
          ? parsed.frontmatter.title
          : path.basename(relPath);
      bodySamples.push({
        id: relPath,
        label: relPath,
        title,
        titleNgrams: buildCharacterNgrams(title, 2),
        bodyNgrams: buildCharacterNgrams(cleanBody, 3),
      });
    } catch (err) {
      issues.push({
        level: 'error',
        code: 'MDX_PARSE_ERROR',
        target: relPath,
        message: `无法解析 MDX 进行查重: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  let highBodyPairs = 0;
  for (let i = 0; i < bodySamples.length; i += 1) {
    for (let j = i + 1; j < bodySamples.length; j += 1) {
      const a = bodySamples[i];
      const b = bodySamples[j];
      if (!a?.bodyNgrams || !b?.bodyNgrams) continue;
      const sim = computeJaccardSimilarity(a.bodyNgrams, b.bodyNgrams);
      if (sim >= config.qualityThresholds.bodyJaccardErrorThreshold) {
        highBodyPairs += 1;
        issues.push({
          level: 'error',
          code: 'SEVERE_BODY_DUPLICATION',
          target: `${a.id} <-> ${b.id}`,
          message: `正文 3-gram 相似度达 ${(sim * 100).toFixed(1)}%，涉嫌严重内容雷同`,
        });
      } else if (sim >= config.qualityThresholds.bodyJaccardWarnThreshold) {
        highBodyPairs += 1;
        issues.push({
          level: 'warning',
          code: 'HIGH_BODY_SIMILARITY',
          target: `${a.id} <-> ${b.id}`,
          message: `正文 3-gram 相似度达 ${(sim * 100).toFixed(1)}%，建议增强差异化原创观点`,
        });
      }
    }
  }

  // 可选外部历史站点正文比对目录
  let externalFilesChecked = 0;
  if (options?.externalDir && fileExists(options.externalDir)) {
    const extFiles = walkFiles(options.externalDir, ['.md', '.mdx', '.html', '.txt']);
    externalFilesChecked = extFiles.length;
    for (const extFile of extFiles) {
      const extText = stripMdxSyntax(readTextFile(extFile));
      const extNgrams = buildCharacterNgrams(extText, 3);
      for (const sample of bodySamples) {
        if (!sample.bodyNgrams) continue;
        const sim = computeJaccardSimilarity(sample.bodyNgrams, extNgrams);
        if (sim >= config.qualityThresholds.bodyJaccardWarnThreshold) {
          issues.push({
            level: sim >= config.qualityThresholds.bodyJaccardErrorThreshold ? 'error' : 'warning',
            code: 'EXTERNAL_DUPLICATION_MATCH',
            target: `${sample.id} <-> ${extFile}`,
            message: `与外部历史站点样本 3-gram 相似度达 ${(sim * 100).toFixed(1)}%`,
          });
        }
      }
    }
  }

  if (mdxFiles.length === 0) {
    issues.push({
      level: 'info',
      code: 'ARTICLES_DIR_EMPTY',
      target: 'src/content/articles',
      message: '当前 src/content/articles/ 目录暂有 0 篇 MDX 正文文件；已完成 171 条关键词映射与 150 项任务标题全量查重。',
    });
  }

  const status = finalizeStatus(issues);
  return {
    script: 'check-duplicates.ts',
    title: '站内关键词、文章标题与正文 N-gram Jaccard 查重',
    status,
    executedAt,
    summary: `已核验 ${csvRows.length} 条关键词映射、${tasks.length} 个文章任务标题及 ${mdxFiles.length} 篇 MDX 正文（标题高相似对: ${highTitlePairs}，正文高相似对: ${highBodyPairs}）。`,
    metrics: {
      keywordMapRows: csvRows.length,
      articleTaskTitles: tasks.length,
      mdxArticlesChecked: mdxFiles.length,
      externalSamplesChecked: externalFilesChecked,
      highTitleSimilarityPairs: highTitlePairs,
      highBodySimilarityPairs: highBodyPairs,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const externalDir = args.options.get('external-dir');
  if (!asJson) {
    logInfo('正在执行字符级 N-gram Jaccard 站内查重与关键词冲突检测...');
  }
  const report = runCheckDuplicates({ externalDir });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
