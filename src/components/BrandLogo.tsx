import { BRAND_LOGO_URL } from '../constants';

interface BrandLogoProps {
  variant?: 'header' | 'footer' | 'hero' | 'admin' | 'auth';
  className?: string;
}

export function BrandLogo({ variant = 'header', className = '' }: BrandLogoProps) {
  const sizes: Record<NonNullable<BrandLogoProps['variant']>, string> = {
    header: 'h-12 sm:h-14 w-auto',
    footer: 'h-24 sm:h-28 w-auto',
    hero: 'h-32 sm:h-40 w-auto',
    admin: 'h-14 w-auto',
    auth: 'h-36 sm:h-40 w-auto',
  };

  return (
    <img
      src={BRAND_LOGO_URL}
      alt="Fashion 612 — Since 2026"
      className={`${sizes[variant]} object-contain select-none ${className}`}
      referrerPolicy="no-referrer"
      draggable={false}
    />
  );
}
