import * as React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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
          "inline-flex h-8 max-w-full box-border items-center gap-0.5 rounded-[4px] border border-border bg-slate-200 p-0.5 overflow-x-auto no-scrollbar shrink-0",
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
                "inline-flex h-full items-center gap-1 rounded-[2px] px-2.5 text-xs font-bold leading-[1.2] transition-[background-color,color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none select-none cursor-pointer whitespace-nowrap shrink-0",
                isActive
                  ? "bg-white text-slate-950 border border-border shadow-xs"
                  : "text-slate-700 hover:text-slate-950 border border-transparent",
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
        <div className="w-full border-b border-border bg-white px-3 flex items-center justify-between shrink-0 sticky top-0 z-20 h-[40px] shadow-2xs">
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
                      <span className="ml-0.5 inline-flex items-center justify-center px-1.5 py-0.5 rounded-[3px] text-[10px] font-mono font-semibold bg-muted text-muted-foreground border border-border leading-[1.2]">
                        {item.badge}
                      </span>
                    )}
                  </span>

                  {/* Clean Bottom Line Indicator */}
                  {isActive && (
                    <motion.div
                      layoutId="activeTabUnderline"
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-foreground z-10"
                      transition={{ type: "spring", stiffness: 500, damping: 35 }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {rightActions && <div className="ml-4 shrink-0 flex items-center gap-2 py-1.5">{rightActions}</div>}
        </div>

        {/* Tab Content (only rendered when active tab actually supplies content) */}
        {activeItem && activeItem.content !== null && activeItem.content !== undefined && (
          <div className={cn("p-3 w-full min-w-0 flex-1", panelClassName)} role="tabpanel">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeId}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                className="space-y-3 w-full"
              >
                {activeItem.content}
              </motion.div>
            </AnimatePresence>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={cn("w-full space-y-2.5", className)} {...props}>
      <div
        className="flex items-center max-w-full overflow-x-auto no-scrollbar border-b border-border gap-4"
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
                <motion.div
                  layoutId="activeTabUnderlineGeneral"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-foreground z-10"
                  transition={{ type: "spring", stiffness: 500, damping: 35 }}
                />
              )}
            </button>
          );
        })}
      </div>

      {hasContent && (
        <div className="w-full" role="tabpanel">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeId}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="w-full"
            >
              {activeItem ? activeItem.content : null}
            </motion.div>
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
