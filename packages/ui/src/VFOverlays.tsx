import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, XCircle } from 'lucide-react';
import { cn } from './utils';
import { VFButton } from './VFButton';

// VFModal / VFDialog powered by Radix UI Dialog primitives + Framer Motion
export interface VFDialogProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  footerActions?: React.ReactNode;
  className?: string;
  hideHeader?: boolean;
}

export function VFDialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  footerActions,
  className,
  hideHeader = false,
}: VFDialogProps) {
  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AnimatePresence>
        {isOpen && (
          <DialogPrimitive.Portal forceMount>
            {/* Backdrop Overlay */}
            <DialogPrimitive.Overlay asChild>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
                className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-3 md:p-4"
              />
            </DialogPrimitive.Overlay>

            {/* Dialog Content */}
            <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-4 pointer-events-none">
              <DialogPrimitive.Content asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.97, y: 4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97, y: 4 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "pointer-events-auto w-full max-w-lg bg-card border border-slate-200 rounded-[4px] shadow-2xl overflow-hidden flex flex-col max-h-[88vh] outline-none",
                    className
                  )}
                >
                  {/* Header */}
                  {!hideHeader && (title || description) && (
                    <div className="flex items-start justify-between px-3 py-2 border-b border-slate-200 bg-slate-50 shrink-0 gap-2">
                      <div className="space-y-0.5 min-w-0">
                        {title && (
                          <DialogPrimitive.Title className="text-sm font-black text-foreground leading-snug tracking-tight">
                            {title}
                          </DialogPrimitive.Title>
                        )}
                        {description && (
                          <DialogPrimitive.Description className="text-xs text-muted-foreground leading-snug">
                            {description}
                          </DialogPrimitive.Description>
                        )}
                      </div>
                      <DialogPrimitive.Close asChild>
                        <button
                          onClick={onClose}
                          className="text-muted-foreground hover:text-foreground p-1 rounded-[4px] hover:bg-muted transition-colors outline-none cursor-pointer shrink-0"
                          aria-label="Close dialog"
                        >
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </DialogPrimitive.Close>
                    </div>
                  )}

                  {/* Content */}
                  <div className="flex-1 overflow-y-auto p-3 text-sm text-foreground leading-relaxed space-y-2.5 min-w-0">
                    {children}
                  </div>

                  {/* Footer */}
                  {footerActions && (
                    <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-slate-200 bg-slate-50 shrink-0">
                      {footerActions}
                    </div>
                  )}
                </motion.div>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}

// VFModal is functionally an alias to VFDialog
export const VFModal = VFDialog;

export interface VFModalDetailItem {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}

// VFConfirmDialog (Standard confirmation modal with semantic icon + optional details)
export interface VFConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger' | 'warning' | 'success';
  isLoading?: boolean;
  note?: string;
  details?: VFModalDetailItem[];
}

