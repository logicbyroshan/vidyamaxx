import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, extractApiList } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFCheckbox,
  VFConfirmDialog,
  VFDrawer,
  VFEmptyState,
  VFInput,
  VFLoadingSkeleton,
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
import { CreditCard, Edit2, Percent, Plus, Receipt, Save, Trash2 } from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';
import { showToast } from '../../layouts/ToastContainer';

export interface PaymentModeMaster {
  id: string;
  code: string;
  name: string;
  requires_reference: boolean;
  active: boolean;
  sort_order: number;
}

export interface ConcessionTypeMaster {
  id: string;
  code: string;
  name: string;
  calculation_type: 'flat' | 'percent';
  default_value: string;
  requires_approval: boolean;
  active: boolean;
}

export interface ReceiptSetupConfig {
  id?: string;
  branch_id?: string | null;
  branch_name?: string | null;
  prefix: string;
  numbering_format: string;
  starting_number: number;
  footer_terms: string;
  show_logo: boolean;
  show_signature: boolean;
  show_branch: boolean;
  sample_number?: string;
}

type SetupSubTab = 'payment-modes' | 'concession-types' | 'receipt-setup';

export function FinanceSetupMastersPanel() {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const queryClient = useQueryClient();

  const [subTab, setSubTab] = React.useState<SetupSubTab>('payment-modes');

  // Payment Mode state
  const [pmDrawerOpen, setPmDrawerOpen] = React.useState(false);
  const [editingPm, setEditingPm] = React.useState<PaymentModeMaster | null>(null);
  const [pmForm, setPmForm] = React.useState({
    code: '',
    name: '',
    requires_reference: false,
    active: true,
    sort_order: 10,
  });
  const [deletingPm, setDeletingPm] = React.useState<PaymentModeMaster | null>(null);

  // Concession Type state
  const [ctDrawerOpen, setCtDrawerOpen] = React.useState(false);
  const [editingCt, setEditingCt] = React.useState<ConcessionTypeMaster | null>(null);
  const [ctForm, setCtForm] = React.useState({
    code: '',
    name: '',
    calculation_type: 'flat' as 'flat' | 'percent',
    default_value: '0.00',
    requires_approval: true,
    active: true,
  });
  const [deletingCt, setDeletingCt] = React.useState<ConcessionTypeMaster | null>(null);

  // Receipt Setup state
  const [receiptForm, setReceiptForm] = React.useState<ReceiptSetupConfig>({
    prefix: 'RCP',
    numbering_format: '{PREFIX}-{YEAR}-{SEQ:05d}',
    starting_number: 1,
    footer_terms: '',
    show_logo: true,
    show_signature: true,
    show_branch: true,
    sample_number: 'RCP-2026-00001',
  });

  const liveSampleNumber = React.useMemo(() => {
    const prefix = (receiptForm.prefix || 'RCP').trim().toUpperCase().replace(/[^A-Z0-9_-]+/g, '_') || 'RCP';
    const year = String(new Date().getFullYear());
    const seq = Math.max(1, Number(receiptForm.starting_number) || 1);
    const fmt = (receiptForm.numbering_format || '{PREFIX}-{YEAR}-{SEQ:05d}').trim();
    try {
      return fmt
        .replace(/\{PREFIX\}/g, prefix)
        .replace(/\{YEAR\}/g, year)
        .replace(/\{SEQ(?::0?(\d+)d)?\}/g, (_m, width) => {
          const pad = width ? Number(width) : 0;
          return pad > 0 ? String(seq).padStart(pad, '0') : String(seq);
        });
    } catch {
      return receiptForm.sample_number || `${prefix}-${year}-${String(seq).padStart(5, '0')}`;
    }
  }, [receiptForm.prefix, receiptForm.numbering_format, receiptForm.starting_number, receiptForm.sample_number]);

  const paymentModesQuery = useQuery({
    queryKey: ['finance', 'payment-modes'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/finance/payment-modes/');
      return extractApiList<PaymentModeMaster>(res.data);
    },
  });

  const concessionTypesQuery = useQuery({
    queryKey: ['finance', 'concession-types'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/finance/concession-types/');
      return extractApiList<ConcessionTypeMaster>(res.data);
    },
  });

  const receiptSetupQuery = useQuery({
    queryKey: ['finance', 'receipt-setup'],
    queryFn: async () => {
      const res = await apiClient.get('/api/v1/finance/receipt-setup/');
      return (res.data?.data ?? res.data) as ReceiptSetupConfig;
    },
  });

  React.useEffect(() => {
    if (receiptSetupQuery.data) {
      setReceiptForm({
        prefix: receiptSetupQuery.data.prefix || 'RCP',
        numbering_format: receiptSetupQuery.data.numbering_format || '{PREFIX}-{YEAR}-{SEQ:05d}',
        starting_number: Number(receiptSetupQuery.data.starting_number || 1),
        footer_terms: receiptSetupQuery.data.footer_terms || '',
        show_logo: Boolean(receiptSetupQuery.data.show_logo),
        show_signature: Boolean(receiptSetupQuery.data.show_signature),
        show_branch: Boolean(receiptSetupQuery.data.show_branch),
        sample_number: receiptSetupQuery.data.sample_number,
      });
    }
  }, [receiptSetupQuery.data]);

  const savePmMutation = useMutation({
    mutationFn: async () => {
      if (editingPm) {
        return apiClient.patch(`/api/v1/finance/payment-modes/${editingPm.id}/`, pmForm);
      }
      return apiClient.post('/api/v1/finance/payment-modes/', pmForm);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance', 'payment-modes'] });
      setPmDrawerOpen(false);
      showToast({
        type: 'success',
        title: tr('Payment mode saved', 'भुगतान माध्यम सहेजा गया'),
      });
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: tr('Failed to save payment mode', 'भुगतान माध्यम सहेजने में त्रुटि'),
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const deletePmMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/finance/payment-modes/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance', 'payment-modes'] });
      setDeletingPm(null);
      showToast({ type: 'success', title: tr('Payment mode deleted', 'भुगतान माध्यम हटाया गया') });
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: tr('Failed to delete payment mode', 'हटाने में त्रुटि'),
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const saveCtMutation = useMutation({
    mutationFn: async () => {
      if (editingCt) {
        return apiClient.patch(`/api/v1/finance/concession-types/${editingCt.id}/`, ctForm);
      }
      return apiClient.post('/api/v1/finance/concession-types/', ctForm);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance', 'concession-types'] });
      setCtDrawerOpen(false);
      showToast({
        type: 'success',
        title: tr('Concession type saved', 'रियायत प्रकार सहेजा गया'),
      });
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: tr('Failed to save concession type', 'रियायत प्रकार सहेजने में त्रुटि'),
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const deleteCtMutation = useMutation({
    mutationFn: async (id: string) => apiClient.delete(`/api/v1/finance/concession-types/${id}/`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance', 'concession-types'] });
      setDeletingCt(null);
      showToast({ type: 'success', title: tr('Concession type deleted', 'रियायत प्रकार हटाया गया') });
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: tr('Failed to delete concession type', 'हटाने में त्रुटि'),
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const saveReceiptMutation = useMutation({
    mutationFn: async () => apiClient.put('/api/v1/finance/receipt-setup/', receiptForm),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['finance', 'receipt-setup'] });
      const updated = (res.data?.data ?? res.data) as ReceiptSetupConfig;
      if (updated?.sample_number) {
        setReceiptForm((prev) => ({ ...prev, sample_number: updated.sample_number }));
      }
      showToast({
        type: 'success',
        title: tr('Receipt setup updated', 'रसीद सेटअप सहेजा गया'),
      });
    },
    onError: (err: unknown) => {
      showToast({
        type: 'error',
        title: tr('Failed to update receipt setup', 'रसीद सेटअप सहेजने में त्रुटि'),
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const openNewPm = () => {
    setEditingPm(null);
    setPmForm({ code: '', name: '', requires_reference: false, active: true, sort_order: 10 });
    setPmDrawerOpen(true);
  };

  const openEditPm = (item: PaymentModeMaster) => {
    setEditingPm(item);
    setPmForm({
      code: item.code,
      name: item.name,
      requires_reference: item.requires_reference,
      active: item.active,
      sort_order: item.sort_order,
    });
    setPmDrawerOpen(true);
  };

  const openNewCt = () => {
    setEditingCt(null);
    setCtForm({
      code: '',
      name: '',
      calculation_type: 'flat',
      default_value: '0.00',
      requires_approval: true,
      active: true,
    });
    setCtDrawerOpen(true);
  };

  const openEditCt = (item: ConcessionTypeMaster) => {
    setEditingCt(item);
    setCtForm({
      code: item.code,
      name: item.name,
      calculation_type: item.calculation_type,
      default_value: item.default_value,
      requires_approval: item.requires_approval,
      active: item.active,
    });
    setCtDrawerOpen(true);
  };

  const paymentModes = paymentModesQuery.data ?? [];
  const concessionTypes = concessionTypesQuery.data ?? [];

  return (
    <div className="flex flex-col h-full min-h-0 gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap shrink-0">
        <VFTabs
          variant="pills"
          activeTabId={subTab}
          onTabChange={(id) => setSubTab(id as SetupSubTab)}
          items={[
            {
              id: 'payment-modes',
              label: tr('Payment Modes', 'भुगतान माध्यम'),
              icon: <CreditCard className="h-3.5 w-3.5" />,
            },
            {
              id: 'concession-types',
              label: tr('Concession Types', 'रियायत प्रकार'),
              icon: <Percent className="h-3.5 w-3.5" />,
            },
            {
              id: 'receipt-setup',
              label: tr('Receipt Setup', 'रसीद सेटअप'),
              icon: <Receipt className="h-3.5 w-3.5" />,
            },
          ]}
        />
      </div>

      {subTab === 'payment-modes' && (
        <VFCard
          className="flex-1 min-h-0 flex flex-col"
          title={tr('Payment Mode Master', 'भुगतान माध्यम मास्टर')}
          description={tr(
            'Configure accepted fee payment methods and reference number requirements.',
            'शुल्क संग्रह के लिए स्वीकृत भुगतान माध्यम और संदर्भ संख्या नियम प्रबंधित करें।'
          )}
          actions={
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openNewPm}
            >
              {tr('Add Payment Mode', 'नया भुगतान माध्यम')}
            </VFButton>
          }
          bodyClassName="p-2 flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {paymentModesQuery.isLoading ? (
            <VFLoadingSkeleton className="h-32 w-full" />
          ) : paymentModes.length === 0 ? (
            <VFEmptyState
              title={tr('No payment modes configured', 'कोई भुगतान माध्यम नहीं')}
              description={tr(
                'Add modes like Cash, UPI QR, NEFT, or Cheque for fee collection.',
                'नकद, UPI, NEFT या चेक जैसे माध्यम जोड़ें।'
              )}
            />
          ) : (
            <VFTable containerClassName="flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Reference Required', 'संदर्भ आवश्यक')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Order', 'क्रम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell className="text-right">{tr('Actions', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {paymentModes.map((pm) => (
                  <VFTableRow key={pm.id}>
                    <VFTableCell className="font-mono text-xs font-semibold">{pm.code}</VFTableCell>
                    <VFTableCell className="font-medium text-xs">{pm.name}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={pm.requires_reference ? 'info' : 'outline'} className="rounded-[2px]">
                        {pm.requires_reference ? tr('Required', 'आवश्यक') : tr('Optional', 'वैकल्पिक')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="tabular-nums text-xs">{pm.sort_order}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={pm.active ? 'success' : 'secondary'} className="rounded-[2px]">
                        {pm.active ? tr('Active', 'सक्रिय') : tr('Inactive', 'निष्क्रिय')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <VFButton
                          size="icon"
                          variant="outline"
                          className="h-7 w-7 rounded-[4px]"
                          onClick={() => openEditPm(pm)}
                          aria-label={tr('Edit payment mode', 'संपादित करें')}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </VFButton>
                        <VFButton
                          size="icon"
                          variant="outline"
                          className="h-7 w-7 rounded-[4px] text-rose-600 hover:bg-rose-50"
                          onClick={() => setDeletingPm(pm)}
                          aria-label={tr('Delete payment mode', 'हटाएं')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </VFButton>
                      </div>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {subTab === 'concession-types' && (
        <VFCard
          className="flex-1 min-h-0 flex flex-col"
          title={tr('Concession Type Master', 'रियायत प्रकार मास्टर')}
          description={tr(
            'Define flat or percentage fee concession categories and approval rules.',
            'फ्लैट या प्रतिशत शुल्क रियायत श्रेणियाँ और अनुमोदन नियम तय करें।'
          )}
          actions={
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={openNewCt}
            >
              {tr('Add Concession Type', 'नया रियायत प्रकार')}
            </VFButton>
          }
          bodyClassName="p-2 flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          {concessionTypesQuery.isLoading ? (
            <VFLoadingSkeleton className="h-32 w-full" />
          ) : concessionTypes.length === 0 ? (
            <VFEmptyState
              title={tr('No concession types configured', 'कोई रियायत प्रकार नहीं')}
              description={tr(
                'Add categories such as Sibling Discount, Merit Scholarship, or Staff Ward.',
                'भाई-बहन छूट, मेधा छात्रवृत्ति या स्टाफ वार्ड जैसी श्रेणियाँ जोड़ें।'
              )}
            />
          ) : (
            <VFTable containerClassName="flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Name', 'नाम')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Default Value', 'डिफ़ॉल्ट मान')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Approval', 'अनुमोदन')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                  <VFTableHeaderCell className="text-right">{tr('Actions', 'कार्य')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {concessionTypes.map((ct) => (
                  <VFTableRow key={ct.id}>
                    <VFTableCell className="font-mono text-xs font-semibold">{ct.code}</VFTableCell>
                    <VFTableCell className="font-medium text-xs">{ct.name}</VFTableCell>
                    <VFTableCell>
                      <VFBadge variant="outline" className="rounded-[2px] capitalize">
                        {ct.calculation_type}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="tabular-nums text-xs">
                      {ct.calculation_type === 'percent' ? `${ct.default_value}%` : `₹${ct.default_value}`}
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={ct.requires_approval ? 'warning' : 'outline'} className="rounded-[2px]">
                        {ct.requires_approval ? tr('Approval Req.', 'अनुमोदन आवश्यक') : tr('Auto', 'स्वतः')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell>
                      <VFBadge variant={ct.active ? 'success' : 'secondary'} className="rounded-[2px]">
                        {ct.active ? tr('Active', 'सक्रिय') : tr('Inactive', 'निष्क्रिय')}
                      </VFBadge>
                    </VFTableCell>
                    <VFTableCell className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <VFButton
                          size="icon"
                          variant="outline"
                          className="h-7 w-7 rounded-[4px]"
                          onClick={() => openEditCt(ct)}
                          aria-label={tr('Edit concession type', 'संपादित करें')}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </VFButton>
                        <VFButton
                          size="icon"
                          variant="outline"
                          className="h-7 w-7 rounded-[4px] text-rose-600 hover:bg-rose-50"
                          onClick={() => setDeletingCt(ct)}
                          aria-label={tr('Delete concession type', 'हटाएं')}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </VFButton>
                      </div>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>
      )}

      {subTab === 'receipt-setup' && (
        <VFCard
          title={tr('Fee Receipt Setup', 'शुल्क रसीद सेटअप')}
          description={tr(
            'Configure receipt prefix, numbering sequence, footer terms, and print toggles.',
            'रसीद प्रीफिक्स, क्रमांक प्रारूप, फुटर शर्तें और प्रिंट विकल्प कॉन्फ़िगर करें।'
          )}
          actions={
            <VFBadge variant="info" className="font-mono rounded-[4px]">
              {tr('Sample:', 'उदाहरण:')} {liveSampleNumber}
            </VFBadge>
          }
          bodyClassName="p-3 space-y-3"
        >
          {receiptSetupQuery.isLoading ? (
            <VFLoadingSkeleton className="h-32 w-full" />
          ) : (
            <div className="space-y-3 text-xs">
              <div className="rounded-[4px] border border-border bg-slate-50/70 p-2.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('1. Numbering & Prefix', '1. क्रमांक एवं प्रीफिक्स')}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <VFInput
                    label={tr('Receipt Prefix *', 'रसीद प्रीफिक्स *')}
                    value={receiptForm.prefix}
                    onChange={(e) => setReceiptForm({ ...receiptForm, prefix: e.target.value })}
                    placeholder="RCP"
                    className="h-8 rounded-[4px] bg-white"
                  />
                  <VFInput
                    label={tr('Numbering Format *', 'क्रमांक प्रारूप *')}
                    value={receiptForm.numbering_format}
                    onChange={(e) => setReceiptForm({ ...receiptForm, numbering_format: e.target.value })}
                    placeholder="{PREFIX}-{YEAR}-{SEQ:05d}"
                    className="h-8 rounded-[4px] font-mono bg-white"
                  />
                  <VFInput
                    label={tr('Starting Number *', 'प्रारंभिक क्रमांक *')}
                    type="number"
                    min={1}
                    value={String(receiptForm.starting_number)}
                    onChange={(e) =>
                      setReceiptForm({ ...receiptForm, starting_number: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="h-8 rounded-[4px] bg-white"
                  />
                </div>
              </div>

              <div className="rounded-[4px] border border-border bg-slate-50/70 p-2.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('2. Display Toggles & Footer Terms', '2. प्रिंट विकल्प एवं फुटर शर्तें')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="p-2 rounded-[4px] border border-border bg-white">
                    <VFCheckbox
                      label={tr('Show School Logo', 'स्कूल लोगो दिखाएं')}
                      checked={receiptForm.show_logo}
                      onChange={(e) => setReceiptForm({ ...receiptForm, show_logo: e.target.checked })}
                    />
                  </div>
                  <div className="p-2 rounded-[4px] border border-border bg-white">
                    <VFCheckbox
                      label={tr('Show Authorised Signature', 'अधिकृत हस्ताक्षर दिखाएं')}
                      checked={receiptForm.show_signature}
                      onChange={(e) => setReceiptForm({ ...receiptForm, show_signature: e.target.checked })}
                    />
                  </div>
                  <div className="p-2 rounded-[4px] border border-border bg-white">
                    <VFCheckbox
                      label={tr('Show Branch Details', 'ब्रांच विवरण दिखाएं')}
                      checked={receiptForm.show_branch}
                      onChange={(e) => setReceiptForm({ ...receiptForm, show_branch: e.target.checked })}
                    />
                  </div>
                </div>
                <VFTextarea
                  label={tr('Footer Terms & Conditions', 'फुटर नियम एवं शर्तें')}
                  value={receiptForm.footer_terms}
                  onChange={(e) => setReceiptForm({ ...receiptForm, footer_terms: e.target.value })}
                  placeholder={tr(
                    'e.g. Fees once paid are non-refundable. Subject to local jurisdiction.',
                    'उदा. एक बार जमा किया गया शुल्क वापस नहीं होगा।'
                  )}
                  rows={2}
                  className="rounded-[4px] bg-white"
                />
              </div>

              <div className="rounded-[4px] border border-dashed border-primary/40 bg-white p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-primary">
                    {tr('Live Sample Receipt Preview', 'लाइव सैंपल रसीद प्रीव्यू')}
                  </span>
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-[3px] bg-slate-100 border border-border">
                    {liveSampleNumber}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-b border-border/70 py-2">
                  <div className="flex items-center gap-2">
                    {receiptForm.show_logo && (
                      <div className="h-7 w-7 rounded-[4px] border border-border bg-slate-100 flex items-center justify-center text-[10px] font-bold text-slate-600">
                        LOGO
                      </div>
                    )}
                    <div>
                      <div className="font-bold text-foreground">
                        {tr('Fee Payment Receipt', 'शुल्क भुगतान रसीद')}
                      </div>
                      {receiptForm.show_branch && (
                        <div className="text-[11px] text-muted-foreground">
                          {receiptSetupQuery.data?.branch_name || tr('Primary Campus Branch', 'मुख्य कैंपस ब्रांच')}
                        </div>
                      )}
                    </div>
                  </div>
                  {receiptForm.show_signature && (
                    <div className="text-right text-[11px] text-muted-foreground">
                      <div className="border-b border-slate-400 w-28 mb-0.5" />
                      {tr('Authorised Signatory', 'अधिकृत हस्ताक्षरकर्ता')}
                    </div>
                  )}
                </div>
                <div className="text-[11px] text-muted-foreground italic">
                  {receiptForm.footer_terms.trim() ||
                    tr('No footer terms configured.', 'कोई फुटर शर्तें कॉन्फ़िगर नहीं हैं।')}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-border">
                <VFButton
                  size="sm"
                  className="h-8 rounded-[4px]"
                  leftIcon={<Save className="h-3.5 w-3.5" />}
                  isLoading={saveReceiptMutation.isPending}
                  onClick={() => saveReceiptMutation.mutate()}
                >
                  {tr('Save Receipt Setup', 'रसीद सेटअप सहेजें')}
                </VFButton>
              </div>
            </div>
          )}
        </VFCard>
      )}

      {/* Payment Mode Drawer */}
      <VFDrawer
        isOpen={pmDrawerOpen}
        onClose={() => setPmDrawerOpen(false)}
        title={editingPm ? tr('Edit Payment Mode', 'भुगतान माध्यम संपादित करें') : tr('New Payment Mode', 'नया भुगतान माध्यम')}
        className="max-w-md"
        bodyClassName="p-3 space-y-3 text-xs"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setPmDrawerOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              isLoading={savePmMutation.isPending}
              onClick={() => savePmMutation.mutate()}
            >
              {tr('Save', 'सहेजें')}
            </VFButton>
          </div>
        }
      >
        <VFInput
          label={tr('Code *', 'कोड *')}
          value={pmForm.code}
          onChange={(e) => setPmForm({ ...pmForm, code: e.target.value })}
          placeholder="UPI_QR"
          className="h-8 rounded-[4px] font-mono uppercase"
        />
        <VFInput
          label={tr('Display Name *', 'नाम *')}
          value={pmForm.name}
          onChange={(e) => setPmForm({ ...pmForm, name: e.target.value })}
          placeholder="UPI QR Code"
          className="h-8 rounded-[4px]"
        />
        <VFInput
          label={tr('Sort Order', 'क्रम')}
          type="number"
          value={String(pmForm.sort_order)}
          onChange={(e) => setPmForm({ ...pmForm, sort_order: Number(e.target.value) || 0 })}
          className="h-8 rounded-[4px]"
        />
        <VFCheckbox
          label={tr('Requires Transaction / Cheque Reference', 'ट्रांज़ैक्शन / चेक संदर्भ आवश्यक')}
          checked={pmForm.requires_reference}
          onChange={(e) => setPmForm({ ...pmForm, requires_reference: e.target.checked })}
        />
        <VFCheckbox
          label={tr('Active for Fee Collection', 'शुल्क संग्रह के लिए सक्रिय')}
          checked={pmForm.active}
          onChange={(e) => setPmForm({ ...pmForm, active: e.target.checked })}
        />
      </VFDrawer>

      {/* Concession Type Drawer */}
      <VFDrawer
        isOpen={ctDrawerOpen}
        onClose={() => setCtDrawerOpen(false)}
        title={
          editingCt
            ? tr('Edit Concession Type', 'रियायत प्रकार संपादित करें')
            : tr('New Concession Type', 'नया रियायत प्रकार')
        }
        className="max-w-md"
        bodyClassName="p-3 space-y-3 text-xs"
        footerActions={
          <div className="flex justify-end gap-2 w-full">
            <VFButton variant="outline" size="sm" className="h-8 rounded-[4px]" onClick={() => setCtDrawerOpen(false)}>
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              size="sm"
              className="h-8 rounded-[4px]"
              isLoading={saveCtMutation.isPending}
              onClick={() => saveCtMutation.mutate()}
            >
              {tr('Save', 'सहेजें')}
            </VFButton>
          </div>
        }
      >
        <VFInput
          label={tr('Code *', 'कोड *')}
          value={ctForm.code}
          onChange={(e) => setCtForm({ ...ctForm, code: e.target.value })}
          placeholder="SIBLING"
          className="h-8 rounded-[4px] font-mono uppercase"
        />
        <VFInput
          label={tr('Name *', 'नाम *')}
          value={ctForm.name}
          onChange={(e) => setCtForm({ ...ctForm, name: e.target.value })}
          placeholder="Sibling Discount"
          className="h-8 rounded-[4px]"
        />
        <div className="grid grid-cols-2 gap-2">
          <VFSelect
            label={tr('Calculation Type', 'गणना प्रकार')}
            value={ctForm.calculation_type}
            onChange={(val) =>
              setCtForm({ ...ctForm, calculation_type: String(val) as 'flat' | 'percent' })
            }
            options={[
              { value: 'flat', label: tr('Flat (INR)', 'फ्लैट (₹)') },
              { value: 'percent', label: tr('Percent (%)', 'प्रतिशत (%)') },
            ]}
            className="h-8 rounded-[4px]"
          />
          <VFInput
            label={tr('Default Value', 'डिफ़ॉल्ट मान')}
            type="number"
            step="0.01"
            min="0"
            value={ctForm.default_value}
            onChange={(e) => setCtForm({ ...ctForm, default_value: e.target.value })}
            className="h-8 rounded-[4px]"
          />
        </div>
        <VFCheckbox
          label={tr('Requires Principal / Admin Approval', 'प्रिंसिपल / एडमिन अनुमोदन आवश्यक')}
          checked={ctForm.requires_approval}
          onChange={(e) => setCtForm({ ...ctForm, requires_approval: e.target.checked })}
        />
        <VFCheckbox
          label={tr('Active', 'सक्रिय')}
          checked={ctForm.active}
          onChange={(e) => setCtForm({ ...ctForm, active: e.target.checked })}
        />
      </VFDrawer>

      <VFConfirmDialog
        variant="danger"
        isOpen={Boolean(deletingPm)}
        onClose={() => setDeletingPm(null)}
        onConfirm={() => deletingPm && deletePmMutation.mutate(deletingPm.id)}
        title={tr('Delete Payment Mode', 'भुगतान माध्यम हटाएं')}
        description={
          deletingPm
            ? tr(`Delete payment mode "${deletingPm.name}" (${deletingPm.code})?`, `"${deletingPm.name}" को हटाएं?`)
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        isLoading={deletePmMutation.isPending}
      />

      <VFConfirmDialog
        variant="danger"
        isOpen={Boolean(deletingCt)}
        onClose={() => setDeletingCt(null)}
        onConfirm={() => deletingCt && deleteCtMutation.mutate(deletingCt.id)}
        title={tr('Delete Concession Type', 'रियायत प्रकार हटाएं')}
        description={
          deletingCt
            ? tr(`Delete concession type "${deletingCt.name}" (${deletingCt.code})?`, `"${deletingCt.name}" को हटाएं?`)
            : ''
        }
        confirmLabel={tr('Delete', 'हटाएं')}
        isLoading={deleteCtMutation.isPending}
      />
    </div>
  );
}
