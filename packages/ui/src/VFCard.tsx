import * as React from 'react';
import { cn } from './utils';

export interface VFCardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  headerClassName?: string;
  headerBgClassName?: string;
  bodyClassName?: string;
  topBarClassName?: string;
  accentColor?: 'blue' | 'emerald' | 'amber' | 'purple' | 'rose' | 'cyan' | 'indigo' | 'primary' | 'none';
  showAmbientGlow?: boolean;
}

const ACCENT_GLOW_COLORS: Record<string, string> = {
  blue: 'rgba(59, 130, 246, 0.05)',
  emerald: 'rgba(16, 185, 129, 0.05)',
  amber: 'rgba(245, 158, 11, 0.05)',
  purple: 'rgba(168, 85, 247, 0.05)',
  rose: 'rgba(244, 63, 94, 0.05)',
  cyan: 'rgba(6, 182, 212, 0.05)',
  indigo: 'rgba(99, 102, 241, 0.05)',
  primary: 'rgba(234, 88, 12, 0.04)',
  none: 'rgba(15, 23, 42, 0.015)',
};

export function VFCard({
  title,
  description,
  actions,
  children,
  className,
  headerClassName,
  headerBgClassName,
  bodyClassName,
  topBarClassName: _topBarClassName,
  accentColor,
  showAmbientGlow = true,
  ...props
}: VFCardProps) {
  const glowColor = (accentColor && ACCENT_GLOW_COLORS[accentColor]) || 'rgba(15, 23, 42, 0.015)';

  return (
    <div
      className={cn(
        "rounded-[4px] border border-border bg-card text-card-foreground shadow-[0_1px_4px_rgba(15,23,42,0.08)] transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] relative overflow-hidden flex flex-col group/vfcard hover:border-slate-400 hover:shadow-[0_2px_10px_rgba(15,23,42,0.09)] min-w-0",
        className
      )}
      {...props}
    >
      {/* Subtle ambient card glow across the whole website */}
      {showAmbientGlow && (
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-300 opacity-60 group-hover/vfcard:opacity-90 z-0"
          style={{
            background: `radial-gradient(ellipse 70% 35% at 50% 0%, ${glowColor} 0%, transparent 100%)`,
          }}
          aria-hidden="true"
        />
      )}

      {(title || description || actions) && (
        <div className={cn(
          "relative z-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-2.5 py-1.5 min-h-[2.85rem] border-b border-border shrink-0 bg-slate-100",
          headerBgClassName,
          headerClassName
        )}>
          <div className="min-w-0">
            {title && <h3 className="text-sm font-black text-slate-950 tracking-tight leading-snug">{title}</h3>}
            {description && <p className="text-xs text-slate-700 font-medium mt-0.5 leading-snug">{description}</p>}
          </div>
          {actions && <div className="shrink-0 flex items-center gap-1.5">{actions}</div>}
        </div>
      )}
      {children && (() => {
        const hasCompoundChild = React.Children.toArray(children).some(
          (child) =>
            React.isValidElement(child) &&
            (child.type === VFCardHeader ||
              child.type === VFCardContent ||
              child.type === VFCardFooter)
        );
        return (
          <div className={cn("relative z-1 flex-1 min-h-0 min-w-0", hasCompoundChild ? "p-0" : "p-2", bodyClassName)}>
            {children}
          </div>
        );
      })()}
    </div>
  );
}

export function VFCardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center justify-between gap-2 px-2.5 py-1.5 min-h-[2.85rem] border-b border-border bg-slate-100", className)} {...props} />;
}

export function VFCardTitle({ className, children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn("text-base font-bold leading-none tracking-tight text-foreground", className)} {...props}>
      {children}
    </h3>
  );
}

export function VFCardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-sm text-muted-foreground leading-normal", className)} {...props} />;
}

export function VFCardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-2 text-sm text-foreground space-y-2 min-w-0", className)} {...props} />;
}

export function VFCardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center gap-2 px-3 py-2 border-t border-border bg-slate-100/80", className)} {...props} />;
}
