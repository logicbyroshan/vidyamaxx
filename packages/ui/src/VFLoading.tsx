import * as React from 'react';
import { cn } from './utils';

// Core skeleton component
export function VFLoadingSkeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-[4px] bg-muted-foreground/15", className)}
      {...props}
    />
  );
}

const COL_WIDTH_PATTERNS = ['w-3/4', 'w-5/6', 'w-2/3', 'w-4/5', 'w-1/2'];

// Table body skeleton rows (use inside existing <tbody> to preserve sticky headers)
export function VFLoadingTableRows({
  rows = 6,
  cols = 4,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} className="bg-white even:bg-slate-50/90">
          {Array.from({ length: cols }).map((_, c) => (
            <td key={c} className="px-2.5 sm:px-3 py-2 sm:py-2.5 align-middle">
              <VFLoadingSkeleton
                className={cn(
                  'h-3.5 rounded-[3px]',
                  COL_WIDTH_PATTERNS[(r + c) % COL_WIDTH_PATTERNS.length]
                )}
              />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

// Table loading skeleton (matches VFTable header/row heights and padding)
export function VFLoadingTable({ rows = 6, cols = 4, className }: { rows?: number; cols?: number; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading table"
      className={cn("w-full border border-border rounded-[4px] bg-card overflow-hidden", className)}
    >
      <table className="w-full border-collapse table-auto">
        <thead className="bg-slate-200 border-b-2 border-border">
          <tr>
            {Array.from({ length: cols }).map((_, i) => (
              <th key={i} className="px-2.5 sm:px-3 py-2 text-left">
                <VFLoadingSkeleton className={cn("h-3 rounded-[2px] bg-slate-400/40", i === 0 ? "w-2/3" : "w-1/2")} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/80">
          <VFLoadingTableRows rows={rows} cols={cols} />
        </tbody>
      </table>
    </div>
  );
}

// Stat card row skeleton (matches VFStatCard min-h-[66px] geometry)
export function VFLoadingStatRow({
  count = 4,
  className,
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading summary metrics"
      className={cn("grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-2 shrink-0", className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-[4px] border border-border bg-card px-3 py-2 min-h-[66px] flex items-center justify-between gap-2.5 shadow-xs"
        >
          <div className="flex flex-col gap-1.5 flex-1 min-w-0">
            <VFLoadingSkeleton className="h-3 w-2/3 rounded-[3px]" />
            <VFLoadingSkeleton className="h-5 w-16 rounded-[3px]" />
          </div>
          <VFLoadingSkeleton className="h-8 w-8 rounded-[4px] shrink-0" />
        </div>
      ))}
    </div>
  );
}

// Compact list row skeleton (matches timetable, homework, tasks, leave, and notification cards)
export function VFLoadingList({
  rows = 4,
  showIcon = true,
  showBadge = true,
  className,
}: {
  rows?: number;
  showIcon?: boolean;
  showBadge?: boolean;
  className?: string;
}) {
  return (
    <div role="status" aria-label="Loading items" className={cn("space-y-1.5", className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[4px] border border-border/70 bg-slate-50/70"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {showIcon && <VFLoadingSkeleton className="h-8 w-8 rounded-[4px] shrink-0" />}
            <div className="space-y-1.5 min-w-0 flex-1">
              <VFLoadingSkeleton
                className={cn("h-3.5 rounded-[3px]", i % 2 === 0 ? "w-3/5" : "w-2/3")}
              />
              <VFLoadingSkeleton
                className={cn("h-3 rounded-[3px]", i % 2 === 0 ? "w-2/5" : "w-1/2")}
              />
            </div>
          </div>
          {showBadge && <VFLoadingSkeleton className="h-5 w-14 rounded-[3px] shrink-0" />}
        </div>
      ))}
    </div>
  );
}

// Card loading skeleton
export function VFLoadingCard({ className }: { className?: string }) {
  return (
    <div className={cn("p-3 border border-border rounded-[4px] bg-card space-y-2.5", className)}>
      <div className="flex gap-2.5 items-center pb-2 border-b border-border/60">
        <VFLoadingSkeleton className="h-7 w-7 rounded-[4px] shrink-0" />
        <VFLoadingSkeleton className="h-4 w-1/3 rounded-[3px]" />
      </div>
      <VFLoadingList rows={3} showIcon={false} />
    </div>
  );
}

// Executive / workspace dashboard skeleton (matches stat row + 72% / 28% split)
export function VFLoadingDashboard({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading dashboard"
      className={cn("flex-1 min-h-0 flex flex-col gap-3 p-3 w-full overflow-hidden", className)}
    >
      <VFLoadingStatRow count={4} />
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3 overflow-hidden">
        <div className="flex-[3] min-w-0 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3 content-start">
          <VFLoadingCard />
          <VFLoadingCard />
          <VFLoadingCard className="md:col-span-2" />
        </div>
        <div className="w-full lg:w-[28%] flex-[1] min-w-0 min-h-0 rounded-[4px] border border-border bg-card overflow-hidden flex flex-col">
          <div className="px-3 py-2 border-b border-border/70 flex items-center justify-between">
            <VFLoadingSkeleton className="h-4 w-24 rounded-[3px]" />
            <VFLoadingSkeleton className="h-5 w-14 rounded-[3px]" />
          </div>
          <div className="p-2.5 flex-1">
            <VFLoadingList rows={5} showIcon={false} showBadge={false} />
          </div>
        </div>
      </div>
    </div>
  );
}

// App shell loading skeleton (matches Sidebar + 56px Header + Dashboard during session check)
export function VFLoadingAppShell({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Verifying session"
      className={cn("w-full min-h-screen bg-background", className)}
    >
      <div className="max-w-[2000px] mx-auto min-w-[1000px] h-screen overflow-hidden flex bg-background">
        {/* Sidebar rail skeleton */}
        <aside className="w-[196px] shrink-0 h-full bg-card border-r-2 border-border flex flex-col">
          <div className="h-[56px] p-[12px] border-b-2 border-border flex items-center gap-2">
            <VFLoadingSkeleton className="h-[32px] w-[32px] rounded-[4px] shrink-0" />
            <VFLoadingSkeleton className="h-4 w-24 rounded-[3px]" />
          </div>
          <div className="p-[12px] border-b border-slate-300">
            <VFLoadingSkeleton className="h-[32px] w-full rounded-[4px]" />
          </div>
          <div className="flex-1 p-[12px] space-y-2 overflow-hidden">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="flex items-center gap-2 h-[30px] px-[6px]">
                <VFLoadingSkeleton className="h-[18px] w-[18px] rounded-[3px] shrink-0" />
                <VFLoadingSkeleton
                  className={cn("h-3.5 rounded-[3px]", i % 3 === 0 ? "w-24" : i % 3 === 1 ? "w-20" : "w-28")}
                />
              </div>
            ))}
          </div>
          <div className="p-[12px] border-t-2 border-border flex items-center gap-2">
            <VFLoadingSkeleton className="h-[30px] w-[30px] rounded-[4px] shrink-0" />
            <div className="space-y-1 flex-1 min-w-0">
              <VFLoadingSkeleton className="h-3 w-20 rounded-[3px]" />
              <VFLoadingSkeleton className="h-2.5 w-14 rounded-[3px]" />
            </div>
          </div>
        </aside>

        {/* Main column skeleton */}
        <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
          <header className="h-[56px] shrink-0 border-b-2 border-border bg-card px-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <VFLoadingSkeleton className="h-8 w-8 rounded-[4px]" />
              <VFLoadingSkeleton className="h-4 w-36 rounded-[3px]" />
            </div>
            <div className="flex items-center gap-2">
              <VFLoadingSkeleton className="h-8 w-44 rounded-[4px]" />
              <VFLoadingSkeleton className="h-8 w-8 rounded-[4px]" />
              <VFLoadingSkeleton className="h-8 w-8 rounded-[4px]" />
            </div>
          </header>
          <VFLoadingDashboard />
        </div>
      </div>
    </div>
  );
}

// Detail profile skeleton (matches back toolbar + identity strip + tabs + 2-col card)
export function VFLoadingDetail({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading details"
      className={cn("space-y-3 p-3 max-w-[2000px] mx-auto w-full", className)}
    >
      <div className="flex items-center justify-between gap-3 p-2.5 rounded-[4px] border border-border bg-card">
        <div className="flex items-center gap-2.5 min-w-0">
          <VFLoadingSkeleton className="h-8 w-20 rounded-[4px]" />
          <VFLoadingSkeleton className="h-5 w-44 rounded-[3px]" />
        </div>
        <VFLoadingSkeleton className="h-8 w-24 rounded-[4px]" />
      </div>
      <div className="p-3 rounded-[4px] border border-border bg-card flex items-center gap-3">
        <VFLoadingSkeleton className="h-14 w-14 rounded-[4px] shrink-0" />
        <div className="space-y-2 flex-1 min-w-0">
          <VFLoadingSkeleton className="h-5 w-48 rounded-[3px]" />
          <VFLoadingSkeleton className="h-3.5 w-72 max-w-full rounded-[3px]" />
        </div>
      </div>
      <div className="flex gap-2 border-b border-border pb-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <VFLoadingSkeleton key={i} className="h-7 w-24 rounded-[4px]" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
        <div className="p-3 rounded-[4px] border border-border bg-card divide-y divide-border/70">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="py-2.5 flex items-center justify-between gap-4">
              <VFLoadingSkeleton className="h-3.5 w-28 rounded-[3px]" />
              <VFLoadingSkeleton className="h-3.5 w-40 rounded-[3px]" />
            </div>
          ))}
        </div>
        <VFLoadingCard />
      </div>
    </div>
  );
}

// Full page skeleton loader
export function VFLoadingPage({ className }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className={cn("space-y-3 p-3 max-w-[2000px] mx-auto w-full", className)}
    >
      <div className="flex justify-between items-center p-2.5 rounded-[4px] border border-border bg-card">
        <div className="flex items-center gap-2.5 min-w-0">
          <VFLoadingSkeleton className="h-8 w-24 rounded-[4px]" />
          <VFLoadingSkeleton className="h-5 w-44 rounded-[3px]" />
        </div>
        <VFLoadingSkeleton className="h-8 w-28 rounded-[4px]" />
      </div>
      <VFLoadingStatRow count={4} />
      <VFLoadingTable rows={6} cols={5} />
    </div>
  );
}
