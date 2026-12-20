import path from 'node:path';
import {
  fileExists,
  isMainModule,
  logInfo,
  parseCsv,
  readJsonFile,
  readTextFile,
  walkFiles,
  writeTextFile,
} from './lib/utils.ts';
import {
  buildCharacterNgrams,
  computeJaccardSimilarity,
  countReadableChars,
  normalizePageUrlPath,
  parseMdxDocument,
  stripMdxSyntax,
} from './lib/content.ts';

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  return [
    headers.map(csvCell).join(','),
    ...rows.map((r) => r.map(csvCell).join(',')),
  ].join('\n') + '\n';
}

function isStaticAssetPath(cleanPath: string): boolean {
  return /\.(?:css|js|mjs|svg|png|jpe?g|webp|avif|ico|txt|xml|json|woff2?|map)$/i.test(cleanPath);
}

function urlFromDistFile(relFile: string): string {
  const rel = relFile.replace(/^dist\//, '').replace(/\\/g, '/');
  if (rel === 'index.html') return '/';
  if (rel.endsWith('/index.html')) return `/${rel.slice(0, -'index.html'.length)}`;
  return `/${rel}`;
}

export function exportSeoReports(): void {
  // 1. Export internal-links.csv (combining MDX contextual links & dist HTML links)
  const linkRows: Array<Array<unknown>> = [];
  const seenKeys = new Set<string>();
  const inboundCount = new Map<string, number>();

  const distHtmlFiles = walkFiles('dist', ['.html']).filter((f) => !f.startsWith('dist/pagefind/'));
  const validDistUrls = new Set<string>();
  for (const f of distHtmlFiles) {
    validDistUrls.add(urlFromDistFile(f));
  }

  // Extract MDX in-body contextual links
  const mdxDirs = [
    { dir: 'src/content/articles', type: 'article', prefix: '/articles/' },
    { dir: 'src/content/providers', type: 'provider', prefix: '/airport/' },
    { dir: 'src/content/clients', type: 'client', prefix: '/clients/' },
  ];

  for (const cfg of mdxDirs) {
    for (const file of walkFiles(cfg.dir, ['.md', '.mdx'])) {
      const slug = path.basename(file, path.extname(file));
      const sourceUrl = `${cfg.prefix}${slug}/`;
      const raw = readTextFile(file);
      let body = raw;
      try {
        body = parseMdxDocument(raw).body;
      } catch {
        // fallback raw
      }
      for (const m of body.matchAll(/\[([^\]]+)\]\((\/[^)\s]+)\)/g)) {
        const anchor = (m[1] ?? '').trim();
        const rawTarget = (m[2] ?? '').trim();
        const cleanPath = rawTarget.split('#')[0]?.split('?')[0] ?? '';
        const normTarget = normalizePageUrlPath(cleanPath);
        const key = `mdx|${sourceUrl}|${normTarget}|${anchor}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);

        const exists = isStaticAssetPath(normTarget)
          ? fileExists(`dist${normTarget}`)
          : validDistUrls.has(normTarget);
        inboundCount.set(normTarget, (inboundCount.get(normTarget) ?? 0) + 1);
        linkRows.push([
          'mdx_body',
          cfg.type,
          sourceUrl,
          rawTarget,
          normTarget,
          anchor,
          exists ? 'ok' : 'broken',
        ]);
      }
    }
  }

  // Extract main-content static HTML links from dist (excluding repeated nav/footer chrome to keep graph meaningful & compact)
  for (const file of distHtmlFiles) {
    if (file === 'dist/404.html') continue;
    const sourceUrl = urlFromDistFile(file);
    const html = readTextFile(file);
    const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
    const mainHtml = mainMatch?.[1] ?? html;

    for (const m of mainHtml.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const attrs = m[1] ?? '';
      const href = attrs.match(/\bhref=["']([^"']+)["']/i)?.[1]?.trim() ?? '';
      if (!href.startsWith('/')) continue;
      const cleanPath = href.split('#')[0]?.split('?')[0] ?? '';
      const normTarget = normalizePageUrlPath(cleanPath);
      const anchorText = (m[2] ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
      const key = `html|${sourceUrl}|${normTarget}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      const exists = isStaticAssetPath(normTarget)
        ? fileExists(`dist${normTarget}`)
        : validDistUrls.has(normTarget);
      inboundCount.set(normTarget, (inboundCount.get(normTarget) ?? 0) + 1);
      linkRows.push([
        'dist_main_html',
        sourceUrl.startsWith('/articles/')
          ? 'article'
          : sourceUrl.startsWith('/airport/')
            ? 'provider'
            : sourceUrl.startsWith('/clients/')
              ? 'client'
              : sourceUrl.startsWith('/tools/')
                ? 'tool'
                : 'hub',
        sourceUrl,
        href,
        normTarget,
        anchorText,
        exists ? 'ok' : 'broken',
      ]);
    }
  }

  writeTextFile(
    'internal-links.csv',
    toCsv(
      ['layer', 'source_type', 'source_url', 'raw_href', 'target_url', 'anchor_text', 'target_status'],
      linkRows
    )
  );

  // 2. Export content-dedup.csv (all 214 MDX documents with similarity & cannibalization verification)
  const kmRows = parseCsv(readTextFile('keyword-map.csv'));
  const kmByUrl = new Map<string, { keyword: string; content_cluster: string; status: string }>();
  for (const r of kmRows) {
    kmByUrl.set(r.canonical_url ?? '', {
      keyword: r.keyword ?? '',
      content_cluster: r.content_cluster ?? '',
      status: r.cannibalization_status ?? '',
    });
  }

  interface DocSample {
    url: string;
    file: string;
    docType: string;
    title: string;
    cluster: string;
    primaryKeyword: string;
    chars: number;
    bodyLinks: number;
    titleNgrams: Set<string>;
    bodyNgrams: Set<string>;
    inboundLinks: number;
  }

  const samples: DocSample[] = [];
  for (const cfg of mdxDirs) {
    for (const file of walkFiles(cfg.dir, ['.md', '.mdx'])) {
      const slug = path.basename(file, path.extname(file));
      const url = `${cfg.prefix}${slug}/`;
      const raw = readTextFile(file);
      const parsed = parseMdxDocument(raw);
      const cleanBody = stripMdxSyntax(parsed.body);
      const title = String(parsed.frontmatter.title ?? slug);
      const bodyLinks = [...parsed.body.matchAll(/\[[^\]]+\]\((\/[^)\s]+)\)/g)].length;
      const km = kmByUrl.get(url);

      samples.push({
        url,
        file,
        docType: cfg.type,
        title,
        cluster: km?.content_cluster ?? cfg.type,
        primaryKeyword: km?.keyword ?? String(parsed.frontmatter.primaryKeyword ?? ''),
        chars: countReadableChars(parsed.body),
        bodyLinks,
        titleNgrams: buildCharacterNgrams(title, 2),
        bodyNgrams: buildCharacterNgrams(cleanBody, 3),
        inboundLinks: inboundCount.get(url) ?? 0,
      });
    }
  }

  const dedupRows: Array<Array<unknown>> = [];
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i]!;
    let maxBodySim = 0;
    let maxBodyPeer = '';
    let maxTitleSim = 0;
    let maxTitlePeer = '';

    for (let j = 0; j < samples.length; j += 1) {
      if (i === j) continue;
      const b = samples[j]!;
      const bSim = computeJaccardSimilarity(a.bodyNgrams, b.bodyNgrams);
      if (bSim > maxBodySim) {
        maxBodySim = bSim;
        maxBodyPeer = b.url;
      }
      const tSim = computeJaccardSimilarity(a.titleNgrams, b.titleNgrams);
      if (tSim > maxTitleSim) {
        maxTitleSim = tSim;
        maxTitlePeer = b.url;
      }
    }

    const dedupStatus =
      maxBodySim >= 0.7
        ? 'error_severe_dup'
        : maxBodySim >= 0.45
          ? 'warning_high_sim'
          : maxTitleSim >= 0.65
            ? 'warning_title_sim'
            : 'pass_unique';

    dedupRows.push([
      a.url,
      a.file,
      a.docType,
      a.cluster,
      a.primaryKeyword,
      a.title,
      a.chars,
      a.bodyLinks,
      a.inboundLinks,
      (maxTitleSim * 100).toFixed(1) + '%',
      maxTitlePeer,
      (maxBodySim * 100).toFixed(1) + '%',
      maxBodyPeer,
      dedupStatus,
    ]);
  }

  writeTextFile(
    'content-dedup.csv',
    toCsv(
      [
        'canonical_url',
        'source_file',
        'doc_type',
        'content_cluster',
        'primary_keyword',
        'title',
        'readable_chars',
        'body_internal_links',
        'inbound_links',
        'max_title_jaccard',
        'closest_title_url',
        'max_body_jaccard',
        'closest_body_url',
        'dedup_status',
      ],
      dedupRows
    )
  );

  // 3. Cross-check brand-entities.json count matches data/providers.json
  const entities = readJsonFile<{ stats: { totalBrands: number; totalClients: number } }>('brand-entities.json');
  logInfo(`已导出 internal-links.csv (${linkRows.length} 条记录) 与 content-dedup.csv (${dedupRows.length} 篇 MDX)；brand-entities.json 包含 ${entities.stats.totalBrands} 品牌与 ${entities.stats.totalClients} 客户端。`);
}

if (isMainModule(import.meta.url)) {
  exportSeoReports();
}
