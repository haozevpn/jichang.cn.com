import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Command, Search, Server, ShieldAlert, Smartphone, Wrench, X } from 'lucide-react';

export interface SearchFallbackItem {
  id: string;
  type: 'provider' | 'client' | 'tool' | 'article';
  title: string;
  subtitle: string;
  url: string;
  keywords?: string;
}

interface PagefindResult {
  id: string;
  data: () => Promise<{
    url: string;
    meta?: { title?: string };
    excerpt?: string;
  }>;
}

interface SearchModalIslandProps {
  items: SearchFallbackItem[];
}

export default function SearchModalIsland({ items }: SearchModalIslandProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [pagefindResults, setPagefindResults] = useState<Array<{ title: string; url: string; excerpt: string }>>([]);
  const [usingPagefind, setUsingPagefind] = useState(false);

  const openModal = (initialQuery?: string) => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (typeof initialQuery === 'string') {
      setQuery(initialQuery);
    }
    if (!dialog.open) {
      dialog.showModal();
    }
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        const dialog = dialogRef.current;
        if (dialog?.open) {
          dialog.close();
        } else {
          openModal();
        }
      }
    };

    const onCustomOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ query?: string }>).detail;
      openModal(detail?.query);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('jichang:open-search', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('jichang:open-search', onCustomOpen);
    };
  }, []);

  // click-outside fallback (for browsers without closedby="any")
  useEffect(() => {
    const dialog = dialogRef.current;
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

  // Pagefind 查询（在生产构建后可用，dev 模式自动优雅走内置 JSON 检索）
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setPagefindResults([]);
      setUsingPagefind(false);
      return;
    }

    let cancelled = false;
    const runPagefind = async () => {
      try {
        const pagefindUrl = '/pagefind/pagefind.js';
        // 使用 runtime 动态 import 避开 Vite 静态解析报警
        const pf = await (new Function('u', 'return import(u)'))(pagefindUrl);
        if (pf && typeof pf.search === 'function') {
          const searchRes = await pf.search(trimmed);
          const sliced = (searchRes?.results || []).slice(0, 8) as PagefindResult[];
          const hydrated = await Promise.all(
            sliced.map(async (r) => {
              const d = await r.data();
              return {
                title: d.meta?.title || d.url,
                url: d.url,
                excerpt: d.excerpt || '',
              };
            })
          );
          if (!cancelled && hydrated.length > 0) {
            setPagefindResults(hydrated);
            setUsingPagefind(true);
            return;
          }
        }
      } catch {
        // dev 模式或 Pagefind 尚未生成时走本地全量索引
      }
      if (!cancelled) {
        setUsingPagefind(false);
        setPagefindResults([]);
      }
    };

    const timer = setTimeout(runPagefind, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const fallbackMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return items.slice(0, 8);
    }
    return items
      .filter((item) => {
        const hay = `${item.title} ${item.subtitle} ${item.keywords || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 12);
  }, [items, query]);

  const typeBadge = (type: SearchFallbackItem['type']) => {
    switch (type) {
      case 'provider':
        return { text: '机场档案', icon: <Server className="h-3.5 w-3.5" aria-hidden="true" /> };
      case 'client':
        return { text: '客户端', icon: <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> };
      case 'tool':
        return { text: '网络工具', icon: <Wrench className="h-3.5 w-3.5" aria-hidden="true" /> };
      case 'article':
        return { text: '专题/文章', icon: <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" /> };
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="global-search-dialog"
      aria-labelledby="global-search-title"
      closedby="any"
      className="m-auto w-[min(740px,calc(100vw-1.5rem))] max-h-[85dvh] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0 text-[var(--text-primary)] shadow-2xl"
    >
      <div className="flex flex-col max-h-[85dvh]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Search className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h2 id="global-search-title" className="text-sm font-bold tracking-wide">
              机场索引全站检索
            </h2>
          </div>
          <form method="dialog">
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="关闭搜索弹窗"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>关闭</span>
            </button>
          </form>
        </div>

        <div className="border-b border-[var(--border-subtle)] px-4 py-3 sm:px-5 bg-[var(--bg-surface-subtle)]">
          <label htmlFor="global-search-input" className="visually-hidden">
            输入机场名称、套餐价格、客户端软件或网络故障关键词
          </label>
          <div className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3.5 h-5 w-5 text-[var(--text-muted)]" aria-hidden="true" />
            <input
              ref={inputRef}
              id="global-search-input"
              type="text"
              inputMode="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索：极连云 / JLY888 / 小火箭 / Clash Verge / IEPL / 订阅更新失败 / 奈云..."
              className="w-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] py-3 pl-11 pr-20 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)]"
            />
            <span className="pointer-events-none absolute right-3 hidden sm:inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
              回车搜索
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
            <span className="text-[var(--text-muted)] py-0.5">热门检索：</span>
            {['极连云', '光年梯', '不限时', 'Clash', '小火箭', 'IEPL', '奈云'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setQuery(tag)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] cursor-pointer"
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-y-auto p-4 sm:p-5 space-y-2.5" aria-live="polite">
          {usingPagefind && pagefindResults.length > 0 ? (
            <>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pb-1">
                <span>全文检索命中 {pagefindResults.length} 条</span>
                <span className="badge-lime">全站全文检索</span>
              </div>
              {pagefindResults.map((res) => (
                <a
                  key={res.url}
                  href={res.url}
                  onClick={() => dialogRef.current?.close()}
                  className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-subtle)] no-underline"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-[var(--text-primary)]">{res.title}</span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
                  </div>
                  <p
                    className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-2"
                    dangerouslySetInnerHTML={{ __html: res.excerpt }}
                  />
                </a>
              ))}
            </>
          ) : fallbackMatches.length > 0 ? (
            <>
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pb-1">
                <span>{query.trim() ? `结构化索引匹配 ${fallbackMatches.length} 项` : '精选核心索引直达'}</span>
                <span className="badge-emerald">结构化快速检索</span>
              </div>
              {fallbackMatches.map((item) => {
                const badge = typeBadge(item.type);
                return (
                  <a
                    key={item.id}
                    href={item.url}
                    onClick={() => dialogRef.current?.close()}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-subtle)] no-underline"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)] border border-[var(--border-subtle)]">
                          {badge.icon}
                          {badge.text}
                        </span>
                        <span className="font-bold text-sm text-[var(--text-primary)] truncate">{item.title}</span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--text-secondary)] line-clamp-1">{item.subtitle}</p>
                    </div>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--text-muted)] mt-1" aria-hidden="true" />
                  </a>
                );
              })}
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center">
              <p className="text-sm font-semibold text-[var(--text-primary)]">未找到与“{query}”直接匹配的索引项</p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                建议换用品牌中文名（如极连云、光年梯）、客户端名（如 Clash Verge Rev、Shadowrocket）或前往{' '}
                <a href="/airport/" className="underline text-[var(--accent-primary)]">机场大全</a> 查看全库。
              </p>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
