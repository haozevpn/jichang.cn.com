import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import ProviderLogo from '../common/ProviderLogo';
import type { PlanRecord } from '../../utils/data';

interface PricingCenterIslandProps {
  plans: PlanRecord[];
  logoMap?: Record<string, string>;
  limit?: number;
}

export default function PricingCenterIsland({ plans, logoMap = {}, limit = 24 }: PricingCenterIslandProps) {
  const [cycle, setCycle] = useState<'all' | 'monthly' | 'yearly' | 'one_time'>('monthly');
  const [search, setSearch] = useState('');

  const activePlans = useMemo(
    () => plans.filter((pl) => pl.riskStatus === 'active' && pl.cycle !== 'trial'),
    [plans]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activePlans
      .filter((pl) => {
        if (cycle !== 'all' && pl.cycle !== cycle) return false;
        if (!q) return true;
        return `${pl.providerName} ${pl.name} ${pl.note}`.toLowerCase().includes(q);
      })
      .slice(0, limit);
  }, [activePlans, cycle, search, limit]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {[
            { id: 'monthly', label: '月付主力套餐' },
            { id: 'yearly', label: '年付特惠小包' },
            { id: 'one_time', label: '按量/不限时包' },
            { id: 'all', label: '全部周期' },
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

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="筛选品牌或套餐名..."
          aria-label="筛选套餐价格表"
          className="w-full sm:w-56 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
        />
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
              <th scope="col">特性备注</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((pl) => (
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
                <td className="font-mono-num font-black text-[var(--accent-primary)]">¥{pl.price}</td>
                <td className="font-mono-num text-xs">
                  {pl.totalYearlyGb ? `${pl.totalYearlyGb}GB/年` : `${pl.trafficGb}GB/月`}
                </td>
                <td className="font-mono-num text-xs font-bold">
                  {pl.costPerGb ? `¥${pl.costPerGb}` : '—'}
                </td>
                <td className="text-xs text-[var(--text-secondary)] max-w-sm">{pl.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
