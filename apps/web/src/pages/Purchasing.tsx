import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFEmptyState,
  VFLoadingTable,
  VFPageContainer,
  VFSelect,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableHead,
  VFTableRow,
  VFTabs,
} from '@vidyafloww/ui';
import {
  ArchiveX,
  ClipboardList,
  IndianRupee,
  PackageCheck,
  PackageOpen,
  RefreshCw,
  ShoppingCart,
  Wrench,
} from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';
import { StockIssuesTab } from './inventory/StockIssuesTab';
import { AssetMaintenanceTab } from './inventory/AssetMaintenanceTab';
import { DisposalsTab } from './inventory/DisposalsTab';
import { FIELD_CLASS, StockOption, formatInr } from './inventory/types';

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
  const branch = useGlobalStore((s) => s.activeBranchId);
  const responsibilities = useGlobalStore((s) => s.responsibilities);

  if (!member?.school_id) return null;

  const scope = [member.school_id, member.id, branch].join('/');
  const isPrincipal = member.user_type === 'SCHOOL_ADMIN';
  const canMutate = (action: 'create' | 'edit') =>
    isPrincipal || member.user_type === 'SCHOOL_EXECUTIVE' ||
    (member.user_type === 'STAFF' && responsibilities.some((assignment) =>
      ['inventory', 'assets_maintenance'].includes(assignment.work_division) &&
      (!assignment.branch_ids?.length || (branch !== null && assignment.branch_ids.includes(branch))) &&
      assignment.actions.some((grant) => grant === action || grant === 'manage' || grant === '*')));
  const canCreate = canMutate('create');
  const canEdit = canMutate('edit');

  const tabs = [
    ...(isPrincipal
      ? [
          {
            id: 'purchase-orders',
            label: hi ? 'खरीद आदेश' : 'Purchase Orders',
            icon: <ShoppingCart size={15} />,
            content: <PurchaseOrdersTab scope={scope} />,
          },
        ]
      : []),
    {
      id: 'stock-issues',
      label: hi ? 'स्टॉक निर्गमन' : 'Stock Issues',
      icon: <PackageOpen size={15} />,
      content: <StockIssuesTab scope={scope} canCreate={canCreate} canEdit={canEdit} />,
    },
    {
      id: 'asset-maintenance',
      label: hi ? 'संपत्ति रखरखाव' : 'Asset Maintenance',
      icon: <Wrench size={15} />,
      content: <AssetMaintenanceTab scope={scope} canCreate={canCreate} canEdit={canEdit} />,
    },
    {
      id: 'disposals',
      label: hi ? 'निपटान एवं राइट-ऑफ़' : 'Disposals & Write-Offs',
      icon: <ArchiveX size={15} />,
      content: <DisposalsTab scope={scope} canCreate={canCreate} />,
    },
  ];

  return (
    <VFTabs
      key={scope}
      variant="top-bar"
      panelClassName="p-0 sm:p-0"
      defaultTabId={isPrincipal ? 'purchase-orders' : 'stock-issues'}
      items={tabs}
    />
  );
}

