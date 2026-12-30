import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellRing, CheckCircle2, Copy, Edit2, Eye, FileText, Megaphone, MessageSquare, Plus, Printer, ShieldCheck, Trash2 } from 'lucide-react';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { API_ENDPOINTS, ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingSkeleton,
  VFPageContainer,
  VFPageToolbar,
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
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { DeliverySandboxPanel } from './communication/DeliverySandboxPanel';
import { NotificationConsentPanel } from './communication/NotificationConsentPanel';
import { formatCommunicationApiError } from './communication/types';
import { showToast } from '../layouts/ToastContainer';
import Messages from './Messages';

const path = '/engagement/circulars/';
const ADMIN_AUDIENCES = ['Parents', 'Students', 'Teachers', 'All'] as const;

type Notice = {
  id: string;
  title: string;
  circular_number: string;
  audience: string;
  message_body: string;
  status: string;
  channel: string;
  created_at?: string;
};

type CircularPayload = {
  circular_number: string;
  title: string;
  audience: string;
  message_body: string;
};

function normalizeClassLabel(raw?: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';
  return cleaned.toLowerCase().startsWith('class ') ? cleaned.slice(6).trim() : cleaned;
}

function audienceBadgeVariant(audience: string) {
  const norm = audience.toLowerCase();
  if (norm === 'all' || norm === 'everyone') return 'primary' as const;
  if (norm === 'teachers' || norm === 'staff' || norm === 'faculty') return 'info' as const;
  if (norm === 'parents') return 'secondary' as const;
  return 'default' as const;
}

function statusBadgeVariant(status: string) {
  return status.toLowerCase() === 'published' ? ('success' as const) : ('warning' as const);
}

export default function Communication() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const hasDivisionAccess = useGlobalStore((s) => s.hasDivisionAccess);

  if (!membership?.school_id) return null;

  const scopeKey = [membership.id, membership.school_id, branch].join('/');
  const effectiveRoles = getEffectiveRoles(membership, memberships);
  const isTeacherOnly =
    effectiveRoles.includes(ROLES.TEACHER) &&
    !effectiveRoles.includes(ROLES.SCHOOL_ADMIN) &&
    !effectiveRoles.includes(ROLES.PRINCIPAL) &&
    !effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE);
  const hasCommView = hasDivisionAccess('communication', 'view');
  const hasCommCreate = hasDivisionAccess('communication', 'create');
  const canEditCommunication = hasDivisionAccess('communication', 'edit');
  const isClassScopedTeacher = isTeacherOnly && !hasCommCreate;

  return (
    <CommunicationHub
      key={scopeKey}
      scopeKey={scopeKey}
      scope={[membership.id, membership.school_id, branch]}
      canAccessDeliverySandbox={hasCommView}
      canEditCommunication={canEditCommunication}
      isTeacher={isClassScopedTeacher}
    />
  );
}

