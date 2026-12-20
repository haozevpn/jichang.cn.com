import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Search } from 'lucide-react';
import ProviderLogo from '../common/ProviderLogo';
import CompareButton from './CompareButton';
import type { ProviderRecord } from '../../utils/data';

interface ProvidersDirectoryIslandProps {
  providers: ProviderRecord[];
  initialFilter?: 'all' | 'dedicated' | 'cheap' | 'unlimited' | 'coupon' | 'risk';
  showRiskByDefault?: boolean;
}

export default function ProvidersDirectoryIsland({
  providers,
  initialFilter = 'all',
  showRiskByDefault = true,
}: ProvidersDirectoryIslandProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialFilter);
  const [sortBy, setSortBy] = useState<'order' | 'price_asc' | 'cost_per_gb'>('order');

  useEffect(() => {
    const qParam = new URLSearchParams(window.location.search).get('q');
    if (qParam) {
      setQuery(qParam);
    }
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = providers.filter((p) => {
      if (!showRiskByDefault && p.riskStatus !== 'active' && category !== 'risk') {
        return false;
      }
      if (category === 'dedicated' && p.lineCategory !== 'dedicated') return false;
      if (category === 'cheap' && (!p.hasCheapPlan || p.riskStatus !== 'active')) return false;
      if (category === 'unlimited' && (!p.hasUnlimitedTimePlan || p.riskStatus !== 'active')) return false;
      if (category === 'coupon' && (!p.couponCode && !p.couponNote.includes('阶梯'))) return false;
      if (category === 'risk' && p.riskStatus === 'active') return false;

      if (!q) return true;
      const hay = `${p.name} ${p.englishName} ${p.lineType} ${p.protocols.join(' ')} ${p.couponCode || ''} ${p.tagline}`.toLowerCase();
      return hay.includes(q);
    });

    const sorted = [...list];
    if (sortBy === 'price_asc') {
      sorted.sort((a, b) => (a.startingMonthlyPrice ?? 9999) - (b.startingMonthlyPrice ?? 9999));
    } else if (sortBy === 'cost_per_gb') {
      sorted.sort((a, b) => (a.minCostPerGbMonthly ?? 9999) - (b.minCostPerGbMonthly ?? 9999));
    } else {
      sorted.sort((a, b) => a.displayOrder - b.displayOrder);
    }
    return sorted;
  }, [providers, query, category, sortBy, showRiskByDefault]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            <label htmlFor="directory-search-input" className="visually-hidden">
              按名称、协议、线路或优惠码过滤机场品牌
            </label>
            <input
              id="directory-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="输入品牌名、协议 (Trojan/VLESS/Hysteria2)、线路类型或优惠码..."
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] py-2.5 pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="directory-sort-select" className="text-xs font-bold text-[var(--text-muted)] whitespace-nowrap">
              排序方式：
            </label>
            <select
              id="directory-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
            >
              <option value="order">档案收录序（前 8 位含商业合作展位）</option>
              <option value="cost_per_gb">客观：月付每 GB 算术成本（从低到高）</option>
              <option value="price_asc">客观：折合最低月价（从低到高）</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { id: 'all', label: `全部收录 (${providers.length})` },
            { id: 'dedicated', label: 'IEPL/IPLC 专线' },
            { id: 'cheap', label: '便宜入门 (≤¥15)' },
            { id: 'unlimited', label: '支持不限时流量包' },
            { id: 'coupon', label: '有优惠码/阶梯折扣' },
            { id: 'risk', label: '⚠️ 跑路与高危避雷归档' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id as typeof category)}
              className={`rounded-lg border px-3 py-1.5 font-semibold transition-colors cursor-pointer ${
                category === tab.id
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-highlight)] text-[var(--accent-highlight-text)] font-bold'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 横向索引条目列表 */}
      <div className="space-y-2.5">
        {filtered.map((p) => {
          const isRisk = p.riskStatus !== 'active';
          return (
            <article
              key={p.slug}
              className={`rounded-xl border p-4 transition-colors ${
                isRisk
                  ? 'border-[var(--status-danger)] bg-[var(--status-danger-bg)]'
                  : p.isFlagship
                    ? 'border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-[var(--shadow-sm)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent-primary)]'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 flex-1 min-w-0">
                  <a href={`/airport/${p.slug}/`} className="shrink-0 mt-0.5" tabIndex={-1} aria-hidden="true">
                    <ProviderLogo
                      slug={p.slug}
                      name={p.name}
                      logo={p.logo}
                      size="lg"
                      isRisk={isRisk}
                      isFlagship={p.isFlagship}
                      decorative={true}
                    />
                  </a>
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`/airport/${p.slug}/`}
                        className="text-base font-black text-[var(--text-primary)] hover:text-[var(--accent-primary)] no-underline"
                      >
                        {p.name}
                      </a>
                    {p.isFlagship && <span className="badge-lime">核心合作专题</span>}
                    {!p.isFlagship && p.isFeatured && !isRisk && <span className="badge-emerald">重点评测</span>}
                    {p.riskStatus === 'defunct' && (
                      <span className="badge-danger">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        已跑路 · 切勿购买
                      </span>
                    )}
                    {p.riskStatus === 'high_risk' && (
                      <span className="badge-warning">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        高危预警 · 同跑路主体
                      </span>
                    )}
                    {p.couponCode && !isRisk && (
                      <span className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono-num text-[11px] font-bold text-[var(--accent-primary)]">
                        码: {p.couponCode}
                      </span>
                    )}
                    {p.isSponsored && !isRisk && (
                      <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                        含推广链接
                      </span>
                    )}
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {isRisk ? p.riskWarning || p.summary : p.tagline}
                  </p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-muted)]">
                    <span>线路：{p.lineType}</span>
                    <span>协议：{p.protocols.join(' / ')}</span>
                    <span>倍率：{p.multiplier}</span>
                    <span>设备：{p.deviceLimit}</span>
                  </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-[var(--border-subtle)]">
                  {!isRisk && (
                    <div className="text-left lg:text-right mr-2">
                      <div className="font-mono-num text-base font-black text-[var(--accent-primary)]">
                        {p.startingMonthlyPrice ? `¥${p.startingMonthlyPrice}/月起` : '查看套餐'}
                      </div>
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                        {p.minCostPerGbMonthly ? `低至 ¥${p.minCostPerGbMonthly}/GB` : '含年付/按量'}
                      </div>
                    </div>
                  )}

                  {!isRisk && <CompareButton slug={p.slug} name={p.name} compact />}

                  <a
                    href={`/airport/${p.slug}/`}
                    className="btn-outline px-3 py-1.5 text-xs min-h-[36px] no-underline"
                  >
                    {isRisk ? '查看预警详情' : '深度评测'}
                  </a>

                  {!isRisk && (
                    <a
                      href={p.registerUrl}
                      target="_blank"
                      rel="sponsored noopener noreferrer"
                      className="btn-primary px-3 py-1.5 text-xs min-h-[36px] no-underline"
                    >
                      官网直达 <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
