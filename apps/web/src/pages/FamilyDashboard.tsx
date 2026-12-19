import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer, VFStatCard } from '@vidyafloww/ui';
import { CalendarCheck, GraduationCap, IndianRupee } from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

interface Overview {
  children: {
    id: string;
    full_name: string;
    class_section: string;
    attendance_pct: string;
    gpa: string;
    library_loans?: { title: string; due_date: string }[];
    transport?: { route: string; stop: string } | null;
    hostel?: { block: string; room: string } | null;
    recent_attendance: { date: string; status: string }[];
    invoices: { invoice_number: string; due_amount_inr: string }[];
    exam_marks: { subject_name: string; obtained_marks: string; max_marks: string }[];
  }[];
  homework: { class_section: string; title: string; subject: string; due_date: string | null }[];
  events: { title: string; start_date: string | null }[];
  circulars: { title: string; message_body: string }[];
}

export function FamilyDashboard() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const membership = useGlobalStore((s) => s.activeMembership);
  const [selected, setSelected] = useState('');
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ['family-overview', membership?.id, membership?.school_id],
    enabled: Boolean(membership?.school_id),
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ data: Overview }>('/api/v1/portal/overview/', {
        signal,
      });
      return response.data.data;
    },
  });

  const child = data?.children.find((item) => item.id === selected) ?? data?.children[0];
  const currency = new Intl.NumberFormat(hi ? 'hi-IN' : 'en-IN', {
    style: 'currency',
    currency: 'INR',
  });
  const date = (value: string | null) =>
    value
      ? new Date(value + 'T00:00:00').toLocaleDateString(hi ? 'hi-IN' : 'en-IN', {
          dateStyle: 'medium',
        })
      : '—';

  function panel(title: string, rows: string[][]) {
    return (
      <VFCard className="rounded-[4px] p-5">
        <h2 className="mb-2 text-lg font-semibold">{title}</h2>
        {rows.length === 0 && (
          <p className="text-muted-foreground">{hi ? 'कोई रिकॉर्ड नहीं' : 'No records yet'}</p>
        )}
        <ul className="max-h-72 divide-y overflow-auto">
          {rows.map(([label, detail], index) => (
            <li key={index} className="flex flex-wrap justify-between gap-x-4 py-2 text-sm">
              <span className="font-medium">{label}</span>
              <span className="whitespace-pre-wrap break-words text-muted-foreground">
                {detail}
              </span>
            </li>
          ))}
        </ul>
      </VFCard>
    );
  }

  return (
    <VFPageContainer>
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">{hi ? 'विद्यार्थी डैशबोर्ड' : 'Student dashboard'}</h1>
        {data && data.children.length > 1 && (
          <select
            aria-label={hi ? 'विद्यार्थी चुनें' : 'Select student'}
            className="rounded-[4px] border bg-white px-3 py-2"
            value={child?.id}
            onChange={(event) => setSelected(event.target.value)}
          >
            {data.children.map((item) => (
              <option key={item.id} value={item.id}>
                {item.full_name} · {item.class_section}
              </option>
            ))}
          </select>
        )}
        <VFButton disabled={isFetching || !membership?.school_id} onClick={() => void refetch()}>
          {hi ? 'रीफ़्रेश करें' : 'Refresh'}
        </VFButton>
      </div>
      {isError || !membership?.school_id ? (
        <p role="alert">
          {hi ? 'स्कूल रिकॉर्ड उपलब्ध नहीं हैं।' : 'School records could not be loaded.'}
        </p>
      ) : !data ? (
        <p role="status">{hi ? 'रिकॉर्ड लोड हो रहे हैं…' : 'Loading records…'}</p>
      ) : !child ? (
        <p>
          {hi
            ? 'इस खाते से कोई विद्यार्थी नहीं जुड़ा है। स्कूल से संपर्क करें।'
            : 'No student is linked to this account. Contact your school.'}
        </p>
      ) : (
        <>
          <p className="font-semibold">
            {child.full_name} · {child.class_section}
          </p>
          <div className="grid grid-cols-3 gap-4">
            <VFStatCard
              title={hi ? 'उपस्थिति' : 'Attendance'}
              value={child.attendance_pct + '%'}
              icon={<CalendarCheck />}
              accentColor="emerald"
            />
            <VFStatCard
              title={hi ? 'ग्रेड औसत' : 'GPA'}
              value={child.gpa}
              icon={<GraduationCap />}
              accentColor="blue"
            />
            <VFStatCard
              title={hi ? 'बकाया शुल्क' : 'Fees due'}
              value={currency.format(
                child.invoices.reduce((sum, inv) => sum + Number(inv.due_amount_inr), 0),
              )}
              icon={<IndianRupee />}
              accentColor="amber"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            {panel(
              hi ? 'पुस्तकें और वापसी तिथि' : 'Books on loan and due dates',
              (child.library_loans ?? []).map((loan) => [loan.title, date(loan.due_date)]),
            )}
            {panel(
              hi ? 'परिवहन और छात्रावास' : 'Transport and hostel',
              [
                ...(child.transport ? [[child.transport.route, child.transport.stop] as [string, string]] : []),
                ...(child.hostel ? [[child.hostel.block, child.hostel.room] as [string, string]] : []),
              ],
            )}
            {panel(
              hi ? 'गृहकार्य' : 'Homework',
              data.homework
                .filter((item) => child.class_section && item.class_section === child.class_section)
                .map((item) => [item.subject + ' · ' + item.title, date(item.due_date)]),
            )}
            {panel(
              hi ? 'हाल की उपस्थिति' : 'Recent attendance',
              child.recent_attendance.map((item) => [date(item.date), item.status]),
            )}
            {panel(
              hi ? 'परीक्षा अंक' : 'Exam marks',
              child.exam_marks.map((item) => [
                item.subject_name,
                item.obtained_marks + ' / ' + item.max_marks,
              ]),
            )}
            {panel(
              hi ? 'बकाया राशि प्रति बिल' : 'Amount due by invoice',
              child.invoices.map((item) => [
                item.invoice_number,
                currency.format(Number(item.due_amount_inr)),
              ]),
            )}
            {panel(
              hi ? 'सूचनाएँ' : 'Circulars',
              data.circulars.map((item) => [item.title, item.message_body]),
            )}
            {panel(
              hi ? 'स्कूल कैलेंडर' : 'School calendar',
              data.events.map((item) => [item.title, date(item.start_date)]),
            )}
          </div>
        </>
      )}
    </VFPageContainer>
  );
}
