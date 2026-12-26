import { VFConfirmDialog, VFStatusModal } from '@vidyafloww/ui';
import { useActionModalStore } from '../lib/actionModal';

export function GlobalActionModalHost() {
  const confirmModal = useActionModalStore((s) => s.confirmModal);
  const statusModal = useActionModalStore((s) => s.statusModal);
  const closeConfirm = useActionModalStore((s) => s.closeConfirm);
  const closeStatus = useActionModalStore((s) => s.closeStatus);

  return (
    <>
      <VFConfirmDialog
        isOpen={Boolean(confirmModal)}
        onClose={() => closeConfirm(false)}
        onConfirm={() => closeConfirm(true)}
        title={confirmModal?.title || ''}
        description={confirmModal?.description || ''}
        confirmLabel={confirmModal?.confirmLabel}
        cancelLabel={confirmModal?.cancelLabel}
        variant={confirmModal?.variant}
        note={confirmModal?.note}
        details={confirmModal?.details}
      />

      <VFStatusModal
        isOpen={Boolean(statusModal)}
        onClose={closeStatus}
        variant={statusModal?.variant || 'info'}
        title={statusModal?.title || ''}
        description={statusModal?.description || ''}
        actionLabel={statusModal?.actionLabel}
        secondaryAction={statusModal?.secondaryAction}
        details={statusModal?.details}
      />
    </>
  );
}
