export type ContentClusterId =
  | 'commercial-recommendations'
  | 'brand-reviews'
  | 'segmented-needs'
  | 'client-compatibility'
  | 'technical-tutorials'
  | 'troubleshooting';

export interface ContentClusterMeta {
  id: ContentClusterId;
  name: string;
  shortName: string;
  description: string;
  pillarHref: string;
  pillarLabel: string;
  badgeText: string;
  featuredLinks: Array<{ label: string; href: string }>;
}

export const CONTENT_CLUSTERS: readonly ContentClusterMeta[] = [
  {
    id: 'commercial-recommendations',
    name: '商业推荐',
    shortName: '商业推荐',
    description: '汇总主力推荐清单、透明客观排行榜、推广合作披露与核验优惠码，商业展位与客观数学排名严格分离。',
    pillarHref: '/ranking/',
    pillarLabel: '客观排行榜',
    badgeText: '披露透明 · 排序独立',
    featuredLinks: [
      { label: '机场客观排行榜', href: '/ranking/' },
      { label: '多品牌横向对比器', href: '/compare/' },
      { label: '核验优惠码中心', href: '/coupon/' },
      { label: '全平台梯子推荐', href: '/ladder/' },
    ],
  },
  {
    id: 'brand-reviews',
    name: '品牌测评',
    shortName: '品牌测评',
    description: '48 家品牌档案、公开套餐算术成本、运营状态核验、跑路高危隔离预警与深度横向对比。',
    pillarHref: '/airport/',
    pillarLabel: '机场大全',
    badgeText: '48 家品牌 · 风险隔离',
    featuredLinks: [
      { label: '48 家机场档案大全', href: '/airport/' },
      { label: '极连云深度评测', href: '/airport/jilianyun/' },
      { label: '奈云/隐云风险档案', href: '/airport/#risk-archive' },
      { label: '30 篇评测与对比长文', href: '/articles/#cluster-brand-reviews' },
    ],
  },
  {
    id: 'segmented-needs',
    name: '细分选购需求',
    shortName: '细分需求',
    description: '面向稳定主力、低预算入门、IEPL/IPLC 物理专线、按量不限时备用、大流量及 AI 工具防风控的选型通道。',
    pillarHref: '/stable/',
    pillarLabel: '细分专题',
    badgeText: '按预算与场景分流',
    featuredLinks: [
      { label: '稳定机场专题', href: '/stable/' },
      { label: '便宜入门机场', href: '/cheap/' },
      { label: 'IEPL/IPLC 专线', href: '/dedicated/' },
      { label: '按量不限时备用包', href: '/traffic/' },
      { label: 'AI 工具节点指南', href: '/ai/' },
    ],
  },
  {
    id: 'client-compatibility',
    name: '客户端兼容性',
    shortName: '客户端兼容',
    description: '16 款官方开源/正版商店客户端的协议支持矩阵、维护活跃度核验、安全校验与替代迁移建议。',
    pillarHref: '/download/',
    pillarLabel: '客户端下载',
    badgeText: '16 款正版 · 协议矩阵',
    featuredLinks: [
      { label: '客户端协议兼容矩阵', href: '/download/#compatibility-matrix' },
      { label: 'Clash Verge Rev', href: '/clients/clash-verge-rev/' },
      { label: 'Shadowrocket 小火箭', href: '/clients/shadowrocket/' },
      { label: 'FlClash / v2rayNG', href: '/clients/flclash/' },
    ],
  },
  {
    id: 'technical-tutorials',
    name: '技术教程',
    shortName: '技术教程',
    description: '涵盖 Clash/Mihomo 与小火箭配置教学、IEPL/IPLC/BGP/VLESS/Hysteria2 协议百科、账号安全与工具计算器。',
    pillarHref: '/wiki/',
    pillarLabel: '线路百科',
    badgeText: '协议原理 · 配置实战',
    featuredLinks: [
      { label: '线路与协议百科', href: '/wiki/' },
      { label: 'Clash / Mihomo 教程', href: '/clash/' },
      { label: '小火箭 iOS 指南', href: '/shadowrocket/' },
      { label: '10 款在线成本工具', href: '/tools/' },
      { label: '外区账号与 2FA 教程', href: '/accounts/' },
    ],
  },
  {
    id: 'troubleshooting',
    name: '故障排查',
    shortName: '故障排查',
    description: '针对节点全红 Timeout、订阅失败 403/404、晚高峰卡顿、DNS/WebRTC 泄露及跑路应急止损的 1-2-3 排查手册。',
    pillarHref: '/faq/',
    pillarLabel: '常见问题',
    badgeText: '25 篇排障直答',
    featuredLinks: [
      { label: '故障排查 FAQ 中心', href: '/faq/' },
      { label: '节点全红超时排查', href: '/articles/faq-01/' },
      { label: '订阅更新失败修复', href: '/articles/faq-02/' },
      { label: '晚高峰卡顿原因解析', href: '/articles/faq-03/' },
      { label: '跑路前兆鉴别清单', href: '/articles/faq-11/' },
    ],
  },
] as const;

