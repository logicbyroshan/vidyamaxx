import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Search, SlidersHorizontal } from 'lucide-react';
import { cn } from './utils';
import { VFLoadingTable } from './VFLoading';
import { VFEmptyState } from './VFEmptyState';
import { VFButton } from './VFButton';

// Base semantic table wrappers
export interface VFTableProps extends React.HTMLAttributes<HTMLTableElement> {
  containerClassName?: string;
  maxHeight?: string | number;
}

export function VFTable({ className, containerClassName, maxHeight, style, ...props }: VFTableProps) {
  return (
    <div
      className={cn(
        "w-full min-w-full overflow-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden border border-slate-200 rounded-[4px] bg-card shadow-[0_1px_2px_rgba(15,23,42,0.04)]",
        containerClassName
      )}
      style={maxHeight ? { maxHeight, ...style } : style}
    >
      <table className={cn("w-full min-w-full border-collapse text-left text-xs sm:text-sm table-auto", className)} {...props} />
    </div>
  );
}

export function VFTableHead({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("bg-slate-50 border-b border-slate-200 sticky top-0 z-10", className)} {...props} />;
}

export function VFTableBody({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-slate-200/80", className)} {...props} />;
}

export function VFTableRow({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      className={cn(
        "bg-white even:bg-slate-50/50 hover:bg-slate-100/70 transition-colors focus-within:bg-slate-100/70 outline-none",
        className
      )}
      {...props}
    />
  );
}

export interface VFTableHeaderCellProps extends Omit<React.ThHTMLAttributes<HTMLTableCellElement>, 'align'> {
  sticky?: boolean;
  maxWidth?: string | number;
  minWidth?: string | number;
  width?: string | number;
  align?: 'left' | 'center' | 'right' | string;
}

export function VFTableHeaderCell({
  className,
  sticky = true,
  maxWidth,
  minWidth,
  width,
  align,
  style,
  children,
  ...props
}: VFTableHeaderCellProps) {
  const colAlign = align || (
    className?.includes('text-center') ? 'center' :
    className?.includes('text-right') ? 'right' :
    'left'
  );

  const mergedStyle: React.CSSProperties = {
    ...(maxWidth ? { maxWidth: typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth } : {}),
    ...(minWidth ? { minWidth: typeof minWidth === 'number' ? `${minWidth}px` : minWidth } : {}),
    ...(width ? { width: typeof width === 'number' ? `${width}px` : width } : {}),
    ...style,
  };

  return (
    <th
      style={mergedStyle}
      className={cn(
        "px-3 py-2 h-9 align-middle font-bold text-[11px] text-slate-700 uppercase tracking-wider select-none whitespace-nowrap bg-slate-50",
        colAlign === 'center' && "text-center",
        colAlign === 'right' && "text-right",
        colAlign === 'left' && "text-left",
        sticky && "sticky top-0 z-10 border-b border-slate-200",
        className
      )}
      {...props}
    >
      <div
        className={cn(
          "flex items-center gap-1.5",
          colAlign === 'center' && "justify-center",
          colAlign === 'right' && "justify-end",
          colAlign === 'left' && "justify-start"
        )}
      >
        {children}
      </div>
    </th>
  );
}

export interface VFTableCellProps extends Omit<React.TdHTMLAttributes<HTMLTableCellElement>, 'align'> {
  maxWidth?: string | number;
  minWidth?: string | number;
  width?: string | number;
  truncate?: boolean;
  align?: 'left' | 'center' | 'right' | string;
}

export function VFTableCell({
  className,
  maxWidth,
  minWidth,
  width,
  truncate = false,
  align,
  title,
  style,
  children,
  ...props
}: VFTableCellProps) {
  const colAlign = align || (
    className?.includes('text-center') ? 'center' :
    className?.includes('text-right') ? 'right' :
    'left'
  );

  const mergedStyle: React.CSSProperties = {
    ...(maxWidth ? { maxWidth: typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth } : {}),
    ...(minWidth ? { minWidth: typeof minWidth === 'number' ? `${minWidth}px` : minWidth } : {}),
    ...(width ? { width: typeof width === 'number' ? `${width}px` : width } : {}),
    ...style,
  };

  const computedTitle = title ?? (truncate && (typeof children === 'string' || typeof children === 'number') ? String(children) : undefined);

  return (
    <td
      style={mergedStyle}
      title={computedTitle}
      className={cn(
        "px-3 py-2 align-middle text-slate-800 whitespace-nowrap text-[13px] font-medium",
        colAlign === 'center' && "text-center",
        colAlign === 'right' && "text-right",
        colAlign === 'left' && "text-left",
        truncate && "truncate max-w-[220px]",
        className
      )}
      {...props}
    >
      {truncate ? (
        <div
          className={cn("truncate", colAlign === 'center' && "mx-auto text-center")}
          style={maxWidth ? { maxWidth: typeof maxWidth === 'number' ? `${maxWidth}px` : maxWidth } : undefined}
          title={computedTitle}
        >
          {children}
        </div>
      ) : colAlign === 'center' ? (
        <div className="flex items-center justify-center mx-auto">
          {children}
        </div>
      ) : colAlign === 'right' ? (
        <div className="flex items-center justify-end ml-auto">
          {children}
        </div>
      ) : (
        children
      )}
    </td>
  );
}

// VFDataTable: High-level, fail-safe data table component
export interface ColumnDef<T> {
  header: string;
  accessorKey: keyof T | string;
  cell?: (row: T) => React.ReactNode;
  sortable?: boolean;
  className?: string;
  headerClassName?: string;
  maxWidth?: string | number;
  minWidth?: string | number;
  width?: string | number;
  truncate?: boolean;
  align?: 'left' | 'center' | 'right' | string;
  defaultVisible?: boolean;
}

export interface VFPaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  pageSizeOptions?: number[];
  isLoading?: boolean;
  className?: string;
}

