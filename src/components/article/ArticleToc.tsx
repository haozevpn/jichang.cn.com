import React, { useEffect, useState } from 'react';
import { ListTree } from 'lucide-react';

export interface TocHeading {
  depth: number;
  slug: string;
  text: string;
}

interface ArticleTocProps {
  headings: TocHeading[];
}

export default function ArticleToc({ headings }: ArticleTocProps) {
  const filtered = headings.filter((h) => h.depth === 2 || h.depth === 3);
  const [activeId, setActiveId] = useState<string>(filtered[0]?.slug || '');

  useEffect(() => {
    if (filtered.length === 0 || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: '-80px 0px -70% 0px', threshold: 0.1 }
    );

    for (const item of filtered) {
      const el = document.getElementById(item.slug);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [filtered]);

  if (filtered.length === 0) return null;

  return (
    <nav aria-label="文章目录导航" className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2.5 mb-3">
        <ListTree className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
        <span className="text-xs font-extrabold tracking-wide uppercase text-[var(--text-primary)]">文章目录</span>
      </div>
      <ul className="space-y-1.5 text-xs list-none p-0 m-0">
        {filtered.map((h) => {
          const active = activeId === h.slug;
          return (
            <li key={h.slug} className={h.depth === 3 ? 'pl-3' : ''}>
              <a
                href={`#${h.slug}`}
                className={`block rounded-md px-2 py-1 leading-snug transition-colors no-underline ${
                  active
                    ? 'bg-[var(--accent-highlight)] text-[var(--accent-highlight-text)] font-bold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                {h.text}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
