import { useRef, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFBadge, VFButton, VFCard } from '@vidyafloww/ui';
import { AlertTriangle, Barcode, CheckCircle2, RotateCcw, Search, X } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  BarcodeScanResponse,
  ScanMode,
  extractApiError,
  formatInr,
  localIsoDate,
} from './types';

interface BarcodeScannerPanelProps {
  onCirculationChanged: () => Promise<void>;
}

const INPUT_CLASS =
  'w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm font-normal text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary';

export function BarcodeScannerPanel({ onCirculationChanged }: BarcodeScannerPanelProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const locale = hi ? 'hi-IN' : 'en-IN';
  const codeInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<ScanMode>('lookup');
  const [code, setCode] = useState('');
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [dueDate, setDueDate] = useState(() => localIsoDate(14));
  const [lastResult, setLastResult] = useState<BarcodeScanResponse | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  const scanMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, unknown> = {
        code: code.trim(),
        mode,
      };
      if (mode === 'issue') {
        payload.admission_number = admissionNumber.trim();
        payload.due_date = dueDate;
      } else if (mode === 'return' && admissionNumber.trim()) {
        payload.admission_number = admissionNumber.trim();
      }
      const res = await apiClient.post<BarcodeScanResponse>('/api/v1/operations/library/scan/', payload);
      return res.data;
    },
    onSuccess: async (data) => {
      setValidationError(null);
      setLastResult(data);
      if (data.mode === 'issue' || data.mode === 'return') {
        setCode('');
        await onCirculationChanged();
      }
      codeInputRef.current?.focus();
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setValidationError(
        hi ? 'कृपया बारकोड या ISBN स्कैन या दर्ज करें।' : 'Please scan or enter a barcode or ISBN.',
      );
      codeInputRef.current?.focus();
      return;
    }
    if (mode === 'issue' && !admissionNumber.trim()) {
      setValidationError(
        hi ? 'त्वरित निर्गमन के लिए प्रवेश संख्या आवश्यक है।' : 'Admission number is required for Quick Issue.',
      );
      return;
    }
    scanMutation.mutate();
  };

  const handleClear = () => {
    setCode('');
    setAdmissionNumber('');
    setValidationError(null);
    setLastResult(null);
    scanMutation.reset();
    codeInputRef.current?.focus();
  };

  const modeOptions: { id: ScanMode; label: string }[] = [
    { id: 'lookup', label: hi ? 'खोज (Lookup)' : 'Lookup' },
    { id: 'issue', label: hi ? 'त्वरित निर्गमन' : 'Quick Issue' },
    { id: 'return', label: hi ? 'त्वरित वापसी' : 'Quick Return' },
  ];

  const apiErrorMessage = scanMutation.isError
    ? extractApiError(
        scanMutation.error,
        hi
          ? 'बारकोड स्कैन असफल रहा। कोड, प्रतियाँ और छात्र विवरण जाँचें।'
          : 'Barcode scan failed. Verify the code, availability, and student details.',
      )
    : null;

  return (
    <VFCard
      title={
        <span className="inline-flex items-center gap-2">
          <Barcode size={16} className="text-primary" />
          {hi ? 'बारकोड / ISBN स्कैनर' : 'Barcode / ISBN Scanner'}
        </span>
      }
      description={
        hi
          ? 'USB/Bluetooth स्कैनर से सीधे स्कैन करें (Enter पर स्वतः सबमिट) या मैन्युअल रूप से ISBN दर्ज करें।'
          : 'Scan directly with a USB/Bluetooth wedge scanner (auto-submits on Enter) or enter ISBN/code manually.'
      }
      actions={
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={hi ? 'स्कैन मोड' : 'Scan mode'}>
          {modeOptions.map((opt) => (
            <VFButton
              key={opt.id}
              type="button"
              size="sm"
              variant={mode === opt.id ? 'primary' : 'outline'}
              onClick={() => {
                setMode(opt.id);
                setValidationError(null);
                scanMutation.reset();
                codeInputRef.current?.focus();
              }}
            >
              {opt.label}
            </VFButton>
          ))}
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <fieldset disabled={scanMutation.isPending} className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <label className="grid gap-1 text-xs font-semibold text-foreground md:col-span-5">
            <span>{hi ? 'बारकोड / ISBN कोड' : 'Barcode / ISBN code'}</span>
            <input
              ref={codeInputRef}
              type="text"
              autoComplete="off"
              className={INPUT_CLASS}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={hi ? 'बारकोड स्कैन करें या ISBN लिखें…' : 'Scan barcode or type ISBN…'}
              aria-label={hi ? 'बारकोड या ISBN कोड' : 'Barcode or ISBN code'}
            />
          </label>

          {mode !== 'lookup' && (
            <label className="grid gap-1 text-xs font-semibold text-foreground md:col-span-3">
              <span>
                {mode === 'issue'
                  ? hi
                    ? 'प्रवेश संख्या *'
                    : 'Admission number *'
                  : hi
                    ? 'प्रवेश संख्या (वैकल्पिक)'
                    : 'Admission no. (optional)'}
              </span>
              <input
                type="text"
                autoComplete="off"
                className={INPUT_CLASS}
                value={admissionNumber}
                onChange={(e) => setAdmissionNumber(e.target.value)}
                placeholder={hi ? 'जैसे ADM-2026-001' : 'e.g. ADM-2026-001'}
              />
            </label>
          )}

          {mode === 'issue' && (
            <label className="grid gap-1 text-xs font-semibold text-foreground md:col-span-2">
              <span>{hi ? 'देय तिथि' : 'Due date'}</span>
              <input
                type="date"
                className={INPUT_CLASS}
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </label>
          )}

          <div
            className={`flex items-end justify-end gap-2 ${
              mode === 'lookup' ? 'md:col-span-7' : mode === 'issue' ? 'md:col-span-2' : 'md:col-span-4'
            }`}
          >
            <VFButton
              type="submit"
              size="md"
              isLoading={scanMutation.isPending}
              leftIcon={
                mode === 'lookup' ? (
                  <Search size={14} />
                ) : mode === 'return' ? (
                  <RotateCcw size={14} />
                ) : (
                  <Barcode size={14} />
                )
              }
            >
              {mode === 'lookup'
                ? hi
                  ? 'खोजें'
                  : 'Scan Lookup'
                : mode === 'issue'
                  ? hi
                    ? 'जारी करें'
                    : 'Scan Issue'
                  : hi
                    ? 'वापस लें'
                    : 'Scan Return'}
            </VFButton>
            <VFButton
              type="button"
              size="md"
              variant="outline"
              onClick={handleClear}
              aria-label={hi ? 'साफ़ करें' : 'Clear scanner'}
              leftIcon={<X size={14} />}
            >
              {hi ? 'साफ़' : 'Clear'}
            </VFButton>
          </div>
        </fieldset>

        {(validationError || apiErrorMessage) && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-[4px] border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive"
          >
            <AlertTriangle size={14} className="shrink-0" />
            <span>{validationError || apiErrorMessage}</span>
          </div>
        )}

        {lastResult && (
          <div
            role="status"
            className="rounded-[4px] border border-border bg-muted/30 p-3 space-y-2.5 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                <span className="font-bold text-foreground">{lastResult.book.title}</span>
                <span className="text-xs font-mono text-muted-foreground">
                  ({lastResult.book.isbn_or_code})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <VFBadge variant={lastResult.book.available_copies > 0 ? 'success' : 'warning'}>
                  {hi
                    ? `उपलब्ध: ${lastResult.book.available_copies}/${lastResult.book.total_copies}`
                    : `Available: ${lastResult.book.available_copies}/${lastResult.book.total_copies}`}
                </VFBadge>
                <VFBadge variant="info">
                  {hi
                    ? `सक्रिय निर्गमन: ${lastResult.active_loans.length}`
                    : `Active loans: ${lastResult.active_loans.length}`}
                </VFBadge>
                <VFBadge variant="default">
                  {hi
                    ? `प्रतीक्षा सूची: ${lastResult.active_holds.length}`
                    : `Holds: ${lastResult.active_holds.length}`}
                </VFBadge>
              </div>
            </div>

            {lastResult.mode === 'issue' && lastResult.loan && (
              <div className="rounded-[4px] border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary">
                {hi
                  ? `जारी किया गया: ${lastResult.loan.student_name} (${lastResult.loan.admission_number}) — देय तिथि ${lastResult.loan.due_date}`
                  : `Issued to ${lastResult.loan.student_name} (${lastResult.loan.admission_number}) — Due ${lastResult.loan.due_date}`}
              </div>
            )}

            {lastResult.mode === 'return' && lastResult.loan && (
              <div className="rounded-[4px] border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary">
                {hi
                  ? `वापसी दर्ज: ${lastResult.loan.student_name} (${lastResult.loan.admission_number})`
                  : `Returned from ${lastResult.loan.student_name} (${lastResult.loan.admission_number})`}
              </div>
            )}

            {lastResult.fine && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                <span className="font-semibold">
                  {hi
                    ? `अतिदेय जुर्माना लगाया गया: ${lastResult.fine.overdue_days} दिन — ${formatInr(lastResult.fine.amount_inr, locale)}`
                    : `Overdue fine assessed: ${lastResult.fine.overdue_days} day(s) — ${formatInr(lastResult.fine.amount_inr, locale)}`}
                </span>
                <VFBadge variant="danger">
                  {hi ? 'अवैतनिक जुर्माना' : 'Unpaid Fine'}
                </VFBadge>
              </div>
            )}

            {lastResult.mode === 'lookup' && lastResult.active_loans.length > 0 && (
              <div className="text-xs text-muted-foreground space-y-1">
                <div className="font-semibold text-foreground">
                  {hi ? 'वर्तमान में जारी:' : 'Currently checked out to:'}
                </div>
                <div className="flex flex-wrap gap-2">
                  {lastResult.active_loans.map((l) => (
                    <span
                      key={l.id}
                      className="rounded-[4px] border border-border bg-card px-2 py-1 text-xs text-foreground"
                    >
                      {l.student_name} ({l.admission_number}) · {hi ? 'देय' : 'Due'} {l.due_date}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </form>
    </VFCard>
  );
}
