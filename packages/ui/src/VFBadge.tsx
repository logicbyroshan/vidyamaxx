import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

const badgeVariants = cva(
  "inline-flex items-center justify-center h-6 px-2.5 text-xs font-bold tracking-normal transition-colors select-none rounded-[4px] leading-none whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "bg-slate-100 text-slate-800 border border-slate-300",
        primary: "bg-orange-100 text-orange-800 border border-orange-300",
        secondary: "bg-cyan-100 text-cyan-800 border border-cyan-300",
        success: "bg-emerald-100 text-emerald-800 border border-emerald-300",
        warning: "bg-amber-100 text-amber-900 border border-amber-300",
        danger: "bg-rose-100 text-rose-800 border border-rose-300",
        info: "bg-sky-100 text-sky-800 border border-sky-300",
        outline: "text-slate-800 border border-input bg-white",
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
