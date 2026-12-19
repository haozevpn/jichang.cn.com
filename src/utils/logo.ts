export type ProviderLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export const PROVIDER_LOGO_SIZE_MAP: Record<
  ProviderLogoSize,
  {
    px: number;
    boxClass: string;
    containPaddingClass: string;
    textClass: string;
  }
> = {
  xs: {
    px: 22,
    boxClass: 'h-[22px] w-[22px] rounded-md',
    containPaddingClass: 'p-[1px]',
    textClass: 'text-[10px]',
  },
  sm: {
    px: 28,
    boxClass: 'h-7 w-7 rounded-lg',
    containPaddingClass: 'p-[2px]',
    textClass: 'text-xs',
  },
  md: {
    px: 36,
    boxClass: 'h-9 w-9 rounded-xl',
    containPaddingClass: 'p-[2px]',
    textClass: 'text-sm',
  },
  lg: {
    px: 44,
    boxClass: 'h-11 w-11 rounded-xl',
    containPaddingClass: 'p-1',
    textClass: 'text-base',
  },
  xl: {
    px: 56,
    boxClass: 'h-14 w-14 rounded-2xl',
    containPaddingClass: 'p-1',
    textClass: 'text-xl',
  },
};

/** 满版深底/方底图标使用 object-cover 铺满圆角框，其余透明或白底图标使用 bg-white + object-contain 防止边缘裁切 */
const FULL_BLEED_LOGO_SLUGS = new Set([
  'jilianyun',
  'guangnianti',
  'edgex',
  'bianjieyun',
  'huanyuyun',
  'xundavpn',
]);

export function isFullBleedProviderLogo(slug: string): boolean {
  return FULL_BLEED_LOGO_SLUGS.has(slug);
}

export function getProviderInitial(name: string): string {
  const clean = name.trim();
  return clean ? clean.slice(0, 1).toUpperCase() : '?';
}

export function getLogoContainerClasses(options: {
  size: ProviderLogoSize;
  hasLogo: boolean;
  isRisk?: boolean;
  isFlagship?: boolean;
  className?: string;
}): string {
  const cfg = PROVIDER_LOGO_SIZE_MAP[options.size];
  const base = `inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${cfg.boxClass}`;

  if (options.hasLogo) {
    const borderClass = options.isRisk
      ? 'border border-[var(--status-danger)] bg-white'
      : 'border border-[var(--border-strong)] bg-white shadow-[var(--shadow-sm)]';
    return [base, borderClass, options.className].filter(Boolean).join(' ');
  }

  const fallbackClass = options.isRisk
    ? 'border border-[var(--status-danger)] bg-[var(--status-danger-bg)] text-[var(--status-danger)] font-black'
    : options.isFlagship
      ? 'border border-[var(--border-ink)] bg-[var(--accent-highlight)] text-[var(--accent-highlight-text)] font-black'
      : 'border border-[var(--border-ink)] bg-[var(--bg-ink-block)] text-[var(--accent-highlight)] font-black';

  return [base, fallbackClass, cfg.textClass, options.className].filter(Boolean).join(' ');
}

export function getLogoImageClasses(slug: string, size: ProviderLogoSize): string {
  if (isFullBleedProviderLogo(slug)) {
    return 'h-full w-full object-cover block';
  }
  const cfg = PROVIDER_LOGO_SIZE_MAP[size];
  return `h-full w-full object-contain block ${cfg.containPaddingClass}`;
}
