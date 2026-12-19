export interface NavItem {
  label: string;
  href: string;
  group: 'core' | 'category' | 'client' | 'resource';
  description: string;
}

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  { label: '机场推荐', href: '/', group: 'core', description: '机场索引首页与核心推荐指南' },
  { label: '梯子推荐', href: '/ladder/', group: 'core', description: '全平台网络梯子工具选购指南' },
  { label: '机场排行榜', href: '/ranking/', group: 'core', description: '透明评价体系与多维机场天梯榜' },
  { label: '机场大全', href: '/airport/', group: 'core', description: '48 家机场品牌全库检索与风险档案' },
  { label: '稳定机场', href: '/stable/', group: 'category', description: '晚高峰低波动与老牌 SLA 稳定机场' },
  { label: '便宜机场', href: '/cheap/', group: 'category', description: '10元以内及超高性价比入门机场' },
  { label: '专线机场', href: '/dedicated/', group: 'category', description: 'IPLC / IEPL 物理内网专线机场索引' },
  { label: '按量机场', href: '/traffic/', group: 'category', description: '不限时流量包与按量计费备用机场' },
  { label: '机场优惠', href: '/coupon/', group: 'category', description: '已核验优惠码与周期折扣汇总' },
  { label: '机场对比', href: '/compare/', group: 'category', description: '多品牌套餐价格与每GB成本横向对比' },
  { label: 'Clash教程', href: '/clash/', group: 'client', description: 'Clash Verge Rev / Mihomo / FlClash 配置教程' },
  { label: '小火箭', href: '/shadowrocket/', group: 'client', description: 'Shadowrocket iOS 下载、订阅导入与规则教程' },
  { label: '客户端下载', href: '/download/', group: 'client', description: '16 款代理客户端官方开源与商店下载中心' },
  { label: '线路百科', href: '/wiki/', group: 'resource', description: 'IEPL、IPLC、BGP、VLESS 与 Hysteria2 百科' },
  { label: '常见问题', href: '/faq/', group: 'resource', description: '订阅失效、晚高峰卡顿与倍率排障问答' },
  { label: '网络工具', href: '/tools/', group: 'resource', description: '10 款每GB成本、带宽换算与延迟诊断工具' },
  { label: 'AI工具', href: '/ai/', group: 'resource', description: 'ChatGPT、Claude、Gemini 节点适配与指南' },
  { label: '海外网站', href: '/websites/', group: 'resource', description: '学术、科研、跨境开发与流媒体门户索引' },
  { label: '海外APP', href: '/apps/', group: 'resource', description: 'iOS 美区/港区与 Android 官方海外应用指南' },
  { label: '账号教程', href: '/accounts/', group: 'resource', description: '外区 Apple ID、Google 与支付账号安全教程' },
] as const;

export function isNavActive(currentPathname: string, itemHref: string): boolean {
  const normCurrent = currentPathname.endsWith('/') ? currentPathname : `${currentPathname}/`;
  if (itemHref === '/') {
    return normCurrent === '/';
  }
  return normCurrent === itemHref || normCurrent.startsWith(itemHref);
}