function CommunicationHub({
  scopeKey,
  scope,
  canAccessDeliverySandbox,
  canEditCommunication,
  isTeacher,
}: {
  scopeKey: string;
  scope: (string | null)[];
  canAccessDeliverySandbox: boolean;
  canEditCommunication: boolean;
  isTeacher: boolean;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const initialTab = (() => {
    if (typeof window === 'undefined') return 'circulars';
    const raw = new URLSearchParams(window.location.search).get('view');
    if (raw === 'messages') return 'messages';
    if (raw === 'templates') return 'templates';
    if (raw === 'alerts' && canAccessDeliverySandbox) return 'delivery-sandbox';
    if (raw === 'consent') return 'consent';
    return 'circulars';
  })();
  const [activeTab, setActiveTab] = useState<
    'circulars' | 'messages' | 'templates' | 'delivery-sandbox' | 'consent'
  >(initialTab);
  const [search, setSearch] = useState('');
  const [audienceFilter, setAudienceFilter] = useState('ALL');
  const [composeNonce, setComposeNonce] = useState(0);

  const tabItems = [
    {
      id: 'circulars',
      label: t('Circulars', 'सूचनाएँ'),
      icon: <Megaphone className="h-3.5 w-3.5" />,
    },
    {
      id: 'messages',
      label: t('Messages', 'संदेश'),
      icon: <MessageSquare className="h-3.5 w-3.5" />,
    },
    {
      id: 'templates',
      label: t('Templates', 'टेम्पलेट्स'),
      icon: <FileText className="h-3.5 w-3.5" />,
    },
    ...(canAccessDeliverySandbox
      ? [
          {
            id: 'delivery-sandbox',
            label: t('Auto Alerts & Retries', 'ऑटो अलर्ट'),
            icon: <BellRing className="h-3.5 w-3.5" />,
          },
        ]
      : []),
    {
      id: 'consent',
      label: t('Consent', 'सहमति'),
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
    },
  ];

  const autoAlertTriggers = [
    {
      title: t('Attendance Absent Alerts', 'अनुपस्थिति अलर्ट'),
      desc: t('Auto In-App & WhatsApp alert on attendance submit', 'उपस्थिति सबमिट होते ही स्वतः अभिभावक अलर्ट'),
      channel: 'In-App · WhatsApp',
    },
    {
      title: t('Fee Receipt & Due Alerts', 'शुल्क रसीद व बकाया'),
      desc: t('Instant receipt notification & overdue reminders', 'रसीद और बकाया शुल्क पर स्वतः सूचना'),
      channel: 'In-App · WhatsApp',
    },
    {
      title: t('Exam Results Published', 'परीक्षा परिणाम सूचना'),
      desc: t('Notifies students & guardians on result publish', 'परिणाम प्रकाशित होते ही स्वतः अलर्ट'),
      channel: 'In-App',
    },
    {
      title: t('Admission Stage Updates', 'प्रवेश स्थिति अपडेट'),
      desc: t('Alerts on approval & final student enrollment', 'आवेदन स्वीकृति व नामांकन पर स्वतः सूचना'),
      channel: 'In-App · SMS',
    },
  ];

  return (
    <VFPageContainer className="overflow-hidden">
      {/* Unified Communication Hub Toolbar */}
      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          <VFTabs
            variant="pills"
            activeTabId={activeTab}
            onTabChange={(id) =>
              setActiveTab(id as 'circulars' | 'messages' | 'templates' | 'delivery-sandbox' | 'consent')
            }
            items={tabItems}
          />

          {activeTab === 'circulars' && (
            <>
              <VFSearchBar
                size="sm"
                value={search}
                onChange={setSearch}
                onSearch={setSearch}
                placeholder={t('Search announcements...', 'घोषणाएँ खोजें...')}
                showShortcut={false}
                className="w-52 sm:w-60"
              />
              {!isTeacher && (
                <VFSelect
                  size="sm"
                  aria-label={t('Filter by audience', 'प्राप्तकर्ता फ़िल्टर')}
                  value={audienceFilter}
                  onChange={(e) => setAudienceFilter(String(e.target.value))}
                  className="h-8 text-xs"
                  wrapperClassName="w-36"
                  options={[
                    { label: t('All Audiences', 'सभी समूह'), value: 'ALL' },
                    { label: t('Everyone', 'सभी'), value: 'All' },
                    { label: t('Teachers', 'शिक्षक'), value: 'Teachers' },
                    { label: t('Parents', 'अभिभावक'), value: 'Parents' },
                    { label: t('Students', 'विद्यार्थी'), value: 'Students' },
                  ]}
                />
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab === 'circulars' && (
            <VFButton
              size="sm"
              variant="primary"
              className="h-8 rounded-[4px] font-bold shrink-0"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setComposeNonce((n) => n + 1)}
            >
              {isTeacher ? t('New Announcement', 'नई घोषणा') : t('New Circular', 'नई सूचना')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
        {activeTab === 'circulars' ? (
          <CircularsBoard
            scope={scope}
            isTeacher={isTeacher}
            search={search}
            audienceFilter={audienceFilter}
            composeNonce={composeNonce}
          />
        ) : activeTab === 'messages' ? (
          <Messages embedded />
        ) : activeTab === 'templates' ? (
          <MessageTemplatesPanel scopeKey={scopeKey} canEdit={canEditCommunication} />
        ) : activeTab === 'delivery-sandbox' && canAccessDeliverySandbox ? (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-2 pb-2">
            <VFCard
              title={t('Active Automatic Notification Triggers', 'सक्रिय स्वचालित सूचना नियम')}
              className="rounded-[4px] border-border bg-white"
              bodyClassName="p-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2"
            >
              {autoAlertTriggers.map((trig) => (
                <div
                  key={trig.title}
                  className="rounded-[4px] border border-emerald-200 bg-emerald-50/50 p-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-foreground truncate">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                      {trig.title}
                    </span>
                    <VFBadge variant="success" className="text-[10px] rounded-[3px] shrink-0">
                      {t('Auto', 'ऑटो')}
                    </VFBadge>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-snug">{trig.desc}</p>
                  <p className="text-[10px] font-mono text-emerald-800">{trig.channel}</p>
                </div>
              ))}
            </VFCard>
            <DeliverySandboxPanel scope={scopeKey} canEdit={canEditCommunication} />
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
            <NotificationConsentPanel scope={scopeKey} />
          </div>
        )}
      </div>
    </VFPageContainer>
  );
}

function MessageTemplatesPanel({
  scopeKey,
  canEdit,
}: {
  scopeKey: string;
  canEdit: boolean;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();

  type MessageTemplateItem = {
    id: string;
    code: string;
    name: string;
    category: string;
    channel: string;
    audience_group: string;
    subject: string;
    body: string;
    placeholders_json: string[];
    is_active: boolean;
  };

  const [tplSearch, setTplSearch] = useState('');
  const [tplChannel, setTplChannel] = useState('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<MessageTemplateItem | null>(null);
  const [deletingTpl, setDeletingTpl] = useState<MessageTemplateItem | null>(null);
  const [previewTpl, setPreviewTpl] = useState<MessageTemplateItem | null>(null);
  const [previewValues, setPreviewValues] = useState<Record<string, string>>({});
  const [renderedPreview, setRenderedPreview] = useState<{ subject: string; body: string } | null>(null);

  const [form, setForm] = useState({
    code: '',
    name: '',
    category: 'general',
    channel: 'in_app',
    audience_group: 'Parents',
    subject: '',
    body: '',
    is_active: true,
  });

  const templatesQuery = useQuery({
    queryKey: ['comm-templates', scopeKey, tplSearch, tplChannel],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/messages/templates/', {
        params: {
          search: tplSearch || undefined,
          channel: tplChannel !== 'ALL' ? tplChannel : undefined,
        },
      });
      return extractApiList<MessageTemplateItem>(res.data);
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (editingTpl) {
        return apiClient.patch(`/api/v1/messages/templates/${editingTpl.id}/`, form);
      }
      return apiClient.post('/api/v1/messages/templates/', form);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comm-templates'] });
      setDrawerOpen(false);
      showToast({ type: 'success', title: t('Template saved', 'टेम्पलेट सहेजा गया') });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: t('Failed to save template', 'टेम्पलेट सहेजने में त्रुटि'),
        description: formatCommunicationApiError(err, t, 'Save failed'),
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/messages/templates/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['comm-templates'] });
      setDeletingTpl(null);
      showToast({ type: 'success', title: t('Template deleted', 'टेम्पलेट हटाया गया') });
    },
    onError: (err) => {
      showToast({
        type: 'error',
        title: t('Delete failed', 'हटाने में त्रुटि'),
        description: formatCommunicationApiError(err, t, 'Delete failed'),
      });
    },
  });

  const previewMutation = useMutation({
    mutationFn: async (tpl: MessageTemplateItem) => {
      const res = await apiClient.post(`/api/v1/messages/templates/${tpl.id}/preview/`, {
        values: previewValues,
      });
      return res.data as { subject: string; body: string };
    },
    onSuccess: (data) => {
      setRenderedPreview({ subject: data.subject, body: data.body });
    },
  });

  const templates = templatesQuery.data ?? [];

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2 space-y-2">
      <VFCard
        title={t('Reusable Group & Message Templates', 'पुनः प्रयोज्य समूह व संदेश टेम्पलेट्स')}
        description={t(
          'Create parameterized templates with {{placeholder}} tokens for circulars, fee reminders, and parent messages.',
          'सूचनाओं, शुल्क अनुस्मारक और अभिभावक संदेशों के लिए {{placeholder}} टोकन वाले टेम्पलेट बनाएं।',
        )}
        actions={
          canEdit ? (
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => {
                setEditingTpl(null);
                setForm({
                  code: '',
                  name: '',
                  category: 'general',
                  channel: 'in_app',
                  audience_group: 'Parents',
                  subject: '',
                  body: '',
                  is_active: true,
                });
                setDrawerOpen(true);
              }}
            >
              {t('New Template', 'नया टेम्पलेट')}
            </VFButton>
          ) : undefined
        }
        bodyClassName="p-2 space-y-2"
      >
        <div className="flex items-center gap-2 flex-wrap">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={tplSearch}
            onChange={setTplSearch}
            onSearch={setTplSearch}
            placeholder={t('Search templates…', 'टेम्पलेट खोजें…')}
            className="w-60"
          />
          <VFSelect
            value={tplChannel}
            onChange={(val) => setTplChannel(String(val))}
            options={[
              { value: 'ALL', label: t('All Channels', 'सभी चैनल') },
              { value: 'in_app', label: 'In-App' },
              { value: 'sms', label: 'SMS' },
              { value: 'whatsapp', label: 'WhatsApp' },
              { value: 'email', label: 'Email' },
            ]}
            className="h-8 w-40 rounded-[4px]"
          />
        </div>

        {templatesQuery.isLoading ? (
          <VFLoadingSkeleton className="h-32 w-full" />
        ) : templates.length === 0 ? (
          <VFEmptyState
            title={t('No message templates yet', 'अभी कोई टेम्पलेट नहीं है')}
            description={t(
              'Create reusable templates for fee alerts, attendance, or parent announcements.',
              'शुल्क अलर्ट, उपस्थिति या अभिभावक घोषणाओं के लिए टेम्पलेट बनाएं।',
            )}
          />
        ) : (
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell>{t('Code', 'कोड')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Name', 'नाम')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Channel', 'चैनल')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Audience', 'समूह')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Tokens', 'टोकन')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell className="text-right">{t('Actions', 'कार्य')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {templates.map((tpl) => (
                <VFTableRow key={tpl.id}>
                  <VFTableCell className="font-mono text-xs font-semibold">{tpl.code}</VFTableCell>
                  <VFTableCell className="text-xs font-medium">{tpl.name}</VFTableCell>
                  <VFTableCell>
                    <VFBadge variant="outline" className="rounded-[2px] uppercase text-[10px]">
                      {tpl.channel}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell className="text-xs">{tpl.audience_group || '—'}</VFTableCell>
                  <VFTableCell className="text-[11px] font-mono text-muted-foreground">
                    {(tpl.placeholders_json || []).map((p) => `{{${p}}}`).join(', ') || '—'}
                  </VFTableCell>
                  <VFTableCell>
                    <VFBadge variant={tpl.is_active ? 'success' : 'secondary'} className="rounded-[2px]">
                      {tpl.is_active ? t('Active', 'सक्रिय') : t('Inactive', 'निष्क्रिय')}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell className="text-right">
                    <div className="inline-flex items-center gap-1">
                      <VFButton
                        size="icon"
                        variant="outline"
                        className="h-7 w-7 rounded-[4px]"
                        onClick={() => {
                          setPreviewTpl(tpl);
                          const initVals: Record<string, string> = {};
                          for (const p of tpl.placeholders_json || []) initVals[p] = `[${p}]`;
                          setPreviewValues(initVals);
                          setRenderedPreview({ subject: tpl.subject, body: tpl.body });
                        }}
                        aria-label={t('Preview template', 'प्रीव्यू')}
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </VFButton>
                      {canEdit && (
                        <>
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px]"
                            onClick={() => {
                              setEditingTpl(tpl);
                              setForm({
                                code: tpl.code,
                                name: tpl.name,
                                category: tpl.category,
                                channel: tpl.channel,
                                audience_group: tpl.audience_group,
                                subject: tpl.subject,
                                body: tpl.body,
                                is_active: tpl.is_active,
                              });
                              setDrawerOpen(true);
                            }}
                            aria-label={t('Edit template', 'संपादित करें')}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </VFButton>
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px] text-rose-600 hover:bg-rose-50"
                            onClick={() => setDeletingTpl(tpl)}
                            aria-label={t('Delete template', 'हटाएं')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </VFButton>
                        </>
                      )}
                    </div>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={editingTpl ? t('Edit Template', 'टेम्पलेट संपादित करें') : t('New Message Template', 'नया संदेश टेम्पलेट')}
        className="max-w-lg"
        bodyClassName="p-3 space-y-3 text-xs"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setDrawerOpen(false)}>
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              isLoading={saveMutation.isPending}
              onClick={() => saveMutation.mutate()}
            >
              {t('Save Template', 'टेम्पलेट सहेजें')}
            </VFButton>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-2">
          <VFInput
            label={t('Code *', 'कोड *')}
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
            placeholder="FEE_DUE_SMS"
            className="h-8 rounded-[4px] font-mono uppercase"
          />
          <VFInput
            label={t('Name *', 'नाम *')}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Fee Due Reminder"
            className="h-8 rounded-[4px]"
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <VFSelect
            label={t('Category', 'श्रेणी')}
            value={form.category}
            onChange={(val) => setForm({ ...form, category: String(val) })}
            options={[
              { value: 'general', label: 'General' },
              { value: 'fee_reminder', label: 'Fee Reminder' },
              { value: 'attendance', label: 'Attendance' },
              { value: 'examination', label: 'Examination' },
              { value: 'transport', label: 'Transport' },
            ]}
            className="h-8 rounded-[4px]"
          />
          <VFSelect
            label={t('Channel', 'चैनल')}
            value={form.channel}
            onChange={(val) => setForm({ ...form, channel: String(val) })}
            options={[
              { value: 'in_app', label: 'In-App' },
              { value: 'sms', label: 'SMS' },
              { value: 'whatsapp', label: 'WhatsApp' },
              { value: 'email', label: 'Email' },
            ]}
            className="h-8 rounded-[4px]"
          />
          <VFInput
            label={t('Audience Group', 'लक्षित समूह')}
            value={form.audience_group}
            onChange={(e) => setForm({ ...form, audience_group: e.target.value })}
            placeholder="Parents"
            className="h-8 rounded-[4px]"
          />
        </div>
        <VFInput
          label={t('Subject', 'विषय')}
          value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
          placeholder="Fee Due for {{student_name}}"
          className="h-8 rounded-[4px]"
        />
        <VFTextarea
          label={t('Body * (use {{token}} placeholders)', 'संदेश * ({{token}} उपयोग करें)')}
          rows={4}
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
          placeholder="Dear {{parent_name}}, fee of Rs. {{amount}} is due on {{due_date}}."
          className="rounded-[4px]"
        />
        <VFCheckbox
          label={t('Active', 'सक्रिय')}
          checked={form.is_active}
          onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
        />
      </VFDrawer>

      <VFDrawer
        isOpen={Boolean(previewTpl)}
        onClose={() => setPreviewTpl(null)}
        title={previewTpl ? t(`Preview: ${previewTpl.name}`, `प्रीव्यू: ${previewTpl.name}`) : ''}
        className="max-w-md"
        bodyClassName="p-3 space-y-3 text-xs"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setPreviewTpl(null)}>
              {t('Close', 'बंद करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              isLoading={previewMutation.isPending}
              onClick={() => previewTpl && previewMutation.mutate(previewTpl)}
            >
              {t('Render Preview', 'प्रीव्यू देखें')}
            </VFButton>
          </div>
        }
      >
        {(previewTpl?.placeholders_json ?? []).map((tok) => (
          <VFInput
            key={tok}
            label={`{{${tok}}}`}
            value={previewValues[tok] ?? ''}
            onChange={(e) => setPreviewValues((prev) => ({ ...prev, [tok]: e.target.value }))}
            className="h-8 rounded-[4px]"
          />
        ))}
        {renderedPreview && (
          <div className="rounded-[4px] border border-border bg-slate-50 p-3 space-y-1.5">
            {renderedPreview.subject && (
              <div className="font-bold text-foreground">{renderedPreview.subject}</div>
            )}
            <div className="text-muted-foreground whitespace-pre-wrap">{renderedPreview.body}</div>
          </div>
        )}
      </VFDrawer>

      <VFConfirmDialog
        variant="danger"
        isOpen={Boolean(deletingTpl)}
        onClose={() => setDeletingTpl(null)}
        onConfirm={() => deletingTpl && deleteMutation.mutate(deletingTpl.id)}
        title={t('Delete Template', 'टेम्पलेट हटाएं')}
        description={
          deletingTpl
            ? t(`Delete message template "${deletingTpl.name}"?`, `"${deletingTpl.name}" को हटाएं?`)
            : ''
        }
        confirmLabel={t('Delete', 'हटाएं')}
        isLoading={deleteMutation.isPending}
      />
    </div>
  );
}

function CircularsBoard({
  scope,
  isTeacher = false,
  search,
  audienceFilter,
  composeNonce,
}: {
  scope: (string | null)[];
  isTeacher?: boolean;
  search: string;
  audienceFilter: string;
  composeNonce: number;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const addNotification = useGlobalStore((s) => s.addNotification);

  const [isComposeOpen, setIsComposeOpen] = useState(false);
  const [pendingPayload, setPendingPayload] = useState<CircularPayload | null>(null);
  const [viewingCircular, setViewingCircular] = useState<Notice | null>(null);
  const [deletingCircular, setDeletingCircular] = useState<Notice | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [circularNumber, setCircularNumber] = useState('');
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState(isTeacher ? '' : 'All');
  const [messageBody, setMessageBody] = useState('');

  const list = useQuery({
    queryKey: [path, ...scope],
    gcTime: 0,
    queryFn: async ({ signal }) => extractApiList<Notice>(await apiClient.get(path, { signal })),
  });

  // For teachers, fetch their assigned classes from timetable to strictly limit audience choices
  const teacherClassesQuery = useQuery({
    queryKey: [API_ENDPOINTS.TIMETABLE.ENTRIES, 'comm-classes', ...scope],
    enabled: isTeacher,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const rows = extractApiList<{ class_section_label?: string }>(
        await apiClient.get(API_ENDPOINTS.TIMETABLE.ENTRIES, { signal }),
      );
      return Array.from(
        new Set(rows.map((r) => normalizeClassLabel(r.class_section_label)).filter(Boolean)),
      ).sort();
    },
  });

  const teacherAudienceOptions = useMemo(
    () =>
      (teacherClassesQuery.data ?? []).map((cls) => ({
        label: t(`Class ${cls} Students`, `कक्षा ${cls} के विद्यार्थी`),
        value: `Class ${cls} Students`,
      })),
    [teacherClassesQuery.data, lang],
  );

  const resetForm = () => {
    setCircularNumber('');
    setTitle('');
    setAudience(isTeacher ? teacherAudienceOptions[0]?.value || '' : 'All');
    setMessageBody('');
    setFormError(null);
  };

  const openCompose = () => {
    setFormError(null);
    if (!circularNumber.trim()) {
      setCircularNumber(`CIR-${new Date().getFullYear()}-${String((list.data?.length || 0) + 1).padStart(3, '0')}`);
    }
    if (isTeacher && !audience && teacherAudienceOptions.length > 0) {
      setAudience(teacherAudienceOptions[0].value);
    }
    setIsComposeOpen(true);
  };

  const publish = useMutation({
    mutationFn: async (payload: CircularPayload) => {
      await apiClient.post(path, { ...payload, channel: 'In-App', status: 'Published' });
    },
    onSuccess: async () => {
      setPendingPayload(null);
      setIsComposeOpen(false);
      resetForm();
      await list.refetch();
      addNotification({
        title: t('Announcement Sent', 'घोषणा भेजी गई'),
        description: isTeacher
          ? t('Sent to students in your selected class.', 'आपकी चुनी हुई कक्षा के विद्यार्थियों को भेजा गया।')
          : t('Your circular is now live for the selected audience.', 'सूचना चुने हुए समूह के लिए प्रकाशित हो गई है।'),
        type: 'success',
      });
    },
    onError: (err) => {
      setPendingPayload(null);
      setFormError(
        formatCommunicationApiError(
          err,
          t,
          t(
            'Could not publish. Check the fields and permissions.',
            'प्रकाशन विफल। विवरण और अनुमतियाँ जाँचें।',
          ),
        ),
      );
    },
  });

  function validateCircular(payload: CircularPayload): string | null {
    if (!payload.circular_number)
      return t('Circular number is required.', 'सूचना क्रमांक आवश्यक है।');
    if (payload.circular_number.length > 50)
      return t(
        'Circular number must be 50 characters or fewer.',
        'सूचना क्रमांक 50 अक्षरों से अधिक नहीं होना चाहिए।',
      );
    if (!payload.title) return t('Title is required.', 'शीर्षक आवश्यक है।');
    if (payload.title.length > 200)
      return t('Title must be 200 characters or fewer.', 'शीर्षक 200 अक्षरों से अधिक नहीं होना चाहिए।');
    if (isTeacher) {
      if (!teacherAudienceOptions.some((o) => o.value === payload.audience))
        return t(
          'Select one of your assigned classes.',
          'कृपया अपनी आवंटित कक्षा चुनें।',
        );
    } else if (!ADMIN_AUDIENCES.includes(payload.audience as (typeof ADMIN_AUDIENCES)[number])) {
      return t('Please select an audience.', 'कृपया प्राप्तकर्ता समूह चुनें।');
    }
    if (!payload.message_body)
      return t('Message body is required.', 'संदेश आवश्यक है।');
    return null;
  }

  const handleRequestPublish = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const payload: CircularPayload = {
      circular_number: circularNumber.trim(),
      title: title.trim(),
      audience: audience.trim(),
      message_body: messageBody.trim(),
    };
    const err = validateCircular(payload);
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    setPendingPayload(payload);
  };

  const prevComposeNonce = useRef(composeNonce);
  useEffect(() => {
    if (composeNonce !== prevComposeNonce.current) {
      prevComposeNonce.current = composeNonce;
      openCompose();
    }
  });

  // Support direct task shortcut `/communication?action=compose`
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (new URLSearchParams(window.location.search).get('action') === 'compose') {
      openCompose();
    }
  }, []);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (list.data ?? []).filter((n) => {
      if (audienceFilter !== 'ALL' && n.audience.toLowerCase() !== audienceFilter.toLowerCase()) {
        return false;
      }
      if (!q) return true;
      return [n.title, n.circular_number, n.message_body, n.audience]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [list.data, search, audienceFilter]);

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-3 overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-2">
        {list.isPending && (
          <VFCard className="bg-white border-border rounded-[4px]" bodyClassName="p-4 space-y-3">
            <VFLoadingSkeleton className="h-5 w-1/3" />
            <VFLoadingSkeleton className="h-16 w-full" />
            <VFLoadingSkeleton className="h-16 w-full" />
          </VFCard>
        )}

        {list.isError && (
          <VFCard role="alert" className="bg-white border-rose-200 rounded-[4px]" bodyClassName="p-5">
            <VFEmptyState
              compact
              icon={<Megaphone className="h-5 w-5 text-destructive" />}
              title={t('Failed to load announcements', 'घोषणाएँ लोड करने में विफल')}
              description={formatCommunicationApiError(
                list.error,
                t,
                t('Could not load circulars.', 'सूचनाएँ लोड नहीं हो सकीं।'),
              )}
              primaryAction={{
                label: t('Retry', 'पुनः प्रयास करें'),
                onClick: () => void list.refetch(),
              }}
            />
          </VFCard>
        )}

        {!list.isPending && !list.isError && rows.length === 0 && (
          <VFEmptyState
            compact
            icon={<Megaphone className="h-5 w-5" />}
            title={t('No announcements found', 'कोई सूचना नहीं मिली')}
            description={
              isTeacher
                ? t(
                    'Official circulars for teachers and announcements sent to your classes will appear here.',
                    'शिक्षकों के लिए आधिकारिक सूचनाएँ और आपकी कक्षाओं को भेजी गई घोषणाएँ यहाँ दिखेंगी।',
                  )
                : t(
                    'Publish a circular to notify parents, students, or teachers.',
                    'अभिभावकों, विद्यार्थियों या शिक्षकों को सूचित करने के लिए नई सूचना प्रकाशित करें।',
                  )
            }
            primaryAction={{
              label: isTeacher ? t('New Announcement', 'नई घोषणा') : t('New Circular', 'नई सूचना'),
              onClick: openCompose,
            }}
          />
        )}

        {!list.isPending && !list.isError && rows.length > 0 && (
          <VFCard className="bg-white border-border rounded-[4px]" bodyClassName="p-0 overflow-hidden">
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{t('Notice No.', 'सूचना सं.')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Title & Summary', 'शीर्षक व विवरण')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Audience', 'समूह')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Channel', 'माध्यम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Published', 'तिथि')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="right">{t('Actions', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {rows.map((n) => (
                  <VFTableRow
                    key={n.id}
                    className="cursor-pointer hover:bg-muted/30"
                    onClick={() => setViewingCircular(n)}
                  >
                    <VFTableCell className="font-mono text-xs whitespace-nowrap">
                      <VFBadge variant="outline" className="font-mono text-[11px] rounded-[4px]">
                        {n.circular_number}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="max-w-[360px]">
                      <p className="text-xs font-bold text-foreground truncate">{n.title}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{n.message_body}</p>
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={audienceBadgeVariant(n.audience)} className="text-[11px] rounded-[4px]">
                        {n.audience}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-xs text-muted-foreground">{n.channel}</VFTableCell>
                    <VFTableCell className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                      {n.created_at ? new Date(n.created_at).toLocaleDateString('en-IN') : '—'}
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={statusBadgeVariant(n.status)} className="text-[11px] rounded-[4px]">
                        {n.status}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell align="right" onClick={(e) => e.stopPropagation()}>
                      <div className="inline-flex items-center gap-1">
                        <VFButton
                          size="icon"
                          variant="outline"
                          className="h-7 w-7 rounded-[4px]"
                          title={t('View & Print', 'देखें व प्रिंट करें')}
                          onClick={() => setViewingCircular(n)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </VFButton>
                        {!isTeacher && (
                          <VFButton
                            size="icon"
                            variant="outline"
                            className="h-7 w-7 rounded-[4px]"
                            title={t('Delete Circular', 'सूचना हटाएँ')}
                            onClick={() => setDeletingCircular(n)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </VFButton>
                        )}
                      </div>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          </VFCard>
        )}
      </div>

      {viewingCircular && (
        <VFDrawer
          isOpen
          onClose={() => setViewingCircular(null)}
          title={viewingCircular.title}
          description={`${viewingCircular.circular_number} · ${viewingCircular.audience} · ${viewingCircular.channel}`}
          className="max-w-lg"
          bodyClassName="p-4 space-y-3"
          footerActions={
            <div className="flex items-center justify-between gap-2 w-full">
              <VFButton
                size="sm"
                variant="outline"
                className="h-8 rounded-[4px]"
                leftIcon={<Copy className="h-3.5 w-3.5" />}
                onClick={() => {
                  void navigator.clipboard?.writeText(
                    `${viewingCircular.circular_number}: ${viewingCircular.title}\n\n${viewingCircular.message_body}`,
                  );
                  showToast({ type: 'success', title: t('Circular copied to clipboard.', 'सूचना कॉपी की गई।') });
                }}
              >
                {t('Copy Text', 'कॉपी करें')}
              </VFButton>
              <div className="flex items-center gap-2">
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Printer className="h-3.5 w-3.5" />}
                  onClick={() => window.print()}
                >
                  {t('Print', 'प्रिंट')}
                </VFButton>
                <VFButton size="sm" className="h-8 rounded-[4px]" onClick={() => setViewingCircular(null)}>
                  {t('Close', 'बंद करें')}
                </VFButton>
              </div>
            </div>
          }
        >
          <div className="flex items-center gap-2 flex-wrap">
            <VFBadge variant="outline" className="font-mono text-xs rounded-[4px]">
              {viewingCircular.circular_number}
            </VFBadge>
            <VFBadge variant={audienceBadgeVariant(viewingCircular.audience)} className="text-xs rounded-[4px]">
              {viewingCircular.audience}
            </VFBadge>
            <VFBadge variant={statusBadgeVariant(viewingCircular.status)} className="text-xs rounded-[4px]">
              {viewingCircular.status}
            </VFBadge>
          </div>
          <div className="rounded-[4px] border border-border bg-slate-50/70 p-3 text-sm text-foreground whitespace-pre-wrap leading-relaxed">
            {viewingCircular.message_body}
          </div>
        </VFDrawer>
      )}

      <VFConfirmDialog
        variant="danger"
        isOpen={Boolean(deletingCircular)}
        onClose={() => setDeletingCircular(null)}
        onConfirm={async () => {
          if (!deletingCircular) return;
          try {
            await apiClient.delete(`${path}${deletingCircular.id}/`);
            setDeletingCircular(null);
            await list.refetch();
            showToast({ type: 'success', title: t('Circular deleted.', 'सूचना हटाई गई।') });
          } catch {
            showToast({ type: 'error', title: t('Could not delete circular.', 'सूचना हटाई नहीं जा सकी।') });
          }
        }}
        title={t('Delete Circular', 'सूचना हटाएँ')}
        description={
          deletingCircular
            ? t(`Delete "${deletingCircular.title}" (${deletingCircular.circular_number})?`, `"${deletingCircular.title}" को हटाएँ?`)
            : ''
        }
        confirmLabel={t('Delete', 'हटाएँ')}
      />

      <VFDrawer
        isOpen={isComposeOpen}
        onClose={() => {
          setIsComposeOpen(false);
          setFormError(null);
        }}
        title={
          isTeacher
            ? t('Send Class Announcement', 'कक्षा घोषणा भेजें')
            : t('New In-App Circular', 'नई ऐप सूचना')
        }
        description={
          isTeacher
            ? t(
                'Limited strictly to students in your assigned classes.',
                'केवल आपकी आवंटित कक्षाओं के विद्यार्थियों तक सीमित।',
              )
            : t(
                'Broadcast an official announcement to parents, students, or teachers.',
                'अभिभावकों, विद्यार्थियों या शिक्षकों के लिए आधिकारिक सूचना जारी करें।',
              )
        }
        className="max-w-md"
        bodyClassName="p-4 sm:p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => {
                setIsComposeOpen(false);
                setFormError(null);
              }}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="compose-circular-form"
              variant="primary"
              size="sm"
              className="rounded-[4px] font-bold"
              disabled={publish.isPending || (isTeacher && teacherAudienceOptions.length === 0)}
            >
              {isTeacher ? t('Send to Students', 'विद्यार्थियों को भेजें') : t('Publish Circular', 'प्रकाशित करें')}
            </VFButton>
          </div>
        }
      >
        <form id="compose-circular-form" noValidate onSubmit={handleRequestPublish} className="space-y-3.5">
          <VFInput
            label={t('Notice Number *', 'सूचना क्रमांक *')}
            value={circularNumber}
            maxLength={50}
            onChange={(e) => {
              setCircularNumber(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="CIR-2026-001"
          />
          <VFInput
            label={t('Title *', 'शीर्षक *')}
            value={title}
            maxLength={200}
            onChange={(e) => {
              setTitle(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder={
              isTeacher
                ? t('e.g. Bring Geometry Box Tomorrow', 'जैसे: कल ज्योमेट्री बॉक्स लाएं')
                : t('e.g. Staff Meeting Schedule', 'जैसे: शिक्षक बैठक सूचना')
            }
          />
          {isTeacher ? (
            <div className="space-y-1.5">
              <VFSelect
                label={t('Send To (Your Assigned Classes Only) *', 'प्राप्तकर्ता (केवल आपकी कक्षाएं) *')}
                size="sm"
                value={audience}
                onChange={(e) => {
                  setAudience(String(e.target.value));
                  if (formError) setFormError(null);
                }}
                placeholder={t('Select class students', 'कक्षा के विद्यार्थी चुनें')}
                options={teacherAudienceOptions}
              />
              {teacherClassesQuery.isPending && (
                <p className="text-[11px] text-muted-foreground">
                  {t('Loading your assigned classes…', 'आपकी कक्षाएं लोड हो रही हैं…')}
                </p>
              )}
              {!teacherClassesQuery.isPending && teacherAudienceOptions.length === 0 && (
                <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-[4px] px-2.5 py-1.5">
                  {t(
                    'No classes are assigned in your timetable yet. Contact the school admin.',
                    'आपके टाइमटेबल में अभी कोई कक्षा आवंटित नहीं है।',
                  )}
                </p>
              )}
            </div>
          ) : (
            <VFSelect
              label={t('Audience *', 'प्राप्तकर्ता *')}
              size="sm"
              value={audience}
              onChange={(e) => {
                setAudience(String(e.target.value));
                if (formError) setFormError(null);
              }}
              options={[
                { label: t('Everyone (All)', 'सभी'), value: 'All' },
                { label: t('Teachers', 'शिक्षक'), value: 'Teachers' },
                { label: t('Parents', 'अभिभावक'), value: 'Parents' },
                { label: t('Students', 'विद्यार्थी'), value: 'Students' },
              ]}
            />
          )}
          <VFTextarea
            label={t('Message *', 'संदेश *')}
            rows={6}
            value={messageBody}
            onChange={(e) => {
              setMessageBody(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder={t(
              'Write the full announcement message here...',
              'पूरी घोषणा का संदेश यहाँ लिखें...',
            )}
          />
          {formError && (
            <p
              role="alert"
              className="text-xs font-medium text-destructive bg-rose-50 border border-rose-200 rounded-[4px] px-3 py-2"
            >
              {formError}
            </p>
          )}
        </form>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(pendingPayload)}
        onClose={() => setPendingPayload(null)}
        onConfirm={() => {
          if (pendingPayload) publish.mutate(pendingPayload);
        }}
        title={isTeacher ? t('Send to Class Students?', 'विद्यार्थियों को भेजें?') : t('Publish Circular?', 'सूचना प्रकाशित करें?')}
        description={
          pendingPayload
            ? t(
                `Send "${pendingPayload.title}" (${pendingPayload.circular_number}) to ${pendingPayload.audience}?`,
                `"${pendingPayload.title}" (${pendingPayload.circular_number}) को ${pendingPayload.audience} को भेजें?`,
              )
            : ''
        }
        confirmLabel={isTeacher ? t('Send Now', 'अभी भेजें') : t('Publish Now', 'अभी प्रकाशित करें')}
        isLoading={publish.isPending}
      />
    </div>
  );
}
