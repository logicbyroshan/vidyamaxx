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
  accentColor: _accentColor,
  showAmbientGlow: _showAmbientGlow = false,
  ...props
}: VFCardProps) {
  return (
    <div
      className={cn(
        "rounded-[4px] border border-slate-200 bg-card text-card-foreground shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] relative flex flex-col hover:border-slate-300 min-w-0",
        className
      )}
      {...props}
    >
      {(title || description || actions) && (
        <div className={cn(
          "relative z-1 flex flex-row items-center justify-between gap-2 px-3 py-2 min-h-[2.375rem] border-b border-slate-200 shrink-0 bg-white rounded-t-[4px]",
          headerBgClassName,
          headerClassName
        )}>
          <div className="min-w-0 flex-1">
            {title && <h3 className="text-[13px] font-bold text-slate-950 tracking-tight leading-snug truncate">{title}</h3>}
            {description && <p className="text-xs text-slate-600 font-medium mt-0.5 leading-snug">{description}</p>}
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
          <div className={cn("relative z-1 flex-1 min-h-0 min-w-0", hasCompoundChild ? "p-0" : "p-3", bodyClassName)}>
            {children}
          </div>
        );
      })()}
    </div>
  );
}

export function VFCardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center justify-between gap-2 px-3 py-2 min-h-[2.375rem] border-b border-slate-200 bg-slate-50 rounded-t-[4px]", className)} {...props} />;
}

export function VFCardTitle({ className, children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3 className={cn("text-sm font-bold leading-snug tracking-tight text-slate-950", className)} {...props}>
      {children}
    </h3>
  );
}

export function VFCardDescription({ className, ...props }: React.HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-xs text-slate-600 leading-normal", className)} {...props} />;
}

export function VFCardContent({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("p-3 text-sm text-foreground space-y-2.5 min-w-0", className)} {...props} />;
}

export function VFCardFooter({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center gap-2 px-3 py-2 border-t border-slate-200 bg-slate-50 rounded-b-[4px]", className)} {...props} />;
}
