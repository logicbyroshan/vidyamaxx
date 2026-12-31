import * as React from 'react';
import { cn } from './utils';

export interface VFStatCardProps extends React.HTMLAttributes<HTMLDivElement> {
  title?: string;
  value: string | number;
  icon?: React.ReactNode;
  description?: string;
  trend?: 'up' | 'down' | 'neutral';
  trendLabel?: string;
  isLoading?: boolean;
  accentColor?: 'blue' | 'emerald' | 'amber' | 'purple' | 'rose' | 'cyan' | 'indigo' | 'primary' | 'none';
  showTopBar?: boolean;
}

const NEUTRAL_CARD_SURFACE =
  "bg-white border-slate-200 hover:border-slate-300 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-[0_2px_6px_rgba(15,23,42,0.06)]";

const ACCENT_ICON_STYLES: Record<string, string> = {
  blue: "bg-blue-50 text-blue-700 border border-blue-200/80",
  emerald: "bg-emerald-50 text-emerald-700 border border-emerald-200/80",
  amber: "bg-amber-50 text-amber-700 border border-amber-200/80",
  purple: "bg-purple-50 text-purple-700 border border-purple-200/80",
  rose: "bg-rose-50 text-rose-700 border border-rose-200/80",
  cyan: "bg-cyan-50 text-cyan-700 border border-cyan-200/80",
  indigo: "bg-indigo-50 text-indigo-700 border border-indigo-200/80",
  primary: "bg-slate-100 text-slate-700 border border-slate-200",
  none: "bg-slate-100 text-slate-700 border border-slate-200",
};

export function VFStatCard({
  title,
  value,
  icon,
  description: _description,
  trend: _trend,
  trendLabel: _trendLabel,
  isLoading = false,
  accentColor = 'none',
  showTopBar: _showTopBar = false,
  className,
  ...props
}: VFStatCardProps) {
  // Neutralize legacy accentColor/showTopBar top-only borders and gradient washes
  // so every KPI card renders a calm neutral full border on a crisp white surface.
  const iconAccent = (accentColor && ACCENT_ICON_STYLES[accentColor]) || ACCENT_ICON_STYLES.none;

  return (
    <div
      className={cn(
        "rounded-[4px] border px-3 py-2 min-h-[56px] h-full text-card-foreground flex flex-col justify-center relative overflow-hidden transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] min-w-0",
        NEUTRAL_CARD_SURFACE,
        className
      )}
      {...props}
    >
      {/* Main Section: Left has Title & Value, Right has restrained Icon Chip */}
      <div className="relative z-1 flex items-center justify-between gap-2.5 min-w-0 my-auto">
        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
          {title && (
            <span className="text-[11px] font-semibold text-slate-600 tracking-normal truncate leading-tight" title={title}>
              {title}
            </span>
          )}
          {isLoading ? (
            <div className="h-5 w-16 bg-slate-100 animate-pulse rounded-[4px]" />
          ) : (
            <div className="text-lg font-bold tracking-tight text-slate-950 leading-none tabular-nums truncate">
              {value}
            </div>
          )}
        </div>

        {icon && (
          <div
            className={cn(
              "h-7 w-7 rounded-[4px] flex items-center justify-center shrink-0 [&>svg]:h-3.5 [&>svg]:w-3.5",
              iconAccent
            )}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}