export function VFPagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50],
  isLoading = false,
  className,
}: VFPaginationProps) {
  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, currentPage), safeTotalPages);
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = totalItems === 0 ? 0 : Math.min(totalItems, safePage * pageSize);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-1.5 gap-2 shrink-0 text-xs rounded-b-[4px]",
        className
      )}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-[11px] text-muted-foreground font-medium tabular-nums">
          {totalItems === 0 ? (
            '0 records'
          ) : (
            <>
              Showing <span className="font-bold text-foreground">{start}–{end}</span> of{' '}
              <span className="font-bold text-foreground">{totalItems}</span>
            </>
          )}
        </p>
        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-medium">
            <span>Rows</span>
            <select
              value={pageSize}
              disabled={isLoading}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-7 px-1.5 rounded-[4px] border border-slate-300 bg-white text-[11px] font-bold text-foreground font-mono outline-none focus:border-primary cursor-pointer"
            >
              {pageSizeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <VFButton
          variant="outline"
          size="sm"
          className="h-7 px-2 text-[11px]"
          disabled={isLoading || safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
        >
          Prev
        </VFButton>
        <span className="text-[11px] font-mono font-bold text-foreground px-1.5 tabular-nums">
          {safePage} / {safeTotalPages}
        </span>
        <VFButton
          variant="outline"
          size="sm"
          className="h-7 px-2 text-[11px]"
          disabled={isLoading || safePage >= safeTotalPages}
          onClick={() => onPageChange(safePage + 1)}
        >
          Next
        </VFButton>
      </div>
    </div>
  );
}

