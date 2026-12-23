import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Filter, RotateCcw } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import ProviderLogo from '../common/ProviderLogo';
import CompareButton from './CompareButton';
import type { ProviderRecord, PlanRecord } from '../../utils/data';

interface SmartSelectorIslandProps {
  providers: ProviderRecord[];
  plans: PlanRecord[];
  maxResults?: number;
}

export default function SmartSelectorIsland({
  providers,
  plans,
  maxResults = 12,
}: SmartSelectorIslandProps) {
  const [maxBudget, setMaxBudget] = useState<number>(35);
  const [minTraffic, setMinTraffic] = useState<number>(60);
  const [cycleFilter, setCycleFilter] = useState<'all' | 'monthly' | 'yearly' | 'one_time'>('all');
  const [lineFilter, setLineFilter] = useState<'all' | 'dedicated' | 'bgp' | 'transit'>('all');
  const [unlimitedDevicesOnly, setUnlimitedDevicesOnly] = useState<boolean>(false);
  const [clientFilter, setClientFilter] = useState<'all' | 'clash' | 'shadowrocket' | 'custom'>('all');
  const [sortBy, setSortBy] = useState<'recommended' | 'cost_per_gb' | 'price' | 'traffic'>('recommended');

  const activeProviders = useMemo(
    () => providers.filter((p) => p.riskStatus === 'active'),
    [providers]
  );

  const activePlansCount = useMemo(
    () => plans.filter((pl) => pl.riskStatus === 'active' && pl.cycle !== 'trial').length,
    [plans]
  );

  const matchedResults = useMemo(() => {
    const list = activeProviders
      .map((provider) => {
        const providerPlans = plans.filter((pl) => pl.providerSlug === provider.slug);
        // 匹配符合周期、预算与流量的套餐
        const qualifyingPlans = providerPlans.filter((pl) => {
          if (pl.cycle === 'trial') return false;
          if (cycleFilter !== 'all' && pl.cycle !== cycleFilter) return false;
          const comparePrice = cycleFilter === 'one_time' ? pl.price : (pl.monthlyEquiv ?? pl.price);
          if (comparePrice > maxBudget) return false;
          if (pl.trafficGb < minTraffic) return false;
          return true;
        });

        if (qualifyingPlans.length === 0) return null;
        if (lineFilter !== 'all' && provider.lineCategory !== lineFilter) return null;
        if (unlimitedDevicesOnly && !provider.deviceLimit.includes('不限') && !provider.deviceLimit.includes('99')) {
          return null;
        }
        if (clientFilter === 'custom' && !provider.hasCustomClient) return null;
        if (
          (clientFilter === 'clash' || clientFilter === 'shadowrocket') &&
          !provider.protocols.some((pr) =>
            ['Shadowsocks', 'Trojan', 'VLESS', 'Hysteria2', 'Mihomo'].some((k) => pr.includes(k))
          )
        ) {
          return null;
        }

        const bestPlan = [...qualifyingPlans].sort((a, b) => (a.costPerGb ?? 999) - (b.costPerGb ?? 999))[0];
        return {
          provider,
          bestPlan,
          matchCount: qualifyingPlans.length,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    list.sort((a, b) => {
      if (sortBy === 'recommended') {
        return a.provider.displayOrder - b.provider.displayOrder;
      }
      if (sortBy === 'price') {
        return (a.bestPlan.monthlyEquiv ?? a.bestPlan.price) - (b.bestPlan.monthlyEquiv ?? b.bestPlan.price);
      }
      if (sortBy === 'traffic') {
        return b.bestPlan.trafficGb - a.bestPlan.trafficGb;
      }
      return (a.bestPlan.costPerGb ?? 999) - (b.bestPlan.costPerGb ?? 999);
    });

    return list.slice(0, maxResults);
  }, [activeProviders, plans, maxBudget, minTraffic, cycleFilter, lineFilter, unlimitedDevicesOnly, clientFilter, sortBy, maxResults]);

  const resetFilters = () => {
    setMaxBudget(35);
    setMinTraffic(60);
    setCycleFilter('all');
    setLineFilter('all');
    setUnlimitedDevicesOnly(false);
    setClientFilter('all');
    setSortBy('recommended');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-6 shadow-[var(--shadow-md)]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-primary)] text-[var(--accent-primary-text)]">
              <Filter className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                机场智能选购与套餐实时匹配器
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                从 {activeProviders.length} 家在营机场与 {activePlansCount} 档有效套餐中按推荐顺位或价格指标筛选（已隔离跑路与高危主体）
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="selector-sort-select" className="text-xs font-bold text-[var(--text-muted)]">
              排序方式：
            </label>
            <select
              id="selector-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'recommended' | 'cost_per_gb' | 'price' | 'traffic')}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] min-h-[36px]"
            >
              <option value="recommended">推荐综合顺位（默认）</option>
              <option value="cost_per_gb">每 GB 成本最低</option>
              <option value="price">折合月价最低</option>
              <option value="traffic">流量配额最高</option>
            </select>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] cursor-pointer min-h-[36px]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>重置条件</span>
            </button>
          </div>
        </div>

        {/* 筛选控件组 */}
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <label htmlFor="selector-budget">预算上限 ({cycleFilter === 'one_time' ? '一次性总价' : '折合月费'})</label>
              <span className="font-mono-num text-[var(--accent-primary)]">≤ ¥{maxBudget}</span>
            </div>
            <input
              id="selector-budget"
              type="range"
              min={5}
              max={200}
              step={1}
              value={maxBudget}
              onChange={(e) => setMaxBudget(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[var(--text-muted)] font-mono-num">
              <span>¥5</span>
              <span>¥50</span>
              <span>¥120</span>
              <span>¥200</span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5">
            <div className="flex items-center justify-between text-xs font-bold mb-2">
              <label htmlFor="selector-traffic">最低月度/包内流量需求</label>
              <span className="font-mono-num text-[var(--accent-primary)]">≥ {minTraffic} GB</span>
            </div>
            <input
              id="selector-traffic"
              type="range"
              min={20}
              max={800}
              step={20}
              value={minTraffic}
              onChange={(e) => setMinTraffic(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[var(--text-muted)] font-mono-num">
              <span>20GB</span>
              <span>200GB</span>
              <span>500GB</span>
              <span>800GB</span>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5">
            <label htmlFor="selector-cycle" className="block text-xs font-bold mb-2">
              付费周期偏好
            </label>
            <select
              id="selector-cycle"
              value={cycleFilter}
              onChange={(e) => setCycleFilter(e.target.value as typeof cycleFilter)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="all">全部周期（月付 / 年付 / 不限时）</option>
              <option value="monthly">仅月付订阅（灵活性最高）</option>
              <option value="yearly">年付特惠小包（低月均成本）</option>
              <option value="one_time">不限时 / 按量一次性流量包</option>
            </select>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5">
            <label htmlFor="selector-line" className="block text-xs font-bold mb-2">
              传输线路架构
            </label>
            <select
              id="selector-line"
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value as typeof lineFilter)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="all">不限架构（IEPL / IPLC / BGP / 中转）</option>
              <option value="dedicated">IEPL / IPLC 物理内网专线</option>
              <option value="bgp">BGP 多线三网优化中转</option>
              <option value="transit">常规优化中转（极低价入门）</option>
            </select>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5">
            <label htmlFor="selector-client" className="block text-xs font-bold mb-2">
              客户端使用习惯
            </label>
            <select
              id="selector-client"
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value as typeof clientFilter)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
            >
              <option value="all">全部通用标准客户端</option>
              <option value="clash">兼容 Clash Verge Rev / Mihomo / FlClash</option>
              <option value="shadowrocket">兼容 Shadowrocket 小火箭 / Stash</option>
              <option value="custom">提供官方自研一键客户端（免配置）</option>
            </select>
          </div>

          <div className="flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5">
            <label className="flex items-center gap-2.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={unlimitedDevicesOnly}
                onChange={(e) => setUnlimitedDevicesOnly(e.target.checked)}
                className="h-4 w-4 rounded border-[var(--border-strong)] cursor-pointer"
              />
              <span>仅看“不限制同时在线设备数”或 99 台高并发</span>
            </label>
          </div>
        </div>

        {/* 匹配结果区 */}
        <div className="mt-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[var(--text-secondary)]">
              当前条件共匹配到 <span className="font-mono-num text-sm text-[var(--accent-primary)]">{matchedResults.length}</span> 家合适机场
              {matchedResults.length === maxResults ? `（展示前 ${maxResults} 个匹配结果）` : ''}
            </p>
            <a href="/airport/" className="text-xs font-semibold text-[var(--accent-primary)] hover:underline">
              前往全库 {providers.length} 家检索 →
            </a>
          </div>

          {matchedResults.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center">
              <p className="text-sm font-bold text-[var(--text-primary)]">当前筛选条件过于严格，暂无匹配套餐</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                例如不限时流量包一次性总价通常在 ¥45–¥399 之间，建议提高预算滑块或切换周期为“全部周期”。
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {matchedResults.map(({ provider, bestPlan }) => (
                <motion.div
                  layout
                  key={provider.slug}
                  transition={{ duration: 0.2 }}
                  className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 hover:border-[var(--accent-primary)] transition-colors"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <a href={`/airport/${provider.slug}/`} className="shrink-0 mt-0.5" tabIndex={-1} aria-hidden="true">
                          <ProviderLogo
                            slug={provider.slug}
                            name={provider.name}
                            logo={provider.logo}
                            size="md"
                            isFlagship={provider.isFlagship}
                            decorative={true}
                          />
                        </a>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={`/airport/${provider.slug}/`}
                              className="text-base font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-primary)] no-underline"
                            >
                              {provider.name}
                            </a>
                            {provider.isFlagship && <span className="badge-lime">核心专题</span>}
                            {!provider.isFlagship && provider.isFeatured && <span className="badge-emerald">重点评测</span>}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{provider.lineType} · {provider.multiplier} 倍率</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono-num text-base font-black text-[var(--accent-primary)]">
                          ¥{bestPlan.price}
                          <span className="text-xs font-normal text-[var(--text-muted)]">
                            /{bestPlan.cycle === 'yearly' ? '年' : bestPlan.cycle === 'one_time' ? '不限时' : '月'}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-num text-[var(--text-muted)]">
                          {bestPlan.cycle === 'yearly' && bestPlan.monthlyEquiv ? `合¥${bestPlan.monthlyEquiv}/月 · ` : ''}
                          {bestPlan.trafficGb}GB · 约¥{bestPlan.costPerGb}/GB
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                      <span className="inline-flex items-center gap-1 rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        <CheckCircle2 className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                        匹配套餐：{bestPlan.name}
                      </span>
                      <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {provider.deviceLimit}
                      </span>
                      {provider.couponCode && (
                        <span className="rounded bg-[var(--accent-highlight)] px-2 py-0.5 font-mono-num font-bold text-[var(--accent-highlight-text)]">
                          优惠码: {provider.couponCode}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
                    <CompareButton slug={provider.slug} name={provider.name} compact />
                    <div className="flex items-center gap-2">
                      <a
                        href={`/airport/${provider.slug}/`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text-primary)] hover:text-[var(--accent-primary)] no-underline"
                      >
                        详情评测
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <a
                        href={provider.registerUrl}
                        target="_blank"
                        rel="sponsored noopener noreferrer"
                        className="btn-primary px-3 py-1 text-xs min-h-[32px]"
                      >
                        官网直达
                      </a>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </MotionConfig>
  );
}
