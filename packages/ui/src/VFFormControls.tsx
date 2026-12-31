import * as React from 'react';
import { cn } from './utils';
import { ChevronDown, Calendar as CalendarIcon, ChevronLeft, ChevronRight, Check } from 'lucide-react';

import * as SelectPrimitive from '@radix-ui/react-select';
import * as PopoverPrimitive from '@radix-ui/react-popover';

// Helper component for form labels
export const VFFormLabel = ({ children, htmlFor, className, required }: { children: React.ReactNode; htmlFor?: string; className?: string; required?: boolean }) => (
  <label htmlFor={htmlFor} className={cn("block text-[11px] font-semibold text-slate-700 tracking-wide leading-tight mb-1 select-none", className)}>
    {children}
    {required && <span className="text-destructive ml-0.5">*</span>}
  </label>
);

// Helper component for form error messages
export const VFFormError = ({ children }: { children?: React.ReactNode }) => {
  if (!children) return null;
  return <p className="mt-1 text-xs text-destructive font-medium animate-fade-in">{children}</p>;
};

// Helper component for field descriptions
export const VFFormDescription = ({ children }: { children?: React.ReactNode }) => {
  if (!children) return null;
  return <p className="mt-1 text-xs text-muted-foreground">{children}</p>;
};

// VFInput component
export interface VFInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const VFInput = React.forwardRef<HTMLInputElement, VFInputProps>(
  ({ className, label, description, error, required, leftIcon, rightIcon, type = "text", id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full">
        {label && <VFFormLabel htmlFor={inputId} required={required}>{label}</VFFormLabel>}
        <div className="relative flex items-center w-full">
          {leftIcon && (
            <div className="absolute left-3 z-10 flex items-center pointer-events-none text-slate-600">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            type={type}
            ref={ref}
            className={cn(
              "flex h-8 min-h-0 box-border w-full rounded-[4px] border border-slate-300 bg-white px-2.5 py-1 text-sm leading-[1.25] text-slate-900 placeholder:text-slate-400 hover:border-slate-400 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary/20 disabled:cursor-default disabled:bg-slate-50 disabled:text-slate-800 disabled:border-slate-200 disabled:opacity-100 transition-[border-color,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]",
              leftIcon && "pl-9",
              rightIcon && "pr-9",
              error && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
              className
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3 z-10 flex items-center pointer-events-none text-slate-600">
              {rightIcon}
            </div>
          )}
        </div>
        <VFFormDescription>{description}</VFFormDescription>
        <VFFormError>{error}</VFFormError>
      </div>
    );
  }
);
VFInput.displayName = "VFInput";

// VFTextarea component
export interface VFTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
}

export const VFTextarea = React.forwardRef<HTMLTextAreaElement, VFTextareaProps>(
  ({ className, label, description, error, required, id, ...props }, ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;

    return (
      <div className="w-full">
        {label && <VFFormLabel htmlFor={inputId} required={required}>{label}</VFFormLabel>}
        <textarea
          id={inputId}
          ref={ref}
          className={cn(
            "flex min-h-[60px] w-full rounded-[4px] border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-400 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-1 focus-visible:ring-primary/20 disabled:cursor-default disabled:bg-slate-50 disabled:text-slate-800 disabled:border-slate-200 disabled:opacity-100 transition-[border-color,background-color,box-shadow] duration-150",
            error && "border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20",
            className
          )}
          {...props}
        />
        <VFFormDescription>{description}</VFFormDescription>
        <VFFormError>{error}</VFFormError>
      </div>
    );
  }
);
VFTextarea.displayName = "VFTextarea";

// Option interface for custom dropdowns
export interface VFSelectOption {
  label: string;
  value: string | number;
  disabled?: boolean;
}

export interface VFSelectProps {
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
  options: VFSelectOption[];
  value?: string | number;
  defaultValue?: string | number;
  placeholder?: string;
  onChange?: (e: { target: { value: string | number } }) => void;
  className?: string;
  wrapperClassName?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  leftIcon?: React.ReactNode;
}

const VF_EMPTY_SELECT_VALUE = '__vf_empty__';

export const VFSelect = React.forwardRef<HTMLDivElement, VFSelectProps>(
  ({ className, wrapperClassName, label, description, error, required, options, value, defaultValue, placeholder = "Select...", onChange, disabled, size = 'md', leftIcon, id, name }, _ref) => {
    const generatedId = React.useId();
    const selectId = id || generatedId;
    const hasEmptyOption = React.useMemo(
      () => options.some((opt) => String(opt.value) === ''),
      [options]
    );
    const toRadixValue = React.useCallback(
      (raw: string | number | undefined) => {
        if (raw === undefined) return '';
        const str = String(raw);
        if (str === '' && hasEmptyOption) return VF_EMPTY_SELECT_VALUE;
        return str;
      },
      [hasEmptyOption]
    );
    const fromRadixValue = React.useCallback(
      (val: string) => (val === VF_EMPTY_SELECT_VALUE ? '' : val),
      []
    );
    const [internalValue, setInternalValue] = React.useState<string>(() =>
      value !== undefined
        ? toRadixValue(value)
        : defaultValue !== undefined
        ? toRadixValue(defaultValue)
        : ''
    );

    React.useEffect(() => {
      if (value !== undefined) {
        setInternalValue(toRadixValue(value));
      }
    }, [value, toRadixValue]);

    const handleValueChange = (val: string) => {
      setInternalValue(val);
      if (onChange) {
        onChange({ target: { value: fromRadixValue(val) } });
      }
    };

    // Detect if width or sizing classes were passed in className or wrapperClassName
    const widthMatch = className ? className.match(/\b(?:sm:|md:|lg:|xl:)?(?:w-|min-w-|max-w-)[^\s]+/g) : null;
    const widthClasses = widthMatch ? widthMatch.join(' ') : '';

    const isExplicitSmall = size === 'sm' || Boolean(className && /\bh-8\b/.test(className));
    const isExplicitLarge = size === 'lg' || Boolean(className && /\bh-(?:9|10)\b/.test(className));
    const computedSize = isExplicitSmall ? 'sm' : isExplicitLarge ? 'lg' : size;
    const nativeValue = fromRadixValue(internalValue);

    return (
      <div
        className={cn(
          "w-full relative",
          widthClasses,
          wrapperClassName
        )}
      >
        {label && <VFFormLabel htmlFor={selectId} required={required}>{label}</VFFormLabel>}
        {name && hasEmptyOption && (
          <input type="hidden" name={name} value={nativeValue} />
        )}
        
        <SelectPrimitive.Root
          value={internalValue}
          defaultValue={defaultValue !== undefined ? toRadixValue(defaultValue) : undefined}
          onValueChange={handleValueChange}
          disabled={disabled}
          name={name && !hasEmptyOption ? name : undefined}
          required={required}
        >
          <SelectPrimitive.Trigger
            id={selectId}
            className={cn(
              "flex w-full items-center justify-between rounded-[4px] border border-slate-300 bg-white text-slate-900 font-medium outline-none transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer hover:border-slate-400 data-[state=open]:border-primary data-[state=open]:ring-1 data-[state=open]:ring-primary/20 box-border",
              computedSize === 'lg' ? "h-9 min-h-0 px-3 text-sm leading-[1.25]" : "h-8 min-h-0 px-2.5 text-xs leading-[1.25]",
              error && "border-destructive",
              disabled && "cursor-default bg-slate-50 text-slate-800 border-slate-200 opacity-100 hover:border-slate-200",
              className
            )}
          >
            <div className="flex items-center gap-2 truncate flex-1 text-left min-w-0">
              {leftIcon && <span className="shrink-0 text-muted-foreground">{leftIcon}</span>}
              <span className="truncate">
                <SelectPrimitive.Value placeholder={placeholder} />
              </span>
            </div>
            <SelectPrimitive.Icon asChild>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform duration-150 ml-1.5" />
            </SelectPrimitive.Icon>
          </SelectPrimitive.Trigger>

          <SelectPrimitive.Portal>
            <SelectPrimitive.Content
              className="z-[120] min-w-[var(--radix-select-trigger-width)] max-w-[min(28rem,var(--radix-select-content-available-width))] overflow-hidden rounded-[4px] border border-border bg-popover p-1 shadow-xl animate-scale-in text-sm text-popover-foreground origin-[var(--radix-select-content-transform-origin)]"
              position="popper"
              sideOffset={4}
              collisionPadding={8}
            >
              <SelectPrimitive.Viewport className="p-0.5 max-h-[min(16rem,var(--radix-select-content-available-height))] overflow-y-auto overscroll-contain no-scrollbar">
                {options.map((opt) => {
                  const rawStr = String(opt.value);
                  const radixItemValue = rawStr === '' ? VF_EMPTY_SELECT_VALUE : rawStr;
                  return (
                    <SelectPrimitive.Item
                      key={radixItemValue}
                      value={radixItemValue}
                      disabled={opt.disabled}
                      className="relative flex w-full select-none items-center justify-between rounded-[2px] px-2.5 py-1.5 text-sm font-medium outline-none cursor-pointer data-[highlighted]:bg-muted data-[highlighted]:text-foreground data-[state=checked]:bg-primary/10 data-[state=checked]:text-primary data-[state=checked]:font-bold data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed transition-colors"
                    >
                      <SelectPrimitive.ItemText>{opt.label}</SelectPrimitive.ItemText>
                      <SelectPrimitive.ItemIndicator>
                        <Check className="h-3.5 w-3.5 text-primary shrink-0 ml-1.5" />
                      </SelectPrimitive.ItemIndicator>
                    </SelectPrimitive.Item>
                  );
                })}
              </SelectPrimitive.Viewport>
            </SelectPrimitive.Content>
          </SelectPrimitive.Portal>
        </SelectPrimitive.Root>

        <VFFormDescription>{description}</VFFormDescription>
        <VFFormError>{error}</VFFormError>
      </div>
    );
  }
);
VFSelect.displayName = "VFSelect";

function parseLocalDate(raw?: string): Date {
  if (!raw) return new Date();
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (parts) {
    const parsed = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
    if (!isNaN(parsed.getTime())) return parsed;
  }
  const fallback = new Date(raw);
  return isNaN(fallback.getTime()) ? new Date() : fallback;
}

function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// VFDatePicker Component (Custom Calendar Popover portaled with viewport-aware placement)
export interface VFDatePickerProps {
  label?: string;
  description?: string;
  error?: string;
  required?: boolean;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  onChange?: (e: { target: { value: string } }) => void;
  className?: string;
  id?: string;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const VFDatePicker = React.forwardRef<HTMLDivElement, VFDatePickerProps>(
  ({ className, label, description, error, required, value, defaultValue, placeholder = "Select date...", onChange, disabled, size = 'md', id }, _ref) => {
    const generatedId = React.useId();
    const inputId = id || generatedId;
    const [isOpen, setIsOpen] = React.useState(false);
    const [selectedDate, setSelectedDate] = React.useState<string>(value !== undefined ? value : (defaultValue ?? ""));

    // Current view month & year in calendar popover
    const [viewDate, setViewDate] = React.useState<Date>(() => parseLocalDate(selectedDate));

    React.useEffect(() => {
      if (value !== undefined) {
        setSelectedDate(value);
        if (value) {
          setViewDate(parseLocalDate(value));
        }
      }
    }, [value]);

    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const dayNames = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

    const handlePrevMonth = () => {
      setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1));
    };

    const handleNextMonth = () => {
      setViewDate(new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1));
    };

    const handleSelectDay = (day: number) => {
      const formattedMonth = String(viewDate.getMonth() + 1).padStart(2, '0');
      const formattedDay = String(day).padStart(2, '0');
      const formattedDateStr = `${viewDate.getFullYear()}-${formattedMonth}-${formattedDay}`;

      setSelectedDate(formattedDateStr);
      setIsOpen(false);
      if (onChange) {
        onChange({ target: { value: formattedDateStr } });
      }
    };

    const handleToday = () => {
      const today = new Date();
      const formattedDateStr = formatLocalDate(today);
      setViewDate(today);
      setSelectedDate(formattedDateStr);
      setIsOpen(false);
      if (onChange) {
        onChange({ target: { value: formattedDateStr } });
      }
    };

    const handleClear = () => {
      setSelectedDate("");
      setIsOpen(false);
      if (onChange) {
        onChange({ target: { value: "" } });
      }
    };

    // Calculate calendar grid days
    const year = viewDate.getFullYear();
    const month = viewDate.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();
    const todayStr = formatLocalDate(new Date());

    return (
      <div className="w-full relative">
        {label && <VFFormLabel htmlFor={inputId} required={required}>{label}</VFFormLabel>}

        <PopoverPrimitive.Root open={isOpen} onOpenChange={(next) => !disabled && setIsOpen(next)}>
          <PopoverPrimitive.Trigger asChild>
            {/* Input Trigger Button - Matched height, border, and radius with VFInput & VFSelect */}
            <button
              id={inputId}
              type="button"
              disabled={disabled}
              className={cn(
                "flex w-full items-center justify-between rounded-[4px] border border-slate-300 bg-white text-slate-900 font-medium outline-none transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer hover:border-slate-400 box-border leading-[1.25]",
                size === 'lg' ? "h-9 min-h-0 px-3 py-1 text-sm" : "h-8 min-h-0 px-2.5 py-1 text-xs",
                isOpen && "border-primary ring-1 ring-primary/20",
                error && "border-destructive",
                disabled && "cursor-default bg-slate-50 text-slate-800 border-slate-200 opacity-100 hover:border-slate-200",
                className
              )}
            >
              <div className="flex items-center gap-2 truncate min-w-0">
                <CalendarIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                <span className={cn("truncate", !selectedDate && "text-slate-400 font-normal")}>
                  {selectedDate || placeholder}
                </span>
              </div>
              <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground shrink-0 transition-transform duration-150 ml-1.5", isOpen && "rotate-180 text-foreground")} />
            </button>
          </PopoverPrimitive.Trigger>

          <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content
              align="start"
              sideOffset={4}
              collisionPadding={8}
              className="z-[120] w-64 rounded-[4px] border border-border bg-popover text-popover-foreground p-3 shadow-xl animate-scale-in outline-none pointer-events-auto"
            >
              {/* Month / Year Header Navigator */}
              <div className="flex items-center justify-between mb-2.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="h-6 w-6 rounded-[4px] border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-slate-100 transition-colors cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-bold text-foreground tracking-wide">
                  {monthNames[month]} {year}
                </span>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="h-6 w-6 rounded-[4px] border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-slate-100 transition-colors cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Days of Week Header */}
              <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
                {dayNames.map((d) => (
                  <div key={d} className="text-xs font-semibold text-muted-foreground uppercase py-0.5">
                    {d}
                  </div>
                ))}
              </div>

              {/* Calendar Days Grid */}
              <div className="grid grid-cols-7 gap-0.5 text-center">
                {Array.from({ length: firstDayIndex }).map((_, i) => (
                  <div key={`empty-${i}`} className="h-6" />
                ))}

                {Array.from({ length: totalDays }).map((_, i) => {
                  const day = i + 1;
                  const formattedMonth = String(month + 1).padStart(2, '0');
                  const formattedDay = String(day).padStart(2, '0');
                  const dateStr = `${year}-${formattedMonth}-${formattedDay}`;
                  const isSelected = dateStr === selectedDate;
                  const isToday = todayStr === dateStr;

                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => handleSelectDay(day)}
                      className={cn(
                        "h-[26px] w-[26px] rounded-[2px] text-xs font-medium flex items-center justify-center transition-colors duration-100 mx-auto select-none cursor-pointer",
                        isSelected
                          ? "bg-primary text-primary-foreground font-bold shadow-xs"
                          : isToday
                          ? "border border-primary/60 text-primary font-bold hover:bg-orange-50"
                          : "text-foreground/90 hover:bg-slate-100 hover:text-foreground"
                      )}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>

              {/* Action Footer Buttons */}
              <div className="flex items-center justify-between pt-2.5 mt-2.5 border-t border-border/50 text-xs">
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-muted-foreground hover:text-destructive font-medium transition-colors cursor-pointer"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={handleToday}
                  className="text-primary font-semibold hover:underline transition-colors cursor-pointer"
                >
                  Today
                </button>
              </div>
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>

        <VFFormDescription>{description}</VFFormDescription>
        <VFFormError>{error}</VFFormError>
      </div>
    );
  }
);
VFDatePicker.displayName = "VFDatePicker";

// VFCheckbox Component
export interface VFCheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
  error?: string;
}

