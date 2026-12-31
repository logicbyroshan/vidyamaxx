import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { showToast } from '../../layouts/ToastContainer';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFDataTable,
  VFEmptyState,
  VFInput,
  VFSelect,
} from '@vidyafloww/ui';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { Award, Calculator, Copy, HeartPulse, MessageSquare, Plus, Save, Trash2, UserCheck } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export interface ExamCycleLite {
  id: string;
  code: string;
  name: string;
  term_label?: string;
}

interface StudentLite {
  id: string;
  admission_number: string;
  full_name: string;
  class_section_label: string;
}

interface GradeRemarkRow {
  id: string;
  code: string;
  grade_label: string;
  remark_text: string;
  description?: string;
}

interface ResultDivisionRow {
  id: string;
  code: string;
  name: string;
  min_pct: string;
  max_pct: string;
}

interface ResultTypeRow {
  id: string;
  code: string;
  name: string;
  description?: string;
}

interface ResultFormulaRow {
  id: string;
  code: string;
  name: string;
  result_type?: string | null;
  result_type_name?: string;
  aggregation_mode: 'weighted_avg' | 'best_of' | 'sum';
  best_of_count: number;
  passing_pct: string;
  rounding_mode: string;
  components_json: Array<{ examination_id: string; label?: string; weight_pct: number }>;
}

export type ExamSetupParityMode =
  | 'copy-setup'
  | 'masters'
  | 'result-setup'
  | 'attendance'
  | 'health'
  | 'remarks';

