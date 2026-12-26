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

const ACCENT_CARD_STYLES: Record<string, string> = {
  blue: "bg-gradient-to-br from-white via-blue-50 to-blue-100/90 border-blue-400 hover:border-blue-600",
  emerald: "bg-gradient-to-br from-white via-emerald-50 to-emerald-100/90 border-emerald-400 hover:border-emerald-600",
  amber: "bg-gradient-to-br from-white via-amber-50 to-amber-100/90 border-amber-400 hover:border-amber-600",
  purple: "bg-gradient-to-br from-white via-purple-50 to-purple-100/90 border-purple-400 hover:border-purple-600",
  rose: "bg-gradient-to-br from-white via-rose-50 to-rose-100/90 border-rose-400 hover:border-rose-600",
  cyan: "bg-gradient-to-br from-white via-cyan-50 to-cyan-100/90 border-cyan-400 hover:border-cyan-600",
  indigo: "bg-gradient-to-br from-white via-indigo-50 to-indigo-100/90 border-indigo-400 hover:border-indigo-600",
  primary: "bg-gradient-to-br from-white via-orange-50 to-orange-100/90 border-orange-400 hover:border-orange-600",
};

const ACCENT_ICON_STYLES: Record<string, string> = {
  blue: "bg-blue-700 text-white border border-blue-900 shadow-xs",
  emerald: "bg-emerald-700 text-white border border-emerald-900 shadow-xs",
  amber: "bg-amber-700 text-white border border-amber-900 shadow-xs",
  purple: "bg-purple-700 text-white border border-purple-900 shadow-xs",
  rose: "bg-rose-700 text-white border border-rose-900 shadow-xs",
  cyan: "bg-cyan-700 text-white border border-cyan-900 shadow-xs",
  indigo: "bg-indigo-700 text-white border border-indigo-900 shadow-xs",
  primary: "bg-orange-700 text-white border border-orange-900 shadow-xs",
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
  const cardSurface = accentColor !== 'none' && accentColor
    ? (ACCENT_CARD_STYLES[accentColor] || ACCENT_CARD_STYLES.primary)
    : "bg-gradient-to-br from-white via-slate-50 to-slate-200/80 border-border hover:border-slate-600";

  const iconAccent = accentColor !== 'none' && accentColor
    ? (ACCENT_ICON_STYLES[accentColor] || ACCENT_ICON_STYLES.primary)
    : "bg-slate-800 text-white border border-slate-950 shadow-xs";

  return (
    <div
      className={cn(
        "rounded-[4px] border px-3.5 py-3 min-h-[82px] h-full text-card-foreground flex flex-col justify-center relative overflow-hidden transition-colors duration-150 group min-w-0 shadow-sm",
        cardSurface,
        className
      )}
      {...props}
    >
      {/* Main Section: Left has Title & Value, Right has Icon Badge */}
      <div className="relative z-1 flex items-center justify-between gap-3 min-w-0 my-auto">
        <div className="flex flex-col gap-1 min-w-0 flex-1">
          {title && (
            <span className="text-xs font-bold text-slate-800 tracking-normal truncate" title={title}>
              {title}
            </span>
          )}
          {isLoading ? (
            <div className="h-7 w-24 bg-muted animate-pulse rounded-[4px]" />
          ) : (
            <div className="text-xl sm:text-2xl font-black tracking-tight text-foreground leading-tight tabular-nums truncate">
              {value}
            </div>
          )}
        </div>

        {icon && (
          <div
            className={cn(
              "h-10 w-10 rounded-[4px] flex items-center justify-center shrink-0 [&>svg]:h-[18px] [&>svg]:w-[18px]",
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
