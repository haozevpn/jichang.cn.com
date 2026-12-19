import React, { useState } from 'react';
import { Command, Search, Sparkles } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import AnimatedCounter from '../common/AnimatedCounter';

interface HeroSearchBoxProps {
  activeProvidersCount: number;
  plansCount: number;
  clientsCount: number;
  articlesCount: number;
}

export default function HeroSearchBox({
  activeProvidersCount,
  plansCount,
  clientsCount,
  articlesCount,
}: HeroSearchBoxProps) {
  const [inputValue, setInputValue] = useState('');
  const [focused, setFocused] = useState(false);

  const triggerSearch = (q?: string) => {
    const queryToUse = typeof q === 'string' ? q : inputValue;
    window.dispatchEvent(new CustomEvent('jichang:open-search', { detail: { query: queryToUse } }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerSearch();
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        <motion.form
          onSubmit={handleSubmit}
          initial={{ y: 8 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className={`relative rounded-2xl border-2 bg-[var(--bg-surface)] p-2 transition-all shadow-[var(--shadow-md)] ${
            focused
              ? 'border-[var(--accent-primary)] ring-4 ring-[color-mix(in_oklab,var(--accent-primary)_18%,transparent)]'
              : 'border-[var(--border-strong)]'
          }`}
        >
          <label htmlFor="hero-super-search" className="visually-hidden">
            搜索机场名称、套餐价格、客户端或网络问题
          </label>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative flex-1 flex items-center">
              <Search
                className={`absolute left-4 h-5 w-5 transition-colors ${
                  focused ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                }`}
                aria-hidden="true"
              />
              <input
                id="hero-super-search"
                type="search"
                value={inputValue}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="输入关键词检索：极连云 / IEPL专线 / 不限时 / Clash Verge / 小火箭 / 晚高峰卡顿..."
                className="w-full rounded-xl bg-transparent py-3.5 pl-12 pr-4 text-sm sm:text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 px-1 sm:pr-1">
              <button type="submit" className="btn-primary btn-magnetic w-full sm:w-auto px-6 py-3 text-sm">
                <Sparkles className="h-4 w-4 text-[var(--accent-highlight)]" aria-hidden="true" />
                <span>检索全站索引</span>
              </button>
            </div>
          </div>
        </motion.form>

        {/* 快速搜索标签 */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[var(--text-muted)]">高频索引直达：</span>
          {[
            { label: '极连云 JLY888', q: '极连云' },
            { label: '光年梯', q: '光年梯' },
            { label: '¥10以内入门', q: '便宜' },
            { label: '不限时流量包', q: '不限时' },
            { label: 'Clash Verge Rev', q: 'Clash Verge' },
            { label: '小火箭 Shadowrocket', q: 'Shadowrocket' },
            { label: '奈云跑路避雷', q: '奈云' },
          ].map((chip) => (
            <button
              key={chip.label}
              type="button"
              onClick={() => triggerSearch(chip.q)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* 关键数据规模实时指标条 */}
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <dt className="text-xs text-[var(--text-muted)]">在营收录机场品牌</dt>
            <dd className="mt-1 text-2xl font-black text-[var(--text-primary)]">
              <AnimatedCounter value={activeProvidersCount} suffix=" 家" />
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <dt className="text-xs text-[var(--text-muted)]">统一核验公开套餐</dt>
            <dd className="mt-1 text-2xl font-black text-[var(--accent-primary)]">
              <AnimatedCounter value={plansCount} suffix=" 档" />
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <dt className="text-xs text-[var(--text-muted)]">开源/正版客户端档案</dt>
            <dd className="mt-1 text-2xl font-black text-[var(--text-primary)]">
              <AnimatedCounter value={clientsCount} suffix=" 款" />
            </dd>
          </div>
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
            <dt className="text-xs text-[var(--text-muted)]">深度评测与排障百科</dt>
            <dd className="mt-1 text-2xl font-black text-[var(--text-primary)]">
              <AnimatedCounter value={articlesCount} suffix=" 篇" />
            </dd>
          </div>
        </dl>
      </div>
    </MotionConfig>
  );
}
