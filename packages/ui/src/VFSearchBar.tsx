import * as React from 'react';
import { cn } from './utils';

export interface VFSearchBarProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'size'> {
  onSearch: (value: string) => void;
  onChange?: (value: string) => void;
  placeholder?: string;
  showShortcut?: boolean;
  size?: 'sm' | 'md';
}

export function VFSearchBar({
  onSearch,
  onChange,
  placeholder = "Search...",
  showShortcut = true,
  size = 'sm',
  className,
  value: propValue,
  ...props
}: VFSearchBarProps) {
  const [value, setValue] = React.useState((propValue as string) || "");
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (propValue !== undefined) {
      setValue(propValue as string);
    }
  }, [propValue]);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement !== inputRef.current &&
          document.activeElement?.tagName !== 'INPUT' &&
          document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setValue(val);
    if (onChange) onChange(val);
    if (onSearch) onSearch(val);
  };

  const handleClear = () => {
    setValue("");
    inputRef.current?.focus();
    if (onChange) onChange("");
    if (onSearch) onSearch("");
  };

  const isSm = size === 'sm';
  return (
    <div className={cn(
      "relative flex items-center w-full max-w-sm rounded-[4px] border border-border bg-white hover:border-slate-300 focus-within:border-primary transition-colors duration-150 shadow-xs box-border",
      isSm ? "h-8" : "h-9",
      className
    )}>
      <div className={cn("absolute text-slate-500 pointer-events-none flex items-center", isSm ? "left-2.5" : "left-3")}>
        <svg className={cn(isSm ? "h-3.5 w-3.5" : "h-4 w-4")} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={handleChange}
        placeholder={placeholder}
        className={cn(
          "w-full h-full bg-transparent border-0 outline-none placeholder:text-muted-foreground/70 text-foreground font-medium",
          isSm ? "pl-8 pr-8 text-xs" : "pl-9 pr-10 text-sm"
        )}
        {...props}
      />
      <div className={cn("absolute flex items-center gap-1", isSm ? "right-2" : "right-2.5")}>
        {value && (
          <button
            type="button"
            onClick={handleClear}
            className="text-muted-foreground hover:text-foreground p-0.5 rounded transition-colors cursor-pointer"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
        {showShortcut && !value && (
          <kbd className="hidden sm:inline-flex h-5 select-none items-center rounded-[3px] border border-border bg-muted px-1.5 font-mono text-[10px] font-bold text-muted-foreground leading-none">
            /
          </kbd>
        )}
      </div>
    </div>
  );
}
