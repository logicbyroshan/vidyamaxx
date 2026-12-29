import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import { Plus, Printer, RotateCcw, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';

const PRESET_URL = '/api/v1/students/suspension-letters/preset/';
const SUSPENSIONS_URL = '/api/v1/students/suspension-letters/';

interface SuspensionRecord {
  id: string;
  student: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  guardian_name: string;
  serial_number: string;
  verification_hash: string;
  reason: string;
  incident_summary: string;
  incident_date: string;
  effective_from: string;
  effective_until: string | null;
  duration_days: number;
  conditions: string;
  issued_by_name: string;
  status: 'active' | 'lifted' | 'completed' | 'revoked' | string;
}

interface StudentOption {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label?: string;
}

export function SuspensionLettersTab() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();
  const schoolName = useGlobalStore((s) => s.schoolProfile?.name) || 'AdarshFlow School';

  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState('');
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [presetLoading, setPresetLoading] = React.useState(false);

  const [form, setForm] = React.useState({
    student_id: '',
    reason: '',
    incident_summary: '',
    incident_date: new Date().toISOString().slice(0, 10),
    effective_from: new Date().toISOString().slice(0, 10),
    duration_days: '3',
    conditions: 'Guardian meeting required prior to reinstatement.',
    suspend_student: true,
  });

  const suspensionsQuery = useQuery({
    queryKey: ['student-suspension-letters', statusFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const res = await apiClient.get(`${SUSPENSIONS_URL}?${params.toString()}`);
      return extractApiList<SuspensionRecord>(res.data);
    },
  });

  const studentsQuery = useQuery({
    queryKey: ['suspension-student-options'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/students/?page_size=200');
      return extractApiList<StudentOption>(res.data);
    },
  });

  const handleEnsurePreset = async () => {
    setPresetLoading(true);
    try {
      await apiClient.post(PRESET_URL);
      toast.success(t('Official Suspension Letter template preset synced.', 'आधिकारिक निलंबन पत्र टेम्पलेट सिंक हो गया।'));
    } catch {
      toast.error(t('Could not sync suspension preset.', 'निलंबन टेम्पलेट सिंक नहीं हो सका।'));
    } finally {
      setPresetLoading(false);
    }
  };

  const handleIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.student_id || !form.reason.trim()) return;
    setSaving(true);
    try {
      await apiClient.post(SUSPENSIONS_URL, {
        student_id: form.student_id,
        reason: form.reason.trim(),
        incident_summary: form.incident_summary.trim(),
        incident_date: form.incident_date,
        effective_from: form.effective_from,
        duration_days: Math.max(1, Number(form.duration_days) || 1),
        conditions: form.conditions.trim(),
        suspend_student: form.suspend_student,
      });
      setDrawerOpen(false);
      setForm((f) => ({ ...f, student_id: '', reason: '', incident_summary: '' }));
      await queryClient.invalidateQueries({ queryKey: ['student-suspension-letters'] });
      toast.success(t('Suspension letter issued.', 'निलंबन पत्र जारी किया गया।'));
    } catch {
      toast.error(t('Failed to issue suspension letter.', 'निलंबन पत्र जारी करने में विफल।'));
    } finally {
      setSaving(false);
    }
  };

  const handleLift = async (rec: SuspensionRecord) => {
    try {
      await apiClient.post(`${SUSPENSIONS_URL}${rec.id}/lift/`, {
        status: 'lifted',
        restore_student_status: true,
        remarks: 'Reinstated after disciplinary review.',
      });
      await queryClient.invalidateQueries({ queryKey: ['student-suspension-letters'] });
      toast.success(t('Suspension lifted and student restored.', 'निलंबन हटाया गया और छात्र सक्रिय किया गया।'));
    } catch {
      toast.error(t('Could not lift suspension.', 'निलंबन हटाने में विफल।'));
    }
  };

  const printLetter = (rec: SuspensionRecord) => {
    printHtmlViaIframe(
      `<div style="font-family:Georgia,serif;padding:32px;max-width:680px;margin:auto;border:2px solid #0f172a">
        <div style="text-align:center;border-bottom:1px solid #cbd5e1;padding-bottom:12px;margin-bottom:16px">
          <h2 style="margin:0">${escapeHtml(schoolName)}</h2>
          <p style="margin:4px 0 0;font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#991b1b"><strong>Official Disciplinary Suspension Notice</strong></p>
        </div>
        <p style="font-size:12px"><strong>Serial No:</strong> ${escapeHtml(rec.serial_number)} &nbsp;|&nbsp; <strong>Verification:</strong> ${escapeHtml(rec.verification_hash || '—')}</p>
        <p style="font-size:13px;line-height:1.6">This is to formally notify <strong>${escapeHtml(rec.guardian_name || 'Parent / Guardian')}</strong> that student <strong>${escapeHtml(rec.student_name)}</strong> (Adm No: <strong>${escapeHtml(rec.admission_number)}</strong>, Class: <strong>${escapeHtml(rec.class_section_label)}</strong>) has been placed under disciplinary suspension for <strong>${rec.duration_days} day(s)</strong> effective from <strong>${escapeHtml(rec.effective_from)}</strong>${rec.effective_until ? ` until <strong>${escapeHtml(rec.effective_until)}</strong>` : ''}.</p>
        <p style="font-size:13px"><strong>Reason:</strong> ${escapeHtml(rec.reason)}</p>
        ${rec.incident_summary ? `<p style="font-size:12px;color:#334155"><strong>Incident Summary:</strong> ${escapeHtml(rec.incident_summary)}</p>` : ''}
        ${rec.conditions ? `<p style="font-size:12px;color:#334155"><strong>Reinstatement Conditions:</strong> ${escapeHtml(rec.conditions)}</p>` : ''}
        <div style="margin-top:36px;display:flex;justify-content:space-between;font-size:12px">
          <div>Issued By: ${escapeHtml(rec.issued_by_name || 'School Administration')}</div>
          <div>Principal / Disciplinary Authority</div>
        </div>
      </div>`,
      `Suspension Letter ${rec.serial_number}`
    );
  };

  const rows = suspensionsQuery.data || [];

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <VFCard className="flex-1 min-h-0 flex flex-col rounded-[4px]" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <VFSearchBar
              value={search}
              onChange={(v) => setSearch(v)}
              onSearch={(v) => setSearch(v)}
              placeholder={t('Search serial, student, reason...', 'सीरियल, छात्र या कारण खोजें...')}
              className="w-60"
            />
            <div className="w-36">
              <VFSelect
                size="sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(String(e.target.value))}
                options={[
                  { value: '', label: t('All Statuses', 'सभी स्थिति') },
                  { value: 'active', label: t('Active', 'सक्रिय') },
                  { value: 'lifted', label: t('Lifted', 'हटाया गया') },
                  { value: 'completed', label: t('Completed', 'पूर्ण') },
                  { value: 'revoked', label: t('Revoked', 'निरस्त') },
                ]}
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" isLoading={presetLoading} onClick={() => void handleEnsurePreset()}>
              {t('Load Official Preset', 'आधिकारिक टेम्पलेट लोड करें')}
            </VFButton>
            <VFButton size="sm" className="h-8 rounded-[4px]" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => setDrawerOpen(true)}>
              {t('Issue Suspension Letter', 'निलंबन पत्र जारी करें')}
            </VFButton>
          </div>
        </div>

        {suspensionsQuery.isLoading ? (
          <VFLoadingTable rows={5} />
        ) : rows.length === 0 ? (
          <VFEmptyState
            icon={<ShieldAlert className="h-8 w-8 text-slate-400" />}
            title={t('No Suspension Letters Issued', 'कोई निलंबन पत्र जारी नहीं')}
            description={t('Issue a disciplinary suspension letter with linked certificate verification and printable notice.', 'प्रमाणपत्र सत्यापन और प्रिंट करने योग्य नोटिस के साथ अनुशासनात्मक निलंबन पत्र जारी करें।')}
          />
        ) : (
          <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1">
            <VFTableHead>
              <VFTableRow>
                <VFTableHeaderCell sticky>{t('Serial No.', 'सीरियल क्र.')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Student', 'छात्र')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky>{t('Reason', 'कारण')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{t('Effective', 'प्रभावी अवधि')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                <VFTableHeaderCell sticky align="right">{t('Actions', 'कार्रवाई')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {rows.map((rec) => (
                <VFTableRow key={rec.id}>
                  <VFTableCell className="font-mono text-xs">{rec.serial_number}</VFTableCell>
                  <VFTableCell>
                    <div className="font-semibold text-slate-900">{rec.student_name}</div>
                    <div className="text-[11px] text-slate-500">{rec.admission_number} · {rec.class_section_label}</div>
                  </VFTableCell>
                  <VFTableCell className="text-xs text-slate-700 max-w-xs truncate">{rec.reason}</VFTableCell>
                  <VFTableCell align="center" className="text-xs font-mono">
                    {rec.effective_from} ({rec.duration_days}d)
                  </VFTableCell>
                  <VFTableCell align="center">
                    <VFBadge variant={rec.status === 'active' ? 'danger' : rec.status === 'lifted' ? 'success' : 'outline'}>
                      {rec.status}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell align="right">
                    <div className="flex items-center justify-end gap-1">
                      {rec.status === 'active' && (
                        <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs rounded-[4px]" leftIcon={<RotateCcw className="h-3 w-3" />} onClick={() => void handleLift(rec)}>
                          {t('Lift', 'हटाएँ')}
                        </VFButton>
                      )}
                      <VFButton size="icon" variant="outline" className="h-7 w-7 rounded-[4px]" title={t('Print', 'प्रिंट')} onClick={() => printLetter(rec)}>
                        <Printer className="h-3.5 w-3.5" />
                      </VFButton>
                    </div>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>

      <VFDrawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} title={t('Issue Suspension Letter', 'निलंबन पत्र जारी करें')}>
        <form onSubmit={handleIssue} className="space-y-3 p-1">
          <VFSelect
            label={t('Student', 'छात्र')}
            size="sm"
            value={form.student_id}
            onChange={(e) => setForm((f) => ({ ...f, student_id: String(e.target.value) }))}
            options={[
              { value: '', label: t('Select Student...', 'छात्र चुनें...') },
              ...(studentsQuery.data || []).map((s) => ({
                value: s.id,
                label: `${s.full_name} (${s.admission_number})`,
              })),
            ]}
          />
          <VFInput
            label={t('Reason', 'कारण')}
            required
            className="h-8 rounded-[4px]"
            value={form.reason}
            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
            placeholder={t('e.g. Repeated code of conduct violation', 'जैसे: अनुशासनहीनता')}
          />
          <div className="grid grid-cols-3 gap-2">
            <VFInput
              label={t('Incident Date', 'घटना तिथि')}
              type="date"
              className="h-8 rounded-[4px]"
              value={form.incident_date}
              onChange={(e) => setForm((f) => ({ ...f, incident_date: e.target.value }))}
            />
            <VFInput
              label={t('Effective From', 'प्रभावी तिथि')}
              type="date"
              className="h-8 rounded-[4px]"
              value={form.effective_from}
              onChange={(e) => setForm((f) => ({ ...f, effective_from: e.target.value }))}
            />
            <VFInput
              label={t('Days', 'दिन')}
              type="number"
              min={1}
              max={365}
              className="h-8 rounded-[4px]"
              value={form.duration_days}
              onChange={(e) => setForm((f) => ({ ...f, duration_days: e.target.value }))}
            />
          </div>
          <VFInput
            label={t('Incident Summary', 'घटना विवरण')}
            className="h-8 rounded-[4px]"
            value={form.incident_summary}
            onChange={(e) => setForm((f) => ({ ...f, incident_summary: e.target.value }))}
          />
          <VFInput
            label={t('Reinstatement Conditions', 'पुनः प्रवेश शर्तें')}
            className="h-8 rounded-[4px]"
            value={form.conditions}
            onChange={(e) => setForm((f) => ({ ...f, conditions: e.target.value }))}
          />
          <VFCheckbox
            checked={form.suspend_student}
            onChange={(e) => setForm((f) => ({ ...f, suspend_student: e.target.checked }))}
            label={t('Mark student status as Suspended', 'छात्र की स्थिति निलंबित करें')}
          />
          <div className="flex justify-end gap-2 pt-3 border-t border-border">
            <VFButton type="button" variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setDrawerOpen(false)}>
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton type="submit" size="sm" className="h-8 rounded-[4px]" isLoading={saving}>
              {t('Issue Notice', 'नोटिस जारी करें')}
            </VFButton>
          </div>
        </form>
      </VFDrawer>
    </div>
  );
}
