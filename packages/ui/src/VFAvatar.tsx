import * as React from 'react';
import { cn } from './utils';

export interface VFAvatarProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string;
  alt?: string;
  fallback: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function VFAvatar({
  src,
  alt = "",
  fallback,
  size = 'md',
  className,
  ...props
}: VFAvatarProps) {
  const [imageError, setImageError] = React.useState(!src);

  React.useEffect(() => {
    setImageError(!src);
  }, [src]);

  const initials = fallback
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const sizeClasses = {
    sm: "h-6 w-6 text-xs",
    md: "h-8 w-8 text-xs",
    lg: "h-10 w-10 text-xs",
    xl: "h-14 w-14 text-base",
  }[size];

  const getBackgroundColor = (str: string) => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const h = Math.abs(hash % 360);
    return `hsl(${h}, 70%, 40%)`;
  };

  return (
    <div
      className={cn(
        "relative flex shrink-0 overflow-hidden rounded-[4px] border border-border/60 select-none bg-muted items-center justify-center font-bold text-white",
        sizeClasses,
        className
      )}
      {...props}
    >
      {!imageError && src ? (
        <img
          src={src}
          alt={alt || fallback}
          className="aspect-square h-full w-full object-cover"
          onError={() => setImageError(true)}
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center"
          style={{ backgroundColor: getBackgroundColor(fallback) }}
        >
          {initials}
        </div>
      )}
    </div>
  );
}

export interface VFPersonPhotoProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onError'> {
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  editable?: boolean;
  onImageError?: () => void;
}

const PHOTO_SIZE_CLASSES: Record<NonNullable<VFPersonPhotoProps['size']>, string> = {
  sm: 'w-9 h-[44px]',
  md: 'w-14 h-[68px]',
  lg: 'w-20 h-[98px]',
  xl: 'w-24 h-[116px]',
};

const LETTER_SIZE_CLASSES: Record<NonNullable<VFPersonPhotoProps['size']>, string> = {
  sm: 'text-xs',
  md: 'text-base',
  lg: 'text-2xl',
  xl: 'text-3xl',
};

/**
 * Crisp 4:5 portrait frame with a clean flat silhouette placeholder and single first letter when no photo is uploaded.
 */
export function VFPersonPhoto({
  src,
  name,
  size = 'sm',
  editable = false,
  onImageError,
  className,
  ...props
}: VFPersonPhotoProps) {
  const [imageError, setImageError] = React.useState(!src);

  React.useEffect(() => {
    setImageError(!src);
  }, [src]);

  const cleanedName = String(name || '')
    .replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.|Prof\.)\s*/i, '')
    .trim();
  const firstLetter = (cleanedName[0] || 'V').toUpperCase();

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-[4px] border border-slate-300 bg-slate-100 select-none flex items-center justify-center',
        PHOTO_SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {!imageError && src ? (
        <img
          src={src}
          alt={name || 'Profile Photo'}
          className="h-full w-full object-cover"
          onError={() => {
            setImageError(true);
            onImageError?.();
          }}
        />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-100">
          <svg
            aria-hidden="true"
            viewBox="0 0 64 76"
            className="pointer-events-none h-full w-full text-slate-300"
          >
            <circle cx="32" cy="24" r="13" fill="#cbd5e1" />
            <path
              d="M8 76c0-18 10.7-30 24-30s24 12 24 30Z"
              fill="#cbd5e1"
            />
          </svg>
          <span
            className={cn(
              'pointer-events-none absolute inset-x-0 bottom-0 flex h-[40%] items-center justify-center font-bold text-slate-700 leading-[1.2]',
              LETTER_SIZE_CLASSES[size]
            )}
          >
            {firstLetter}
          </span>
        </div>
      )}

      {editable && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-secondary/85 text-white text-[10px] font-bold py-0.5 text-center tracking-wide">
          Change
        </div>
      )}
    </div>
  );
}
