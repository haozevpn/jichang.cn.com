import React, { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

type ThemeMode = 'light dark' | 'light' | 'dark';

export default function ThemeToggle() {
  const [mode, setMode] = useState<ThemeMode>('light dark');
  const [resolvedDark, setResolvedDark] = useState(false);

  useEffect(() => {
    const syncFromStorage = () => {
      try {
        const stored = localStorage.getItem('color-scheme');
        const nextMode: ThemeMode = stored === 'light' || stored === 'dark' ? stored : 'light dark';
        setMode(nextMode);
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (meta) meta.setAttribute('content', nextMode);
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        setResolvedDark(nextMode === 'dark' || (nextMode === 'light dark' && prefersDark));
      } catch {
        // 隐私模式可能禁用 localStorage，降级跟随系统
      }
    };

    syncFromStorage();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onMqChange = () => syncFromStorage();
    mq.addEventListener('change', onMqChange);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      mq.removeEventListener('change', onMqChange);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, []);

  const cycleTheme = () => {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const currentlyDark = mode === 'dark' || (mode === 'light dark' && prefersDark);
    const target = currentlyDark ? 'light' : 'dark';
    const systemMatch = (target === 'dark' && prefersDark) || (target === 'light' && !prefersDark);
    const nextContent: ThemeMode = systemMatch ? 'light dark' : target;

    try {
      if (systemMatch) {
        localStorage.removeItem('color-scheme');
      } else {
        localStorage.setItem('color-scheme', target);
      }
    } catch {
      // 忽略存储限制
    }

    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', nextContent);
    setMode(nextContent);
    setResolvedDark(target === 'dark');
  };

  const labelText = mode === 'light dark' ? `跟随系统 (${resolvedDark ? '深色' : '浅色'})` : mode === 'dark' ? '深色主题' : '浅色主题';

  return (
    <button
      type="button"
      onClick={cycleTheme}
      className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface-subtle)] cursor-pointer min-h-[38px]"
      aria-label={`切换明暗主题，当前为：${labelText}`}
      title={`切换主题（当前：${labelText}）`}
    >
      {mode === 'light dark' ? (
        <Monitor className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
      ) : resolvedDark ? (
        <Moon className="h-4 w-4 text-[var(--accent-highlight)]" aria-hidden="true" />
      ) : (
        <Sun className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
      )}
      <span className="hidden sm:inline">{resolvedDark ? '深松暗色' : '雾白浅色'}</span>
    </button>
  );
}
