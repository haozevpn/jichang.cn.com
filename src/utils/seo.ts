import { SITE_METRICS, type ProviderRecord } from './data';

export const SITE_ORIGIN = 'https://jichang.cn.com';
export const SITE_NAME = '机场索引';
export const SITE_TAGLINE_SHORT = '2026-2027 稳定好用、便宜性价比专线机场推荐与梯子排行榜';
export const SITE_TAGLINE_FULL =
  `2026-2027 稳定好用、便宜性价比专线机场推荐与梯子排行榜（${SITE_METRICS.totalProviders}家价格对比与三网测速）`;
export const DEFAULT_SEO_KEYWORDS =
  '2027机场推荐,2026-2027机场推荐,2027梯子推荐,2027机场排行榜,2027好用的机场,便宜性价比机场,IEPL专线机场,科学上网梯子,Clash客户端,Shadowrocket小火箭';

export interface FaqEntry {
  question: string;
  answer: string;
}

export function toAbsoluteSiteUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return new URL(clean, SITE_ORIGIN).toString();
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