export interface VFDataTableProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  isLoading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  pagination?: {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    onPageSizeChange?: (pageSize: number) => void;
    pageSizeOptions?: number[];
    totalItems: number;
    pageSize: number;
  };
  defaultPageSize?: number;
  disablePagination?: boolean;
  onSort?: (key: string, direction: 'asc' | 'desc') => void;
  showSearch?: boolean;
  filterPlaceholder?: string;
  onFilterChange?: (value: string) => void;
  topBar?: React.ReactNode;
  leftActions?: React.ReactNode;
  rightActions?: React.ReactNode;
  className?: string;
  tableClassName?: string;
  showColumnToggle?: boolean;
  onRowClick?: (row: T) => void;
}

export function VFDataTable<T extends Record<string, any>>({
  columns,
  data = [],
  isLoading = false,
  emptyTitle = "No records found",
  emptyDescription = "There are no records matching your query.",
  pagination,
  defaultPageSize = 20,
  disablePagination = false,
  onSort,
  showSearch = true,
  filterPlaceholder,
  onFilterChange,
  topBar,
  leftActions,
  rightActions,
  className,
  tableClassName,
  showColumnToggle = true,
  onRowClick,
}: VFDataTableProps<T>) {
  const [sorting, setSorting] = React.useState<Array<{ id: string; desc: boolean }>>([]);
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [clientPage, setClientPage] = React.useState(1);
  const [clientPageSize, setClientPageSize] = React.useState(defaultPageSize);
  const [visibleColumns, setVisibleColumns] = React.useState<string[]>(() =>
    columns.filter((c) => c.defaultVisible !== false).map((c) => String(c.accessorKey))
  );
  const [showColumnDropdown, setShowColumnDropdown] = React.useState(false);

  // Client-side Filtered & Sorted Data Fallback Array
  const processedData = React.useMemo(() => {
    let result = [...(data || [])];
    
    // Global filter search
    if (globalFilter.trim()) {
      const q = globalFilter.toLowerCase();
      result = result.filter((row: any) =>
        Object.values(row).some(
          (val) => val !== null && val !== undefined && String(val).toLowerCase().includes(q)
        )
      );
    }

    // Client-side sorting fallback
    if (sorting.length > 0) {
      const { id, desc } = sorting[0];
      result.sort((a: any, b: any) => {
        const valA = a[id];
        const valB = b[id];
        if (valA < valB) return desc ? 1 : -1;
        if (valA > valB) return desc ? -1 : 1;
        return 0;
      });
    }

    return result;
  }, [data, globalFilter, sorting]);

  const handleFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setGlobalFilter(val);
    setClientPage(1);
    if (onFilterChange) onFilterChange(val);
  };

  // Automatic client pagination fallback when server `pagination` is not supplied.
  const isClientPaginated = !pagination && !disablePagination;
  const clientTotalItems = processedData.length;
  const clientTotalPages = Math.max(1, Math.ceil(clientTotalItems / clientPageSize));
  const safeClientPage = Math.min(Math.max(1, clientPage), clientTotalPages);

  React.useEffect(() => {
    if (isClientPaginated && clientPage > clientTotalPages) {
      setClientPage(clientTotalPages);
    }
  }, [isClientPaginated, clientPage, clientTotalPages]);

  const displayedRows = React.useMemo(() => {
    if (!isClientPaginated) return processedData;
    const startIdx = (safeClientPage - 1) * clientPageSize;
    return processedData.slice(startIdx, startIdx + clientPageSize);
  }, [isClientPaginated, processedData, safeClientPage, clientPageSize]);

  const resolvedPagination = pagination ?? (isClientPaginated ? {
    currentPage: safeClientPage,
    totalPages: clientTotalPages,
    totalItems: clientTotalItems,
    pageSize: clientPageSize,
    onPageChange: setClientPage,
    onPageSizeChange: (nextSize: number) => {
      setClientPageSize(nextSize);
      setClientPage(1);
    },
  } : undefined);

  const toggleColumn = (key: string) => {
    if (visibleColumns.includes(key)) {
      if (visibleColumns.length > 1) {
        setVisibleColumns(visibleColumns.filter((c) => c !== key));
      }
    } else {
      setVisibleColumns([...visibleColumns, key]);
    }
  };

  const activeColumns = columns.filter((col) => visibleColumns.includes(String(col.accessorKey)));

  const hasToolbar = showSearch || showColumnToggle || Boolean(rightActions) || Boolean(leftActions);

  const hasFooter = Boolean(resolvedPagination && !isLoading && (resolvedPagination.totalItems > 0 || processedData.length > 0));

  return (
    <div className={cn("w-full min-w-full flex-1 flex flex-col min-h-0 bg-card border border-slate-200 rounded-[4px] shadow-[0_1px_2px_rgba(15,23,42,0.04)]", className)}>
      {topBar && (
        <div className="px-3 py-2 border-b border-slate-200 bg-card rounded-t-[4px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          {topBar}
        </div>
      )}
      {/* Unified Table Header Command Toolbar */}
      {hasToolbar && (
        <div className={cn("px-3 py-2 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 shrink-0", !topBar && "rounded-t-[4px]")}>
          {showSearch ? (
            <div className="relative max-w-md flex-1">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 z-10 text-slate-700 pointer-events-none" />
              <input
                type="text"
                value={globalFilter}
                onChange={handleFilterChange}
                placeholder={filterPlaceholder || "Search records..."}
                className="w-full pl-9 pr-3.5 h-8 box-border border border-slate-300 rounded-[4px] bg-white hover:border-slate-400 focus:bg-white text-xs leading-[1.25] focus:border-primary focus:outline-none transition-[border-color,background-color] duration-150 text-foreground placeholder:text-slate-500 font-medium"
              />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {leftActions}
            </div>
          )}

          {/* Right Controls: Column Visibility Selector + Action Buttons */}
          {(showColumnToggle || rightActions) && (
            <div className="flex items-center gap-2 shrink-0 ml-auto self-end sm:self-auto">
              {/* Column Visibility Selector Dropdown (Portaled via Radix Popover to avoid clipping & dialog conflicts) */}
              {showColumnToggle && (
                <PopoverPrimitive.Root open={showColumnDropdown} onOpenChange={setShowColumnDropdown}>
                  <PopoverPrimitive.Trigger asChild>
                    <VFButton
                      variant="outline"
                      size="sm"
                      leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
                    >
                      Columns ({activeColumns.length}/{columns.length})
                    </VFButton>
                  </PopoverPrimitive.Trigger>
                  <PopoverPrimitive.Portal>
                    <PopoverPrimitive.Content
                      align="end"
                      sideOffset={4}
                      collisionPadding={8}
                      className="w-56 max-h-[min(18rem,var(--radix-popover-content-available-height))] overflow-y-auto overscroll-contain no-scrollbar bg-popover text-popover-foreground border border-border rounded-[4px] shadow-xl z-[120] p-1 space-y-0.5 animate-scale-in outline-none pointer-events-auto"
                    >
                      <span className="block text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-2 py-1 select-none">
                        Visible Columns
                      </span>
                      {columns.map((c) => {
                        const key = String(c.accessorKey);
                        const isChecked = visibleColumns.includes(key);
                        return (
                          <label
                            key={key}
                            className="flex items-center gap-2 px-2 py-1.5 hover:bg-muted rounded-[2px] text-xs text-popover-foreground cursor-pointer select-none font-medium transition-colors duration-150"
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleColumn(key)}
                              className="rounded-[2px] border-slate-400 text-primary focus:outline-none h-3.5 w-3.5"
                            />
                            <span className="truncate">{c.header}</span>
                          </label>
                        );
                      })}
                    </PopoverPrimitive.Content>
                  </PopoverPrimitive.Portal>
                </PopoverPrimitive.Root>
              )}

              {rightActions}
            </div>
          )}
        </div>
      )}

      {/* Main Scrollable Table Area */}
      <div className={cn("flex-1 overflow-auto no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden w-full min-w-full relative min-h-0 bg-card", !topBar && !hasToolbar && "rounded-t-[4px]", !hasFooter && "rounded-b-[4px]")}>
        {isLoading ? (
          <VFLoadingTable rows={6} cols={activeColumns.length} className="border-0 rounded-none" />
        ) : processedData.length === 0 ? (
          <div className="h-full min-h-[220px] flex items-center justify-center p-6">
            <VFEmptyState
              title={emptyTitle}
              description={emptyDescription}
            />
          </div>
        ) : (
          <table className={cn("w-full min-w-full border-collapse text-left text-xs sm:text-sm table-auto", tableClassName)}>
            <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200">
              <tr>
                {activeColumns.map((col) => {
                  const key = String(col.accessorKey);
                  const sortStatus = sorting.find((s) => s.id === key);
                  const isSortable = col.sortable ?? true;
                  const colAlign = col.align || (
                    col.accessorKey === 'action' || col.accessorKey === 'actions' ? 'center' :
                    col.headerClassName?.includes('text-center') || col.className?.includes('text-center') ? 'center' :
                    col.headerClassName?.includes('text-right') || col.className?.includes('text-right') ? 'right' :
                    'left'
                  );
                  const colStyle: React.CSSProperties = {
                    ...(col.maxWidth ? { maxWidth: typeof col.maxWidth === 'number' ? `${col.maxWidth}px` : col.maxWidth } : {}),
                    ...(col.minWidth ? { minWidth: typeof col.minWidth === 'number' ? `${col.minWidth}px` : col.minWidth } : {}),
                    ...(col.width ? { width: typeof col.width === 'number' ? `${col.width}px` : col.width } : {}),
                  };

                  return (
                    <th
                      key={key}
                      style={colStyle}
                      className={cn(
                        "px-3 py-2 h-9 align-middle font-bold text-[11px] text-slate-700 uppercase tracking-wider select-none whitespace-nowrap bg-slate-50 border-b border-slate-200",
                        colAlign === 'center' && "text-center",
                        colAlign === 'right' && "text-right",
                        colAlign === 'left' && "text-left",
                        isSortable && "cursor-pointer hover:bg-slate-100 transition-colors",
                        col.headerClassName
                      )}
                      onClick={() => {
                        if (!isSortable) return;
                        const isAsc = sortStatus?.id === key && !sortStatus.desc;
                        const nextSort = [{ id: key, desc: isAsc }];
                        setSorting(nextSort);
                        if (onSort) onSort(key, isAsc ? 'asc' : 'desc');
                      }}
                    >
                      <div className={cn(
                        "flex items-center gap-1.5",
                        colAlign === 'center' && "justify-center",
                        colAlign === 'right' && "justify-end",
                        colAlign === 'left' && "justify-start"
                      )}>
                        <span>{col.header}</span>
                        {isSortable && (
                          <span className="text-muted-foreground/80 font-mono text-[10px]">
                            {sortStatus?.id === key ? (sortStatus.desc ? '↓' : '↑') : '↕'}
                          </span>
                        )}
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80">
              {displayedRows.map((row: any, rowIndex: number) => (
                <tr
                  key={row.id || rowIndex}
                  onClick={
                    onRowClick
                      ? (e) => {
                          const target = e.target as HTMLElement | null;
                          if (target?.closest('button, a, input, select, textarea, [role="button"], [data-row-click-ignore]')) {
                            return;
                          }
                          onRowClick(row);
                        }
                      : undefined
                  }
                  className={cn(
                    "bg-white even:bg-slate-50/50 transition-colors focus-within:bg-slate-100/70 outline-none",
                    onRowClick ? "cursor-pointer hover:bg-slate-100/80" : "hover:bg-slate-50"
                  )}
                >
                  {activeColumns.map((col) => {
                    const key = String(col.accessorKey);
                    const rawVal = row[key];
                    const rawString = rawVal !== undefined && rawVal !== null ? String(rawVal) : '';
                    const colAlign = col.align || (
                      col.accessorKey === 'action' || col.accessorKey === 'actions' ? 'center' :
                      col.headerClassName?.includes('text-center') || col.className?.includes('text-center') ? 'center' :
                      col.headerClassName?.includes('text-right') || col.className?.includes('text-right') ? 'right' :
                      'left'
                    );
                    const colStyle: React.CSSProperties = {
                      ...(col.maxWidth ? { maxWidth: typeof col.maxWidth === 'number' ? `${col.maxWidth}px` : col.maxWidth } : {}),
                      ...(col.minWidth ? { minWidth: typeof col.minWidth === 'number' ? `${col.minWidth}px` : col.minWidth } : {}),
                      ...(col.width ? { width: typeof col.width === 'number' ? `${col.width}px` : col.width } : {}),
                    };
                    const isTruncated = col.truncate ?? (!col.cell && rawVal !== undefined);

                    return (
                      <td
                        key={key}
                        style={colStyle}
                        className={cn(
                          "px-3 py-2 align-middle text-slate-800 whitespace-nowrap text-[13px] font-medium",
                          colAlign === 'center' && "text-center",
                          colAlign === 'right' && "text-right",
                          colAlign === 'left' && "text-left",
                          (col.maxWidth || col.truncate) && "truncate",
                          col.className
                        )}
                        title={typeof rawVal === 'string' || typeof rawVal === 'number' ? rawString : undefined}
                      >
                        {col.cell ? (
                          colAlign === 'center' ? (
                            <div
                              className={cn("flex items-center justify-center mx-auto", (col.maxWidth || col.truncate) && "truncate")}
                              style={col.maxWidth ? { maxWidth: typeof col.maxWidth === 'number' ? `${col.maxWidth}px` : col.maxWidth } : undefined}
                              title={typeof rawVal === 'string' || typeof rawVal === 'number' ? rawString : undefined}
                            >
                              {col.cell(row)}
                            </div>
                          ) : colAlign === 'right' ? (
                            <div
                              className={cn("flex items-center justify-end ml-auto", (col.maxWidth || col.truncate) && "truncate")}
                              style={col.maxWidth ? { maxWidth: typeof col.maxWidth === 'number' ? `${col.maxWidth}px` : col.maxWidth } : undefined}
                              title={typeof rawVal === 'string' || typeof rawVal === 'number' ? rawString : undefined}
                            >
                              {col.cell(row)}
                            </div>
                          ) : col.maxWidth || col.truncate ? (
                            <div
                              className="truncate"
                              style={col.maxWidth ? { maxWidth: typeof col.maxWidth === 'number' ? `${col.maxWidth}px` : col.maxWidth } : undefined}
                              title={typeof rawVal === 'string' || typeof rawVal === 'number' ? rawString : undefined}
                            >
                              {col.cell(row)}
                            </div>
                          ) : (
                            col.cell(row)
                          )
                        ) : (
                          <span
                            className={cn(
                              isTruncated && "truncate block max-w-[240px]",
                              colAlign === 'center' && "text-center mx-auto",
                              colAlign === 'right' && "text-right ml-auto"
                            )}
                            style={col.maxWidth ? { maxWidth: typeof col.maxWidth === 'number' ? `${col.maxWidth}px` : col.maxWidth } : undefined}
                            title={rawString}
                          >
                            {rawVal !== undefined && rawVal !== null ? rawString : '—'}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Footer Controls (server or automatic client pagination) */}
      {hasFooter && resolvedPagination && (
        <VFPagination
          currentPage={resolvedPagination.currentPage}
          totalPages={resolvedPagination.totalPages}
          totalItems={resolvedPagination.totalItems || processedData.length}
          pageSize={resolvedPagination.pageSize}
          onPageChange={resolvedPagination.onPageChange}
          onPageSizeChange={resolvedPagination.onPageSizeChange}
          pageSizeOptions={resolvedPagination.pageSizeOptions}
          isLoading={isLoading}
        />
      )}
    </div>
  );
}
