import { useEffect, useState } from 'react';
import { useOptionalViewParam } from '../lib/useOptionalViewParam';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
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
  VFTabs,
} from '@vidyafloww/ui';
import {
  ArchiveX,
  ClipboardList,
  IndianRupee,
  PackageCheck,
  PackageOpen,
  Plus,
  RefreshCw,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { StockIssuesTab } from './inventory/StockIssuesTab';
import { AssetMaintenanceTab } from './inventory/AssetMaintenanceTab';
import { DisposalsTab } from './inventory/DisposalsTab';
import { StockOption, formatInr } from './inventory/types';

interface Order {
  id: string;
  reference: string;
  supplier: string;
  item: string;
  unit_price: string;
  quantity: number;
  received: number;
  cancelled: boolean;
  receipts: { id: string; quantity: number; created_at: string }[];
}

const url = '/api/v1/purchasing/';

export default function Purchasing() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const member = useGlobalStore((s) => s.activeMembership);
  const memberships = useGlobalStore((s) => s.memberships);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const responsibilities = useGlobalStore((s) => s.responsibilities);

  const { view: urlView, setView: pushUrlView } = useOptionalViewParam();
  const effectiveRoles = getEffectiveRoles(member, memberships);
  const isSchoolAdmin =
    effectiveRoles.includes(ROLES.SCHOOL_ADMIN) ||
    effectiveRoles.includes(ROLES.PRINCIPAL);
  const defaultTab = isSchoolAdmin ? 'purchase-orders' : 'stock-issues';
  const urlTab =
    urlView === 'stock-issues' || urlView === 'asset-maintenance' || urlView === 'disposals'
      ? urlView
      : urlView === 'purchase-orders' && isSchoolAdmin
        ? urlView
        : defaultTab;
  const [activeTab, setActiveTabState] = useState(urlTab);
  useEffect(() => {
    setActiveTabState(urlTab);
  }, [urlTab]);
  const setActiveTab = (next: string) => {
    const resolved = next === 'purchase-orders' && !isSchoolAdmin ? 'stock-issues' : next;
    setActiveTabState(resolved);
    pushUrlView('/purchasing', resolved);
  };

  if (!member?.school_id) return null;

  const scope = [member.school_id, member.id, branch].join('/');
  const canMutate = (action: 'create' | 'edit') =>
    isSchoolAdmin ||
    effectiveRoles.includes(ROLES.SCHOOL_EXECUTIVE) ||
    (effectiveRoles.includes(ROLES.TEACHER) &&
      responsibilities.some((assignment) =>
        ['inventory', 'assets_maintenance'].includes(assignment.work_division) &&
        (!assignment.branch_ids?.length || (branch !== null && assignment.branch_ids.includes(branch))) &&
        assignment.actions.some((grant) => grant === action || grant === 'manage' || grant === '*')));
  const canCreate = canMutate('create');
  const canEdit = canMutate('edit');

  const tabs = [
    ...(isSchoolAdmin
      ? [
          {
            id: 'purchase-orders',
            label: hi ? 'खरीद आदेश' : 'Purchase Orders',
            icon: <ShoppingCart size={15} />,
            content: null,
          },
        ]
      : []),
    {
      id: 'stock-issues',
      label: hi ? 'स्टॉक निर्गमन' : 'Stock Issues',
      icon: <PackageOpen size={15} />,
      content: null,
    },
    {
      id: 'asset-maintenance',
      label: hi ? 'संपत्ति रखरखाव' : 'Asset Maintenance',
      icon: <Wrench size={15} />,
      content: null,
    },
    {
      id: 'disposals',
      label: hi ? 'निपटान एवं राइट-ऑफ़' : 'Disposals & Write-Offs',
      icon: <ArchiveX size={15} />,
      content: null,
    },
  ];

  const currentTab = tabs.some((tab) => tab.id === activeTab) ? activeTab : defaultTab;

  return (
    <div key={scope} className="flex flex-col flex-1 h-full min-h-0 overflow-hidden bg-background">
      <VFTabs
        variant="top-bar"
        className="shrink-0"
        activeTabId={currentTab}
        onTabChange={setActiveTab}
        items={tabs}
      />
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" role="tabpanel">
        {currentTab === 'purchase-orders' && isSchoolAdmin && <PurchaseOrdersTab scope={scope} />}
        {currentTab === 'stock-issues' && (
          <StockIssuesTab scope={scope} canCreate={canCreate} canEdit={canEdit} />
        )}
        {currentTab === 'asset-maintenance' && (
          <AssetMaintenanceTab scope={scope} canCreate={canCreate} canEdit={canEdit} />
        )}
        {currentTab === 'disposals' && <DisposalsTab scope={scope} canCreate={canCreate} />}
      </div>
    </div>
  );
}

