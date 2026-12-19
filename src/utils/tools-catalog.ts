import { SITE_METRICS } from './data';

export interface ToolMeta {
  slug: string;
  name: string;
  shortName: string;
  description: string;
  formulaSummary: string;
  limitationNote?: string;
  keywords: string[];
  relatedArticles: string[];
}

export const TOOLS_CATALOG: readonly ToolMeta[] = [
  {
    slug: 'selector',
    name: '机场智能选购器',
    shortName: '智能选购',
    description: `基于预算上限（低至 ¥${Math.floor(SITE_METRICS.lowestMonthlyPackagePrice)}）、月流量需求、付费周期、线路架构、设备数与客户端兼容，从 ${SITE_METRICS.activeProviders} 家正常在营机场与 ${SITE_METRICS.activePlans} 档有效套餐中精准筛选。`,
    formulaSummary: '多条件硬过滤 + 有效月折合成本与每 GB 单价升序匹配',
    keywords: ['智能选购', '机场筛选', '按预算选机场', '不限设备'],
    relatedArticles: ['rec-01', 'rec-05', 'rec-08'],
  },
  {
    slug: 'comparator',
    name: '机场套餐横向对比器',
    shortName: '套餐对比',
    description: '任选多款主力机场品牌及对应月付/年付/不限时套餐，并排比对每 GB 成本、倍率、设备并发数、协议与优惠码。',
    formulaSummary: '并排属性对齐与每 GB 算术成本差额对比',
    keywords: ['横向对比', '机场套餐对比', '每GB单价对比'],
    relatedArticles: ['rev-29', 'rev-30', 'rec-05'],
  },
  {
    slug: 'cost-per-gb',
    name: '机场每 GB 成本计算器',
    shortName: '每GB成本',
    description: '纳入套餐实付金额、标称月流量、节点平均倍率与优惠折扣率，算清“真实有效 1GB”究竟花费多少钱。',
    formulaSummary: '有效每GB单价 = (套餐原价 × 折扣系数) ÷ (标称流量GB ÷ 平均扣费倍率)',
    keywords: ['每GB成本', '流量倍率换算', '性价比核算'],
    relatedArticles: ['rec-05', 'wiki-13', 'rev-28'],
  },
  {
    slug: 'traffic-calculator',
    name: '月度流量消耗计算器',
    shortName: '月流量估算',
    description: '按每日网页搜索、AI 对话开发、1080P/4K 流媒体时长及大文件同步习惯，精确估算每月所需机场流量配额。',
    formulaSummary: '月需求总流量 = Σ(单项日均耗时或次数 × 单小时/次参考吞吐 × 30天) × 倍率系数',
    keywords: ['100G够用吗', '流量估算', '4K耗流计算'],
    relatedArticles: ['faq-08', 'faq-07', 'dl-13'],
  },
  {
    slug: 'coupon-calculator',
    name: '优惠码折扣计算器',
    shortName: '优惠计算',
    description: '输入官方核验优惠码（如闪电鼠 sd88、大佬云 dly88、云界线 yjx888 7折及极连云 JLY888 8折）或周期折扣，实时核算立省金额与折后每 GB 单价。',
    formulaSummary: '折后实付 = 标价 × 优惠系数；立省金额 = 标价 - 折后实付',
    keywords: ['优惠码计算', 'JLY888', '机场折扣'],
    relatedArticles: ['rev-28', 'rev-01', 'rev-02'],
  },
  {
    slug: 'annual-cost',
    name: '年度订阅成本计算器',
    shortName: '年度预算',
    description: '横向核算月付续费、季付/年付阶梯折价、以及“主力月付+备用不限时包”组合方案的一年真实总支出与跑路风险敞口。',
    formulaSummary: '年总支出 = (主力周期单价 × 年周期次数) + 备用一次性包摊销 + 预计重置成本',
    keywords: ['年付还是月付', '年度网络预算', '备用组合'],
    relatedArticles: ['faq-13', 'rec-26', 'rec-29'],
  },
  {
    slug: 'transfer-time',
    name: '文件传输时间计算器',
    shortName: '传输耗时',
    description: '已知文件体积（GB/MB）与代理节点实测有效吞吐（Mbps 或 MB/s），计算拉取镜像、下载视频或云盘同步所需精确时间。',
    formulaSummary: '预计耗时(秒) = (文件大小GB × 8192 Mb) ÷ 有效传输速率(Mbps)',
    keywords: ['下载时间', '吞吐计算', '4K缓冲预估'],
    relatedArticles: ['wiki-17', 'wiki-18', 'dl-09'],
  },
  {
    slug: 'bandwidth-converter',
    name: '网络带宽换算工具',
    shortName: '带宽换算',
    description: '在 bps、Kbps、Mbps、Gbps 与物理下载速度 KB/s、MB/s 之间即时双向换算，消除“百兆宽带=100MB/s”的常见误区。',
    formulaSummary: '1 Byte = 8 bits；100 Mbps ≈ 12.5 MB/s（理论峰值）',
    keywords: ['Mbps换算MB/s', '2.5Gbps是多少', '带宽换算'],
    relatedArticles: ['wiki-18', 'dl-09'],
  },
  {
    slug: 'latency-logger',
    name: '网络延迟记录工具',
    shortName: '延迟记录',
    description: '在本地浏览器持久化记录不同时间段、不同运营商下的真实代理延迟与 4K 缓冲实测笔记（支持 CSV 导出，绝不捏造远端测速）。',
    formulaSummary: '基于用户本地输入与可选浏览器端 HTTP RTT 采样计算均值、P95 与波动极差',
    limitationNote: '纯静态网页无法替代本地 Clash/Mihomo 代理通道直测跨境节点，所有跨省三网测速记录由用户实测后录入保存于本地 localStorage。',
    keywords: ['晚高峰延迟记录', '测速日志', '三网波动对比'],
    relatedArticles: ['wiki-16', 'wiki-18', 'faq-03'],
  },
  {
    slug: 'ip-dns-checker',
    name: 'IP 及 DNS 基础信息检查工具',
    shortName: 'IP与DNS检测',
    description: '检测当前浏览器直接访问可见的网络协议栈、浏览器时区/语言特征与可选的用户授权第三方公共 IP 回显检查，辅助排查代理是否真正生效。',
    formulaSummary: '本地浏览器环境特征检测 + 用户主动触发的公共只读 IP 查询接口',
    limitationNote: '静态网页默认不会在未经许可下后台外连探测，点击检测按钮时才会请求标准公共只读出口接口。若检测失败将明确提示网络阻断或 CORS 限制，绝不伪造返回值。',
    keywords: ['IP检测', 'DNS泄露', '代理是否生效'],
    relatedArticles: ['faq-19', 'cli-28', 'wiki-14'],
  },
] as const;
