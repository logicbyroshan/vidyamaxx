import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from './utils';

const badgeVariants = cva(
  "inline-flex items-center justify-center font-bold tracking-normal transition-colors select-none rounded-[4px] leading-none whitespace-nowrap box-border",
  {
    variants: {
      variant: {
        default: "bg-slate-100 text-slate-800 border border-slate-300",
        primary: "bg-orange-50 text-orange-900 border border-orange-200",
        secondary: "bg-cyan-50 text-cyan-900 border border-cyan-200",
        success: "bg-emerald-50 text-emerald-900 border border-emerald-200",
        warning: "bg-amber-50 text-amber-900 border border-amber-200",
        danger: "bg-rose-50 text-rose-900 border border-rose-200",
        info: "bg-sky-50 text-sky-900 border border-sky-200",
        outline: "text-slate-800 border border-slate-300 bg-white",
      },
      size: {
        sm: "min-h-[22px] py-0.5 px-2 text-[11px]",
        md: "h-8 py-0 px-2.5 text-xs",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "sm",
    },
  }
);

export interface VFBadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function VFBadge({ className, variant, size, ...props }: VFBadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant, size }), className)} {...props} />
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
        "inline-flex items-center justify-center gap-1 min-h-[22px] py-0.5 px-2 rounded-[4px] border border-slate-200/80 text-[11px] font-semibold leading-[1.2] whitespace-nowrap select-none",
        statusStyles,
        className
      )}
      {...props}
    >
      <span className={cn("h-1.5 w-1.5 rounded-[1px] shrink-0", dotStyles)} />
      {label}
    </span>
  );
}
