import * as React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  VFPageContainer,
  VFPageToolbar,
  VFButton,
  VFCard,
  VFBadge,
  VFConfirmDialog,
  VFDrawer,
  VFInput,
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
  Lock,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { apiClient, getAuthToken } from '@vidyafloww/api';
import { showErrorModal, showRejectionModal } from '../lib/actionModal';
import { showToast } from '../layouts/ToastContainer';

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
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-rose-700 shrink-0" />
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

      {/* 1. School Profile moved to dedicated /school-profile page */}
      <VFCard
        title={
          <div className="flex items-center gap-2 flex-wrap">
            <Building2 className="h-4 w-4 text-primary shrink-0" />
            <span>{isHindi ? 'स्कूल प्रोफाइल एवं बोर्ड कोड' : 'School Profile & Board Codes'}</span>
            <VFBadge size="md" variant="outline" className="rounded-[4px] font-mono">
              {schoolProfile.boardAffiliation || 'CBSE'}
            </VFBadge>
            {schoolProfile.udiseCode && (
              <VFBadge size="md" variant="success" className="rounded-[4px] font-mono">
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
        <div className="bg-white rounded-[4px] border border-border/70 p-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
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
            <div className="min-w-0">
              <div className="font-bold text-foreground truncate">{schoolProfile.name}</div>
              <div className="text-[11px] text-muted-foreground font-mono">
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
          <span className="text-[11px] text-muted-foreground">
            {isHindi
              ? 'लोगो, बोर्ड (CBSE / MP बोर्ड), UDISE+ और स्कूल कोड के लिए समर्पित पृष्ठ।'
              : 'Dedicated page for school logo, CBSE / MP Board selection, UDISE+ & school codes.'}
          </span>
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
              <div className="relative h-44 w-full bg-slate-200 overflow-hidden">
                {branch.coverUrl && !brokenCoverIds[branch.code] ? (
                  <img
                    src={branch.coverUrl}
                    alt={branch.name}
                    onError={() => setBrokenCoverIds((prev) => ({ ...prev, [branch.code]: true }))}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 opacity-80"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-200 to-slate-300 text-slate-500">
                    <Building2 className="h-10 w-10 opacity-50" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
                <div className="absolute top-2 left-2 flex items-center gap-1.5 flex-nowrap">
                  <span className="inline-flex items-center h-7 font-mono text-[11px] font-bold px-2 rounded-[4px] bg-black/75 text-white border border-white/20 backdrop-blur-xs leading-none">
                    {branch.code}
                  </span>
                  <VFBadge
                    variant={branch.status === 'Active Primary' ? 'success' : 'outline'}
                    className="h-7 px-2 text-[11px] font-bold backdrop-blur-xs leading-none"
                  >
                    {branch.status}
                  </VFBadge>
                </div>

                {/* Top Action Buttons (Edit & Delete on top where image is) */}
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
                    leftIcon={<Edit2 className="h-3 w-3 text-orange-400" />}
                    className="h-7 px-2 bg-black/75 hover:bg-black/95 text-white border-white/20 backdrop-blur-xs"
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
                      className="h-7 w-7 bg-black/75 hover:bg-rose-600/90 text-white/80 hover:text-white border-white/20 backdrop-blur-xs"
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
                  <div className="p-2 rounded-[3px] bg-slate-100 border border-slate-200">
                    <span className="text-[10px] text-muted-foreground uppercase font-bold block">
                      {isHindi ? 'बोर्ड' : 'Board'}
                    </span>
                    <span className="font-mono font-extrabold text-foreground truncate block">{branch.board || 'CBSE'}</span>
                  </div>
                  <div className="p-2 rounded-[3px] bg-slate-100 border border-slate-200">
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
    </VFPageContainer>
  );
}
