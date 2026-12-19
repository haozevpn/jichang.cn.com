import React, { useEffect, useState } from 'react';
import { GitCompareArrows, Layers, Trash2, X } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import ProviderLogo from '../common/ProviderLogo';

export interface CompareProviderLite {
  slug: string;
  name: string;
  logo?: string | null;
  lineType: string;
  multiplier: string;
  deviceLimit: string;
  startingMonthlyPrice: number | null;
  lowestMonthlyPackagePrice: number | null;
  minCostPerGbMonthly: number | null;
  couponCode: string | null;
  hasUnlimitedTimePlan: boolean;
  refundPolicy?: string;
  riskStatus: string;
}

interface CompareDrawerIslandProps {
  providers: CompareProviderLite[];
}

const STORAGE_KEY = 'jichang_compare_slugs';

export default function CompareDrawerIsland({ providers }: CompareDrawerIslandProps) {
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>(['jilianyun', 'guangnianti']);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setSelectedSlugs(parsed.slice(0, 4));
        }
      }
    } catch {
      // 忽略
    }

    const onToggle = (e: Event) => {
      const slug = (e as CustomEvent<{ slug: string; openDrawer?: boolean }>).detail?.slug;
      const shouldOpen = (e as CustomEvent<{ slug: string; openDrawer?: boolean }>).detail?.openDrawer;
      if (!slug) return;
      setSelectedSlugs((prev) => {
        const exists = prev.includes(slug);
        const next = exists ? prev.filter((s) => s !== slug) : [...prev, slug].slice(-4);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // 忽略
        }
        window.dispatchEvent(new CustomEvent('jichang:compare-updated', { detail: { slugs: next } }));
        return next;
      });
      if (shouldOpen !== false) {
        setOpen(true);
      }
    };

    const onOpenRequest = () => setOpen(true);

    window.addEventListener('jichang:compare-toggle', onToggle);
    window.addEventListener('jichang:open-compare-drawer', onOpenRequest);
    return () => {
      window.removeEventListener('jichang:compare-toggle', onToggle);
      window.removeEventListener('jichang:open-compare-drawer', onOpenRequest);
    };
  }, []);

  const selectedItems = selectedSlugs
    .map((s) => providers.find((p) => p.slug === s))
    .filter((p): p is CompareProviderLite => Boolean(p));

  const removeSlug = (slug: string) => {
    const next = selectedSlugs.filter((s) => s !== slug);
    setSelectedSlugs(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // 忽略
    }
    window.dispatchEvent(new CustomEvent('jichang:compare-updated', { detail: { slugs: next } }));
  };

  const clearAll = () => {
    setSelectedSlugs([]);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([]));
    } catch {
      // 忽略
    }
    window.dispatchEvent(new CustomEvent('jichang:compare-updated', { detail: { slugs: [] } }));
  };

  const compareHref = selectedItems.length > 0
    ? `/compare/?items=${encodeURIComponent(selectedItems.map((i) => i.slug).join(','))}`
    : '/compare/';

  return (
    <MotionConfig reducedMotion="user">
      {/* 右侧固定对比触发胶囊 */}
      <div className="fixed bottom-5 right-4 z-40 sm:right-6">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-ink)] bg-[var(--bg-ink-block)] px-4 py-2.5 text-xs font-bold text-[var(--text-on-ink)] shadow-lg transition-transform hover:-translate-y-0.5 cursor-pointer min-h-[44px]"
          aria-expanded={open}
          aria-controls="compare-side-drawer"
        >
          <GitCompareArrows className="h-4 w-4 text-[var(--accent-highlight)]" aria-hidden="true" />
          <span>套餐对比面板</span>
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-md bg-[var(--accent-highlight)] px-1.5 text-[11px] font-mono-num font-extrabold text-[var(--accent-highlight-text)]">
            {selectedItems.length}
          </span>
        </button>
      </div>

      {/* 右侧滑出套餐对比面板 */}
      <AnimatePresence>
        {open && (
          <motion.aside
            id="compare-side-drawer"
            aria-label="右侧套餐快速对比面板"
            initial={{ x: '100%', opacity: 0.6 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0.6 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-y-0 right-0 z-50 flex w-[min(420px,100vw)] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-ink-block)] px-5 py-4 text-[var(--text-on-ink)]">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[var(--accent-highlight)]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[var(--text-on-ink)]">机场套餐即时对比面板（最多 4 家）</h2>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-ink)] text-[var(--text-on-ink)] hover:bg-[var(--bg-ink-block-elevated)] cursor-pointer"
                aria-label="关闭对比面板"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {selectedItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-6 text-center text-xs text-[var(--text-muted)]">
                  尚未选择任何机场品牌。可在首页索引、排行榜或机场详情页点击“+ 加入对比”添加最多 4 个品牌。
                </div>
              ) : (
                selectedItems.map((item) => (
                  <div
                    key={item.slug}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProviderLogo
                          slug={item.slug}
                          name={item.name}
                          logo={item.logo}
                          size="sm"
                          decorative={true}
                        />
                        <div className="min-w-0">
                          <a
                            href={`/airport/${item.slug}/`}
                            className="text-sm font-extrabold text-[var(--text-primary)] hover:text-[var(--accent-primary)] no-underline block truncate"
                          >
                            {item.name}
                          </a>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)] truncate">{item.lineType}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSlug(item.slug)}
                        className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--status-danger)] cursor-pointer"
                        aria-label={`从对比移出 ${item.name}`}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                    <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[var(--bg-surface)] p-2 border border-[var(--border-subtle)]">
                        <dt className="text-[var(--text-muted)]">起步折合/月</dt>
                        <dd className="mt-0.5 font-mono-num font-bold text-[var(--text-primary)]">
                          {item.startingMonthlyPrice ? `¥${item.startingMonthlyPrice}` : '—'}
                        </dd>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-surface)] p-2 border border-[var(--border-subtle)]">
                        <dt className="text-[var(--text-muted)]">最低每GB成本</dt>
                        <dd className="mt-0.5 font-mono-num font-bold text-[var(--accent-primary)]">
                          {item.minCostPerGbMonthly ? `¥${item.minCostPerGbMonthly}/GB` : '—'}
                        </dd>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-surface)] p-2 border border-[var(--border-subtle)]">
                        <dt className="text-[var(--text-muted)]">节点倍率</dt>
                        <dd className="mt-0.5 font-mono-num font-semibold">{item.multiplier}</dd>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-surface)] p-2 border border-[var(--border-subtle)]">
                        <dt className="text-[var(--text-muted)]">优惠码</dt>
                        <dd className="mt-0.5 font-mono-num font-semibold">
                          {item.couponCode || '无/阶梯折扣'}
                        </dd>
                      </div>
                      <div className="col-span-2 rounded-lg bg-[var(--bg-surface)] p-2 border border-[var(--border-subtle)] flex items-center justify-between gap-2">
                        <span className="text-[var(--text-muted)] shrink-0">并发 / 不限时</span>
                        <span className="font-semibold truncate text-right">
                          {item.deviceLimit} · {item.hasUnlimitedTimePlan ? '支持不限时包' : '无不限时包'}
                        </span>
                      </div>
                      {item.refundPolicy && (
                        <div className="col-span-2 rounded-lg bg-[var(--bg-surface)] p-2 border border-[var(--border-subtle)]">
                          <dt className="text-[var(--text-muted)]">售后/退换规则</dt>
                          <dd className="mt-0.5 text-[11px] text-[var(--text-secondary)] leading-snug">{item.refundPolicy}</dd>
                        </div>
                      )}
                    </dl>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 flex items-center gap-2.5">
              <button
                type="button"
                onClick={clearAll}
                className="btn-outline px-3 text-xs"
              >
                清空
              </button>
              <a href={compareHref} className="btn-primary flex-1 text-xs no-underline">
                前往横向对比器展开全表 ({selectedItems.length})
              </a>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
