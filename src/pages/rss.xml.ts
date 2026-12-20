import type { APIRoute } from 'astro';
import { allArticleTasks, allOperationalStatuses } from '../utils/data';
import { getClusterMeta, mapArticleToSixCluster } from '../utils/clusters';

const SITE_ORIGIN = 'https://jichang.cn.com';

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toRfc2822(dateStr: string): string {
  const safe = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T00:00:00Z` : dateStr;
  const d = new Date(safe);
  return Number.isNaN(d.getTime()) ? new Date('2026-12-19T00:00:00Z').toUTCString() : d.toUTCString();
}

export const GET: APIRoute = () => {
  const latestArticles = [...allArticleTasks]
    .sort((a, b) => (b.updatedAt || b.publishedAt).localeCompare(a.updatedAt || a.publishedAt))
    .slice(0, 30);

  const incidentItems = allOperationalStatuses
    .filter((s) => s.status === 'confirmed_defunct' || s.status === 'high_risk_warning')
    .map((s) => ({
      title: `【运营风险预警】${s.providerName}（${s.status === 'confirmed_defunct' ? '已确认跑路' : '同主体高危预警'}）`,
      link: `${SITE_ORIGIN}/airport/${s.providerSlug}/`,
      guid: `${SITE_ORIGIN}/airport/${s.providerSlug}/#status-${s.lastStatusChangeAt}`,
      pubDate: toRfc2822(s.lastStatusChangeAt),
      category: '风险预警',
      description: `${s.evidenceSummary} 建议措施：${s.recommendedAction}`,
    }));

  const articleItems = latestArticles.map((art) => {
    const clusterMeta = getClusterMeta(mapArticleToSixCluster(art.id, art.cluster));
    const absUrl = `${SITE_ORIGIN}${art.canonicalUrl}`;
    return {
      title: art.title,
      link: absUrl,
      guid: absUrl,
      pubDate: toRfc2822(art.updatedAt || art.publishedAt),
      category: clusterMeta.name,
      description: `主关键词：${art.primaryKeyword}｜所属集群：${clusterMeta.name}｜搜索意图：${art.searchIntent}｜数据来源：${art.sources.join('、')}`,
    };
  });

  const allItems = [...incidentItems, ...articleItems];
  const lastBuildDate = toRfc2822(
    latestArticles[0]?.updatedAt || latestArticles[0]?.publishedAt || '2026-12-19'
  );

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>机场索引 - 中文机场技术知识库与客观评测订阅</title>
    <link>${SITE_ORIGIN}/</link>
    <description>持续更新 48 家机场品牌档案、公开套餐每 GB 算术成本、运营状态与跑路预警、客户端兼容性矩阵及排障教程。</description>
    <language>zh-CN</language>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <atom:link href="${SITE_ORIGIN}/rss.xml" rel="self" type="application/rss+xml" />
${allItems
  .map(
    (item) => `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.link)}</link>
      <guid isPermaLink="true">${escapeXml(item.guid)}</guid>
      <pubDate>${item.pubDate}</pubDate>
      <category>${escapeXml(item.category)}</category>
      <description>${escapeXml(item.description)}</description>
    </item>`
  )
  .join('\n')}
  </channel>
</rss>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
    },
  });
};
