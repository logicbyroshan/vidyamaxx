import * as React from 'react';
import { cn } from './utils';

export interface VFTabItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  content?: React.ReactNode;
  badge?: string | number;
  disabled?: boolean;
  buttonId?: string;
}

export type TabItem = VFTabItem;

export interface VFTabsProps extends React.HTMLAttributes<HTMLDivElement> {
  items: VFTabItem[];
  defaultTabId?: string;
  activeTabId?: string;
  onTabChange?: (id: string) => void;
  variant?: 'top-bar' | 'underline' | 'pills';
  rightActions?: React.ReactNode;
  panelClassName?: string;
}

export function VFTabs({
  items,
  defaultTabId,
  activeTabId,
  onTabChange,
  variant = 'top-bar',
  rightActions,
  panelClassName,
  className,
  ...props
}: VFTabsProps) {
  const [localActiveTab, setLocalActiveTab] = React.useState<string>(
    defaultTabId || (items[0]?.id ?? '')
  );

  const activeId = activeTabId !== undefined ? activeTabId : localActiveTab;

  const handleTabClick = (id: string, disabled?: boolean) => {
    if (disabled) return;
    if (activeTabId === undefined) {
      setLocalActiveTab(id);
    }
    if (onTabChange) {
      onTabChange(id);
    }
  };

  const activeItem = items.find((item) => item.id === activeId);
  const hasContent = items.some((item) => item.content !== null && item.content !== undefined);

  if (variant === 'pills') {
    const tabList = (
      <div
        role="tablist"
        className={cn(
          "inline-flex h-8 max-w-full box-border items-center gap-0.5 rounded-[4px] border border-slate-200 bg-slate-100 p-0.5 overflow-x-auto no-scrollbar shrink-0",
          !hasContent && !rightActions && className
        )}
        {...(!hasContent && !rightActions ? props : {})}
      >
        {items.map((item) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              id={item.buttonId}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={item.disabled}
              onClick={() => handleTabClick(item.id, item.disabled)}
              className={cn(
                "inline-flex h-full items-center gap-1 rounded-[2px] px-2.5 text-xs font-semibold leading-[1.25] transition-[background-color,color,border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none select-none cursor-pointer whitespace-nowrap shrink-0",
                isActive
                  ? "bg-white text-slate-950 font-bold border border-slate-300 shadow-2xs"
                  : "text-slate-600 hover:text-slate-950 border border-transparent",
                item.disabled && "opacity-40 cursor-not-allowed"
              )}
            >
              {item.icon && (
                <span className={cn("inline-flex items-center shrink-0 [&>svg]:h-3.5 [&>svg]:w-3.5", isActive ? "text-foreground" : "text-muted-foreground")}>
                  {item.icon}
                </span>
              )}
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span className="inline-flex items-center justify-center font-mono text-[10px] px-1.5 py-0.5 rounded-[3px] bg-slate-200/70 text-foreground/80 leading-[1.2]">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );

    if (!hasContent && !rightActions) {
      return tabList;
    }

    return (
      <div className={cn("flex flex-col w-full space-y-2", className)} {...props}>
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          {tabList}
          {rightActions && <div className="flex items-center gap-2 shrink-0">{rightActions}</div>}
        </div>
        {activeItem && activeItem.content !== null && activeItem.content !== undefined && (
          <div className={cn("w-full min-w-0", panelClassName)} role="tabpanel">
            {activeItem.content}
          </div>
        )}
      </div>
    );
  }

  if (variant === 'top-bar') {
    return (
      <div className={cn("flex flex-col w-full bg-transparent", className)} {...props}>
        {/* Top Sub-Navigation Header - Clean open tabs without outer enclosing box */}
        <div className="w-full border-b border-slate-200 bg-white px-3 flex items-center justify-between shrink-0 sticky top-0 z-20 h-[40px]">
          <div
            className="flex items-center gap-4 max-w-full overflow-x-auto no-scrollbar h-full"
            role="tablist"
          >
            {items.map((item) => {
              const isActive = item.id === activeId;
              return (
                <button
                  key={item.id}
                  id={item.buttonId}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  disabled={item.disabled}
                  onClick={() => handleTabClick(item.id, item.disabled)}
                  className={cn(
                    "relative inline-flex items-center gap-1.5 h-full text-xs transition-colors outline-none select-none cursor-pointer whitespace-nowrap shrink-0",
                    isActive
                      ? "text-foreground font-bold"
                      : "text-muted-foreground hover:text-foreground font-semibold",
                    item.disabled && "opacity-40 cursor-not-allowed"
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    {item.icon && (
                      <span className={cn("inline-flex items-center transition-colors [&>svg]:h-3.5 [&>svg]:w-3.5", isActive ? "text-foreground" : "text-muted-foreground")}>
                        {item.icon}
                      </span>
                    )}
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="ml-0.5 inline-flex items-center justify-center px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200 leading-[1.2]">
                        {item.badge}
                      </span>
                    )}
                  </span>

                  {/* Clean Bottom Line Indicator */}
                  {isActive && (
                    <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-foreground z-10" />
                  )}
                </button>
              );
            })}
          </div>

          {rightActions && <div className="ml-4 shrink-0 flex items-center gap-2 py-1.5">{rightActions}</div>}
        </div>

        {/* Tab Content (only rendered when active tab actually supplies content) */}
        {activeItem && activeItem.content !== null && activeItem.content !== undefined && (
          <div className={cn("p-2 w-full min-w-0 flex-1", panelClassName)} role="tabpanel">
            <div className="space-y-2 w-full">
              {activeItem.content}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={cn("w-full space-y-2.5", className)} {...props}>
      <div
        className="flex items-center max-w-full overflow-x-auto no-scrollbar border-b border-slate-200 gap-4"
        role="tablist"
      >
        {items.map((item) => {
          const isActive = item.id === activeId;

          return (
            <button
              key={item.id}
              id={item.buttonId}
              type="button"
              role="tab"
              aria-selected={isActive}
              disabled={item.disabled}
              onClick={() => handleTabClick(item.id, item.disabled)}
              className={cn(
                "relative inline-flex items-center gap-1.5 py-2 text-xs transition-colors outline-none select-none cursor-pointer whitespace-nowrap shrink-0",
                isActive
                  ? "text-foreground font-bold"
                  : "text-muted-foreground hover:text-foreground font-semibold",
                item.disabled && "opacity-40 cursor-not-allowed"
              )}
            >
              <span className="flex items-center gap-1.5">
                {item.icon && (
                  <span className={cn("inline-flex items-center transition-colors [&>svg]:h-3.5 [&>svg]:w-3.5", isActive ? "text-foreground" : "text-muted-foreground")}>
                    {item.icon}
                  </span>
                )}
                <span>{item.label}</span>
              </span>

              {isActive && (
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-foreground z-10" />
              )}
            </button>
          );
        })}
      </div>

      {hasContent && (
        <div className="w-full" role="tabpanel">
          {activeItem ? activeItem.content : null}
        </div>
      )}
    </div>
  );
}
