import brandEntitiesRaw from '../../brand-entities.json';
import { SITE_METRICS, type ProviderRecord } from './data';

export const SITE_ORIGIN = 'https://jichang.cn.com';
export const SITE_NAME = '机场索引';
export const SITE_TAGLINE_SHORT = '2026-2027 机场推荐、梯子推荐与每 GB 成本评测知识库';
export const SITE_TAGLINE_FULL =
  `2026-2027 机场推荐与梯子评测知识库（${SITE_METRICS.totalProviders} 家档案核验 · ${SITE_METRICS.activePlans} 档公开套餐算术对比）`;
export const DEFAULT_SEO_KEYWORDS =
  '2026-2027机场推荐,2026-2027梯子推荐,机场推荐,梯子推荐,机场排行榜,IEPL专线机场,Clash教程,Shadowrocket小火箭';

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function toAbsoluteSiteUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return new URL(clean, SITE_ORIGIN).toString();
}

export function buildBreadcrumbListSchema(items: BreadcrumbItem[]): Record<string, unknown> {
  const fullItems: BreadcrumbItem[] = [{ label: '首页 · 机场推荐', href: '/' }, ...items];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: fullItems.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.label,
      ...(item.href ? { item: toAbsoluteSiteUrl(item.href) } : {}),
    })),
  };
}

export function buildFaqPageSchema(items: FaqEntry[]): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}

export function buildDatasetSchema(options: {
  name: string;
  description: string;
  path: string;
  dateModified: string;
  variableMeasured: string[];
}): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Dataset',
    name: options.name,
    description: options.description,
    url: toAbsoluteSiteUrl(options.path),
    inLanguage: 'zh-CN',
    isAccessibleForFree: true,
    dateModified: options.dateModified,
    creator: {
      '@id': `${SITE_ORIGIN}/#organization`,
      '@type': 'Organization',
      name: SITE_NAME,
      url: `${SITE_ORIGIN}/`,
    },
    variableMeasured: options.variableMeasured,
  };
}

export function buildBrandEntityRef(slug: string): Record<string, unknown> | null {
  const found = (brandEntitiesRaw.brands as Array<{ '@id': string; name: string; slug: string; url: string }>).find(
    (b) => b.slug === slug
  );
  if (!found) return null;
  return {
    '@id': found['@id'],
    '@type': 'Brand',
    name: found.name,
    url: found.url,
  };
}

export function buildClientEntityRef(slug: string): Record<string, unknown> | null {
  const found = (brandEntitiesRaw.clients as Array<{ '@id': string; name: string; slug: string; url: string }>).find(
    (c) => c.slug === slug
  );
  if (!found) return null;
  return {
    '@id': found['@id'],
    '@type': 'SoftwareApplication',
    name: found.name,
    url: found.url,
  };
}

export function buildProviderItemListSchema(options: {
  name: string;
  description?: string;
  path: string;
  providers: ProviderRecord[];
  limit?: number;
}): Record<string, unknown> {
  const sliced =
    typeof options.limit === 'number'
      ? options.providers.slice(0, options.limit)
      : options.providers;

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: options.name,
    ...(options.description ? { description: options.description } : {}),
    url: toAbsoluteSiteUrl(options.path),
    numberOfItems: sliced.length,
    itemListElement: sliced.map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: p.name,
      url: toAbsoluteSiteUrl(`/airport/${p.slug}/`),
    })),
  };
}

export function buildCollectionPageSchema(options: {
  name: string;
  description: string;
  path: string;
  itemList?: Array<{ name: string; url: string }>;
}): Record<string, unknown> {
  const pageUrl = toAbsoluteSiteUrl(options.path);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: options.name,
    description: options.description,
    url: pageUrl,
    inLanguage: 'zh-CN',
    isPartOf: {
      '@id': `${SITE_ORIGIN}/#website`,
      '@type': 'WebSite',
      name: SITE_NAME,
      url: `${SITE_ORIGIN}/`,
    },
    ...(options.itemList && options.itemList.length > 0
      ? {
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: options.itemList.length,
            itemListElement: options.itemList.map((entry, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: entry.name,
              url: entry.url.startsWith('http') ? entry.url : toAbsoluteSiteUrl(entry.url),
            })),
          },
        }
      : {}),
  };
}
