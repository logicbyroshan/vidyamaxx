import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { VFButton, VFDialog } from '@vidyafloww/ui';
import { useTranslation } from '../../hooks/useTranslation';
import type { UnsavedChangesGuardResult } from '../../hooks/useUnsavedChangesGuard';

export interface UnsavedChangesDialogProps {
  guard: UnsavedChangesGuardResult;
  title?: string;
  description?: string;
  saveLabel?: string;
  discardLabel?: string;
  stayLabel?: string;
}

/**
 * Standard sharp-cornered warning modal shown when a user attempts to leave
 * a task/register/form with unsubmitted or unconfirmed changes.
 */
export function UnsavedChangesDialog({
  guard,
  title,
  description,
  saveLabel,
  discardLabel,
  stayLabel,
}: UnsavedChangesDialogProps) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';

  const resolvedTitle =
    title ||
    guard.title ||
    (isHindi ? 'पुष्टि किए बिना बाहर जा रहे हैं?' : 'Unsaved Changes');
  const resolvedDescription =
    description ||
    guard.description ||
    (isHindi
      ? 'आपने जो बदलाव या प्रविष्टियाँ की हैं, उन्हें अभी सबमिट/पुष्टि नहीं किया गया है। बाहर जाने पर वे सहेजे नहीं जाएँगे।'
      : 'You have unsubmitted changes. If you leave now without submitting or confirming, your progress will not be saved.');

  return (
    <VFDialog
      isOpen={guard.isOpen}
      onClose={guard.isSaving ? () => {} : guard.handleStay}
      title={resolvedTitle}
      className="max-w-md"
      footerActions={
        <div className="flex flex-wrap items-center justify-end gap-2 w-full">
          <VFButton
            variant="outline"
            size="sm"
            disabled={guard.isSaving}
            onClick={guard.handleStay}
          >
            {stayLabel || (isHindi ? 'यहीं रहें' : 'Stay & Review')}
          </VFButton>
          <VFButton
            variant="danger"
            size="sm"
            disabled={guard.isSaving}
            onClick={guard.handleDiscard}
          >
            {discardLabel || (isHindi ? 'बिना सहेजे जाएँ' : 'Discard & Leave')}
          </VFButton>
          {guard.canSaveAndLeave && (
            <VFButton
              variant="primary"
              size="sm"
              isLoading={guard.isSaving}
              leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
              onClick={() => void guard.handleSaveAndLeave()}
            >
              {saveLabel || (isHindi ? 'सबमिट कर जाएँ' : 'Submit & Leave')}
            </VFButton>
          )}
        </div>
      }
    >
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-[4px] border border-amber-300 bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm text-foreground leading-relaxed">{resolvedDescription}</p>
      </div>
    </VFDialog>
  );
}