function PurchaseOrdersTab({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const locale = t('en-IN', 'hi-IN');
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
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
    onSuccess: (_, { form }) => form?.reset(),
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
    <VFPageContainer className="space-y-4 overflow-hidden">
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-4 pb-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">
            {t('Purchase orders', 'खरीद आदेश')}
          </h1>
          <p className="text-xs text-muted-foreground">
            {t(
              'Create supplier purchase orders, record partial or full stock deliveries, and cancel untouched orders.',
              'आपूर्तिकर्ता खरीद आदेश बनाएँ, आंशिक या पूर्ण आपूर्ति दर्ज करें और अप्रयुक्त आदेश रद्द करें।',
            )}
          </p>
        </div>
        <VFButton
          variant="outline"
          size="sm"
          disabled={orders.isFetching}
          onClick={() => void orders.refetch()}
          leftIcon={<RefreshCw size={14} />}
        >
          {t('Refresh', 'रीफ़्रेश करें')}
        </VFButton>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <VFStatCard
          title={t('Open Purchase Orders', 'सक्रिय खरीद आदेश')}
          value={openOrdersCount}
          accentColor="blue"
          showTopBar
          isLoading={orders.isLoading}
          icon={<ClipboardList size={18} />}
        />
        <VFStatCard
          title={t('Completed Deliveries', 'पूर्ण आपूर्तियाँ')}
          value={completedOrdersCount}
          accentColor="emerald"
          showTopBar
          isLoading={orders.isLoading}
          icon={<PackageCheck size={18} />}
        />
        <VFStatCard
          title={t('Active Order Value', 'सक्रिय आदेश मूल्य')}
          value={formatInr(totalCommittedValue, locale)}
          accentColor="primary"
          showTopBar
          isLoading={orders.isLoading}
          icon={<IndianRupee size={18} />}
        />
      </div>

      {orders.isError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {t(
            'Could not load purchase orders. Principal access is required for purchase order management.',
            'खरीद आदेश लोड नहीं हुए। खरीद आदेश प्रबंधन के लिए प्रधानाचार्य अनुमति आवश्यक है।',
          )}
        </p>
      )}

      {save.isError && (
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

      <VFCard title={t('Create Purchase Order', 'नया खरीद आदेश बनाएँ')}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            save.mutate({ path: '', body: Object.fromEntries(new FormData(form)), form });
          }}
        >
          <fieldset
            disabled={busy || !stock.length}
            className="grid grid-cols-1 gap-3 text-sm md:grid-cols-3"
          >
            <label className="grid gap-1 text-xs font-semibold">
              <span>{t('Order reference', 'आदेश संख्या')}</span>
              <input
                className={FIELD_CLASS}
                name="reference"
                pattern="[A-Za-z0-9_\-\/]+"
                required
                maxLength={50}
                placeholder="PO-2026-001"
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold">
              <span>{t('Supplier', 'आपूर्तिकर्ता')}</span>
              <input className={FIELD_CLASS} name="supplier" required maxLength={150} />
            </label>
            <div className="grid gap-1 text-xs font-semibold">
              <span>{t('Item and current stock', 'सामग्री और वर्तमान स्टॉक')}</span>
              <VFSelect
                name="item"
                required
                size="sm"
                placeholder={t('Select item', 'सामग्री चुनें')}
                options={stock.map((s) => ({
                  label: `${s.sku_code} · ${s.item_name} · ${s.quantity_on_hand} ${s.unit_label}`,
                  value: s.id,
                }))}
              />
            </div>
            <label className="grid gap-1 text-xs font-semibold">
              <span>{t('Quantity', 'मात्रा')}</span>
              <input
                className={FIELD_CLASS}
                name="quantity"
                type="number"
                min={1}
                max={1000000}
                required
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold">
              <span>{t('Price per unit (₹)', 'प्रति इकाई मूल्य (₹)')}</span>
              <input
                className={FIELD_CLASS}
                name="unit_price"
                type="number"
                min="0.01"
                step="0.01"
                required
              />
            </label>
            <VFButton type="submit" className="self-end" isLoading={save.isPending}>
              {t('Create order', 'आदेश बनाएँ')}
            </VFButton>
          </fieldset>
        </form>
      </VFCard>

      <VFCard>
        <div className="mb-3">
          <input
            type="search"
            className={`${FIELD_CLASS} max-w-md`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label={t('Search orders', 'आदेश खोजें')}
            placeholder={t(
              'Search orders, suppliers or items',
              'आदेश, आपूर्तिकर्ता या सामग्री खोजें',
            )}
          />
        </div>

        {orders.isLoading ? (
          <VFLoadingTable rows={5} cols={5} />
        ) : !rows.length && orders.isSuccess ? (
          <VFEmptyState
            icon={<ShoppingCart size={22} />}
            title={t('No orders found.', 'कोई आदेश नहीं मिला।')}
            description={t(
              'Create a new purchase order above to replenish consumable inventory.',
              'उपभोज्य स्टॉक की पूर्ति के लिए ऊपर नया खरीद आदेश बनाएँ।',
            )}
          />
        ) : (
          <VFTable>
            <VFTableHead>
              <tr>
                {[
                  t('Order', 'आदेश'),
                  t('Item', 'सामग्री'),
                  t('Value', 'मूल्य'),
                  t('Received', 'प्राप्त'),
                  t('Delivery', 'आपूर्ति'),
                ].map((title) => (
                  <th key={title} className="p-3 text-left">
                    {title}
                  </th>
                ))}
              </tr>
            </VFTableHead>
            <VFTableBody>
              {rows.map((row) => {
                const remaining = row.quantity - row.received;
                const path = `${row.id}/`;
                return (
                  <VFTableRow key={row.id}>
                    <td className="p-3">
                      <strong className="font-mono">{row.reference}</strong>
                      <div className="text-xs text-muted-foreground">{row.supplier}</div>
                    </td>
                    <td className="p-3">
                      {stock.find((s) => s.id === row.item)?.item_name ?? '—'}
                    </td>
                    <td className="p-3 font-semibold">
                      {formatInr(row.quantity * Number(row.unit_price), locale)}
                    </td>
                    <td className="p-3">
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
                    </td>
                    <td className="p-3">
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
                          <input
                            name="amount"
                            aria-label={t('Received quantity', 'प्राप्त मात्रा')}
                            type="number"
                            min={1}
                            max={remaining}
                            className={`${FIELD_CLASS} max-w-24`}
                            required
                          />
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
                    </td>
                  </VFTableRow>
                );
              })}
            </VFTableBody>
          </VFTable>
        )}
      </VFCard>
      </div>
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
