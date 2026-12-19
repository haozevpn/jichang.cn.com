import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CopyBadgeProps {
  value: string;
  label?: string;
  variant?: 'lime' | 'emerald' | 'outline';
  compact?: boolean;
}

export default function CopyBadge({ value, label, variant = 'lime', compact = false }: CopyBadgeProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const styleMap = {
    lime: 'bg-[var(--accent-highlight)] text-[var(--accent-highlight-text)] border-[color-mix(in_oklab,var(--palette-pine-deep)_20%,transparent)]',
    emerald: 'bg-[var(--accent-primary)] text-[var(--accent-primary-text)] border-transparent',
    outline: 'bg-[var(--bg-surface)] text-[var(--text-primary)] border-[var(--border-strong)] hover:border-[var(--accent-primary)]',
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center gap-2 rounded-md border font-mono-num font-bold transition-transform active:scale-95 cursor-pointer ${
        compact ? 'px-2.5 py-1 text-xs min-h-[30px]' : 'px-3.5 py-1.5 text-sm min-h-[38px]'
      } ${styleMap[variant]}`}
      aria-label={`复制内容 ${value}`}
    >
      <span>{label ? `${label}: ${value}` : value}</span>
      {copied ? (
        <span className="inline-flex items-center gap-1 text-xs">
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          已复制
        </span>
      ) : (
        <Copy className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
      )}
      <span className="visually-hidden" aria-live="polite">
        {copied ? `已复制 ${value} 到剪贴板` : ''}
      </span>
    </button>
  );
}
