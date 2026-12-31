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
import {
  CalendarPlus,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mic,
  MicOff,
  PhoneOff,
  Play,
  Plus,
  Radio,
  Trash2,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useTranslation } from '../hooks/useTranslation';

export const Route = createFileRoute('/ptm')({
  component: PTMSchedulerPage,
});

type MeetingMode = 'google_meet' | 'in_person' | 'hybrid';
type LiveStatus = 'scheduled' | 'live' | 'ended';
type PTMTab = 'sessions' | 'appointments' | 'live-meet';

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
  meeting_mode: MeetingMode;
  meeting_link: string;
  live_status: LiveStatus;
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
  meeting_mode: MeetingMode;
  meeting_link: string;
  live_status: LiveStatus;
  teacher_remarks: string;
  follow_up_action: string;
}

function MeetingModeBadge({ mode, tr }: { mode?: MeetingMode; tr: (en: string, h: string) => string }) {
  if (mode === 'in_person') {
    return (
      <VFBadge size="sm" variant="outline">
        {tr('In-Person', 'प्रत्यक्ष')}
      </VFBadge>
    );
  }
  if (mode === 'hybrid') {
    return (
      <VFBadge size="sm" variant="info">
        {tr('Hybrid', 'हाइब्रिड')}
      </VFBadge>
    );
  }
  return (
    <VFBadge size="sm" variant="success">
      Google Meet
    </VFBadge>
  );
}

function LiveStatusIndicator({ liveStatus, tr }: { liveStatus?: LiveStatus; tr: (en: string, h: string) => string }) {
  if (liveStatus === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
        <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
        LIVE
      </span>
    );
  }
  if (liveStatus === 'ended') {
    return (
      <VFBadge size="sm" variant="outline">
        {tr('Ended', 'समाप्त')}
      </VFBadge>
    );
  }
  return (
    <VFBadge size="sm" variant="warning">
      {tr('Scheduled', 'निर्धारित')}
    </VFBadge>
  );
}

