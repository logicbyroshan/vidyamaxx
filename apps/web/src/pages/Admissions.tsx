import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ApiError, apiClient, extractApiList } from '@vidyafloww/api';
import { VFButton, VFCard, VFConfirmDialog, VFPageContainer, VFPageToolbar, cn } from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

const field =
  'mt-1 block w-full rounded-[4px] border border-border bg-background px-3 py-2 text-sm';

type TranslateFn = (en: string, hi: string) => string;

function formatApiError(error: unknown, t: TranslateFn, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return t(
        'You do not have permission to perform this action.',
        'आपको यह कार्य करने की अनुमति नहीं है।',
      );
    }
    const fieldMessages = error.errors
      ? Object.entries(error.errors)
          .flatMap(([key, val]) => {
            const msgs = Array.isArray(val) ? val : [String(val)];
            return msgs.filter(Boolean).map((m) => (key === 'non_field_errors' ? m : `${key}: ${m}`));
          })
          .join(' · ')
      : '';
    const base =
      error.message && error.message !== 'An API error occurred.' ? error.message : '';
    if (base && fieldMessages) return `${base} (${fieldMessages})`;
    if (fieldMessages) return fieldMessages;
    if (base) return base;
  } else if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

function trimFormData(form: HTMLFormElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of new FormData(form).entries()) {
    if (typeof v === 'string') out[k] = v.trim();
  }
  return out;
}

type Candidate = {
  id: string;
  candidate_name: string;
  applied_grade_label: string;
  applied_class: string | null;
  application_number?: string;
  enquiry_number?: string;
  guardian_name?: string;
  primary_guardian_name?: string;
  phone?: string;
  guardian_phone?: string;
  stage?: string;
  status?: string;
};
type Grade = { id: string; name: string; sections: { id: string; name: string }[] };

export default function Admissions() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  return membership?.school_id ? (
    <Register
      key={[membership.id, branch].join('/')}
      scope={[membership.id, membership.school_id, branch]}
    />
  ) : null;
}