export const VFCheckbox = React.forwardRef<HTMLInputElement, VFCheckboxProps>(
  ({ className, label, description, error, id, ...props }, ref) => {
    const generatedId = React.useId();
    const checkboxId = id || generatedId;

    return (
      <div className="flex flex-col">
        <div className="flex items-start gap-2.5">
          <div className="flex items-center h-5">
            <input
              id={checkboxId}
              type="checkbox"
              ref={ref}
              className={cn(
                "h-3.5 w-3.5 rounded-[2px] border-slate-400 text-primary cursor-pointer transition-colors bg-white focus:outline-none",
                error && "border-destructive",
                className
              )}
              {...props}
            />
          </div>
          <div className="text-xs">
            <label htmlFor={checkboxId} className="font-medium text-foreground cursor-pointer select-none">
              {label}
            </label>
            {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
          </div>
        </div>
        <VFFormError>{error}</VFFormError>
      </div>
    );
  }
);
VFCheckbox.displayName = "VFCheckbox";

// VFSwitch Component
export interface VFSwitchProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
  error?: string;
}

export const VFSwitch = React.forwardRef<HTMLInputElement, VFSwitchProps>(
  ({ className, label, description, error, id, checked, onChange, disabled, ...props }, ref) => {
    const generatedId = React.useId();
    const switchId = id || generatedId;
    const hasLabel = Boolean(label || description);

    const toggle = () => {
      if (disabled || !onChange) return;
      const fakeEvent = {
        target: {
          checked: !checked,
        },
      } as React.ChangeEvent<HTMLInputElement>;
      onChange(fakeEvent);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        toggle();
      }
    };

    return (
      <div className={cn("flex flex-col", className)}>
        <div className={cn("flex items-center justify-between", hasLabel && "gap-2")}>
          {hasLabel && (
            <div className="text-xs flex flex-col">
              {label && (
                <label
                  htmlFor={switchId}
                  className={cn(
                    "font-medium text-foreground select-none",
                    disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"
                  )}
                >
                  {label}
                </label>
              )}
              {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
            </div>
          )}
          <div className="relative inline-flex items-center shrink-0">
            <input
              id={switchId}
              type="checkbox"
              ref={ref}
              checked={checked}
              disabled={disabled}
              onChange={onChange}
              className="sr-only"
              {...props}
            />
            <div
              onClick={toggle}
              onKeyDown={handleKeyDown}
              tabIndex={disabled ? -1 : 0}
              role="switch"
              aria-checked={checked}
              aria-disabled={disabled}
              className={cn(
                "w-8 h-[18px] bg-slate-200 rounded-[4px] transition-colors relative border border-slate-400 outline-none",
                disabled ? "cursor-not-allowed opacity-55" : "cursor-pointer",
                checked && "bg-primary border-orange-800",
                error && "border-destructive"
              )}
            >
              <div
                className={cn(
                  "w-3 h-3 bg-white rounded-[2px] absolute top-[2px] left-[2px] shadow-xs transition-transform duration-150",
                  checked && "translate-x-3.5 bg-primary-foreground"
                )}
              />
            </div>
          </div>
        </div>
        <VFFormError>{error}</VFFormError>
      </div>
    );
  }
);
VFSwitch.displayName = "VFSwitch";
