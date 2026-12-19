import path from 'node:path';
import {
  fileExists,
  finalizeStatus,
  isMainModule,
  loadDotEnv,
  logInfo,
  parseCliArgs,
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
  BenchmarkSummarySchema,
  parseMdxDocument,
  scanForbiddenClaims,
} from './lib/content.ts';

function extractTagContent(html: string, regex: RegExp): string[] {
  const results: string[] = [];
  for (const m of html.matchAll(regex)) {
    results.push((m[1] ?? '').trim());
  }
  return results;
}

function checkDistHtmlSeo(issues: CheckIssue[]): {
  htmlPagesAudited: number;
  sitemapUrlsChecked: number;
  jsonLdScriptsChecked: number;
} {
  const distHtmlFiles = walkFiles('dist', ['.html']).filter(
    (f) => !f.startsWith('dist/pagefind/')
  );

  const titleOwners = new Map<string, string[]>();
  const descOwners = new Map<string, string[]>();
  let jsonLdScriptsChecked = 0;

  for (const file of distHtmlFiles) {
    const is404 = file === 'dist/404.html' || file.endsWith('/404/index.html');
    const html = readTextFile(file);

    // 1. Title 检查
    const titles = extractTagContent(html, /<title[^>]*>([\s\S]*?)<\/title>/gi);
    if (titles.length === 0 || !titles[0]) {
      issues.push({
        level: 'error',
        code: 'MISSING_HTML_TITLE',
        target: file,
        message: 'HTML 页面缺少有效 <title>',
      });
    } else {
      const t = titles[0];
      const list = titleOwners.get(t) ?? [];
      list.push(file);
      titleOwners.set(t, list);
    }

    // 2. Description 检查
    const descMatch = html.match(
      /<meta\b[^>]*name=["']description["'][^>]*content=["']([^"']*)["'][^>]*>/i
    ) ??
      html.match(
        /<meta\b[^>]*content=["']([^"']*)["'][^>]*name=["']description["'][^>]*>/i
      );
    const desc = descMatch?.[1]?.trim() ?? '';
    if (!desc) {
      issues.push({
        level: is404 ? 'warning' : 'error',
        code: 'MISSING_META_DESCRIPTION',
        target: file,
        message: 'HTML 页面缺少 <meta name="description">',
      });
    } else {
      const list = descOwners.get(desc) ?? [];
      list.push(file);
      descOwners.set(desc, list);
    }

    // 3. Canonical 检查
    if (!is404) {
      const canonicals = [
        ...html.matchAll(
          /<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["'][^>]*>/gi
        ),
        ...html.matchAll(
          /<link\b[^>]*href=["']([^"']+)["'][^>]*rel=["']canonical["'][^>]*>/gi
        ),
      ].map((m) => m[1] ?? '');

      if (canonicals.length === 0) {
        issues.push({
          level: 'error',
          code: 'MISSING_CANONICAL_TAG',
          target: file,
          message: '页面缺少 <link rel="canonical">',
        });
      } else {
        const uniq = [...new Set(canonicals)];
        if (uniq.length > 1) {
          issues.push({
            level: 'error',
            code: 'MULTIPLE_CANONICAL_TAGS',
            target: file,
            message: `检测到多个不同 canonical 地址: ${uniq.join(', ')}`,
          });
        }
        const can = uniq[0] ?? '';
        if (!can.startsWith('https://jichang.cn.com/')) {
          issues.push({
            level: 'error',
            code: 'CANONICAL_WRONG_HOST',
            target: file,
            message: `canonical 必须指向 https://jichang.cn.com/: ${can}`,
          });
        } else if (!can.endsWith('/')) {
          issues.push({
            level: 'error',
            code: 'CANONICAL_MISSING_TRAILING_SLASH',
            target: file,
            message: `canonical 不符合 trailingSlash: 'always': ${can}`,
          });
        }
      }
    }

    // 4. H1 唯一性检查
    const h1s = extractTagContent(html, /<h1\b[^>]*>([\s\S]*?)<\/h1>/gi);
    if (h1s.length === 0) {
      issues.push({
        level: 'error',
        code: 'MISSING_H1_TAG',
        target: file,
        message: '页面缺少主标题 <h1>',
      });
    } else if (h1s.length > 1) {
      issues.push({
        level: 'error',
        code: 'MULTIPLE_H1_TAGS',
        target: file,
        message: `页面存在 ${h1s.length} 个 <h1> 标签，违反 H1 唯一性原则`,
      });
    }

    // 5. JSON-LD 语法与严禁虚假评分校验
    for (const m of html.matchAll(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    )) {
      jsonLdScriptsChecked += 1;
      const rawJson = (m[1] ?? '').trim();
      try {
        const parsed = JSON.parse(rawJson) as unknown;
        const serialized = JSON.stringify(parsed);
        if (/"AggregateRating"|"ratingValue"/i.test(serialized)) {
          issues.push({
            level: 'error',
            code: 'FORBIDDEN_FAKE_RATING_JSONLD',
            target: file,
            message: '检测到 AggregateRating / ratingValue 结构化评分（在无真实大众/实测评分样本前严禁输出虚假评分）',
          });
        }
      } catch (err) {
        issues.push({
          level: 'error',
          code: 'INVALID_JSONLD_SYNTAX',
          target: file,
          message: `JSON-LD 解析失败: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }
  }

  for (const [title, files] of titleOwners.entries()) {
    if (files.length > 1) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_PAGE_TITLE',
        target: files.join(', '),
        message: `全站存在重复 <title> ("${title}")`,
      });
    }
  }
  for (const [desc, files] of descOwners.entries()) {
    if (files.length > 1) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_META_DESCRIPTION',
        target: files.join(', '),
        message: `全站存在重复 meta description ("${desc.slice(0, 40)}...")`,
      });
    }
  }

  // 6. Sitemap 检查（禁止含草稿 / 404，要求 trailingSlash 与真实 lastmod）
  let sitemapUrlsChecked = 0;
  const sitemapFiles = walkFiles('dist', ['.xml']).filter((f) =>
    path.basename(f).startsWith('sitemap')
  );
  if (sitemapFiles.length === 0) {
    issues.push({
      level: 'error',
      code: 'MISSING_SITEMAP_XML',
      target: 'dist/',
      message: '未在 dist/ 中找到 sitemap-index.xml 或 sitemap-*.xml',
    });
  } else {
    for (const sm of sitemapFiles) {
      const xml = readTextFile(sm);
      const isUrlSet = xml.includes('<urlset');
      if (isUrlSet) {
        const urlBlocks = [...xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)];
        for (const block of urlBlocks) {
          const entryXml = block[1] ?? '';
          if (!/<lastmod>\d{4}-\d{2}-\d{2}/.test(entryXml)) {
            const locM = entryXml.match(/<loc>([^<]+)<\/loc>/i);
            issues.push({
              level: 'error',
              code: 'SITEMAP_MISSING_LASTMOD',
              target: sm,
              message: `Sitemap URL 缺少有效 <lastmod>: ${locM?.[1] ?? '(unknown)'}`,
            });
          }
        }
      }

      for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/gi)) {
        const loc = (m[1] ?? '').trim();
        sitemapUrlsChecked += 1;
        if (loc.includes('/404/') || loc.includes('/404.html') || loc.includes('/draft/')) {
          issues.push({
            level: 'error',
            code: 'SITEMAP_CONTAINS_FORBIDDEN_URL',
            target: sm,
            message: `Sitemap 不应包含 /404/ 或 /draft/ 路径: ${loc}`,
          });
        }
        if (!loc.endsWith('.xml') && !loc.endsWith('/')) {
          issues.push({
            level: 'error',
            code: 'SITEMAP_MISSING_TRAILING_SLASH',
            target: sm,
            message: `Sitemap URL 未遵循 trailingSlash: 'always': ${loc}`,
          });
        }
      }
    }
  }

  return {
    htmlPagesAudited: distHtmlFiles.length,
    sitemapUrlsChecked,
    jsonLdScriptsChecked,
  };
}

export function runSeoAudit(options?: { strictDist?: boolean }): ScriptCheckReport {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];

  // 1. 静态基础设施审计：astro.config.mjs、robots.txt、IndexNow key 文件
  const astroCfg = readTextFile('astro.config.mjs');
  if (!astroCfg.includes("trailingSlash: 'always'")) {
    issues.push({
      level: 'error',
      code: 'ASTRO_TRAILING_SLASH_DISABLED',
      target: 'astro.config.mjs',
      message: "astro.config.mjs 必须配置 trailingSlash: 'always'",
    });
  }
  if (!astroCfg.includes("output: 'static'")) {
    issues.push({
      level: 'error',
      code: 'ASTRO_OUTPUT_NOT_STATIC',
      target: 'astro.config.mjs',
      message: "astro.config.mjs 必须配置 output: 'static' 以适配 Cloudflare Pages 纯静态构建",
    });
  }

  if (!fileExists('public/robots.txt')) {
    issues.push({
      level: 'error',
      code: 'MISSING_ROBOTS_TXT',
      target: 'public/robots.txt',
      message: '缺少 public/robots.txt',
    });
  } else {
    const robots = readTextFile('public/robots.txt');
    if (/Disallow:\s*\/\s*$/m.test(robots)) {
      issues.push({
        level: 'error',
        code: 'ROBOTS_BLOCKS_ALL',
        target: 'public/robots.txt',
        message: 'robots.txt 存在危险的全站屏蔽指令 Disallow: /',
      });
    }
    if (!robots.includes('https://jichang.cn.com/sitemap-index.xml')) {
      issues.push({
        level: 'warning',
        code: 'ROBOTS_MISSING_SITEMAP',
        target: 'public/robots.txt',
        message: 'robots.txt 未正确声明 Sitemap: https://jichang.cn.com/sitemap-index.xml',
      });
    }
    if (/^\s*Disallow:\s*\/_astro\//im.test(robots)) {
      issues.push({
        level: 'error',
        code: 'ROBOTS_BLOCKS_ASTRO_ASSETS',
        target: 'public/robots.txt',
        message: 'robots.txt 错误屏蔽了 /_astro/ 静态 CSS/JS 目录，会阻断搜索引擎渲染网页',
      });
    }
  }

  const indexNowKey =
    process.env.INDEXNOW_KEY?.trim() || 'jichangcncom2026indexnowkey8848';
  const expectedKeyFile = `public/${indexNowKey}.txt`;
  if (!fileExists(expectedKeyFile)) {
    issues.push({
      level: 'warning',
      code: 'INDEXNOW_KEY_FILE_MISSING',
      target: expectedKeyFile,
      message: `未在 public/ 找到对应 IndexNow 验证文件: ${expectedKeyFile}`,
    });
  } else if (readTextFile(expectedKeyFile).trim() !== indexNowKey) {
    issues.push({
      level: 'error',
      code: 'INDEXNOW_KEY_CONTENT_MISMATCH',
      target: expectedKeyFile,
      message: 'IndexNow 验证文件内容与 INDEXNOW_KEY 不一致',
    });
  }

  // 2. 校验禁止虚假评分原则（benchmarks/summary.json 与 MDX 源文件）
  const benchRaw = readJsonFile<unknown>('data/benchmarks/summary.json');
  const benchParsed = BenchmarkSummarySchema.safeParse(benchRaw);
  if (benchParsed.success) {
    const unverifiedNumeric = benchParsed.data.records.filter(
      (r) =>
        r.fieldTestStatus !== 'verified' &&
        (r.measuredLatencyMs !== null ||
          r.measuredDownloadMbps !== null ||
          r.measuredPacketLossPct !== null)
    );
    if (unverifiedNumeric.length > 0) {
      issues.push({
        level: 'error',
        code: 'FAKE_BENCHMARK_NUMBERS',
        target: 'data/benchmarks/summary.json',
        message: `检测到 ${unverifiedNumeric.length} 条未实测状态却含有延迟/速率数字的记录`,
      });
    }
  }

  // 3. 源数据 Title 唯一性与已落地文章 SEO Meta 检查
  const tasksRaw = readJsonFile<unknown[]>('data/article-tasks.json');
  const taskTitleOwners = new Map<string, string[]>();
  for (const item of tasksRaw) {
    const t = ArticleTaskSchema.safeParse(item);
    if (t.success) {
      const list = taskTitleOwners.get(t.data.title) ?? [];
      list.push(t.data.id);
      taskTitleOwners.set(t.data.title, list);
    }
  }
  for (const [title, ids] of taskTitleOwners.entries()) {
    if (ids.length > 1) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_TASK_TITLE',
        target: ids.join(', '),
        message: `article-tasks.json 存在重复文章标题: "${title}"`,
      });
    }
  }

  const articleMdxFiles = walkFiles('src/content/articles', ['.md', '.mdx']);
  const mdxTitles = new Map<string, string[]>();
  const mdxDescriptions = new Map<string, string[]>();
  let draftMdxCount = 0;

  for (const file of articleMdxFiles) {
    const raw = readTextFile(file);
    for (const hit of scanForbiddenClaims(raw)) {
      issues.push({
        level: 'error',
        code: hit.code,
        target: file,
        message: hit.label,
      });
    }
    try {
      const parsed = parseMdxDocument(raw);
      const res = ArticleFrontmatterSchema.safeParse(parsed.frontmatter);
      if (res.success) {
        if (res.data.draft) draftMdxCount += 1;
        const tList = mdxTitles.get(res.data.title) ?? [];
        tList.push(file);
        mdxTitles.set(res.data.title, tList);

        const dList = mdxDescriptions.get(res.data.description) ?? [];
        dList.push(file);
        mdxDescriptions.set(res.data.description, dList);
      }
    } catch {
      // 由 validate-content 与 review-article 捕获
    }
  }

  for (const [t, files] of mdxTitles.entries()) {
    if (files.length > 1) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_MDX_TITLE',
        target: files.join(', '),
        message: `MDX 文章标题重复: "${t}"`,
      });
    }
  }
  for (const [d, files] of mdxDescriptions.entries()) {
    if (files.length > 1) {
      issues.push({
        level: 'error',
        code: 'DUPLICATE_MDX_DESCRIPTION',
        target: files.join(', '),
        message: `MDX 文章描述重复: "${d.slice(0, 40)}..."`,
      });
    }
  }

  // 4. 若 dist/ 存在，执行完整渲染 HTML + Sitemap + JSON-LD 审计
  let distMetrics = {
    htmlPagesAudited: 0,
    sitemapUrlsChecked: 0,
    jsonLdScriptsChecked: 0,
  };
  if (walkFiles('dist', ['.html']).length > 0) {
    distMetrics = checkDistHtmlSeo(issues);
  } else {
    issues.push({
      level: options?.strictDist ? 'error' : 'info',
      code: 'DIST_SEO_PENDING_BUILD',
      target: 'dist/',
      message: 'dist/ 尚未构建，已完成静态配置文件与源文章 SEO 规则审计；生成 HTML/Canonical/H1/Sitemap 终审需在 npm run build 后执行',
    });
  }

  const status = finalizeStatus(issues);
  return {
    script: 'seo-audit.ts',
    title: '全站 SEO 审计（Title/Description/Canonical/H1/Sitemap/JSON-LD/防虚假评分）',
    status,
    executedAt,
    summary:
      distMetrics.htmlPagesAudited > 0
        ? `已完成 ${distMetrics.htmlPagesAudited} 个生成 HTML 页面、${distMetrics.sitemapUrlsChecked} 条 Sitemap URL 与 ${distMetrics.jsonLdScriptsChecked} 段 JSON-LD 审计。`
        : `已完成基础设施（robots.txt / astro.config / IndexNow）及 ${tasksRaw.length} 项任务 + ${articleMdxFiles.length} 篇 MDX SEO 静态审计（草稿 ${draftMdxCount} 篇）。`,
    metrics: {
      articleMdxAudited: articleMdxFiles.length,
      draftMdxCount,
      htmlPagesAudited: distMetrics.htmlPagesAudited,
      sitemapUrlsChecked: distMetrics.sitemapUrlsChecked,
      jsonLdScriptsChecked: distMetrics.jsonLdScriptsChecked,
      errorCount: issues.filter((i) => i.level === 'error').length,
      warningCount: issues.filter((i) => i.level === 'warning').length,
    },
    issues,
  };
}

if (isMainModule(import.meta.url)) {
  loadDotEnv();
  const args = parseCliArgs();
  const asJson = args.flags.has('json');
  const strictDist = args.flags.has('strict-dist');
  if (!asJson) {
    logInfo('正在执行全站 SEO 合规与结构化数据审计...');
  }
  const report = runSeoAudit({ strictDist });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
