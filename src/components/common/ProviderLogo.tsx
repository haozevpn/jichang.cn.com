import {
  PROVIDER_LOGO_SIZE_MAP,
  getLogoContainerClasses,
  getLogoImageClasses,
  getProviderInitial,
  type ProviderLogoSize,
} from '../../utils/logo';

interface ProviderLogoProps {
  slug: string;
  name: string;
  logo?: string | null;
  size?: ProviderLogoSize;
  isRisk?: boolean;
  isFlagship?: boolean;
  eager?: boolean;
  decorative?: boolean;
  className?: string;
}

export default function ProviderLogo({
  slug,
  name,
  logo,
  size = 'md',
  isRisk = false,
  isFlagship = false,
  eager = false,
  decorative = false,
  className = '',
}: ProviderLogoProps) {
  const cfg = PROVIDER_LOGO_SIZE_MAP[size];
  const hasLogo = typeof logo === 'string' && logo.length > 0;
  const boxClass = getLogoContainerClasses({ size, hasLogo, isRisk, isFlagship, className });
  const imgClass = getLogoImageClasses(slug, size);
  const initial = getProviderInitial(name);

  return (
    <span className={boxClass} aria-hidden={decorative ? 'true' : undefined}>
      {hasLogo ? (
        <img
          src={logo}
          alt={decorative ? '' : `${name} Logo`}
          width={cfg.px}
          height={cfg.px}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          className={imgClass}
        />
      ) : (
        <span aria-hidden={decorative ? undefined : 'true'}>{initial}</span>
      )}
    </span>
  );
}
