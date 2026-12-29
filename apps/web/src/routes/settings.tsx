import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFButton,
  VFCard,
  VFBadge,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFInput,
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
  Building,
  Plus,
  Building2,
  Trash2,
  Edit2,
  MapPin,
  Shield,
  Terminal,
  CreditCard,
  Upload,
  Download,
  FileSpreadsheet,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { apiClient, getAuthToken } from '@vidyafloww/api';
import { showErrorModal, showRejectionModal } from '../lib/actionModal';
import { showToast } from '../layouts/ToastContainer';
import { FinanceSetupMastersPanel } from '../components/finance/FinanceSetupMastersPanel';

export const Route = createFileRoute('/settings')({
  component: SchoolAdministrationPage,
});

interface CampusRecord {
  id?: string;
  code: string;
  name: string;
  city: string;
  board: string;
  session: string;
  students: number;
  principal: string;
  status: 'Active Primary' | 'Active Branch';
  coverUrl: string;
  logoUrl?: string;
}

const INITIAL_CAMPUSES: CampusRecord[] = [];

function SchoolAdministrationPage() {
  const {
    schoolProfile,
    addNotification,
    language,
  } = useGlobalStore();
  const { t, lang } = useTranslation();
  const isHindi = lang === 'hi' || language === 'hi';

  React.useEffect(() => {
    document.title = t('nav.settings') + ' – AdarshFlow';
  }, [t]);

  const [settingsTab, setSettingsTab] = React.useState<'campuses' | 'finance-masters' | 'imports'>('campuses');

  // Bulk import state
  const [importEntity, setImportEntity] = React.useState<'students' | 'employees' | 'books'>('students');
  const [importMode, setImportMode] = React.useState<'atomic' | 'per_row'>('atomic');
  const [importUpdateExisting, setImportUpdateExisting] = React.useState(false);
  const [importInputMode, setImportInputMode] = React.useState<'upload' | 'paste'>('upload');
  const [importFile, setImportFile] = React.useState<File | null>(null);
  const [importCsvText, setImportCsvText] = React.useState('');
  const [importRunning, setImportRunning] = React.useState(false);
  const [importPreview, setImportPreview] = React.useState<{
    dry_run: boolean;
    total_rows: number;
    valid_count: number;
    created_count: number;
    updated_count: number;
    duplicate_count: number;
    error_count: number;
    rows: Array<{ row_number: number; status: string; errors: string[]; data: Record<string, unknown> }>;
  } | null>(null);

  const handleDownloadImportTemplate = async () => {
    try {
      const res = await apiClient.get(`/api/v1/schools/imports/${importEntity}/template/`, {
        params: { export: 'csv' },
        responseType: 'blob',
      });
      const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${importEntity}-import-template.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast({
        type: 'error',
        title: isHindi ? 'टेम्पलेट डाउनलोड विफल' : 'Template download failed',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  };

  const handleRunEntityImport = async (dryRun: boolean) => {
    const fileToSend =
      importInputMode === 'paste'
        ? importCsvText.trim()
          ? new File([importCsvText], `${importEntity}-pasted.csv`, { type: 'text/csv' })
          : null
        : importFile;

    if (!fileToSend) {
      showToast({
        type: 'warning',
        title:
          importInputMode === 'paste'
            ? isHindi
              ? 'CSV डेटा पेस्ट करें'
              : 'Paste CSV content first'
            : isHindi
              ? 'CSV फ़ाइल चुनें'
              : 'Select a CSV file first',
      });
      return;
    }
    setImportRunning(true);
    try {
      const formData = new FormData();
      formData.append('file', fileToSend);
      formData.append('dry_run', dryRun ? 'true' : 'false');
      formData.append('mode', importMode);
      formData.append('update_existing', importUpdateExisting ? 'true' : 'false');
      const res = await apiClient.post(`/api/v1/schools/imports/${importEntity}/`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setImportPreview(res.data);
      if (!dryRun) {
        showToast({
          type: 'success',
          title: isHindi
            ? `${res.data?.created_count ?? 0} नए, ${res.data?.updated_count ?? 0} अपडेट किए गए`
            : `Imported: ${res.data?.created_count ?? 0} created, ${res.data?.updated_count ?? 0} updated`,
        });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: isHindi ? 'आयात विफल' : 'Import failed',
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setImportRunning(false);
    }
  };

  // Campus master data state
  const [campuses, setCampuses] = React.useState<CampusRecord[]>(INITIAL_CAMPUSES);
  const [pendingDeleteCampusCode, setPendingDeleteCampusCode] = React.useState<string | null>(null);
  const [isDeletingCampus, setIsDeletingCampus] = React.useState(false);
  const [brokenCoverIds, setBrokenCoverIds] = React.useState<Record<string, boolean>>({});
  const [isAddCampusModalOpen, setIsAddCampusModalOpen] = React.useState(false);
  const [editingCampus, setEditingCampus] = React.useState<CampusRecord | null>(null);
  const [newCampus, setNewCampus] = React.useState<Partial<CampusRecord>>({
    code: `CMP-0${campuses.length + 1}`,
    name: '',
    city: '',
    board: 'CBSE Affiliation',
    session: '2026-2027',
    students: 250,
    principal: '',
    status: 'Active Branch',
    coverUrl: 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?w=800&auto=format&fit=crop&q=80',
  });

  // Load live campus branches from Django backend
  const loadBranches = React.useCallback(async () => {
    if (!getAuthToken()) return;
    try {
      const res = await apiClient.get('/schools/branches/');
      const rows = res.data?.results ?? [];
      const mapped: CampusRecord[] = rows.map((b: Record<string, unknown>) => ({
        id: String(b.id),
        code: String(b.code || ''),
        name: String(b.name || ''),
        city: String(b.city || ''),
        board: String(b.board || 'CBSE Affiliation'),
        session: String(b.session_label || '2026-2027'),
        students: 0,
        principal: String(b.principal_name || ''),
        status: b.is_primary ? 'Active Primary' : 'Active Branch',
        coverUrl: String(b.cover_url || 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?w=800&auto=format&fit=crop&q=80'),
        logoUrl: b.logo_url ? String(b.logo_url) : undefined,
      }));
      setCampuses(mapped);
    } catch (err) {
      showToast({
        type: 'error',
        title: isHindi ? 'कैंपस शाखाएँ लोड नहीं हुईं' : 'Failed to Load Branches',
        description: err instanceof Error ? err.message : undefined,
      });
    }
  }, [isHindi]);

  React.useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const handleAddCampus = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!newCampus.name?.trim() || !newCampus.city?.trim()) {
      addNotification({
        title: isHindi ? 'आवश्यक फ़ील्ड खाली हैं' : 'Required Fields Missing',
        description: isHindi ? 'कृपया ब्रांच का नाम और शहर दर्ज करें।' : 'Please enter both Campus Name and City / Location.',
        type: 'warning',
      });
      return;
    }

    try {
      if (editingCampus?.id) {
        await apiClient.patch(`/schools/branches/${editingCampus.id}/`, {
          code: newCampus.code?.trim() || editingCampus.code,
          name: newCampus.name.trim(),
          city: newCampus.city.trim(),
          board: newCampus.board,
          principal_name: newCampus.principal,
          cover_url: newCampus.coverUrl,
        });
        addNotification({
          title: isHindi ? 'ब्रांच अपडेट हुई' : 'Branch Updated',
          description: `Saved changes for "${newCampus.name}".`,
          type: 'success',
        });
      } else {
        await apiClient.post('/schools/branches/', {
          code: newCampus.code || `CMP-0${campuses.length + 1}`,
          name: newCampus.name,
          city: newCampus.city,
          board: newCampus.board || 'CBSE Affiliation',
          session_label: newCampus.session || '2026-2027',
          principal_name: newCampus.principal || 'Branch Principal',
          cover_url: newCampus.coverUrl || '',
        });
        addNotification({
          title: isHindi ? 'न्यू ब्रांच ऐड हुई' : 'Branch Added',
          description: `Campus branch "${newCampus.name}" created in database.`,
          type: 'success',
        });
      }
      await loadBranches();
    } catch (err) {
      addNotification({
        title: 'Branch Operation Failed',
        description: err instanceof Error ? err.message : 'Could not persist branch.',
        type: 'error',
      });
      return;
    }

    setIsAddCampusModalOpen(false);
    setEditingCampus(null);
    setNewCampus({
      code: `CMP-0${campuses.length + 2}`,
      name: '',
      city: '',
      board: 'CBSE Affiliation',
      session: '2026-2027',
      students: 0,
      principal: '',
      status: 'Active Branch',
      coverUrl: 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?w=800&auto=format&fit=crop&q=80',
    });
  };

  const handleDeleteCampus = async (code: string) => {
    const target = campuses.find((c) => c.code === code);
    if (!target?.id) return;
    setIsDeletingCampus(true);
    try {
      await apiClient.delete(`/schools/branches/${target.id}/`);
      setCampuses((prev) => prev.filter((c) => c.id !== target.id));
      setPendingDeleteCampusCode(null);
      showRejectionModal({
        title: isHindi ? 'ब्रांच हटा दी गई' : 'Branch Removed',
        description: isHindi ? 'चयनित कैंपस ब्रांच सफलतापूर्वक हटा दी गई।' : 'The campus branch has been removed from this school.',
        details: [
          { label: isHindi ? 'ब्रांच कोड' : 'Branch Code', value: code, mono: true },
          { label: isHindi ? 'नाम' : 'Name', value: target.name },
        ],
      });
    } catch (err) {
      setPendingDeleteCampusCode(null);
      showErrorModal({
        title: isHindi ? 'ब्रांच हटाना अस्वीकृत' : 'Cannot Remove Branch',
        description: err instanceof Error ? err.message : 'Delete failed.',
      });
    } finally {
      setIsDeletingCampus(false);
    }
  };

  return (
    <VFPageContainer>
      {/* Role-Based Access Control (RBAC) & Governance Toolbar */}
      <VFPageToolbar>
        <div className="flex items-center gap-2 flex-wrap">
          <VFTabs
            variant="pills"
            activeTabId={settingsTab}
            onTabChange={(id) => setSettingsTab(id as 'campuses' | 'finance-masters' | 'imports')}
            items={[
              {
                id: 'campuses',
                label: isHindi ? 'स्कूल व कैंपस' : 'School & Campuses',
                icon: <Building2 className="h-3.5 w-3.5" />,
              },
              {
                id: 'finance-masters',
                label: isHindi ? 'फाइनेंस मास्टर्स व रसीद' : 'Finance Masters & Receipt',
                icon: <CreditCard className="h-3.5 w-3.5" />,
              },
              {
                id: 'imports',
                label: isHindi ? 'बल्क डेटा इम्पोर्ट' : 'Bulk Data Imports',
                icon: <FileSpreadsheet className="h-3.5 w-3.5" />,
              },
            ]}
          />
          <VFBadge size="md" variant="outline" className="rounded-[4px] font-mono">
            {isHindi ? '4 टियर · 8 भूमिकाएँ' : '4 Tiers · 8 Roles'}
          </VFBadge>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <Link to="/audit">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs font-bold rounded-[4px]"
              leftIcon={<Terminal className="h-3.5 w-3.5 text-emerald-700" />}
            >
              {isHindi ? 'लाइव ऑडिट लॉग्स ↗' : 'Audit Logs ↗'}
            </VFButton>
          </Link>
          <Link to="/security">
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 px-3 text-xs font-bold rounded-[4px]"
              leftIcon={<Shield className="h-3.5 w-3.5 text-rose-700" />}
            >
              {isHindi ? 'सिक्योरिटी & रोल्स ↗' : 'Security & Roles ↗'}
            </VFButton>
          </Link>
        </div>
      </VFPageToolbar>

      {settingsTab === 'finance-masters' ? (
        <FinanceSetupMastersPanel />
      ) : settingsTab === 'imports' ? (
        <VFCard
          title={isHindi ? 'वैलिडेटेड बल्क डेटा इम्पोर्ट' : 'Validated Bulk Data Imports'}
          description={
            isHindi
              ? 'छात्र, कर्मचारी और पुस्तकालय पुस्तकों का CSV अपलोड या पेस्ट करें, ड्राई-रन सत्यापन तालिका देखें, और फिर पुष्टि करें।'
              : 'Upload or paste CSV for Students, Employees, or Library Books, review the dry-run validation table, and confirm to import.'
          }
          actions={
            <VFButton
              size="sm"
              variant="outline"
              className="h-8 rounded-[4px]"
              leftIcon={<Download className="h-3.5 w-3.5" />}
              onClick={() => void handleDownloadImportTemplate()}
            >
              {isHindi ? 'सैंपल CSV डाउनलोड' : 'Download Sample CSV'}
            </VFButton>
          }
          bodyClassName="p-3 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <VFSelect
              label={isHindi ? 'डेटा प्रकार' : 'Import Entity'}
              value={importEntity}
              onChange={(val) => {
                setImportEntity(String(val) as 'students' | 'employees' | 'books');
                setImportPreview(null);
              }}
              options={[
                { value: 'students', label: isHindi ? 'छात्र (Students)' : 'Students' },
                { value: 'employees', label: isHindi ? 'कर्मचारी (Employees)' : 'Employees' },
                { value: 'books', label: isHindi ? 'पुस्तकें (Library Books)' : 'Library Books' },
              ]}
              className="h-8 rounded-[4px]"
            />
            <VFSelect
              label={isHindi ? 'कमिट मोड' : 'Commit Mode'}
              value={importMode}
              onChange={(val) => {
                setImportMode(String(val) as 'atomic' | 'per_row');
                setImportPreview(null);
              }}
              options={[
                { value: 'atomic', label: isHindi ? 'Atomic (त्रुटि पर रोलबैक)' : 'Atomic (All or Nothing)' },
                { value: 'per_row', label: isHindi ? 'Per-Row (मान्य पंक्तियाँ सेव)' : 'Per-Row (Skip Invalid)' },
              ]}
              className="h-8 rounded-[4px]"
            />
            <div className="flex flex-col justify-end">
              <div className="h-8 px-2.5 rounded-[4px] border border-border bg-slate-50 flex items-center">
                <VFCheckbox
                  label={isHindi ? 'मौजूदा पुस्तकें अपडेट करें' : 'Update Existing (Books)'}
                  checked={importUpdateExisting}
                  onChange={(e) => {
                    setImportUpdateExisting(e.target.checked);
                    setImportPreview(null);
                  }}
                />
              </div>
            </div>
          </div>

          {!importPreview ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex rounded-[4px] border border-border bg-slate-50 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setImportInputMode('upload');
                      setImportPreview(null);
                    }}
                    className={`px-3 py-1 text-xs font-semibold rounded-[3px] transition-colors ${
                      importInputMode === 'upload' ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground'
                    }`}
                  >
                    {isHindi ? 'CSV फ़ाइल अपलोड' : 'Upload CSV File'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setImportInputMode('paste');
                      setImportPreview(null);
                    }}
                    className={`px-3 py-1 text-xs font-semibold rounded-[3px] transition-colors ${
                      importInputMode === 'paste' ? 'bg-white text-foreground shadow-xs' : 'text-muted-foreground'
                    }`}
                  >
                    {isHindi ? 'CSV डेटा पेस्ट करें' : 'Paste CSV Data'}
                  </button>
                </div>
                <VFBadge variant="outline" className="rounded-[4px] font-mono text-[11px]">
                  {isHindi ? 'चरण 1 / 2 · CSV चुनें व जांचें' : 'Step 1 of 2 · Provide & Validate CSV'}
                </VFBadge>
              </div>

              {importInputMode === 'upload' ? (
                <div className="flex items-center justify-between gap-3 flex-wrap p-3 rounded-[4px] border border-dashed border-border bg-slate-50">
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => {
                      setImportFile(e.target.files?.[0] || null);
                      setImportPreview(null);
                    }}
                    className="text-xs file:mr-3 file:py-1 file:px-3 file:rounded-[4px] file:border file:border-border file:bg-white file:text-xs file:font-semibold"
                  />
                  <VFButton
                    size="sm"
                    className="h-8 rounded-[4px]"
                    disabled={!importFile}
                    isLoading={importRunning}
                    onClick={() => void handleRunEntityImport(true)}
                  >
                    {isHindi ? 'सत्यापित करें व प्रीव्यू देखें' : 'Validate & Preview (Dry-Run)'}
                  </VFButton>
                </div>
              ) : (
                <div className="space-y-2 p-3 rounded-[4px] border border-dashed border-border bg-slate-50">
                  <VFTextarea
                    label={isHindi ? 'CSV हेडर और पंक्तियाँ पेस्ट करें' : 'Paste CSV Headers & Rows'}
                    value={importCsvText}
                    onChange={(e) => {
                      setImportCsvText(e.target.value);
                      setImportPreview(null);
                    }}
                    rows={5}
                    placeholder={
                      importEntity === 'students'
                        ? 'admission_number,full_name,grade_name,section_name,gender\nADM-901,Aarav Sharma,Class 6,A,male'
                        : importEntity === 'employees'
                          ? 'employee_code,full_name,department,designation,email\nEMP-901,Neha Verma,Mathematics,TGT,neha@example.test'
                          : 'isbn,title,author,total_copies,available_copies\n9780143451234,Wings of Fire,A.P.J. Abdul Kalam,5,5'
                    }
                    className="font-mono text-xs bg-white rounded-[4px]"
                  />
                  <div className="flex justify-end">
                    <VFButton
                      size="sm"
                      className="h-8 rounded-[4px]"
                      disabled={!importCsvText.trim()}
                      isLoading={importRunning}
                      onClick={() => void handleRunEntityImport(true)}
                    >
                      {isHindi ? 'सत्यापित करें व प्रीव्यू देखें' : 'Validate & Preview (Dry-Run)'}
                    </VFButton>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-[4px] border border-border bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <div className="font-bold text-sm text-foreground">
                      {importPreview.dry_run
                        ? isHindi
                          ? 'आयात करने से पहले सत्यापन परिणाम जांचें'
                          : 'Check your answers before importing'
                        : isHindi
                          ? 'बल्क इम्पोर्ट पूर्ण'
                          : 'Bulk Import Complete'}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {importPreview.dry_run
                        ? isHindi
                          ? 'मान्य पंक्तियाँ बनाम पंक्ति-स्तरीय त्रुटियाँ नीचे देखें, फिर पुष्टि करें।'
                          : 'Review valid rows vs row-level errors below before committing.'
                        : isHindi
                          ? 'चयनित रिकॉर्ड डेटाबेस में सहेजे गए।'
                          : 'Validated records have been committed to the database.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <VFBadge variant={importPreview.dry_run ? 'info' : 'success'} className="rounded-[4px]">
                      {importPreview.dry_run
                        ? isHindi
                          ? 'चरण 2 / 2 · ड्राई-रन सत्यापन'
                          : 'Step 2 of 2 · Dry-Run Check Answers'
                        : isHindi
                          ? 'इम्पोर्ट पूर्ण'
                          : 'Committed'}
                    </VFBadge>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground">
                      {isHindi ? 'कुल पंक्तियाँ' : 'Total Rows'}
                    </div>
                    <div className="font-bold tabular-nums">{importPreview.total_rows}</div>
                  </div>
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-emerald-700">
                      {isHindi ? 'मान्य' : 'Valid'}
                    </div>
                    <div className="font-bold tabular-nums text-emerald-700">{importPreview.valid_count}</div>
                  </div>
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-amber-700">
                      {isHindi ? 'डुप्लिकेट' : 'Duplicates'}
                    </div>
                    <div className="font-bold tabular-nums text-amber-700">{importPreview.duplicate_count}</div>
                  </div>
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-rose-700">
                      {isHindi ? 'त्रुटियाँ' : 'Errors'}
                    </div>
                    <div className="font-bold tabular-nums text-rose-700">{importPreview.error_count}</div>
                  </div>
                  <div className="rounded-[4px] border border-border bg-white p-2">
                    <div className="text-[10px] uppercase font-bold text-muted-foreground">
                      {isHindi ? 'कमिट मोड' : 'Mode'}
                    </div>
                    <div className="font-bold capitalize">{importMode.replace('_', '-')}</div>
                  </div>
                </div>

                {importPreview.dry_run && importMode === 'atomic' && importPreview.error_count > 0 && (
                  <div className="rounded-[4px] border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                    {isHindi
                      ? 'Atomic मोड में त्रुटियाँ होने पर कमिट नहीं किया जा सकता। CSV सुधारें या Per-Row मोड चुनें।'
                      : 'Atomic mode requires 0 errors before committing. Fix the CSV rows or switch Commit Mode to Per-Row.'}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <VFButton
                    size="sm"
                    variant="outline"
                    className="h-8 rounded-[4px]"
                    disabled={importRunning}
                    onClick={() => setImportPreview(null)}
                  >
                    {importPreview.dry_run
                      ? isHindi
                        ? 'CSV बदलें / संपादित करें'
                        : 'Edit / Change CSV'
                      : isHindi
                        ? 'अन्य फ़ाइल इम्पोर्ट करें'
                        : 'Import Another Batch'}
                  </VFButton>
                  {importPreview.dry_run && (
                    <VFButton
                      size="sm"
                      className="h-8 rounded-[4px]"
                      leftIcon={<Upload className="h-3.5 w-3.5" />}
                      disabled={
                        importPreview.valid_count === 0 ||
                        (importMode === 'atomic' && importPreview.error_count > 0)
                      }
                      isLoading={importRunning}
                      onClick={() => void handleRunEntityImport(false)}
                    >
                      {isHindi ? 'पुष्टि करें और इम्पोर्ट करें' : 'Confirm & Import'}
                    </VFButton>
                  )}
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto rounded-[4px] border border-border bg-white">
                <VFTable>
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell className="w-16">{isHindi ? 'पंक्ति #' : 'Row #'}</VFTableHeaderCell>
                      <VFTableHeaderCell>{isHindi ? 'रिकॉर्ड विवरण' : 'Record Data'}</VFTableHeaderCell>
                      <VFTableHeaderCell className="w-28">{isHindi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                      <VFTableHeaderCell>{isHindi ? 'सत्यापन / त्रुटियाँ' : 'Validation / Row Errors'}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {importPreview.rows.map((r) => (
                      <VFTableRow key={r.row_number}>
                        <VFTableCell className="font-mono text-xs font-semibold">#{r.row_number}</VFTableCell>
                        <VFTableCell className="font-mono text-[11px]">
                          {Object.entries(r.data || {})
                            .slice(0, 3)
                            .map(([k, v]) => `${k}: ${String(v ?? '')}`)
                            .join(' · ') || '—'}
                        </VFTableCell>
                        <VFTableCell>
                          <VFBadge
                            variant={r.status === 'error' || r.status === 'duplicate' ? 'warning' : 'success'}
                            className="rounded-[2px]"
                          >
                            {r.status}
                          </VFBadge>
                        </VFTableCell>
                        <VFTableCell className="text-xs">
                          {r.errors?.length > 0 ? (
                            <span className="text-rose-600">{r.errors.join('; ')}</span>
                          ) : (
                            <span className="text-emerald-700">{isHindi ? 'मान्य' : 'Valid'}</span>
                          )}
                        </VFTableCell>
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
              </div>
            </div>
          )}
        </VFCard>
      ) : (
        <>

      {/* 1. School Profile moved to dedicated /school-profile page */}
      <VFCard
        title={
          <div className="flex items-center gap-2 flex-wrap">
            <Building2 className="h-4 w-4 text-primary shrink-0" />
            <span>{isHindi ? 'स्कूल प्रोफाइल एवं बोर्ड कोड' : 'School Profile & Board Codes'}</span>
            <VFBadge size="md" variant="outline" className="rounded-[4px]">
              {schoolProfile.boardAffiliation || 'CBSE'}
            </VFBadge>
            {schoolProfile.udiseCode && (
              <VFBadge size="md" variant="success" className="rounded-[4px] tabular-nums">
                UDISE: {schoolProfile.udiseCode}
              </VFBadge>
            )}
          </div>
        }
        actions={
          <Link to="/school-profile">
            <VFButton
              type="button"
              size="sm"
              className="h-8 px-3 text-xs font-bold rounded-[4px]"
              leftIcon={<Edit2 className="h-3.5 w-3.5" />}
            >
              {isHindi ? 'प्रोफाइल खोलें ↗' : 'Manage Profile ↗'}
            </VFButton>
          </Link>
        }
        className="bg-slate-50 border-border/90"
        bodyClassName="p-2"
      >
        <div className="bg-white rounded-[4px] border border-border/70 p-2 flex items-center gap-2.5 text-xs">
          <div className="h-9 w-9 rounded-[4px] border border-border bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
            {schoolProfile.customLogoUrl ? (
              <img
                src={schoolProfile.customLogoUrl}
                alt={schoolProfile.name}
                className="h-full w-full object-contain"
              />
            ) : (
              <Building2 className="h-4 w-4 text-primary/70" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-bold text-foreground truncate">{schoolProfile.name}</div>
            <div className="text-[11px] text-muted-foreground tabular-nums truncate">
              {[
                schoolProfile.boardAffiliation || 'CBSE',
                schoolProfile.udiseCode ? `UDISE: ${schoolProfile.udiseCode}` : null,
                schoolProfile.affiliation ? `Aff: ${schoolProfile.affiliation}` : null,
                schoolProfile.boardSchoolCode ? `Code: ${schoolProfile.boardSchoolCode}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
        </div>
      </VFCard>

      {/* 2. Campus Branch Master Directory Card */}
      <VFCard
        title={
          <div className="flex items-center gap-2 flex-wrap">
            <Building className="h-4 w-4 text-blue-700 shrink-0" />
            <span>{isHindi ? 'कैंपस ब्रांचेस' : 'Campus Branches'}</span>
            <VFBadge size="md" variant="outline" className="font-mono font-bold bg-slate-100 text-foreground">
              {campuses.length} {isHindi ? 'लोकेशन्स' : 'Locations'}
            </VFBadge>
          </div>
        }
        description={
          isHindi
            ? 'कैंपस ब्रांचेस, लोकेशन, स्टूडेंट्स काउंट और ब्रांच हेड का मैनेजमेंट'
            : 'Manage campus locations, student enrollment, and branch heads'
        }
        actions={
          <VFButton
            size="sm"
            className="h-8 px-3 text-xs font-bold rounded-[4px]"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={() => {
              setEditingCampus(null);
              setNewCampus({
                code: `CMP-0${campuses.length + 1}`,
                name: '',
                city: '',
                board: 'CBSE Affiliation',
                session: '2026-2027',
                students: 250,
                principal: '',
                status: 'Active Branch',
                coverUrl: 'https://images.unsplash.com/photo-1541829070764-84a7d30dd3f3?w=800&auto=format&fit=crop&q=80',
              });
              setIsAddCampusModalOpen(true);
            }}
          >
            {isHindi ? 'न्यू कैंपस ब्रांच ऐड करें' : 'Add Campus Branch'}
          </VFButton>
        }
        className="bg-slate-50 border-border/90"
        bodyClassName="p-2"
      >
        {campuses.length === 0 ? (
          <div className="p-6 rounded-[4px] border border-dashed border-border bg-white text-center text-xs text-muted-foreground">
            {isHindi ? 'कोई कैंपस ब्रांच कॉन्फ़िगर नहीं है।' : 'No campus branches configured yet. Click "Add Campus Branch" to register one.'}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
          {campuses.map((branch) => (
            <div
              key={branch.code}
              className="rounded-[4px] bg-white border border-border/80 overflow-hidden flex flex-col justify-between hover:border-border transition-colors group shadow-xs"
            >
              {/* Branch Cover Header with Top Actions */}
              <div className="relative h-28 w-full bg-slate-100 overflow-hidden">
                {branch.coverUrl && !brokenCoverIds[branch.code] ? (
                  <img
                    src={branch.coverUrl}
                    alt={branch.name}
                    onError={() => setBrokenCoverIds((prev) => ({ ...prev, [branch.code]: true }))}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-400">
                    <Building2 className="h-8 w-8 opacity-60" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900/50 via-slate-900/10 to-transparent" />
                <div className="absolute top-2 left-2 flex items-center gap-1.5 flex-nowrap">
                  <span className="inline-flex items-center h-7 tabular-nums text-[11px] font-bold px-2 rounded-[4px] bg-white/95 text-slate-900 border border-border shadow-xs leading-none">
                    {branch.code}
                  </span>
                  <VFBadge
                    variant={branch.status === 'Active Primary' ? 'success' : 'outline'}
                    className="h-7 px-2 text-[11px] font-bold bg-white/95 shadow-xs leading-none"
                  >
                    {branch.status}
                  </VFBadge>
                </div>

                {/* Top Action Buttons (light crisp bordered theme controls) */}
                <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
                  <VFButton
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingCampus(branch);
                      setNewCampus(branch);
                      setIsAddCampusModalOpen(true);
                    }}
                    leftIcon={<Edit2 className="h-3 w-3 text-primary" />}
                    className="h-7 px-2 bg-white/95 hover:bg-white text-slate-900 border-border shadow-xs"
                    title={isHindi ? 'ब्रांच एडिट करें' : 'Edit Branch'}
                  >
                    {isHindi ? 'एडिट करें' : 'Edit'}
                  </VFButton>
                  {branch.status !== 'Active Primary' && (
                    <VFButton
                      type="button"
                      size="icon"
                      variant="outline"
                      onClick={() => setPendingDeleteCampusCode(branch.code)}
                      className="h-7 w-7 bg-white/95 hover:bg-rose-50 text-slate-700 hover:text-rose-700 hover:border-rose-300 border-border shadow-xs"
                      title={isHindi ? 'ब्रांच डिलीट करें' : 'Delete Branch'}
                      aria-label={isHindi ? 'ब्रांच डिलीट करें' : 'Delete Branch'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </VFButton>
                  )}
                </div>
              </div>

              {/* Branch Information */}
              <div className="p-2 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-bold text-foreground text-sm line-clamp-1">{branch.name}</h3>
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <MapPin className="h-3 w-3 text-primary shrink-0" /> {branch.city}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-200">
                  <div className="p-2 rounded-[3px] bg-slate-50 border border-slate-200">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                      {isHindi ? 'बोर्ड' : 'Board'}
                    </span>
                    <span className="font-bold text-foreground truncate block">{branch.board || 'CBSE'}</span>
                  </div>
                  <div className="p-2 rounded-[3px] bg-slate-50 border border-slate-200">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                      {isHindi ? 'प्रिंसिपल' : 'Principal'}
                    </span>
                    <span className="font-bold text-foreground truncate block">{branch.principal || '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </VFCard>



      {/* 4. Add / Edit Campus Modal */}
      <VFDrawer
        isOpen={isAddCampusModalOpen}
        onClose={() => setIsAddCampusModalOpen(false)}
        title={editingCampus ? 'Edit Campus Branch' : 'Add New Campus Branch'}
        description="Configure campus details, location, and branch leadership."
        className="max-w-md"
        bodyClassName="p-2 space-y-2"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              variant="outline"
              size="sm"
              className="rounded-[4px]"
              onClick={() => setIsAddCampusModalOpen(false)}
            >
              Cancel
            </VFButton>
            <VFButton
              size="sm"
              className="rounded-[4px]"
              onClick={() => handleAddCampus()}
            >
              {editingCampus ? 'Save Changes' : 'Register Branch'}
            </VFButton>
          </div>
        }
      >
        <form onSubmit={handleAddCampus} className="space-y-2 text-xs">
          <VFInput
            label="Campus / Branch Name *"
            value={newCampus.name || ''}
            onChange={(e) => setNewCampus({ ...newCampus, name: e.target.value })}
            placeholder="e.g. AdarshFlow International (East Wing)"
            className="rounded-[4px]"
            required
          />
          <div className="grid grid-cols-2 gap-2">
            <VFInput
              label="City / Location *"
              value={newCampus.city || ''}
              onChange={(e) => setNewCampus({ ...newCampus, city: e.target.value })}
              placeholder="e.g. Noida, UP"
              className="rounded-[4px]"
              required
            />
            <VFInput
              label="Branch Code"
              value={newCampus.code || ''}
              onChange={(e) => setNewCampus({ ...newCampus, code: e.target.value })}
              placeholder="CMP-04"
              className="rounded-[4px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <VFInput
              label="Principal In-Charge"
              value={newCampus.principal || ''}
              onChange={(e) => setNewCampus({ ...newCampus, principal: e.target.value })}
              placeholder="e.g. Mr. Anil Verma"
              className="rounded-[4px]"
            />
            <VFInput
              label="Total Enrolled Students"
              type="number"
              value={String(newCampus.students || '')}
              onChange={(e) => setNewCampus({ ...newCampus, students: Number(e.target.value) })}
              placeholder="350"
              className="rounded-[4px]"
            />
          </div>
          <VFInput
            label="Cover Photo URL"
            value={newCampus.coverUrl || ''}
            onChange={(e) => setNewCampus({ ...newCampus, coverUrl: e.target.value })}
            placeholder="https://images.unsplash.com/..."
            className="rounded-[4px]"
          />
        </form>
      </VFDrawer>

      <VFConfirmDialog
        variant="danger"
        isOpen={Boolean(pendingDeleteCampusCode)}
        onClose={() => {
          if (!isDeletingCampus) setPendingDeleteCampusCode(null);
        }}
        onConfirm={() => {
          if (pendingDeleteCampusCode) void handleDeleteCampus(pendingDeleteCampusCode);
        }}
        title={isHindi ? 'कैंपस ब्रांच हटाएं' : 'Remove Campus Branch'}
        description={(() => {
          const target = campuses.find((c) => c.code === pendingDeleteCampusCode);
          return target
            ? (isHindi
                ? `क्या आप वाकई "${target.name}" (${target.code}) को हटाना चाहते हैं?`
                : `Delete campus branch "${target.name}" (${target.code})?`)
            : (isHindi ? 'क्या आप इस कैंपस ब्रांच को हटाना चाहते हैं?' : 'Delete this campus branch?');
        })()}
        confirmLabel={isHindi ? 'हटाएं' : 'Delete'}
        cancelLabel={t('action.cancel')}
        isLoading={isDeletingCampus}
      />
        </>
      )}
    </VFPageContainer>
  );
}
