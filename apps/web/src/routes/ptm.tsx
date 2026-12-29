import * as React from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { splitClassSection } from '@vidyafloww/utils';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFPagination,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  VFTabs,
  VFTextarea,
} from '@vidyafloww/ui';
import { CalendarPlus, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';

export const Route = createFileRoute('/ptm')({
  component: PTMSchedulerPage,
});

interface PTMSession {
  id: string;
  title: string;
  ptm_date: string;
  start_time: string;
  end_time: string;
  slot_duration_minutes: number;
  venue: string;
  classes_label: string;
  status: string;
  appointments_count: number;
}

interface PTMAppointment {
  id: string;
  session: string;
  session_title: string;
  ptm_date: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  parent_name: string;
  parent_phone: string;
  teacher_name: string;
  slot_time: string;
  status: string;
  teacher_remarks: string;
  follow_up_action: string;
}

function PTMSchedulerPage() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState<'sessions' | 'appointments'>('sessions');
  const [page, setPage] = React.useState(1);
  const [search, setSearch] = React.useState('');

  const [isSessionOpen, setIsSessionOpen] = React.useState(false);
  const [sessionForm, setSessionForm] = React.useState({
    title: '',
    ptm_date: new Date().toISOString().slice(0, 10),
    start_time: '09:00 AM',
    end_time: '01:00 PM',
    slot_duration_minutes: '15',
    venue: 'School Auditorium',
    classes_label: 'All Classes',
  });

  const [isApptOpen, setIsApptOpen] = React.useState(false);
  const [apptForm, setApptForm] = React.useState({
    session: '',
    student_name: '',
    admission_number: '',
    class_section_label: '',
    parent_name: '',
    parent_phone: '',
    teacher_name: '',
    slot_time: '09:15 AM',
    teacher_remarks: '',
  });
  const [deleteTarget, setDeleteTarget] = React.useState<{ type: 'session' | 'appt'; id: string } | null>(null);

  const sessionsQuery = useQuery({
    queryKey: ['campus-life-ptm-sessions', page],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: PTMSession[]; count: number }>(
          `/campus-life/ptm/sessions/?page=${page}&page_size=20`,
          { signal },
        )
      ).data,
  });

  const appointmentsQuery = useQuery({
    queryKey: ['campus-life-ptm-appointments', page, search],
    enabled: tab === 'appointments',
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: PTMAppointment[]; count: number }>(
          `/campus-life/ptm/appointments/?page=${page}&page_size=20${search.trim() ? `&q=${encodeURIComponent(search.trim())}` : ''}`,
          { signal },
        )
      ).data,
  });

  const sessions = sessionsQuery.data?.results ?? [];
  const appointments = appointmentsQuery.data?.results ?? [];
  const sessionTotal = sessionsQuery.data?.count ?? 0;
  const apptTotal = appointmentsQuery.data?.count ?? 0;

  const createSession = async () => {
    if (!sessionForm.title.trim()) {
      toast.error(tr('Session title is required.', 'सत्र शीर्षक आवश्यक है।'));
      return;
    }
    try {
      await apiClient.post('/campus-life/ptm/sessions/', {
        ...sessionForm,
        slot_duration_minutes: Number(sessionForm.slot_duration_minutes) || 15,
      });
      toast.success(tr('PTM session created.', 'पीटीएम सत्र बनाया गया।'));
      setIsSessionOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-sessions'] });
    } catch {
      toast.error(tr('Could not create PTM session.', 'पीटीएम सत्र नहीं बन सका।'));
    }
  };

  const createAppointment = async () => {
    if (!apptForm.session || !apptForm.student_name.trim() || !apptForm.parent_name.trim() || !apptForm.teacher_name.trim()) {
      toast.error(tr('Session, student, parent, and teacher are required.', 'सभी आवश्यक विवरण भरें।'));
      return;
    }
    try {
      await apiClient.post('/campus-life/ptm/appointments/', apptForm);
      toast.success(tr('Appointment booked.', 'स्लॉट बुक किया गया।'));
      setIsApptOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-sessions'] });
    } catch {
      toast.error(tr('Could not book appointment.', 'स्लॉट बुक नहीं हो सका।'));
    }
  };

  const markAppointmentComplete = async (id: string) => {
    try {
      await apiClient.patch(`/campus-life/ptm/appointments/${id}/`, { status: 'completed' });
      toast.success(tr('Marked as completed.', 'पूर्ण चिह्नित किया गया।'));
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-appointments'] });
    } catch {
      toast.error(tr('Could not update status.', 'स्थिति अपडेट नहीं हो सकी।'));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const path =
        deleteTarget.type === 'session'
          ? `/campus-life/ptm/sessions/${deleteTarget.id}/`
          : `/campus-life/ptm/appointments/${deleteTarget.id}/`;
      await apiClient.delete(path);
      toast.success(tr('Record deleted.', 'रिकॉर्ड हटाया गया।'));
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-sessions'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-appointments'] });
    } catch {
      toast.error(tr('Could not delete record.', 'रिकॉर्ड हटाया नहीं जा सका।'));
    }
  };

  return (
    <VFPageContainer className="space-y-2 p-2">
      <VFPageToolbar>
        <div className="min-w-0">
          <h1 className="text-sm font-bold text-foreground truncate">{tr('PTM Scheduler', 'पीटीएम शेड्यूलर')}</h1>
          <p className="text-[11px] text-muted-foreground truncate">
            {tr(
              'Schedule parent-teacher meeting sessions, book slots, and log follow-up remarks.',
              'अभिभावक-शिक्षक बैठक सत्र, स्लॉट बुकिंग और फॉलो-अप टिप्पणियाँ।',
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            leftIcon={<CalendarPlus className="h-3.5 w-3.5" />}
            onClick={() => {
              if (!apptForm.session && sessions[0]?.id) {
                setApptForm((p) => ({ ...p, session: sessions[0].id }));
              }
              setIsApptOpen(true);
            }}
          >
            {tr('Book Slot', 'स्लॉट बुक करें')}
          </VFButton>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => setIsSessionOpen(true)}
          >
            {tr('New PTM Session', 'नया सत्र')}
          </VFButton>
        </div>
      </VFPageToolbar>

      <VFCard bodyClassName="p-2 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <VFTabs
            activeTabId={tab}
            onTabChange={(v) => {
              setTab(v as 'sessions' | 'appointments');
              setPage(1);
            }}
            items={[
              { id: 'sessions', label: tr('PTM Sessions', 'सत्र सूची') },
              { id: 'appointments', label: tr('Booked Slots', 'बुक स्लॉट') },
            ]}
          />
          {tab === 'appointments' && (
            <VFSearchBar
              value={search}
              onSearch={(v) => {
                setSearch(v);
                setPage(1);
              }}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder={tr('Search student, parent, teacher...', 'छात्र, अभिभावक, शिक्षक खोजें...')}
              className="w-64"
            />
          )}
        </div>

        {tab === 'sessions' ? (
          sessionsQuery.isLoading ? (
            <VFLoadingTable rows={5} cols={6} />
          ) : sessions.length === 0 ? (
            <VFEmptyState
              compact
              title={tr('No PTM sessions scheduled', 'कोई पीटीएम सत्र नहीं है')}
              description={tr('Create a PTM session to start booking parent slots.', 'स्लॉट बुकिंग शुरू करने के लिए नया पीटीएम सत्र बनाएँ।')}
            />
          ) : (
            <div className="space-y-2">
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Title', 'शीर्षक')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Date', 'तिथि')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Time', 'समय')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Venue', 'स्थान')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Classes', 'कक्षाएँ')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Slots', 'स्लॉट')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{tr('Action', 'कार्य')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {sessions.map((s) => (
                    <VFTableRow key={s.id}>
                      <VFTableCell className="font-semibold text-foreground">{s.title}</VFTableCell>
                      <VFTableCell align="center" className="text-xs tabular-nums">{s.ptm_date}</VFTableCell>
                      <VFTableCell align="center" className="text-xs tabular-nums">{s.start_time} – {s.end_time}</VFTableCell>
                      <VFTableCell className="text-xs text-muted-foreground">{s.venue}</VFTableCell>
                      <VFTableCell align="center" className="text-xs">{s.classes_label}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge size="md" variant="outline">{s.appointments_count}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge size="md" variant={s.status === 'completed' ? 'success' : 'info'}>{s.status}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right">
                        <VFButton
                          size="icon"
                          variant="outline"
                          className="h-7 w-7 rounded-[4px]"
                          aria-label={tr('Delete session', 'सत्र हटाएँ')}
                          onClick={() => setDeleteTarget({ type: 'session', id: s.id })}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                        </VFButton>
                      </VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
              <VFPagination currentPage={page} totalPages={Math.max(1, Math.ceil(sessionTotal / 20))} totalItems={sessionTotal} pageSize={20} onPageChange={setPage} />
            </div>
          )
        ) : appointmentsQuery.isLoading ? (
          <VFLoadingTable rows={5} cols={7} />
        ) : appointments.length === 0 ? (
          <VFEmptyState
            compact
            title={tr('No appointments booked yet', 'अभी कोई स्लॉट बुक नहीं है')}
            description={tr('Click "Book Slot" to schedule a parent-teacher meeting.', 'बैठक बुक करने के लिए "स्लॉट बुक करें" दबाएँ।')}
          />
        ) : (
          <div className="space-y-2">
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Student Name', 'छात्र का नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Class', 'कक्षा')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Section', 'सेक्शन')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Parent', 'अभिभावक')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Teacher', 'शिक्षक')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Slot', 'समय')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {appointments.map((a) => {
                  const cs = splitClassSection(a.class_section_label);
                  return (
                    <VFTableRow key={a.id}>
                      <VFTableCell className="font-semibold text-foreground">{a.student_name}</VFTableCell>
                      <VFTableCell align="center" className="text-xs">{cs.className}</VFTableCell>
                      <VFTableCell align="center" className="text-xs text-muted-foreground">{cs.section}</VFTableCell>
                      <VFTableCell className="text-xs">{a.parent_name}</VFTableCell>
                      <VFTableCell className="text-xs">{a.teacher_name}</VFTableCell>
                      <VFTableCell align="center" className="text-xs tabular-nums">{a.slot_time}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge size="md" variant={a.status === 'completed' ? 'success' : a.status === 'cancelled' ? 'danger' : 'warning'}>
                          {a.status}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right">
                        <div className="inline-flex items-center gap-1">
                          {a.status === 'booked' && (
                            <VFButton
                              size="icon"
                              variant="outline"
                              className="h-7 w-7 rounded-[4px]"
                              title={tr('Mark completed', 'पूर्ण चिह्नित करें')}
                              onClick={() => void markAppointmentComplete(a.id)}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            </VFButton>
                          )}
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px]"
                            onClick={() => setDeleteTarget({ type: 'appt', id: a.id })}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </VFButton>
                        </div>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
            <VFPagination currentPage={page} totalPages={Math.max(1, Math.ceil(apptTotal / 20))} totalItems={apptTotal} pageSize={20} onPageChange={setPage} />
          </div>
        )}
      </VFCard>

      <VFDrawer
        isOpen={isSessionOpen}
        onClose={() => setIsSessionOpen(false)}
        title={tr('New PTM Session', 'नया पीटीएम सत्र')}
        bodyClassName="p-3 space-y-2"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsSessionOpen(false)}>{tr('Cancel', 'रद्द करें')}</VFButton>
            <VFButton size="sm" onClick={() => void createSession()}>{tr('Save Session', 'सहेजें')}</VFButton>
          </div>
        }
      >
        <VFInput label={tr('Title', 'शीर्षक')} value={sessionForm.title} onChange={(e) => setSessionForm((p) => ({ ...p, title: e.target.value }))} />
        <VFInput type="date" label={tr('Date', 'तिथि')} value={sessionForm.ptm_date} onChange={(e) => setSessionForm((p) => ({ ...p, ptm_date: e.target.value }))} />
        <div className="grid grid-cols-2 gap-2">
          <VFInput label={tr('Start Time', 'प्रारंभ')} value={sessionForm.start_time} onChange={(e) => setSessionForm((p) => ({ ...p, start_time: e.target.value }))} />
          <VFInput label={tr('End Time', 'समाप्ति')} value={sessionForm.end_time} onChange={(e) => setSessionForm((p) => ({ ...p, end_time: e.target.value }))} />
        </div>
        <VFInput label={tr('Venue', 'स्थान')} value={sessionForm.venue} onChange={(e) => setSessionForm((p) => ({ ...p, venue: e.target.value }))} />
        <VFInput label={tr('Classes', 'कक्षाएँ')} value={sessionForm.classes_label} onChange={(e) => setSessionForm((p) => ({ ...p, classes_label: e.target.value }))} />
      </VFDrawer>

      <VFDrawer
        isOpen={isApptOpen}
        onClose={() => setIsApptOpen(false)}
        title={tr('Book PTM Appointment', 'पीटीएम स्लॉट बुक करें')}
        bodyClassName="p-3 space-y-2"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsApptOpen(false)}>{tr('Cancel', 'रद्द करें')}</VFButton>
            <VFButton size="sm" onClick={() => void createAppointment()}>{tr('Book Slot', 'बुक करें')}</VFButton>
          </div>
        }
      >
        <VFSelect
          label={tr('Session', 'सत्र')}
          value={apptForm.session}
          onChange={(e) => setApptForm((p) => ({ ...p, session: String(e.target.value) }))}
          options={[
            { value: '', label: tr('Select session...', 'सत्र चुनें...') },
            ...sessions.map((s) => ({ value: s.id, label: `${s.title} (${s.ptm_date})` })),
          ]}
        />
        <VFInput label={tr('Student Name', 'छात्र का नाम')} value={apptForm.student_name} onChange={(e) => setApptForm((p) => ({ ...p, student_name: e.target.value }))} />
        <div className="grid grid-cols-2 gap-2">
          <VFInput label={tr('Adm No.', 'प्रवेश सं.')} value={apptForm.admission_number} onChange={(e) => setApptForm((p) => ({ ...p, admission_number: e.target.value }))} />
          <VFInput label={tr('Class-Section', 'कक्षा-सेक्शन')} placeholder="10-A" value={apptForm.class_section_label} onChange={(e) => setApptForm((p) => ({ ...p, class_section_label: e.target.value }))} />
        </div>
        <VFInput label={tr('Parent Name', 'अभिभावक का नाम')} value={apptForm.parent_name} onChange={(e) => setApptForm((p) => ({ ...p, parent_name: e.target.value }))} />
        <VFInput label={tr('Teacher Name', 'शिक्षक का नाम')} value={apptForm.teacher_name} onChange={(e) => setApptForm((p) => ({ ...p, teacher_name: e.target.value }))} />
        <VFInput label={tr('Slot Time', 'स्लॉट समय')} value={apptForm.slot_time} onChange={(e) => setApptForm((p) => ({ ...p, slot_time: e.target.value }))} />
        <VFTextarea label={tr('Remarks', 'टिप्पणी')} rows={2} value={apptForm.teacher_remarks} onChange={(e) => setApptForm((p) => ({ ...p, teacher_remarks: e.target.value }))} />
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title={tr('Delete PTM record?', 'रिकॉर्ड हटाएँ?')}
        description={tr('This action cannot be undone.', 'यह क्रिया वापस नहीं हो सकती।')}
        confirmLabel={tr('Delete', 'हटाएँ')}
        variant="danger"
      />
    </VFPageContainer>
  );
}
