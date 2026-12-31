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
  VFStatCard,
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
  CalendarHeart,
  CheckCircle2,
  FileText,
  Gift,
  History,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { showToast } from '../layouts/ToastContainer';
import { useTranslation } from '../hooks/useTranslation';

export const Route = createFileRoute('/celebrations')({
  component: CelebrationsPage,
});

type TabKey = 'upcoming' | 'anniversaries' | 'templates' | 'history';

interface CelebrationRow {
  id: string;
  recipient_id: string;
  recipient_type: 'student' | 'staff';
  occasion: 'student_birthday' | 'staff_birthday' | 'work_anniversary';
  name: string;
  code: string;
  class_or_dept: string;
  contact_phone: string;
  contact_email: string;
  event_date: string;
  original_date: string;
  days_until: number;
  is_today: boolean;
  years_count: number;
  wished: boolean;
}

interface CelebrationSummary {
  today_count: number;
  upcoming_7_days: number;
  work_anniversaries: number;
  wishes_sent_this_month: number;
  total_in_window: number;
}

interface WishTemplate {
  id: string;
  title: string;
  occasion: 'student_birthday' | 'staff_birthday' | 'work_anniversary';
  channel: 'in_app' | 'whatsapp' | 'email';
  body_en: string;
  body_hi: string;
  is_default: boolean;
}

interface WishLog {
  id: string;
  occasion: string;
  recipient_type: string;
  recipient_name: string;
  recipient_code: string;
  class_or_dept: string;
  event_date: string;
  channel: string;
  message_text: string;
  status: string;
  sent_by_name: string;
  created_at: string;
}

const DEFAULT_MESSAGES: Record<string, { en: string; hi: string }> = {
  student_birthday: {
    en: 'Wishing {name} a very Happy Birthday! May this year bring joy, learning, and great success.',
    hi: '{name} को जन्मदिन की हार्दिक शुभकामनाएँ! यह वर्ष खुशियाँ, ज्ञान और सफलता लेकर आए।',
  },
  staff_birthday: {
    en: 'Warm Birthday wishes to {name}! Thank you for your dedication and inspiration to our students.',
    hi: '{name} को जन्मदिन की हार्दिक शुभकामनाएँ! आपके समर्पण और मार्गदर्शन के लिए धन्यवाद।',
  },
  work_anniversary: {
    en: 'Congratulations {name} on completing {years} wonderful years with our school family!',
    hi: '{name} को हमारे विद्यालय परिवार के साथ {years} सफल वर्ष पूरे करने पर हार्दिक बधाई!',
  },
};

