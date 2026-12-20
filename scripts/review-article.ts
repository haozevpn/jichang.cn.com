import path from 'node:path';
import {
  fileExists,
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
  printCheckReport,
  readTextFile,
  walkFiles,
  type CheckIssue,
  type ScriptCheckReport,
} from './lib/utils.ts';
import {
  ArticleFrontmatterSchema,
  ProviderMdxFrontmatterSchema,
  buildCharacterNgrams,
  computeJaccardSimilarity,
  countReadableChars,
  loadAutomationConfig,
  parseMdxDocument,
  scanForbiddenClaims,
  scanSensitiveCredentials,
  stripMdxSyntax,
  type AutomationConfig,
} from './lib/content.ts';

const FLUFF_OPENING_PATTERNS = [
  /^(?:随着|在当今|近年来|众所周知)/,
  /^(?:本文将|今天我们来|在本篇文章中)/,
];

export interface ReviewedArticleResult {
  file: string;
  id: string;
  title: string;
  readableChars: number;
  headingH2Count: number;
  faqCount: number;
  updatedAt: string;
  publishedAt: string;
  isSubstantiveUpdate: boolean;
  issues: CheckIssue[];
  bodyNgrams: Set<string>;
}

export function reviewSingleArticleMdx(
  relPath: string,
  rawContent: string,
  config: AutomationConfig
): ReviewedArticleResult {
  const issues: CheckIssue[] = [];
  let id = path.basename(relPath, path.extname(relPath));
  let title = id;
  let updatedAt = '';
  let publishedAt = '';
  let isSubstantiveUpdate = false;
  let faqCount = 0;
  let readableChars = 0;
  let headingH2Count = 0;
  let bodyNgrams = new Set<string>();

  try {
    const parsed = parseMdxDocument(rawContent);
    const fmResult = ArticleFrontmatterSchema.safeParse(parsed.frontmatter);

    if (!fmResult.success) {
      for (const e of fmResult.error.issues) {
        issues.push({
          level: 'error',
          code: 'FRONTMATTER_SCHEMA_ERROR',
          target: relPath,
          message: `${e.path.join('.')}: ${e.message}`,
        });
      }
      if (typeof parsed.frontmatter.title === 'string') {
        title = parsed.frontmatter.title;
      }
    } else {
      const fm = fmResult.data;
      id = fm.id;
      title = fm.title;
      updatedAt = fm.updatedAt;
      publishedAt = fm.publishedAt;
      isSubstantiveUpdate = fm.isSubstantiveUpdate;
      faqCount = fm.faqItems.length;

      // 1. 开头直答 (Direct Answer) 检查
      const cleanDirectAnswer = fm.directAnswer.replace(/\s+/g, '');
      if (cleanDirectAnswer.length < config.qualityThresholds.minDirectAnswerChars) {
        issues.push({
          level: 'error',
          code: 'DIRECT_ANSWER_TOO_SHORT',
          target: relPath,
          message: `directAnswer 过短 (${cleanDirectAnswer.length} 字，要求 >= ${config.qualityThresholds.minDirectAnswerChars} 字)`,
        });
      }
      if (FLUFF_OPENING_PATTERNS.some((re) => re.test(fm.directAnswer.trim()))) {
        issues.push({
          level: 'warning',
          code: 'DIRECT_ANSWER_FLUFF_OPENING',
          target: relPath,
          message: 'directAnswer 开头包含空泛铺垫用语，建议第一句即直奔核心结论与适用边界',
        });
      }

      // 2. canonicalPath 与文件名一致性
      const expectedPath = `/articles/${fm.id}/`;
      if (fm.canonicalPath && fm.canonicalPath !== expectedPath) {
        issues.push({
          level: 'error',
          code: 'CANONICAL_PATH_MISMATCH',
          target: relPath,
          message: `canonicalPath (${fm.canonicalPath}) 与预期 ${expectedPath} 不一致`,
        });
      }

      // 3. 时间戳机械更新防护
      if (fm.updatedAt !== fm.publishedAt && !fm.isSubstantiveUpdate) {
        issues.push({
          level: 'warning',
          code: 'UNMARKED_UPDATED_AT',
          target: relPath,
          message: `updatedAt (${fm.updatedAt}) 晚于 publishedAt (${fm.publishedAt}) 但未标记 isSubstantiveUpdate: true`,
        });
      }

      // 4. FAQ AEO 结构建议
      if (fm.faqItems.length === 0) {
        issues.push({
          level: 'warning',
          code: 'MISSING_FAQ_ITEMS',
          target: relPath,
          message: '未配置 faqItems 结构化问答，建议至少补充 2-3 条直答 FAQ',
        });
      }
    }

    // 5. 字数与正文结构检查
    readableChars = countReadableChars(parsed.body);
    if (readableChars < Math.floor(config.qualityThresholds.minArticleChars * 0.6)) {
      issues.push({
        level: 'error',
        code: 'ARTICLE_BODY_TOO_SHORT',
        target: relPath,
        message: `正文可读字数过少 (${readableChars} 字，严重低于基准 ${config.qualityThresholds.minArticleChars} 字)`,
      });
    } else if (readableChars < config.qualityThresholds.minArticleChars) {
      issues.push({
        level: 'warning',
        code: 'ARTICLE_BODY_BELOW_TARGET',
        target: relPath,
        message: `正文可读字数 (${readableChars} 字) 低于建议目标 (${config.qualityThresholds.minArticleChars} 字)`,
      });
    }

    const h2Matches = parsed.body.match(/^##\s+.+/gm) ?? [];
    headingH2Count = h2Matches.length;
    if (headingH2Count < 2) {
      issues.push({
        level: 'warning',
        code: 'INSUFFICIENT_H2_SECTIONS',
        target: relPath,
        message: `二级标题 (##) 仅 ${headingH2Count} 个，建议拆分为清晰的逻辑章节`,
      });
    }

    const fenceMatches = parsed.body.match(/^```/gm) ?? [];
    if (fenceMatches.length % 2 !== 0) {
      issues.push({
        level: 'error',
        code: 'UNCLOSED_CODE_FENCE',
        target: relPath,
        message: '检测到未成对闭合的 Markdown 代码块围栏 (```)',
      });
    }

    // 6. 凭据与禁词/虚假声明检测
    for (const hit of scanSensitiveCredentials(rawContent)) {
      issues.push({
        level: 'error',
        code: hit.code,
        target: relPath,
        message: `${hit.label} (${hit.snippet})`,
      });
    }
    for (const hit of scanForbiddenClaims(rawContent)) {
      issues.push({
        level: 'error',
        code: hit.code,
        target: relPath,
        message: `${hit.label} ("${hit.snippet}")`,
      });
    }

    // 7. 事实来源、正文关联内链与搜索意图门禁
    if (fmResult.success) {
      if (fmResult.data.sources.length === 0) {
        issues.push({
          level: 'warning',
          code: 'MISSING_FACT_SOURCES',
          target: relPath,
          message: '文章缺少 sources 可追溯资料来源，建议至少列出 1-2 条核验依据',
        });
      }
    }
    const bodyInternalLinks = [...parsed.body.matchAll(/\[[^\]]+\]\((\/[^)\s]+)\)/g)];
    if (bodyInternalLinks.length < 2) {
      issues.push({
        level: 'warning',
        code: 'INSUFFICIENT_INTERNAL_LINKS',
        target: relPath,
        message: `正文站内关联内链仅 ${bodyInternalLinks.length} 条，建议补充至少 2 条自然上下文内链`,
      });
    }

    bodyNgrams = buildCharacterNgrams(stripMdxSyntax(parsed.body), 3);
  } catch (err) {
    issues.push({
      level: 'error',
      code: 'MDX_PARSE_FAILED',
      target: relPath,
      message: err instanceof Error ? err.message : String(err),
    });
  }

  return {
    file: relPath,
    id,
    title,
    readableChars,
    headingH2Count,
    faqCount,
    updatedAt,
    publishedAt,
    isSubstantiveUpdate,
    issues,
    bodyNgrams,
  };
}

