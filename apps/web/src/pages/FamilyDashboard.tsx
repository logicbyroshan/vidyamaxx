import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer, VFSelect, VFStatCard } from '@vidyafloww/ui';
import { BookOpenCheck, CalendarCheck, GraduationCap, IndianRupee, LayoutDashboard, MessageSquare } from 'lucide-react';
import { DiscussionBoardPanel } from '../components/academics/DiscussionBoardPanel';
import { FamilyExamSeatsPanel } from '../components/examinations/FamilyExamSeatsPanel';
import { TransportFamilyLivePanel } from '../components/transport/TransportFamilyLivePanel';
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
    exam_marks: {
      examination_code?: string;
      examination_name?: string;
      subject_name: string;
      obtained_marks: string;
      max_marks: string;
      grade?: string;
    }[];
  }[];
  homework: { class_section: string; title: string; subject: string; due_date: string | null }[];
  events: { title: string; start_date: string | null }[];
  circulars: { title: string; message_body: string }[];
}

function normalizeClassLabel(label: string | null | undefined): string {
  return (label ?? '').replace(/^class\s+/i, '').trim().toLowerCase();
}

export function FamilyDashboard() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const membership = useGlobalStore((s) => s.activeMembership);
  const isParent = membership?.user_type === 'PARENT';
  const activeBranchId = useGlobalStore((s) => s.activeBranchId);
  const [selected, setSelected] = useState('');
  const [activeTab, setActiveTab] = useState<'overview' | 'discussions'>('overview');
  const { data, isError, refetch, isFetching } = useQuery({
    queryKey: ['family-overview', membership?.id, membership?.school_id, activeBranchId],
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
    <VFPageContainer className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label={hi ? 'पोर्टल अनुभाग' : 'Portal sections'}
          className="inline-flex items-center gap-1 rounded-[4px] border border-border bg-card p-0.5 h-8"
        >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'overview'}
              onClick={() => setActiveTab('overview')}
              className={`h-full px-3 text-xs font-bold rounded-[3px] transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-muted text-foreground border border-border/70'
                  : 'text-muted-foreground hover:text-foreground border border-transparent'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>{hi ? 'अवलोकन' : 'Overview'}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'discussions'}
              onClick={() => setActiveTab('discussions')}
              className={`h-full px-3 text-xs font-bold rounded-[3px] transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'discussions'
                  ? 'bg-muted text-foreground border border-border/70'
                  : 'text-muted-foreground hover:text-foreground border border-transparent'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{hi ? 'चर्चा मंच' : 'Discussion Board'}</span>
            </button>
          </div>
        <div className="flex items-center gap-2">
          {activeTab === 'overview' && data && data.children.length > 1 && (
            <VFSelect
              size="sm"
              wrapperClassName="w-auto min-w-[200px]"
              value={child?.id ?? ''}
              onChange={(event) => setSelected(String(event.target.value))}
              options={data.children.map((item) => ({
                label: `${item.full_name} · ${item.class_section}`,
                value: item.id,
              }))}
            />
          )}
          {activeTab === 'overview' && (
            <VFButton disabled={isFetching || !membership?.school_id} onClick={() => void refetch()}>
              {hi ? 'रीफ़्रेश करें' : 'Refresh'}
            </VFButton>
          )}
        </div>
      </div>

      {activeTab === 'discussions' ? (
        <DiscussionBoardPanel compact />
      ) : isError || !membership?.school_id ? (
        <VFCard className="rounded-[4px] border border-destructive/40 p-5 space-y-3">
          <p role="alert" className="text-sm font-medium text-destructive">
            {hi ? 'स्कूल रिकॉर्ड उपलब्ध नहीं हैं।' : 'School records could not be loaded.'}
          </p>
          {membership?.school_id && (
            <VFButton size="sm" disabled={isFetching} onClick={() => void refetch()}>
              {hi ? 'पुनः प्रयास करें' : 'Retry'}
            </VFButton>
          )}
        </VFCard>
      ) : !data ? (
        <VFCard className="rounded-[4px] p-5">
          <p role="status" className="text-sm text-muted-foreground">
            {hi ? 'रिकॉर्ड लोड हो रहे हैं…' : 'Loading records…'}
          </p>
        </VFCard>
      ) : !child ? (
        <VFCard className="rounded-[4px] p-5">
          <p className="text-sm text-muted-foreground">
            {hi
              ? 'इस खाते से कोई विद्यार्थी नहीं जुड़ा है। स्कूल से संपर्क करें।'
              : 'No student is linked to this account. Contact your school.'}
          </p>
        </VFCard>
      ) : (
        <>
          <p className="font-semibold">
            {child.full_name} · {child.class_section}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
            {isParent ? (
              <VFStatCard
                title={hi ? 'बकाया शुल्क' : 'Fees due'}
                value={currency.format(
                  child.invoices.reduce((sum, invoice) => sum + Number(invoice.due_amount_inr), 0),
                )}
                icon={<IndianRupee />}
                accentColor="amber"
              />
            ) : (
              <VFStatCard
                title={hi ? 'कक्षा का गृहकार्य' : 'Class assignments'}
                value={data.homework.filter((item) =>
                  Boolean(child.class_section) &&
                  normalizeClassLabel(item.class_section) === normalizeClassLabel(child.class_section)
                ).length}
                icon={<BookOpenCheck />}
                accentColor="amber"
              />
            )}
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
                .filter(
                  (item) =>
                    Boolean(child.class_section) &&
                    normalizeClassLabel(item.class_section) ===
                      normalizeClassLabel(child.class_section),
                )
                .map((item) => [item.subject + ' · ' + item.title, date(item.due_date)]),
            )}
            {panel(
              hi ? 'हाल की उपस्थिति' : 'Recent attendance',
              child.recent_attendance.map((item) => [date(item.date), item.status]),
            )}
            {panel(
              hi ? 'परीक्षा अंक' : 'Exam marks',
              child.exam_marks.map((item) => [
                item.examination_name
                  ? `${item.subject_name} · ${item.examination_name}`
                  : item.subject_name,
                item.grade
                  ? `${item.obtained_marks} / ${item.max_marks} (${item.grade})`
                  : `${item.obtained_marks} / ${item.max_marks}`,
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <FamilyExamSeatsPanel studentId={child.id} />
            <TransportFamilyLivePanel scope={`${membership?.id ?? ''}:${membership?.school_id ?? ''}:${activeBranchId ?? ''}:${child.id}`} />
          </div>
        </>
      )}
    </VFPageContainer>
  );
}
