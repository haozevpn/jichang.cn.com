import React, { useMemo, useState } from 'react';
import { ArrowDownUp, ArrowUpRight, Info } from 'lucide-react';
import ProviderLogo from '../common/ProviderLogo';
import CompareButton from '../providers/CompareButton';
import type { PlanRecord, ProviderRecord, TestEvidenceRecord } from '../../utils/data';

interface RankingTableIslandProps {
  providers: ProviderRecord[];
  plans: PlanRecord[];
  evidenceMap?: Record<string, Pick<TestEvidenceRecord, 'evidenceGrade' | 'evidenceCount' | 'probeStatusLabel'>>;
  limit?: number;
}

// 纯客观算术与架构指标排序（彻底移除商业合作/站点索引序）
type SortKey = 'cost_per_gb' | 'starting_price' | 'max_traffic' | 'line_tier';

const LINE_TIER_WEIGHT: Record<string, number> = {
  dedicated: 1,
  bgp: 2,
  hybrid: 3,
  transit: 4,
  risk: 99,
};

export default function RankingTableIsland({
  providers,
  plans,
  evidenceMap,
  limit,
}: RankingTableIslandProps) {
  const [sortKey, setSortKey] = useState<SortKey>('cost_per_gb');
  const [onlyDedicated, setOnlyDedicated] = useState(false);

  const rows = useMemo(() => {
    const active = providers.filter((p) => p.riskStatus === 'active');
    const filtered = onlyDedicated ? active.filter((p) => p.lineCategory === 'dedicated') : active;

    const enriched = filtered.map((p) => {
      const pPlans = plans.filter((pl) => pl.providerSlug === p.slug && pl.cycle !== 'trial');
      const maxTrafficGb = pPlans.length > 0 ? Math.max(...pPlans.map((pl) => pl.trafficGb)) : 0;
      return {
        provider: p,
        maxTrafficGb,
        planCount: pPlans.length,
        evidence: evidenceMap?.[p.slug],
      };
    });

    enriched.sort((a, b) => {
      if (sortKey === 'cost_per_gb') {
        const diff = (a.provider.minCostPerGbMonthly ?? 999) - (b.provider.minCostPerGbMonthly ?? 999);
        if (diff !== 0) return diff;
        return (a.provider.startingMonthlyPrice ?? 999) - (b.provider.startingMonthlyPrice ?? 999);
      }
      if (sortKey === 'starting_price') {
        const diff = (a.provider.startingMonthlyPrice ?? 999) - (b.provider.startingMonthlyPrice ?? 999);
        if (diff !== 0) return diff;
        return (a.provider.minCostPerGbMonthly ?? 999) - (b.provider.minCostPerGbMonthly ?? 999);
      }
      if (sortKey === 'max_traffic') {
        const diff = b.maxTrafficGb - a.maxTrafficGb;
        if (diff !== 0) return diff;
        return (a.provider.minCostPerGbMonthly ?? 999) - (b.provider.minCostPerGbMonthly ?? 999);
      }
      const wDiff = (LINE_TIER_WEIGHT[a.provider.lineCategory] ?? 50) - (LINE_TIER_WEIGHT[b.provider.lineCategory] ?? 50);
      if (wDiff !== 0) return wDiff;
      return (a.provider.minCostPerGbMonthly ?? 999) - (b.provider.minCostPerGbMonthly ?? 999);
    });

    return typeof limit === 'number' ? enriched.slice(0, limit) : enriched;
  }, [providers, plans, evidenceMap, sortKey, onlyDedicated, limit]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-[var(--text-muted)]">
            <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
            纯客观指标排序：
          </span>
          {[
            { key: 'cost_per_gb', label: '月付每 GB 算术成本' },
            { key: 'starting_price', label: '折合最低月入门价' },
            { key: 'max_traffic', label: '单包最大月流量' },
            { key: 'line_tier', label: '传输架构等级优先' },
          ].map((btn) => (
            <button
              key={btn.key}
              type="button"
              onClick={() => setSortKey(btn.key as SortKey)}
              className={`rounded-lg border px-2.5 py-1 font-semibold transition-colors cursor-pointer ${
                sortKey === btn.key
                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-primary-text)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] cursor-pointer">
          <input
            type="checkbox"
            checked={onlyDedicated}
            onChange={(e) => setOnlyDedicated(e.target.checked)}
            className="h-4 w-4 cursor-pointer"
          />
          <span>仅筛选 IEPL/IPLC 物理专线（当前 {rows.length} 家）</span>
        </label>
      </div>

      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-4 py-2.5 text-xs text-[var(--text-secondary)] flex items-center gap-2">
        <Info className="h-4 w-4 text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
        <span>
          <strong>商业排序已彻底分离：</strong>本表仅按已核验公开套餐算术单价、入门门槛、流量配额与传输架构计算位次，<strong>不包含任何商业合作/推广置顶排序</strong>。未接入多省长期探针前，绝不虚构所谓“9.9 综合评分”。
        </span>
      </div>

      <div className="data-table-wrap" tabIndex={0} role="region" aria-label="机场透明指标排行榜数据表">
        <table className="data-table">
          <thead>
            <tr>
              <th scope="col">客观位次</th>
              <th scope="col">品牌名称</th>
              <th scope="col">传输架构</th>
              <th scope="col">折合月价起</th>
              <th scope="col">月付最低单价</th>
              <th scope="col">最大月配额</th>
              <th scope="col">倍率/并发</th>
              <th scope="col">测试证据状态</th>
              <th scope="col">操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ provider, maxTrafficGb, evidence }, idx) => (
              <tr key={provider.slug}>
                <td className="font-mono-num font-black text-[var(--text-muted)]">
                  第 {idx + 1} 名
                </td>
                <th scope="row">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/airport/${provider.slug}/`}
                      className="inline-flex items-center gap-2 font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-primary)] no-underline"
                    >
                      <ProviderLogo
                        slug={provider.slug}
                        name={provider.name}
                        logo={provider.logo}
                        size="sm"
                        isFlagship={provider.isFlagship}
                        decorative={true}
                      />
                      <span>{provider.name}</span>
                    </a>
                    {provider.couponCode && (
                      <span className="rounded bg-[var(--accent-highlight)] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[var(--accent-highlight-text)]">
                        {provider.couponCode}
                      </span>
                    )}
                    {provider.isSponsored && (
                      <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                        含推广
                      </span>
                    )}
                  </div>
                </th>
                <td className="text-xs font-semibold">{provider.lineType}</td>
                <td className="font-mono-num font-bold text-[var(--accent-primary)]">
                  {provider.startingMonthlyPrice ? `¥${provider.startingMonthlyPrice}/月` : '—'}
                </td>
                <td className="font-mono-num font-bold">
                  {provider.minCostPerGbMonthly ? `¥${provider.minCostPerGbMonthly}/GB` : '—'}
                </td>
                <td className="font-mono-num text-xs">{maxTrafficGb} GB</td>
                <td className="text-xs">
                  <div>{provider.multiplier}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{provider.deviceLimit}</div>
                </td>
                <td className="text-xs">
                  {evidence?.evidenceGrade === 'screenshot_reference' ? (
                    <a
                      href={`/airport/${provider.slug}/#speedtests`}
                      className="font-semibold text-[var(--accent-primary)] hover:underline no-underline"
                    >
                      {evidence.evidenceCount} 组测速图参考 →
                    </a>
                  ) : (
                    <span className="text-[var(--text-muted)]">仅公开参数核验</span>
                  )}
                </td>
                <td>
                  <div className="flex items-center gap-1.5">
                    <CompareButton slug={provider.slug} name={provider.name} compact />
                    <a
                      href={`/airport/${provider.slug}/`}
                      className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] no-underline"
                    >
                      档案 <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