export function runReviewArticles(options?: {
  file?: string;
  limit?: number;
  includeProviders?: boolean;
}): ScriptCheckReport & { reviewed: ReviewedArticleResult[] } {
  const executedAt = new Date().toISOString();
  const config = loadAutomationConfig();
  const allIssues: CheckIssue[] = [];
  const reviewed: ReviewedArticleResult[] = [];

  let files: string[] = [];
  if (options?.file) {
    if (!fileExists(options.file)) {
      return {
        script: 'review-article.ts',
        title: 'MDX 文章严格质量审查',
        status: 'failed',
        executedAt,
        summary: `指定待审文件不存在: ${options.file}`,
        metrics: {},
        issues: [
          {
            level: 'error',
            code: 'FILE_NOT_FOUND',
            target: options.file,
            message: `文件不存在: ${options.file}`,
          },
        ],
        reviewed: [],
      };
    }
    files = [options.file];
  } else {
    files = walkFiles('src/content/articles', ['.md', '.mdx']);
    if (options?.limit && options.limit > 0 && files.length > options.limit) {
      files = files.slice(0, options.limit);
    }
  }

  for (const relPath of files) {
    const raw = readTextFile(relPath);
    const res = reviewSingleArticleMdx(relPath, raw, config);
    reviewed.push(res);
    allIssues.push(...res.issues);
  }

  // 跨篇重复度对比警告
  let dupWarnings = 0;
  for (let i = 0; i < reviewed.length; i += 1) {
    for (let j = i + 1; j < reviewed.length; j += 1) {
      const a = reviewed[i];
      const b = reviewed[j];
      if (!a || !b || a.bodyNgrams.size === 0 || b.bodyNgrams.size === 0) continue;
      const sim = computeJaccardSimilarity(a.bodyNgrams, b.bodyNgrams);
      if (sim >= config.qualityThresholds.bodyJaccardErrorThreshold) {
        dupWarnings += 1;
        allIssues.push({
          level: 'error',
          code: 'SEVERE_DUPLICATION_REVIEW',
          target: `${a.id} <-> ${b.id}`,
          message: `正文相似度高达 ${(sim * 100).toFixed(1)}%，涉嫌站内重复`,
        });
      } else if (sim >= config.qualityThresholds.bodyJaccardWarnThreshold) {
        dupWarnings += 1;
        allIssues.push({
          level: 'warning',
          code: 'DUPLICATION_WARNING',
          target: `${a.id} <-> ${b.id}`,
          message: `正文相似度 ${(sim * 100).toFixed(1)}% 超过警戒阈值 ${(config.qualityThresholds.bodyJaccardWarnThreshold * 100).toFixed(0)}%`,
        });
      }
    }
  }

  // 可选核查核心机场评测 MDX（如 jilianyun.mdx）
  let providersChecked = 0;
  if (options?.includeProviders) {
    const providerFiles = walkFiles('src/content/providers', ['.md', '.mdx']);
    for (const pFile of providerFiles) {
      providersChecked += 1;
      const raw = readTextFile(pFile);
      try {
        const parsed = parseMdxDocument(raw);
        const fmRes = ProviderMdxFrontmatterSchema.safeParse(parsed.frontmatter);
        if (!fmRes.success) {
          for (const e of fmRes.error.issues) {
            allIssues.push({
              level: 'error',
              code: 'PROVIDER_MDX_SCHEMA_ERROR',
              target: pFile,
              message: `${e.path.join('.')}: ${e.message}`,
            });
          }
        } else if (fmRes.data.isCoreReview) {
          const chars = countReadableChars(parsed.body);
          if (chars < config.qualityThresholds.minCoreReviewChars) {
            allIssues.push({
              level: 'warning',
              code: 'CORE_REVIEW_BELOW_TARGET',
              target: pFile,
              message: `核心深度评测可读字数 (${chars}) 低于建议目标 (${config.qualityThresholds.minCoreReviewChars})`,
            });
          }
        }
        for (const hit of scanSensitiveCredentials(raw)) {
          allIssues.push({
            level: 'error',
            code: hit.code,
            target: pFile,
            message: hit.label,
          });
        }
        for (const hit of scanForbiddenClaims(raw)) {
          allIssues.push({
            level: 'error',
            code: hit.code,
            target: pFile,
            message: hit.label,
          });
        }
      } catch (err) {
        allIssues.push({
          level: 'error',
          code: 'PROVIDER_MDX_PARSE_FAILED',
          target: pFile,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  if (files.length === 0) {
    allIssues.push({
      level: 'info',
      code: 'NO_ARTICLE_MDX_FILES',
      target: 'src/content/articles',
      message: '当前 src/content/articles/ 中共有 0 篇 MDX 文件待审查（无虚假审查计数）',
    });
  }

  const avgChars =
    reviewed.length > 0
      ? Math.round(
          reviewed.reduce((acc, r) => acc + r.readableChars, 0) / reviewed.length
        )
      : 0;

  const status = finalizeStatus(allIssues);
  return {
    script: 'review-article.ts',
    title: 'MDX 文章严格质量审查（直答、字数、Schema、凭据与重复度）',
    status,
    executedAt,
    summary: `已审查 ${reviewed.length} 篇文章 MDX（平均 ${avgChars} 字）${providersChecked > 0 ? `与 ${providersChecked} 篇机场评测 MDX` : ''}：错误 ${allIssues.filter((i) => i.level === 'error').length} 条，警告 ${allIssues.filter((i) => i.level === 'warning').length} 条。`,
    metrics: {
      articlesReviewed: reviewed.length,
      providersReviewed: providersChecked,
      averageReadableChars: avgChars,
      duplicationWarnings: dupWarnings,
      errorCount: allIssues.filter((i) => i.level === 'error').length,
      warningCount: allIssues.filter((i) => i.level === 'warning').length,
    },
    issues: allIssues,
    reviewed,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const file = args.options.get('file');
  const limitRaw = args.options.get('limit');
  const limit = limitRaw ? Number(limitRaw) : undefined;
  const includeProviders = args.flags.has('include-providers') || !file;

  if (!asJson) {
    logInfo('正在执行 MDX 文章质量与 Schema 严格审查...');
  }
  const report = runReviewArticles({ file, limit, includeProviders });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