function CelebrationsPage() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [tab, setTab] = React.useState<TabKey>('upcoming');
  const [windowDays, setWindowDays] = React.useState('30');
  const [search, setSearch] = React.useState('');
  const [channel, setChannel] = React.useState<'in_app' | 'whatsapp' | 'email'>('in_app');
  const [historyPage, setHistoryPage] = React.useState(1);

  const [wishTarget, setWishTarget] = React.useState<CelebrationRow | null>(null);
  const [wishMessage, setWishMessage] = React.useState('');
  const [sending, setSending] = React.useState(false);

  const [isTemplateOpen, setIsTemplateOpen] = React.useState(false);
  const [tplTitle, setTplTitle] = React.useState('');
  const [tplOccasion, setTplOccasion] = React.useState<WishTemplate['occasion']>('student_birthday');
  const [tplChannel, setTplChannel] = React.useState<WishTemplate['channel']>('in_app');
  const [tplBodyEn, setTplBodyEn] = React.useState('');
  const [tplBodyHi, setTplBodyHi] = React.useState('');
  const [deleteTplId, setDeleteTplId] = React.useState<string | null>(null);

  const upcomingQuery = useQuery({
    queryKey: ['campus-life-celebrations', windowDays],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: CelebrationRow[]; summary: CelebrationSummary }>(
          `/campus-life/celebrations/upcoming/?days=${windowDays}`,
          { signal },
        )
      ).data,
  });

  const templatesQuery = useQuery({
    queryKey: ['campus-life-celebration-templates'],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: WishTemplate[] }>('/campus-life/celebrations/templates/', {
          signal,
        })
      ).data.results ?? [],
  });

  const historyQuery = useQuery({
    queryKey: ['campus-life-celebration-history', historyPage, search],
    enabled: tab === 'history',
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: WishLog[]; count: number; total_pages: number }>(
          `/campus-life/celebrations/history/?page=${historyPage}&page_size=20${search.trim() ? `&q=${encodeURIComponent(search.trim())}` : ''}`,
          { signal },
        )
      ).data,
  });

  const summary = upcomingQuery.data?.summary ?? {
    today_count: 0,
    upcoming_7_days: 0,
    work_anniversaries: 0,
    wishes_sent_this_month: 0,
    total_in_window: 0,
  };
  const allRows = upcomingQuery.data?.results ?? [];
  const templates = templatesQuery.data ?? [];
  const historyTotal = historyQuery.data?.count ?? 0;
  const historyPages = Math.max(1, historyQuery.data?.total_pages ?? Math.ceil(historyTotal / 20));

  const filteredUpcoming = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (tab === 'anniversaries' && row.occasion !== 'work_anniversary') return false;
      if (tab === 'upcoming' && row.occasion === 'work_anniversary') return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.code.toLowerCase().includes(q) ||
        row.class_or_dept.toLowerCase().includes(q)
      );
    });
  }, [allRows, search, tab]);

  const openWishDrawer = (row: CelebrationRow) => {
    const tpl = templates.find((t) => t.occasion === row.occasion);
    const raw = tpl
      ? hi && tpl.body_hi
        ? tpl.body_hi
        : tpl.body_en
      : hi
        ? DEFAULT_MESSAGES[row.occasion].hi
        : DEFAULT_MESSAGES[row.occasion].en;
    setWishMessage(
      raw.replaceAll('{name}', row.name).replaceAll('{years}', String(row.years_count || 1)),
    );
    setWishTarget(row);
  };

  const sendWish = async (rows: CelebrationRow[], customText?: string) => {
    if (rows.length === 0) return;
    setSending(true);
    try {
      await apiClient.post('/campus-life/celebrations/wish/', {
        wishes: rows.map((row) => {
          const fallback = hi
            ? DEFAULT_MESSAGES[row.occasion].hi
            : DEFAULT_MESSAGES[row.occasion].en;
          return {
            occasion: row.occasion,
            recipient_type: row.recipient_type,
            recipient_id: row.recipient_id,
            recipient_name: row.name,
            recipient_code: row.code,
            class_or_dept: row.class_or_dept,
            event_date: row.event_date,
            channel,
            message_text:
              customText ||
              fallback.replaceAll('{name}', row.name).replaceAll('{years}', String(row.years_count || 1)),
          };
        }),
      });
      showToast({ type: 'success', title: tr(
          `Sent ${rows.length} wish${rows.length > 1 ? 'es' : ''} via ${channel.replace('_', '-')}.`,
          `${rows.length} शुभकामनाएँ सफलतापूर्वक भेजी गईं।`,
        ) });
      setWishTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-celebrations'] });
      await queryClient.invalidateQueries({ queryKey: ['campus-life-celebration-history'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not send wish.', 'शुभकामना नहीं भेजी जा सकी।') });
    } finally {
      setSending(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!tplTitle.trim() || !tplBodyEn.trim()) {
      showToast({ type: 'error', title: tr('Title and English message are required.', 'शीर्षक और संदेश आवश्यक हैं।') });
      return;
    }
    try {
      await apiClient.post('/campus-life/celebrations/templates/', {
        title: tplTitle.trim(),
        occasion: tplOccasion,
        channel: tplChannel,
        body_en: tplBodyEn.trim(),
        body_hi: tplBodyHi.trim(),
      });
      showToast({ type: 'success', title: tr('Greeting template saved.', 'शुभकामना टेम्पलेट सहेजा गया।') });
      setIsTemplateOpen(false);
      setTplTitle('');
      setTplBodyEn('');
      setTplBodyHi('');
      await queryClient.invalidateQueries({ queryKey: ['campus-life-celebration-templates'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not save template.', 'टेम्पलेट सहेजा नहीं जा सका।') });
    }
  };

  const handleDeleteTemplate = async () => {
    if (!deleteTplId) return;
    try {
      await apiClient.delete(`/campus-life/celebrations/templates/${deleteTplId}/`);
      showToast({ type: 'success', title: tr('Template removed.', 'टेम्पलेट हटाया गया।') });
      setDeleteTplId(null);
      await queryClient.invalidateQueries({ queryKey: ['campus-life-celebration-templates'] });
    } catch {
      showToast({ type: 'error', title: tr('Could not delete template.', 'टेम्पलेट हटाया नहीं जा सका।') });
    }
  };

  const todayUnwished = allRows.filter((r) => r.is_today && !r.wished);

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <VFTabs
            variant="pills"
            activeTabId={tab}
            onTabChange={(v) => setTab(v as TabKey)}
            items={[
              { id: 'upcoming', label: tr('Birthdays', 'जन्मदिन'), icon: <Gift className="h-3.5 w-3.5" /> },
              { id: 'anniversaries', label: tr('Anniversaries', 'कार्य वर्षगाँठ'), icon: <Sparkles className="h-3.5 w-3.5" /> },
              { id: 'templates', label: tr('Templates', 'टेम्पलेट्स'), icon: <FileText className="h-3.5 w-3.5" /> },
              { id: 'history', label: tr('Sent History', 'भेजे गए लॉग'), icon: <History className="h-3.5 w-3.5" /> },
            ]}
          />
          {tab !== 'templates' && (
            <VFSearchBar
              size="sm"
              value={search}
              onSearch={(val) => {
                setSearch(val);
                setHistoryPage(1);
              }}
              onChange={(val) => {
                setSearch(val);
                setHistoryPage(1);
              }}
              placeholder={tr('Search name, ID, class or dept...', 'नाम, कोड, कक्षा खोजें...')}
              showShortcut={false}
              className="w-56"
            />
          )}
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <VFSelect
            size="sm"
            value={windowDays}
            onChange={(e) => setWindowDays(String(e.target.value))}
            className="h-8 w-32 rounded-[4px] text-xs"
            aria-label={tr('Date range', 'तिथि सीमा')}
            options={[
              { value: '7', label: tr('Next 7 Days', 'अगले 7 दिन') },
              { value: '30', label: tr('Next 30 Days', 'अगले 30 दिन') },
              { value: '90', label: tr('Next 90 Days', 'अगले 90 दिन') },
            ]}
          />
          <VFButton
            size="sm"
            variant="outline"
            className="h-8 rounded-[4px]"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void upcomingQuery.refetch()}
          >
            {tr('Refresh', 'रीफ्रेश')}
          </VFButton>
          {todayUnwished.length > 0 && (
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              isLoading={sending}
              leftIcon={<Send className="h-3.5 w-3.5" />}
              onClick={() => void sendWish(todayUnwished)}
            >
              {tr(`Wish All Today (${todayUnwished.length})`, `सभी को आज भेजें (${todayUnwished.length})`)}
            </VFButton>
          )}
          {tab === 'templates' && (
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setIsTemplateOpen(true)}
            >
              {tr('New Template', 'नया टेम्पलेट')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          <VFStatCard
            title={tr("Today's Celebrations", 'आज के उत्सव')}
            value={summary.today_count}
            icon={<Gift className="h-4 w-4" />}
            accentColor="primary"
          />
          <VFStatCard
            title={tr('Upcoming (7 Days)', 'आगामी 7 दिन')}
            value={summary.upcoming_7_days}
            icon={<CalendarHeart className="h-4 w-4" />}
            accentColor="blue"
          />
          <VFStatCard
            title={tr('Work Anniversaries', 'कार्य वर्षगाँठ')}
            value={summary.work_anniversaries}
            icon={<Sparkles className="h-4 w-4" />}
            accentColor="amber"
          />
          <VFStatCard
            title={tr('Wishes Sent (Month)', 'इस माह भेजी शुभकामनाएँ')}
            value={summary.wishes_sent_this_month}
            icon={<CheckCircle2 className="h-4 w-4" />}
            accentColor="emerald"
          />
        </div>

        <VFCard bodyClassName="p-2 space-y-2">

        {(tab === 'upcoming' || tab === 'anniversaries') && (
          upcomingQuery.isLoading ? (
            <VFLoadingTable rows={6} cols={6} />
          ) : filteredUpcoming.length === 0 ? (
            <VFEmptyState
              compact
              title={tr('No upcoming celebrations found', 'कोई आगामी उत्सव नहीं मिला')}
              description={tr(
                'Try expanding the window to 90 days or update student DOB / staff joining dates.',
                'समय-सीमा बढ़ाएँ या जन्मतिथि / जॉइनिंग तिथि अपडेट करें।',
              )}
            />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Class / Dept', 'कक्षा / विभाग')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Section', 'सेक्शन')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Date', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Milestone', 'उपलब्धि')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {filteredUpcoming.map((row) => {
                  const cs =
                    row.recipient_type === 'student'
                      ? splitClassSection(row.class_or_dept)
                      : { className: row.class_or_dept || '—', section: '—' };
                  return (
                    <VFTableRow key={row.id}>
                      <VFTableCell className="font-semibold text-foreground">{row.name}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">{row.code}</VFTableCell>
                      <VFTableCell align="center" className="text-xs">{cs.className}</VFTableCell>
                      <VFTableCell align="center" className="text-xs text-muted-foreground">{cs.section}</VFTableCell>
                      <VFTableCell align="center" className="text-xs tabular-nums">
                        {row.event_date}
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge size="md" variant={row.is_today ? 'success' : 'outline'}>
                          {row.is_today
                            ? tr('Today', 'आज')
                            : tr(`In ${row.days_until}d`, `${row.days_until} दिन`)}
                          {row.years_count > 0 ? ` · ${row.years_count}y` : ''}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge size="md" variant={row.wished ? 'success' : 'warning'}>
                          {row.wished ? tr('Wished', 'भेजा गया') : tr('Pending', 'लंबित')}
                        </VFBadge>
                      </VFTableCell>
                      <VFTableCell align="right">
                        <VFButton
                          size="sm"
                          variant={row.wished ? 'outline' : 'primary'}
                          className="h-7 rounded-[4px]"
                          leftIcon={<Send className="h-3 w-3" />}
                          onClick={() => openWishDrawer(row)}
                        >
                          {row.wished ? tr('Send Again', 'पुनः भेजें') : tr('Wish', 'शुभकामना')}
                        </VFButton>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )
        )}

        {tab === 'templates' && (
          templatesQuery.isLoading ? (
            <VFLoadingTable rows={4} cols={4} />
          ) : templates.length === 0 ? (
            <VFEmptyState
              compact
              title={tr('No custom templates yet', 'अभी कोई टेम्पलेट नहीं है')}
              description={tr(
                'Default bilingual greetings are active. Add custom templates for your school voice.',
                'डिफ़ॉल्ट द्विभाषी संदेश सक्रिय हैं। अपना कस्टम टेम्पलेट जोड़ें।',
              )}
            />
          ) : (
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Title', 'शीर्षक')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Occasion', 'अवसर')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{tr('Channel', 'माध्यम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Message Preview', 'संदेश')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{tr('Action', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {templates.map((tpl) => (
                  <VFTableRow key={tpl.id}>
                    <VFTableCell className="font-semibold text-foreground">{tpl.title}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge size="md" variant="outline">{tpl.occasion.replace('_', ' ')}</VFBadge>
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge size="md" variant="info">{tpl.channel.replace('_', '-')}</VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground max-w-md truncate">
                      {hi && tpl.body_hi ? tpl.body_hi : tpl.body_en}
                    </VFTableCell>
                    <VFTableCell align="right">
                      <VFButton
                        size="icon"
                        variant="outline"
                        className="h-7 w-7 rounded-[4px]"
                        aria-label={tr('Delete template', 'टेम्पलेट हटाएँ')}
                        onClick={() => setDeleteTplId(tpl.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )
        )}

        {tab === 'history' && (
          historyQuery.isLoading ? (
            <VFLoadingTable rows={6} cols={6} />
          ) : (historyQuery.data?.results ?? []).length === 0 ? (
            <VFEmptyState
              compact
              title={tr('No wishes logged yet', 'अभी कोई शुभकामना दर्ज नहीं हुई')}
              description={tr('Wishes sent from Birthdays or Anniversaries will appear here.', 'भेजी गई शुभकामनाएँ यहाँ दिखेंगी।')}
            />
          ) : (
            <div className="space-y-2">
              <VFTable>
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{tr('Recipient', 'प्राप्तकर्ता')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Occasion', 'अवसर')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Channel', 'माध्यम')}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{tr('Date', 'तिथि')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{tr('Sent By', 'प्रेषक')}</VFTableHeaderCell>
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {(historyQuery.data?.results ?? []).map((log) => (
                    <VFTableRow key={log.id}>
                      <VFTableCell className="font-semibold text-foreground">{log.recipient_name}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">{log.recipient_code || '—'}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge size="md" variant="outline">{log.occasion.replace('_', ' ')}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge size="md" variant="info">{log.channel.replace('_', '-')}</VFBadge>
                      </VFTableCell>
                      <VFTableCell align="center" className="text-xs tabular-nums">{log.event_date}</VFTableCell>
                      <VFTableCell className="text-xs text-muted-foreground">{log.sent_by_name || '—'}</VFTableCell>
                    </VFTableRow>
                  ))}
                </VFTableBody>
              </VFTable>
              <VFPagination
                currentPage={historyPage}
                totalPages={historyPages}
                totalItems={historyTotal}
                pageSize={20}
                onPageChange={setHistoryPage}
              />
            </div>
          )
        )}
        </VFCard>
      </div>

      <VFDrawer
        isOpen={Boolean(wishTarget)}
        onClose={() => setWishTarget(null)}
        title={wishTarget ? tr(`Send Wish to ${wishTarget.name}`, `${wishTarget.name} को शुभकामना भेजें`) : ''}
        bodyClassName="p-3 space-y-3"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setWishTarget(null)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              isLoading={sending}
              leftIcon={<Send className="h-3.5 w-3.5" />}
              onClick={() => wishTarget && void sendWish([wishTarget], wishMessage)}
            >
              {tr('Send Wish', 'भेजें')}
            </VFButton>
          </div>
        }
      >
        <div className="space-y-1">
          <label className="text-xs font-semibold text-foreground">{tr('Delivery Channel', 'माध्यम')}</label>
          <VFSelect
            value={channel}
            onChange={(e) => setChannel(String(e.target.value) as 'in_app' | 'whatsapp' | 'email')}
            options={[
              { value: 'in_app', label: tr('In-App Notification', 'इन-ऐप सूचना') },
              { value: 'whatsapp', label: 'WhatsApp' },
              { value: 'email', label: 'Email' },
            ]}
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-foreground">{tr('Message', 'संदेश')}</label>
          <VFTextarea
            rows={4}
            value={wishMessage}
            onChange={(e) => setWishMessage(e.target.value)}
          />
        </div>
      </VFDrawer>

      <VFDrawer
        isOpen={isTemplateOpen}
        onClose={() => setIsTemplateOpen(false)}
        title={tr('New Greeting Template', 'नया शुभकामना टेम्पलेट')}
        bodyClassName="p-3 space-y-2"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" onClick={() => setIsTemplateOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton size="sm" onClick={() => void handleSaveTemplate()}>
              {tr('Save Template', 'सहेजें')}
            </VFButton>
          </div>
        }
      >
        <VFInput label={tr('Title', 'शीर्षक')} value={tplTitle} onChange={(e) => setTplTitle(e.target.value)} />
        <VFSelect
          label={tr('Occasion', 'अवसर')}
          value={tplOccasion}
          onChange={(e) => setTplOccasion(String(e.target.value) as WishTemplate['occasion'])}
          options={[
            { value: 'student_birthday', label: tr('Student Birthday', 'छात्र जन्मदिन') },
            { value: 'staff_birthday', label: tr('Staff Birthday', 'स्टाफ जन्मदिन') },
            { value: 'work_anniversary', label: tr('Work Anniversary', 'कार्य वर्षगाँठ') },
          ]}
        />
        <VFSelect
          label={tr('Channel', 'माध्यम')}
          value={tplChannel}
          onChange={(e) => setTplChannel(String(e.target.value) as WishTemplate['channel'])}
          options={[
            { value: 'in_app', label: tr('In-App', 'इन-ऐप') },
            { value: 'whatsapp', label: 'WhatsApp' },
            { value: 'email', label: 'Email' },
          ]}
        />
        <VFTextarea
          label={tr('English Message (use {name}, {years})', 'अंग्रेज़ी संदेश')}
          rows={3}
          value={tplBodyEn}
          onChange={(e) => setTplBodyEn(e.target.value)}
        />
        <VFTextarea
          label={tr('Hindi Message (optional)', 'हिन्दी संदेश (वैकल्पिक)')}
          rows={3}
          value={tplBodyHi}
          onChange={(e) => setTplBodyHi(e.target.value)}
        />
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(deleteTplId)}
        onClose={() => setDeleteTplId(null)}
        onConfirm={() => void handleDeleteTemplate()}
        title={tr('Delete Template?', 'टेम्पलेट हटाएँ?')}
        description={tr('This action cannot be undone.', 'यह क्रिया वापस नहीं हो सकती।')}
        confirmLabel={tr('Delete', 'हटाएँ')}
        variant="danger"
      />
    </VFPageContainer>
  );
}