function PurchaseOrdersTab({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const locale = t('en-IN', 'hi-IN');
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [confirmPo, setConfirmPo] = useState<{
    title: string;
    description: string;
    confirmText: string;
    variant: 'primary' | 'danger';
    path: string;
    form?: HTMLFormElement;
    body: object;
  } | null>(null);

  const orders = useQuery({
    queryKey: ['purchasing', scope],
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Order[]; stock: StockOption[] }>(url, { signal })).data,
  });

  const save = useMutation({
    mutationFn: async ({
      path,
      body,
    }: {
      path: string;
      body: object;
      form?: HTMLFormElement;
    }) => apiClient.post(url + path, body),
    onSuccess: (_, { form, path }) => {
      form?.reset();
      if (path === '') {
        setIsCreateOpen(false);
      }
    },
    onSettled: async () => {
      await Promise.all([
        orders.refetch(),
        queryClient.invalidateQueries({ queryKey: ['inventory-issues', scope] }),
        queryClient.invalidateQueries({ queryKey: ['inventory-disposals', scope] }),
      ]);
    },
  });

  const stock = orders.data?.stock ?? [];
  const allOrders = orders.data?.results ?? [];
  const busy = save.isPending || orders.isFetching || orders.isError;
  const rows = allOrders.filter((row) =>
    [row.reference, row.supplier, stock.find((s) => s.id === row.item)?.item_name]
      .join(' ')
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  const openOrdersCount = allOrders.filter((o) => !o.cancelled && o.received < o.quantity).length;
  const completedOrdersCount = allOrders.filter((o) => !o.cancelled && o.received >= o.quantity).length;
  const totalCommittedValue = allOrders
    .filter((o) => !o.cancelled)
    .reduce((acc, o) => acc + o.quantity * Number(o.unit_price), 0);

  return (
    <VFPageContainer className="overflow-hidden">
      <VFPageToolbar>
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">
          <VFSearchBar
            size="sm"
            showShortcut={false}
            value={search}
            onSearch={setSearch}
            aria-label={t('Search orders', 'आदेश खोजें')}
            placeholder={t(
              'Search orders, suppliers or items',
              'आदेश, आपूर्तिकर्ता या सामग्री खोजें',
            )}
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            disabled={orders.isFetching}
            onClick={() => void orders.refetch()}
            leftIcon={<RefreshCw size={14} />}
          >
            {t('Refresh', 'रीफ़्रेश करें')}
          </VFButton>
          <VFButton
            variant="primary"
            size="sm"
            className="h-8 rounded-[4px] font-bold"
            leftIcon={<Plus size={14} />}
            onClick={() => {
              save.reset();
              setIsCreateOpen(true);
            }}
          >
            {t('New Purchase Order', 'नया खरीद आदेश')}
          </VFButton>
        </div>
      </VFPageToolbar>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-3 pb-2">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <VFStatCard
            title={t('Open Purchase Orders', 'सक्रिय खरीद आदेश')}
            value={openOrdersCount}
            accentColor="blue"
            isLoading={orders.isLoading}
            icon={<ClipboardList size={18} />}
          />
          <VFStatCard
            title={t('Completed Deliveries', 'पूर्ण आपूर्तियाँ')}
            value={completedOrdersCount}
            accentColor="emerald"
            isLoading={orders.isLoading}
            icon={<PackageCheck size={18} />}
          />
          <VFStatCard
            title={t('Active Order Value', 'सक्रिय आदेश मूल्य')}
            value={formatInr(totalCommittedValue, locale)}
            accentColor="primary"
            isLoading={orders.isLoading}
            icon={<IndianRupee size={18} />}
          />
        </div>

        {orders.isError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t(
              'Could not load purchase orders. School Admin access is required for purchase order management.',
              'खरीद आदेश लोड नहीं हुए। खरीद आदेश प्रबंधन के लिए स्कूल एडमिन अनुमति आवश्यक है।',
            )}
          </p>
        )}

        {save.isError && !isCreateOpen && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {t(
              'Check the unique reference and remaining quantity before retrying.',
              'दोबारा प्रयास से पहले आदेश संख्या और शेष मात्रा जाँचें।',
            )}
          </p>
        )}

        {orders.isSuccess && !stock.length && (
          <p className="text-sm text-muted-foreground">
            {t(
              'Add stock items in Operations for this branch first.',
              'पहले संचालन में इस शाखा के लिए सामग्री जोड़ें।',
            )}
          </p>
        )}

        <VFCard bodyClassName="p-0">
          {orders.isLoading ? (
            <VFLoadingTable className="border-0 rounded-none" rows={5} cols={5} />
          ) : !rows.length && orders.isSuccess ? (
            <div className="p-4">
              <VFEmptyState
                icon={<ShoppingCart size={22} />}
                title={t('No orders found.', 'कोई आदेश नहीं मिला।')}
                description={t(
                  'Create a new purchase order to replenish consumable inventory.',
                  'उपभोज्य स्टॉक की पूर्ति के लिए नया खरीद आदेश बनाएँ।',
                )}
              />
            </div>
          ) : (
            <VFTable containerClassName="border-0 rounded-none">
              <VFTableHead>
                <VFTableRow>
                  {[
                    t('Order', 'आदेश'),
                    t('Item', 'सामग्री'),
                    t('Value', 'मूल्य'),
                    t('Received', 'प्राप्त'),
                    t('Delivery', 'आपूर्ति'),
                  ].map((title) => (
                    <VFTableHeaderCell key={title}>{title}</VFTableHeaderCell>
                  ))}
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {rows.map((row) => {
                  const remaining = row.quantity - row.received;
                  const path = `${row.id}/`;
                  return (
                    <VFTableRow key={row.id}>
                      <VFTableCell>
                        <strong className="font-mono">{row.reference}</strong>
                        <div className="text-xs text-muted-foreground">{row.supplier}</div>
                      </VFTableCell>
                      <VFTableCell>
                        {stock.find((s) => s.id === row.item)?.item_name ?? '—'}
                      </VFTableCell>
                      <VFTableCell className="font-semibold">
                        {formatInr(row.quantity * Number(row.unit_price), locale)}
                      </VFTableCell>
                      <VFTableCell>
                        <details>
                          <summary className="cursor-pointer font-medium">
                            {row.received} / {row.quantity}
                          </summary>
                          <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                            {row.receipts.map((r) => (
                              <p key={r.id}>
                                {new Date(r.created_at).toLocaleString(locale)} · +{r.quantity}
                              </p>
                            ))}
                          </div>
                        </details>
                      </VFTableCell>
                      <VFTableCell>
                        {row.cancelled ? (
                          <VFBadge variant="danger">{t('Cancelled', 'रद्द')}</VFBadge>
                        ) : !remaining ? (
                          <VFBadge variant="success">{t('Complete', 'पूर्ण')}</VFBadge>
                        ) : (
                          <form
                            className="flex items-center gap-2"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const form = e.currentTarget;
                              const quantity = Number(new FormData(form).get('amount'));
                              setConfirmPo({
                                title: t('Receive Stock Delivery?', 'स्टॉक प्राप्ति की पुष्टि करें?'),
                                description: `${row.reference} · +${quantity} ${t('units into stock', 'इकाइयाँ स्टॉक में जोड़ें')}`,
                                confirmText: t('Receive', 'प्राप्त करें'),
                                variant: 'primary',
                                path,
                                form,
                                body: {
                                  action: 'receive',
                                  expected_received: row.received,
                                  quantity,
                                },
                              });
                            }}
                          >
                            <div className="w-24 shrink-0">
                              <VFInput
                                name="amount"
                                aria-label={t('Received quantity', 'प्राप्त मात्रा')}
                                type="number"
                                min={1}
                                max={remaining}
                                className="h-8 text-xs"
                                required
                              />
                            </div>
                            <VFButton type="submit" disabled={busy} size="sm">
                              {t('Receive', 'प्राप्त करें')}
                            </VFButton>
                            {!row.received && (
                              <VFButton
                                variant="outline"
                                type="button"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  setConfirmPo({
                                    title: t('Cancel Purchase Order?', 'यह आदेश रद्द करें?'),
                                    description: `${row.reference} · ${row.supplier}`,
                                    confirmText: t('Cancel Order', 'आदेश रद्द करें'),
                                    variant: 'danger',
                                    path,
                                    body: { action: 'cancel', expected_received: 0 },
                                  })
                                }
                              >
                                {t('Cancel', 'रद्द करें')}
                              </VFButton>
                            )}
                          </form>
                        )}
                      </VFTableCell>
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
          if (!save.isPending) setIsCreateOpen(false);
        }}
        title={t('New Purchase Order', 'नया खरीद आदेश बनाएँ')}
        description={t(
          'Create a purchase order to replenish consumable store stock.',
          'उपभोज्य स्टोर स्टॉक की पूर्ति के लिए नया खरीद आदेश बनाएँ।',
        )}
        className="max-w-lg"
        bodyClassName="p-5"
        footerActions={
          <div className="flex items-center justify-end gap-2 w-full">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={save.isPending}
              onClick={() => setIsCreateOpen(false)}
            >
              {t('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="po-create-form"
              variant="primary"
              size="sm"
              disabled={busy || !stock.length}
              isLoading={save.isPending}
            >
              {t('Create PO', 'आदेश बनाएँ')}
            </VFButton>
          </div>
        }
      >
        {orders.isSuccess && !stock.length ? (
          <p className="text-sm text-muted-foreground">
            {t(
              'Add stock items in Operations for this branch first.',
              'पहले संचालन में इस शाखा के लिए सामग्री जोड़ें।',
            )}
          </p>
        ) : (
          <form
            id="po-create-form"
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              save.mutate({ path: '', body: Object.fromEntries(new FormData(form)), form });
            }}
          >
            <fieldset
              disabled={busy || !stock.length}
              className="grid grid-cols-1 gap-3.5 text-sm sm:grid-cols-2"
            >
              <VFInput
                label={t('Order reference', 'आदेश संख्या')}
                name="reference"
                pattern="[A-Za-z0-9_\-\/]+"
                required
                maxLength={50}
                placeholder="PO-2026-001"
              />
              <VFInput
                label={t('Supplier', 'आपूर्तिकर्ता')}
                name="supplier"
                required
                maxLength={150}
              />
              <div className="sm:col-span-2">
                <VFSelect
                  label={t('Item and current stock', 'सामग्री और वर्तमान स्टॉक')}
                  name="item"
                  required
                  placeholder={t('Select item', 'सामग्री चुनें')}
                  options={stock.map((s) => ({
                    label: `${s.sku_code} · ${s.item_name} · ${s.quantity_on_hand} ${s.unit_label}`,
                    value: s.id,
                  }))}
                />
              </div>
              <VFInput
                label={t('Quantity', 'मात्रा')}
                name="quantity"
                type="number"
                min={1}
                max={1000000}
                required
              />
              <VFInput
                label={t('Price per unit (₹)', 'प्रति इकाई मूल्य (₹)')}
                name="unit_price"
                type="number"
                min="0.01"
                step="0.01"
                required
              />
            </fieldset>

            {save.isError && (
              <p role="alert" className="text-xs font-medium text-destructive">
                {t(
                  'Check the unique reference and remaining quantity before retrying.',
                  'दोबारा प्रयास से पहले आदेश संख्या और शेष मात्रा जाँचें।',
                )}
              </p>
            )}
          </form>
        )}
      </VFDrawer>

      <VFConfirmDialog
        isOpen={Boolean(confirmPo)}
        onClose={() => setConfirmPo(null)}
        title={confirmPo?.title || ''}
        description={confirmPo?.description || ''}
        confirmLabel={confirmPo?.confirmText || t('Confirm', 'पुष्टि करें')}
        cancelLabel={t('Back', 'वापस')}
        variant={confirmPo?.variant || 'primary'}
        onConfirm={() => {
          if (confirmPo) {
            save.mutate({
              path: confirmPo.path,
              form: confirmPo.form,
              body: confirmPo.body,
            });
            setConfirmPo(null);
          }
        }}
      />
    </VFPageContainer>
  );
}
