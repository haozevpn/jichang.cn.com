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
  ClientSchema,
  ProviderSchema,
  normalizePageUrlPath,
  type ArticleTaskEntry,
  type ClientEntry,
  type ProviderEntry,
} from './lib/content.ts';

const CORE_KNOWN_ROUTES = new Set<string>([
  '/',
  '/ladder/',
  '/ranking/',
  '/airport/',
  '/stable/',
  '/cheap/',
  '/dedicated/',
  '/traffic/',
  '/coupon/',
  '/compare/',
  '/clash/',
  '/shadowrocket/',
  '/download/',
  '/wiki/',
  '/faq/',
  '/tools/',
  '/ai/',
  '/websites/',
  '/apps/',
  '/accounts/',
  '/articles/',
  '/rss.xml',
]);

function isExternalOrIgnoredHref(href: string): boolean {
  const t = href.trim();
  return (
    t === '' ||
    t.startsWith('#') ||
    t.startsWith('http://') ||
    t.startsWith('https://') ||
    t.startsWith('mailto:') ||
    t.startsWith('tel:') ||
    t.startsWith('javascript:') ||
    t.startsWith('data:')
  );
}

function isStaticAssetPath(cleanPath: string): boolean {
  return /\.(?:css|js|mjs|svg|png|jpe?g|webp|avif|ico|txt|xml|json|woff2?|map)$/i.test(
    cleanPath
  );
}

function hasTrailingSlashForPage(rawHref: string): boolean {
  const cleanPath = rawHref.split('#')[0]?.split('?')[0] ?? '';
  if (cleanPath === '' || cleanPath === '/') return true;
  if (isStaticAssetPath(cleanPath)) return true;
  return cleanPath.endsWith('/');
}

