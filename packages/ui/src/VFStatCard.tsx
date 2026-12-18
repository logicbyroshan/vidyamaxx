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

const ACCENT_STYLES: Record<string, { card: string; topBar: string; icon: string }> = {
  blue: {
    card: "bg-gradient-to-br from-blue-50/90 via-white to-white border-blue-200/90 hover:border-blue-300 shadow-xs",
    topBar: "bg-gradient-to-r from-blue-600 via-sky-500 to-transparent",
    icon: "bg-blue-50 text-blue-600 border border-blue-200 shadow-xs",
  },
  emerald: {
    card: "bg-gradient-to-br from-emerald-50/90 via-white to-white border-emerald-200/90 hover:border-emerald-300 shadow-xs",
    topBar: "bg-gradient-to-r from-emerald-600 via-teal-500 to-transparent",
    icon: "bg-emerald-50 text-emerald-600 border border-emerald-200 shadow-xs",
  },
  amber: {
    card: "bg-gradient-to-br from-amber-50/90 via-white to-white border-amber-200/90 hover:border-amber-300 shadow-xs",
    topBar: "bg-gradient-to-r from-amber-500 via-orange-500 to-transparent",
    icon: "bg-amber-50 text-amber-600 border border-amber-200 shadow-xs",
  },
  purple: {
    card: "bg-gradient-to-br from-purple-50/90 via-white to-white border-purple-200/90 hover:border-purple-300 shadow-xs",
    topBar: "bg-gradient-to-r from-purple-600 via-pink-500 to-transparent",
    icon: "bg-purple-50 text-purple-600 border border-purple-200 shadow-xs",
  },
  rose: {
    card: "bg-gradient-to-br from-rose-50/90 via-white to-white border-rose-200/90 hover:border-rose-300 shadow-xs",
    topBar: "bg-gradient-to-r from-rose-600 via-red-500 to-transparent",
    icon: "bg-rose-50 text-rose-600 border border-rose-200 shadow-xs",
  },
  cyan: {
    card: "bg-gradient-to-br from-cyan-50/90 via-white to-white border-cyan-200/90 hover:border-cyan-300 shadow-xs",
    topBar: "bg-gradient-to-r from-cyan-600 via-blue-500 to-transparent",
    icon: "bg-cyan-50 text-cyan-600 border border-cyan-200 shadow-xs",
  },
  indigo: {
    card: "bg-gradient-to-br from-indigo-50/90 via-white to-white border-indigo-200/90 hover:border-indigo-300 shadow-xs",
    topBar: "bg-gradient-to-r from-indigo-600 via-purple-500 to-transparent",
    icon: "bg-indigo-50 text-indigo-600 border border-indigo-200 shadow-xs",
  },
  primary: {
    card: "bg-gradient-to-br from-orange-50/70 via-white to-white border-orange-200/80 hover:border-orange-300 shadow-xs",
    topBar: "bg-gradient-to-r from-orange-500 via-amber-400 to-transparent",
    icon: "bg-orange-50 text-orange-600 border border-orange-200 shadow-xs",
  },
};

const ACCENT_GLOW_COLORS: Record<string, string> = {
  blue: 'rgba(59, 130, 246, 0.06)',
  emerald: 'rgba(16, 185, 129, 0.06)',
  amber: 'rgba(245, 158, 11, 0.06)',
  purple: 'rgba(168, 85, 247, 0.06)',
  rose: 'rgba(244, 63, 94, 0.06)',
  cyan: 'rgba(6, 182, 212, 0.06)',
  indigo: 'rgba(99, 102, 241, 0.06)',
  primary: 'rgba(234, 88, 12, 0.05)',
  none: 'rgba(15, 23, 42, 0.015)',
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
  showTopBar = false,
  className,
  ...props
}: VFStatCardProps) {
  const accent = accentColor !== 'none' && accentColor ? (ACCENT_STYLES[accentColor] || ACCENT_STYLES.primary) : null;
  const glowColor = (accentColor && ACCENT_GLOW_COLORS[accentColor]) || 'rgba(15, 23, 42, 0.015)';

  return (
    <div
      className={cn(
        "rounded-[4px] border bg-card p-3 text-card-foreground flex flex-col justify-center relative overflow-hidden transition-all duration-200 group min-w-0 shadow-xs",
        accent ? accent.card : "border-border hover:border-slate-300",
        className
      )}
      {...props}
    >
      {/* Subtle ambient stat card glow */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-300 opacity-50 group-hover:opacity-90 z-0"
        style={{
          background: `radial-gradient(ellipse 75% 45% at 50% 0%, ${glowColor} 0%, transparent 100%)`,
        }}
        aria-hidden="true"
      />

      {accent && showTopBar && (
        <div className={cn("absolute top-0 left-0 right-0 h-[3.5px] z-1", accent.topBar)} />
      )}
      
      {/* Main Section: Left has Title & Value, Right has Icon Badge */}
      <div className="relative z-1 flex items-center justify-between gap-3 min-w-0 my-auto">
        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
          {title && (
            <span className="text-xs font-bold text-muted-foreground tracking-normal truncate" title={title}>
              {title}
            </span>
          )}
          {isLoading ? (
            <div className="h-8 w-24 bg-muted animate-pulse rounded-[4px] mt-1" />
          ) : (
            <div className="text-2xl sm:text-[26px] font-black tracking-tight text-foreground leading-tight truncate">
              {value}
            </div>
          )}
        </div>

        {icon && (
          <div
            className={cn(
              "h-11 w-11 rounded-[4px] flex items-center justify-center shrink-0 transition-all duration-200 shadow-xs group-hover:scale-105",
              accent ? accent.icon : "bg-muted/80 text-foreground border border-border"
            )}
          >
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}
