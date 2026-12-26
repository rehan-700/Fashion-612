import { BRAND_LOGO_URL } from '../constants';

interface BrandLogoProps {
  variant?: 'header' | 'footer' | 'hero' | 'admin' | 'auth';
  className?: string;
}

export function BrandLogo({ variant = 'header', className = '' }: BrandLogoProps) {
  const sizes: Record<NonNullable<BrandLogoProps['variant']>, string> = {
    header: 'h-12 sm:h-14 w-auto max-w-[160px]',
    footer: 'h-24 sm:h-28 w-auto max-w-[220px]',
    hero: 'h-32 sm:h-40 w-auto max-w-[280px]',
    admin: 'h-14 w-auto max-w-[160px]',
    auth: 'w-full max-w-[260px] h-auto max-h-40',
  };

  return (
    <img
      src={BRAND_LOGO_URL}
      alt="Fashion 612 — Since 2026"
      width={1672}
      height={941}
      loading="eager"
      decoding="sync"
      className={`${sizes[variant]} block mx-auto object-contain select-none ${className}`}
      referrerPolicy="no-referrer"
      draggable={false}
    />
  );
}
