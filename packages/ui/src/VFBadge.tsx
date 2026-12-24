import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

const badgeVariants = cva(
  "inline-flex items-center justify-center h-6 px-2.5 text-xs font-bold tracking-normal transition-colors select-none rounded-[4px] leading-none whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-slate-100 text-slate-700 border border-slate-200",
        primary: "bg-orange-50 text-orange-700 border border-orange-200",
        secondary: "bg-cyan-50 text-cyan-700 border border-cyan-200",
        success: "bg-emerald-50 text-emerald-700 border border-emerald-200",
        warning: "bg-amber-50 text-amber-700 border border-amber-200",
        danger: "bg-rose-50 text-rose-700 border border-rose-200",
        info: "bg-sky-50 text-sky-700 border border-sky-200",
        outline: "text-slate-700 border border-slate-300 bg-white",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface VFBadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function VFBadge({ className, variant, ...props }: VFBadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

// VFStatusChip renders status with dynamic indicator dots
export interface VFStatusChipProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: 'success' | 'warning' | 'error' | 'info' | 'neutral' | string;
  label: string;
}

export function VFStatusChip({ status, label, className, ...props }: VFStatusChipProps) {
  const statusStyles = {
    success: 'bg-success/10 text-success',
    warning: 'bg-warning/10 text-warning',
    error: 'bg-destructive/10 text-destructive',
    danger: 'bg-destructive/10 text-destructive',
    info: 'bg-info/10 text-info',
    neutral: 'bg-muted text-muted-foreground',
  }[status] || 'bg-muted text-muted-foreground';

  const dotStyles = {
    success: 'bg-success',
    warning: 'bg-warning',
    error: 'bg-destructive',
    danger: 'bg-destructive',
    info: 'bg-info',
    neutral: 'bg-muted-foreground/50',
  }[status] || 'bg-muted-foreground/50';

  return (
    <span
      className={cn(
        "inline-flex items-center justify-center gap-1.5 h-6 px-2.5 rounded-[4px] text-xs font-semibold leading-none whitespace-nowrap select-none",
        statusStyles,
        className
      )}
      {...props}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", dotStyles)} />
      {label}
    </span>
  );
}
