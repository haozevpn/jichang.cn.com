import React, { useEffect, useState } from 'react';
import { Check, Plus } from 'lucide-react';

interface CompareButtonProps {
  slug: string;
  name: string;
  compact?: boolean;
}

const STORAGE_KEY = 'jichang_compare_slugs';

export default function CompareButton({ slug, name, compact = false }: CompareButtonProps) {
  const [selected, setSelected] = useState(false);

  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) {
          setSelected(slug === 'jilianyun' || slug === 'guangnianti');
          return;
        }
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSelected(parsed.includes(slug));
        }
      } catch {
        setSelected(false);
      }
    };

    sync();
    window.addEventListener('jichang:compare-updated', sync);
    return () => window.removeEventListener('jichang:compare-updated', sync);
  }, [slug]);

  const handleClick = () => {
    window.dispatchEvent(new CustomEvent('jichang:compare-toggle', { detail: { slug, openDrawer: true } }));
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold transition-colors cursor-pointer ${
        compact ? 'px-2.5 py-1 text-xs min-h-[32px]' : 'px-3 py-1.5 text-xs min-h-[38px]'
      } ${
        selected
          ? 'border-[var(--accent-primary)] bg-[color-mix(in_oklab,var(--accent-primary)_14%,transparent)] text-[var(--accent-primary)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]'
      }`}
      aria-pressed={selected}
      aria-label={selected ? `已将 ${name} 加入对比，点击移出` : `将 ${name} 加入对比`}
    >
      {selected ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
      <span>{selected ? '已选对比' : '加入对比'}</span>
    </button>
  );
}