function Register({ scope }: { scope: (string | null)[] }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const sessions = useGlobalStore((s) => s.academicSessionRecords);
  const [applications, setApplications] = useState(true);
  const [seed, setSeed] = useState<Candidate>();
  const [search, setSearch] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [enrollErrors, setEnrollErrors] = useState<Record<string, string>>({});
  const [confirmAction, setConfirmAction] = useState<{
    form: HTMLFormElement;
    url: string;
    payload: Record<string, string>;
    title: string;
    description: string;
    confirmText: string;
  } | null>(null);
  const path = applications ? '/admissions/applications/' : '/admissions/enquiries/';
  const list = useQuery({
    queryKey: [path, ...scope],
    gcTime: 0,
    queryFn: async ({ signal }) => extractApiList<Candidate>(await apiClient.get(path, { signal })),
  });
  const grades = useQuery({
    queryKey: ['admission-grades', ...scope],
    queryFn: async ({ signal }) =>
      extractApiList<Grade>(await apiClient.get('/academics/classes/', { signal })),
  });
  const save = useMutation({
    mutationFn: async ({
      form,
      url,
      payload,
    }: {
      form: HTMLFormElement;
      url: string;
      payload: Record<string, string>;
    }) => {
      const body: Record<string, string> = { ...payload };
      if (body.applied_class) {
        const gradeName = grades.data?.find((g) => g.id === body.applied_class)?.name;
        if (gradeName) body.applied_grade_label = gradeName;
      }
      if (url.endsWith('/enroll/')) {
        if (!body.section_id) delete body.section_id;
        if (!body.house_name) delete body.house_name;
      }
      await apiClient.post(url, body);
      form.reset();
    },
    onSuccess: async () => {
      setSeed(undefined);
      setFormError(null);
      setEnrollErrors({});
      await list.refetch();
    },
  });
  function switchTab(app: boolean, row?: Candidate) {
    setApplications(app);
    setSeed(row);
    setSearch('');
    setFormError(null);
    setEnrollErrors({});
    save.reset();
  }
  const input = (
    name: string,
    label: string,
    value = '',
    maxLength = 150,
    type = 'text',
    required = true,
  ) => (
    <label className="block">
      {label}
      <input
        className={field}
        type={type}
        name={name}
        required={required}
        defaultValue={value}
        maxLength={maxLength}
      />
    </label>
  );
  function validateMainForm(payload: Record<string, string>): string | null {
    const refNo = applications ? payload.application_number : payload.enquiry_number;
    if (!refNo) return t('Reference number is required.', 'क्रमांक आवश्यक है।');
    if (refNo.length > 50)
      return t('Reference number must be 50 characters or fewer.', 'क्रमांक 50 अक्षरों से अधिक नहीं होना चाहिए।');
    if (!payload.candidate_name)
      return t('Candidate name is required.', 'आवेदक का नाम आवश्यक है।');
    if (payload.candidate_name.length > 150)
      return t('Candidate name must be 150 characters or fewer.', 'आवेदक का नाम 150 अक्षरों से अधिक नहीं होना चाहिए।');
    const guardian = applications ? payload.primary_guardian_name : payload.guardian_name;
    if (!guardian) return t('Guardian name is required.', 'अभिभावक का नाम आवश्यक है।');
    if (guardian.length > 150)
      return t('Guardian name must be 150 characters or fewer.', 'अभिभावक का नाम 150 अक्षरों से अधिक नहीं होना चाहिए।');
    const phone = applications ? payload.guardian_phone : payload.phone;
    if (!phone) return t('Phone number is required.', 'फ़ोन नंबर आवश्यक है।');
    if (!/^[+\d\s()-]{7,25}$/.test(phone))
      return t('Enter a valid phone number (7–25 characters).', 'मान्य फ़ोन नंबर दर्ज करें (7–25 अक्षर)।');
    if (applications) {
      if (!payload.academic_session)
        return t('Please select an academic session.', 'कृपया शैक्षणिक सत्र चुनें।');
      if (!payload.applied_class)
        return t('Please select a class.', 'कृपया कक्षा चुनें।');
      if (!payload.date_of_birth)
        return t('Date of birth is required.', 'जन्म तिथि आवश्यक है।');
      const today = new Date().toISOString().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.date_of_birth) || payload.date_of_birth > today)
        return t('Enter a valid date of birth not in the future.', 'भविष्य से पहले की मान्य जन्म तिथि दर्ज करें।');
      if (!['female', 'male', 'other'].includes(payload.gender))
        return t('Please select a gender.', 'कृपया लिंग चुनें।');
      if (!payload.primary_guardian_relation)
        return t('Relationship is required.', 'संबंध आवश्यक है।');
      if (payload.primary_guardian_relation.length > 30)
        return t('Relationship must be 30 characters or fewer.', 'संबंध 30 अक्षरों से अधिक नहीं होना चाहिए।');
    } else {
      if (!payload.applied_grade_label)
        return t('Class is required.', 'कक्षा आवश्यक है।');
      if (payload.applied_grade_label.length > 60)
        return t('Class must be 60 characters or fewer.', 'कक्षा 60 अक्षरों से अधिक नहीं होनी चाहिए।');
    }
    return null;
  }
  const rows = list.data?.filter((r) =>
    [r.candidate_name, r.application_number, r.enquiry_number, r.applied_grade_label]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="inline-flex h-8 items-center gap-0.5 rounded-[4px] border border-border/80 bg-slate-100 p-0.5">
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => switchTab(false)}
            className={cn(
              'h-7 px-3 rounded-[3px] text-xs font-bold transition-colors cursor-pointer',
              !applications ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('Enquiries', 'पूछताछ')}
          </button>
          <button
            type="button"
            disabled={save.isPending}
            onClick={() => switchTab(true)}
            className={cn(
              'h-7 px-3 rounded-[3px] text-xs font-bold transition-colors cursor-pointer',
              applications ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t('Applications', 'आवेदन')}
          </button>
        </div>
      </VFPageToolbar>
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-2">
      {save.isError && (
        <p role="alert" className="text-destructive">
          {formatApiError(
            save.error,
            t,
            t(
              'Could not save. Check your permissions, fields and reference number.',
              'सहेजना विफल। अनुमति, विवरण और क्रमांक जाँचें।',
            ),
          )}
        </p>
      )}
      {save.isSuccess && <p role="status">{t('Record saved', 'विवरण सहेजा गया')}</p>}
      <div className="grid grid-cols-3 gap-4 items-start">
        <VFCard
          title={applications ? t('New application', 'नया आवेदन') : t('New enquiry', 'नई पूछताछ')}
        >
          <form
            noValidate
            key={seed?.id ?? path}
            className="space-y-3 text-sm"
            onChange={() => {
              if (formError) setFormError(null);
            }}
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const payload = trimFormData(form);
              const err = validateMainForm(payload);
              if (err) {
                setFormError(err);
                return;
              }
              setFormError(null);
              save.reset();
              save.mutate({ form, url: path, payload });
            }}
          >
            {input(
              applications ? 'application_number' : 'enquiry_number',
              t('Reference number', 'क्रमांक'),
              '',
              50,
            )}
            {input('candidate_name', t('Candidate name', 'आवेदक का नाम'), seed?.candidate_name)}
            {input(
              applications ? 'primary_guardian_name' : 'guardian_name',
              t('Guardian name', 'अभिभावक का नाम'),
              seed?.guardian_name,
            )}
            {input(
              applications ? 'guardian_phone' : 'phone',
              t('Phone', 'फ़ोन'),
              seed?.phone,
              25,
              'tel',
            )}
            {applications ? (
              <>
                <label className="block">
                  {t('Session', 'सत्र')}
                  <select name="academic_session" className={field} required>
                    <option value="">—</option>
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  {t('Class', 'कक्षा')}
                  <select
                    name="applied_class"
                    className={field}
                    required
                    defaultValue={
                      grades.data?.find((g) => g.name === seed?.applied_grade_label)?.id ?? ''
                    }
                  >
                    <option value="">—</option>
                    {grades.data?.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </label>
                {grades.isError && (
                  <div className="space-y-1">
                    <p role="alert" className="text-xs text-destructive">
                      {formatApiError(
                        grades.error,
                        t,
                        t('Could not load classes.', 'कक्षाएँ लोड नहीं हो सकीं।'),
                      )}
                    </p>
                    <VFButton type="button" onClick={() => grades.refetch()}>
                      {t('Reload classes', 'कक्षाएँ पुनः लोड करें')}
                    </VFButton>
                  </div>
                )}
                {input('date_of_birth', t('Date of birth', 'जन्म तिथि'), '', 10, 'date')}
                <label className="block">
                  {t('Gender', 'लिंग')}
                  <select required name="gender" className={field}>
                    <option value="">—</option>
                    <option value="female">{t('Female', 'महिला')}</option>
                    <option value="male">{t('Male', 'पुरुष')}</option>
                    <option value="other">{t('Other', 'अन्य')}</option>
                  </select>
                </label>
                {input('primary_guardian_relation', t('Relationship', 'संबंध'), '', 30)}
                <input type="hidden" name="blood_group" value="" />
              </>
            ) : (
              input('applied_grade_label', t('Class', 'कक्षा'), '', 60)
            )}
            {formError && (
              <p role="alert" className="text-destructive">
                {formError}
              </p>
            )}
            <VFButton type="submit" disabled={save.isPending}>
              {t('Save', 'सहेजें')}
            </VFButton>
            {seed && (
              <VFButton type="button" variant="outline" onClick={() => switchTab(true)}>
                {t('Clear', 'हटाएँ')}
              </VFButton>
            )}
          </form>
        </VFCard>
        <VFCard title={t('Register', 'रजिस्टर')} className="col-span-2">
          <input
            className={field}
            type="search"
            placeholder={t('Search by name, reference or class', 'नाम, क्रमांक या कक्षा खोजें')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {list.isPending && <p>{t('Loading…', 'लोड हो रहा है…')}</p>}
          {list.isError && (
            <div className="space-y-2 py-3">
              <p role="alert" className="text-sm text-destructive">
                {formatApiError(
                  list.error,
                  t,
                  t('Could not load records.', 'रिकॉर्ड लोड नहीं हो सके।'),
                )}
              </p>
              <VFButton onClick={() => list.refetch()}>{t('Retry', 'पुनः प्रयास करें')}</VFButton>
            </div>
          )}
          {rows?.length === 0 && (
            <p className="py-4">{t('No records found', 'कोई रिकॉर्ड नहीं मिला')}</p>
          )}
          {rows?.map((r) => {
            const availableSections =
              grades.data?.find((g) => g.id === r.applied_class)?.sections ?? [];
            return (
              <article className="py-4 border-b border-border space-y-2 text-sm" key={r.id}>
                <div className="flex gap-3 justify-between">
                  <h2 className="font-bold">
                    {r.candidate_name} · {r.applied_grade_label}
                  </h2>
                  <span>
                    {r.application_number ?? r.enquiry_number} · {r.stage ?? r.status}
                  </span>
                </div>
                <p>
                  {r.primary_guardian_name ?? r.guardian_name} · {r.guardian_phone ?? r.phone}
                </p>
                {!applications && (
                  <VFButton size="sm" disabled={save.isPending} onClick={() => switchTab(true, r)}>
                    {t('Start application', 'आवेदन भरें')}
                  </VFButton>
                )}
                {applications &&
                  r.stage &&
                  [
                    'pending',
                    'under_review',
                    'interview_scheduled',
                    'waitlisted',
                    'approved',
                  ].includes(r.stage) && (
                    <div className="space-y-2">
                      <form
                        noValidate
                        className="flex gap-3 items-end"
                        onChange={() => {
                          if (enrollErrors[r.id]) {
                            setEnrollErrors((prev) => {
                              const next = { ...prev };
                              delete next[r.id];
                              return next;
                            });
                          }
                        }}
                        onSubmit={(e) => {
                          e.preventDefault();
                          const form = e.currentTarget;
                          const enroll = r.stage === 'approved';
                          const payload = trimFormData(form);
                          if (enroll) {
                            let err: string | null = null;
                            if (!payload.admission_number) {
                              err = t('Admission number is required.', 'प्रवेश क्रमांक आवश्यक है।');
                            } else if (payload.admission_number.length > 50) {
                              err = t(
                                'Admission number must be 50 characters or fewer.',
                                'प्रवेश क्रमांक 50 अक्षरों से अधिक नहीं होना चाहिए।',
                              );
                            } else if (availableSections.length > 0 && !payload.section_id) {
                              err = t('Please select a section.', 'कृपया अनुभाग चुनें।');
                            } else if (payload.house_name && payload.house_name.length > 60) {
                              err = t(
                                'House name must be 60 characters or fewer.',
                                'सदन का नाम 60 अक्षरों से अधिक नहीं होना चाहिए।',
                              );
                            }
                            if (err) {
                              setEnrollErrors((prev) => ({ ...prev, [r.id]: err! }));
                              return;
                            }
                          }
                          setEnrollErrors((prev) => {
                            const next = { ...prev };
                            delete next[r.id];
                            return next;
                          });
                          setConfirmAction({
                            form,
                            url: path + r.id + (enroll ? '/enroll/' : '/approve/'),
                            payload,
                            title: enroll
                              ? t('Confirm Enrollment?', 'नामांकन की पुष्टि करें?')
                              : t('Approve Application?', 'आवेदन स्वीकृत करें?'),
                            description: `${enroll ? t('Enroll', 'नामांकन करें') : t('Approve', 'स्वीकृत करें')} · ${r.candidate_name}`,
                            confirmText: enroll ? t('Enroll', 'नामांकन करें') : t('Approve', 'स्वीकृत करें'),
                          });
                        }}
                      >
                        {r.stage === 'approved' && (
                          <>
                            {input(
                              'admission_number',
                              t('Admission number', 'प्रवेश क्रमांक'),
                              '',
                              50,
                            )}
                            <label>
                              {t('Section', 'अनुभाग')}
                              <select
                                name="section_id"
                                className={field}
                                required={availableSections.length > 0}
                              >
                                <option value="">—</option>
                                {availableSections.map((s) => (
                                  <option value={s.id} key={s.id}>
                                    {s.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {input('house_name', t('House', 'सदन'), '', 60, 'text', false)}
                          </>
                        )}
                        <VFButton type="submit" size="sm" disabled={save.isPending}>
                          {r.stage === 'approved'
                            ? t('Enroll', 'नामांकन करें')
                            : t('Approve', 'स्वीकृत करें')}
                        </VFButton>
                      </form>
                      {enrollErrors[r.id] && (
                        <p role="alert" className="text-xs text-destructive">
                          {enrollErrors[r.id]}
                        </p>
                      )}
                    </div>
                  )}
              </article>
            );
          })}
        </VFCard>
      </div>
      </div>
      <VFConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        title={confirmAction?.title || ''}
        description={confirmAction?.description || ''}
        confirmLabel={confirmAction?.confirmText || t('Confirm', 'पुष्टि करें')}
        cancelLabel={t('Cancel', 'रद्द करें')}
        onConfirm={() => {
          if (confirmAction) {
            save.reset();
            save.mutate({
              form: confirmAction.form,
              url: confirmAction.url,
              payload: confirmAction.payload,
            });
            setConfirmAction(null);
          }
        }}
      />
    </VFPageContainer>
  );
}