const CLUSTER_BY_ID = new Map<ContentClusterId, ContentClusterMeta>(
  CONTENT_CLUSTERS.map((c) => [c.id, c])
);

export function getClusterMeta(id: ContentClusterId): ContentClusterMeta {
  return CLUSTER_BY_ID.get(id)!;
}

const SEGMENTED_REC_IDS = new Set([
  'rec-01', 'rec-02', 'rec-03', 'rec-04', 'rec-05', 'rec-06', 'rec-07',
  'rec-09', 'rec-10', 'rec-11', 'rec-12', 'rec-13', 'rec-14', 'rec-15',
  'rec-16', 'rec-17', 'rec-18', 'rec-19', 'rec-20', 'rec-21', 'rec-22',
  'rec-23', 'rec-24', 'rec-26', 'rec-27', 'rec-28',
]);

const TROUBLESHOOTING_DL_IDS = new Set(['dl-01', 'dl-02', 'dl-06', 'dl-09']);
const COMPATIBILITY_CLI_IDS = new Set([
  'cli-04', 'cli-08', 'cli-18', 'cli-20', 'cli-21', 'cli-22', 'cli-23', 'cli-30',
]);

export function mapArticleToSixCluster(articleId: string, legacyCluster: string): ContentClusterId {
  if (legacyCluster === 'faq') return 'troubleshooting';
  if (legacyCluster === 'wiki') return 'technical-tutorials';
  if (legacyCluster === 'reviews') return 'brand-reviews';
  if (legacyCluster === 'recommendations') {
    if (SEGMENTED_REC_IDS.has(articleId)) return 'segmented-needs';
    return 'commercial-recommendations';
  }
  if (legacyCluster === 'clients') {
    if (COMPATIBILITY_CLI_IDS.has(articleId)) return 'client-compatibility';
    return 'technical-tutorials';
  }
  if (legacyCluster === 'digital-life') {
    if (TROUBLESHOOTING_DL_IDS.has(articleId)) return 'troubleshooting';
    return 'technical-tutorials';
  }
  return 'technical-tutorials';
}

export function mapStaticPageToSixCluster(pathname: string): ContentClusterId {
  switch (pathname) {
    case '/':
    case '/ranking/':
    case '/compare/':
    case '/coupon/':
    case '/ladder/':
      return 'commercial-recommendations';
    case '/airport/':
    case '/articles/':
    case '/about/':
    case '/privacy/':
    case '/sitemap/':
      return 'brand-reviews';
    case '/stable/':
    case '/cheap/':
    case '/dedicated/':
    case '/traffic/':
    case '/ai/':
      return 'segmented-needs';
    case '/download/':
      return 'client-compatibility';
    case '/faq/':
      return 'troubleshooting';
    case '/clash/':
    case '/shadowrocket/':
    case '/wiki/':
    case '/tools/':
    case '/websites/':
    case '/apps/':
    case '/accounts/':
    default:
      return 'technical-tutorials';
  }
}
