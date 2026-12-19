import React, { useEffect, useMemo, useState } from 'react';
import { Calculator, Download, Globe, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';
import SmartSelectorIsland from '../providers/SmartSelectorIsland';
import PlanComparatorIsland from '../comparison/PlanComparatorIsland';
import type { CouponRecord, PlanRecord, ProviderRecord } from '../../utils/data';

interface NetworkToolsSuiteProps {
  toolSlug: string;
  providers: ProviderRecord[];
  plans: PlanRecord[];
  coupons: CouponRecord[];
}

export default function NetworkToolsSuite({
  toolSlug,
  providers,
  plans,
  coupons,
}: NetworkToolsSuiteProps) {
  if (toolSlug === 'selector') {
    return <SmartSelectorIsland providers={providers} plans={plans} maxResults={45} />;
  }
  if (toolSlug === 'comparator') {
    return <PlanComparatorIsland providers={providers} plans={plans} />;
  }
  if (toolSlug === 'cost-per-gb') {
    return <CostPerGbTool />;
  }
  if (toolSlug === 'traffic-calculator') {
    return <TrafficCalculatorTool />;
  }
  if (toolSlug === 'coupon-calculator') {
    return <CouponCalculatorTool coupons={coupons} />;
  }
  if (toolSlug === 'annual-cost') {
    return <AnnualCostTool />;
  }
  if (toolSlug === 'transfer-time') {
    return <TransferTimeTool />;
  }
  if (toolSlug === 'bandwidth-converter') {
    return <BandwidthConverterTool />;
  }
  if (toolSlug === 'latency-logger') {
    return <LatencyLoggerTool providers={providers} />;
  }
  return <IpDnsCheckerTool />;
}

function CostPerGbTool() {
  const [price, setPrice] = useState(15.5);
  const [trafficGb, setTrafficGb] = useState(100);
  const [multiplier, setMultiplier] = useState(1.0);
  const [discountPct, setDiscountPct] = useState(80);

  const actualPrice = Number(((price * discountPct) / 100).toFixed(2));
  const effectiveGb = multiplier > 0 ? Number((trafficGb / multiplier).toFixed(1)) : 0;
  const costPerNominalGb = trafficGb > 0 ? actualPrice / trafficGb : 0;
  const costPerEffectiveGb = effectiveGb > 0 ? actualPrice / effectiveGb : 0;

  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block space-y-1.5 text-xs font-bold">
          <span>套餐标价（元 / 周期）</span>
          <input
            type="number"
            min={0.1}
            step={0.1}
            value={price}
            onChange={(e) => setPrice(Math.max(0.1, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>套餐标称流量（GB）</span>
          <input
            type="number"
            min={1}
            step={1}
            value={trafficGb}
            onChange={(e) => setTrafficGb(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>常用节点平均倍率（x）</span>
          <input
            type="number"
            min={0.1}
            max={10}
            step={0.1}
            value={multiplier}
            onChange={(e) => setMultiplier(Math.max(0.1, Number(e.target.value) || 1))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>折扣系数（80=8折，100=无折扣）</span>
          <input
            type="number"
            min={10}
            max={100}
            step={5}
            value={discountPct}
            onChange={(e) => setDiscountPct(Math.min(100, Math.max(10, Number(e.target.value) || 100)))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
      </div>

      <div className="flex flex-wrap gap-2 text-xs">
        <span className="text-[var(--text-muted)] py-1">一键填入参考示例：</span>
        {[
          { label: '极连云基础 (¥15.5 / 100G / 8折)', p: 15.5, g: 100, m: 1, d: 80 },
          { label: '年付特惠 (¥96 / 720G年)', p: 96, g: 720, m: 1, d: 100 },
          { label: '高倍率对比 (¥20 / 200G / 2.0x)', p: 20, g: 200, m: 2, d: 100 },
        ].map((ex) => (
          <button
            key={ex.label}
            type="button"
            onClick={() => {
              setPrice(ex.p);
              setTrafficGb(ex.g);
              setMultiplier(ex.m);
              setDiscountPct(ex.d);
            }}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2.5 py-1 font-semibold hover:border-[var(--accent-primary)] cursor-pointer"
          >
            {ex.label}
          </button>
        ))}
      </div>

      <dl className="grid gap-4 sm:grid-cols-4 rounded-xl bg-[var(--bg-ink-block)] p-5 text-[var(--text-on-ink)]">
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">折后实付总额</dt>
          <dd className="mt-1 font-mono-num text-2xl font-black text-white">¥{actualPrice}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">折合真实可用流量</dt>
          <dd className="mt-1 font-mono-num text-2xl font-black text-white">{effectiveGb} GB</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">标称每 GB 单价</dt>
          <dd className="mt-1 font-mono-num text-2xl font-bold text-[var(--text-on-ink-muted)]">
            ¥{costPerNominalGb.toFixed(3)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--accent-highlight)]">真实有效每 GB 成本</dt>
          <dd className="mt-1 font-mono-num text-2xl font-black text-[var(--accent-highlight)]">
            ¥{costPerEffectiveGb.toFixed(3)}/GB
          </dd>
        </div>
      </dl>
    </div>
  );
}

function TrafficCalculatorTool() {
  const [webHoursPerDay, setWebHoursPerDay] = useState(3);
  const [aiPromptsPerDay, setAiPromptsPerDay] = useState(40);
  const [hdHoursPerDay, setHdHoursPerDay] = useState(1);
  const [uhdHoursPerWeek, setUhdHoursPerWeek] = useState(2);
  const [extraDownloadGb, setExtraDownloadGb] = useState(10);
  const [multiplier, setMultiplier] = useState(1);

  // 严谨工程估算：网页浏览约 0.15GB/h；AI 对话与代码上下文约 0.005GB/次；1080P 视频约 1.8GB/h；4K 视频约 7.5GB/h
  const monthlyWeb = webHoursPerDay * 0.15 * 30;
  const monthlyAi = aiPromptsPerDay * 0.005 * 30;
  const monthlyHd = hdHoursPerDay * 1.8 * 30;
  const monthlyUhd = (uhdHoursPerWeek / 7) * 7.5 * 30;
  const rawTotal = monthlyWeb + monthlyAi + monthlyHd + monthlyUhd + extraDownloadGb;
  const billedTotal = Number((rawTotal * multiplier).toFixed(1));

  const recommendedTier =
    billedTotal <= 55
      ? '轻量年付档（50–60GB/月）即可胜任'
      : billedTotal <= 110
        ? '基础月付档（100–150GB/月，如极连云基础/神行加速）'
        : billedTotal <= 250
          ? '进阶主力档（200–300GB/月）'
          : '旗舰大流量档（500GB–1000GB/月）';

  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block space-y-1.5 text-xs font-bold">
          <span>日均网页/检索/社交时长（小时/天）</span>
          <input
            type="number"
            min={0}
            max={24}
            step={0.5}
            value={webHoursPerDay}
            onChange={(e) => setWebHoursPerDay(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>日均 ChatGPT/Claude/Gemini 交互次数</span>
          <input
            type="number"
            min={0}
            step={10}
            value={aiPromptsPerDay}
            onChange={(e) => setAiPromptsPerDay(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>日均 1080P 高清视频时长（小时/天）</span>
          <input
            type="number"
            min={0}
            max={24}
            step={0.5}
            value={hdHoursPerDay}
            onChange={(e) => setHdHoursPerDay(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>每周 4K/HDR 超清视频时长（小时/周）</span>
          <input
            type="number"
            min={0}
            step={0.5}
            value={uhdHoursPerWeek}
            onChange={(e) => setUhdHoursPerWeek(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>每月代码拉取/Docker/云盘大文件（GB）</span>
          <input
            type="number"
            min={0}
            step={5}
            value={extraDownloadGb}
            onChange={(e) => setExtraDownloadGb(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>所选机场节点倍率（x）</span>
          <input
            type="number"
            min={0.5}
            max={5}
            step={0.5}
            value={multiplier}
            onChange={(e) => setMultiplier(Math.max(0.5, Number(e.target.value) || 1))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2 text-sm font-mono-num"
          />
        </label>
      </div>

      <div className="rounded-xl bg-[var(--bg-ink-block)] p-5 text-[var(--text-on-ink)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[var(--text-on-ink-muted)]">月度预估扣费流量需求（已乘倍率）</div>
          <div className="mt-1 font-mono-num text-3xl font-black text-[var(--accent-highlight)]">
            约 {billedTotal} GB / 月
          </div>
          <div className="mt-1 text-xs text-[var(--text-on-ink-muted)]">
            明细参考：网页 {monthlyWeb.toFixed(1)}G · AI {monthlyAi.toFixed(1)}G · 1080P {monthlyHd.toFixed(1)}G · 4K {monthlyUhd.toFixed(1)}G · 下载 {extraDownloadGb}G
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-ink)] bg-[var(--bg-ink-block-elevated)] p-3.5 text-xs max-w-xs">
          <div className="font-bold text-white mb-1">匹配套餐档位建议</div>
          <div className="text-[var(--accent-highlight)] font-semibold">{recommendedTier}</div>
        </div>
      </div>
    </div>
  );
}

function CouponCalculatorTool({ coupons }: { coupons: CouponRecord[] }) {
  const codeCoupons = coupons.filter((c) => c.code);
  const [selectedSlug, setSelectedSlug] = useState(codeCoupons[0]?.providerSlug || 'jilianyun');
  const [originalPrice, setOriginalPrice] = useState(30.5);
  const [manualRate, setManualRate] = useState(0.8);

  const activeCoupon = codeCoupons.find((c) => c.providerSlug === selectedSlug);
  const effectiveRate = activeCoupon?.discountRate ?? manualRate;
  const finalPrice = Number((originalPrice * effectiveRate).toFixed(2));
  const saved = Number((originalPrice - finalPrice).toFixed(2));

  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block space-y-1.5 text-xs font-bold">
          <span>选择已核验品牌优惠码</span>
          <select
            value={selectedSlug}
            onChange={(e) => {
              const slug = e.target.value;
              setSelectedSlug(slug);
              const found = codeCoupons.find((c) => c.providerSlug === slug);
              if (found?.discountRate) setManualRate(found.discountRate);
            }}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-semibold"
          >
            {codeCoupons.map((c) => (
              <option key={c.id} value={c.providerSlug}>
                {c.providerName} — {c.code} ({c.discountLabel})
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>套餐标价（人民币元）</span>
          <input
            type="number"
            min={1}
            step={0.5}
            value={originalPrice}
            onChange={(e) => setOriginalPrice(Math.max(1, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>折扣系数（如 0.80 代表 8 折）</span>
          <input
            type="number"
            min={0.1}
            max={1}
            step={0.05}
            value={effectiveRate}
            onChange={(e) => setManualRate(Math.min(1, Math.max(0.1, Number(e.target.value) || 0.8)))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
      </div>

      {activeCoupon && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 text-xs text-[var(--text-secondary)]">
          适用范围核验：{activeCoupon.applicableScope}（{activeCoupon.note}）
        </div>
      )}

      <dl className="grid gap-4 sm:grid-cols-3 rounded-xl bg-[var(--bg-ink-block)] p-5 text-[var(--text-on-ink)]">
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">优惠码标识</dt>
          <dd className="mt-1 font-mono-num text-xl font-black text-[var(--accent-highlight)]">
            {activeCoupon?.code || '自定义'}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">折扣实付金额</dt>
          <dd className="mt-1 font-mono-num text-2xl font-black text-white">¥{finalPrice}</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">单笔立省</dt>
          <dd className="mt-1 font-mono-num text-2xl font-black text-[var(--accent-highlight)]">¥{saved}</dd>
        </div>
      </dl>
    </div>
  );
}

function AnnualCostTool() {
  const [monthlyPrice, setMonthlyPrice] = useState(15.5);
  const [yearlyDiscountPct, setYearlyDiscountPct] = useState(80);
  const [backupOneTimePrice, setBackupOneTimePrice] = useState(99);

  const pureMonthlyTotal = Number((monthlyPrice * 12).toFixed(2));
  const yearlyPackageTotal = Number((pureMonthlyTotal * (yearlyDiscountPct / 100)).toFixed(2));
  const hybridTotal = Number((pureMonthlyTotal + backupOneTimePrice).toFixed(2));

  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block space-y-1.5 text-xs font-bold">
          <span>主力月付套餐单价（元/月）</span>
          <input
            type="number"
            min={1}
            step={0.5}
            value={monthlyPrice}
            onChange={(e) => setMonthlyPrice(Math.max(1, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>年付折合比例（% ，如 80=8折）</span>
          <input
            type="number"
            min={40}
            max={100}
            step={5}
            value={yearlyDiscountPct}
            onChange={(e) => setYearlyDiscountPct(Math.min(100, Math.max(40, Number(e.target.value) || 80)))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>第二家不限时备用包金额（元）</span>
          <input
            type="number"
            min={0}
            step={10}
            value={backupOneTimePrice}
            onChange={(e) => setBackupOneTimePrice(Math.max(0, Number(e.target.value) || 0))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4">
          <div className="text-xs font-bold text-[var(--text-muted)]">方案 A：逐月续费</div>
          <div className="mt-1 font-mono-num text-2xl font-black text-[var(--text-primary)]">¥{pureMonthlyTotal}/年</div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">单次最大风险敞口仅 ¥{monthlyPrice}，适合新试水或随时灵活切换品牌。</p>
        </div>
        <div className="rounded-xl border border-[var(--accent-primary)] bg-[var(--bg-surface-subtle)] p-4">
          <div className="text-xs font-bold text-[var(--accent-primary)]">方案 B：一次性年付</div>
          <div className="mt-1 font-mono-num text-2xl font-black text-[var(--accent-primary)]">¥{yearlyPackageTotal}/年</div>
          <p className="mt-2 text-xs text-[var(--text-secondary)]">比纯月付省 ¥{(pureMonthlyTotal - yearlyPackageTotal).toFixed(2)}，但需承担当年资金沉没风险。</p>
        </div>
        <div className="rounded-xl border border-[var(--border-ink)] bg-[var(--bg-ink-block)] p-4 text-[var(--text-on-ink)]">
          <div className="text-xs font-bold text-[var(--accent-highlight)]">方案 C：主力月付 + 备用不限时（推荐稳妥）</div>
          <div className="mt-1 font-mono-num text-2xl font-black text-white">¥{hybridTotal} 首年</div>
          <p className="mt-2 text-xs text-[var(--text-on-ink-muted)]">次年不限时包若未用完无需重复购买，兼顾高容灾与灵活避险。</p>
        </div>
      </div>
    </div>
  );
}

function TransferTimeTool() {
  const [sizeVal, setSizeVal] = useState(4);
  const [sizeUnit, setSizeUnit] = useState<'MB' | 'GB'>('GB');
  const [speedMbps, setSpeedMbps] = useState(100);

  const totalMegabits = (sizeUnit === 'GB' ? sizeVal * 1024 : sizeVal) * 8;
  const seconds = speedMbps > 0 ? totalMegabits / speedMbps : 0;
  const mins = Math.floor(seconds / 60);
  const remSecs = Math.round(seconds % 60);
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;

  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block space-y-1.5 text-xs font-bold">
          <span>待传输文件体积</span>
          <input
            type="number"
            min={0.1}
            step={0.5}
            value={sizeVal}
            onChange={(e) => setSizeVal(Math.max(0.1, Number(e.target.value) || 0.1))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>体积单位</span>
          <select
            value={sizeUnit}
            onChange={(e) => setSizeUnit(e.target.value as 'MB' | 'GB')}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-semibold"
          >
            <option value="GB">GB (GiB 换算)</option>
            <option value="MB">MB (MiB 换算)</option>
          </select>
        </label>
        <label className="block space-y-1.5 text-xs font-bold">
          <span>节点实际稳定吞吐（Mbps）</span>
          <input
            type="number"
            min={1}
            step={10}
            value={speedMbps}
            onChange={(e) => setSpeedMbps(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-sm font-mono-num"
          />
        </label>
      </div>

      <div className="rounded-xl bg-[var(--bg-ink-block)] p-5 text-[var(--text-on-ink)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-[var(--text-on-ink-muted)]">预计持续满载传输时间</div>
          <div className="mt-1 font-mono-num text-3xl font-black text-[var(--accent-highlight)]">
            {hours > 0 ? `${hours} 小时 ` : ''}
            {remMins} 分 {remSecs} 秒
          </div>
        </div>
        <div className="text-xs font-mono-num text-[var(--text-on-ink-muted)]">
          等价下载速度：{(speedMbps / 8).toFixed(2)} MB/s · 总计 {Math.round(seconds)} 秒
        </div>
      </div>
    </div>
  );
}

function BandwidthConverterTool() {
  const [mbps, setMbps] = useState(500);

  const gbps = mbps / 1000;
  const mbPerSec = mbps / 8;
  const kbPerSec = mbPerSec * 1024;
  const stream4kCount = Math.floor(mbps / 25);

  return (
    <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-5">
      <div className="max-w-md">
        <label className="block space-y-1.5 text-xs font-bold">
          <span>输入网络标称带宽（Mbps，例如 100 / 500 / 1000 / 2500）</span>
          <input
            type="number"
            min={1}
            step={10}
            value={mbps}
            onChange={(e) => setMbps(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-3 py-2.5 text-base font-mono-num"
          />
        </label>
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {[100, 300, 500, 1000, 2500].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setMbps(v)}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono-num hover:border-[var(--accent-primary)] cursor-pointer"
            >
              {v} Mbps
            </button>
          ))}
        </div>
      </div>

      <dl className="grid gap-4 sm:grid-cols-4 rounded-xl bg-[var(--bg-ink-block)] p-5 text-[var(--text-on-ink)]">
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">物理下载极限速度</dt>
          <dd className="mt-1 font-mono-num text-2xl font-black text-[var(--accent-highlight)]">
            {mbPerSec.toFixed(2)} MB/s
          </dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">KB/s 速率</dt>
          <dd className="mt-1 font-mono-num text-xl font-bold text-white">{Math.round(kbPerSec).toLocaleString()} KB/s</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">千兆单位换算</dt>
          <dd className="mt-1 font-mono-num text-xl font-bold text-white">{gbps.toFixed(3)} Gbps</dd>
        </div>
        <div>
          <dt className="text-xs text-[var(--text-on-ink-muted)]">理论可并发 YouTube 4K</dt>
          <dd className="mt-1 font-mono-num text-xl font-bold text-[var(--accent-highlight)]">约 {stream4kCount} 路</dd>
        </div>
      </dl>
    </div>
  );
}

interface LatencyEntry {
  id: string;
  provider: string;
  isp: string;
  period: string;
  latencyMs: number;
  speedMbps: number;
  recordedAt: string;
}

function LatencyLoggerTool({ providers }: { providers: ProviderRecord[] }) {
  const activeProviders = providers.filter((p) => p.riskStatus === 'active');
  const [logs, setLogs] = useState<LatencyEntry[]>([]);
  const [provider, setProvider] = useState(activeProviders[0]?.name || '极连云');
  const [isp, setIsp] = useState('电信宽带');
  const [period, setPeriod] = useState('晚高峰 (20:00-23:00)');
  const [latencyMs, setLatencyMs] = useState(42);
  const [speedMbps, setSpeedMbps] = useState(180);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('jichang_latency_logs');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setLogs(parsed);
      }
    } catch {
      // 忽略
    }
  }, []);

  const persist = (next: LatencyEntry[]) => {
    setLogs(next);
    try {
      localStorage.setItem('jichang_latency_logs', JSON.stringify(next));
    } catch {
      // 忽略
    }
  };

  const addEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const item: LatencyEntry = {
      id: `${Date.now()}`,
      provider,
      isp,
      period,
      latencyMs,
      speedMbps,
      recordedAt: new Date().toLocaleString('zh-CN'),
    };
    persist([item, ...logs]);
  };

  const stats = useMemo(() => {
    if (logs.length === 0) return null;
    const avgMs = Math.round(logs.reduce((s, r) => s + r.latencyMs, 0) / logs.length);
    const avgMbps = Math.round(logs.reduce((s, r) => s + r.speedMbps, 0) / logs.length);
    const jitter = Math.max(...logs.map((r) => r.latencyMs)) - Math.min(...logs.map((r) => r.latencyMs));
    return { avgMs, avgMbps, jitter };
  }, [logs]);

  const exportCsv = () => {
    const header = '品牌,宽带运营商,测试时段,延迟(ms),测得速率(Mbps),记录时间\n';
    const body = logs
      .map((r) => `${r.provider},${r.isp},${r.period},${r.latencyMs},${r.speedMbps},"${r.recordedAt}"`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jichang-latency-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 text-xs text-[var(--text-secondary)]">
        <strong className="text-[var(--text-primary)]">真实性声明：</strong>本工具仅保存您本人在自家代理客户端实际测得的延迟与速率，全部数据存储于您的本地浏览器中，不上传、不伪造远端节点跑分。
      </div>

      <form onSubmit={addEntry} className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 grid gap-3 sm:grid-cols-5 items-end">
        <label className="block text-xs font-bold space-y-1">
          <span>测试机场</span>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-2 text-xs"
          >
            {activeProviders.map((p) => (
              <option key={p.slug} value={p.name}>{p.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-xs font-bold space-y-1">
          <span>本地宽带</span>
          <select
            value={isp}
            onChange={(e) => setIsp(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-2 text-xs"
          >
            <option>电信宽带</option>
            <option>联通宽带</option>
            <option>移动宽带</option>
            <option>教育网/校园网</option>
          </select>
        </label>
        <label className="block text-xs font-bold space-y-1">
          <span>时段</span>
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2.5 py-2 text-xs"
          >
            <option>晚高峰 (20:00-23:00)</option>
            <option>白天平峰</option>
            <option>凌晨闲时</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-xs font-bold space-y-1">
            <span>延迟(ms)</span>
            <input
              type="number"
              min={1}
              value={latencyMs}
              onChange={(e) => setLatencyMs(Number(e.target.value) || 1)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2 py-2 text-xs font-mono-num"
            />
          </label>
          <label className="block text-xs font-bold space-y-1">
            <span>速率(Mbps)</span>
            <input
              type="number"
              min={0}
              value={speedMbps}
              onChange={(e) => setSpeedMbps(Number(e.target.value) || 0)}
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-subtle)] px-2 py-2 text-xs font-mono-num"
            />
          </label>
        </div>
        <button type="submit" className="btn-primary text-xs w-full">
          <Plus className="h-4 w-4" aria-hidden="true" /> 记录本次实测
        </button>
      </form>

      {stats && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[var(--bg-ink-block)] p-4 text-xs text-white">
          <div className="flex flex-wrap gap-6 font-mono-num">
            <span>已记录：<strong>{logs.length}</strong> 条</span>
            <span>平均延迟：<strong>{stats.avgMs} ms</strong></span>
            <span>延迟极差：<strong>{stats.jitter} ms</strong></span>
            <span>平均吞吐：<strong>{stats.avgMbps} Mbps</strong></span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={exportCsv} className="btn-lime px-3 py-1 text-xs min-h-[32px]">
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> 导出 CSV
            </button>
            <button type="button" onClick={() => persist([])} className="btn-outline px-3 py-1 text-xs min-h-[32px] text-white border-white/30 bg-transparent">
              清空
            </button>
          </div>
        </div>
      )}

      {logs.length > 0 && (
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>品牌</th>
                <th>运营商</th>
                <th>时段</th>
                <th>延迟</th>
                <th>速度</th>
                <th>记录时间</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{r.provider}</th>
                  <td>{r.isp}</td>
                  <td>{r.period}</td>
                  <td className="font-mono-num font-bold">{r.latencyMs} ms</td>
                  <td className="font-mono-num">{r.speedMbps} Mbps</td>
                  <td className="text-xs text-[var(--text-muted)]">{r.recordedAt}</td>
                  <td>
                    <button
                      type="button"
                      onClick={() => persist(logs.filter((x) => x.id !== r.id))}
                      className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                      aria-label="删除该条记录"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function IpDnsCheckerTool() {
  const [browserEnv, setBrowserEnv] = useState({
    timezone: '检测中...',
    language: '检测中...',
    online: true,
    userAgent: '',
  });
  const [probeState, setProbeState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [probeResult, setProbeResult] = useState<{ ip?: string; loc?: string; colo?: string; errorMsg?: string }>({});

  useEffect(() => {
    setBrowserEnv({
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || '未知',
      language: navigator.language || '未知',
      online: navigator.onLine,
      userAgent: navigator.userAgent,
    });
  }, []);

  const runPublicProbe = async () => {
    setProbeState('loading');
    try {
      const res = await fetch('https://1.1.1.1/cdn-cgi/trace', { mode: 'cors', cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const txt = await res.text();
      const map: Record<string, string> = {};
      txt.split('\n').forEach((line) => {
        const [k, v] = line.split('=');
        if (k && v) map[k.trim()] = v.trim();
      });
      setProbeResult({
        ip: map.ip || '未知',
        loc: map.loc || '未知国家/地区',
        colo: map.colo || '未知边缘节点',
      });
      setProbeState('done');
    } catch (err) {
      setProbeResult({
        errorMsg:
          err instanceof Error
            ? `请求公共接口受限 (${err.message})。静态页面在无代理连通或网络策略限制时不会伪造检测值。`
            : '外部探测请求失败。',
      });
      setProbeState('error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-[var(--status-warning)] bg-[var(--status-warning-bg)] p-4 text-xs text-[var(--text-primary)] flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 text-[var(--status-warning)] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <strong>纯静态网页权限边界说明：</strong>浏览器前端沙盒无法直接读取操作系统底层网卡路由表或本地 `resolv.conf` DNS 服务器地址。本工具提供本地特征检查（时区语言一致性）以及需您点击授权的只读公共出口探测。
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 space-y-5">
        <h3 className="text-sm font-extrabold">1. 本地浏览器特征自检（无需外部网络请求）</h3>
        <dl className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-xl bg-[var(--bg-surface-subtle)] p-3.5 border border-[var(--border-subtle)]">
            <dt className="text-[var(--text-muted)]">浏览器系统时区</dt>
            <dd className="mt-1 font-mono-num font-bold text-sm">{browserEnv.timezone}</dd>
          </div>
          <div className="rounded-xl bg-[var(--bg-surface-subtle)] p-3.5 border border-[var(--border-subtle)]">
            <dt className="text-[var(--text-muted)]">首选界面语言</dt>
            <dd className="mt-1 font-mono-num font-bold text-sm">{browserEnv.language}</dd>
          </div>
          <div className="rounded-xl bg-[var(--bg-surface-subtle)] p-3.5 border border-[var(--border-subtle)]">
            <dt className="text-[var(--text-muted)]">网络在线状态</dt>
            <dd className="mt-1 font-bold text-sm">{browserEnv.online ? '在线 (navigator.onLine=true)' : '离线'}</dd>
          </div>
        </dl>

        <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold">2. 用户触发公共出口 IP 与节点位置检查</h3>
              <p className="text-xs text-[var(--text-muted)]">点击后向 Cloudflare 只读 trace 接口发送单次请求以核验当前浏览器的出口 IP</p>
            </div>
            <button type="button" onClick={runPublicProbe} className="btn-primary text-xs">
              <RefreshCw className={`h-3.5 w-3.5 ${probeState === 'loading' ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{probeState === 'loading' ? '正在查询...' : '执行出口 IP 核验'}</span>
            </button>
          </div>

          {probeState === 'done' && (
            <dl className="grid gap-3 sm:grid-cols-3 rounded-xl bg-[var(--bg-ink-block)] p-4 text-[var(--text-on-ink)] text-xs">
              <div>
                <dt className="text-[var(--text-on-ink-muted)]">当前可见出口 IP</dt>
                <dd className="mt-1 font-mono-num text-base font-black text-[var(--accent-highlight)]">{probeResult.ip}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-on-ink-muted)]">出口归属地区 (loc)</dt>
                <dd className="mt-1 font-mono-num text-base font-bold text-white">{probeResult.loc}</dd>
              </div>
              <div>
                <dt className="text-[var(--text-on-ink-muted)]">就近接入边缘节点 (colo)</dt>
                <dd className="mt-1 font-mono-num text-base font-bold text-white">{probeResult.colo}</dd>
              </div>
            </dl>
          )}

          {probeState === 'error' && (
            <div className="rounded-xl border border-[var(--status-danger)] bg-[var(--status-danger-bg)] p-4 text-xs text-[var(--status-danger)] font-semibold">
              {probeResult.errorMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
