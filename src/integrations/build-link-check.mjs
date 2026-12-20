import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function walkHtmlFiles(dir, baseDir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'pagefind') continue;
      results.push(...walkHtmlFiles(full, baseDir));
    } else if (entry.name.endsWith('.html')) {
      results.push({ full, rel: path.relative(baseDir, full).replace(/\\/g, '/') });
    }
  }
  return results;
}

function isStaticAsset(cleanPath) {
  return /\.(?:css|js|mjs|svg|png|jpe?g|webp|avif|ico|txt|xml|json|woff2?|map)$/i.test(cleanPath);
}

/**
 * Astro 构建期死链与 SEO 合规门禁集成（不改变 package.json 的 build 命令与 Cloudflare Pages 设置）
 */
export default function buildLinkCheckIntegration() {
  return {
    name: 'jichang-build-link-check',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const distDir = fileURLToPath(dir);
        const rootDir = process.cwd();
        const errors = [];

        // 1. 检查关键产物文件存在性
        const requiredArtifacts = ['sitemap-index.xml', 'robots.txt', 'rss.xml', '404.html', 'llms.txt'];
        for (const rel of requiredArtifacts) {
          if (!fs.existsSync(path.join(distDir, rel))) {
            errors.push(`缺少关键构建产物: dist/${rel}`);
          }
        }

        // 2. 加载推广域名集合校验 rel="sponsored"
        const sponsoredHosts = new Set();
        const providersPath = path.join(rootDir, 'data/providers.json');
        if (fs.existsSync(providersPath)) {
          const providers = JSON.parse(fs.readFileSync(providersPath, 'utf8'));
          for (const p of providers) {
            if (!p.isSponsored) continue;
            try {
              sponsoredHosts.add(new URL(p.registerUrl).hostname);
            } catch {
              // ignore malformed
            }
          }
        }

        // 3. 扫描 dist/**/*.html 死链、尾斜杠、静态资源与推广链接 rel
        const htmlFiles = walkHtmlFiles(distDir, distDir);
        let checkedLinks = 0;

        for (const file of htmlFiles) {
          const html = fs.readFileSync(file.full, 'utf8');

          for (const match of html.matchAll(/<a\b([^>]*)>/gi)) {
            const attrs = match[1] ?? '';
            const hrefMatch = attrs.match(/\bhref=["']([^"']+)["']/i);
            if (!hrefMatch?.[1]) continue;
            const href = hrefMatch[1].trim();

            if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:') || href.startsWith('data:')) {
              continue;
            }

            if (href.startsWith('http://') || href.startsWith('https://')) {
              try {
                const host = new URL(href).hostname;
                if (sponsoredHosts.has(host)) {
                  const relVal = attrs.match(/\brel=["']([^"']+)["']/i)?.[1] ?? '';
                  if (!/\bsponsored\b/i.test(relVal)) {
                    errors.push(`[${file.rel}] 推广外链缺少 rel="sponsored": ${href}`);
                  }
                }
              } catch {
                // ignore
              }
              continue;
            }

            if (!href.startsWith('/')) continue;
            checkedLinks += 1;
            const cleanPath = href.split('#')[0]?.split('?')[0] ?? '';
            if (!cleanPath) continue;

            if (!isStaticAsset(cleanPath) && cleanPath !== '/' && !cleanPath.endsWith('/')) {
              errors.push(`[${file.rel}] 内部链接违反 trailingSlash: 'always': ${href}`);
              continue;
            }

            const targetAbs = isStaticAsset(cleanPath)
              ? path.join(distDir, cleanPath.replace(/^\/+/, ''))
              : cleanPath === '/'
                ? path.join(distDir, 'index.html')
                : path.join(distDir, cleanPath.replace(/^\/+/, ''), 'index.html');

            if (!fs.existsSync(targetAbs)) {
              errors.push(`[${file.rel}] 内部死链 (目标不存在): ${href}`);
            }
          }

          for (const m of html.matchAll(/\b(?:src|href)=["'](\/(?:_astro|images|favicon\.svg|rss\.xml|sitemap-index\.xml|llms\.txt)[^"'?#]*)["']/gi)) {
            const assetRel = (m[1] ?? '').replace(/^\/+/, '');
            if (!assetRel) continue;
            checkedLinks += 1;
            if (!fs.existsSync(path.join(distDir, assetRel))) {
              errors.push(`[${file.rel}] 引用的本地静态资源不存在: /${assetRel}`);
            }
          }
        }

        if (errors.length > 0) {
          logger.error(`构建期死链与合规检查发现 ${errors.length} 个错误：`);
          for (const err of errors.slice(0, 30)) {
            logger.error(`  - ${err}`);
          }
          throw new Error(`Build link check failed with ${errors.length} error(s).`);
        }

        logger.info(`构建期死链检查通过：共扫描 ${htmlFiles.length} 个 HTML 页面、${checkedLinks} 条站内链接/资源，0 死链、0 尾斜杠违规、0 漏标 sponsored。`);
      },
    },
  };
}
