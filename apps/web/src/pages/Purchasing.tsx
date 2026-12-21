import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer, VFTable } from '@vidyafloww/ui';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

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

interface Stock {
  id: string;
  item_name: string;
  sku_code: string;
  quantity_on_hand: number;
  unit_label: string;
}

const url = '/api/v1/purchasing/';
const field = 'h-9 border rounded-sm bg-background px-2 text-sm min-w-0 w-full';

export default function Purchasing() {
  const member = useGlobalStore(s => s.activeMembership);
  const branch = useGlobalStore(s => s.activeBranchId);
  const scope = [member?.school_id, member?.id, branch].join('/');
  return member?.school_id ? <Register key={scope} scope={scope} /> : null;
}

function Register({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const t = (en: string, hi: string) => lang === 'hi' ? hi : en;
  const locale = t('en-IN', 'hi-IN');
  const [search, setSearch] = useState('');
  const orders = useQuery({
    queryKey: ['purchasing', scope],
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Order[]; stock: Stock[] }>(url, { signal })).data,
  });
  const save = useMutation({
    mutationFn: async ({ path, body }: { path: string; body: object; form?: HTMLFormElement }) =>
      apiClient.post(url + path, body),
    onSuccess: (_, { form }) => form?.reset(),
    onSettled: async () => { await orders.refetch(); },
  });
  const stock = orders.data?.stock ?? [];
  const busy = save.isPending || orders.isFetching || orders.isError;
  const rows = orders.data?.results.filter(row =>
    [row.reference, row.supplier, stock.find(s => s.id === row.item)?.item_name]
      .join(' ').toLowerCase().includes(search.trim().toLowerCase()),
  ) ?? [];
  return (
    <VFPageContainer className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{t('Purchase orders', 'खरीद आदेश')}</h1>
        <VFButton variant="outline" disabled={orders.isFetching} onClick={() => orders.refetch()}>
          {t('Refresh', 'रीफ़्रेश करें')}
        </VFButton>
      </div>
      {orders.isLoading && <p>{t('Loading inventory…', 'स्टॉक लोड हो रहा है…')}</p>}
      {orders.isError && <p role="alert">{t('Could not load orders.', 'आदेश लोड नहीं हुए।')}</p>}
      {save.isError && <p role="alert" className="text-destructive">
        {t('Check the unique reference and remaining quantity before retrying.', 'दोबारा प्रयास से पहले आदेश संख्या और शेष मात्रा जाँचें।')}
      </p>}
      {orders.isSuccess && !stock.length && <p>
        {t('Add stock items in Operations for this branch first.', 'पहले संचालन में इस शाखा के लिए सामग्री जोड़ें।')}
      </p>}
      <VFCard className="p-4">
        <form onSubmit={e => {
          e.preventDefault();
          const form = e.currentTarget;
          save.mutate({ path: '', body: Object.fromEntries(new FormData(form)), form });
        }}>
          <fieldset disabled={busy || !stock.length} className="grid grid-cols-3 gap-3 text-sm">
            <label>{t('Order reference', 'आदेश संख्या')}
              <input className={field} name="reference" pattern="[A-Za-z0-9_\-\/]+" required maxLength={50} />
            </label>
            <label>{t('Supplier', 'आपूर्तिकर्ता')}
              <input className={field} name="supplier" required maxLength={150} />
            </label>
            <label>{t('Item and current stock', 'सामग्री और वर्तमान स्टॉक')}
              <select name="item" className={field} required defaultValue="">
                <option disabled value="">{t('Select item', 'सामग्री चुनें')}</option>
                {stock.map(s => <option key={s.id} value={s.id}>
                  {s.sku_code} · {s.item_name} · {s.quantity_on_hand} {s.unit_label}
                </option>)}
              </select>
            </label>
            <label>{t('Quantity', 'मात्रा')}
              <input className={field} name="quantity" type="number" min={1} max={1000000} required />
            </label>
            <label>{t('Price per unit (₹)', 'प्रति इकाई मूल्य (₹)')}
              <input className={field} name="unit_price" type="number" min="0.01" step="0.01" required />
            </label>
            <VFButton type="submit" className="self-end">{t('Create order', 'आदेश बनाएँ')}</VFButton>
          </fieldset>
        </form>
      </VFCard>
      <input className={field} value={search} onChange={e => setSearch(e.target.value)}
        placeholder={t('Search orders, suppliers or items', 'आदेश, आपूर्तिकर्ता या सामग्री खोजें')} />
      <VFCard>
        <VFTable>
          <thead><tr>{[t('Order', 'आदेश'), t('Item', 'सामग्री'), t('Value', 'मूल्य'),
            t('Received', 'प्राप्त'), t('Delivery', 'आपूर्ति')].map(title =>
              <th key={title} className="p-3 text-left">{title}</th>)}</tr></thead>
          <tbody>{rows.map(row => {
            const remaining = row.quantity - row.received;
            const path = row.id + '/';
            return <tr key={row.id} className="border-t text-sm">
              <td className="p-3"><strong>{row.reference}</strong><br />{row.supplier}</td>
              <td className="p-3">{stock.find(s => s.id === row.item)?.item_name}</td>
              <td className="p-3">{(row.quantity * Number(row.unit_price)).toLocaleString(locale, {
                style: 'currency', currency: 'INR',
              })}</td>
              <td className="p-3">
                <details><summary className="cursor-pointer">{row.received} / {row.quantity}</summary>
                  {row.receipts.map(r => <p key={r.id}>{new Date(r.created_at).toLocaleString(locale)} · +{r.quantity}</p>)}
                </details>
              </td>
              <td className="p-3">{row.cancelled ? t('Cancelled', 'रद्द') : !remaining ? t('Complete', 'पूर्ण') :
                <form className="flex items-center gap-2" onSubmit={e => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const quantity = Number(new FormData(form).get('amount'));
                  if (window.confirm(t('Add received units to stock?', 'प्राप्त मात्रा स्टॉक में जोड़ें?')))
                    save.mutate({ path, form, body: { action: 'receive', expected_received: row.received, quantity } });
                }}>
                  <input name="amount" aria-label={t('Received quantity', 'प्राप्त मात्रा')} type="number"
                    min={1} max={remaining} className={field + ' max-w-24'} required />
                  <VFButton type="submit" disabled={busy} size="sm">{t('Receive', 'प्राप्त करें')}</VFButton>
                  {!row.received && <VFButton variant="outline" type="button" size="sm" disabled={busy} onClick={() => {
                    if (window.confirm(t('Cancel this order?', 'यह आदेश रद्द करें?')))
                      save.mutate({ path, body: { action: 'cancel', expected_received: 0 } });
                  }}>{t('Cancel', 'रद्द करें')}</VFButton>}
                </form>}
              </td>
            </tr>;
          })}</tbody>
        </VFTable>
        {!rows.length && orders.isSuccess && <p className="p-4">{t('No orders found.', 'कोई आदेश नहीं मिला।')}</p>}
      </VFCard>
    </VFPageContainer>
  );
}
