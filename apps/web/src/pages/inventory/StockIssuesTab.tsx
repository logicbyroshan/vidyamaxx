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
import { ArrowDownLeft, ArrowUpRight, Boxes, PackageOpen, Plus, RefreshCw } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import {
  FIELD_CLASS,
  StockIssueStatus,
  StockIssuesResponse,
  extractApiError,
  localIsoDate,
} from './types';

type IssueFilter = 'all' | StockIssueStatus;

export function StockIssuesTab({ scope, canCreate, canEdit }: { scope: string; canCreate: boolean; canEdit: boolean }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, h: string) => (hi ? h : en);
  const queryClient = useQueryClient();

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [itemId, setItemId] = useState('');
  const [issuedTo, setIssuedTo] = useState('');
  const [purpose, setPurpose] = useState('');
  const [quantityIssued, setQuantityIssued] = useState('1');
  const [issuedOn, setIssuedOn] = useState(() => localIsoDate(0));
  const [validationError, setValidationError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<IssueFilter>('all');
  const [returnInputs, setReturnInputs] = useState<Record<string, string>>({});

  const issuesKey = ['inventory-issues', scope];

  const issuesQuery = useQuery({
    queryKey: issuesKey,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<StockIssuesResponse>('/api/v1/purchasing/issues/', { signal })).data,
  });

  const invalidateRelated = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: issuesKey }),
      queryClient.invalidateQueries({ queryKey: ['purchasing', scope] }),
      queryClient.invalidateQueries({ queryKey: ['inventory-disposals', scope] }),
    ]);
  };

  const issueMutation = useMutation({
    mutationFn: async () => {
      if (!canCreate) return;
      await apiClient.post('/api/v1/purchasing/issues/', {
        item: itemId,
        issued_to: issuedTo.trim(),
        purpose: purpose.trim(),
        quantity_issued: Number(quantityIssued),
        issued_on: issuedOn,
      });
    },
    onSuccess: async () => {
      setItemId('');
      setIssuedTo('');
      setPurpose('');
      setQuantityIssued('1');
      setIssuedOn(localIsoDate(0));
      setValidationError(null);
      setIsCreateOpen(false);
      await invalidateRelated();
    },
  });

  const returnMutation = useMutation({
    mutationFn: async ({ id, quantity }: { id: string; quantity: number }) => {
      if (!canEdit) return;
      await apiClient.post(`/api/v1/purchasing/issues/${id}/return/`, { quantity });
    },
    onSuccess: async (_, vars) => {
      setReturnInputs((prev) => {
        const next = { ...prev };
        delete next[vars.id];
        return next;
      });
      await invalidateRelated();
    },
  });

  const stock = issuesQuery.data?.stock ?? [];
  const allRows = issuesQuery.data?.results ?? [];
  const summary = issuesQuery.data?.summary;
  const selectedStock = stock.find((s) => s.id === itemId);

  const q = search.trim().toLowerCase();
  const visibleRows = allRows.filter((row) => {
    if (statusFilter !== 'all' && row.status !== statusFilter) return false;
    if (!q) return true;
    return [row.sku_code, row.item_name, row.issued_to, row.purpose, row.issued_on].some((v) =>
      String(v ?? '')
        .toLowerCase()
        .includes(q),
    );
  });

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const qty = Number(quantityIssued);
    if (!selectedStock) {
      setValidationError(t('Please select a stock item.', 'कृपया एक स्टॉक सामग्री चुनें।'));
      return;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      setValidationError(t('Enter a valid quantity of at least 1.', 'कम से कम 1 की वैध मात्रा दर्ज करें।'));
      return;
    }
    if (qty > selectedStock.quantity_on_hand) {
      setValidationError(
        t(
          `Quantity exceeds available stock (${selectedStock.quantity_on_hand} ${selectedStock.unit_label}).`,
          `मात्रा उपलब्ध स्टॉक (${selectedStock.quantity_on_hand} ${selectedStock.unit_label}) से अधिक है।`,
        ),
      );
      return;
    }
    if (!issuedTo.trim()) {
      setValidationError(
        t('Recipient department, lab, or staff name is required.', 'प्राप्तकर्ता विभाग, लैब या कर्मचारी का नाम आवश्यक है।'),
      );
      return;
    }
    issueMutation.mutate();
  };

  const statusBadge = (status: StockIssueStatus) => {
    if (status === 'returned') return <VFBadge variant="success">{t('Returned', 'वापस')}</VFBadge>;
    if (status === 'partially_returned')
      return <VFBadge variant="warning">{t('Partially Returned', 'आंशिक वापसी')}</VFBadge>;
    return <VFBadge variant="info">{t('Issued', 'जारी')}</VFBadge>;
  };

  const filterButtons: { id: IssueFilter; label: string }[] = [
    { id: 'all', label: t('All', 'सभी') },
    { id: 'issued', label: t('Issued', 'जारी') },
    { id: 'partially_returned', label: t('Partial', 'आंशिक') },
    { id: 'returned', label: t('Returned', 'वापस') },
  ];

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
            aria-label={t('Search stock issues', 'स्टॉक निर्गमन खोजें')}
            placeholder={t('Search SKU, item, department, or purpose', 'SKU, सामग्री, विभाग या उद्देश्य खोजें')}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {filterButtons.map((btn) => (
              <VFButton
                key={btn.id}
                size="sm"
                className="h-8 rounded-[4px]"
                variant={statusFilter === btn.id ? 'primary' : 'outline'}
                onClick={() => setStatusFilter(btn.id)}
              >
                {btn.label}
              </VFButton>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={issuesQuery.isFetching}
            onClick={() => void issuesQuery.refetch()}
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
                setValidationError(null);
                issueMutation.reset();
                setIsCreateOpen(true);
              }}
            >
              {t('Issue Stock', 'स्टॉक जारी करें')}
            </VFButton>
          )}
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <VFStatCard
            title={t('Active Issues', 'सक्रिय निर्गमन')}
            value={summary?.active_issues ?? 0}
            accentColor="blue"
            showTopBar
            isLoading={issuesQuery.isLoading}
            icon={<ArrowUpRight size={18} />}
          />
          <VFStatCard
            title={t('Total Units Issued', 'कुल जारी इकाइयाँ')}
            value={summary?.total_units_issued ?? 0}
            accentColor="primary"
            showTopBar
            isLoading={issuesQuery.isLoading}
            icon={<Boxes size={18} />}
          />
          <VFStatCard
            title={t('Outstanding Unreturned', 'शेष अवापस इकाइयाँ')}
            value={summary?.total_units_outstanding ?? 0}
            accentColor="amber"
            showTopBar
            isLoading={issuesQuery.isLoading}
            icon={<PackageOpen size={18} />}
          />
        </div>

        <VFCard>
          {returnMutation.isError && (
            <p role="alert" className="mb-3 text-xs font-medium text-destructive">
              {extractApiError(
                returnMutation.error,
                t('Unable to record stock return.', 'स्टॉक वापसी दर्ज नहीं हो सकी।'),
              )}
            </p>
          )}

          {issuesQuery.isError ? (
            <p role="alert" className="p-3 text-sm text-destructive">
              {t('Could not load stock issue records.', 'स्टॉक निर्गमन खाता लोड नहीं हुआ।')}
            </p>
          ) : issuesQuery.isLoading ? (
            <VFLoadingTable rows={5} cols={6} />
          ) : !visibleRows.length ? (
            <VFEmptyState
              icon={<PackageOpen size={22} />}
              title={t('No stock issues recorded', 'कोई स्टॉक निर्गमन दर्ज नहीं')}
              description={t(
                'Issued consumable stock records for this branch will appear here.',
                'इस शाखा के लिए जारी उपभोज्य सामग्री के अभिलेख यहाँ दिखाई देंगे।',
              )}
            />
          ) : (
            <VFTable>
              <VFTableHead>
                <tr>
                  <th className="p-3">{t('Item', 'सामग्री')}</th>
                  <th className="p-3">{t('Issued To', 'प्राप्तकर्ता')}</th>
                  <th className="p-3">{t('Issued On', 'तिथि')}</th>
                  <th className="p-3">{t('Issued / Returned', 'जारी / वापस')}</th>
                  <th className="p-3">{t('Status', 'स्थिति')}</th>
                  <th className="p-3 text-right">{t('Record Return', 'वापसी दर्ज करें')}</th>
                </tr>
              </VFTableHead>
              <VFTableBody>
                {visibleRows.map((row) => {
                  const inputVal = returnInputs[row.id] ?? String(row.quantity_remaining || 1);
                  const returningThis = returnMutation.isPending && returnMutation.variables?.id === row.id;
                  return (
                    <VFTableRow key={row.id}>
                      <td className="p-3">
                        <div className="font-semibold text-foreground">{row.item_name}</div>
                        <div className="text-xs text-muted-foreground">
                          {row.sku_code} · {t('On hand', 'उपलब्ध')}: {row.item_quantity_on_hand} {row.unit_label}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium">{row.issued_to}</div>
                        {row.purpose && <div className="text-xs text-muted-foreground">{row.purpose}</div>}
                      </td>
                      <td className="p-3 text-xs">{row.issued_on}</td>
                      <td className="p-3">
                        <span className="font-semibold">
                          {row.quantity_issued} / {row.quantity_returned} {row.unit_label}
                        </span>
                        {row.quantity_remaining > 0 && (
                          <div className="text-xs text-muted-foreground">
                            {t('Remaining', 'शेष')}: {row.quantity_remaining}
                          </div>
                        )}
                      </td>
                      <td className="p-3">{statusBadge(row.status)}</td>
                      <td className="p-2 text-right">
                        {row.quantity_remaining > 0 ? (
                          <form
                            className="inline-flex items-center gap-1.5"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const qty = Number(inputVal);
                              if (Number.isInteger(qty) && qty >= 1 && qty <= row.quantity_remaining) {
                                returnMutation.mutate({ id: row.id, quantity: qty });
                              }
                            }}
                          >
                            <input
                              type="number"
                              min={1}
                              max={row.quantity_remaining}
                              required
                              aria-label={t('Return quantity', 'वापसी मात्रा')}
                              className={`${FIELD_CLASS} w-20`}
                              value={inputVal}
                              onChange={(e) =>
                                setReturnInputs((prev) => ({ ...prev, [row.id]: e.target.value }))
                              }
                            />
                            <VFButton
                              type="submit"
                              size="sm"
                              variant="outline"
                              isLoading={returningThis}
                              disabled={!canEdit || returnMutation.isPending}
                              leftIcon={<ArrowDownLeft size={13} />}
                            >
                              {t('Return', 'वापस')}
                            </VFButton>
                          </form>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            {row.returned_at ? row.returned_at.slice(0, 10) : t('Closed', 'पूर्ण')}
                          </span>
                        )}
                      </td>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      </div>

      <VFDrawer
        isOpen={isCreateOpen}
        onClose={() => {
          if (!issueMutation.isPending) setIsCreateOpen(false);
        }}
        title={t('Issue Consumable Stock', 'उपभोज्य स्टॉक जारी करें')}
        description={t(
          'Issue consumable store items to departments or labs with live on-hand stock updates.',
          'विभागों या प्रयोगशालाओं को लाइव स्टॉक अपडेट के साथ उपभोज्य सामग्री जारी करें।',
        )}
        className="max-w-lg"
        bodyClassName="p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={issueMutation.isPending}
              onClick={() => setIsCreateOpen(false)}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="stock-issue-form"
              variant="primary"
              size="sm"
              disabled={!canCreate || issueMutation.isPending || !stock.length}
              isLoading={issueMutation.isPending}
              leftIcon={<ArrowUpRight size={14} />}
            >
              {t('Issue Stock', 'स्टॉक जारी करें')}
            </VFButton>
          </div>
        }
      >
        {issuesQuery.isSuccess && !stock.length ? (
          <p className="text-sm text-muted-foreground">
            {t(
              'Add consumable stock items in Operations for this branch first.',
              'पहले संचालन में इस शाखा के लिए स्टॉक सामग्री जोड़ें।',
            )}
          </p>
        ) : (
          <form id="stock-issue-form" onSubmit={handleIssueSubmit} className="space-y-4">
            <fieldset
              disabled={!canCreate || issueMutation.isPending || !stock.length}
              className="grid grid-cols-1 gap-3.5 sm:grid-cols-2"
            >
              <label className="grid gap-1 text-xs font-semibold sm:col-span-2">
                <span>{t('Stock item & available balance *', 'सामग्री और उपलब्ध स्टॉक *')}</span>
                <select
                  className={FIELD_CLASS}
                  required
                  value={itemId}
                  onChange={(e) => {
                    setItemId(e.target.value);
                    setValidationError(null);
                  }}
                >
                  <option value="">{t('Select item', 'सामग्री चुनें')}</option>
                  {stock.map((s) => (
                    <option key={s.id} value={s.id} disabled={s.quantity_on_hand <= 0}>
                      {s.sku_code} · {s.item_name} ({s.quantity_on_hand} {s.unit_label})
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold sm:col-span-2">
                <span>{t('Issued to (Dept / Lab / Staff) *', 'किसे जारी (विभाग / लैब / कर्मचारी) *')}</span>
                <input
                  className={FIELD_CLASS}
                  required
                  maxLength={150}
                  value={issuedTo}
                  onChange={(e) => setIssuedTo(e.target.value)}
                  placeholder={t('e.g. Chemistry Lab 2', 'जैसे रसायन विज्ञान लैब 2')}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                <span>
                  {t('Quantity *', 'मात्रा *')}
                  {selectedStock ? ` (max ${selectedStock.quantity_on_hand})` : ''}
                </span>
                <input
                  type="number"
                  min={1}
                  max={selectedStock ? Math.max(selectedStock.quantity_on_hand, 1) : 1000000}
                  required
                  className={FIELD_CLASS}
                  value={quantityIssued}
                  onChange={(e) => setQuantityIssued(e.target.value)}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold">
                <span>{t('Issued on', 'जारी तिथि')}</span>
                <input
                  type="date"
                  className={FIELD_CLASS}
                  value={issuedOn}
                  onChange={(e) => setIssuedOn(e.target.value)}
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold sm:col-span-2">
                <span>{t('Purpose / Notes', 'उद्देश्य / टिप्पणी')}</span>
                <input
                  className={FIELD_CLASS}
                  maxLength={255}
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  placeholder={t('e.g. Term-2 practical examination supplies', 'जैसे टर्म-2 प्रायोगिक परीक्षा सामग्री')}
                />
              </label>
            </fieldset>

            {(validationError || issueMutation.isError) && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {validationError ||
                  extractApiError(
                    issueMutation.error,
                    t('Unable to issue stock. Check available balance.', 'स्टॉक जारी नहीं हो सका। उपलब्ध मात्रा जाँचें।'),
                  )}
              </p>
            )}
          </form>
        )}
      </VFDrawer>
    </VFPageContainer>
  );
}
