import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, Info, Layers } from 'lucide-react';
import ProviderLogo from '../common/ProviderLogo';
import type { PlanRecord, ProviderRecord } from '../../utils/data';

interface PlanComparatorIslandProps {
  providers: ProviderRecord[];
  plans: PlanRecord[];
}

export default function PlanComparatorIsland({ providers, plans }: PlanComparatorIslandProps) {
  const activeProviders = useMemo(() => providers.filter((p) => p.riskStatus === 'active'), [providers]);
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([
    'jilianyun',
    'guangnianti',
    'kuaili',
    'kunpengjiasu',
  ]);
  const [cycleTab, setCycleTab] = useState<'all' | 'monthly' | 'yearly' | 'one_time' | 'trial'>('all');

  const presetCombos = [
    {
      label: '低预算入门 (鲲鹏/山海/九云/极连云)',
      slugs: ['kunpengjiasu', 'shanhaijichang', 'jiuyunjichang', 'jilianyun'],
    },
    {
      label: '合作专线主力 (极连云/光年梯/大佬云/速界)',
      slugs: ['jilianyun', 'guangnianti', 'dalaoyun', 'sujie'],
    },
    {
      label: '7折高性价比 (闪电鼠/神行/环球梯/榴莲云)',
      slugs: ['shandianshu', 'shenxingjiasu', 'huanqiuti', 'liulianyun'],
    },
    {
      label: '售后容错与试用 (边界云/灯塔/大哥云/瞬云)',
      slugs: ['bianjieyun', 'dengtajichang', 'dageyun', 'shunyun'],
    },
  ];

  const applyPreset = (slugs: string[]) => {
    const valid = slugs.filter((s) => activeProviders.some((p) => p.slug === s)).slice(0, 4);
    if (valid.length === 0) return;
    setSelectedSlugs(valid);
    try {
      localStorage.setItem('jichang_compare_slugs', JSON.stringify(valid));
    } catch {
      // 忽略
    }
    window.dispatchEvent(new CustomEvent('jichang:compare-updated', { detail: { slugs: valid } }));
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const itemsParam = params.get('items');
    if (itemsParam) {
      const valid = itemsParam
        .split(',')
        .map((s) => s.trim())
        .filter((s) => activeProviders.some((p) => p.slug === s))
        .slice(0, 4);
      if (valid.length > 0) {
        setSelectedSlugs(valid);
        return;
      }
    }
    try {
      const saved = localStorage.getItem('jichang_compare_slugs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSelectedSlugs(parsed.slice(0, 4));
        }
      }
    } catch {
      // 忽略
    }
  }, [activeProviders]);

  const toggleSlug = (slug: string) => {
    setSelectedSlugs((prev) => {
      const next = prev.includes(slug)
        ? prev.filter((s) => s !== slug)
        : prev.length >= 4
          ? [...prev.slice(1), slug]
          : [...prev, slug];
      try {
        localStorage.setItem('jichang_compare_slugs', JSON.stringify(next));
      } catch {
        // 忽略
      }
      window.dispatchEvent(new CustomEvent('jichang:compare-updated', { detail: { slugs: next } }));
      return next;
    });
  };

  const comparedProviders = selectedSlugs
    .map((s) => activeProviders.find((p) => p.slug === s))
    .filter((p): p is ProviderRecord => Boolean(p));

  const filteredPlans = useMemo(() => {
    return plans.filter((pl) => {
      if (!selectedSlugs.includes(pl.providerSlug)) return false;
      if (cycleTab !== 'all' && pl.cycle !== cycleTab) return false;
      return true;
    });
  }, [plans, selectedSlugs, cycleTab]);

  return (
    <div className="space-y-6">
      {/* 品牌勾选器 */}
      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h3 className="text-sm font-extrabold">
              选择参与横向对比的品牌（全库 {activeProviders.length} 家在营可选，最多 4 家，当前已选 {comparedProviders.length} 家）
            </h3>
          </div>
          <span className="text-xs text-[var(--text-muted)]">已自动过滤跑路及高危主体</span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-[var(--border-subtle)] text-xs">
          <span className="font-bold text-[var(--text-muted)]">一键对比组合：</span>
          {presetCombos.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => applyPreset(preset.slugs)}
              className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer transition-colors"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {activeProviders.map((p) => {
            const active = selectedSlugs.includes(p.slug);
            return (
              <button
                key={p.slug}
                type="button"
                onClick={() => toggleSlug(p.slug)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-highlight)] text-[var(--accent-highlight-text)] font-bold'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]'
                }`}
              >
                {active && <Check className="h-3 w-3" aria-hidden="true" />}
                <span>{p.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 核心参数横向对比矩阵 */}
      {comparedProviders.length > 0 && (
        <div className="data-table-wrap" tabIndex={0} role="region" aria-label="选中机场品牌核心参数横向对比表">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">对比维度</th>
                {comparedProviders.map((p) => (
                  <th scope="col" key={p.slug}>
                    <a href={`/airport/${p.slug}/`} className="inline-flex items-center gap-2 font-extrabold text-[var(--accent-primary)] hover:underline no-underline">
                      <ProviderLogo
                        slug={p.slug}
                        name={p.name}
                        logo={p.logo}
                        size="sm"
                        isFlagship={p.isFlagship}
                        decorative={true}
                      />
                      <span>{p.name}</span>
                    </a>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">传输架构</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="font-semibold">{p.lineType}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">折合最低月费</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="font-mono-num font-bold text-[var(--accent-primary)]">
                    {p.startingMonthlyPrice ? `¥${p.startingMonthlyPrice}/月起` : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">最低常规月付套餐</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="font-mono-num">
                    {p.lowestMonthlyPackagePrice ? `¥${p.lowestMonthlyPackagePrice}/月` : '仅年付/按量'}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">月付最低每GB成本</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="font-mono-num font-bold">
                    {p.minCostPerGbMonthly ? `¥${p.minCostPerGbMonthly}/GB` : '—'}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">流量扣费倍率</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="font-mono-num">{p.multiplier}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">并发设备限制</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug}>{p.deviceLimit}</td>
                ))}
              </tr>
              <tr>
                <th scope="row">协议与自研端</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="text-xs">
                    <div>{p.protocols.join(' / ')}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      {p.hasCustomClient ? '提供官方自研一键端' : '通用标准客户端 (Clash/小火箭)'}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">覆盖地区与节点</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="text-xs">
                    <div className="font-semibold text-[var(--text-primary)]">{p.regions.join('、')}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{p.nodeCountLabel}</div>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">流媒体 & AI 解锁</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="text-xs">
                    <div>流媒体：{p.streamingUnlock.length > 0 ? p.streamingUnlock.join(' / ') : '暂未标明'}</div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                      AI：{p.aiUnlock.length > 0 ? p.aiUnlock.join(' / ') : '暂未标明'}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">不限时包 / 试用</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="text-xs space-y-1">
                    <div>
                      {p.hasUnlimitedTimePlan ? <span className="badge-emerald">支持不限时包</span> : <span className="text-[var(--text-muted)]">无不限时包</span>}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {p.hasTrialPlan ? '支持低门槛试用' : '无试用包（建议单月起步）'}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">售后工单与退款条款</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="text-xs text-[var(--text-secondary)] max-w-[220px]">
                    {p.refundPolicy}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">核验优惠码/折扣</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="text-xs">
                    {p.couponCode ? <span className="badge-lime font-mono-num">{p.couponCode}</span> : p.couponNote}
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">现场测速与核验日期</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug} className="text-xs text-[var(--text-muted)]">
                    <div className="inline-flex items-center gap-1">
                      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{p.slug === 'jilianyun' ? '已含 4 组 SpeedCentre+ 图' : '参数核验（未经独立实测）'}</span>
                    </div>
                    <div className="font-mono-num text-[11px] mt-0.5">更新：{p.verifiedAt}</div>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">直达通道</th>
                {comparedProviders.map((p) => (
                  <td key={p.slug}>
                    <div className="flex flex-wrap gap-2">
                      <a href={`/airport/${p.slug}/`} className="btn-outline px-2.5 py-1 text-xs min-h-[30px] no-underline">
                        评测档案
                      </a>
                      <a
                        href={p.registerUrl}
                        target="_blank"
                        rel="sponsored noopener noreferrer"
                        className="btn-primary px-2.5 py-1 text-xs min-h-[30px] no-underline"
                      >
                        官网入口 <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* 周期切换与全明细套餐比较表 */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-extrabold">已选品牌全部公开套餐明细与算术单价表</h3>
          <div className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 text-xs">
            {[
              { id: 'all', label: '全部周期' },
              { id: 'monthly', label: '月付' },
              { id: 'yearly', label: '年付' },
              { id: 'one_time', label: '不限时流量包' },
              { id: 'trial', label: '试用' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCycleTab(tab.id as typeof cycleTab)}
                className={`rounded-md px-3 py-1 font-semibold transition-colors cursor-pointer ${
                  cycleTab === tab.id
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-primary-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="data-table-wrap" tabIndex={0} role="region" aria-label="选中品牌套餐价格明细对比表">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">品牌</th>
                <th scope="col">套餐名称</th>
                <th scope="col">计费周期</th>
                <th scope="col">公开标价</th>
                <th scope="col">月配额/总量</th>
                <th scope="col">每 GB 算术单价</th>
                <th scope="col">特性与适用人群</th>
              </tr>
            </thead>
            <tbody>
              {filteredPlans.map((pl) => {
                const providerLogo = activeProviders.find((p) => p.slug === pl.providerSlug)?.logo;
                return (
                <tr key={pl.id}>
                  <th scope="row" className="font-bold">
                    <span className="inline-flex items-center gap-2">
                      <ProviderLogo
                        slug={pl.providerSlug}
                        name={pl.providerName}
                        logo={providerLogo}
                        size="xs"
                        decorative={true}
                      />
                      <span>{pl.providerName}</span>
                    </span>
                  </th>
                  <td>{pl.name}</td>
                  <td>
                    <span className="rounded bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-xs font-semibold">
                      {pl.cycle === 'monthly' ? '月付' : pl.cycle === 'yearly' ? '年付' : pl.cycle === 'one_time' ? '不限时' : '试用'}
                    </span>
                  </td>
                  <td className="font-mono-num font-bold text-[var(--accent-primary)]">
                    ¥{pl.price}
                    {pl.cycle === 'yearly' && pl.monthlyEquiv && (
                      <span className="block text-[11px] font-normal text-[var(--text-muted)]">合 ¥{pl.monthlyEquiv}/月</span>
                    )}
                  </td>
                  <td className="font-mono-num">{pl.totalYearlyGb ? `${pl.totalYearlyGb}GB/年 (${pl.trafficGb}G/月)` : `${pl.trafficGb}GB`}</td>
                  <td className="font-mono-num">{pl.costPerGb ? `¥${pl.costPerGb}/GB` : '—'}</td>
                  <td className="text-xs text-[var(--text-secondary)] max-w-md">
                    <span className="font-semibold text-[var(--text-primary)]">{pl.deviceLimit} · </span>
                    {pl.note}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
