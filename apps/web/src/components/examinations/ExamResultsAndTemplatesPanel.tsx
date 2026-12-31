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
  VFTextarea,
} from '@vidyafloww/ui';
import { apiClient, extractApiList } from '@vidyafloww/api';
import { CheckCircle2, FileSpreadsheet, LayoutTemplate, Printer, Save, Sparkles, Trash2 } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import type { ExamCycleLite } from './ExamSetupAndMastersPanel';

interface ResultTypeLite {
  id: string;
  code: string;
  name: string;
}

interface FormulaLite {
  id: string;
  code: string;
  name: string;
  aggregation_mode: string;
}

interface ConsolidatedRunRow {
  id: string;
  code: string;
  name: string;
  class_section_label: string;
  result_type_name?: string;
  formula_name?: string;
  is_published: boolean;
  computed_at: string;
  summary_json: { total_students?: number; pass_count?: number; average_pct?: number };
  results_json: any[];
}

interface DocumentTemplateRow {
  id: string;
  template_type: 'hall_ticket' | 'date_sheet' | 'consolidated_results';
  name: string;
  header_text: string;
  footer_text: string;
  instructions_text: string;
  show_logo: boolean;
  show_photo: boolean;
  show_instructions: boolean;
  show_signatures: boolean;
  is_default: boolean;
}

