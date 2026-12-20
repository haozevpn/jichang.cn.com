import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import sitemap, { ChangeFreqEnum } from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import remarkGfm from 'remark-gfm';
import buildLinkCheckIntegration from './src/integrations/build-link-check.mjs';

const CORE_HUB_PATHS = new Set([
  '/ladder/',
  '/ranking/',
  '/airport/',
  '/stable/',
  '/cheap/',
  '/dedicated/',
  '/traffic/',
  '/coupon/',
  '/compare/',
]);

function readJsonSafe(relPath) {
  const full = path.resolve(process.cwd(), relPath);
  if (!fs.existsSync(full)) return null;
  try {
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch {
    return null;
  }
}

function maxIsoDate(dates, fallback = '2026-12-18') {
  let max = fallback;
  for (const d of dates) {
    if (typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && d > max) {
      max = d;
    }
  }
  return max;
}

function buildContentLastmodMap() {
  const map = new Map();
  let latestDate = '2026-12-18';

  const registerFromDir = (dirRel, urlPrefix, fields) => {
    const dirAbs = path.resolve(process.cwd(), dirRel);
    if (!fs.existsSync(dirAbs)) return;

    for (const file of fs.readdirSync(dirAbs)) {
      if (!/\.(md|mdx)$/i.test(file)) continue;
      const slug = file.replace(/\.(md|mdx)$/i, '');
      const raw = fs.readFileSync(path.join(dirAbs, file), 'utf8');
      for (const field of fields) {
        const m = raw.match(new RegExp(`^${field}:\\s*["']?(\\d{4}-\\d{2}-\\d{2})`, 'm'));
        if (m?.[1]) {
          map.set(`${urlPrefix}${slug}/`, m[1]);
          if (m[1] > latestDate) latestDate = m[1];
          break;
        }
      }
    }
  };

  registerFromDir('src/content/articles', '/articles/', ['updatedAt', 'publishedAt']);
  registerFromDir('src/content/providers', '/airport/', ['verifiedAt']);
  registerFromDir('src/content/clients', '/clients/', ['verifiedAt']);

  // 基于统一数据库真实核验日期为聚合页设置准确 lastmod（拒绝机械统一刷日期）
  const providers = readJsonSafe('data/providers.json') ?? [];
  const plans = readJsonSafe('data/plans.json') ?? [];
  const coupons = readJsonSafe('data/coupons.json') ?? [];
  const statuses = readJsonSafe('data/operational-status.json') ?? [];
  const clients = readJsonSafe('data/clients.json') ?? [];

  const maxProviderDate = maxIsoDate(providers.map((p) => p.verifiedAt));
  const maxPlanDate = maxIsoDate(plans.map((p) => p.verifiedAt));
  const maxCouponDate = maxIsoDate(coupons.map((c) => c.lastCheckedAt || c.verifiedAt));
  const maxStatusDate = maxIsoDate(statuses.map((s) => s.lastCheckedAt));
  const maxClientDate = maxIsoDate(
    clients.map((c) => {
      const m = String(c.versionDisplay || '').match(/(\d{4}-\d{2}-\d{2})/);
      return m?.[1];
    })
  );

  const hubDates = {
    '/': maxIsoDate([maxProviderDate, maxPlanDate, maxCouponDate, maxStatusDate]),
    '/airport/': maxIsoDate([maxProviderDate, maxStatusDate]),
    '/ranking/': maxIsoDate([maxProviderDate, maxPlanDate]),
    '/compare/': maxIsoDate([maxProviderDate, maxPlanDate]),
    '/stable/': maxProviderDate,
    '/cheap/': maxPlanDate,
    '/dedicated/': maxProviderDate,
    '/traffic/': maxPlanDate,
    '/coupon/': maxCouponDate,
    '/download/': maxClientDate,
    '/ladder/': maxProviderDate,
  };
  for (const [k, v] of Object.entries(hubDates)) {
    map.set(k, v);
    if (v > latestDate) latestDate = v;
  }

  return { map, latestDate };
}

const { map: contentLastmodMap, latestDate: siteVerifiedDate } = buildContentLastmodMap();

export default defineConfig({
  site: 'https://jichang.cn.com/',
  output: 'static',
  outDir: 'dist',
  trailingSlash: 'always',
  build: {
    format: 'directory',
  },
  integrations: [
    react(),
    mdx({
      remarkPlugins: [remarkGfm],
    }),
    sitemap({
      filter: (page) =>
        !page.includes('/404/') && !page.includes('/404.html') && !page.includes('/draft/'),
      lastmod: new Date(`${siteVerifiedDate}T00:00:00.000Z`),
      namespaces: {
        news: false,
        xhtml: false,
        image: false,
        video: false,
      },
      serialize(item) {
        const pathname = new URL(item.url).pathname;
        const dateStr = contentLastmodMap.get(pathname) ?? siteVerifiedDate;
        const lastmod = `${dateStr}T00:00:00.000Z`;

        if (pathname === '/') {
          return { ...item, lastmod, changefreq: ChangeFreqEnum.DAILY, priority: 1.0 };
        }
        if (CORE_HUB_PATHS.has(pathname)) {
          return { ...item, lastmod, changefreq: ChangeFreqEnum.DAILY, priority: 0.9 };
        }
        if (
          pathname.startsWith('/airport/') ||
          pathname.startsWith('/articles/') ||
          pathname.startsWith('/clients/') ||
          pathname.startsWith('/tools/')
        ) {
          return { ...item, lastmod, changefreq: ChangeFreqEnum.WEEKLY, priority: 0.8 };
        }
        if (pathname === '/about/' || pathname === '/privacy/' || pathname === '/sitemap/') {
          return { ...item, lastmod, changefreq: ChangeFreqEnum.MONTHLY, priority: 0.5 };
        }
        return { ...item, lastmod, changefreq: ChangeFreqEnum.WEEKLY, priority: 0.7 };
      },
    }),
    buildLinkCheckIntegration(),
  ],
  markdown: {
    remarkPlugins: [remarkGfm],
    shikiConfig: {
      themes: {
        light: 'github-light',
        dark: 'github-dark',
      },
    },
  },
  vite: {
    plugins: [tailwindcss()],
    build: {
      target: 'esnext',
    },
  },
});
