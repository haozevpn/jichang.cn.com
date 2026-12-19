import React, { useMemo, useState } from 'react';
import { Calculator, CheckCircle2, Info, ShieldCheck, Sparkles } from 'lucide-react';
import CopyBadge from '../common/CopyBadge';
import type { PlanRecord } from '../../utils/data';

interface JilianyunInteractiveSuiteProps {
  plans: PlanRecord[];
  couponCode: string;
  registerUrl: string;
}

export default function JilianyunInteractiveSuite({
  plans,
  couponCode,
  registerUrl,
}: JilianyunInteractiveSuiteProps) {
  const [selectedPlanId, setSelectedPlanId] = useState<string>(
    plans.find((p) => p.name.includes('基础'))?.id || plans[0]?.id || ''
  );
  const [applyCoupon, setApplyCoupon] = useState<boolean>(true);
  const [customDiscount, setCustomDiscount] = useState<number>(80); // 80 代表 8 折

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) || plans[0],
    [plans, selectedPlanId]
  );

  const discountRatio = applyCoupon ? customDiscount / 100 : 1;
  const discountedPrice = selectedPlan ? Number((selectedPlan.price * discountRatio).toFixed(2)) : 0;
  const savedAmount = selectedPlan ? Number((selectedPlan.price - discountedPrice).toFixed(2)) : 0;

  const effectiveMonthlyPrice = selectedPlan
    ? selectedPlan.cycle === 'yearly'
      ? Number((discountedPrice / 12).toFixed(2))
      : discountedPrice
    : 0;
  const effectivePerGb =
    selectedPlan && selectedPlan.trafficGb > 0
      ? Number(
          (
            (selectedPlan.cycle === 'yearly' ? effectiveMonthlyPrice : discountedPrice) /
            selectedPlan.trafficGb
          ).toFixed(3)
        )
      : 0;

  const maxPerGb = Math.max(...plans.map((p) => p.costPerGb || 0), 0.7);

  return (
    <div className="space-y-8">
      {/* 1. 优惠价格计算器与优惠码复制组件 */}
      <div className="rounded-2xl border border-[var(--border-ink)] bg-[var(--bg-ink-block)] p-6 text-[var(--text-on-ink)] shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-ink)] pb-4">
          <div className="flex items-center gap-2.5">
            <Calculator className="h-5 w-5 text-[var(--accent-highlight)]" aria-hidden="true" />
            <div>
              <h3 className="text-base font-extrabold text-white">极连云优惠码与折后每 GB 成本实时计算器</h3>
              <p className="text-xs text-[var(--text-on-ink-muted)]">
                参考优惠码 <span className="font-mono-num text-[var(--accent-highlight)]">{couponCode}</span>，具体适用套餐以官网实时结算为准
              </p>
            </div>
          </div>
          <CopyBadge value={couponCode} label="参考码" variant="lime" />
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-4">
            <div>
              <span className="block text-xs font-bold text-[var(--text-on-ink-muted)] mb-2">
                1. 选择极连云公开套餐档位：
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {plans.map((pl) => {
                  const active = pl.id === selectedPlan?.id;
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() => setSelectedPlanId(pl.id)}
                      className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--accent-highlight)] bg-[var(--bg-ink-block-elevated)]'
                          : 'border-[var(--border-ink)] bg-[color-mix(in_oklab,var(--palette-pine-darker)_55%,transparent)] hover:border-[var(--accent-primary)]'
                      }`}
                    >
                      <div className="text-xs font-bold text-white truncate">{pl.name}</div>
                      <div className="mt-1 font-mono-num text-xs text-[var(--accent-highlight)]">
                        ¥{pl.price} · {pl.trafficGb}GB
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[var(--border-ink)] bg-[var(--bg-ink-block-elevated)] p-3.5 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={applyCoupon}
                  onChange={(e) => setApplyCoupon(e.target.checked)}
                  className="h-4 w-4 cursor-pointer"
                />
                <span>模拟启用优惠码 {couponCode}</span>
              </label>

              {applyCoupon && (
                <div className="flex items-center gap-2">
                  <label htmlFor="jly-discount-select" className="text-[var(--text-on-ink-muted)]">
                    结算页核验折扣率：
                  </label>
                  <select
                    id="jly-discount-select"
                    value={customDiscount}
                    onChange={(e) => setCustomDiscount(Number(e.target.value))}
                    className="rounded border border-[var(--border-ink)] bg-[var(--bg-ink-block)] px-2 py-1 text-white font-mono-num"
                  >
                    <option value={80}>8 折 (0.8x 参考)</option>
                    <option value={85}>85 折 (0.85x)</option>
                    <option value={90}>9 折 (0.9x)</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[var(--border-ink)] bg-[var(--bg-ink-block-elevated)] p-5 flex flex-col justify-between">
            <div>
              <div className="text-xs text-[var(--text-on-ink-muted)]">
                当前核算：{selectedPlan?.name}（{selectedPlan?.cycle === 'yearly' ? '年付' : selectedPlan?.cycle === 'one_time' ? '不限时' : '月付'}）
              </div>
              <div className="mt-2 flex items-baseline gap-3">
                <span className="font-mono-num text-3xl font-black text-[var(--accent-highlight)]">
                  ¥{discountedPrice}
                </span>
                {applyCoupon && savedAmount > 0 && (
                  <span className="font-mono-num text-xs text-[var(--text-on-ink-muted)] line-through">
                    原价 ¥{selectedPlan?.price}
                  </span>
                )}
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs border-t border-[var(--border-ink)] pt-3">
                <div>
                  <dt className="text-[var(--text-on-ink-muted)]">理论可省</dt>
                  <dd className="mt-0.5 font-mono-num font-bold text-white">¥{savedAmount}</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-on-ink-muted)]">折后单位流量</dt>
                  <dd className="mt-0.5 font-mono-num font-bold text-[var(--accent-highlight)]">¥{effectivePerGb}/GB</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-on-ink-muted)]">节点扣费倍率</dt>
                  <dd className="mt-0.5 font-mono-num font-bold text-white">1.0x（无虚标）</dd>
                </div>
                <div>
                  <dt className="text-[var(--text-on-ink-muted)]">并发设备限制</dt>
                  <dd className="mt-0.5 font-bold text-white">不限设备数量</dd>
                </div>
              </dl>
            </div>

            <div className="mt-4 pt-3 border-t border-[var(--border-ink)] flex flex-wrap gap-2">
              <a
                href={registerUrl}
                target="_blank"
                rel="sponsored noopener noreferrer"
                className="btn-lime w-full text-xs no-underline"
              >
                前往极连云官网结算页核验价格（含邀请链接）
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* 2. 每 GB 算术成本可视化柱状对比图（纯客观公式计算） */}
      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-[var(--text-primary)]">
              极连云全系套餐“每 GB 算术成本”横向柱状图（按原价基准）
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              公式：月付/年折合单价 ÷ 标称月流量GB（或一次性包总价 ÷ 600GB），全部按 1.0x 倍率折算
            </p>
          </div>
          <span className="badge-emerald">客观数学核算</span>
        </div>

        <div className="space-y-3" role="list" aria-label="极连云各套餐每GB成本柱状对比">
          {plans.map((pl) => {
            const cpg = pl.costPerGb || 0;
            const widthPct = Math.min(100, Math.max(8, (cpg / maxPerGb) * 100));
            return (
              <div key={pl.id} role="listitem" className="grid sm:grid-cols-12 items-center gap-2 text-xs">
                <div className="sm:col-span-3 font-bold text-[var(--text-primary)]">
                  {pl.name}
                  <span className="ml-1.5 font-mono-num text-[11px] font-normal text-[var(--text-muted)]">
                    (¥{pl.price}/{pl.trafficGb}G)
                  </span>
                </div>
                <div className="sm:col-span-7 h-6 rounded-md bg-[var(--bg-surface-subtle)] overflow-hidden border border-[var(--border-subtle)]">
                  <div
                    className={`h-full rounded-r-md transition-all duration-500 ${
                      pl.isUnlimitedTime ? 'bg-[var(--palette-slate-green)]' : 'bg-[var(--accent-primary)]'
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <div className="sm:col-span-2 text-right font-mono-num font-bold text-[var(--text-primary)]">
                  ¥{cpg.toFixed(3)} / GB
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. 架构参数与真实边界披露卡 */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-6">
        <div className="flex items-start gap-3">
          <Info className="h-5 w-5 text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-2 text-xs sm:text-sm text-[var(--text-secondary)]">
            <h3 className="font-extrabold text-[var(--text-primary)]">关于极连云晚高峰测试与测速图表的严谨声明</h3>
            <p>
              本站当前环境尚未挂载长期运行的国内电信、联通、移动三网实地代理探针节点，因此<strong>拒绝在此处生成虚假的“100% 跑满 2.5Gbps”或“晚高峰零丢包”虚构跑分图表</strong>。上述带宽上限（2.5Gbps）来自极连云官方集群技术规格说明。
            </p>
            <p className="flex flex-wrap items-center gap-2 pt-1">
              <a href="/tools/latency-logger/" className="btn-outline px-3 py-1 text-xs min-h-[34px] no-underline">
                打开“网络延迟记录工具”自测记档 →
              </a>
              <a href="/clash/" className="btn-outline px-3 py-1 text-xs min-h-[34px] no-underline">
                查看 Clash 订阅与三网分流实操教程 →
              </a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
