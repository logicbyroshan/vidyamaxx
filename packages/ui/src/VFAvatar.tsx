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

const SILHOUETTE_TINTS = [
  'from-slate-100 via-slate-100 to-blue-100/80 text-slate-600',
  'from-slate-100 via-slate-100 to-emerald-100/80 text-slate-600',
  'from-slate-100 via-slate-100 to-amber-100/80 text-slate-600',
  'from-slate-100 via-slate-100 to-indigo-100/80 text-slate-600',
];

/**
 * Crisp 4:5 portrait frame with a structured studio-silhouette placeholder when no photo is uploaded.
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

  const cleanWords = String(name || '')
    .replace(/^(Dr\.|Mr\.|Ms\.|Mrs\.|Prof\.)\s*/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const initials =
    cleanWords.length >= 2
      ? `${cleanWords[0][0]}${cleanWords[1][0]}`.toUpperCase()
      : (cleanWords[0]?.slice(0, 2) || 'VF').toUpperCase();

  const tintIdx =
    String(name || '').split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0) %
    SILHOUETTE_TINTS.length;
  const tintClass = SILHOUETTE_TINTS[tintIdx];

  const isCompact = size === 'sm';

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden rounded-[4px] border border-slate-300 bg-slate-100 shadow-2xs select-none flex items-center justify-center',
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
        <div
          className={cn(
            'relative flex h-full w-full flex-col items-center justify-end overflow-hidden bg-gradient-to-b',
            tintClass
          )}
        >
          {/* Subtle top framing guide ring */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-1 rounded-[3px] border border-white/70"
          />

          {/* Clean geometric portrait bust silhouette */}
          <svg
            aria-hidden="true"
            viewBox="0 0 64 76"
            className={cn(
              'pointer-events-none w-full h-full',
              isCompact ? 'opacity-85' : 'opacity-90'
            )}
          >
            <circle cx="32" cy="24" r="11" fill="currentColor" fillOpacity="0.26" />
            <circle cx="32" cy="24" r="9.5" fill="currentColor" fillOpacity="0.52" />
            <path
              d="M12 72c0-13.5 9-22 20-22s20 8.5 20 22"
              fill="currentColor"
              fillOpacity="0.45"
            />
          </svg>

          {/* Compact monogram chip so missing photos stay recognizable */}
          <span
            className={cn(
              'absolute font-mono font-bold leading-none tracking-tight bg-slate-800/90 text-white border border-slate-950/60 shadow-2xs',
              isCompact
                ? 'bottom-0.5 right-0.5 px-1 py-[1px] text-[8.5px] rounded-[2px]'
                : 'bottom-1.5 right-1.5 px-1.5 py-0.5 text-[10px] rounded-[3px]'
            )}
          >
            {initials}
          </span>
        </div>
      )}

      {editable && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-slate-900/75 text-white text-[10px] font-bold py-0.5 text-center tracking-wide">
          Change
        </div>
      )}
    </div>
  );
}
