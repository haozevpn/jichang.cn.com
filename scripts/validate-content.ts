import path from 'node:path';
import {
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
  ArticleFrontmatterSchema,
  ArticleTaskSchema,
  ClientMdxFrontmatterSchema,
  ClientSchema,
  ProviderMdxFrontmatterSchema,
  ProviderSchema,
  parseMdxDocument,
  type ArticleTaskEntry,
  type ClientEntry,
  type ProviderEntry,
} from './lib/content.ts';

const EXPECTED_CLUSTER_QUOTAS: Record<string, number> = {
  recommendations: 30,
  reviews: 30,
  clients: 30,
  wiki: 20,
  faq: 25,
  'digital-life': 15,
};

interface BacklogRow {
  code: string;
  title: string;
  primaryKeyword: string;
  searchIntent: string;
  canonicalUrl: string;
}

function parseBacklogMarkdown(mdContent: string): BacklogRow[] {
  const rows: BacklogRow[] = [];
  const rowRegex =
    /^\|\s*(ART-\d{3})\s*\|\s*([^|]+)\|\s*([^|]+)\|\s*([^|]+)\|\s*`([^`]+)`\s*\|\s*([^|]+)\|/gm;
  for (const match of mdContent.matchAll(rowRegex)) {
    rows.push({
      code: (match[1] ?? '').trim(),
      title: (match[2] ?? '').trim(),
      primaryKeyword: (match[3] ?? '').trim(),
      searchIntent: (match[4] ?? '').trim(),
      canonicalUrl: (match[5] ?? '').trim(),
    });
  }
  return rows;
}

export function runValidateContent(): ScriptCheckReport {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];

  // 1. 解析并核对 ARTICLE-BACKLOG.md 与 data/article-tasks.json
  const backlogContent = readTextFile('ARTICLE-BACKLOG.md');
  const backlogRows = parseBacklogMarkdown(backlogContent);
  const tasksRaw = readJsonFile<unknown[]>('data/article-tasks.json');

  const tasks: ArticleTaskEntry[] = [];
  for (let i = 0; i < tasksRaw.length; i += 1) {
    const parsed = ArticleTaskSchema.safeParse(tasksRaw[i]);
    if (!parsed.success) {
      issues.push({
        level: 'error',
        code: 'TASK_SCHEMA_ERROR',
        target: `article-tasks[${i}]`,
        message: parsed.error.issues
          .map((e) => `${e.path.join('.')}: ${e.message}`)
          .join('; '),
      });
    } else {
      tasks.push(parsed.data);
    }
  }

  if (backlogRows.length !== 150) {
    issues.push({
      level: 'error',
      code: 'BACKLOG_COUNT_MISMATCH',
      target: 'ARTICLE-BACKLOG.md',
      message: `预期 ARTICLE-BACKLOG.md 收录 150 篇，实际解析 ${backlogRows.length} 篇`,
    });
  }
  if (tasks.length !== 150) {
    issues.push({
      level: 'error',
      code: 'TASKS_COUNT_MISMATCH',
      target: 'data/article-tasks.json',
      message: `预期 article-tasks.json 收录 150 篇，实际解析 ${tasks.length} 篇`,
    });
  }

  // 校验集群配额 30+30+30+20+25+15=150
  const clusterCounts: Record<string, number> = {};
  const taskByCode = new Map<string, ArticleTaskEntry>();
  const taskById = new Map<string, ArticleTaskEntry>();
  const seenUrls = new Set<string>();

  for (const t of tasks) {
    clusterCounts[t.cluster] = (clusterCounts[t.cluster] ?? 0) + 1;
    if (taskByCode.has(t.code)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_TASK_CODE',
        target: t.code,
        message: `任务编号重复: ${t.code}`,
      });
    }
    taskByCode.set(t.code, t);

    if (taskById.has(t.id)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_TASK_ID',
        target: t.id,
        message: `任务 id 重复: ${t.id}`,
      });
    }
    taskById.set(t.id, t);

    if (!t.canonicalUrl.startsWith('/articles/') || !t.canonicalUrl.endsWith('/')) {
      issues.push({
        level: 'error',
        code: 'INVALID_TASK_CANONICAL_URL',
        target: t.id,
        message: `canonicalUrl 不符合 /articles/{id}/ 规范: ${t.canonicalUrl}`,
      });
    }
    if (seenUrls.has(t.canonicalUrl)) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_TASK_CANONICAL_URL',
        target: t.canonicalUrl,
        message: `规范 URL 重复: ${t.canonicalUrl}`,
      });
    }
    seenUrls.add(t.canonicalUrl);
  }

  for (const [cluster, expected] of Object.entries(EXPECTED_CLUSTER_QUOTAS)) {
    const actual = clusterCounts[cluster] ?? 0;
    if (actual !== expected) {
      issues.push({
        level: 'error',
        code: 'CLUSTER_QUOTA_MISMATCH',
        target: cluster,
        message: `集群 ${cluster} 预期 ${expected} 篇，实际 ${actual} 篇`,
      });
    }
  }

  // 一一对照 ARTICLE-BACKLOG.md 与 article-tasks.json
  for (const row of backlogRows) {
    const t = taskByCode.get(row.code);
    if (!t) {
      issues.push({
        level: 'error',
        code: 'MISSING_TASK_IN_JSON',
        target: row.code,
        message: `ARTICLE-BACKLOG.md 中的 ${row.code} 未在 data/article-tasks.json 中找到`,
      });
      continue;
    }
    if (
      t.title !== row.title ||
      t.primaryKeyword !== row.primaryKeyword ||
      t.searchIntent !== row.searchIntent ||
      t.canonicalUrl !== row.canonicalUrl
    ) {
      issues.push({
        level: 'error',
        code: 'BACKLOG_TASK_DRIFT',
        target: row.code,
        message: `BACKLOG 与 article-tasks.json 字段不一致 (${row.code})`,
      });
    }
  }

  // 2. 校验 providers 集合 (47 家 + src/content/providers/*.mdx)
  const providersRaw = readJsonFile<unknown[]>('data/providers.json');
  const providers: ProviderEntry[] = [];
  for (const item of providersRaw) {
    const res = ProviderSchema.safeParse(item);
    if (res.success) providers.push(res.data);
  }
  const providerSlugs = new Set(providers.map((p) => p.slug));

  const providerMdxFiles = walkFiles('src/content/providers', ['.md', '.mdx']);
  for (const file of providerMdxFiles) {
    try {
      const parsed = parseMdxDocument(readTextFile(file));
      const res = ProviderMdxFrontmatterSchema.safeParse(parsed.frontmatter);
      if (!res.success) {
        issues.push({
          level: 'error',
          code: 'PROVIDER_COLLECTION_SCHEMA_ERROR',
          target: file,
          message: res.error.issues
            .map((e) => `${e.path.join('.')}: ${e.message}`)
            .join('; '),
        });
      } else if (!providerSlugs.has(res.data.slug)) {
        issues.push({
          level: 'error',
          code: 'ORPHAN_PROVIDER_MDX',
          target: file,
          message: `MDX slug (${res.data.slug}) 不存在于 data/providers.json 中`,
        });
      }
    } catch (err) {
      issues.push({
        level: 'error',
        code: 'PROVIDER_MDX_PARSE_ERROR',
        target: file,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
  if (!providerMdxFiles.some((f) => f.endsWith('/jilianyun.mdx'))) {
    issues.push({
      level: 'error',
      code: 'MISSING_JILIANYUN_CORE_REVIEW',
      target: 'src/content/providers/jilianyun.mdx',
      message: '缺少核心深度评测源文件 src/content/providers/jilianyun.mdx',
    });
  }

  // 3. 校验 clients 集合 (16 款 + src/content/clients/*.mdx)
  const clientsRaw = readJsonFile<unknown[]>('data/clients.json');
  const clients: ClientEntry[] = [];
  for (const item of clientsRaw) {
    const res = ClientSchema.safeParse(item);
    if (res.success) clients.push(res.data);
  }
  const clientSlugs = new Set(clients.map((c) => c.slug));

  const clientMdxFiles = walkFiles('src/content/clients', ['.md', '.mdx']);
  for (const file of clientMdxFiles) {
    try {
      const parsed = parseMdxDocument(readTextFile(file));
      const res = ClientMdxFrontmatterSchema.safeParse(parsed.frontmatter);
      if (!res.success) {
        issues.push({
          level: 'error',
          code: 'CLIENT_COLLECTION_SCHEMA_ERROR',
          target: file,
          message: res.error.issues
            .map((e) => `${e.path.join('.')}: ${e.message}`)
            .join('; '),
        });
      } else if (!clientSlugs.has(res.data.slug)) {
        issues.push({
          level: 'error',
          code: 'ORPHAN_CLIENT_MDX',
          target: file,
          message: `客户端 MDX slug (${res.data.slug}) 不存在于 data/clients.json 中`,
        });
      }
    } catch (err) {
      issues.push({
        level: 'error',
        code: 'CLIENT_MDX_PARSE_ERROR',
        target: file,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 4. 校验 src/content/articles/*.mdx 与 article-tasks.json 一致性
  const articleMdxFiles = walkFiles('src/content/articles', ['.md', '.mdx']);
  const landedArticleIds = new Set<string>();

  for (const file of articleMdxFiles) {
    try {
      const parsed = parseMdxDocument(readTextFile(file));
      const res = ArticleFrontmatterSchema.safeParse(parsed.frontmatter);
      if (!res.success) {
        issues.push({
          level: 'error',
          code: 'ARTICLE_COLLECTION_SCHEMA_ERROR',
          target: file,
          message: res.error.issues
            .map((e) => `${e.path.join('.')}: ${e.message}`)
            .join('; '),
        });
        continue;
      }

      const fm = res.data;
      if (landedArticleIds.has(fm.id)) {
        issues.push({
          level: 'error',
          code: 'DUPLICATE_ARTICLE_MDX_ID',
          target: file,
          message: `文章集合 id 重复: ${fm.id}`,
        });
      }
      landedArticleIds.add(fm.id);

      const expectedFilename = `${fm.id}.mdx`;
      if (path.basename(file) !== expectedFilename && path.basename(file) !== `${fm.id}.md`) {
        issues.push({
          level: 'warning',
          code: 'ARTICLE_FILENAME_ID_DIFF',
          target: file,
          message: `文件名 ${path.basename(file)} 与 frontmatter id (${fm.id}) 不完全一致`,
        });
      }

      const task = taskById.get(fm.id);
      if (!task) {
        issues.push({
          level: 'warning',
          code: 'ARTICLE_NOT_IN_TASKS',
          target: file,
          message: `文章 id="${fm.id}" 未登记在 data/article-tasks.json 中`,
        });
      } else {
        if (task.cluster !== fm.cluster) {
          issues.push({
            level: 'error',
            code: 'ARTICLE_CLUSTER_MISMATCH',
            target: file,
            message: `cluster (${fm.cluster}) 与任务库 (${task.cluster}) 不一致`,
          });
        }
        if (fm.canonicalPath && fm.canonicalPath !== task.canonicalUrl) {
          issues.push({
            level: 'error',
            code: 'ARTICLE_CANONICAL_MISMATCH',
            target: file,
            message: `canonicalPath (${fm.canonicalPath}) 与任务库 (${task.canonicalUrl}) 不一致`,
          });
        }
      }
    } catch (err) {
      issues.push({
        level: 'error',
        code: 'ARTICLE_MDX_PARSE_ERROR',
        target: file,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  // 5. 校验 keyword-map.csv 规范 URL 格式（trailingSlash: always）
  const csvRows = parseCsv(readTextFile('data/keyword-map.csv'));
  for (const row of csvRows) {
    const url = row.canonical_url ?? '';
    if (!url.startsWith('/') || !url.endsWith('/')) {
      issues.push({
        level: 'error',
        code: 'KEYWORD_MAP_TRAILING_SLASH',
        target: row.keyword,
        message: `keyword-map.csv 中的 canonical_url 未遵循 trailingSlash: 'always': "${url}"`,
      });
    }
  }

  if (articleMdxFiles.length < tasks.length) {
    issues.push({
      level: 'info',
      code: 'ARTICLES_LANDING_PROGRESS',
      target: 'src/content/articles',
      message: `article-tasks.json 共登记 ${tasks.length} 篇，当前 src/content/articles/ 已落地 ${articleMdxFiles.length} 篇 MDX 正文（剩余 ${tasks.length - articleMdxFiles.length} 篇待生成/导入）`,
    });
  }

  const status = finalizeStatus(issues);
  return {
    script: 'validate-content.ts',
    title: '内容集合、任务库与 BACKLOG 交叉一致性校验',
    status,
    executedAt,
    summary: `已核验 BACKLOG(${backlogRows.length}) / article-tasks(${tasks.length}) / providers(${providers.length} 数据, ${providerMdxFiles.length} MDX) / clients(${clients.length} 数据, ${clientMdxFiles.length} MDX) / articles(${articleMdxFiles.length} 已落地 MDX)。`,
    metrics: {
      backlogRows: backlogRows.length,
      articleTasks: tasks.length,
      articleMdxFiles: articleMdxFiles.length,
      providersData: providers.length,
      providerMdxFiles: providerMdxFiles.length,
      clientsData: clients.length,
      clientMdxFiles: clientMdxFiles.length,
      keywordMapRows: csvRows.length,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  if (!asJson) {
    logInfo('正在校验 ARTICLE-BACKLOG.md、article-tasks.json 与三大内容集合一致性...');
  }
  const report = runValidateContent();
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
