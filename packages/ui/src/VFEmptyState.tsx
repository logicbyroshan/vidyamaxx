import * as React from 'react';
import { VFButton } from './VFButton';
import { cn } from './utils';

export interface VFEmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  icon?: React.ReactNode;
  title: string;
  description: string;
  compact?: boolean;
  primaryAction?: {
    label: string;
    onClick: () => void;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export function VFEmptyState({
  icon,
  title,
  description,
  compact = false,
  primaryAction,
  secondaryAction,
  className,
  ...props
}: VFEmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center rounded-[4px] border border-dashed border-border bg-white/60 mx-auto animate-scale-in w-full",
        compact ? "p-5 max-w-none my-0" : "p-8 md:p-10 max-w-md my-4",
        className
      )}
      {...props}
    >
      <div
        className={cn(
          "flex items-center justify-center rounded-[4px] bg-slate-100 border border-border text-muted-foreground",
          compact ? "h-9 w-9 mb-2.5" : "h-11 w-11 mb-3.5"
        )}
      >
        {icon || (
          <svg className={cn(compact ? "h-4 w-4" : "h-5 w-5")} fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0a2 2 0 01-2 2H6a2 2 0 01-2-2m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
          </svg>
        )}
      </div>
      <h3 className={cn("font-bold text-foreground mb-1", compact ? "text-xs" : "text-sm")}>{title}</h3>
      <p className={cn("text-muted-foreground leading-relaxed max-w-sm", compact ? "text-[11px]" : "text-xs mb-4")}>{description}</p>
      
      {(primaryAction || secondaryAction) && (
        <div className="flex items-center gap-2">
          {secondaryAction && (
            <VFButton variant="outline" size="sm" onClick={secondaryAction.onClick}>
              {secondaryAction.label}
            </VFButton>
          )}
          {primaryAction && (
            <VFButton variant="primary" size="sm" onClick={primaryAction.onClick}>
              {primaryAction.label}
            </VFButton>
          )}
        </div>
      )}
    </div>
  );
}