function PTMSchedulerPage() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState<PTMTab>('sessions');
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
    meeting_mode: 'google_meet' as MeetingMode,
    meeting_link: '',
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
    meeting_mode: 'google_meet' as MeetingMode,
    meeting_link: '',
    teacher_remarks: '',
  });
  const [deleteTarget, setDeleteTarget] = React.useState<{ type: 'session' | 'appt'; id: string } | null>(null);

  // Live Meet Room state
  const [selectedLiveSessionId, setSelectedLiveSessionId] = React.useState<string>('');
  const [selectedLiveApptId, setSelectedLiveApptId] = React.useState<string>('');
  const [liveRemarks, setLiveRemarks] = React.useState('');
  const [liveFollowUp, setLiveFollowUp] = React.useState('');
  const [micOn, setMicOn] = React.useState(false);
  const [camOn, setCamOn] = React.useState(false);
  const [mediaError, setMediaError] = React.useState<string | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);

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

  const sessions = React.useMemo(() => sessionsQuery.data?.results ?? [], [sessionsQuery.data]);
  const appointments = appointmentsQuery.data?.results ?? [];
  const sessionTotal = sessionsQuery.data?.count ?? 0;
  const apptTotal = appointmentsQuery.data?.count ?? 0;

  // Auto-select first session for Live Meet Room
  React.useEffect(() => {
    if (!selectedLiveSessionId && sessions.length > 0) {
      const liveFirst = sessions.find((s) => s.live_status === 'live') ?? sessions[0];
      setSelectedLiveSessionId(liveFirst.id);
    }
  }, [sessions, selectedLiveSessionId]);

  const liveQueueQuery = useQuery({
    queryKey: ['campus-life-ptm-live-queue', selectedLiveSessionId],
    enabled: tab === 'live-meet' && Boolean(selectedLiveSessionId),
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: PTMAppointment[]; count: number }>(
          `/campus-life/ptm/appointments/?session_id=${encodeURIComponent(selectedLiveSessionId)}&page_size=50`,
          { signal },
        )
      ).data,
  });

  const liveQueue = React.useMemo(() => liveQueueQuery.data?.results ?? [], [liveQueueQuery.data]);
  const activeLiveSession = React.useMemo(
    () => sessions.find((s) => s.id === selectedLiveSessionId) ?? null,
    [sessions, selectedLiveSessionId],
  );
  const activeLiveAppt = React.useMemo(
    () => liveQueue.find((a) => a.id === selectedLiveApptId) ?? null,
    [liveQueue, selectedLiveApptId],
  );

  // Sync remarks/follow-up when selecting a slot in Live Meet Room
  React.useEffect(() => {
    if (activeLiveAppt) {
      setLiveRemarks(activeLiveAppt.teacher_remarks || '');
      setLiveFollowUp(activeLiveAppt.follow_up_action || '');
    } else {
      setLiveRemarks('');
      setLiveFollowUp('');
    }
  }, [activeLiveAppt]);

  // Camera / Mic preview lifecycle with graceful fallback
  const stopMediaStream = React.useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    if (tab !== 'live-meet' || (!camOn && !micOn)) {
      stopMediaStream();
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMediaError(tr('Camera/Mic preview unavailable in this browser.', 'इस ब्राउज़र में कैमरा/माइक उपलब्ध नहीं है।'));
      return;
    }
    setMediaError(null);
    void navigator.mediaDevices
      .getUserMedia({ video: camOn, audio: micOn })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        stopMediaStream();
        streamRef.current = stream;
        if (videoRef.current && camOn) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMediaError(
            tr(
              'No camera/mic permission or device detected. Showing avatar preview.',
              'कैमरा/माइक अनुमति नहीं मिली। अवतार प्रीव्यू दिखाया जा रहा है।',
            ),
          );
          setCamOn(false);
          setMicOn(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [tab, camOn, micOn, stopMediaStream]);

  React.useEffect(() => () => stopMediaStream(), [stopMediaStream]);

  const copyMeetLink = async (link: string) => {
    if (!link) {
      showToast({ type: 'error', title: tr('No Google Meet link available.', 'कोई मीट लिंक उपलब्ध नहीं है।') });
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      showToast({ type: 'success', title: tr('Google Meet link copied.', 'मीट लिंक कॉपी किया गया।') });
    } catch {
      showToast({ type: 'error', title: tr('Could not copy link.', 'लिंक कॉपी नहीं हो सका।') });
    }
  };

  const openGoogleMeet = (link: string) => {
    if (!link) {
      showToast({ type: 'error', title: tr('Start the Meet first to generate a room link.', 'लिंक बनाने के लिए पहले मीट शुरू करें।') });
      return;
    }
    window.open(link, '_blank', 'noopener,noreferrer');
  };

  const toggleSessionLive = async (sessionId: string, action: 'start' | 'end', switchToRoom = false) => {
    try {
      await apiClient.post(`/campus-life/ptm/sessions/${sessionId}/live/`, { action });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-sessions'] });
      if (action === 'start') {
        showToast({ type: 'success', title: tr('Live Google Meet started.', 'लाइव गूगल मीट शुरू हो गई।') });
        setSelectedLiveSessionId(sessionId);
        if (switchToRoom) setTab('live-meet');
      } else {
        showToast({ type: 'success', title: tr('Live Meet ended.', 'लाइव मीट समाप्त हुई।') });
      }
    } catch {
      showToast({ type: 'error', title: tr('Could not update live Meet state.', 'लाइव मीट स्थिति अपडेट नहीं हो सकी।') });
    }
  };

  const toggleApptLive = async (appt: PTMAppointment, action: 'start' | 'end', switchToRoom = false) => {
    try {
      await apiClient.post(`/campus-life/ptm/appointments/${appt.id}/live/`, { action });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-live-queue'] });
      if (action === 'start') {
        showToast({ type: 'success', title: tr('Slot Meet is now LIVE.', 'स्लॉट मीट अब लाइव है।') });
        setSelectedLiveSessionId(appt.session);
        setSelectedLiveApptId(appt.id);
        if (switchToRoom) setTab('live-meet');
      } else {
        showToast({ type: 'success', title: tr('Slot Meet ended.', 'स्लॉट मीट समाप्त हुई।') });
      }
    } catch {
      showToast({ type: 'error', title: tr('Could not update slot live status.', 'स्लॉट लाइव स्थिति अपडेट नहीं हो सकी।') });
    }
  };

  const createSession = async () => {
    if (!sessionForm.title.trim()) {
      showToast({ type: 'error', title: tr('Session title is required.', 'सत्र शीर्षक आवश्यक है।') });
      return;
    }
    try {
      await apiClient.post('/campus-life/ptm/sessions/', {
        ...sessionForm,
        slot_duration_minutes: Number(sessionForm.slot_duration_minutes) || 15,
      });
      showToast({ type: 'success', title: tr('PTM session created.', 'पीटीएम सत्र बनाया गया।') });
      setIsSessionOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-sessions'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not create PTM session.', 'पीटीएम सत्र नहीं बन सका।') });
    }
  };

  const createAppointment = async () => {
    if (!apptForm.session || !apptForm.student_name.trim() || !apptForm.parent_name.trim() || !apptForm.teacher_name.trim()) {
      showToast({ type: 'error', title: tr('Session, student, parent, and teacher are required.', 'सभी आवश्यक विवरण भरें।') });
      return;
    }
    try {
      await apiClient.post('/campus-life/ptm/appointments/', apptForm);
      showToast({ type: 'success', title: tr('Appointment booked.', 'स्लॉट बुक किया गया।') });
      setIsApptOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-sessions'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-live-queue'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not book appointment.', 'स्लॉट बुक नहीं हो सका।') });
    }
  };

  const markAppointmentComplete = async (id: string, remarks?: string, followUp?: string) => {
    try {
      const payload: Record<string, string> = { status: 'completed' };
      if (remarks !== undefined) payload.teacher_remarks = remarks;
      if (followUp !== undefined) payload.follow_up_action = followUp;
      await apiClient.patch(`/campus-life/ptm/appointments/${id}/`, payload);
      showToast({ type: 'success', title: tr('Marked as completed.', 'पूर्ण चिह्नित किया गया।') });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-live-queue'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not update status.', 'स्थिति अपडेट नहीं हो सकी।') });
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
      showToast({ type: 'success', title: tr('Record deleted.', 'रिकॉर्ड हटाया गया।') });
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-sessions'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-appointments'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-ptm-live-queue'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not delete record.', 'रिकॉर्ड हटाया नहीं जा सका।') });
    }
  };

  const activeMeetLink = activeLiveAppt?.meeting_link || activeLiveSession?.meeting_link || '';
  const activeMeetIsLive =
    activeLiveAppt ? activeLiveAppt.live_status === 'live' : activeLiveSession?.live_status === 'live';

  return (
    <VFPageContainer className="p-2">
      <VFCard bodyClassName="p-0">
        {/* Compact Top Bar: Tabs + Search + Actions (No Page Heading) */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
          <VFTabs
            variant="pills"
            activeTabId={tab}
            onTabChange={(v) => {
              setTab(v as PTMTab);
              setPage(1);
            }}
            items={[
              { id: 'sessions', label: tr('PTM Sessions', 'सत्र सूची') },
              { id: 'appointments', label: tr('Booked Slots', 'बुक स्लॉट') },
              {
                id: 'live-meet',
                label: tr('Live Meet Room', 'लाइव मीट रूम'),
                icon: <Video className="h-3.5 w-3.5" />,
              },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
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
                className="w-56"
              />
            )}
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
              {tr('New Session', 'नया सत्र')}
            </VFButton>
          </div>
        </div>

        <div className="p-2.5 space-y-2">
          {tab === 'sessions' ? (
            sessionsQuery.isLoading ? (
              <VFLoadingTable rows={5} cols={8} />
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
                      <VFTableHeaderCell align="center">{tr('Mode', 'मोड')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="center">{tr('Live Status', 'लाइव स्थिति')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="center">{tr('Slots', 'स्लॉट')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="right">{tr('Action', 'कार्य')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {sessions.map((s) => (
                      <VFTableRow key={s.id}>
                        <VFTableCell className="font-semibold text-foreground">
                          <div>{s.title}</div>
                          <div className="text-[11px] font-normal text-muted-foreground">{s.venue} · {s.classes_label}</div>
                        </VFTableCell>
                        <VFTableCell align="center" className="text-xs tabular-nums">{s.ptm_date}</VFTableCell>
                        <VFTableCell align="center" className="text-xs tabular-nums">{s.start_time} – {s.end_time}</VFTableCell>
                        <VFTableCell align="center">
                          <MeetingModeBadge mode={s.meeting_mode} tr={tr} />
                        </VFTableCell>
                        <VFTableCell align="center">
                          <LiveStatusIndicator liveStatus={s.live_status} tr={tr} />
                        </VFTableCell>
                        <VFTableCell align="center">
                          <VFBadge size="md" variant="outline">{s.appointments_count}</VFBadge>
                        </VFTableCell>
                        <VFTableCell align="center">
                          <VFBadge size="md" variant={s.status === 'completed' ? 'success' : 'info'}>{s.status}</VFBadge>
                        </VFTableCell>
                        <VFTableCell align="right">
                          <div className="inline-flex items-center gap-1">
                            {s.meeting_mode !== 'in_person' && (
                              <>
                                {s.live_status === 'live' ? (
                                  <VFButton
                                    size="sm"
                                    variant="success"
                                    className="h-7 rounded-[4px] text-[11px] font-bold"
                                    leftIcon={<Video className="h-3 w-3" />}
                                    onClick={() => {
                                      setSelectedLiveSessionId(s.id);
                                      setSelectedLiveApptId('');
                                      setTab('live-meet');
                                    }}
                                  >
                                    {tr('Join Meet', 'जुड़ें')}
                                  </VFButton>
                                ) : (
                                  <VFButton
                                    size="sm"
                                    variant="outline"
                                    className="h-7 rounded-[4px] text-[11px] font-semibold"
                                    leftIcon={<Play className="h-3 w-3 text-emerald-600" />}
                                    onClick={() => void toggleSessionLive(s.id, 'start', true)}
                                  >
                                    {tr('Start Meet', 'शुरू करें')}
                                  </VFButton>
                                )}
                                <VFButton
                                  size="icon"
                                  variant="outline"
                                  className="h-7 w-7 rounded-[4px]"
                                  title={tr('Copy Meet Link', 'मीट लिंक कॉपी करें')}
                                  onClick={() => void copyMeetLink(s.meeting_link)}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </VFButton>
                              </>
                            )}
                            <VFButton
                              size="icon"
                              variant="outline"
                              className="h-7 w-7 rounded-[4px]"
                              aria-label={tr('Delete session', 'सत्र हटाएँ')}
                              onClick={() => setDeleteTarget({ type: 'session', id: s.id })}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                            </VFButton>
                          </div>
                        </VFTableCell>
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
                <VFPagination currentPage={page} totalPages={Math.max(1, Math.ceil(sessionTotal / 20))} totalItems={sessionTotal} pageSize={20} onPageChange={setPage} />
              </div>
            )
          ) : tab === 'appointments' ? (
            appointmentsQuery.isLoading ? (
              <VFLoadingTable rows={5} cols={8} />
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
                      <VFTableHeaderCell>{tr('Parent', 'अभिभावक')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Teacher', 'शिक्षक')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="center">{tr('Slot', 'समय')}</VFTableHeaderCell>
                      <VFTableHeaderCell align="center">{tr('Mode / Live', 'मोड / लाइव')}</VFTableHeaderCell>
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
                          <VFTableCell align="center" className="text-xs">
                            {cs.className} {cs.section !== '—' ? `· ${cs.section}` : ''}
                          </VFTableCell>
                          <VFTableCell className="text-xs">{a.parent_name}</VFTableCell>
                          <VFTableCell className="text-xs">{a.teacher_name}</VFTableCell>
                          <VFTableCell align="center" className="text-xs tabular-nums">{a.slot_time}</VFTableCell>
                          <VFTableCell align="center">
                            <div className="inline-flex items-center gap-1">
                              <MeetingModeBadge mode={a.meeting_mode} tr={tr} />
                              <LiveStatusIndicator liveStatus={a.live_status} tr={tr} />
                            </div>
                          </VFTableCell>
                          <VFTableCell align="center">
                            <VFBadge size="md" variant={a.status === 'completed' ? 'success' : a.status === 'cancelled' ? 'danger' : 'warning'}>
                              {a.status}
                            </VFBadge>
                          </VFTableCell>
                          <VFTableCell align="right">
                            <div className="inline-flex items-center gap-1">
                              {a.meeting_mode !== 'in_person' && (
                                <>
                                  <VFButton
                                    size="sm"
                                    variant={a.live_status === 'live' ? 'success' : 'outline'}
                                    className="h-7 rounded-[4px] text-[11px] font-semibold"
                                    leftIcon={<Video className="h-3 w-3" />}
                                    onClick={() => void toggleApptLive(a, 'start', true)}
                                  >
                                    {a.live_status === 'live' ? tr('Join', 'जुड़ें') : tr('Start', 'शुरू')}
                                  </VFButton>
                                  <VFButton
                                    size="icon"
                                    variant="outline"
                                    className="h-7 w-7 rounded-[4px]"
                                    title={tr('Copy Meet Link', 'मीट लिंक कॉपी करें')}
                                    onClick={() => void copyMeetLink(a.meeting_link)}
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                  </VFButton>
                                </>
                              )}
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
            )
          ) : (
            /* TAB 3: LIVE GOOGLE MEET ROOM CONSOLE */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* Left: Live Meet Video/Audio Stage + Host Controls */}
              <div className="lg:col-span-7 space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <VFSelect
                    label={tr('Active PTM Session', 'सक्रिय पीटीएम सत्र')}
                    value={selectedLiveSessionId}
                    onChange={(e) => {
                      setSelectedLiveSessionId(String(e.target.value));
                      setSelectedLiveApptId('');
                    }}
                    options={[
                      { value: '', label: tr('Select a PTM session...', 'सत्र चुनें...') },
                      ...sessions.map((s) => ({
                        value: s.id,
                        label: `${s.title} (${s.ptm_date})${s.live_status === 'live' ? ' · LIVE' : ''}`,
                      })),
                    ]}
                  />
                  <VFSelect
                    label={tr('Target Parent Slot (Optional)', 'लक्षित अभिभावक स्लॉट')}
                    value={selectedLiveApptId}
                    onChange={(e) => setSelectedLiveApptId(String(e.target.value))}
                    options={[
                      { value: '', label: tr('Session Room (All Slots)', 'सत्र कक्ष (सभी स्लॉट)') },
                      ...liveQueue.map((a) => ({
                        value: a.id,
                        label: `${a.slot_time} · ${a.student_name} (${a.parent_name})`,
                      })),
                    ]}
                  />
                </div>

                {/* Google Meet Stage */}
                <div className="relative rounded-[6px] border border-slate-800 bg-slate-950 text-white overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-slate-900/80">
                    <div className="flex items-center gap-2 min-w-0">
                      <Radio className={`h-4 w-4 ${activeMeetIsLive ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
                      <span className="text-xs font-bold truncate">
                        {activeLiveAppt
                          ? `${activeLiveAppt.student_name} · ${activeLiveAppt.parent_name} (${activeLiveAppt.slot_time})`
                          : activeLiveSession?.title || tr('No Session Selected', 'कोई सत्र चयनित नहीं')}
                      </span>
                    </div>
                    <LiveStatusIndicator
                      liveStatus={activeLiveAppt?.live_status ?? activeLiveSession?.live_status ?? 'scheduled'}
                      tr={tr}
                    />
                  </div>

                  <div className="relative h-64 flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900">
                    {camOn && !mediaError ? (
                      <video
                        ref={videoRef}
                        autoPlay
                        muted
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-center px-4">
                        <div className="h-16 w-16 rounded-full bg-emerald-600/20 border border-emerald-500/40 flex items-center justify-center text-xl font-black text-emerald-300">
                          {(activeLiveAppt?.teacher_name || activeLiveSession?.title || 'GM').slice(0, 2).toUpperCase()}
                        </div>
                        <p className="text-xs font-semibold text-slate-200">
                          {activeLiveAppt
                            ? `${tr('Host', 'होस्ट')}: ${activeLiveAppt.teacher_name}`
                            : tr('Google Meet Host Console', 'गूगल मीट होस्ट कंसोल')}
                        </p>
                        <p className="text-[11px] text-slate-400 max-w-sm">
                          {mediaError ||
                            tr(
                              'Toggle camera/mic below for local preview, or open the Google Meet room directly.',
                              'स्थानीय प्रीव्यू के लिए नीचे कैमरा/माइक चालू करें, या सीधे गूगल मीट खोलें।',
                            )}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Meet Controls Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 border-t border-slate-800 bg-slate-900">
                    <div className="flex items-center gap-1.5">
                      <VFButton
                        size="sm"
                        variant={micOn ? 'success' : 'outline'}
                        className="h-8 rounded-full px-3 text-xs"
                        leftIcon={micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
                        onClick={() => setMicOn((v) => !v)}
                      >
                        {micOn ? tr('Mic On', 'माइक चालू') : tr('Mic Off', 'माइक बंद')}
                      </VFButton>
                      <VFButton
                        size="sm"
                        variant={camOn ? 'success' : 'outline'}
                        className="h-8 rounded-full px-3 text-xs"
                        leftIcon={camOn ? <Video className="h-3.5 w-3.5" /> : <VideoOff className="h-3.5 w-3.5" />}
                        onClick={() => setCamOn((v) => !v)}
                      >
                        {camOn ? tr('Cam On', 'कैमरा चालू') : tr('Cam Off', 'कैमरा बंद')}
                      </VFButton>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {activeLiveSession && (
                        activeMeetIsLive ? (
                          <VFButton
                            size="sm"
                            variant="danger"
                            className="h-8 rounded-full px-3 text-xs font-bold"
                            leftIcon={<PhoneOff className="h-3.5 w-3.5" />}
                            onClick={() =>
                              activeLiveAppt
                                ? void toggleApptLive(activeLiveAppt, 'end')
                                : void toggleSessionLive(activeLiveSession.id, 'end')
                            }
                          >
                            {tr('End Meet', 'मीट समाप्त करें')}
                          </VFButton>
                        ) : (
                          <VFButton
                            size="sm"
                            variant="success"
                            className="h-8 rounded-full px-3 text-xs font-bold"
                            leftIcon={<Play className="h-3.5 w-3.5" />}
                            onClick={() =>
                              activeLiveAppt
                                ? void toggleApptLive(activeLiveAppt, 'start')
                                : void toggleSessionLive(activeLiveSession.id, 'start')
                            }
                          >
                            {tr('Start Live Meet', 'लाइव मीट शुरू करें')}
                          </VFButton>
                        )
                      )}
                      <VFButton
                        size="sm"
                        className="h-8 rounded-full px-3 text-xs font-bold"
                        leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
                        disabled={!activeMeetLink}
                        onClick={() => openGoogleMeet(activeMeetLink)}
                      >
                        {tr('Open Google Meet', 'Google Meet खोलें')}
                      </VFButton>
                    </div>
                  </div>
                </div>

                {/* Meet Link Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-border bg-slate-50 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                      {tr('Google Meet Room URL', 'गूगल मीट रूम लिंक')}
                    </div>
                    <div className="text-xs font-mono text-foreground truncate">
                      {activeMeetLink || tr('Select a session or click Start Live Meet', 'सत्र चुनें या लाइव मीट शुरू करें')}
                    </div>
                  </div>
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-7 rounded-[4px] text-xs"
                    leftIcon={<Copy className="h-3.5 w-3.5" />}
                    disabled={!activeMeetLink}
                    onClick={() => void copyMeetLink(activeMeetLink)}
                  >
                    {tr('Copy Meet Link', 'लिंक कॉपी करें')}
                  </VFButton>
                </div>
              </div>

              {/* Right: Live Parent Queue & Quick Remarks */}
              <div className="lg:col-span-5 space-y-2.5">
                <div className="rounded-[4px] border border-border bg-white p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                      <Users className="h-3.5 w-3.5 text-primary" />
                      {tr('Live Parent Queue', 'लाइव अभिभावक कतार')} ({liveQueue.length})
                    </div>
                    <VFBadge size="sm" variant="outline">
                      {liveQueue.filter((a) => a.status === 'completed').length}/{liveQueue.length} {tr('Done', 'पूर्ण')}
                    </VFBadge>
                  </div>

                  {liveQueueQuery.isLoading ? (
                    <VFLoadingTable rows={4} cols={3} />
                  ) : liveQueue.length === 0 ? (
                    <VFEmptyState
                      compact
                      title={tr('No booked slots in this session', 'इस सत्र में कोई स्लॉट बुक नहीं है')}
                      description={tr('Book a slot to manage parents in the live queue.', 'लाइव कतार के लिए स्लॉट बुक करें।')}
                    />
                  ) : (
                    <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                      {liveQueue.map((slot) => {
                        const isSelected = slot.id === selectedLiveApptId;
                        return (
                          <div
                            key={slot.id}
                            onClick={() => setSelectedLiveApptId(slot.id)}
                            className={`cursor-pointer rounded-[4px] border p-2 transition-colors ${
                              isSelected ? 'border-primary bg-primary/5' : 'border-border hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-foreground truncate">
                                  {slot.slot_time} · {slot.student_name}
                                </div>
                                <div className="text-[11px] text-muted-foreground truncate">
                                  {slot.parent_name} · {slot.class_section_label || '—'} · {slot.teacher_name}
                                </div>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <LiveStatusIndicator liveStatus={slot.live_status} tr={tr} />
                                <VFBadge
                                  size="sm"
                                  variant={slot.status === 'completed' ? 'success' : 'warning'}
                                >
                                  {slot.status}
                                </VFBadge>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Slot Remarks & Complete */}
                <div className="rounded-[4px] border border-border bg-white p-2.5 space-y-2">
                  <div className="text-xs font-bold text-foreground">
                    {activeLiveAppt
                      ? `${tr('Slot Notes', 'स्लॉट नोट्स')}: ${activeLiveAppt.student_name}`
                      : tr('Select a parent slot from the queue to log remarks', 'टिप्पणी सहेजने के लिए कतार से स्लॉट चुनें')}
                  </div>
                  <VFTextarea
                    label={tr('Teacher Remarks', 'शिक्षक की टिप्पणी')}
                    rows={2}
                    value={liveRemarks}
                    disabled={!activeLiveAppt}
                    onChange={(e) => setLiveRemarks(e.target.value)}
                  />
                  <VFInput
                    label={tr('Follow-up Action', 'अगली कार्रवाई')}
                    value={liveFollowUp}
                    disabled={!activeLiveAppt}
                    onChange={(e) => setLiveFollowUp(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <VFButton
                      size="sm"
                      variant="success"
                      className="h-8 rounded-[4px] font-bold"
                      disabled={!activeLiveAppt}
                      leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      onClick={() => {
                        if (activeLiveAppt) {
                          void markAppointmentComplete(activeLiveAppt.id, liveRemarks, liveFollowUp);
                        }
                      }}
                    >
                      {tr('Mark Completed & Save Remarks', 'पूर्ण करें व टिप्पणी सहेजें')}
                    </VFButton>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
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
        <VFSelect
          label={tr('Meeting Mode', 'बैठक का माध्यम')}
          value={sessionForm.meeting_mode}
          onChange={(e) => setSessionForm((p) => ({ ...p, meeting_mode: String(e.target.value) as MeetingMode }))}
          options={[
            { value: 'google_meet', label: 'Google Meet' },
            { value: 'hybrid', label: tr('Hybrid (Meet + In-Person)', 'हाइब्रिड') },
            { value: 'in_person', label: tr('In-Person', 'प्रत्यक्ष') },
          ]}
        />
        {sessionForm.meeting_mode !== 'in_person' && (
          <VFInput
            label={tr('Google Meet Link (Optional)', 'गूगल मीट लिंक (वैकल्पिक)')}
            placeholder="https://meet.google.com/xxx-xxxx-xxx (auto if blank)"
            value={sessionForm.meeting_link}
            onChange={(e) => setSessionForm((p) => ({ ...p, meeting_link: e.target.value }))}
          />
        )}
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
        <VFSelect
          label={tr('Meeting Mode', 'बैठक का माध्यम')}
          value={apptForm.meeting_mode}
          onChange={(e) => setApptForm((p) => ({ ...p, meeting_mode: String(e.target.value) as MeetingMode }))}
          options={[
            { value: 'google_meet', label: 'Google Meet' },
            { value: 'hybrid', label: tr('Hybrid', 'हाइब्रिड') },
            { value: 'in_person', label: tr('In-Person', 'प्रत्यक्ष') },
          ]}
        />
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
