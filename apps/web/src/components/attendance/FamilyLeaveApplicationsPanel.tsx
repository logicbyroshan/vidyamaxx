import * as React from 'react';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFSelect,
  VFTextarea,
  cn,
} from '@vidyafloww/ui';
import {
  FileText,
  Plus,
  Send,
  Upload,
} from 'lucide-react';
import { showToast } from '../../layouts/ToastContainer';

export interface FamilyLeaveRecord {
  id: string;
  leave_type: string;
  from_date: string;
  to_date: string;
  reason: string;
  status: 'Approved' | 'Rejected' | 'Pending';
  decision_remarks?: string;
}

interface Props {
  leaves: FamilyLeaveRecord[];
  studentName: string;
  studentClass: string;
  admissionNumber: string;
  isHindi: boolean;
  isParent?: boolean;
  onSubmitted: () => void;
}

const LEAVE_TYPES = [
  { value: 'Medical / Sick Leave', labelEn: 'Medical / Sick Leave', labelHi: 'चिकित्सा / बीमारी अवकाश' },
  { value: 'Family Function', labelEn: 'Family Function', labelHi: 'पारिवारिक समारोह' },
  { value: 'Urgent Personal Work', labelEn: 'Urgent Personal Work', labelHi: 'अत्यावश्यक निजी कार्य' },
  { value: 'Out of Station', labelEn: 'Out of Station', labelHi: 'शहर से बाहर' },
  { value: 'Other', labelEn: 'Other', labelHi: 'अन्य' },
];

