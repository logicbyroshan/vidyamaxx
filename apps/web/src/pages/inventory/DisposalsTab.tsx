import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDatePicker,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFPageContainer,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { ArchiveX, IndianRupee, PackageMinus, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  DisposalMethod,
  InventoryDisposalsResponse,
  extractApiError,
  formatInr,
  localIsoDate,
} from './types';

type TargetMode = 'asset' | 'stock';
type TargetFilter = 'all' | 'asset' | 'stock';

export function DisposalsTab({ scope, canCreate }: { scope: string; canCreate: boolean }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const locale = hi ? 'hi-IN' : 'en-IN';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [confirmDisposeOpen, setConfirmDisposeOpen] = useState(false);

  const [targetMode, setTargetMode] = useState<TargetMode>('asset');
  const [assetId, setAssetId] = useState('');
  const [stockItemId, setStockItemId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [disposalMethod, setDisposalMethod] = useState<DisposalMethod>('scrap');
  const [disposalDate, setDisposalDate] = useState(() => localIsoDate(0));
  const [salvageValue, setSalvageValue] = useState('0.00');
  const [referenceCode, setReferenceCode] = useState('');
  const [approvedBy, setApprovedBy] = useState('');
  const [reason, setReason] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [targetFilter, setTargetFilter] = useState<TargetFilter>('all');

  const disposalsKey = ['inventory-disposals', scope];

  const disposalsQuery = useQuery({
    queryKey: disposalsKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<InventoryDisposalsResponse>('/api/v1/purchasing/disposals/', { signal }))
        .data,
  });

  const invalidateRelated = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: disposalsKey }),
      queryClient.invalidateQueries({ queryKey: ['purchasing', scope] }),
      queryClient.invalidateQueries({ queryKey: ['inventory-issues', scope] }),
      queryClient.invalidateQueries({ queryKey: ['inventory-maintenance', scope] }),
    ]);
  };

  const disposeMutation = useMutation({
    mutationFn: async () => {
      if (!canCreate) return;
      const payload: Record<string, unknown> = {
        disposal_method: disposalMethod,
        disposal_date: disposalDate,
        salvage_value_inr: salvageValue || '0.00',
        reference_code: referenceCode.trim(),
        approved_by_name: approvedBy.trim(),
        reason: reason.trim(),
        quantity: targetMode === 'asset' ? 1 : Number(quantity),
      };
      if (targetMode === 'asset') {
        payload.asset = assetId;
      } else {
        payload.stock_item = stockItemId;
      }
      await apiClient.post('/api/v1/purchasing/disposals/', payload);
    },
    onSuccess: async () => {
      setAssetId('');
      setStockItemId('');
      setQuantity('1');
      setSalvageValue('0.00');
      setReferenceCode('');
      setApprovedBy('');
      setReason('');
      setFormError(null);
      setConfirmDisposeOpen(false);
      setIsCreateOpen(false);
      await invalidateRelated();
    },
    onError: () => {
      setConfirmDisposeOpen(false);
    },
  });

  const assets = disposalsQuery.data?.assets ?? [];
  const stock = disposalsQuery.data?.stock ?? [];
  const allRecords = disposalsQuery.data?.results ?? [];
  const summary = disposalsQuery.data?.summary;
  const selectedAsset = assets.find((a) => a.id === assetId);
  const selectedStock = stock.find((s) => s.id === stockItemId);

  const q = search.trim().toLowerCase();
  const visibleRecords = allRecords.filter((rec) => {
    if (targetFilter !== 'all' && rec.target_type !== targetFilter) return false;
    if (!q) return true;
    return [
      rec.reference_code,
      rec.asset_tag,
      rec.asset_name,
      rec.sku_code,
      rec.stock_item_name,
      rec.approved_by_name,
      rec.reason,
      rec.disposal_method,
    ].some((v) =>
      String(v ?? '')
        .toLowerCase()
        .includes(q),
    );
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (targetMode === 'asset' && !assetId) {
      setFormError(t('Select a fixed asset to retire.', 'सेवानिवृत्त करने हेतु स्थायी संपत्ति चुनें।'));
      return;
    }
    if (targetMode === 'stock') {
      const qty = Number(quantity);
      if (!selectedStock) {
        setFormError(t('Select a stock item to write off.', 'राइट-ऑफ़ हेतु स्टॉक सामग्री चुनें।'));
        return;
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > selectedStock.quantity_on_hand) {
        setFormError(
          t(
            `Write-off quantity must be between 1 and ${selectedStock.quantity_on_hand}.`,
            `मात्रा 1 से ${selectedStock.quantity_on_hand} के बीच होनी चाहिए।`,
          ),
        );
        return;
      }
    }
    if (!referenceCode.trim() || !approvedBy.trim() || !reason.trim()) {
      setFormError(
        t(
          'Reference code, approver name, and reason are required.',
          'संदर्भ कोड, अनुमोदक का नाम और कारण आवश्यक है।',
        ),
      );
      return;
    }
    setConfirmDisposeOpen(true);
  };

  const methodBadge = (method: DisposalMethod) => {
    const labels: Record<DisposalMethod, [string, string, 'danger' | 'warning' | 'info' | 'success' | 'default']> = {
      auction: ['Auction', 'नीलामी', 'info'],
      scrap: ['Scrap', 'स्क्रैप', 'danger'],
      donation: ['Donation', 'दान', 'success'],
      write_off: ['Write-Off', 'राइट-ऑफ़', 'warning'],
      recycle: ['Recycle', 'रीसाइकल', 'default'],
    };
    const [en, h, variant] = labels[method];
    return <VFBadge variant={variant}>{hi ? h : en}</VFBadge>;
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
            aria-label={t('Search disposals', 'निपटान खोजें')}
            placeholder={t('Search reference, asset, SKU, approver, or reason', 'संदर्भ, संपत्ति, SKU या कारण खोजें')}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'asset', 'stock'] as TargetFilter[]).map((ft) => (
              <VFButton
                key={ft}
                size="sm"
                className="h-8 rounded-[4px]"
                variant={targetFilter === ft ? 'primary' : 'outline'}
                onClick={() => setTargetFilter(ft)}
              >
                {ft === 'all'
                  ? t('All', 'सभी')
                  : ft === 'asset'
                    ? t('Fixed Assets', 'स्थायी संपत्तियाँ')
                    : t('Stock Write-Offs', 'स्टॉक राइट-ऑफ़')}
              </VFButton>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={disposalsQuery.isFetching}
            onClick={() => void disposalsQuery.refetch()}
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
                disposeMutation.reset();
                setIsCreateOpen(true);
              }}
            >
              {t('New Disposal / Write-Off', 'नया निपटान / राइट-ऑफ़')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <VFStatCard
            title={t('Total Disposals', 'कुल निपटान')}
            value={summary?.total_records ?? 0}
            accentColor="rose"
            isLoading={disposalsQuery.isLoading}
            icon={<Trash2 size={18} />}
          />
          <VFStatCard
            title={t('Assets Retired', 'सेवानिवृत्त संपत्तियाँ')}
            value={summary?.assets_retired ?? 0}
            accentColor="amber"
            isLoading={disposalsQuery.isLoading}
            icon={<ArchiveX size={18} />}
          />
          <VFStatCard
            title={t('Stock Written Off', 'स्टॉक राइट-ऑफ़ इकाइयाँ')}
            value={summary?.stock_units_written_off ?? 0}
            accentColor="primary"
            isLoading={disposalsQuery.isLoading}
            icon={<PackageMinus size={18} />}
          />
          <VFStatCard
            title={t('Salvage Recovered', 'प्राप्त अवशेष मूल्य')}
            value={formatInr(summary?.total_salvage_inr ?? '0.00', locale)}
            accentColor="emerald"
            isLoading={disposalsQuery.isLoading}
            icon={<IndianRupee size={18} />}
          />
        </div>

        <VFCard bodyClassName="p-0">
          {disposalsQuery.isError ? (
            <p role="alert" className="p-4 text-sm text-destructive">
              {t('Could not load disposal records.', 'निपटान खाता लोड नहीं हुआ।')}
            </p>
          ) : disposalsQuery.isLoading ? (
            <VFLoadingTable className="border-0 rounded-none" rows={5} cols={7} />
          ) : !visibleRecords.length ? (
            <div className="p-4">
              <VFEmptyState
                icon={<ArchiveX size={22} />}
                title={t('No disposal records yet', 'कोई निपटान अभिलेख नहीं')}
                description={t(
                  'Retired assets and stock write-offs for this branch will be tracked in this ledger.',
                  'इस शाखा के सेवानिवृत्त संसाधन और स्टॉक राइट-ऑफ़ यहाँ दर्ज होंगे।',
                )}
              />
            </div>
          ) : (
            <VFTable containerClassName="border-0 rounded-none">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{t('Reference', 'संदर्भ')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Item / Asset', 'सामग्री / संपत्ति')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Qty', 'मात्रा')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Method', 'विधि')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Salvage (₹)', 'अवशेष (₹)')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Approved By', 'अनुमोदक')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Reason', 'कारण')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleRecords.map((rec) => (
                  <VFTableRow key={rec.id}>
                    <VFTableCell>
                      <div className="font-bold font-mono text-foreground">{rec.reference_code}</div>
                      <div className="text-xs text-muted-foreground">{rec.disposal_date}</div>
                    </VFTableCell>
                    <VFTableCell>
                      {rec.target_type === 'asset' ? (
                        <>
                          <div className="font-semibold text-foreground">{rec.asset_name}</div>
                          <div className="text-xs text-muted-foreground">
                            {t('Asset', 'संपत्ति')}: {rec.asset_tag}
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="font-semibold text-foreground">{rec.stock_item_name}</div>
                          <div className="text-xs text-muted-foreground">
                            {t('Stock', 'स्टॉक')}: {rec.sku_code}
                          </div>
                        </>
                      )}
                    </VFTableCell>
                    <VFTableCell className="font-semibold">
                      {rec.quantity} {rec.unit_label || (rec.target_type === 'asset' ? t('Asset', 'संपत्ति') : '')}
                    </VFTableCell>
                    <VFTableCell>{methodBadge(rec.disposal_method)}</VFTableCell>
                    <VFTableCell className="font-semibold">{formatInr(rec.salvage_value_inr, locale)}</VFTableCell>
                    <VFTableCell>{rec.approved_by_name}</VFTableCell>
                    <VFTableCell maxWidth={240}>
                      <div className="truncate text-xs text-muted-foreground" title={rec.reason}>
                        {rec.reason}
                      </div>
                    </VFTableCell>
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
          if (!disposeMutation.isPending) setIsCreateOpen(false);
        }}
        title={t('New Disposal / Write-Off', 'निपटान या राइट-ऑफ़ दर्ज करें')}
        description={t(
          'Retire fixed assets or write off damaged/expired consumable stock with approval tracking.',
          'अनुमोदन संदर्भ के साथ स्थायी संपत्तियों को सेवानिवृत्त करें या क्षतिग्रस्त स्टॉक राइट-ऑफ़ करें।',
        )}
        className="max-w-lg"
        bodyClassName="p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={disposeMutation.isPending}
              onClick={() => setIsCreateOpen(false)}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="disposal-create-form"
              variant="danger"
              size="sm"
              disabled={!canCreate || disposeMutation.isPending}
              isLoading={disposeMutation.isPending}
              leftIcon={<Trash2 size={14} />}
            >
              {targetMode === 'asset'
                ? t('Retire Asset', 'संपत्ति सेवानिवृत्त करें')
                : t('Write Off Stock', 'स्टॉक राइट-ऑफ़ करें')}
            </VFButton>
          </div>
        }
      >
        <form id="disposal-create-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('Disposal target', 'निपटान लक्ष्य')}>
            <VFButton
              type="button"
              size="sm"
              className="h-8 rounded-[4px]"
              variant={targetMode === 'asset' ? 'primary' : 'outline'}
              disabled={disposeMutation.isPending}
              onClick={() => {
                setTargetMode('asset');
                setDisposalMethod('scrap');
                setFormError(null);
                disposeMutation.reset();
              }}
            >
              {t('Retire Fixed Asset', 'स्थायी संपत्ति सेवानिवृत्त')}
            </VFButton>
            <VFButton
              type="button"
              size="sm"
              className="h-8 rounded-[4px]"
              variant={targetMode === 'stock' ? 'primary' : 'outline'}
              disabled={disposeMutation.isPending}
              onClick={() => {
                setTargetMode('stock');
                setDisposalMethod('write_off');
                setFormError(null);
                disposeMutation.reset();
              }}
            >
              {t('Write Off Stock', 'स्टॉक राइट-ऑफ़')}
            </VFButton>
          </div>

          <fieldset disabled={!canCreate || disposeMutation.isPending} className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {targetMode === 'asset' ? (
              <div className="sm:col-span-2">
                <VFSelect
                  label={t('Fixed Asset', 'स्थायी संपत्ति')}
                  required
                  placeholder={t('Select asset to retire', 'संपत्ति चुनें')}
                  value={assetId}
                  onChange={(e) => setAssetId(String(e.target.value))}
                  options={assets.map((a) => ({
                    value: a.id,
                    label: `${a.asset_tag} · ${a.asset_name} (${a.condition_status})`,
                    disabled: a.condition_status === 'Retired',
                  }))}
                />
              </div>
            ) : (
              <>
                <div className="sm:col-span-2">
                  <VFSelect
                    label={t('Consumable Stock Item', 'उपभोज्य स्टॉक सामग्री')}
                    required
                    placeholder={t('Select stock item', 'सामग्री चुनें')}
                    value={stockItemId}
                    onChange={(e) => setStockItemId(String(e.target.value))}
                    options={stock.map((s) => ({
                      value: s.id,
                      label: `${s.sku_code} · ${s.item_name} (${s.quantity_on_hand} ${s.unit_label})`,
                      disabled: s.quantity_on_hand <= 0,
                    }))}
                  />
                </div>
                <VFInput
                  label={`${t('Quantity', 'मात्रा')}${selectedStock ? ` (max ${selectedStock.quantity_on_hand})` : ''}`}
                  type="number"
                  min={1}
                  max={selectedStock ? Math.max(selectedStock.quantity_on_hand, 1) : 1000000}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </>
            )}

            <VFSelect
              label={t('Disposal Method', 'निपटान विधि')}
              value={disposalMethod}
              onChange={(e) => setDisposalMethod(String(e.target.value) as DisposalMethod)}
              options={[
                { value: 'scrap', label: t('Scrap', 'स्क्रैप') },
                { value: 'auction', label: t('Auction', 'नीलामी') },
                { value: 'donation', label: t('Donation', 'दान') },
                { value: 'write_off', label: t('Write-Off', 'राइट-ऑफ़') },
                { value: 'recycle', label: t('Recycle', 'रीसाइकल') },
              ]}
            />

            <VFInput
              label={t('Reference Code', 'संदर्भ कोड')}
              required
              pattern="[A-Za-z0-9_\-\/]+"
              maxLength={50}
              value={referenceCode}
              onChange={(e) => setReferenceCode(e.target.value)}
              placeholder="DISP-2026-01"
            />

            <VFDatePicker
              label={t('Disposal Date', 'निपटान तिथि')}
              value={disposalDate}
              onChange={(e) => setDisposalDate(e.target.value)}
            />

            <VFInput
              label={t('Salvage Value (₹)', 'अवशेष मूल्य (₹)')}
              type="number"
              step="0.01"
              min="0"
              value={salvageValue}
              onChange={(e) => setSalvageValue(e.target.value)}
            />

            <VFInput
              label={t('Approved By', 'अनुमोदक')}
              required
              maxLength={150}
              value={approvedBy}
              onChange={(e) => setApprovedBy(e.target.value)}
              placeholder={t('e.g. Principal / Asset Committee', 'जैसे प्रधानाचार्य / समिति')}
            />

            <div className="sm:col-span-2">
              <VFInput
                label={t('Reason', 'कारण')}
                required
                maxLength={255}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t('e.g. Beyond economical repair / Expired reagent', 'जैसे मरम्मत योग्य नहीं / अवधि समाप्त')}
              />
            </div>
          </fieldset>

          {(formError || disposeMutation.isError) && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {formError ||
                extractApiError(
                  disposeMutation.error,
                  t('Unable to record disposal. Check reference code and stock/asset status.', 'निपटान दर्ज नहीं हो सका।'),
                )}
            </p>
          )}
        </form>
      </VFDrawer>

      <VFConfirmDialog
        isOpen={confirmDisposeOpen}
        onClose={() => {
          if (!disposeMutation.isPending) setConfirmDisposeOpen(false);
        }}
        title={
          targetMode === 'asset'
            ? t('Retire Fixed Asset?', 'स्थायी संपत्ति सेवानिवृत्त करें?')
            : t('Write Off Consumable Stock?', 'स्टॉक राइट-ऑफ़ की पुष्टि करें?')
        }
        description={
          targetMode === 'asset'
            ? `${selectedAsset?.asset_tag ?? ''} · ${selectedAsset?.asset_name ?? ''} (${referenceCode.trim()})`
            : `${selectedStock?.sku_code ?? ''} · ${selectedStock?.item_name ?? ''} · -${quantity} ${selectedStock?.unit_label ?? ''} (${referenceCode.trim()})`
        }
        confirmLabel={
          targetMode === 'asset'
            ? t('Retire Asset', 'संपत्ति सेवानिवृत्त करें')
            : t('Write Off Stock', 'स्टॉक राइट-ऑफ़ करें')
        }
        cancelLabel={t('Back', 'वापस')}
        variant="danger"
        isLoading={disposeMutation.isPending}
        onConfirm={() => {
          disposeMutation.mutate();
        }}
      />
    </VFPageContainer>
  );
}