export function ExamSetupAndMastersPanel({
  mode,
  cycles,
}: {
  mode: ExamSetupParityMode;
  cycles: ExamCycleLite[];
}) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const qc = useQueryClient();

  const cycleOptions = cycles.map((c) => ({ label: `${c.code} — ${c.name}`, value: c.id }));

  // ── 1. Copy Prior Exam Setup ──
  const [srcCycleId, setSrcCycleId] = React.useState('');
  const [tgtCycleId, setTgtCycleId] = React.useState('');
  const [copyDateSheet, setCopyDateSheet] = React.useState(true);
  const [copyPaperScheme, setCopyPaperScheme] = React.useState(true);
  const [overwriteExisting, setOverwriteExisting] = React.useState(false);
  const [copySummary, setCopySummary] = React.useState<any>(null);

  const clearCopySummary = () => setCopySummary(null);

  const copySetupMutation = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const res = await apiClient.post('/api/v1/examinations/cycles/copy-setup/', {
        source_cycle_id: srcCycleId,
        target_cycle_id: tgtCycleId,
        copy_date_sheet: copyDateSheet,
        copy_paper_scheme: copyPaperScheme,
        overwrite_existing: overwriteExisting,
        dry_run: dryRun,
      });
      return res.data;
    },
    onSuccess: (data) => {
      setCopySummary(data);
      showToast({
        type: 'success',
        title: data?.dry_run
          ? tr('Dry-run summary ready. Review the diff table before confirming.', 'पूर्वावलोकन सारांश तैयार है। पुष्टि करने से पहले अंतर तालिका देखें।')
          : tr('Exam setup copied successfully.', 'परीक्षा सेटअप सफलतापूर्वक कॉपी किया गया।'),
      });
    },
    onError: (err: any) => {
      showToast({
        type: 'error',
        title: err?.response?.data?.message || tr('Copy exam setup failed.', 'परीक्षा सेटअप कॉपी विफल।'),
      });
    },
  });

  // ── 2. Grade Remarks & Result Divisions ──
  const gradeRemarksQuery = useQuery({
    queryKey: ['examinations', 'grade-remarks'],
    enabled: mode === 'masters' || mode === 'remarks',
    queryFn: async ({ signal }) =>
      extractApiList<GradeRemarkRow>(
        await apiClient.get('/api/v1/examinations/grade-remarks/', {
          signal,
          params: { page_size: 100 },
        }),
      ),
  });
  const divisionsQuery = useQuery({
    queryKey: ['examinations', 'result-divisions'],
    enabled: mode === 'masters',
    queryFn: async ({ signal }) =>
      extractApiList<ResultDivisionRow>(
        await apiClient.get('/api/v1/examinations/result-divisions/', {
          signal,
          params: { page_size: 100 },
        }),
      ),
  });

  const [grCode, setGrCode] = React.useState('');
  const [grGrade, setGrGrade] = React.useState('');
  const [grText, setGrText] = React.useState('');
  const createGrMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/examinations/grade-remarks/', {
        code: grCode.trim().toUpperCase(),
        grade_label: grGrade.trim().toUpperCase(),
        remark_text: grText.trim(),
      }),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Grade remark saved.', 'ग्रेड टिप्पणी सहेजी गई।') });
      setGrCode('');
      setGrGrade('');
      setGrText('');
      qc.invalidateQueries({ queryKey: ['examinations', 'grade-remarks'] });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Failed to save grade remark.', 'ग्रेड टिप्पणी विफल।') }),
  });
  const deleteGrMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/examinations/grade-remarks/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['examinations', 'grade-remarks'] }),
  });

  const [divCode, setDivCode] = React.useState('');
  const [divName, setDivName] = React.useState('');
  const [divMin, setDivMin] = React.useState('60');
  const [divMax, setDivMax] = React.useState('100');
  const createDivMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/examinations/result-divisions/', {
        code: divCode.trim().toUpperCase(),
        name: divName.trim(),
        min_pct: divMin,
        max_pct: divMax,
      }),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Result division saved.', 'परिणाम श्रेणी सहेजी गई।') });
      setDivCode('');
      setDivName('');
      qc.invalidateQueries({ queryKey: ['examinations', 'result-divisions'] });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Failed to save division.', 'श्रेणी सहेजने में विफल।') }),
  });
  const deleteDivMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/examinations/result-divisions/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['examinations', 'result-divisions'] }),
  });

  // ── 3. Result Types & Formulas ──
  const resultTypesQuery = useQuery({
    queryKey: ['examinations', 'result-types'],
    enabled: mode === 'result-setup',
    queryFn: async ({ signal }) =>
      extractApiList<ResultTypeRow>(
        await apiClient.get('/api/v1/examinations/result-types/', {
          signal,
          params: { page_size: 100 },
        }),
      ),
  });
  const formulasQuery = useQuery({
    queryKey: ['examinations', 'result-formulas'],
    enabled: mode === 'result-setup',
    queryFn: async ({ signal }) =>
      extractApiList<ResultFormulaRow>(
        await apiClient.get('/api/v1/examinations/result-formulas/', {
          signal,
          params: { page_size: 100 },
        }),
      ),
  });

  const [rtCode, setRtCode] = React.useState('');
  const [rtName, setRtName] = React.useState('');
  const createRtMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/examinations/result-types/', { code: rtCode.trim().toUpperCase(), name: rtName.trim() }),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Result type created.', 'परिणाम प्रकार बनाया गया।') });
      setRtCode('');
      setRtName('');
      qc.invalidateQueries({ queryKey: ['examinations', 'result-types'] });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Failed to create result type.', 'विफल।') }),
  });
  const deleteRtMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/examinations/result-types/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['examinations', 'result-types'] }),
  });

  const [fCode, setFCode] = React.useState('');
  const [fName, setFName] = React.useState('');
  const [fResultType, setFResultType] = React.useState('');
  const [fMode, setFMode] = React.useState<'weighted_avg' | 'best_of' | 'sum'>('weighted_avg');
  const [fPassingPct, setFPassingPct] = React.useState('33');
  const [fBestOf, setFBestOf] = React.useState('1');
  const [fWeights, setFWeights] = React.useState<Record<string, string>>({});

  const createFormulaMutation = useMutation({
    mutationFn: async () => {
      const components = Object.entries(fWeights)
        .filter(([, w]) => w !== '' && Number(w) >= 0)
        .map(([examination_id, w]) => ({ examination_id, weight_pct: Number(w) }));
      return apiClient.post('/api/v1/examinations/result-formulas/', {
        code: fCode.trim().toUpperCase(),
        name: fName.trim(),
        result_type: fResultType || null,
        aggregation_mode: fMode,
        best_of_count: Number(fBestOf) || 1,
        passing_pct: fPassingPct,
        components_json: components,
      });
    },
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Result formula saved.', 'परिणाम सूत्र सहेजा गया।') });
      setFCode('');
      setFName('');
      setFWeights({});
      qc.invalidateQueries({ queryKey: ['examinations', 'result-formulas'] });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Formula validation failed.', 'सूत्र सत्यापन विफल।') }),
  });
  const deleteFormulaMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/examinations/result-formulas/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['examinations', 'result-formulas'] }),
  });

  // ── 4, 5, 6: Student-wise Entry Grids (Attendance, Health, Remarks) ──
  const [selectedCycleId, setSelectedCycleId] = React.useState(() => cycles[0]?.id || '');
  const [classFilter, setClassFilter] = React.useState('');

  React.useEffect(() => {
    if (!selectedCycleId && cycles.length > 0) setSelectedCycleId(cycles[0].id);
  }, [cycles, selectedCycleId]);

  const studentsQuery = useQuery({
    queryKey: ['examinations', 'parity-students', classFilter],
    enabled: mode === 'attendance' || mode === 'health' || mode === 'remarks',
    queryFn: async ({ signal }) =>
      extractApiList<StudentLite>(
        await apiClient.get('/api/v1/students/', {
          signal,
          params: {
            page_size: 100,
            ...(classFilter ? { class_section: classFilter } : {}),
          },
        }),
      ),
  });

  const existingAttendanceQuery = useQuery({
    queryKey: ['examinations', 'result-attendance', selectedCycleId, classFilter],
    enabled: mode === 'attendance' && Boolean(selectedCycleId),
    queryFn: async ({ signal }) => {
      const p = new URLSearchParams({ examination: selectedCycleId, page_size: '100' });
      if (classFilter) p.set('class_section', classFilter);
      return extractApiList<any>(
        await apiClient.get(`/api/v1/examinations/result-attendance/?${p.toString()}`, { signal }),
      );
    },
  });

  const existingHealthQuery = useQuery({
    queryKey: ['examinations', 'health-entries', selectedCycleId, classFilter],
    enabled: mode === 'health' && Boolean(selectedCycleId),
    queryFn: async ({ signal }) => {
      const p = new URLSearchParams({ examination: selectedCycleId, page_size: '100' });
      if (classFilter) p.set('class_section', classFilter);
      return extractApiList<any>(
        await apiClient.get(`/api/v1/examinations/health-entries/?${p.toString()}`, { signal }),
      );
    },
  });

  const existingRemarksQuery = useQuery({
    queryKey: ['examinations', 'result-remarks', selectedCycleId, classFilter],
    enabled: mode === 'remarks' && Boolean(selectedCycleId),
    queryFn: async ({ signal }) => {
      const p = new URLSearchParams({ examination: selectedCycleId, page_size: '100' });
      if (classFilter) p.set('class_section', classFilter);
      return extractApiList<any>(
        await apiClient.get(`/api/v1/examinations/result-remarks/?${p.toString()}`, { signal }),
      );
    },
  });

  const [attDraft, setAttDraft] = React.useState<Record<string, { present: string; total: string; remarks: string }>>({});
  React.useEffect(() => {
    const next: Record<string, { present: string; total: string; remarks: string }> = {};
    for (const r of existingAttendanceQuery.data || []) {
      next[r.student] = {
        present: String(r.present_days ?? ''),
        total: String(r.total_working_days ?? ''),
        remarks: r.remarks || '',
      };
    }
    setAttDraft(next);
  }, [existingAttendanceQuery.data]);

  const [healthDraft, setHealthDraft] = React.useState<
    Record<string, { height_cm: string; weight_kg: string; vision_left: string; vision_right: string; dental_status: string; remarks: string }>
  >({});
  React.useEffect(() => {
    const next: Record<string, any> = {};
    for (const r of existingHealthQuery.data || []) {
      next[r.student] = {
        height_cm: String(r.height_cm ?? ''),
        weight_kg: String(r.weight_kg ?? ''),
        vision_left: r.vision_left || '',
        vision_right: r.vision_right || '',
        dental_status: r.dental_status || '',
        remarks: r.remarks || '',
      };
    }
    setHealthDraft(next);
  }, [existingHealthQuery.data]);

  const [remDraft, setRemDraft] = React.useState<
    Record<string, { grade_remark: string; custom_remark: string; conduct_label: string; promoted_to: string }>
  >({});
  React.useEffect(() => {
    const next: Record<string, any> = {};
    for (const r of existingRemarksQuery.data || []) {
      next[r.student] = {
        grade_remark: r.grade_remark || '',
        custom_remark: r.custom_remark || '',
        conduct_label: r.conduct_label || '',
        promoted_to: r.promoted_to || '',
      };
    }
    setRemDraft(next);
  }, [existingRemarksQuery.data]);

  const saveAttendanceMutation = useMutation({
    mutationFn: async () => {
      const entries = Object.entries(attDraft)
        .filter(([, v]) => v.present !== '' && v.total !== '')
        .map(([student, v]) => ({
          student,
          present_days: v.present,
          total_working_days: v.total,
          remarks: v.remarks,
        }));
      return apiClient.post('/api/v1/examinations/result-attendance/', { examination: selectedCycleId, entries });
    },
    onSuccess: (res: any) => {
      showToast({ type: 'success', title: tr(`Saved ${res?.data?.saved_count ?? 0} attendance record(s).`, `उपस्थिति सहेजी गई।`) });
      qc.invalidateQueries({ queryKey: ['examinations', 'result-attendance'] });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Attendance validation failed (present <= total).', 'उपस्थिति सत्यापन विफल।') }),
  });

  const saveHealthMutation = useMutation({
    mutationFn: async () => {
      const entries = Object.entries(healthDraft)
        .filter(([, v]) => v.height_cm || v.weight_kg || v.vision_left || v.dental_status || v.remarks)
        .map(([student, v]) => ({ student, ...v }));
      return apiClient.post('/api/v1/examinations/health-entries/', { examination: selectedCycleId, entries });
    },
    onSuccess: (res: any) => {
      showToast({ type: 'success', title: tr(`Saved ${res?.data?.saved_count ?? 0} health record(s).`, `स्वास्थ्य प्रविष्टि सहेजी गई।`) });
      qc.invalidateQueries({ queryKey: ['examinations', 'health-entries'] });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Health entry validation failed.', 'स्वास्थ्य प्रविष्टि विफल।') }),
  });

  const saveRemarksMutation = useMutation({
    mutationFn: async () => {
      const entries = Object.entries(remDraft)
        .filter(([, v]) => v.grade_remark || v.custom_remark || v.conduct_label || v.promoted_to)
        .map(([student, v]) => ({ student, ...v }));
      return apiClient.post('/api/v1/examinations/result-remarks/', { examination: selectedCycleId, entries });
    },
    onSuccess: (res: any) => {
      showToast({ type: 'success', title: tr(`Saved ${res?.data?.saved_count ?? 0} student remark(s).`, `छात्र टिप्पणियाँ सहेजी गईं।`) });
      qc.invalidateQueries({ queryKey: ['examinations', 'result-remarks'] });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Failed to save remarks.', 'टिप्पणियाँ सहेजने में विफल।') }),
  });

  if (mode === 'copy-setup') {
    const diffItems: Array<{
      type: 'date_sheet' | 'paper_scheme';
      class_section_label: string;
      subject: string;
      details: string;
      action: 'create' | 'overwrite' | 'skip';
    }> = copySummary?.diff_items || [];
    const isDryRunReady = Boolean(copySummary?.dry_run);

    return (
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
        <VFCard className="p-4 space-y-4 max-w-4xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Copy className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold">{tr('Copy Prior Exam Setup', 'पिछला परीक्षा सेटअप कॉपी करें')}</h3>
            </div>
            {isDryRunReady && (
              <VFBadge variant="primary" className="text-[11px] rounded-[4px]">
                {tr('Step 2: Review Before Commit', 'चरण 2: पुष्टि से पहले समीक्षा')}
              </VFBadge>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <VFSelect
              size="sm"
              label={tr('Source Exam Cycle', 'स्रोत परीक्षा चक्र')}
              value={srcCycleId}
              onChange={(e) => {
                setSrcCycleId(String(e.target.value));
                clearCopySummary();
              }}
              options={[{ label: tr('Select source cycle...', 'स्रोत चुनें...'), value: '' }, ...cycleOptions]}
            />
            <VFSelect
              size="sm"
              label={tr('Target Exam Cycle', 'लक्ष्य परीक्षा चक्र')}
              value={tgtCycleId}
              onChange={(e) => {
                setTgtCycleId(String(e.target.value));
                clearCopySummary();
              }}
              options={[{ label: tr('Select target cycle...', 'लक्ष्य चुनें...'), value: '' }, ...cycleOptions]}
            />
          </div>
          <div className="flex flex-wrap gap-4 text-xs">
            <VFCheckbox
              label={tr('Copy Date Sheet', 'डेट शीट कॉपी करें')}
              checked={copyDateSheet}
              onChange={(e) => {
                setCopyDateSheet(e.target.checked);
                clearCopySummary();
              }}
            />
            <VFCheckbox
              label={tr('Copy Paper Schemes', 'पेपर स्कीम कॉपी करें')}
              checked={copyPaperScheme}
              onChange={(e) => {
                setCopyPaperScheme(e.target.checked);
                clearCopySummary();
              }}
            />
            <VFCheckbox
              label={tr('Overwrite existing target entries', 'मौजूदा प्रविष्टियाँ ओवरराइट करें')}
              checked={overwriteExisting}
              onChange={(e) => {
                setOverwriteExisting(e.target.checked);
                clearCopySummary();
              }}
            />
          </div>
          <div className="flex items-center gap-2">
            {isDryRunReady ? (
              <>
                <VFButton
                  size="sm"
                  variant="outline"
                  className="h-8 rounded-[4px]"
                  onClick={clearCopySummary}
                >
                  {tr('Change Settings', 'सेटिंग्स बदलें')}
                </VFButton>
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Copy className="h-3.5 w-3.5" />}
                  disabled={!srcCycleId || !tgtCycleId || copySetupMutation.isPending}
                  onClick={() => copySetupMutation.mutate(false)}
                >
                  {tr('Confirm & Copy Setup', 'पुष्टि करें व सेटअप कॉपी करें')}
                </VFButton>
              </>
            ) : (
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                disabled={!srcCycleId || !tgtCycleId || copySetupMutation.isPending}
                onClick={() => copySetupMutation.mutate(true)}
              >
                {tr('Preview Copy Plan (Dry-Run)', 'कॉपी योजना पूर्वावलोकन (Dry-Run)')}
              </VFButton>
            )}
          </div>
          {copySummary && (
            <div className="space-y-2">
              <div className="border border-border rounded-[4px] p-3 bg-muted/20 text-xs space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold">
                    {isDryRunReady
                      ? tr('Check Answers: Copy Plan Summary', 'उत्तर जाँचें: कॉपी योजना सारांश')
                      : tr('Committed Copy Summary', 'सहेजा गया कॉपी सारांश')}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {copySummary.source_cycle?.code} → {copySummary.target_cycle?.code}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-border/60 pt-2">
                  <div>
                    <span className="text-muted-foreground block">{tr('Date Sheet Found', 'डेट शीट मिली')}</span>
                    <span className="font-mono font-bold">{copySummary.date_sheet_to_copy}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{isDryRunReady ? tr('Will Copy', 'कॉपी होंगी') : tr('Copied', 'कॉपी हुईं')}</span>
                    <span className="font-mono font-bold">{copySummary.date_sheet_copied}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{tr('Paper Schemes Found', 'पेपर स्कीम मिली')}</span>
                    <span className="font-mono font-bold">{copySummary.paper_schemes_to_copy}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{isDryRunReady ? tr('Will Copy', 'कॉपी होंगी') : tr('Copied', 'कॉपी हुईं')}</span>
                    <span className="font-mono font-bold">{copySummary.paper_schemes_copied}</span>
                  </div>
                </div>
              </div>

              {diffItems.length > 0 && (
                <VFDataTable<any>
                  data={diffItems}
                  showSearch={false}
                  showColumnToggle={false}
                  columns={[
                    {
                      accessorKey: 'type',
                      header: tr('Type', 'प्रकार'),
                      cell: (r) => (
                        <VFBadge variant="outline" className="text-[10px] rounded-[2px]">
                          {r.type === 'date_sheet' ? tr('Date Sheet', 'डेट शीट') : tr('Paper Scheme', 'पेपर स्कीम')}
                        </VFBadge>
                      ),
                    },
                    { accessorKey: 'class_section_label', header: tr('Class', 'कक्षा'), cell: (r) => <span className="text-xs font-medium">{r.class_section_label}</span> },
                    { accessorKey: 'subject', header: tr('Subject', 'विषय'), cell: (r) => <span className="text-xs">{r.subject}</span> },
                    { accessorKey: 'details', header: tr('Details', 'विवरण'), cell: (r) => <span className="font-mono text-[11px] text-muted-foreground">{r.details}</span> },
                    {
                      accessorKey: 'action',
                      header: tr('Action', 'क्रिया'),
                      cell: (r) => (
                        <VFBadge variant={r.action === 'skip' ? 'outline' : 'primary'} className="text-[10px] rounded-[2px]">
                          {r.action === 'create'
                            ? tr('Create', 'नया बनाएँ')
                            : r.action === 'overwrite'
                            ? tr('Overwrite', 'ओवरराइट')
                            : tr('Skip (exists)', 'छोड़ें (मौजूद)')}
                        </VFBadge>
                      ),
                    },
                  ]}
                />
              )}
            </div>
          )}
        </VFCard>
      </div>
    );
  }

  if (mode === 'masters') {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <VFCard className="p-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold">{tr('Grade Remarks Master', 'ग्रेड टिप्पणी मास्टर')}</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <VFInput className="h-8" placeholder={tr('Code', 'कोड')} value={grCode} onChange={(e) => setGrCode(e.target.value)} />
              <VFInput className="h-8" placeholder={tr('Grade (A1)', 'ग्रेड')} value={grGrade} onChange={(e) => setGrGrade(e.target.value)} />
              <VFInput className="h-8 sm:col-span-2" placeholder={tr('Remark text', 'टिप्पणी')} value={grText} onChange={(e) => setGrText(e.target.value)} />
            </div>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              disabled={!grCode.trim() || !grText.trim() || createGrMutation.isPending}
              onClick={() => createGrMutation.mutate()}
            >
              {tr('Add Grade Remark', 'टिप्पणी जोड़ें')}
            </VFButton>
            <VFDataTable<GradeRemarkRow>
              data={gradeRemarksQuery.data || []}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'code', header: tr('Code', 'कोड'), cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
                { accessorKey: 'grade_label', header: tr('Grade', 'ग्रेड'), cell: (r) => <VFBadge variant="outline" className="text-xs rounded-[2px]">{r.grade_label || '—'}</VFBadge> },
                { accessorKey: 'remark_text', header: tr('Remark', 'टिप्पणी'), cell: (r) => <span className="text-xs">{r.remark_text}</span> },
                {
                  accessorKey: 'actions',
                  header: '',
                  sortable: false,
                  cell: (r) => (
                    <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteGrMutation.mutate(r.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  ),
                },
              ]}
            />
          </VFCard>

          <VFCard className="p-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <Award className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold">{tr('Result Divisions Master', 'परिणाम श्रेणी मास्टर')}</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <VFInput className="h-8" placeholder={tr('Code (DIV1)', 'कोड')} value={divCode} onChange={(e) => setDivCode(e.target.value)} />
              <VFInput className="h-8" placeholder={tr('Name (First Div)', 'नाम')} value={divName} onChange={(e) => setDivName(e.target.value)} />
              <VFInput className="h-8" type="number" placeholder={tr('Min %', 'न्यूनतम %')} value={divMin} onChange={(e) => setDivMin(e.target.value)} />
              <VFInput className="h-8" type="number" placeholder={tr('Max %', 'अधिकतम %')} value={divMax} onChange={(e) => setDivMax(e.target.value)} />
            </div>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              disabled={!divCode.trim() || !divName.trim() || createDivMutation.isPending}
              onClick={() => createDivMutation.mutate()}
            >
              {tr('Add Division', 'श्रेणी जोड़ें')}
            </VFButton>
            <VFDataTable<ResultDivisionRow>
              data={divisionsQuery.data || []}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'code', header: tr('Code', 'कोड'), cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
                { accessorKey: 'name', header: tr('Division', 'श्रेणी'), cell: (r) => <span className="text-xs font-medium">{r.name}</span> },
                { accessorKey: 'min_pct', header: tr('Min %', 'न्यूनतम %'), cell: (r) => <span className="font-mono text-xs">{r.min_pct}%</span> },
                { accessorKey: 'max_pct', header: tr('Max %', 'अधिकतम %'), cell: (r) => <span className="font-mono text-xs">{r.max_pct}%</span> },
                {
                  accessorKey: 'actions',
                  header: '',
                  sortable: false,
                  cell: (r) => (
                    <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteDivMutation.mutate(r.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  ),
                },
              ]}
            />
          </VFCard>
        </div>
      </div>
    );
  }

  if (mode === 'result-setup') {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          <VFCard className="p-2.5 space-y-2">
            <h3 className="text-sm font-bold">{tr('Result Types Master', 'परिणाम प्रकार मास्टर')}</h3>
            <div className="flex gap-2">
              <VFInput placeholder={tr('Code (ANNUAL)', 'कोड')} value={rtCode} onChange={(e) => setRtCode(e.target.value)} className="h-8 w-32" />
              <VFInput placeholder={tr('Name (Annual Consolidated)', 'नाम')} value={rtName} onChange={(e) => setRtName(e.target.value)} className="h-8 flex-1" />
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                disabled={!rtCode.trim() || !rtName.trim() || createRtMutation.isPending}
                onClick={() => createRtMutation.mutate()}
              >
                {tr('Add', 'जोड़ें')}
              </VFButton>
            </div>
            <VFDataTable<ResultTypeRow>
              data={resultTypesQuery.data || []}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'code', header: tr('Code', 'कोड'), cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
                { accessorKey: 'name', header: tr('Name', 'नाम'), cell: (r) => <span className="text-xs font-medium">{r.name}</span> },
                {
                  accessorKey: 'actions',
                  header: '',
                  sortable: false,
                  cell: (r) => (
                    <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteRtMutation.mutate(r.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  ),
                },
              ]}
            />
          </VFCard>

          <VFCard className="p-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold">{tr('Configurable Result Formulas', 'विन्यास योग्य परिणाम सूत्र')}</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <VFInput className="h-8" placeholder={tr('Code (ANN_40_60)', 'कोड')} value={fCode} onChange={(e) => setFCode(e.target.value)} />
              <VFInput className="h-8" placeholder={tr('Formula Name', 'सूत्र नाम')} value={fName} onChange={(e) => setFName(e.target.value)} />
              <VFSelect
                size="sm"
                value={fResultType}
                onChange={(e) => setFResultType(String(e.target.value))}
                options={[
                  { label: tr('Result Type (opt)', 'परिणाम प्रकार'), value: '' },
                  ...(resultTypesQuery.data || []).map((rt) => ({ label: rt.name, value: rt.id })),
                ]}
              />
              <VFSelect
                size="sm"
                value={fMode}
                onChange={(e) => setFMode(String(e.target.value) as ResultFormulaRow['aggregation_mode'])}
                options={[
                  { label: tr('Weighted Average (100%)', 'भारित औसत (100%)'), value: 'weighted_avg' },
                  { label: tr('Best Of N Cycles', 'सर्वश्रेष्ठ N'), value: 'best_of' },
                  { label: tr('Simple Sum', 'कुल योग'), value: 'sum' },
                ]}
              />
              <VFInput className="h-8" type="number" placeholder={tr('Pass % (33)', 'उत्तीर्ण %')} value={fPassingPct} onChange={(e) => setFPassingPct(e.target.value)} />
              {fMode === 'best_of' && (
                <VFInput className="h-8" type="number" placeholder={tr('Best N', 'सर्वश्रेष्ठ N')} value={fBestOf} onChange={(e) => setFBestOf(e.target.value)} />
              )}
            </div>
            <div className="border border-border rounded-[4px] p-2.5 space-y-1.5">
              <span className="text-xs font-bold block">{tr('Exam Cycle Weights (%)', 'परीक्षा चक्र भार (%)')}</span>
              {cycles.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate">{c.code} — {c.name}</span>
                  <VFInput
                    className="h-8 w-24"
                    type="number"
                    placeholder="0"
                    value={fWeights[c.id] ?? ''}
                    onChange={(e) => setFWeights((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              disabled={!fCode.trim() || !fName.trim() || createFormulaMutation.isPending}
              onClick={() => createFormulaMutation.mutate()}
            >
              {tr('Save Formula', 'सूत्र सहेजें')}
            </VFButton>
            <VFDataTable<ResultFormulaRow>
              data={formulasQuery.data || []}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'code', header: tr('Code', 'कोड'), cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
                { accessorKey: 'name', header: tr('Name', 'नाम'), cell: (r) => <span className="text-xs font-medium">{r.name}</span> },
                { accessorKey: 'aggregation_mode', header: tr('Mode', 'मोड'), cell: (r) => <VFBadge variant="outline" className="text-[11px] rounded-[2px]">{r.aggregation_mode}</VFBadge> },
                {
                  accessorKey: 'actions',
                  header: '',
                  sortable: false,
                  cell: (r) => (
                    <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteFormulaMutation.mutate(r.id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  ),
                },
              ]}
            />
          </VFCard>
        </div>
      </div>
    );
  }

  // ── Student-wise Grids: Attendance / Health / Remarks ──
  const students = studentsQuery.data || [];

  const getAttendanceRowError = (att: { present: string; total: string }) => {
    if (att.present === '' && att.total === '') return '';
    if (att.present === '' || att.total === '') return tr('Enter both days', 'दोनों दिन दर्ज करें');
    const p = Number(att.present);
    const t = Number(att.total);
    if (Number.isNaN(p) || Number.isNaN(t) || p < 0 || t < 0) return tr('Must be >= 0', '0 से अधिक हो');
    if (p > t) return tr('Present > Total', 'उपस्थित > कुल');
    return '';
  };

  const getHealthRowError = (hlth: { height_cm: string; weight_kg: string }) => {
    if (hlth.height_cm !== '') {
      const h = Number(hlth.height_cm);
      if (Number.isNaN(h) || h <= 0 || h > 300) return tr('Height 1–300 cm', 'ऊँचाई 1–300 cm');
    }
    if (hlth.weight_kg !== '') {
      const w = Number(hlth.weight_kg);
      if (Number.isNaN(w) || w <= 0 || w > 300) return tr('Weight 1–300 kg', 'वज़न 1–300 kg');
    }
    return '';
  };

  const hasGridValidationError =
    mode === 'attendance'
      ? students.some((s) => Boolean(getAttendanceRowError(attDraft[s.id] || { present: '', total: '' })))
      : mode === 'health'
      ? students.some((s) => Boolean(getHealthRowError(healthDraft[s.id] || { height_cm: '', weight_kg: '' })))
      : false;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
      <VFCard className="p-2.5 space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            {mode === 'attendance' ? (
              <UserCheck className="h-4 w-4 text-primary" />
            ) : mode === 'health' ? (
              <HeartPulse className="h-4 w-4 text-primary" />
            ) : (
              <MessageSquare className="h-4 w-4 text-primary" />
            )}
            <h3 className="text-sm font-bold">
              {mode === 'attendance'
                ? tr('Result-Wise Attendance Entry', 'परिणाम-वार उपस्थिति प्रविष्टि')
                : mode === 'health'
                ? tr('Exam Health Entry (Height, Weight, BMI, Vision, Dental)', 'परीक्षा स्वास्थ्य प्रविष्टि')
                : tr('Per-Student Result Remarks', 'छात्र-वार परिणाम टिप्पणी')}
            </h3>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <VFSelect
              size="sm"
              value={selectedCycleId}
              onChange={(e) => setSelectedCycleId(String(e.target.value))}
              options={cycleOptions}
              wrapperClassName="w-48"
            />
            <VFInput
              placeholder={tr('Class-Section (e.g. Class 10-A)', 'कक्षा-सेक्शन')}
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="h-8 w-44"
            />
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Save className="h-3.5 w-3.5" />}
              disabled={!selectedCycleId || hasGridValidationError || saveAttendanceMutation.isPending || saveHealthMutation.isPending || saveRemarksMutation.isPending}
              onClick={() => {
                if (mode === 'attendance') saveAttendanceMutation.mutate();
                else if (mode === 'health') saveHealthMutation.mutate();
                else saveRemarksMutation.mutate();
              }}
            >
              {tr('Save All', 'सभी सहेजें')}
            </VFButton>
          </div>
        </div>

        {studentsQuery.isError ? (
          <div role="alert" className="p-4 rounded-[4px] border border-border flex items-center justify-between gap-2 text-xs text-destructive">
            <span>{tr('Could not load students for this class.', 'इस कक्षा के छात्र लोड नहीं हो सके।')}</span>
            <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void studentsQuery.refetch()}>
              {tr('Retry', 'पुनः प्रयास')}
            </VFButton>
          </div>
        ) : students.length === 0 ? (
          <VFEmptyState
            compact
            icon={<UserCheck className="h-5 w-5" />}
            title={tr('No students found', 'कोई छात्र नहीं मिला')}
            description={tr('Adjust the class filter or enroll students first.', 'कक्षा फ़िल्टर बदलें या पहले छात्र जोड़ें।')}
          />
        ) : (
          <div className="overflow-x-auto border border-border rounded-[4px]">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-muted/40 border-b border-border">
                <tr>
                  <th className="text-left p-2 font-semibold">{tr('Adm No.', 'प्रवेश सं.')}</th>
                  <th className="text-left p-2 font-semibold">{tr('Student', 'छात्र')}</th>
                  <th className="text-left p-2 font-semibold">{tr('Class', 'कक्षा')}</th>
                  {mode === 'attendance' && (
                    <>
                      <th className="text-left p-2 font-semibold">{tr('Present Days', 'उपस्थित दिन')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Total Days', 'कुल दिन')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Att %', 'प्रतिशत')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Remarks', 'टिप्पणी')}</th>
                    </>
                  )}
                  {mode === 'health' && (
                    <>
                      <th className="text-left p-2 font-semibold">{tr('Height (cm)', 'ऊँचाई (cm)')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Weight (kg)', 'वज़न (kg)')}</th>
                      <th className="text-left p-2 font-semibold">{tr('BMI', 'BMI')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Vision L', 'दृष्टि L')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Vision R', 'दृष्टि R')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Dental', 'दंत')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Remarks', 'टिप्पणी')}</th>
                    </>
                  )}
                  {mode === 'remarks' && (
                    <>
                      <th className="text-left p-2 font-semibold">{tr('Grade Remark Preset', 'ग्रेड टिप्पणी')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Custom Remark', 'कस्टम टिप्पणी')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Conduct', 'आचरण')}</th>
                      <th className="text-left p-2 font-semibold">{tr('Promoted To', 'प्रोन्नत कक्षा')}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {students.map((stu) => {
                  const att = attDraft[stu.id] || { present: '', total: '', remarks: '' };
                  const hlth = healthDraft[stu.id] || { height_cm: '', weight_kg: '', vision_left: '', vision_right: '', dental_status: '', remarks: '' };
                  const rem = remDraft[stu.id] || { grade_remark: '', custom_remark: '', conduct_label: '', promoted_to: '' };
                  const attErr = mode === 'attendance' ? getAttendanceRowError(att) : '';
                  const hlthErr = mode === 'health' ? getHealthRowError(hlth) : '';
                  const attPct =
                    att.present !== '' && att.total !== '' && Number(att.total) > 0 && !attErr
                      ? `${((Number(att.present) / Number(att.total)) * 100).toFixed(1)}%`
                      : '—';
                  const hNum = Number(hlth.height_cm);
                  const wNum = Number(hlth.weight_kg);
                  const bmiStr =
                    hlth.height_cm !== '' && hlth.weight_kg !== '' && hNum > 0 && wNum > 0 && !hlthErr
                      ? (wNum / Math.pow(hNum / 100, 2)).toFixed(2)
                      : '—';
                  return (
                    <tr key={stu.id} className="hover:bg-muted/20">
                      <td className="p-2 font-mono">{stu.admission_number}</td>
                      <td className="p-2 font-medium">{stu.full_name}</td>
                      <td className="p-2 text-muted-foreground">{stu.class_section_label}</td>
                      {mode === 'attendance' && (
                        <>
                          <td className="p-1.5">
                            <VFInput
                              type="number"
                              value={att.present}
                              onChange={(e) => setAttDraft((p) => ({ ...p, [stu.id]: { ...att, present: e.target.value } }))}
                              className={`h-8 w-24 ${attErr ? 'border-destructive' : ''}`}
                            />
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              type="number"
                              value={att.total}
                              onChange={(e) => setAttDraft((p) => ({ ...p, [stu.id]: { ...att, total: e.target.value } }))}
                              className={`h-8 w-24 ${attErr ? 'border-destructive' : ''}`}
                            />
                          </td>
                          <td className="p-1.5">
                            {attErr ? (
                              <span className="text-[11px] font-medium text-destructive">{attErr}</span>
                            ) : (
                              <span className="font-mono text-xs">{attPct}</span>
                            )}
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              className="h-8"
                              value={att.remarks}
                              onChange={(e) => setAttDraft((p) => ({ ...p, [stu.id]: { ...att, remarks: e.target.value } }))}
                            />
                          </td>
                        </>
                      )}
                      {mode === 'health' && (
                        <>
                          <td className="p-1.5">
                            <VFInput
                              type="number"
                              value={hlth.height_cm}
                              onChange={(e) => setHealthDraft((p) => ({ ...p, [stu.id]: { ...hlth, height_cm: e.target.value } }))}
                              className={`h-8 w-20 ${hlthErr ? 'border-destructive' : ''}`}
                            />
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              type="number"
                              value={hlth.weight_kg}
                              onChange={(e) => setHealthDraft((p) => ({ ...p, [stu.id]: { ...hlth, weight_kg: e.target.value } }))}
                              className={`h-8 w-20 ${hlthErr ? 'border-destructive' : ''}`}
                            />
                          </td>
                          <td className="p-1.5">
                            {hlthErr ? (
                              <span className="text-[11px] font-medium text-destructive">{hlthErr}</span>
                            ) : (
                              <span className="font-mono text-xs">{bmiStr}</span>
                            )}
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              placeholder="6/6"
                              value={hlth.vision_left}
                              onChange={(e) => setHealthDraft((p) => ({ ...p, [stu.id]: { ...hlth, vision_left: e.target.value } }))}
                              className="h-8 w-16"
                            />
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              placeholder="6/6"
                              value={hlth.vision_right}
                              onChange={(e) => setHealthDraft((p) => ({ ...p, [stu.id]: { ...hlth, vision_right: e.target.value } }))}
                              className="h-8 w-16"
                            />
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              value={hlth.dental_status}
                              onChange={(e) => setHealthDraft((p) => ({ ...p, [stu.id]: { ...hlth, dental_status: e.target.value } }))}
                              className="h-8 w-28"
                            />
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              className="h-8"
                              value={hlth.remarks}
                              onChange={(e) => setHealthDraft((p) => ({ ...p, [stu.id]: { ...hlth, remarks: e.target.value } }))}
                            />
                          </td>
                        </>
                      )}
                      {mode === 'remarks' && (
                        <>
                          <td className="p-1.5">
                            <VFSelect
                              size="sm"
                              value={rem.grade_remark}
                              onChange={(e) => setRemDraft((p) => ({ ...p, [stu.id]: { ...rem, grade_remark: String(e.target.value) } }))}
                              options={[
                                { label: tr('None', 'कोई नहीं'), value: '' },
                                ...(gradeRemarksQuery.data || []).map((g) => ({ label: `${g.code} — ${g.remark_text}`, value: g.id })),
                              ]}
                              wrapperClassName="w-40"
                            />
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              className="h-8"
                              value={rem.custom_remark}
                              onChange={(e) => setRemDraft((p) => ({ ...p, [stu.id]: { ...rem, custom_remark: e.target.value } }))}
                            />
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              value={rem.conduct_label}
                              onChange={(e) => setRemDraft((p) => ({ ...p, [stu.id]: { ...rem, conduct_label: e.target.value } }))}
                              className="h-8 w-28"
                            />
                          </td>
                          <td className="p-1.5">
                            <VFInput
                              value={rem.promoted_to}
                              onChange={(e) => setRemDraft((p) => ({ ...p, [stu.id]: { ...rem, promoted_to: e.target.value } }))}
                              className="h-8 w-28"
                            />
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </VFCard>
    </div>
  );
}
