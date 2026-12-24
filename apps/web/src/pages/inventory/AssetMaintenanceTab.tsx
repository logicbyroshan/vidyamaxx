import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableHead,
  VFTableRow,
} from '@vidyafloww/ui';
import { CheckCircle2, IndianRupee, Plus, RefreshCw, Wrench } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  AssetMaintenanceItem,
  AssetMaintenanceResponse,
  FIELD_CLASS,
  MaintenanceStatus,
  MaintenanceType,
  extractApiError,
  formatInr,
  localIsoDate,
} from './types';

type MaintenanceFilter = 'all' | MaintenanceStatus;

export function AssetMaintenanceTab({ scope, canCreate, canEdit }: { scope: string; canCreate: boolean; canEdit: boolean }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const locale = hi ? 'hi-IN' : 'en-IN';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [assetId, setAssetId] = useState('');
  const [maintenanceType, setMaintenanceType] = useState<MaintenanceType>('corrective');
  const [vendor, setVendor] = useState('');
  const [reportedIssue, setReportedIssue] = useState('');
  const [costInr, setCostInr] = useState('0.00');
  const [scheduledDate, setScheduledDate] = useState(() => localIsoDate(0));
  const [initialStatus, setInitialStatus] = useState<MaintenanceStatus>('in_progress');
  const [formError, setFormError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<MaintenanceFilter>('all');

  // Completion drawer
  const [completingLog, setCompletingLog] = useState<AssetMaintenanceItem | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [finalCost, setFinalCost] = useState('');
  const [completeError, setCompleteError] = useState<string | null>(null);

  const maintenanceKey = ['inventory-maintenance', scope];

  const maintenanceQuery = useQuery({
    queryKey: maintenanceKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<AssetMaintenanceResponse>('/api/v1/purchasing/maintenance/', { signal }))
        .data,
  });

  const invalidateRelated = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: maintenanceKey }),
      queryClient.invalidateQueries({ queryKey: ['inventory-disposals', scope] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      if (!canCreate) return;
      await apiClient.post('/api/v1/purchasing/maintenance/', {
        asset: assetId,
        maintenance_type: maintenanceType,
        vendor_or_technician: vendor.trim(),
        reported_issue: reportedIssue.trim(),
        cost_inr: costInr || '0.00',
        scheduled_date: scheduledDate,
        status: initialStatus,
      });
    },
    onSuccess: async () => {
      setAssetId('');
      setMaintenanceType('corrective');
      setVendor('');
      setReportedIssue('');
      setCostInr('0.00');
      setScheduledDate(localIsoDate(0));
      setInitialStatus('in_progress');
      setFormError(null);
      setIsCreateOpen(false);
      await invalidateRelated();
    },
  });

  const completeMutation = useMutation({
    mutationFn: async (id: string) => {
      if (!canEdit) return;
      await apiClient.post(`/api/v1/purchasing/maintenance/${id}/complete/`, {
        resolution_notes: resolutionNotes.trim(),
        cost_inr: finalCost !== '' ? finalCost : undefined,
      });
    },
    onSuccess: async () => {
      setCompletingLog(null);
      setResolutionNotes('');
      setFinalCost('');
      setCompleteError(null);
      await invalidateRelated();
    },
  });

  const assets = maintenanceQuery.data?.assets ?? [];
  const allLogs = maintenanceQuery.data?.results ?? [];
  const summary = maintenanceQuery.data?.summary;

  const q = search.trim().toLowerCase();
  const visibleLogs = allLogs.filter((log) => {
    if (statusFilter !== 'all' && log.status !== statusFilter) return false;
    if (!q) return true;
    return [
      log.asset_tag,
      log.asset_name,
      log.location_room,
      log.vendor_or_technician,
      log.reported_issue,
      log.resolution_notes,
    ].some((v) =>
      String(v ?? '')
        .toLowerCase()
        .includes(q),
    );
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!assetId) {
      setFormError(t('Please select a fixed asset.', 'कृपया एक स्थायी संपत्ति चुनें।'));
      return;
    }
    if (!vendor.trim() || !reportedIssue.trim()) {
      setFormError(
        t(
          'Vendor/technician and reported issue are required.',
          'विक्रेता/तकनीशियन और समस्या विवरण आवश्यक है।',
        ),
      );
      return;
    }
    createMutation.mutate();
  };

  const conditionBadge = (condition: string) => {
    if (condition === 'Operational')
      return <VFBadge variant="success">{t('Operational', 'परिचालन में')}</VFBadge>;
    if (condition === 'Under Maintenance')
      return <VFBadge variant="warning">{t('Under Maintenance', 'रखरखाव में')}</VFBadge>;
    return <VFBadge variant="danger">{t('Retired', 'सेवानिवृत्त')}</VFBadge>;
  };

  const logStatusBadge = (status: MaintenanceStatus) => {
    if (status === 'completed') return <VFBadge variant="success">{t('Completed', 'पूर्ण')}</VFBadge>;
    if (status === 'scheduled') return <VFBadge variant="info">{t('Scheduled', 'निर्धारित')}</VFBadge>;
    return <VFBadge variant="warning">{t('In Progress', 'प्रगति पर')}</VFBadge>;
  };

  const typeLabel = (mt: MaintenanceType) => {
    const map: Record<MaintenanceType, [string, string]> = {
      preventive: ['Preventive', 'निवारक'],
      corrective: ['Corrective', 'सुधारात्मक'],
      calibration: ['Calibration', 'अंशांकन'],
      inspection: ['Inspection', 'निरीक्षण'],
    };
    return hi ? map[mt][1] : map[mt][0];
  };

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            className="sm:w-64 lg:w-72"
            value={search}
            onSearch={setSearch}
            aria-label={t('Search maintenance logs', 'रखरखाव अभिलेख खोजें')}
            placeholder={t('Search asset tag, name, vendor, or issue', 'संपत्ति टैग, नाम, विक्रेता या समस्या खोजें')}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'scheduled', 'in_progress', 'completed'] as MaintenanceFilter[]).map((st) => (
              <VFButton
                key={st}
                size="sm"
                className="h-8 rounded-[4px]"
                variant={statusFilter === st ? 'primary' : 'outline'}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'all'
                  ? t('All', 'सभी')
                  : st === 'scheduled'
                    ? t('Scheduled', 'निर्धारित')
                    : st === 'in_progress'
                      ? t('In Progress', 'प्रगति पर')
                      : t('Completed', 'पूर्ण')}
              </VFButton>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={maintenanceQuery.isFetching}
            onClick={() => void maintenanceQuery.refetch()}
            leftIcon={<RefreshCw size={14} />}
          >
            {t('Refresh', 'रीफ़्रेश करें')}
          </VFButton>
          {canCreate && (
            <VFButton
              variant="primary"
              size="sm"
              className="h-8 rounded-[4px] font-bold"
              leftIcon={<Plus size={14} />}
              onClick={() => {
                setFormError(null);
                createMutation.reset();
                setIsCreateOpen(true);
              }}
            >
              {t('Schedule Maintenance', 'रखरखाव दर्ज करें')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <VFStatCard
            title={t('Open Maintenance Jobs', 'सक्रिय रखरखाव कार्य')}
            value={summary?.open_count ?? 0}
            accentColor="amber"
            showTopBar
            isLoading={maintenanceQuery.isLoading}
            icon={<Wrench size={18} />}
          />
          <VFStatCard
            title={t('Completed Jobs', 'पूर्ण कार्य')}
            value={summary?.completed_count ?? 0}
            accentColor="emerald"
            showTopBar
            isLoading={maintenanceQuery.isLoading}
            icon={<CheckCircle2 size={18} />}
          />
          <VFStatCard
            title={t('Total Maintenance Cost', 'कुल रखरखाव लागत')}
            value={formatInr(summary?.total_cost_inr ?? '0.00', locale)}
            accentColor="indigo"
            showTopBar
            isLoading={maintenanceQuery.isLoading}
            icon={<IndianRupee size={18} />}
          />
        </div>

        <VFCard>
          {maintenanceQuery.isError ? (
            <p role="alert" className="p-3 text-sm text-destructive">
              {t('Could not load asset maintenance records.', 'रखरखाव अभिलेख लोड नहीं हुए।')}
            </p>
          ) : maintenanceQuery.isLoading ? (
            <VFLoadingTable rows={5} cols={7} />
          ) : !visibleLogs.length ? (
            <VFEmptyState
              icon={<Wrench size={22} />}
              title={t('No maintenance logs found', 'कोई रखरखाव अभिलेख नहीं')}
              description={t(
                'Schedule or log preventive and corrective work orders on fixed assets.',
                'स्थायी संपत्तियों के लिए रखरखाव कार्य आदेश दर्ज करें।',
              )}
            />
          ) : (
            <VFTable>
              <VFTableHead>
                <tr>
                  <th className="p-3">{t('Asset', 'संपत्ति')}</th>
                  <th className="p-3">{t('Asset Condition', 'संपत्ति स्थिति')}</th>
                  <th className="p-3">{t('Type & Vendor', 'प्रकार एवं विक्रेता')}</th>
                  <th className="p-3">{t('Issue / Resolution', 'समस्या / समाधान')}</th>
                  <th className="p-3">{t('Cost (₹)', 'लागत (₹)')}</th>
                  <th className="p-3">{t('Job Status', 'कार्य स्थिति')}</th>
                  <th className="p-3 text-right">{t('Action', 'कार्रवाई')}</th>
                </tr>
              </VFTableHead>
              <VFTableBody>
                {visibleLogs.map((log) => (
                  <VFTableRow key={log.id}>
                    <td className="p-3">
                      <div className="font-semibold text-foreground">{log.asset_name}</div>
                      <div className="text-xs text-muted-foreground">
                        {log.asset_tag} · {log.location_room}
                      </div>
                    </td>
                    <td className="p-3">{conditionBadge(log.asset_condition_status)}</td>
                    <td className="p-3">
                      <div className="font-medium">{typeLabel(log.maintenance_type)}</div>
                      <div className="text-xs text-muted-foreground">
                        {log.vendor_or_technician} · {log.scheduled_date}
                      </div>
                    </td>
                    <td className="p-3 max-w-[260px]">
                      <div className="truncate font-medium" title={log.reported_issue}>
                        {log.reported_issue}
                      </div>
                      {log.resolution_notes && (
                        <div
                          className="truncate text-xs text-muted-foreground"
                          title={log.resolution_notes}
                        >
                          {t('Resolution', 'समाधान')}: {log.resolution_notes}
                        </div>
                      )}
                    </td>
                    <td className="p-3 font-semibold">{formatInr(log.cost_inr, locale)}</td>
                    <td className="p-3">{logStatusBadge(log.status)}</td>
                    <td className="p-2 text-right">
                      {log.status !== 'completed' ? (
                        <VFButton
                          size="sm"
                          variant="outline"
                          leftIcon={<CheckCircle2 size={13} />}
                          onClick={() => {
                            completeMutation.reset();
                            setCompleteError(null);
                            setCompletingLog(log);
                            setResolutionNotes('');
                            setFinalCost(log.cost_inr);
                          }}
                        >
                          {t('Complete', 'पूर्ण करें')}
                        </VFButton>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          {log.completed_at ? log.completed_at.slice(0, 10) : '—'}
                        </span>
                      )}
                    </td>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      </div>

      <VFDrawer
        isOpen={isCreateOpen}
        onClose={() => {
          if (!createMutation.isPending) setIsCreateOpen(false);
        }}
        title={t('Schedule Maintenance', 'संपत्ति रखरखाव दर्ज करें')}
        description={t(
          'Track preventive and corrective maintenance on fixed assets.',
          'स्थायी संपत्तियों पर निवारक और सुधारात्मक रखरखाव दर्ज करें।',
        )}
        className="max-w-lg"
        bodyClassName="p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={createMutation.isPending}
              onClick={() => setIsCreateOpen(false)}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="maintenance-create-form"
              variant="primary"
              size="sm"
              disabled={!canCreate || createMutation.isPending || !assets.length}
              isLoading={createMutation.isPending}
              leftIcon={<Wrench size={14} />}
            >
              {t('Log Maintenance', 'रखरखाव दर्ज करें')}
            </VFButton>
          </div>
        }
      >
        {maintenanceQuery.isSuccess && !assets.length ? (
          <p className="text-sm text-muted-foreground">
            {t(
              'Add fixed assets in Operations for this branch first.',
              'पहले संचालन में इस शाखा के लिए स्थायी संपत्तियाँ जोड़ें।',
            )}
          </p>
        ) : (
          <form id="maintenance-create-form" onSubmit={handleCreateSubmit} className="space-y-4">
            <fieldset
              disabled={!canCreate || createMutation.isPending || !assets.length}
              className="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
            >
              <label className="grid gap-1 text-xs font-semibold sm:col-span-2">
                <span>{t('Fixed Asset *', 'स्थायी संपत्ति *')}</span>
                <select
                  className={FIELD_CLASS}
                  required
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                >
                  <option value="">{t('Select asset', 'संपत्ति चुनें')}</option>
                  {assets.map((a) => (
                    <option
                      key={a.id}
                      value={a.id}
                      disabled={a.condition_status === 'Retired'}
                    >
                      {a.asset_tag} · {a.asset_name} ({a.location_room}) — {a.condition_status}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                <span>{t('Maintenance Type', 'रखरखाव प्रकार')}</span>
                <select
                  className={FIELD_CLASS}
                  value={maintenanceType}
                  onChange={(e) => setMaintenanceType(e.target.value as MaintenanceType)}
                >
                  <option value="corrective">{t('Corrective', 'सुधारात्मक')}</option>
                  <option value="preventive">{t('Preventive', 'निवारक')}</option>
                  <option value="calibration">{t('Calibration', 'अंशांकन')}</option>
                  <option value="inspection">{t('Inspection', 'निरीक्षण')}</option>
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                <span>{t('Scheduled Date', 'निर्धारित तिथि')}</span>
                <input
                  type="date"
                  className={FIELD_CLASS}
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold sm:col-span-2">
                <span>{t('Vendor / Technician *', 'विक्रेता / तकनीशियन *')}</span>
                <input
                  className={FIELD_CLASS}
                  required
                  maxLength={150}
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder={t('e.g. Apex AV Services', 'जैसे एपेक्स एवी सर्विसेज')}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold sm:col-span-2">
                <span>{t('Reported Issue / Scope *', 'रिपोर्ट की गई समस्या *')}</span>
                <input
                  className={FIELD_CLASS}
                  required
                  maxLength={255}
                  value={reportedIssue}
                  onChange={(e) => setReportedIssue(e.target.value)}
                  placeholder={t('e.g. Projector lamp dimming and fan noise', 'जैसे प्रोजेक्टर लैंप मंद होना')}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                <span>{t('Est. Cost (₹)', 'अनुमानित लागत (₹)')}</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className={FIELD_CLASS}
                  value={costInr}
                  onChange={(e) => setCostInr(e.target.value)}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                <span>{t('Initial Status', 'प्रारंभिक स्थिति')}</span>
                <select
                  className={FIELD_CLASS}
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as MaintenanceStatus)}
                >
                  <option value="in_progress">{t('In Progress', 'प्रगति पर')}</option>
                  <option value="scheduled">{t('Scheduled', 'निर्धारित')}</option>
                </select>
              </label>
            </fieldset>

            {(formError || createMutation.isError) && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {formError ||
                  extractApiError(
                    createMutation.error,
                    t('Unable to log maintenance job.', 'रखरखाव कार्य दर्ज नहीं हो सका।'),
                  )}
              </p>
            )}
          </form>
        )}
      </VFDrawer>

      <VFDrawer
        isOpen={Boolean(completingLog)}
        onClose={() => {
          if (!completeMutation.isPending) {
            setCompletingLog(null);
            setCompleteError(null);
          }
        }}
        title={
          completingLog
            ? t(
                `Complete Maintenance — ${completingLog.asset_tag}`,
                `रखरखाव पूर्ण करें — ${completingLog.asset_tag}`,
              )
            : ''
        }
        description={
          completingLog
            ? `${completingLog.asset_name} · ${completingLog.reported_issue}`
            : undefined
        }
        className="max-w-md"
        bodyClassName="p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={completeMutation.isPending}
              onClick={() => {
                setCompletingLog(null);
                setCompleteError(null);
              }}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="maintenance-complete-form"
              variant="success"
              size="sm"
              disabled={!canEdit || completeMutation.isPending}
              isLoading={completeMutation.isPending}
            >
              {t('Complete', 'पूर्ण करें')}
            </VFButton>
          </div>
        }
      >
        {completingLog && (
          <form
            id="maintenance-complete-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setCompleteError(null);
              if (!resolutionNotes.trim()) {
                setCompleteError(
                  t('Resolution notes are required.', 'समाधान विवरण आवश्यक है।'),
                );
                return;
              }
              completeMutation.mutate(completingLog.id);
            }}
          >
            <fieldset disabled={!canEdit || completeMutation.isPending} className="grid grid-cols-1 gap-3.5">
              <label className="grid gap-1 text-xs font-semibold">
                <span>{t('Resolution Notes *', 'समाधान विवरण *')}</span>
                <input
                  className={FIELD_CLASS}
                  required
                  maxLength={255}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder={t('e.g. Replaced cooling fan and calibrated display', 'जैसे कूलिंग फैन बदला गया')}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                <span>{t('Final Cost (₹)', 'अंतिम लागत (₹)')}</span>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className={FIELD_CLASS}
                  value={finalCost}
                  onChange={(e) => setFinalCost(e.target.value)}
                />
              </label>
            </fieldset>
            {(completeError || completeMutation.isError) && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {completeError ||
                  extractApiError(
                    completeMutation.error,
                    t('Unable to complete maintenance.', 'रखरखाव पूर्ण नहीं हो सका।'),
                  )}
              </p>
            )}
          </form>
        )}
      </VFDrawer>
    </VFPageContainer>
  );
}
