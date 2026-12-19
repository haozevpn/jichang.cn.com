import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Calculator, Info, Maximize2, ShieldCheck, X } from 'lucide-react';
import CopyBadge from '../common/CopyBadge';
import type { PlanRecord } from '../../utils/data';

interface SpeedtestReportItem {
  id: string;
  label: string;
  ispTag: string;
  backend: string;
  testedAt: string;
  nodeSummary: string;
  trafficConsumed: string;
  protocol: string;
  peakHighlight: string;
  summaryNote: string;
  imageSrc: string;
  width: number;
  height: number;
}

const JILIANYUN_SPEEDTESTS: SpeedtestReportItem[] = [
  {
    id: 'gd-unicom',
    label: '广东联通 1Gbps',
    ispTag: '联通千兆',
    backend: '广东联通@1Gbps',
    testedAt: '2026-08-11 11:15:56 CST',
    nodeSummary: '54/54（52 节点出速，美国09/韩国01空测）',
    trafficConsumed: '26.18 GB',
    protocol: 'AnyTLS（6 线程）',
    peakHighlight: '美国06 139.09MB/s · 日本08 138.84MB/s · 新加坡09 136.16MB/s',
    summaryNote: '华南联通环境下新/台/日三大核心集群平均吞吐稳居 70–103 MB/s，美/印/英节点亦具备较高峰值。',
    imageSrc: '/images/benchmarks/jilianyun-gd-unicom-1g.jpg',
    width: 471,
    height: 1024,
  },
  {
    id: 'gx-mobile',
    label: '广西移动 2Gbps',
    ispTag: '移动 2G',
    backend: '广西移动@2Gbps',
    testedAt: '2026-08-11 11:39:27 CST',
    nodeSummary: '54/54（52 节点出速，美国09/韩国01空测）',
    trafficConsumed: '26.44 GB',
    protocol: 'AnyTLS（6 线程）',
    peakHighlight: '台湾09 134.69MB/s（均速 102.71MB/s）· 新加坡全组均速 80–99.7MB/s',
    summaryNote: '移动宽带下台湾与新加坡线路一致性极佳，10 个新加坡节点平均速率普遍超过 92 MB/s，香港最高 120.94 MB/s。',
    imageSrc: '/images/benchmarks/jilianyun-gx-mobile-2g.jpg',
    width: 471,
    height: 1024,
  },
  {
    id: 'cs-telecom',
    label: '长沙电信 2Gbps',
    ispTag: '电信 2G',
    backend: '长沙电信@2Gbps',
    testedAt: '2026-08-11 11:53:31 CST',
    nodeSummary: '54/54（52 节点出速，美国09/韩国01空测）',
    trafficConsumed: '10.88 GB',
    protocol: 'AnyTLS（6 线程）',
    peakHighlight: '香港05 92.91MB/s · 新加坡02 92.91MB/s（均速 60.95MB/s）',
    summaryNote: '华中电信跨省路由下，香港05 与新加坡02 仍可冲至约 743 Mbps（92.91 MB/s），部分欧美节点方差较联通略大。',
    imageSrc: '/images/benchmarks/jilianyun-cs-telecom-2g.jpg',
    width: 459,
    height: 1024,
  },
  {
    id: 'zj-unicom',
    label: '浙江联通 1Gbps',
    ispTag: '华东联通',
    backend: '浙江联通@1Gbps',
    testedAt: '2026-05-10 14:44:55 CST',
    nodeSummary: '55/55（全部 55 节点均出速，含德国01/韩国01）',
    trafficConsumed: '33.71 GB',
    protocol: 'AnyTLS（6 线程）',
    peakHighlight: '美国09 157.25MB/s · 新加坡04 153.88MB/s · 日本09 TLS RTT 45ms',
    summaryNote: '华东联通测试中几乎全线跑满千兆口上限，新加坡/日本/美国多组均速突破 105–118 MB/s，日本03/09 握手仅 45–51ms。',
    imageSrc: '/images/benchmarks/jilianyun-zj-unicom-1g.jpg',
    width: 463,
    height: 1024,
  },
];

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
  const [activeSpeedId, setActiveSpeedId] = useState<string>(JILIANYUN_SPEEDTESTS[0].id);
  const lightboxRef = useRef<HTMLDialogElement | null>(null);

  const activeSpeed = useMemo(
    () => JILIANYUN_SPEEDTESTS.find((item) => item.id === activeSpeedId) || JILIANYUN_SPEEDTESTS[0],
    [activeSpeedId]
  );

  useEffect(() => {
    const dialog = lightboxRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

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

      {/* 3. 三网多地 SpeedCentre+ 测速实录与实验性说明 */}
      <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="flex items-start gap-2.5">
            <Activity className="h-5 w-5 text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h3 className="text-base font-extrabold text-[var(--text-primary)]">
                极连云三网多地 SpeedCentre+ 节点测速图谱（4 组实测截图）
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                覆盖广东联通、广西移动、长沙电信、浙江联通 54–55 节点测速（速度列原始单位为 MB/s，点击图片可放大查看全表）
              </p>
            </div>
          </div>
          <span className="badge-emerald inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            4 组多运营商原图
          </span>
        </div>

        {/* 运营商切换标签 */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="选择不同运营商测速截图">
          {JILIANYUN_SPEEDTESTS.map((item) => {
            const active = item.id === activeSpeed.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSpeedId(item.id)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-highlight)] text-[var(--accent-highlight-text)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]'
                }`}
              >
                <span>{item.label}</span>
                <span className="rounded bg-black/10 px-1.5 py-0.5 font-mono-num text-[10px]">
                  {item.ispTag}
                </span>
              </button>
            );
          })}
        </div>

        {/* 当前测速详情 + 原图预览 */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 flex flex-col items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3">
            <button
              type="button"
              onClick={() => lightboxRef.current?.showModal()}
              className="group relative w-full max-w-[320px] overflow-hidden rounded-lg border border-[var(--border-strong)] bg-white cursor-zoom-in"
              aria-label={`放大查看极连云 ${activeSpeed.label} 完整测速图`}
            >
              <img
                src={activeSpeed.imageSrc}
                alt={`极连云 ${activeSpeed.backend} SpeedCentre+ 测速截图`}
                width={activeSpeed.width}
                height={activeSpeed.height}
                loading="lazy"
                decoding="async"
                className="w-full h-auto block"
              />
              <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-black/75 px-2.5 py-1 text-[11px] font-bold text-white shadow">
                <Maximize2 className="h-3 w-3" aria-hidden="true" />
                点击高清放大
              </span>
            </button>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <span className="text-sm font-black text-[var(--text-primary)]">{activeSpeed.backend} 测速档案</span>
                <span className="font-mono-num text-xs text-[var(--text-muted)]">{activeSpeed.testedAt}</span>
              </div>

              <dl className="grid gap-2.5 sm:grid-cols-2 text-xs">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                  <dt className="text-[var(--text-muted)]">测试节点概要</dt>
                  <dd className="mt-1 font-bold text-[var(--text-primary)]">{activeSpeed.nodeSummary}</dd>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                  <dt className="text-[var(--text-muted)]">协议与单轮耗流</dt>
                  <dd className="mt-1 font-mono-num font-bold text-[var(--text-primary)]">
                    {activeSpeed.protocol} · {activeSpeed.trafficConsumed}
                  </dd>
                </div>
                <div className="sm:col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
                  <dt className="text-[var(--text-muted)]">高吞吐/低延迟亮点</dt>
                  <dd className="mt-1 font-mono-num font-bold text-[var(--accent-primary)]">{activeSpeed.peakHighlight}</dd>
                </div>
              </dl>

              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                {activeSpeed.summaryNote}
              </p>
            </div>

            {/* 4 张缩略切换条 */}
            <div>
              <div className="text-xs font-bold text-[var(--text-muted)] mb-2">快速切换查看其余运营商批次：</div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {JILIANYUN_SPEEDTESTS.map((item) => {
                  const selected = item.id === activeSpeed.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveSpeedId(item.id)}
                      className={`rounded-lg border p-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-highlight)]/20'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] hover:border-[var(--accent-primary)]'
                      }`}
                    >
                      <div className="text-xs font-extrabold text-[var(--text-primary)] truncate">{item.label}</div>
                      <div className="font-mono-num text-[10px] text-[var(--text-muted)] mt-0.5">
                        {item.testedAt.slice(0, 10)} · {item.trafficConsumed}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-3.5 flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
              <Info className="h-4 w-4 text-[var(--accent-primary)] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1.5">
                <p>
                  <strong>实验性测速边界说明：</strong>上述截图底端注明“本测试为实验性结果，仅供参考”（6 线程并发测速）。不同省市家庭宽带在晚高峰 20:00–23:00 的实际单线程手感仍有差异，建议购买月付后结合自家宽带校验。
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => lightboxRef.current?.showModal()}
                    className="btn-primary px-3 py-1 text-xs min-h-[32px] cursor-pointer"
                  >
                    放大查看当前测速原图
                  </button>
                  <a href="/tools/latency-logger/" className="btn-outline px-3 py-1 text-xs min-h-[32px] no-underline">
                    打开“网络延迟记录工具”自测记档 →
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 原生 Dialog 高清放大查看灯箱 */}
        <dialog
          ref={lightboxRef}
          aria-label={`极连云 ${activeSpeed.backend} 测速原图预览`}
          closedby="any"
          className="m-auto max-w-[94vw] max-h-[92dvh] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 sm:p-4 shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 mb-2.5">
            <span className="text-xs sm:text-sm font-extrabold text-[var(--text-primary)]">
              {activeSpeed.backend}（{activeSpeed.testedAt}）
            </span>
            <form method="dialog">
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-3 py-1 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--accent-primary)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                关闭 (Esc)
              </button>
            </form>
          </div>
          <div className="overflow-auto max-h-[80dvh] rounded-lg border border-[var(--border-subtle)] bg-white">
            <img
              src={activeSpeed.imageSrc}
              alt={`极连云 ${activeSpeed.backend} 完整节点测速原图`}
              width={activeSpeed.width}
              height={activeSpeed.height}
              className="mx-auto max-w-full h-auto block"
            />
          </div>
        </dialog>
      </div>
    </div>
  );
}