export function ExamResultsAndTemplatesPanel({
  mode,
  cycles,
}: {
  mode: 'consolidated' | 'admit-cards' | 'templates';
  cycles: ExamCycleLite[];
}) {
  const { lang } = useTranslation();
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const qc = useQueryClient();

  const cycleOptions = cycles.map((c) => ({ label: `${c.code} — ${c.name}`, value: c.id }));

  // ── 1. Consolidated Results & Dynamic Consolidation ──
  const runsQuery = useQuery({
    queryKey: ['examinations', 'consolidated-results'],
    enabled: mode === 'consolidated',
    queryFn: async ({ signal }) =>
      extractApiList<ConsolidatedRunRow>(
        await apiClient.get('/api/v1/examinations/consolidated-results/', {
          signal,
          params: { page_size: 100 },
        }),
      ),
  });
  const resultTypesQuery = useQuery({
    queryKey: ['examinations', 'result-types'],
    enabled: mode === 'consolidated',
    queryFn: async ({ signal }) =>
      extractApiList<ResultTypeLite>(
        await apiClient.get('/api/v1/examinations/result-types/', {
          signal,
          params: { page_size: 100 },
        }),
      ),
  });
  const formulasQuery = useQuery({
    queryKey: ['examinations', 'result-formulas'],
    enabled: mode === 'consolidated',
    queryFn: async ({ signal }) =>
      extractApiList<FormulaLite>(
        await apiClient.get('/api/v1/examinations/result-formulas/', {
          signal,
          params: { page_size: 100 },
        }),
      ),
  });

  const [runCode, setRunCode] = React.useState('');
  const [runName, setRunName] = React.useState('');
  const [runClass, setRunClass] = React.useState('');
  const [runTypeId, setRunTypeId] = React.useState('');
  const [runFormulaId, setRunFormulaId] = React.useState('');
  const [activeRunResult, setActiveRunResult] = React.useState<any[] | null>(null);
  const [consolPreview, setConsolPreview] = React.useState<{
    code: string;
    name: string;
    class_section_label: string;
    result_type_name?: string;
    formula_name?: string;
    summary_json: { total_students?: number; pass_count?: number; average_pct?: number };
    results_json: any[];
  } | null>(null);

  const clearConsolPreview = () => setConsolPreview(null);

  const [dynMode, setDynMode] = React.useState<'weighted_avg' | 'best_of' | 'sum'>('weighted_avg');
  const [dynClass, setDynClass] = React.useState('');
  const [dynWeights, setDynWeights] = React.useState<Record<string, string>>({});
  const [dynOutput, setDynOutput] = React.useState<{ results: any[]; summary: any } | null>(null);

  const createRunMutation = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const res = await apiClient.post('/api/v1/examinations/consolidated-results/', {
        code: runCode.trim().toUpperCase(),
        name: runName.trim(),
        class_section_label: runClass.trim(),
        result_type: runTypeId || null,
        formula: runFormulaId || null,
        dry_run: dryRun,
      });
      return { dryRun, data: res.data?.data };
    },
    onSuccess: ({ dryRun, data }) => {
      if (dryRun) {
        setConsolPreview(data);
        setActiveRunResult(data?.results_json || []);
        showToast({ type: 'success', title: tr('Preview ready. Review the summary and student table before saving.', 'पूर्वावलोकन तैयार है। सहेजने से पहले समीक्षा करें।') });
      } else {
        showToast({ type: 'success', title: tr('Consolidated result run saved.', 'समेकित परिणाम रन सहेजा गया।') });
        setRunCode('');
        setRunName('');
        setConsolPreview(null);
        setActiveRunResult(data?.results_json || []);
        qc.invalidateQueries({ queryKey: ['examinations', 'consolidated-results'] });
      }
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Consolidation run failed.', 'समेकित रन विफल।') }),
  });

  const togglePublishMutation = useMutation({
    mutationFn: async ({ id, is_published }: { id: string; is_published: boolean }) =>
      apiClient.patch(`/api/v1/examinations/consolidated-results/${id}/`, { is_published }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['examinations', 'consolidated-results'] }),
  });

  const dynamicRunMutation = useMutation({
    mutationFn: async () => {
      const components = Object.entries(dynWeights)
        .filter(([, w]) => w !== '' && Number(w) >= 0)
        .map(([examination_id, w]) => ({ examination_id, weight_pct: Number(w) }));
      const res = await apiClient.post('/api/v1/examinations/consolidated-results/dynamic/', {
        aggregation_mode: dynMode,
        class_section_label: dynClass.trim(),
        components,
      });
      return res.data;
    },
    onSuccess: (data) => {
      setDynOutput({ results: data.results || [], summary: data.summary || {} });
      showToast({ type: 'success', title: tr('Dynamic consolidation computed.', 'डायनामिक समेकन तैयार है।') });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Dynamic consolidation failed.', 'डायनामिक समेकन विफल।') }),
  });

  // ── 2. Batch Admit Cards ──
  const [admitCycleId, setAdmitCycleId] = React.useState(() => cycles[0]?.id || '');
  const [admitClass, setAdmitClass] = React.useState('');
  const [admitBatch, setAdmitBatch] = React.useState<{ examination: any; template: any; cards: any[] } | null>(null);

  React.useEffect(() => {
    if (!admitCycleId && cycles.length > 0) setAdmitCycleId(cycles[0].id);
  }, [cycles, admitCycleId]);

  const generateAdmitMutation = useMutation({
    mutationFn: async () => {
      const res = await apiClient.post('/api/v1/examinations/admit-cards/batch/', {
        examination: admitCycleId,
        class_section_label: admitClass.trim(),
      });
      return res.data;
    },
    onSuccess: (data) => {
      setAdmitBatch({ examination: data.examination, template: data.template, cards: data.cards || [] });
      showToast({ type: 'success', title: tr(`Generated ${data.count ?? 0} admit card(s).`, `${data.count ?? 0} प्रवेश पत्र तैयार हैं।`) });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Batch admit card generation failed.', 'प्रवेश पत्र जनरेट विफल।') }),
  });

  // ── 3. Editable Document Templates ──
  const templatesQuery = useQuery({
    queryKey: ['examinations', 'document-templates'],
    enabled: mode === 'templates',
    queryFn: async ({ signal }) =>
      extractApiList<DocumentTemplateRow>(
        await apiClient.get('/api/v1/examinations/document-templates/', {
          signal,
          params: { page_size: 100 },
        }),
      ),
  });

  const [tplType, setTplType] = React.useState<DocumentTemplateRow['template_type']>('hall_ticket');
  const [tplName, setTplName] = React.useState('Default Hall Ticket');
  const [tplHeader, setTplHeader] = React.useState('');
  const [tplFooter, setTplFooter] = React.useState('Controller of Examinations');
  const [tplInstructions, setTplInstructions] = React.useState('Carry this document and school ID card to the exam hall.');
  const [tplLogo, setTplLogo] = React.useState(true);
  const [tplPhoto, setTplPhoto] = React.useState(true);
  const [tplShowInstr, setTplShowInstr] = React.useState(true);
  const [tplSign, setTplSign] = React.useState(true);
  const [tplDefault, setTplDefault] = React.useState(true);

  const saveTemplateMutation = useMutation({
    mutationFn: async () =>
      apiClient.post('/api/v1/examinations/document-templates/', {
        template_type: tplType,
        name: tplName.trim(),
        header_text: tplHeader.trim(),
        footer_text: tplFooter.trim(),
        instructions_text: tplInstructions.trim(),
        show_logo: tplLogo,
        show_photo: tplPhoto,
        show_instructions: tplShowInstr,
        show_signatures: tplSign,
        is_default: tplDefault,
      }),
    onSuccess: () => {
      showToast({ type: 'success', title: tr('Document template saved.', 'दस्तावेज़ टेम्पलेट सहेजा गया।') });
      qc.invalidateQueries({ queryKey: ['examinations', 'document-templates'] });
    },
    onError: (err: any) =>
      showToast({ type: 'error', title: err?.response?.data?.message || tr('Failed to save template.', 'टेम्पलेट सहेजने में विफल।') }),
  });

  const deleteTemplateMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/examinations/document-templates/${id}/`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['examinations', 'document-templates'] }),
  });

  if (mode === 'consolidated') {
    const previewRows = dynOutput?.results || activeRunResult || [];
    return (
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {/* Saved Consolidated Result Runs */}
          <VFCard className="p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-bold">{tr('Consolidated Result Processing', 'समेकित परिणाम प्रसंस्करण')}</h3>
              </div>
              {consolPreview && (
                <VFBadge variant="primary" className="text-[11px] rounded-[4px]">
                  {tr('Step 2: Review Before Saving', 'चरण 2: सहेजने से पहले समीक्षा')}
                </VFBadge>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <VFInput
                className="h-8"
                placeholder={tr('Run Code', 'रन कोड')}
                value={runCode}
                onChange={(e) => {
                  setRunCode(e.target.value);
                  clearConsolPreview();
                }}
              />
              <VFInput
                className="h-8"
                placeholder={tr('Run Name', 'रन नाम')}
                value={runName}
                onChange={(e) => {
                  setRunName(e.target.value);
                  clearConsolPreview();
                }}
              />
              <VFInput
                className="h-8"
                placeholder={tr('Class (opt)', 'कक्षा')}
                value={runClass}
                onChange={(e) => {
                  setRunClass(e.target.value);
                  clearConsolPreview();
                }}
              />
              <VFSelect
                size="sm"
                value={runTypeId}
                onChange={(e) => {
                  setRunTypeId(String(e.target.value));
                  clearConsolPreview();
                }}
                options={[{ label: tr('Result Type', 'परिणाम प्रकार'), value: '' }, ...(resultTypesQuery.data || []).map((r) => ({ label: r.name, value: r.id }))]}
              />
              <VFSelect
                size="sm"
                value={runFormulaId}
                onChange={(e) => {
                  setRunFormulaId(String(e.target.value));
                  clearConsolPreview();
                }}
                options={[{ label: tr('Formula *', 'सूत्र *'), value: '' }, ...(formulasQuery.data || []).map((f) => ({ label: f.name, value: f.id }))]}
              />
              {consolPreview ? (
                <div className="flex items-center gap-1.5">
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px]"
                    onClick={clearConsolPreview}
                  >
                    {tr('Change', 'बदलें')}
                  </VFButton>
                  <VFButton
                    size="sm"
                    className="h-8 rounded-[4px]"
                    disabled={createRunMutation.isPending}
                    onClick={() => createRunMutation.mutate(false)}
                  >
                    {tr('Confirm & Save', 'पुष्टि व सहेजें')}
                  </VFButton>
                </div>
              ) : (
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px]"
                  disabled={!runCode.trim() || !runName.trim() || !runFormulaId || createRunMutation.isPending}
                  onClick={() => createRunMutation.mutate(true)}
                >
                  {tr('Preview Run', 'रन पूर्वावलोकन')}
                </VFButton>
              )}
            </div>
            {consolPreview && (
              <div className="border border-border rounded-[4px] p-3 bg-muted/20 space-y-2 text-xs">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="font-bold">{tr('Check Answers: Consolidated Run Summary', 'उत्तर जाँचें: समेकित रन सारांश')}</span>
                  <VFBadge variant="outline" className="font-mono text-[11px] rounded-[2px]">
                    {consolPreview.code} — {consolPreview.name}
                  </VFBadge>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 border-t border-border/60 pt-2 text-[11px]">
                  <div>
                    <span className="text-muted-foreground block">{tr('Formula', 'सूत्र')}</span>
                    <span className="font-medium">{consolPreview.formula_name || '—'}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{tr('Students', 'छात्र')}</span>
                    <span className="font-mono font-bold">{consolPreview.summary_json?.total_students ?? 0}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{tr('Passed', 'उत्तीर्ण')}</span>
                    <span className="font-mono font-bold">{consolPreview.summary_json?.pass_count ?? 0}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">{tr('Average %', 'औसत %')}</span>
                    <span className="font-mono font-bold">{consolPreview.summary_json?.average_pct ?? 0}%</span>
                  </div>
                </div>
              </div>
            )}
            {runsQuery.isError && (
              <div role="alert" className="p-2.5 rounded-[4px] border border-border flex items-center justify-between gap-2 text-xs text-destructive">
                <span>{tr('Could not load consolidated runs.', 'समेकित रन लोड नहीं हो सके।')}</span>
                <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void runsQuery.refetch()}>
                  {tr('Retry', 'पुनः प्रयास')}
                </VFButton>
              </div>
            )}
            <VFDataTable<ConsolidatedRunRow>
              data={runsQuery.data || []}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'code', header: tr('Code', 'कोड'), cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
                { accessorKey: 'name', header: tr('Name', 'नाम'), cell: (r) => <span className="text-xs font-medium">{r.name}</span> },
                {
                  accessorKey: 'total_students',
                  header: tr('Students', 'छात्र'),
                  cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.summary_json?.total_students ?? 0}</span>,
                },
                {
                  accessorKey: 'average_pct',
                  header: tr('Avg %', 'औसत %'),
                  cell: (r) => <span className="font-mono text-xs font-bold">{r.summary_json?.average_pct ?? 0}%</span>,
                },
                {
                  accessorKey: 'actions',
                  header: '',
                  sortable: false,
                  cell: (r) => (
                    <div className="flex items-center gap-1">
                      <VFButton size="sm" variant="outline" className="h-7 px-2 text-xs rounded-[4px]" onClick={() => setActiveRunResult(r.results_json || [])}>
                        {tr('View', 'देखें')}
                      </VFButton>
                      <VFButton
                        size="sm"
                        variant={r.is_published ? 'primary' : 'outline'}
                        className="h-7 px-2 text-xs rounded-[4px]"
                        onClick={() => togglePublishMutation.mutate({ id: r.id, is_published: !r.is_published })}
                      >
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        {r.is_published ? tr('Published', 'प्रकाशित') : tr('Publish', 'प्रकाशित करें')}
                      </VFButton>
                    </div>
                  ),
                },
              ]}
            />
          </VFCard>

          {/* Dynamic Consolidation */}
          <VFCard className="p-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="text-sm font-bold">{tr('Dynamic Consolidation', 'डायनामिक समेकन')}</h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <VFSelect
                size="sm"
                value={dynMode}
                onChange={(e) => setDynMode(String(e.target.value) as 'weighted_avg' | 'best_of' | 'sum')}
                options={[
                  { label: tr('Weighted Avg (100%)', 'भारित औसत (100%)'), value: 'weighted_avg' },
                  { label: tr('Simple Sum', 'कुल योग'), value: 'sum' },
                  { label: tr('Best Of 1', 'सर्वश्रेष्ठ 1'), value: 'best_of' },
                ]}
              />
              <VFInput className="h-8" placeholder={tr('Class-Section (opt)', 'कक्षा-सेक्शन')} value={dynClass} onChange={(e) => setDynClass(e.target.value)} />
            </div>
            <div className="border border-border rounded-[4px] p-2.5 space-y-1.5 max-h-40 overflow-y-auto">
              {cycles.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate">{c.code} — {c.name}</span>
                  <VFInput
                    className="h-8 w-24"
                    type="number"
                    placeholder="%"
                    value={dynWeights[c.id] ?? ''}
                    onChange={(e) => setDynWeights((p) => ({ ...p, [c.id]: e.target.value }))}
                  />
                </div>
              ))}
            </div>
            <VFButton size="sm" className="h-8 rounded-[4px]" disabled={dynamicRunMutation.isPending} onClick={() => dynamicRunMutation.mutate()}>
              {tr('Compute Dynamic Preview', 'डायनामिक पूर्वावलोकन चलाएँ')}
            </VFButton>
          </VFCard>
        </div>

        {previewRows.length > 0 && (
          <VFCard className="p-2.5 space-y-2">
            <h3 className="text-sm font-bold">{tr('Consolidated Merit & Result Table', 'समेकित परिणाम तालिका')}</h3>
            <VFDataTable<any>
              data={previewRows}
              showSearch={false}
              showColumnToggle={false}
              columns={[
                { accessorKey: 'rank', header: tr('Rank', 'रैंक'), cell: (r) => <span className="font-mono text-xs font-bold">#{r.rank}</span> },
                { accessorKey: 'admission_number', header: tr('Adm No.', 'प्रवेश सं.'), cell: (r) => <span className="font-mono text-xs">{r.admission_number}</span> },
                { accessorKey: 'student_name', header: tr('Student', 'छात्र'), cell: (r) => <span className="text-xs font-medium">{r.student_name}</span> },
                { accessorKey: 'overall_pct', header: tr('Overall %', 'कुल %'), cell: (r) => <span className="font-mono text-xs font-bold">{r.overall_pct}%</span> },
                { accessorKey: 'grade', header: tr('Grade', 'ग्रेड'), cell: (r) => <VFBadge variant="outline" className="text-xs rounded-[2px]">{r.grade}</VFBadge> },
                { accessorKey: 'division', header: tr('Division', 'श्रेणी'), cell: (r) => <span className="text-xs">{r.division || '—'}</span> },
                {
                  accessorKey: 'status',
                  header: tr('Status', 'स्थिति'),
                  cell: (r) => <VFBadge variant={r.status === 'Pass' ? 'primary' : 'outline'} className="text-xs rounded-[2px]">{r.status}</VFBadge>,
                },
              ]}
            />
          </VFCard>
        )}
      </div>
    );
  }

  if (mode === 'admit-cards') {
    return (
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
        <VFCard className="p-2.5 space-y-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-bold">{tr('Admin Batch Admit Cards', 'बैच प्रवेश पत्र')}</h3>
            <div className="flex items-center gap-2 flex-wrap">
              <VFSelect
                size="sm"
                value={admitCycleId}
                onChange={(e) => setAdmitCycleId(String(e.target.value))}
                options={cycleOptions}
                wrapperClassName="w-48"
              />
              <VFInput
                placeholder={tr('Class-Section (opt)', 'कक्षा-सेक्शन')}
                value={admitClass}
                onChange={(e) => setAdmitClass(e.target.value)}
                className="h-8 w-44"
              />
              <VFButton size="sm" className="h-8 rounded-[4px]" disabled={!admitCycleId || generateAdmitMutation.isPending} onClick={() => generateAdmitMutation.mutate()}>
                {tr('Generate Batch', 'बैच जनरेट करें')}
              </VFButton>
              {admitBatch && admitBatch.cards.length > 0 && (
                <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => window.print()}>
                  {tr('Print Batch', 'प्रिंट करें')}
                </VFButton>
              )}
            </div>
          </div>

          {!admitBatch ? (
            <VFEmptyState
              compact
              icon={<Printer className="h-5 w-5" />}
              title={tr('Generate Batch Admit Cards', 'बैच प्रवेश पत्र जनरेट करें')}
              description={tr('Select an examination cycle and click Generate Batch.', 'परीक्षा चक्र चुनें और बैच जनरेट करें पर क्लिक करें।')}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {admitBatch.cards.map((card) => (
                <div key={card.student_id} className="border border-border rounded-[4px] p-3 space-y-2 bg-card">
                  <div className="border-b border-border pb-1.5 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold">{admitBatch.template?.header_text || 'Admit Card'}</p>
                      <p className="text-[11px] text-muted-foreground">{admitBatch.examination?.name}</p>
                    </div>
                    <VFBadge variant="outline" className="font-mono text-[11px] rounded-[2px]">
                      Roll: {card.roll_number || '—'}
                    </VFBadge>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-xs">
                    <span><strong>{tr('Name', 'नाम')}:</strong> {card.full_name}</span>
                    <span><strong>{tr('Adm No.', 'प्रवेश सं.')}:</strong> {card.admission_number}</span>
                    <span><strong>{tr('Class', 'कक्षा')}:</strong> {card.class_section_label}</span>
                    <span><strong>{tr('Guardian', 'अभिभावक')}:</strong> {card.primary_guardian_name || '—'}</span>
                  </div>
                  {card.date_sheet?.length > 0 && (
                    <div className="text-[11px] border-t border-border/60 pt-1.5 space-y-0.5">
                      {card.date_sheet.map((d: any, idx: number) => (
                        <div key={idx} className="flex justify-between font-mono">
                          <span>{d.subject_name}</span>
                          <span>{d.exam_date} ({d.start_time}-{d.end_time})</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {admitBatch.template?.show_instructions && admitBatch.template?.instructions_text && (
                    <p className="text-[10px] text-muted-foreground border-t border-border/60 pt-1">
                      {admitBatch.template.instructions_text}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </VFCard>
      </div>
    );
  }

  // ── 3. Editable Document Templates (Hall Ticket, Date Sheet, Consolidated Results) ──
  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        <VFCard className="p-2.5 space-y-2">
          <div className="flex items-center gap-2">
            <LayoutTemplate className="h-4 w-4 text-primary" />
            <h3 className="text-sm font-bold">{tr('Editable Exam Document Templates', 'संपादन योग्य परीक्षा टेम्पलेट')}</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <VFSelect
              size="sm"
              label={tr('Template Type', 'टेम्पलेट प्रकार')}
              value={tplType}
              onChange={(e) => setTplType(String(e.target.value) as DocumentTemplateRow['template_type'])}
              options={[
                { label: tr('Hall Ticket / Admit Card', 'हॉल टिकट / प्रवेश पत्र'), value: 'hall_ticket' },
                { label: tr('Exam Date Sheet', 'परीक्षा डेट शीट'), value: 'date_sheet' },
                { label: tr('Consolidated Results', 'समेकित परिणाम'), value: 'consolidated_results' },
              ]}
            />
            <VFInput className="h-8" label={tr('Template Name', 'टेम्पलेट नाम')} value={tplName} onChange={(e) => setTplName(e.target.value)} />
            <VFInput className="h-8" label={tr('Header Text', 'हेडर टेक्स्ट')} value={tplHeader} onChange={(e) => setTplHeader(e.target.value)} />
            <VFInput className="h-8" label={tr('Footer / Signatory', 'फ़ुटर / हस्ताक्षरकर्ता')} value={tplFooter} onChange={(e) => setTplFooter(e.target.value)} />
          </div>
          <VFTextarea
            label={tr('Instructions / Notes', 'निर्देश / नोट्स')}
            rows={3}
            value={tplInstructions}
            onChange={(e) => setTplInstructions(e.target.value)}
          />
          <div className="flex flex-wrap gap-4 text-xs">
            <VFCheckbox label={tr('Show Logo', 'लोगो')} checked={tplLogo} onChange={(e) => setTplLogo(e.target.checked)} />
            <VFCheckbox label={tr('Show Photo', 'फोटो')} checked={tplPhoto} onChange={(e) => setTplPhoto(e.target.checked)} />
            <VFCheckbox label={tr('Show Instructions', 'निर्देश')} checked={tplShowInstr} onChange={(e) => setTplShowInstr(e.target.checked)} />
            <VFCheckbox label={tr('Show Signatures', 'हस्ताक्षर')} checked={tplSign} onChange={(e) => setTplSign(e.target.checked)} />
            <VFCheckbox label={tr('Set Default', 'डिफ़ॉल्ट')} checked={tplDefault} onChange={(e) => setTplDefault(e.target.checked)} />
          </div>
          <VFButton
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<Save className="h-3.5 w-3.5" />}
            disabled={!tplName.trim() || saveTemplateMutation.isPending}
            onClick={() => saveTemplateMutation.mutate()}
          >
            {tr('Save Template', 'टेम्पलेट सहेजें')}
          </VFButton>

          {templatesQuery.isError && (
            <div role="alert" className="p-2.5 rounded-[4px] border border-border flex items-center justify-between gap-2 text-xs text-destructive">
              <span>{tr('Could not load document templates.', 'टेम्पलेट लोड नहीं हो सके।')}</span>
              <VFButton size="sm" variant="outline" className="h-8 rounded-[4px]" onClick={() => void templatesQuery.refetch()}>
                {tr('Retry', 'पुनः प्रयास')}
              </VFButton>
            </div>
          )}
          <VFDataTable<DocumentTemplateRow>
            data={templatesQuery.data || []}
            showSearch={false}
            showColumnToggle={false}
            columns={[
              { accessorKey: 'template_type', header: tr('Type', 'प्रकार'), cell: (r) => <VFBadge variant="outline" className="text-[11px] rounded-[2px]">{r.template_type}</VFBadge> },
              { accessorKey: 'name', header: tr('Name', 'नाम'), cell: (r) => <span className="text-xs font-medium">{r.name}</span> },
              { accessorKey: 'is_default', header: tr('Default', 'डिफ़ॉल्ट'), cell: (r) => <span className="text-xs">{r.is_default ? tr('Yes', 'हाँ') : '—'}</span> },
              {
                accessorKey: 'actions',
                header: '',
                sortable: false,
                cell: (r) => (
                  <VFButton size="sm" variant="ghost" className="h-7 px-2 text-destructive" onClick={() => deleteTemplateMutation.mutate(r.id)}>
                    <Trash2 className="h-3.5 w-3.5" />
                  </VFButton>
                ),
              },
            ]}
          />
        </VFCard>

        {/* Live Template Preview */}
        <VFCard className="p-2.5 space-y-2">
          <h3 className="text-sm font-bold">{tr('Live Template Preview', 'लाइव टेम्पलेट पूर्वावलोकन')}</h3>
          <div className="border border-border rounded-[4px] p-4 space-y-3 bg-white text-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              {tplLogo && <div className="h-10 w-10 rounded-[4px] bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-bold">LOGO</div>}
              <div className="text-center flex-1">
                <p className="text-sm font-bold">{tplHeader || tr('School / Academy Name', 'विद्यालय का नाम')}</p>
                <p className="text-xs text-slate-500 uppercase tracking-wide">{tplType.replace('_', ' ')}</p>
              </div>
              {tplPhoto && <div className="h-10 w-10 rounded-[4px] bg-slate-100 border border-slate-200 flex items-center justify-center text-[10px] font-bold">PHOTO</div>}
            </div>
            <div className="text-xs space-y-1">
              <p><strong>{tr('Template', 'टेम्पलेट')}:</strong> {tplName}</p>
              <p className="text-slate-500">{tr('Sample dynamic table rows will render here during print/export.', 'प्रिंट/निर्यात के समय डेटा तालिका यहाँ दिखाई देगी।')}</p>
            </div>
            {tplShowInstr && tplInstructions && (
              <div className="text-[11px] bg-slate-50 border border-slate-200 rounded-[4px] p-2">
                <strong>{tr('Instructions', 'निर्देश')}:</strong> {tplInstructions}
              </div>
            )}
            {tplSign && (
              <div className="flex justify-between pt-4 text-[11px] text-slate-600 border-t border-slate-200">
                <span>{tr('Class Teacher', 'कक्षा शिक्षक')}</span>
                <span>{tplFooter || 'Controller of Examinations'}</span>
              </div>
            )}
          </div>
        </VFCard>
      </div>
    </div>
  );
}
