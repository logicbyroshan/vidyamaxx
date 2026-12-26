import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient } from '@vidyafloww/api';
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
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import { AlertCircle, LayoutGrid, Plus, Table2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import {
  HostelAllocationsView,
  HostelOverviewView,
  HostelReportsView,
  HostelRoomsGridView,
  type HostelStudentOption,
  type HostelView,
} from '../components/hostel/HostelSubViews';

const BEDS_URL = '/api/v1/operations/hostel/beds/';
const EMPTY_BED = { block: '', room: '', label: '' };

type BedFields = typeof EMPTY_BED;
type Bed = BedFields & {
  id: string;
  occupant: { stay: string; name: string; admission_number: string; since: string } | null;
};

type BedAction =
  | { type: 'add'; fields: BedFields }
  | { type: 'assign'; id: string; admissionNumber: string }
  | { type: 'release'; id: string; stay: string };

async function saveBed(action: BedAction) {
  switch (action.type) {
    case 'add':
      await apiClient.post(BEDS_URL, action.fields);
      break;
    case 'assign':
      await apiClient.post(BEDS_URL + action.id + '/assign/', {
        admission_number: action.admissionNumber,
      });
      break;
    case 'release':
      await apiClient.post(BEDS_URL + action.id + '/release/', { stay: action.stay });
      break;
  }
}

export default function Hostel({
  activeView: controlledView,
  onNavigateView,
}: {
  activeView?: HostelView;
  onNavigateView?: (view: HostelView) => void;
} = {}) {
  const membership = useGlobalStore((state) => state.activeMembership);
  const branchId = useGlobalStore((state) => state.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branchId].join('/');
  return membership?.school_id ? (
    <HostelWorkspace key={scope} scope={scope} controlledView={controlledView} onNavigateView={onNavigateView} />
  ) : null;
}

function HostelWorkspace({
  scope,
  controlledView,
  onNavigateView,
}: {
  scope: string;
  controlledView?: HostelView;
  onNavigateView?: (view: HostelView) => void;
}) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const [localView, setLocalView] = useState<HostelView>('overview');
  const activeView: HostelView = controlledView ?? localView;
  const navigateHostelView = (view: HostelView) => {
    if (onNavigateView) onNavigateView(view);
    else setLocalView(view);
  };
  const canCreate = useGlobalStore((state) => state.hasDivisionAccess('hostel', 'create'));
  const canRelease = useGlobalStore((state) => state.hasDivisionAccess('hostel', 'edit'));
  const queryClient = useQueryClient();
  const queryKey = ['hostel-beds', scope];
  const [search, setSearch] = useState('');
  const [blockFilter, setBlockFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'occupied' | 'available'>('all');
  const [roomsMode, setRoomsMode] = useState<'grid' | 'table'>('grid');
  const [drawer, setDrawer] = useState<'add' | Bed | null>(null);
  const [fields, setFields] = useState(EMPTY_BED);
  const [admissionNumber, setAdmissionNumber] = useState('');
  const [checkout, setCheckout] = useState<Bed | null>(null);
  const bedsQuery = useQuery({
    queryKey,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Bed[] }>(BEDS_URL, { signal })).data.results,
  });

  const studentsQuery = useQuery({
    queryKey: ['hostel-student-options', scope],
    enabled: canCreate && activeView === 'rooms' && roomsMode === 'grid',
    gcTime: 60_000,
    queryFn: async ({ signal }) => {
      const resp = await apiClient.get<{ results?: HostelStudentOption[]; data?: HostelStudentOption[] }>(
        '/api/v1/students/',
        { signal }
      );
      return resp.data?.results ?? resp.data?.data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: saveBed,
    onSuccess: async (_, action) => {
      await queryClient.invalidateQueries({ queryKey });
      setDrawer(null);
      setCheckout(null);
      const messages = {
        add: t('Bed added.', 'बिस्तर जोड़ा गया।'),
        assign: t('Student checked in.', 'छात्र का प्रवेश दर्ज हुआ।'),
        release: t('Student checked out.', 'छात्र का प्रस्थान दर्ज हुआ।'),
      };
      toast.success(messages[action.type]);
    },
    onError: (error, action) => {
      const status = error instanceof ApiError ? error.status : undefined;
      const message =
        status === 403
          ? t('You do not have permission for this action.', 'आपको इस कार्रवाई की अनुमति नहीं है।')
          : status === 409
            ? action.type === 'add'
              ? t('This bed already exists.', 'यह बिस्तर पहले से दर्ज है।')
              : t(
                  'The bed or student already has an active assignment.',
                  'बिस्तर या छात्र का आवंटन पहले से सक्रिय है।',
                )
            : status === 404
              ? action.type === 'assign'
                ? t(
                    'Check the admission number and active branch.',
                    'प्रवेश संख्या और सक्रिय शाखा जाँचें।',
                  )
                : t(
                    'The assignment has changed. Check the updated register.',
                    'आवंटन बदल गया है। नया रजिस्टर देखें।',
                  )
              : t('Could not save the change. Try again.', 'बदलाव सेव नहीं हुआ। फिर कोशिश करें।');
      if (action.type === 'release' && status === 404) setCheckout(null);
      if (status === 404 || status === 409) void queryClient.invalidateQueries({ queryKey });
      toast.error(message);
    },
  });

  const beds = bedsQuery.data ?? [];
  const occupied = beds.filter((bed) => bed.occupant).length;
  const blocks = Array.from(new Set(beds.map((b) => b.block).filter(Boolean))).sort();
  const term = search.trim().toLowerCase();
  const visibleBeds = beds.filter((bed) => {
    if (blockFilter && bed.block !== blockFilter) return false;
    if (statusFilter === 'occupied' && !bed.occupant) return false;
    if (statusFilter === 'available' && bed.occupant) return false;
    if (!term) return true;
    return [bed.block, bed.room, bed.label, bed.occupant?.name, bed.occupant?.admission_number].some(
      (value) => value?.toLowerCase().includes(term),
    );
  });
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!drawer || !canCreate || save.isPending) return;
    if (drawer === 'add') {
      const trimmed = {
        block: fields.block.trim(),
        room: fields.room.trim(),
        label: fields.label.trim(),
      };
      if (!trimmed.block || !trimmed.room || !trimmed.label) {
        toast.error(
          t('Enter a block, room and bed label.', 'ब्लॉक, कमरा और बिस्तर का नाम दर्ज करें।'),
        );
        return;
      }
      save.mutate({ type: 'add', fields: trimmed });
      return;
    }
    const number = admissionNumber.trim();
    if (!number) {
      toast.error(t('Enter an admission number.', 'प्रवेश संख्या दर्ज करें।'));
      return;
    }
    save.mutate({ type: 'assign', id: drawer.id, admissionNumber: number });
  };

  const searchLabel = t('Search beds or students', 'बिस्तर या छात्र खोजें');
  const cancel = t('Cancel', 'रद्द करें');
  const drawerTitle =
    drawer === 'add' ? t('Add bed', 'बिस्तर जोड़ें') : t('Check in', 'प्रवेश दर्ज करें');

  return (
    <VFPageContainer className="overflow-hidden">
      {activeView === 'overview' && !bedsQuery.isError ? (
        <HostelOverviewView
          beds={beds}
          isLoading={bedsQuery.isPending}
          canCreate={canCreate}
          onNavigateView={navigateHostelView}
          onAddBed={() => {
            setFields(EMPTY_BED);
            setDrawer('add');
          }}
          onSelectBed={(bed) => {
            if (bed.occupant && canRelease) {
              setCheckout(bed);
            } else if (!bed.occupant && canCreate) {
              setAdmissionNumber('');
              setDrawer(bed);
            }
          }}
        />
      ) : activeView === 'allocations' && !bedsQuery.isError ? (
        <HostelAllocationsView
          beds={beds}
          canRelease={canRelease}
          onCheckout={(bed) => setCheckout(bed)}
        />
      ) : activeView === 'reports' && !bedsQuery.isError ? (
        <HostelReportsView beds={beds} />
      ) : (
        <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-border bg-muted/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <VFSearchBar
                value={search}
                onChange={setSearch}
                onSearch={setSearch}
                aria-label={searchLabel}
                placeholder={searchLabel}
                className="w-56 sm:w-64"
              />
              <div className="w-36">
                <VFSelect
                  size="sm"
                  value={blockFilter}
                  onChange={(e) => setBlockFilter(String(e.target.value))}
                  options={[
                    { value: '', label: t('All Blocks', 'सभी ब्लॉक') },
                    ...blocks.map((b) => ({ value: b, label: b })),
                  ]}
                />
              </div>
              <div className="w-32">
                <VFSelect
                  size="sm"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(String(e.target.value) as typeof statusFilter)}
                  options={[
                    { value: 'all', label: t('All Beds', 'सभी बिस्तर') },
                    { value: 'occupied', label: t('Occupied', 'भरे हुए') },
                    { value: 'available', label: t('Available', 'उपलब्ध') },
                  ]}
                />
              </div>
              {bedsQuery.isSuccess && (
                <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px] whitespace-nowrap">
                  {occupied}/{beds.length} {t('occupied', 'भरे')}
                </VFBadge>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex h-8 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                <button
                  type="button"
                  onClick={() => setRoomsMode('grid')}
                  className={cn(
                    'h-full px-2.5 inline-flex items-center gap-1 text-xs font-bold border-r border-border transition-colors cursor-pointer',
                    roomsMode === 'grid' ? 'bg-slate-900 text-white' : 'bg-white text-slate-800 hover:bg-muted'
                  )}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>{t('Grid', 'ग्रिड')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRoomsMode('table')}
                  className={cn(
                    'h-full px-2.5 inline-flex items-center gap-1 text-xs font-bold transition-colors cursor-pointer',
                    roomsMode === 'table' ? 'bg-slate-900 text-white' : 'bg-white text-slate-800 hover:bg-muted'
                  )}
                >
                  <Table2 className="h-3.5 w-3.5" />
                  <span>{t('Table', 'तालिका')}</span>
                </button>
              </div>
              {canCreate && bedsQuery.isSuccess && (
                <VFButton
                  size="sm"
                  className="h-8"
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                  disabled={save.isPending}
                  onClick={() => {
                    setFields(EMPTY_BED);
                    setDrawer('add');
                  }}
                >
                  {t('Add bed', 'बिस्तर जोड़ें')}
                </VFButton>
              )}
            </div>
          </div>

          {bedsQuery.isError ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                role="alert"
                icon={<AlertCircle className="h-5 w-5 text-destructive" />}
                title={t('Could not load the bed register.', 'बिस्तर रजिस्टर लोड नहीं हुआ।')}
                description={t(
                  'Check your connection or permissions and try again.',
                  'अपना कनेक्शन या अनुमतियाँ जाँचें और फिर कोशिश करें।',
                )}
                primaryAction={{
                  label: t('Retry', 'फिर कोशिश करें'),
                  onClick: () => void bedsQuery.refetch(),
                }}
              />
            </div>
          ) : bedsQuery.isPending ? (
            <div className="p-4">
              <VFLoadingTable rows={5} cols={4} />
            </div>
          ) : roomsMode === 'grid' ? (
            <HostelRoomsGridView
              beds={visibleBeds}
              allBeds={beds}
              studentOptions={studentsQuery.data ?? []}
              canCreate={canCreate}
              canRelease={canRelease}
              isSaving={save.isPending}
              searchTerm={search}
              onAssignBed={(bedId, admNo) =>
                save.mutate({ type: 'assign', id: bedId, admissionNumber: admNo })
              }
              onCheckOut={(bed) => setCheckout(bed)}
            />
          ) : visibleBeds.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                title={
                  search.trim()
                    ? t('No matching beds', 'कोई मिलता बिस्तर नहीं')
                    : t('No beds registered', 'कोई बिस्तर दर्ज नहीं है')
                }
                description={
                  search.trim()
                    ? t('Try a different search.', 'अलग खोज शब्द आज़माएँ।')
                    : t(
                        'Beds for the active branch will appear here.',
                        'सक्रिय शाखा के बिस्तर यहाँ दिखेंगे।',
                      )
                }
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{t('Block', 'ब्लॉक')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{t('Room', 'कमरा')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{t('Bed', 'बिस्तर')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{t('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{t('Student', 'छात्र')}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{t('Checked in', 'प्रवेश की तारीख')}</VFTableHeaderCell>
                  {(canCreate || canRelease) && (
                    <VFTableHeaderCell sticky align="right">{t('Action', 'कार्रवाई')}</VFTableHeaderCell>
                  )}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleBeds.map((bed) => (
                  <VFTableRow key={bed.id}>
                    <VFTableCell className="font-bold text-slate-950">{bed.block}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{bed.room}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs font-bold">{bed.label}</VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant={bed.occupant ? 'outline' : 'success'}>
                        {bed.occupant ? t('Occupied', 'भरा हुआ') : t('Available', 'उपलब्ध')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      {bed.occupant ? (
                        <div>
                          <div className="font-bold text-slate-950">{bed.occupant.name}</div>
                          <div className="text-[11px] font-mono text-slate-600">{bed.occupant.admission_number}</div>
                        </div>
                      ) : (
                        '—'
                      )}
                    </VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">
                      {bed.occupant
                        ? new Date(bed.occupant.since).toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN')
                        : '—'}
                    </VFTableCell>
                    {(canCreate || canRelease) && (
                      <VFTableCell align="right">
                        {(bed.occupant ? canRelease : canCreate) && (
                          <VFButton
                            size="sm"
                            variant="outline"
                            disabled={save.isPending}
                            onClick={() => {
                              if (bed.occupant) {
                                setCheckout(bed);
                              } else {
                                setAdmissionNumber('');
                                setDrawer(bed);
                              }
                            }}
                          >
                            {bed.occupant
                              ? t('Check out', 'प्रस्थान दर्ज करें')
                              : t('Check in', 'प्रवेश दर्ज करें')}
                          </VFButton>
                        )}
                      </VFTableCell>
                    )}
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      <VFDrawer
        isOpen={Boolean(drawer)}
        onClose={() => {
          if (!save.isPending) setDrawer(null);
        }}
        title={drawerTitle}
        description={
          drawer && drawer !== 'add'
            ? [drawer.block, drawer.room, drawer.label].join(' / ')
            : undefined
        }
        footerActions={
          <>
            <VFButton
              size="sm"
              variant="outline"
              disabled={save.isPending}
              onClick={() => setDrawer(null)}
            >
              {cancel}
            </VFButton>
            <VFButton
              size="sm"
              type="submit"
              form="hostel-bed-form"
              isLoading={save.isPending}
              disabled={!canCreate}
            >
              {drawerTitle}
            </VFButton>
          </>
        }
      >
        <form id="hostel-bed-form" className="space-y-3" onSubmit={submit}>
          {drawer === 'add' ? (
            <>
              <VFInput
                label={t('Block', 'ब्लॉक')}
                value={fields.block}
                maxLength={80}
                required
                onChange={(e) => setFields({ ...fields, block: e.target.value })}
              />
              <VFInput
                label={t('Room', 'कमरा')}
                value={fields.room}
                maxLength={30}
                required
                onChange={(e) => setFields({ ...fields, room: e.target.value })}
              />
              <VFInput
                label={t('Bed label', 'बिस्तर का नाम')}
                value={fields.label}
                maxLength={30}
                required
                onChange={(e) => setFields({ ...fields, label: e.target.value })}
              />
            </>
          ) : (
            <VFInput
              label={t('Admission number', 'प्रवेश संख्या')}
              value={admissionNumber}
              maxLength={50}
              required
              onChange={(e) => setAdmissionNumber(e.target.value)}
            />
          )}
        </form>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(checkout)}
        onClose={() => {
          if (!save.isPending) setCheckout(null);
        }}
        title={t('Confirm checkout', 'प्रस्थान की पुष्टि करें')}
        description={t(
          'This will end the current stay and make the bed available.',
          'इससे मौजूदा आवास समाप्त होगा और बिस्तर उपलब्ध हो जाएगा।',
        )}
        confirmLabel={t('Check out', 'प्रस्थान दर्ज करें')}
        cancelLabel={cancel}
        variant="warning"
        isLoading={save.isPending}
        onConfirm={() => {
          if (canRelease && !save.isPending && checkout?.occupant) {
            save.mutate({ type: 'release', id: checkout.id, stay: checkout.occupant.stay });
          }
        }}
      />
    </VFPageContainer>
  );
}
