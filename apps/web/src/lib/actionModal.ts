import { create } from 'zustand';
import type { VFModalDetailItem } from '@vidyafloww/ui';

export interface ConfirmModalConfig {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger' | 'warning' | 'success';
  note?: string;
  details?: VFModalDetailItem[];
  resolve: (confirmed: boolean) => void;
}

export interface StatusModalConfig {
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

interface ActionModalState {
  confirmModal: ConfirmModalConfig | null;
  statusModal: StatusModalConfig | null;
  openConfirm: (config: ConfirmModalConfig) => void;
  closeConfirm: (result: boolean) => void;
  openStatus: (config: StatusModalConfig) => void;
  closeStatus: () => void;
}

export const useActionModalStore = create<ActionModalState>((set, get) => ({
  confirmModal: null,
  statusModal: null,
  openConfirm: (config) => {
    const prev = get().confirmModal;
    if (prev) prev.resolve(false);
    set({ confirmModal: config });
  },
  closeConfirm: (result) => {
    const prev = get().confirmModal;
    set({ confirmModal: null });
    if (prev) prev.resolve(result);
  },
  openStatus: (config) => set({ statusModal: config }),
  closeStatus: () => set({ statusModal: null }),
}));

export function confirmAction(options: Omit<ConfirmModalConfig, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    useActionModalStore.getState().openConfirm({
      ...options,
      resolve,
    });
  });
}

export function showCompletionModal(options: Omit<StatusModalConfig, 'variant'>) {
  useActionModalStore.getState().openStatus({
    variant: 'success',
    actionLabel: 'Done',
    ...options,
  });
}

export function showRejectionModal(options: Omit<StatusModalConfig, 'variant'>) {
  useActionModalStore.getState().openStatus({
    variant: 'rejected',
    actionLabel: 'Close',
    ...options,
  });
}

export function showErrorModal(options: Omit<StatusModalConfig, 'variant'>) {
  useActionModalStore.getState().openStatus({
    variant: 'error',
    actionLabel: 'Close',
    ...options,
  });
}

export function showWarningModal(options: Omit<StatusModalConfig, 'variant'>) {
  useActionModalStore.getState().openStatus({
    variant: 'warning',
    actionLabel: 'Understood',
    ...options,
  });
}

export function showInfoModal(options: Omit<StatusModalConfig, 'variant'>) {
  useActionModalStore.getState().openStatus({
    variant: 'info',
    actionLabel: 'Close',
    ...options,
  });
}
