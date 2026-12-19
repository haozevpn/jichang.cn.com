import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import ProviderLogo from '../common/ProviderLogo';
import type { PlanRecord } from '../../utils/data';

interface PricingCenterIslandProps {
  plans: PlanRecord[];
  logoMap?: Record<string, string>;
  limit?: number;
}

export default function PricingCenterIsland({ plans, logoMap = {}, limit }: PricingCenterIslandProps) {
  const [cycle, setCycle] = useState<'all' | 'monthly' | 'yearly' | 'one_time'>('monthly');
  const [sortBy, setSortBy] = useState<'default' | 'cost_asc' | 'price_asc'>('default');
  const [search, setSearch] = useState('');

  const activePlans = useMemo(
    () => plans.filter((pl) => pl.riskStatus === 'active' && pl.cycle !== 'trial'),
    [plans]
  );

  const cycleCounts = useMemo(() => {
    const counts = { all: activePlans.length, monthly: 0, yearly: 0, one_time: 0 };
    for (const pl of activePlans) {
      if (pl.cycle === 'monthly') counts.monthly += 1;
      else if (pl.cycle === 'yearly') counts.yearly += 1;
      else if (pl.cycle === 'one_time') counts.one_time += 1;
    }
    return counts;
  }, [activePlans]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = activePlans.filter((pl) => {
      if (cycle !== 'all' && pl.cycle !== cycle) return false;
      if (!q) return true;
      return `${pl.providerName} ${pl.name} ${pl.deviceLimit} ${pl.note}`.toLowerCase().includes(q);
    });

    if (sortBy === 'cost_asc') {
      list.sort((a, b) => (a.costPerGb ?? 999) - (b.costPerGb ?? 999));
    } else if (sortBy === 'price_asc') {
      list.sort((a, b) => (a.monthlyEquiv ?? a.price) - (b.monthlyEquiv ?? b.price));
    }
    return list;
  }, [activePlans, cycle, sortBy, search]);

  const displayed = typeof limit === 'number' ? filtered.slice(0, limit) : filtered;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {[
            { id: 'monthly', label: `月付主力 (${cycleCounts.monthly})` },
            { id: 'yearly', label: `年付特惠 (${cycleCounts.yearly})` },
            { id: 'one_time', label: `不限时包 (${cycleCounts.one_time})` },
            { id: 'all', label: `全部 (${cycleCounts.all})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setCycle(t.id as typeof cycle)}
              className={`rounded-lg border px-3 py-1.5 font-bold cursor-pointer transition-colors ${
                cycle === t.id
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-highlight)] text-[var(--accent-highlight-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="排序方式"
            className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)]"
          >
            <option value="default">按收录索引排序</option>
            <option value="cost_asc">每 GB 单价从低到高</option>
            <option value="price_asc">月折合价从低到高</option>
          </select>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="筛选品牌或套餐名..."
            aria-label="筛选套餐价格表"
            className="flex-1 sm:w-52 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)] px-1">
        <span>
          当前条件匹配 <strong className="font-mono-num text-[var(--text-primary)]">{filtered.length}</strong> 档套餐
          {typeof limit === 'number' && filtered.length > displayed.length
            ? `（概览展示前 ${displayed.length} 档）`
            : ''}
        </span>
        {typeof limit === 'number' && filtered.length > displayed.length && (
          <a href="/compare/" className="font-bold text-[var(--accent-primary)] hover:underline">
            在对比中心展开全部 {activePlans.length} 档在营套餐 →
          </a>
        )}
      </div>

      <div className="data-table-wrap" tabIndex={0} role="region" aria-label="全站主流机场套餐价格数据中心">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">机场品牌</th>
              <th scope="col">套餐名称</th>
              <th scope="col">计费周期</th>
              <th scope="col">公开价格</th>
              <th scope="col">流量配额</th>
              <th scope="col">每 GB 成本</th>
              <th scope="col">并发/特性备注</th>
            </tr>
          </thead>
          <tbody>
            {displayed.map((pl) => (
              <tr key={pl.id}>
                <th scope="row">
                  <a
                    href={`/airport/${pl.providerSlug}/`}
                    className="inline-flex items-center gap-2 font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-primary)] no-underline"
                  >
                    <ProviderLogo
                      slug={pl.providerSlug}
                      name={pl.providerName}
                      logo={logoMap[pl.providerSlug]}
                      size="xs"
                      decorative={true}
                    />
                    <span>{pl.providerName}</span>
                    <ArrowUpRight className="h-3 w-3 opacity-60" aria-hidden="true" />
                  </a>
                </th>
                <td className="font-semibold">{pl.name}</td>
                <td>
                  <span className="rounded bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-xs font-semibold">
                    {pl.cycle === 'monthly' ? '月付' : pl.cycle === 'yearly' ? '年付' : '不限时'}
                  </span>
                </td>
                <td className="font-mono-num font-black text-[var(--accent-primary)]">
                  ¥{pl.price}
                  {pl.cycle === 'yearly' && pl.monthlyEquiv && (
                    <span className="block text-[10px] font-normal text-[var(--text-muted)]">合 ¥{pl.monthlyEquiv}/月</span>
                  )}
                </td>
                <td className="font-mono-num text-xs">
                  {pl.totalYearlyGb ? `${pl.totalYearlyGb}GB/年` : `${pl.trafficGb}GB/月`}
                </td>
                <td className="font-mono-num text-xs font-bold">
                  {pl.costPerGb ? `¥${pl.costPerGb}` : '—'}
                </td>
                <td className="text-xs text-[var(--text-secondary)] max-w-sm">
                  <span className="font-semibold text-[var(--text-primary)]">{pl.deviceLimit}</span> · {pl.note}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