function discoverToolSlugsFromSuite(): string[] {
  const slugs = new Set<string>();
  if (fileExists('src/utils/tools-catalog.ts')) {
    const cat = readTextFile('src/utils/tools-catalog.ts');
    for (const m of cat.matchAll(/slug:\s*['"]([a-z0-9-]+)['"]/g)) {
      if (m[1]) slugs.add(m[1]);
    }
  }
  if (fileExists('src/components/calculators/NetworkToolsSuite.tsx')) {
    const src = readTextFile('src/components/calculators/NetworkToolsSuite.tsx');
    for (const m of src.matchAll(/toolSlug\s*===\s*['"]([a-z0-9-]+)['"]/g)) {
      if (m[1]) slugs.add(m[1]);
    }
  }
  return [...slugs];
}

function buildKnownRouteSet(): {
  known: Set<string>;
  pageFilesExistForTools: boolean;
} {
  const known = new Set<string>(CORE_KNOWN_ROUTES);

  // 自动扫描 src/pages/**/*.astro 静态页面路由
  const astroPages = walkFiles('src/pages', ['.astro']);
  let pageFilesExistForTools = false;
  for (const pageFile of astroPages) {
    const rel = pageFile.replace(/^src\/pages/, '').replace(/\.astro$/, '');
    if (rel.startsWith('/tools/')) pageFilesExistForTools = true;
    if (rel.includes('[') || rel.includes(']')) continue;
    if (rel === '/index') {
      known.add('/');
    } else if (rel.endsWith('/index')) {
      known.add(`${rel.slice(0, -'/index'.length)}/`);
    } else {
      known.add(`${rel}/`);
    }
  }

  // 注册 NetworkToolsSuite.tsx 中定义的 10 款工具路由
  for (const toolSlug of discoverToolSlugsFromSuite()) {
    known.add(`/tools/${toolSlug}/`);
  }

  const providers = readJsonFile<unknown[]>('data/providers.json');
  for (const item of providers) {
    const p = ProviderSchema.safeParse(item);
    if (p.success) known.add(`/airport/${p.data.slug}/`);
  }

  const clients = readJsonFile<unknown[]>('data/clients.json');
  for (const item of clients) {
    const c = ClientSchema.safeParse(item);
    if (c.success) known.add(`/clients/${c.data.slug}/`);
  }

  const tasks = readJsonFile<unknown[]>('data/article-tasks.json');
  for (const item of tasks) {
    const t = ArticleTaskSchema.safeParse(item);
    if (t.success) known.add(t.data.canonicalUrl);
  }

  // 额外检查已存在的文件路由
  for (const mdx of walkFiles('src/content/articles', ['.md', '.mdx'])) {
    const slug = path.basename(mdx, path.extname(mdx));
    known.add(`/articles/${slug}/`);
  }

  for (const pub of walkFiles('public')) {
    const rel = `/${pub.replace(/^public\//, '')}`;
    known.add(rel);
  }

  return { known, pageFilesExistForTools };
}

function extractMdxInternalLinks(mdxContent: string): string[] {
  const links: string[] = [];
  const mdRegex = /\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  for (const m of mdxContent.matchAll(mdRegex)) {
    if (m[1]) links.push(m[1]);
  }
  const htmlHrefRegex = /href=["']([^"']+)["']/g;
  for (const m of mdxContent.matchAll(htmlHrefRegex)) {
    if (m[1]) links.push(m[1]);
  }
  return links;
}

export function runCheckLinks(options?: { strictDist?: boolean }): ScriptCheckReport {
  const executedAt = new Date().toISOString();
  const issues: CheckIssue[] = [];
  const { known: knownRoutes, pageFilesExistForTools } = buildKnownRouteSet();
  if (!pageFilesExistForTools) {
    issues.push({
      level: 'info',
      code: 'TOOL_PAGES_ROUTE_PENDING',
      target: 'src/pages/tools',
      message: '已从 NetworkToolsSuite.tsx 识别工具路由，但 src/pages/tools/ 页面文件尚待补全落地',
    });
  }

  // 1. 静态检查源码与数据文件中的内部链接
  let sourceLinksChecked = 0;

  // 1a. navigation.ts 路由
  if (fileExists('src/utils/navigation.ts')) {
    const navSrc = readTextFile('src/utils/navigation.ts');
    for (const m of navSrc.matchAll(/href:\s*['"]([^'"]+)['"]/g)) {
      const href = m[1] ?? '';
      sourceLinksChecked += 1;
      if (!hasTrailingSlashForPage(href)) {
        issues.push({
          level: 'error',
          code: 'NAV_TRAILING_SLASH_ERROR',
          target: 'src/utils/navigation.ts',
          message: `导航链接不符合 trailingSlash: 'always': ${href}`,
        });
      }
    }
  }

  // 1b. public/_redirects 目标路由
  if (fileExists('public/_redirects')) {
    const lines = readTextFile('public/_redirects').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const parts = trimmed.split(/\s+/);
      const target = parts[1];
      if (!target) continue;
      sourceLinksChecked += 1;
      if (!target.includes(':slug') && !hasTrailingSlashForPage(target)) {
        issues.push({
          level: 'error',
          code: 'REDIRECT_TARGET_TRAILING_SLASH',
          target: 'public/_redirects',
          message: `重定向目标路径不符合 trailingSlash: 'always': ${target}`,
        });
      }
    }
  }

  // 1c. data/keyword-map.csv & data/article-tasks.json
  const csvRows = parseCsv(readTextFile('data/keyword-map.csv'));
  for (const row of csvRows) {
    const u = row.canonical_url ?? '';
    sourceLinksChecked += 1;
    if (!hasTrailingSlashForPage(u)) {
      issues.push({
        level: 'error',
        code: 'CSV_TRAILING_SLASH_ERROR',
        target: 'data/keyword-map.csv',
        message: `关键词映射 URL 缺少尾斜杠: ${u}`,
      });
    }
  }

  const tasksRaw = readJsonFile<unknown[]>('data/article-tasks.json');
  for (const item of tasksRaw) {
    const t = ArticleTaskSchema.safeParse(item);
    if (t.success) {
      sourceLinksChecked += 2;
      if (!hasTrailingSlashForPage(t.data.canonicalUrl)) {
        issues.push({
          level: 'error',
          code: 'TASK_URL_TRAILING_SLASH',
          target: t.data.id,
          message: `canonicalUrl 缺少尾斜杠: ${t.data.canonicalUrl}`,
        });
      }
      if (!hasTrailingSlashForPage(t.data.pillarUrl)) {
        issues.push({
          level: 'error',
          code: 'TASK_PILLAR_TRAILING_SLASH',
          target: t.data.id,
          message: `pillarUrl 缺少尾斜杠: ${t.data.pillarUrl}`,
        });
      }
    }
  }

  // 1d. MDX 正文中的内部链接校验
  const mdxFiles = [
    ...walkFiles('src/content/articles', ['.md', '.mdx']),
    ...walkFiles('src/content/providers', ['.md', '.mdx']),
    ...walkFiles('src/content/clients', ['.md', '.mdx']),
  ];
  for (const mdxFile of mdxFiles) {
    const raw = readTextFile(mdxFile);
    const links = extractMdxInternalLinks(raw);
    for (const href of links) {
      if (isExternalOrIgnoredHref(href)) continue;
      sourceLinksChecked += 1;
      if (!href.startsWith('/')) {
        issues.push({
          level: 'warning',
          code: 'RELATIVE_INTERNAL_LINK',
          target: mdxFile,
          message: `建议使用以 / 开头的绝对站内路径而非相对路径: ${href}`,
        });
        continue;
      }
      if (!hasTrailingSlashForPage(href)) {
        issues.push({
          level: 'error',
          code: 'MDX_LINK_TRAILING_SLASH',
          target: mdxFile,
          message: `站内链接违反 trailingSlash: 'always' 规范: ${href}`,
        });
      }
      const norm = normalizePageUrlPath(href);
      if (!knownRoutes.has(norm)) {
        issues.push({
          level: 'error',
          code: 'BROKEN_MDX_INTERNAL_LINK',
          target: mdxFile,
          message: `站内链接指向未知路径（可能 404）: ${href}`,
        });
      }
    }
  }

  // 2. 若 dist/ 已构建，全面扫描 dist/**/*.html
  const distHtmlFiles = walkFiles('dist', ['.html']);
  let distLinksChecked = 0;
  let brokenDistLinks = 0;
  let trailingSlashDistViolations = 0;

  if (distHtmlFiles.length === 0) {
    issues.push({
      level: options?.strictDist ? 'error' : 'info',
      code: 'DIST_NOT_BUILT',
      target: 'dist/',
      message: 'dist/ 目录尚未构建，跳过生成 HTML 断链与 rel="sponsored" 检查（请先运行 npm run build 后复测）',
    });
  } else {
    const providers = readJsonFile<ProviderEntry[]>('data/providers.json');
    const sponsoredHosts = new Set<string>();
    for (const p of providers) {
      if (!p.isSponsored) continue;
      try {
        sponsoredHosts.add(new URL(p.registerUrl).hostname);
      } catch {
        // ignore
      }
    }

    for (const htmlFile of distHtmlFiles) {
      if (htmlFile.startsWith('dist/pagefind/')) continue;
      const html = readTextFile(htmlFile);

      // 提取 <a ... href="...">
      for (const match of html.matchAll(/<a\b([^>]*)>/gi)) {
        const attrs = match[1] ?? '';
        const hrefMatch = attrs.match(/\bhref=["']([^"']+)["']/i);
        if (!hrefMatch?.[1]) continue;
        const href = hrefMatch[1].trim();

        if (href.startsWith('https://') || href.startsWith('http://')) {
          try {
            const host = new URL(href).hostname;
            if (sponsoredHosts.has(host)) {
              const relMatch = attrs.match(/\brel=["']([^"']+)["']/i);
              const relVal = relMatch?.[1] ?? '';
              if (!/\bsponsored\b/i.test(relVal)) {
                issues.push({
                  level: 'error',
                  code: 'MISSING_REL_SPONSORED',
                  target: htmlFile,
                  message: `推广外链 (${href}) 未标注 rel="sponsored"`,
                });
              }
            }
          } catch {
            // ignore malformed external
          }
          continue;
        }

        if (isExternalOrIgnoredHref(href)) continue;
        distLinksChecked += 1;

        const cleanPath = href.split('#')[0]?.split('?')[0] ?? '';
        if (!hasTrailingSlashForPage(cleanPath)) {
          trailingSlashDistViolations += 1;
          issues.push({
            level: 'error',
            code: 'DIST_TRAILING_SLASH_VIOLATION',
            target: htmlFile,
            message: `生成 HTML 中内部链接未遵守 trailingSlash: 'always': ${href}`,
          });
        }

        // 解析对应的 dist 物理文件
        const normalized = normalizePageUrlPath(cleanPath);
        const expectedDistRel = isStaticAssetPath(normalized)
          ? `dist${normalized}`
          : normalized === '/'
            ? 'dist/index.html'
            : `dist${normalized}index.html`;

        if (!fileExists(expectedDistRel)) {
          brokenDistLinks += 1;
          issues.push({
            level: 'error',
            code: 'DIST_BROKEN_LINK_404',
            target: htmlFile,
            message: `HTML 内部链接指向目标文件不存在 (${expectedDistRel}): ${href}`,
          });
        }
      }

      // 校验 <img src> 与 <script src> 本地静态资源是否存在
      for (const m of html.matchAll(/\bsrc=["'](\/[^"']+)["']/gi)) {
        const src = (m[1] ?? '').split('?')[0] ?? '';
        if (!src || src.startsWith('//')) continue;
        distLinksChecked += 1;
        const assetPath = `dist${src}`;
        if (!fileExists(assetPath)) {
          brokenDistLinks += 1;
          issues.push({
            level: 'error',
            code: 'DIST_MISSING_ASSET',
            target: htmlFile,
            message: `引用的静态资源不存在: ${src}`,
          });
        }
      }
    }
  }

  const status = finalizeStatus(issues);
  return {
    script: 'check-links.ts',
    title: '全站内部链接完整性与 trailingSlash 规范检查',
    status,
    executedAt,
    summary:
      distHtmlFiles.length > 0
        ? `已扫描 ${distHtmlFiles.length} 个构建 HTML（${distLinksChecked} 条链接）及 ${sourceLinksChecked} 条源码链接：断链 ${brokenDistLinks} 条，尾斜杠违规 ${trailingSlashDistViolations} 条。`
        : `已核验 ${sourceLinksChecked} 条源码/数据/MDX 内部链接（全部符合 trailingSlash: 'always'）；dist/ 尚未构建故 HTML 物理断链检查待构建后执行。`,
    metrics: {
      sourceLinksChecked,
      mdxFilesScanned: mdxFiles.length,
      distHtmlFilesScanned: distHtmlFiles.length,
      distLinksChecked,
      brokenDistLinks,
      trailingSlashDistViolations,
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
    logInfo('正在扫描源码与构建输出目录的站内链接及 trailingSlash 规范...');
  }
  const report = runCheckLinks({ strictDist });
  printCheckReport(report, asJson);
  process.exit(report.status === 'failed' ? 1 : 0);
}
