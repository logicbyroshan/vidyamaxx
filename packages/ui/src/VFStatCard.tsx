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

const ACCENT_ICON_STYLES: Record<string, string> = {
  blue: "bg-blue-50 text-blue-600 border border-blue-200",
  emerald: "bg-emerald-50 text-emerald-600 border border-emerald-200",
  amber: "bg-amber-50 text-amber-600 border border-amber-200",
  purple: "bg-purple-50 text-purple-600 border border-purple-200",
  rose: "bg-rose-50 text-rose-600 border border-rose-200",
  cyan: "bg-cyan-50 text-cyan-600 border border-cyan-200",
  indigo: "bg-indigo-50 text-indigo-600 border border-indigo-200",
  primary: "bg-orange-50 text-orange-600 border border-orange-200",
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
  const iconAccent = accentColor !== 'none' && accentColor
    ? (ACCENT_ICON_STYLES[accentColor] || ACCENT_ICON_STYLES.primary)
    : "bg-muted/80 text-foreground border border-border";

  return (
    <div
      className={cn(
        "rounded-[4px] border border-border bg-card px-3.5 py-3 min-h-[82px] h-full text-card-foreground flex flex-col justify-center relative overflow-hidden transition-colors duration-150 group min-w-0 shadow-xs hover:border-slate-300",
        className
      )}
      {...props}
    >
      {/* Main Section: Left has Title & Value, Right has Icon Badge */}
      <div className="relative z-1 flex items-center justify-between gap-3 min-w-0 my-auto">
        <div className="flex flex-col gap-1 min-w-0 flex-1">
          {title && (
            <span className="text-xs font-bold text-muted-foreground tracking-normal truncate" title={title}>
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