export function VFConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "primary",
  isLoading = false,
  note,
  details,
}: VFConfirmDialogProps) {
  const variantMeta = {
    primary: {
      button: "primary" as const,
      iconBg: "bg-orange-100 border-orange-400 text-orange-800",
      headerBg: "bg-orange-50/70",
      Icon: Info,
    },
    danger: {
      button: "danger" as const,
      iconBg: "bg-red-100 border-red-400 text-red-800",
      headerBg: "bg-red-50/70",
      Icon: ShieldAlert,
    },
    warning: {
      button: "warning" as const,
      iconBg: "bg-amber-100 border-amber-400 text-amber-800",
      headerBg: "bg-amber-50/70",
      Icon: AlertTriangle,
    },
    success: {
      button: "success" as const,
      iconBg: "bg-emerald-100 border-emerald-400 text-emerald-800",
      headerBg: "bg-emerald-50/70",
      Icon: CheckCircle2,
    },
  }[variant];

  const resolvedNote =
    note !== undefined
      ? note
      : variant === 'danger'
        ? 'This action may be irreversible. Please review and confirm before proceeding.'
        : 'Please review the details above before confirming.';

  const Icon = variantMeta.Icon;

  return (
    <VFDialog
      isOpen={isOpen}
      onClose={onClose}
      hideHeader
      className="max-w-md"
      footerActions={
        <>
          <VFButton variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            {cancelLabel}
          </VFButton>
          <VFButton variant={variantMeta.button} size="sm" onClick={onConfirm} isLoading={isLoading}>
            {confirmLabel}
          </VFButton>
        </>
      }
    >
      <div className={cn("-mx-3 -mt-3 px-4 py-3 border-b border-border flex items-start gap-3", variantMeta.headerBg)}>
        <div className={cn("h-9 w-9 shrink-0 rounded-[4px] border flex items-center justify-center", variantMeta.iconBg)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-0.5">
          <DialogPrimitive.Title className="text-sm font-black text-slate-950 leading-tight tracking-tight">
            {title}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="text-xs text-slate-700 leading-relaxed">
            {description}
          </DialogPrimitive.Description>
        </div>
        <DialogPrimitive.Close asChild>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="text-slate-600 hover:text-slate-950 p-1 rounded-[4px] hover:bg-white/80 transition-colors outline-none cursor-pointer disabled:opacity-40"
            aria-label="Close dialog"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </DialogPrimitive.Close>
      </div>

      {details && details.length > 0 && (
        <div className="rounded-[4px] border border-slate-300 bg-slate-50 divide-y divide-slate-200 overflow-hidden">
          {details.map((item, idx) => (
            <div key={idx} className="px-3 py-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-[11px] font-semibold text-slate-600 shrink-0">{item.label}</span>
              <span className={cn("font-bold text-slate-950 text-right truncate", item.mono && "font-mono")}>
                {item.value}
              </span>
            </div>
          ))}
        </div>
      )}

      {resolvedNote && (
        <p className="text-xs text-slate-700 leading-relaxed">
          {resolvedNote}
        </p>
      )}
    </VFDialog>
  );
}

// VFStatusModal (Completion / Rejection / Warning / Info outcome modal)
export interface VFStatusModalProps {
  isOpen: boolean;
  onClose: () => void;
  variant: 'success' | 'rejected' | 'error' | 'warning' | 'info';
  title: string;
  description: string;
  actionLabel?: string;
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  details?: VFModalDetailItem[];
}

export function VFStatusModal({
  isOpen,
  onClose,
  variant,
  title,
  description,
  actionLabel = "Done",
  secondaryAction,
  details,
}: VFStatusModalProps) {
  const meta = {
    success: {
      headerBg: "bg-emerald-50",
      iconBg: "bg-emerald-100 border-emerald-500 text-emerald-800",
      button: "success" as const,
      badge: "Completed",
      badgeClass: "bg-emerald-100 border-emerald-500 text-emerald-900",
      Icon: CheckCircle2,
    },
    rejected: {
      headerBg: "bg-red-50",
      iconBg: "bg-red-100 border-red-500 text-red-800",
      button: "danger" as const,
      badge: "Rejected",
      badgeClass: "bg-red-100 border-red-500 text-red-900",
      Icon: XCircle,
    },
    error: {
      headerBg: "bg-red-50",
      iconBg: "bg-red-100 border-red-500 text-red-800",
      button: "danger" as const,
      badge: "Action Failed",
      badgeClass: "bg-red-100 border-red-500 text-red-900",
      Icon: XCircle,
    },
    warning: {
      headerBg: "bg-amber-50",
      iconBg: "bg-amber-100 border-amber-500 text-amber-800",
      button: "warning" as const,
      badge: "Attention",
      badgeClass: "bg-amber-100 border-amber-500 text-amber-900",
      Icon: AlertTriangle,
    },
    info: {
      headerBg: "bg-blue-50",
      iconBg: "bg-blue-100 border-blue-500 text-blue-800",
      button: "secondary" as const,
      badge: "Notice",
      badgeClass: "bg-blue-100 border-blue-500 text-blue-900",
      Icon: Info,
    },
  }[variant];

  const Icon = meta.Icon;

  return (
    <VFDialog
      isOpen={isOpen}
      onClose={onClose}
      hideHeader
      className="max-w-md"
      footerActions={
        <>
          {secondaryAction && (
            <VFButton
              variant="outline"
              size="sm"
              onClick={() => {
                onClose();
                secondaryAction.onClick();
              }}
            >
              {secondaryAction.label}
            </VFButton>
          )}
          <VFButton variant={meta.button} size="sm" onClick={onClose}>
            {actionLabel}
          </VFButton>
        </>
      }
    >
      <div className={cn("-mx-3 -mt-3 px-4 py-3.5 border-b border-border flex items-start gap-3", meta.headerBg)}>
        <div className={cn("h-10 w-10 shrink-0 rounded-[4px] border flex items-center justify-center", meta.iconBg)}>
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <DialogPrimitive.Title className="text-sm font-black text-slate-950 leading-tight tracking-tight">
              {title}
            </DialogPrimitive.Title>
            <span className={cn("inline-flex items-center justify-center min-h-[20px] py-0.5 leading-[1.2] px-1.5 rounded-[3px] border text-[10px] font-bold uppercase tracking-wider", meta.badgeClass)}>
              {meta.badge}
            </span>
          </div>
          <DialogPrimitive.Description className="text-xs text-slate-700 leading-relaxed">
            {description}
          </DialogPrimitive.Description>
        </div>
      </div>

      {details && details.length > 0 && (
        <div className="rounded-[4px] border border-slate-300 bg-slate-50 divide-y divide-slate-200 overflow-hidden">
          {details.map((item, idx) => (
            <div key={idx} className="px-3 py-1.5 flex items-center justify-between gap-3 text-xs">
              <span className="text-[11px] font-semibold text-slate-600 shrink-0">{item.label}</span>
              <span className={cn("font-bold text-slate-950 text-right truncate", item.mono && "font-mono")}>
                {item.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </VFDialog>
  );
}

export interface VFDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  headerActions?: React.ReactNode;
  hideHeader?: boolean;
  children: React.ReactNode;
  footerActions?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function VFDrawer({
  isOpen,
  onClose,
  title,
  description,
  headerActions,
  hideHeader = false,
  children,
  footerActions,
  className,
  bodyClassName,
}: VFDrawerProps) {
  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AnimatePresence>
        {isOpen && (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex justify-end"
              />
            </DialogPrimitive.Overlay>

            <div className="fixed inset-0 z-50 flex justify-end pointer-events-none">
              <DialogPrimitive.Content asChild>
                <motion.div
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className={cn(
                    "pointer-events-auto w-full max-w-md bg-card border-l border-border shadow-2xl overflow-hidden flex flex-col h-full outline-none",
                    className
                  )}
                >
                  {/* Accessible Title */}
                  {hideHeader && (
                    <DialogPrimitive.Title className="sr-only">
                      {title || 'Details'}
                    </DialogPrimitive.Title>
                  )}

                  {/* Visible Header (if not hidden) */}
                  {!hideHeader && (
                    <div className="flex items-center justify-between px-3 py-2 border-b border-slate-200 bg-slate-50 shrink-0">
                      <div className="space-y-0.5 min-w-0 flex-1 pr-3">
                        <DialogPrimitive.Title className="text-base font-black text-foreground leading-tight tracking-tight truncate">
                          {title}
                        </DialogPrimitive.Title>
                        {description && (
                          <DialogPrimitive.Description className="text-xs text-muted-foreground truncate">
                            {description}
                          </DialogPrimitive.Description>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {headerActions}
                        <DialogPrimitive.Close asChild>
                          <button
                            type="button"
                            onClick={onClose}
                            className="text-muted-foreground hover:text-foreground p-1.5 rounded-[4px] hover:bg-slate-100 border border-transparent hover:border-border transition-colors outline-none cursor-pointer"
                            aria-label="Close drawer"
                          >
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </DialogPrimitive.Close>
                      </div>
                    </div>
                  )}

                  {/* Content */}
                  <div className={cn("flex-1 min-h-0 overflow-y-auto text-sm text-foreground/90", bodyClassName)}>
                    {children}
                  </div>

                  {/* Footer */}
                  {footerActions && (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-slate-200 bg-slate-50 shrink-0">
                      {footerActions}
                    </div>
                  )}
                </motion.div>
              </DialogPrimitive.Content>
            </div>
          </DialogPrimitive.Portal>
        )}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