export function FamilyLeaveApplicationsPanel({
  leaves,
  studentName,
  studentClass,
  admissionNumber,
  isHindi,
  isParent = false,
  onSubmitted,
}: Props) {
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const today = new Date().toISOString().slice(0, 10);

  const [isOpen, setIsOpen] = React.useState(false);
  const [composeMode, setComposeMode] = React.useState<'write' | 'upload'>('write');
  const [leaveType, setLeaveType] = React.useState(LEAVE_TYPES[0].value);
  const [fromDate, setFromDate] = React.useState(today);
  const [toDate, setToDate] = React.useState(today);
  const [reasonNote, setReasonNote] = React.useState('');
  const [uploadedFile, setUploadedFile] = React.useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const formattedLetter = React.useMemo(() => {
    const dateRange = fromDate === toDate ? fromDate : `${fromDate} to ${toDate}`;
    const bodyReason = reasonNote.trim() || tr('[Write your reason above]', '[ऊपर अपना कारण लिखें]');
    const displayName = studentName || tr('Student', 'विद्यार्थी');
    const displayClass = studentClass || tr('Class', 'कक्षा');
    if (isParent) {
      if (isHindi) {
        return `दिनांक: ${today}\n\nसेवा में,\nप्रधानाचार्य / कक्षा शिक्षक,\n\nविषय: मेरे बच्चे ${displayName} हेतु ${leaveType} आवेदन (${dateRange})\n\nमहोदय / महोदया,\n\nसविनय निवेदन है कि मेरा बच्चा / मेरी बच्ची ${displayName}, कक्षा ${displayClass} का/की विद्यार्थी है। निम्नलिखित कारण से वह दिनांक ${dateRange} को विद्यालय में उपस्थित होने में असमर्थ रहेगा/रहेगी:\n\n${bodyReason}\n\nअतः आपसे विनम्र निवेदन है कि मेरे बच्चे को उक्त तिथि/तिथियों का अवकाश प्रदान करने की कृपा करें। वापस आने पर वह छूटा हुआ समस्त कार्य पूर्ण कर लेगा/लेगी।\n\nधन्यवाद!\n\nभवदीय,\nअभिभावक (${displayName})${studentClass ? `\nकक्षा: ${studentClass}` : ''}${admissionNumber ? `\nप्रवेश क्र.: ${admissionNumber}` : ''}`;
      }
      return `Date: ${today}\n\nTo,\nThe Principal / Class Teacher,\n\nSubject: Leave Application for my ward ${displayName} – ${leaveType} (${dateRange})\n\nRespected Sir / Madam,\n\nI am writing to respectfully request leave for my ward, ${displayName}, a student of ${displayClass}, for ${dateRange} due to the following reason:\n\n${bodyReason}\n\nI kindly request you to grant leave for the mentioned date(s). We will ensure that all missed classwork and assignments are completed promptly upon return.\n\nThank you for your understanding.\n\nYours sincerely,\nParent / Guardian of ${displayName}${studentClass ? `\nClass: ${studentClass}` : ''}${admissionNumber ? `\nAdmission No.: ${admissionNumber}` : ''}`;
    }
    if (isHindi) {
      return `दिनांक: ${today}\n\nसेवा में,\nप्रधानाचार्य / कक्षा शिक्षक,\n\nविषय: ${leaveType} हेतु अवकाश आवेदन (${dateRange})\n\nमहोदय / महोदया,\n\nसविनय निवेदन है कि मैं, ${displayName}, कक्षा ${displayClass} का/की विद्यार्थी हूँ। निम्नलिखित कारण से मैं दिनांक ${dateRange} को विद्यालय में उपस्थित होने में असमर्थ रहूँगा/रहूँगी:\n\n${bodyReason}\n\nअतः आपसे विनम्र निवेदन है कि मुझे उक्त तिथि/तिथियों का अवकाश प्रदान करने की कृपा करें। वापस आने पर मैं छूटा हुआ समस्त कक्षा कार्य पूर्ण कर लूँगा/लूँगी।\n\nधन्यवाद!\n\nआपका/आपकी आज्ञाकारी शिष्य/शिष्या,\n${displayName}${studentClass ? `\nकक्षा: ${studentClass}` : ''}${admissionNumber ? `\nप्रवेश क्र.: ${admissionNumber}` : ''}`;
    }
    return `Date: ${today}\n\nTo,\nThe Principal / Class Teacher,\n\nSubject: Application for ${leaveType} (${dateRange})\n\nRespected Sir / Madam,\n\nI, ${displayName}, a student of ${displayClass}, respectfully request leave for ${dateRange} due to the following reason:\n\n${bodyReason}\n\nI kindly request you to grant me leave for the mentioned date(s). I will make sure to catch up on all missed classwork and assignments upon my return.\n\nThank you for your understanding.\n\nYours obediently,\n${displayName}${studentClass ? `\nClass: ${studentClass}` : ''}${admissionNumber ? `\nAdmission No.: ${admissionNumber}` : ''}`;
  }, [leaveType, fromDate, toDate, reasonNote, studentName, studentClass, admissionNumber, isHindi, isParent, today]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromDate || !toDate) {
      showToast({ title: tr('Please select leave dates.', 'कृपया अवकाश तिथियाँ चुनें।'), type: 'error' });
      return;
    }
    if (toDate < fromDate) {
      showToast({ title: tr('End date cannot be before start date.', 'अंतिम तिथि आरंभ तिथि से पहले नहीं हो सकती।'), type: 'error' });
      return;
    }
    if (composeMode === 'write' && !reasonNote.trim()) {
      showToast({ title: tr('Please enter a reason for leave.', 'कृपया अवकाश का कारण लिखें।'), type: 'error' });
      return;
    }
    if (composeMode === 'upload' && !uploadedFile && !reasonNote.trim()) {
      showToast({ title: tr('Please upload your leave application or add a short note.', 'कृपया आवेदन पत्र अपलोड करें या संक्षिप्त कारण लिखें।'), type: 'error' });
      return;
    }

    const finalReason =
      composeMode === 'write'
        ? formattedLetter
        : [
            uploadedFile ? `[Attached Leave Application: ${uploadedFile.name} (${Math.max(1, Math.round(uploadedFile.size / 1024))} KB)]` : '',
            reasonNote.trim(),
          ]
            .filter(Boolean)
            .join('\n\n');

    setIsSubmitting(true);
    try {
      await apiClient.post('/api/v1/attendance/leaves/family/', {
        admission_number: admissionNumber,
        leave_type: leaveType,
        from_date: fromDate,
        to_date: toDate,
        reason: finalReason,
      });
      showToast({ title: tr('Leave application submitted for approval.', 'अवकाश आवेदन स्वीकृति हेतु भेजा गया।'), type: 'success' });
      setIsOpen(false);
      setReasonNote('');
      setUploadedFile(null);
      onSubmitted();
    } catch {
      showToast({ title: tr('Could not submit leave application.', 'अवकाश आवेदन भेजा नहीं जा सका।'), type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-2">
      <VFCard
        className="rounded-[4px] border border-border"
        bodyClassName="p-2.5"
        title={isParent && studentName ? tr(`Leave Applications · ${studentName}`, `अवकाश आवेदन · ${studentName}`) : tr('Leave Applications', 'अवकाश आवेदन')}
        description={
          isParent
            ? tr('Submit a formatted leave application on behalf of your child or upload one, and track approval status.', 'अपने बच्चे की ओर से अवकाश आवेदन लिखें या अपलोड करें और स्थिति ट्रैक करें।')
            : tr('Submit a formatted leave request or upload an application, and track approval status.', 'अवकाश आवेदन लिखें या अपलोड करें और स्थिति ट्रैक करें।')
        }
        actions={
          <VFButton
            size="sm"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setIsOpen(true)}
          >
            {tr('Send Leave Application', 'अवकाश आवेदन भेजें')}
          </VFButton>
        }
      >
        {leaves.length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No leave applications yet', 'कोई अवकाश आवेदन नहीं')}
            description={tr('Click "Send Leave Application" to write or upload your leave request.', 'आवेदन लिखने या अपलोड करने के लिए "अवकाश आवेदन भेजें" दबाएँ।')}
            primaryAction={{
              label: tr('Send Leave Application', 'अवकाश आवेदन भेजें'),
              onClick: () => setIsOpen(true),
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {leaves.map((leave) => (
              <div key={leave.id} className="rounded-[4px] border border-border bg-white p-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-foreground">{leave.leave_type}</span>
                  <VFBadge
                    variant={
                      leave.status === 'Approved'
                        ? 'success'
                        : leave.status === 'Rejected'
                        ? 'danger'
                        : 'warning'
                    }
                    className="rounded-[4px] text-[10.5px]"
                  >
                    {isHindi
                      ? { Approved: 'स्वीकृत', Rejected: 'अस्वीकृत', Pending: 'लंबित' }[leave.status]
                      : leave.status}
                  </VFBadge>
                </div>
                <p className="text-[11px] font-mono font-semibold text-muted-foreground">
                  {leave.from_date} – {leave.to_date}
                </p>
                <p className="text-xs text-slate-700 whitespace-pre-wrap break-words line-clamp-4">{leave.reason}</p>
                {leave.decision_remarks && (
                  <p className="text-[11px] text-muted-foreground bg-slate-50 border border-border rounded-[4px] px-2 py-1">
                    {leave.decision_remarks}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </VFCard>

      <VFDrawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={isParent && studentName ? tr(`Apply Leave for ${studentName}`, `${studentName} हेतु अवकाश आवेदन`) : tr('Send Leave Application', 'अवकाश आवेदन भेजें')}
        className="max-w-lg"
        bodyClassName="p-2.5 space-y-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              type="submit"
              form="family-leave-form"
              isLoading={isSubmitting}
              leftIcon={<Send className="h-3.5 w-3.5" />}
            >
              {tr('Submit Application', 'आवेदन जमा करें')}
            </VFButton>
          </div>
        }
      >
        <form id="family-leave-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
          {/* Mode Switcher: Write vs Upload */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-[4px] bg-slate-100 border border-border">
            <button
              type="button"
              onClick={() => setComposeMode('write')}
              className={cn(
                'h-8 rounded-[4px] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                composeMode === 'write' ? 'bg-white text-foreground border border-border shadow-2xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <FileText className="h-3.5 w-3.5" />
              {tr('Write Formatted', 'फ़ॉर्मेटेड लिखें')}
            </button>
            <button
              type="button"
              onClick={() => setComposeMode('upload')}
              className={cn(
                'h-8 rounded-[4px] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer',
                composeMode === 'upload' ? 'bg-white text-foreground border border-border shadow-2xs' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Upload className="h-3.5 w-3.5" />
              {tr('Upload Application', 'आवेदन अपलोड')}
            </button>
          </div>

          <VFSelect
            size="sm"
            label={tr('Leave Type', 'अवकाश प्रकार')}
            value={leaveType}
            onChange={(e) => setLeaveType(String(e.target.value))}
            options={LEAVE_TYPES.map((lt) => ({ value: lt.value, label: isHindi ? lt.labelHi : lt.labelEn }))}
          />

          <div className="grid grid-cols-2 gap-2">
            <VFDatePicker
              size="sm"
              label={tr('From Date', 'कब से')}
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <VFDatePicker
              size="sm"
              label={tr('To Date', 'कब तक')}
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>

          {composeMode === 'upload' && (
            <label className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-[4px] border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100/70 transition-colors cursor-pointer text-center">
              <Upload className="h-5 w-5 text-primary" />
              <span className="text-xs font-bold text-foreground">
                {uploadedFile
                  ? uploadedFile.name
                  : tr('Click to attach PDF, JPG, PNG, or DOC', 'PDF, JPG, PNG या DOC अपलोड करें')}
              </span>
              <span className="text-[11px] text-muted-foreground">
                {uploadedFile
                  ? `${Math.max(1, Math.round(uploadedFile.size / 1024))} KB`
                  : tr('Max 5 MB', 'अधिकतम 5 MB')}
              </span>
              <input
                type="file"
                className="sr-only"
                accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                onChange={(e) => setUploadedFile(e.target.files?.[0] ?? null)}
              />
            </label>
          )}

          <VFTextarea
            label={composeMode === 'write' ? tr('Reason for Leave', 'अवकाश का कारण') : tr('Short Note (Optional)', 'संक्षिप्त टिप्पणी (वैकल्पिक)')}
            placeholder={
              composeMode === 'write'
                ? tr('e.g., Down with fever since morning, advised 2 days rest by doctor.', 'उदा. सुबह से बुखार है, डॉक्टर ने 2 दिन आराम की सलाह दी है।')
                : tr('Optional brief summary for the class teacher...', 'कक्षा शिक्षक के लिए संक्षिप्त जानकारी...')
            }
            value={reasonNote}
            onChange={(e) => setReasonNote(e.target.value)}
            rows={3}
          />

          {composeMode === 'write' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Application Preview', 'आवेदन पूर्वावलोकन')}
                </span>
                <span className="text-[10.5px] font-medium text-muted-foreground">
                  {tr('Sent directly to Admin & Class Teacher', 'सीधे एडमिन व कक्षा शिक्षक को भेजा जाएगा')}
                </span>
              </div>
              <div className="rounded-[4px] border border-slate-200 bg-white shadow-2xs p-3 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed font-sans">
                {formattedLetter}
              </div>
            </div>
          )}
        </form>
      </VFDrawer>
    </div>
  );
}
