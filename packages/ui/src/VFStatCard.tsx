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
  blue: "bg-gradient-to-br from-white via-blue-50 to-blue-100 border-blue-500 hover:border-blue-700",
  emerald: "bg-gradient-to-br from-white via-emerald-50 to-emerald-100 border-emerald-500 hover:border-emerald-700",
  amber: "bg-gradient-to-br from-white via-amber-50 to-amber-100 border-amber-500 hover:border-amber-700",
  purple: "bg-gradient-to-br from-white via-purple-50 to-purple-100 border-purple-500 hover:border-purple-700",
  rose: "bg-gradient-to-br from-white via-rose-50 to-rose-100 border-rose-500 hover:border-rose-700",
  cyan: "bg-gradient-to-br from-white via-cyan-50 to-cyan-100 border-cyan-500 hover:border-cyan-700",
  indigo: "bg-gradient-to-br from-white via-indigo-50 to-indigo-100 border-indigo-500 hover:border-indigo-700",
  primary: "bg-gradient-to-br from-white via-orange-50 to-orange-100 border-orange-500 hover:border-orange-700",
};

const ACCENT_ICON_STYLES: Record<string, string> = {
  blue: "bg-blue-700 text-white border border-blue-950/20 shadow-xs",
  emerald: "bg-emerald-700 text-white border border-emerald-950/20 shadow-xs",
  amber: "bg-amber-700 text-white border border-amber-950/20 shadow-xs",
  purple: "bg-purple-700 text-white border border-purple-950/20 shadow-xs",
  rose: "bg-rose-700 text-white border border-rose-950/20 shadow-xs",
  cyan: "bg-cyan-700 text-white border border-cyan-950/20 shadow-xs",
  indigo: "bg-indigo-700 text-white border border-indigo-950/20 shadow-xs",
  primary: "bg-orange-700 text-white border border-orange-950/20 shadow-xs",
  none: "bg-primary text-white border border-orange-800/30 shadow-xs",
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
  const cardSurface =
    accentColor !== 'none' && accentColor
      ? ACCENT_CARD_STYLES[accentColor] || ACCENT_CARD_STYLES.primary
      : "bg-gradient-to-br from-white via-slate-50 to-slate-100 border-slate-300 hover:border-slate-500";

  const iconAccent =
    accentColor !== 'none' && accentColor
      ? ACCENT_ICON_STYLES[accentColor] || ACCENT_ICON_STYLES.primary
      : ACCENT_ICON_STYLES.none;

  return (
    <div
      className={cn(
        "rounded-[4px] border px-3 py-2 min-h-[56px] h-full text-card-foreground flex flex-col justify-center relative overflow-hidden transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group min-w-0 shadow-[0_1px_4px_rgba(15,23,42,0.08)] hover:shadow-[0_2px_8px_rgba(15,23,42,0.12)]",
        cardSurface,
        className
      )}
      {...props}
    >
      {/* Main Section: Left has Title & Value, Right has solid colored Icon Chip */}
      <div className="relative z-1 flex items-center justify-between gap-2.5 min-w-0 my-auto">
        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
          {title && (
            <span className="text-[11px] font-bold text-slate-800 tracking-normal truncate leading-tight" title={title}>
              {title}
            </span>
          )}
          {isLoading ? (
            <div className="h-5 w-16 bg-slate-200/80 animate-pulse rounded-[4px]" />
          ) : (
            <div className="text-lg font-black tracking-tight text-slate-950 leading-none tabular-nums truncate">
              {value}
            </div>
          )}
        </div>

        {icon && (
          <div
            className={cn(
              "h-7 w-7 rounded-[4px] flex items-center justify-center shrink-0 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105 [&>svg]:h-3.5 [&>svg]:w-3.5",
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
