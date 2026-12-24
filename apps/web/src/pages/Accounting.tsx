import { Fragment, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFConfirmDialog,
  VFDialog,
  VFDrawer,
  VFPageContainer,
  VFPageToolbar,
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
  AlertTriangle,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  RotateCcw,
  Scale,
  Trash2,
} from 'lucide-react';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';
import { AccountingPeriodsTab } from './accounting/AccountingPeriodsTab';
import { FinancialStatementsTab } from './accounting/FinancialStatementsTab';
import {
  type AccountingPeriod,
  extractAccountingError,
} from './accounting/types';

type AccountType = 'ASSET' | 'LIABILITY' | 'INCOME' | 'EXPENSE' | 'EQUITY';

type Account = {
  id: string;
  account_code: string;
  account_name: string;
  account_type: AccountType;
  balance_inr: string;
  branch_id: string | null;
  created_at: string;
};

type JournalLine = {
  id: string;
  line_number: number;
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: AccountType;
  description: string;
  debit_inr: string;
  credit_inr: string;
};

type JournalEntry = {
  id: string;
  entry_number: string;
  entry_date: string;
  description: string;
  reference: string;
  status: 'POSTED' | 'REVERSED';
  is_reversal: boolean;
  reversed_entry_id: string | null;
  reversal_entry_id: string | null;
  reversed_at: string | null;
  reversal_reason: string;
  total_debit_inr: string;
  total_credit_inr: string;
  branch_id: string | null;
  created_at: string;
  lines: JournalLine[];
};

type LedgerPosting = {
  line_id: string;
  entry_id: string;
  entry_number: string;
  entry_date: string;
  description: string;
  entry_description: string;
  reference: string;
  status: 'POSTED' | 'REVERSED';
  is_reversal: boolean;
  debit_inr: string;
  credit_inr: string;
  running_balance_inr: string;
};

type LedgerResponse = {
  account: {
    id: string;
    account_code: string;
    account_name: string;
    account_type: AccountType;
    normal_side: 'DEBIT' | 'CREDIT';
    balance_inr: string;
  };
  date_from: string | null;
  date_to: string | null;
  opening_balance_inr: string;
  total_debit_inr: string;
  total_credit_inr: string;
  closing_balance_inr: string;
  entries: LedgerPosting[];
};

type TrialBalanceRow = {
  account_id: string;
  account_code: string;
  account_name: string;
  account_type: AccountType;
  total_debit_inr: string;
  total_credit_inr: string;
  net_debit_inr: string;
  net_credit_inr: string;
};

type TrialBalanceResponse = {
  as_of: string | null;
  date_from: string | null;
  date_to: string | null;
  accounts: TrialBalanceRow[];
  totals: {
    total_debit_inr: string;
    total_credit_inr: string;
    net_debit_inr: string;
    net_credit_inr: string;
    is_balanced: boolean;
  };
};

type DraftLine = {
  key: string;
  account_id: string;
  description: string;
  debit_inr: string;
  credit_inr: string;
};

const BASE_URL = '/api/v1/accounting/';
const INPUT_CLASS =
  'h-9 w-full rounded-[4px] border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary';
const FILTER_INPUT_CLASS =
  'h-8 w-full rounded-[4px] border border-border bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary';

const ACCOUNT_TYPES: AccountType[] = ['ASSET', 'LIABILITY', 'INCOME', 'EXPENSE', 'EQUITY'];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseAmount(raw: string): number {
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
}

function formatInr(value: string | number): string {
  const num = typeof value === 'number' ? value : Number(value || 0);
  if (!Number.isFinite(num)) return '₹0.00';
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  return extractAccountingError(err, fallback);
}

function accountTypeBadgeVariant(
  type: AccountType,
): 'info' | 'warning' | 'success' | 'danger' | 'secondary' {
  switch (type) {
    case 'ASSET':
      return 'info';
    case 'LIABILITY':
      return 'warning';
    case 'INCOME':
      return 'success';
    case 'EXPENSE':
      return 'danger';
    case 'EQUITY':
      return 'secondary';
  }
}

export default function Accounting() {
  const { lang } = useTranslation();
  const membership = useGlobalStore((s) => s.activeMembership);
  const branchId = useGlobalStore((s) => s.activeBranchId);
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);

  if (!membership?.school_id) {
    return (
      <VFPageContainer>
        <VFCard className="p-6">
          <p className="text-sm text-muted-foreground">
            {tr(
              'Please select an active school to access double-entry accounting.',
              'दोहरी प्रविष्टि लेखांकन देखने के लिए कृपया एक विद्यालय चुनें।',
            )}
          </p>
        </VFCard>
      </VFPageContainer>
    );
  }

  if (membership.user_type !== 'SCHOOL_ADMIN') {
    return (
      <VFPageContainer>
        <VFCard className="p-6 border-destructive/30">
          <div className="flex items-center gap-2 text-destructive font-semibold text-sm">
            <AlertTriangle className="h-4 w-4" />
            <span>
              {tr(
                'Restricted to School Administrators only.',
                'केवल विद्यालय प्रशासकों के लिए सीमित।',
              )}
            </span>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {tr(
              'Double-entry journal, general ledger, and trial balance controls require the School Admin role.',
              'जर्नल, खाता बही और तलपट संचालन के लिए विद्यालय प्रशासक भूमिका आवश्यक है।',
            )}
          </p>
        </VFCard>
      </VFPageContainer>
    );
  }

  const scopeKey = [membership.tenant_id, membership.school_id, membership.id, branchId ?? 'none'].join('/');
  return <AccountingWorkspace key={scopeKey} scopeKey={scopeKey} />;
}

function AccountingWorkspace({ scopeKey }: { scopeKey: string }) {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => (lang === 'hi' ? hi : en);
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<string>('journal');
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null);

  // Drawer states
  const [isJournalDrawerOpen, setIsJournalDrawerOpen] = useState(false);
  const [isAccountDrawerOpen, setIsAccountDrawerOpen] = useState(false);

  // Reversal modal & confirmation state
  const [reversingEntry, setReversingEntry] = useState<JournalEntry | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [reversalDate, setReversalDate] = useState('');
  const [reversalFormError, setReversalFormError] = useState<string | null>(null);
  const [isReversalConfirmOpen, setIsReversalConfirmOpen] = useState(false);

  // Account creation form state
  const [accountCode, setAccountCode] = useState('');
  const [accountName, setAccountName] = useState('');
  const [accountType, setAccountType] = useState<AccountType>('ASSET');

  // Journal composer state
  const [entryDate, setEntryDate] = useState(todayIso);
  const [entryDescription, setEntryDescription] = useState('');
  const [entryReference, setEntryReference] = useState('');
  const [draftLines, setDraftLines] = useState<DraftLine[]>([
    { key: 'line-1', account_id: '', description: '', debit_inr: '', credit_inr: '' },
    { key: 'line-2', account_id: '', description: '', debit_inr: '', credit_inr: '' },
  ]);

  // Ledger filter state
  const [selectedLedgerAccountId, setSelectedLedgerAccountId] = useState('');
  const [ledgerDateFrom, setLedgerDateFrom] = useState('');
  const [ledgerDateTo, setLedgerDateTo] = useState('');

  // Trial Balance filter state
  const [tbAsOf, setTbAsOf] = useState('');

  // Financial Statements selected period state
  const [selectedStatementPeriodId, setSelectedStatementPeriodId] = useState('');

  // Banner feedback
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    return () => {
      queryClient.removeQueries({ queryKey: ['accounting', scopeKey] });
    };
  }, [queryClient, scopeKey]);

  const accountsQuery = useQuery({
    queryKey: ['accounting', scopeKey, 'accounts'],
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: Account[] }>(`${BASE_URL}accounts/`, { signal })).data.results,
  });

  const entriesQuery = useQuery({
    queryKey: ['accounting', scopeKey, 'entries'],
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      (await apiClient.get<{ results: JournalEntry[] }>(`${BASE_URL}entries/`, { signal })).data.results,
  });

  const effectiveLedgerAccountId =
    selectedLedgerAccountId || accountsQuery.data?.[0]?.id || '';

  const ledgerQuery = useQuery({
    queryKey: [
      'accounting',
      scopeKey,
      'ledger',
      effectiveLedgerAccountId,
      ledgerDateFrom,
      ledgerDateTo,
    ],
    retry: false,
    gcTime: 0,
    enabled: Boolean(effectiveLedgerAccountId),
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (ledgerDateFrom) params.date_from = ledgerDateFrom;
      if (ledgerDateTo) params.date_to = ledgerDateTo;
      return (
        await apiClient.get<LedgerResponse>(
          `${BASE_URL}ledger/${effectiveLedgerAccountId}/`,
          { params, signal },
        )
      ).data;
    },
  });

  const trialBalanceQuery = useQuery({
    queryKey: ['accounting', scopeKey, 'trial-balance', tbAsOf],
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const params: Record<string, string> = {};
      if (tbAsOf) params.as_of = tbAsOf;
      return (
        await apiClient.get<TrialBalanceResponse>(`${BASE_URL}trial-balance/`, {
          params,
          signal,
        })
      ).data;
    },
  });

  const periodsQuery = useQuery({
    queryKey: ['accounting', scopeKey, 'periods'],
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{ results: AccountingPeriod[] }>(`${BASE_URL}periods/`, {
          signal,
        })
      ).data.results,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['accounting', scopeKey] });
  };

  const createAccountMutation = useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<Account>(`${BASE_URL}accounts/`, {
          account_code: accountCode.trim(),
          account_name: accountName.trim(),
          account_type: accountType,
        })
      ).data,
    onSuccess: (created) => {
      setAccountCode('');
      setAccountName('');
      setIsAccountDrawerOpen(false);
      setFeedback({
        kind: 'success',
        message: tr(
          `Account ${created.account_code} - ${created.account_name} created.`,
          `खाता ${created.account_code} - ${created.account_name} बनाया गया।`,
        ),
      });
      invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        kind: 'error',
        message: extractErrorMessage(
          err,
          tr('Unable to create account.', 'खाता बनाने में त्रुटि हुई।'),
        ),
      });
    },
  });

  const postEntryMutation = useMutation({
    mutationFn: async () => {
      const payloadLines = draftLines.map((l) => ({
        account_id: l.account_id,
        description: l.description.trim(),
        debit_inr: parseAmount(l.debit_inr).toFixed(2),
        credit_inr: parseAmount(l.credit_inr).toFixed(2),
      }));
      return (
        await apiClient.post<JournalEntry>(`${BASE_URL}entries/`, {
          entry_date: entryDate,
          description: entryDescription.trim(),
          reference: entryReference.trim(),
          lines: payloadLines,
        })
      ).data;
    },
    onSuccess: (created) => {
      setEntryDescription('');
      setEntryReference('');
      setDraftLines([
        { key: `line-${Date.now()}-1`, account_id: '', description: '', debit_inr: '', credit_inr: '' },
        { key: `line-${Date.now()}-2`, account_id: '', description: '', debit_inr: '', credit_inr: '' },
      ]);
      setIsJournalDrawerOpen(false);
      setFeedback({
        kind: 'success',
        message: tr(
          `Journal entry ${created.entry_number} posted successfully.`,
          `जर्नल प्रविष्टि ${created.entry_number} सफलतापूर्वक दर्ज की गई।`,
        ),
      });
      invalidateAll();
    },
    onError: (err) => {
      setFeedback({
        kind: 'error',
        message: extractErrorMessage(
          err,
          tr('Unable to post journal entry.', 'जर्नल प्रविष्टि दर्ज करने में त्रुटि हुई।'),
        ),
      });
    },
  });

  const reverseEntryMutation = useMutation({
    mutationFn: async ({ id, reason, date }: { id: string; reason: string; date: string }) => {
      const body: Record<string, string> = { reason: reason.trim() };
      if (date) body.reversal_date = date;
      return (
        await apiClient.post<{ original_entry: JournalEntry; reversal_entry: JournalEntry }>(
          `${BASE_URL}entries/${id}/reverse/`,
          body,
        )
      ).data;
    },
    onSuccess: (res) => {
      setIsReversalConfirmOpen(false);
      setReversingEntry(null);
      setReversalReason('');
      setReversalDate('');
      setReversalFormError(null);
      setFeedback({
        kind: 'success',
        message: tr(
          `Entry ${res.original_entry.entry_number} reversed via ${res.reversal_entry.entry_number}.`,
          `प्रविष्टि ${res.original_entry.entry_number} को ${res.reversal_entry.entry_number} द्वारा उलटा गया।`,
        ),
      });
      invalidateAll();
    },
    onError: (err) => {
      const msg = extractErrorMessage(
        err,
        tr('Unable to reverse journal entry.', 'जर्नल प्रविष्टि उलटने में त्रुटि हुई।'),
      );
      setIsReversalConfirmOpen(false);
      setReversalFormError(msg);
      setFeedback({
        kind: 'error',
        message: msg,
      });
    },
  });

  const accounts = accountsQuery.data ?? [];
  const entries = entriesQuery.data ?? [];
  const periods = periodsQuery.data ?? [];

  const draftTotals = useMemo(() => {
    let debit = 0;
    let credit = 0;
    let allLinesValid = draftLines.length >= 2;
    const distinctAccounts = new Set<string>();

    for (const line of draftLines) {
      const d = parseAmount(line.debit_inr);
      const c = parseAmount(line.credit_inr);
      debit += d;
      credit += c;
      if (line.account_id) distinctAccounts.add(line.account_id);
      const singleSided = (d > 0 && c === 0) || (c > 0 && d === 0);
      if (!line.account_id || !singleSided) {
        allLinesValid = false;
      }
    }

    debit = Math.round(debit * 100) / 100;
    credit = Math.round(credit * 100) / 100;
    const difference = Math.round(Math.abs(debit - credit) * 100) / 100;
    const isBalanced = debit > 0 && debit === credit;
    const canSubmit =
      allLinesValid &&
      isBalanced &&
      distinctAccounts.size >= 2 &&
      Boolean(entryDate) &&
      Boolean(entryDescription.trim()) &&
      !postEntryMutation.isPending;

    return { debit, credit, difference, isBalanced, canSubmit };
  }, [draftLines, entryDate, entryDescription, postEntryMutation.isPending]);

  const updateDraftLine = (key: string, field: keyof DraftLine, value: string) => {
    setDraftLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        if (field === 'debit_inr' && parseAmount(value) > 0) {
          return { ...line, debit_inr: value, credit_inr: '' };
        }
        if (field === 'credit_inr' && parseAmount(value) > 0) {
          return { ...line, credit_inr: value, debit_inr: '' };
        }
        return { ...line, [field]: value };
      }),
    );
  };

  const addDraftLine = () => {
    setDraftLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length + 1}`,
        account_id: '',
        description: '',
        debit_inr: '',
        credit_inr: '',
      },
    ]);
  };

  const removeDraftLine = (key: string) => {
    setDraftLines((prev) => (prev.length > 2 ? prev.filter((l) => l.key !== key) : prev));
  };

  const accountTypeLabel = (type: AccountType) => {
    const map: Record<AccountType, [string, string]> = {
      ASSET: ['Asset', 'संपत्ति'],
      LIABILITY: ['Liability', 'देयता'],
      INCOME: ['Income', 'आय'],
      EXPENSE: ['Expense', 'व्यय'],
      EQUITY: ['Equity', 'पूंजी'],
    };
    return tr(map[type][0], map[type][1]);
  };

  const tabItems = [
    {
      id: 'journal',
      label: tr('Journal Entries', 'जर्नल प्रविष्टियाँ'),
      icon: <BookOpen className="h-4 w-4" />,
      badge: entries.length,
      content: null,
    },
    {
      id: 'ledger',
      label: tr('General Ledger', 'खाता बही'),
      icon: <FileSpreadsheet className="h-4 w-4" />,
      content: null,
    },
    {
      id: 'trial-balance',
      label: tr('Trial Balance', 'तलपट'),
      icon: <Scale className="h-4 w-4" />,
      content: null,
    },
    {
      id: 'accounts',
      label: tr('Chart of Accounts', 'खाता सूची'),
      badge: accounts.length,
      content: null,
    },
    {
      id: 'periods',
      label: tr('Accounting Periods', 'लेखांकन अवधियाँ'),
      icon: <Calendar className="h-4 w-4" />,
      badge: periods.length,
      content: null,
    },
    {
      id: 'statements',
      label: tr('Financial Statements', 'वित्तीय विवरण'),
      icon: <BarChart3 className="h-4 w-4" />,
      content: null,
    },
  ];

  const hasQueryError =
    accountsQuery.isError || entriesQuery.isError || trialBalanceQuery.isError;

  return (
    <VFPageContainer className="overflow-hidden p-0 space-y-0">
      <VFTabs
        items={tabItems}
        activeTabId={activeTab}
        onTabChange={setActiveTab}
        variant="top-bar"
        className="shrink-0"
        rightActions={
          <VFButton
            variant="outline"
            size="sm"
            className="h-8 rounded-[4px]"
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={invalidateAll}
          >
            {tr('Refresh', 'रीलोड')}
          </VFButton>
        }
      />

      {(feedback || hasQueryError) && (
        <div className="shrink-0 px-3 pt-3 space-y-2">
          {feedback && (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={
                feedback.kind === 'error'
                  ? 'rounded-[4px] border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive'
                  : 'rounded-[4px] border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm text-primary'
              }
            >
              {feedback.message}
            </div>
          )}

          {hasQueryError && (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
            >
              {extractErrorMessage(
                accountsQuery.error || entriesQuery.error || trialBalanceQuery.error,
                tr(
                  'Failed to load accounting data. Verify School Admin access and branch selection.',
                  'लेखांकन डेटा लोड करने में विफल। विद्यालय प्रशासक अनुमति और शाखा चयन जाँचें।',
                ),
              )}
            </div>
          )}
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar p-3 space-y-3" role="tabpanel">
        {activeTab === 'journal' && (
          <div className="space-y-3">
            <VFPageToolbar>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-foreground">
                  {tr('Posted Journal Entries', 'दर्ज जर्नल प्रविष्टियाँ')}
                </h2>
                <span className="text-xs text-muted-foreground">
                  ({entries.length} {tr('entries', 'प्रविष्टियाँ')})
                </span>
              </div>
              <VFButton
                type="button"
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setFeedback(null);
                  setIsJournalDrawerOpen(true);
                }}
              >
                {tr('New Journal Entry', 'नई जर्नल प्रविष्टि')}
              </VFButton>
            </VFPageToolbar>

            <VFCard className="p-0 overflow-hidden">
              {entriesQuery.isLoading ? (
                <div className="p-6 text-sm text-muted-foreground">
                  {tr('Loading journal entries...', 'जर्नल प्रविष्टियाँ लोड हो रही हैं...')}
                </div>
              ) : entries.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  {tr('No journal entries posted for this branch yet.', 'इस शाखा के लिए अभी कोई जर्नल प्रविष्टि नहीं है।')}
                </div>
              ) : (
                <VFTable>
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Entry #', 'संख्या')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Date', 'तिथि')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Description', 'विवरण')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
                      <VFTableHeaderCell className="text-right">{tr('Amount', 'राशि')}</VFTableHeaderCell>
                      <VFTableHeaderCell className="text-right">{tr('Actions', 'कार्य')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {entries.map((entry) => {
                      const isExpanded = expandedEntryId === entry.id;
                      const canReverse = entry.status === 'POSTED' && !entry.is_reversal;
                      return (
                        <Fragment key={entry.id}>
                          <VFTableRow>
                            <VFTableCell className="font-mono text-xs font-semibold">
                              {entry.entry_number}
                            </VFTableCell>
                            <VFTableCell className="text-xs">{entry.entry_date}</VFTableCell>
                            <VFTableCell>
                              <div className="text-sm font-medium text-foreground">
                                {entry.description}
                              </div>
                              {entry.reference && (
                                <div className="text-xs text-muted-foreground">
                                  {tr('Ref:', 'संदर्भ:')} {entry.reference}
                                </div>
                              )}
                              {entry.reversal_reason && (
                                <div className="text-xs text-amber-700">
                                  {tr('Reversed:', 'उलटा गया:')} {entry.reversal_reason}
                                </div>
                              )}
                            </VFTableCell>
                            <VFTableCell>
                              <div className="flex items-center gap-1.5">
                                <VFBadge variant={entry.status === 'POSTED' ? 'success' : 'warning'}>
                                  {entry.status === 'POSTED'
                                    ? tr('Posted', 'दर्ज')
                                    : tr('Reversed', 'उलटा हुआ')}
                                </VFBadge>
                                {entry.is_reversal && (
                                  <VFBadge variant="secondary">
                                    {tr('Reversal', 'प्रति-प्रविष्टि')}
                                  </VFBadge>
                                )}
                              </div>
                            </VFTableCell>
                            <VFTableCell className="text-right font-mono text-sm">
                              {formatInr(entry.total_debit_inr)}
                            </VFTableCell>
                            <VFTableCell className="text-right">
                              <div className="inline-flex items-center gap-2">
                                <VFButton
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    setExpandedEntryId(isExpanded ? null : entry.id)
                                  }
                                >
                                  {isExpanded ? tr('Hide', 'छिपाएँ') : tr('Lines', 'पंक्तियाँ')}
                                </VFButton>
                                {canReverse && (
                                  <VFButton
                                    variant="danger"
                                    size="sm"
                                    leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                                    onClick={() => {
                                      setReversingEntry(entry);
                                      setReversalReason('');
                                      setReversalDate(todayIso());
                                      setReversalFormError(null);
                                      setIsReversalConfirmOpen(false);
                                    }}
                                  >
                                    {tr('Reverse', 'उलटें')}
                                  </VFButton>
                                )}
                              </div>
                            </VFTableCell>
                          </VFTableRow>

                          {isExpanded && (
                            <VFTableRow key={`${entry.id}-lines`}>
                              <VFTableCell colSpan={6} className="bg-muted/20 p-4">
                                <div className="border border-border rounded-[4px] overflow-hidden bg-background">
                                  <VFTable>
                                    <VFTableHead>
                                      <VFTableRow>
                                        <VFTableHeaderCell>#</VFTableHeaderCell>
                                        <VFTableHeaderCell>{tr('Account', 'खाता')}</VFTableHeaderCell>
                                        <VFTableHeaderCell>{tr('Memo', 'टिप्पणी')}</VFTableHeaderCell>
                                        <VFTableHeaderCell className="text-right">{tr('Debit', 'डेबिट')}</VFTableHeaderCell>
                                        <VFTableHeaderCell className="text-right">{tr('Credit', 'क्रेडिट')}</VFTableHeaderCell>
                                      </VFTableRow>
                                    </VFTableHead>
                                    <VFTableBody>
                                      {entry.lines.map((line) => (
                                        <VFTableRow key={line.id}>
                                          <VFTableCell className="text-xs font-mono">{line.line_number}</VFTableCell>
                                          <VFTableCell className="text-xs">
                                            <span className="font-mono font-semibold">{line.account_code}</span>{' '}
                                            {line.account_name}
                                          </VFTableCell>
                                          <VFTableCell className="text-xs text-muted-foreground">
                                            {line.description || '—'}
                                          </VFTableCell>
                                          <VFTableCell className="text-right font-mono text-xs">
                                            {Number(line.debit_inr) > 0 ? formatInr(line.debit_inr) : '—'}
                                          </VFTableCell>
                                          <VFTableCell className="text-right font-mono text-xs">
                                            {Number(line.credit_inr) > 0 ? formatInr(line.credit_inr) : '—'}
                                          </VFTableCell>
                                        </VFTableRow>
                                      ))}
                                    </VFTableBody>
                                  </VFTable>
                                </div>
                              </VFTableCell>
                            </VFTableRow>
                          )}
                        </Fragment>
                      );
                    })}
                  </VFTableBody>
                </VFTable>
              )}
            </VFCard>
          </div>
        )}

        {activeTab === 'ledger' && (
          <div className="space-y-4">
            <VFPageToolbar className="sm:items-end">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end w-full">
                <label className="grid gap-1 text-xs font-medium md:col-span-2">
                  {tr('Account', 'खाता')}
                  <select
                    value={effectiveLedgerAccountId}
                    onChange={(e) => setSelectedLedgerAccountId(e.target.value)}
                    className={FILTER_INPUT_CLASS}
                  >
                    {accounts.length === 0 && (
                      <option value="">{tr('No accounts available', 'कोई खाता उपलब्ध नहीं')}</option>
                    )}
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.account_code} — {acc.account_name} ({accountTypeLabel(acc.account_type)})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-medium">
                  {tr('From Date', 'आरंभ तिथि')}
                  <input
                    type="date"
                    value={ledgerDateFrom}
                    onChange={(e) => setLedgerDateFrom(e.target.value)}
                    className={FILTER_INPUT_CLASS}
                  />
                </label>
                <div className="flex items-end gap-2">
                  <label className="grid gap-1 text-xs font-medium flex-1 min-w-0">
                    {tr('To Date', 'अंतिम तिथि')}
                    <input
                      type="date"
                      value={ledgerDateTo}
                      onChange={(e) => setLedgerDateTo(e.target.value)}
                      className={FILTER_INPUT_CLASS}
                    />
                  </label>
                  {(ledgerDateFrom || ledgerDateTo) && (
                    <VFButton
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setLedgerDateFrom('');
                        setLedgerDateTo('');
                      }}
                    >
                      {tr('Clear', 'हटाएँ')}
                    </VFButton>
                  )}
                </div>
              </div>
            </VFPageToolbar>

            {ledgerQuery.data && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <VFStatCard
                    title={tr('Opening Balance', 'प्रारंभिक शेष')}
                    value={formatInr(ledgerQuery.data.opening_balance_inr)}
                    accentColor="blue"
                  />
                  <VFStatCard
                    title={tr('Period Debits', 'अवधि डेबिट')}
                    value={formatInr(ledgerQuery.data.total_debit_inr)}
                    accentColor="emerald"
                  />
                  <VFStatCard
                    title={tr('Period Credits', 'अवधि क्रेडिट')}
                    value={formatInr(ledgerQuery.data.total_credit_inr)}
                    accentColor="amber"
                  />
                  <VFStatCard
                    title={tr('Closing Balance', 'अंतिम शेष')}
                    value={formatInr(ledgerQuery.data.closing_balance_inr)}
                    accentColor="indigo"
                  />
                </div>

                <VFCard className="p-0 overflow-hidden">
                  <div className="px-5 py-3 border-b border-border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold">
                        {ledgerQuery.data.account.account_code}
                      </span>
                      <span className="text-sm font-bold">
                        {ledgerQuery.data.account.account_name}
                      </span>
                      <VFBadge variant={accountTypeBadgeVariant(ledgerQuery.data.account.account_type)}>
                        {accountTypeLabel(ledgerQuery.data.account.account_type)}
                      </VFBadge>
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {tr('Normal Side:', 'सामान्य पक्ष:')} {ledgerQuery.data.account.normal_side}
                    </span>
                  </div>

                  {ledgerQuery.data.entries.length === 0 ? (
                    <div className="p-6 text-sm text-muted-foreground">
                      {tr('No ledger postings for this period.', 'इस अवधि के लिए कोई खाता बही प्रविष्टि नहीं है।')}
                    </div>
                  ) : (
                    <VFTable>
                      <VFTableHead>
                        <VFTableRow>
                          <VFTableHeaderCell>{tr('Date', 'तिथि')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{tr('Entry #', 'संख्या')}</VFTableHeaderCell>
                          <VFTableHeaderCell>{tr('Description', 'विवरण')}</VFTableHeaderCell>
                          <VFTableHeaderCell className="text-right">{tr('Debit', 'डेबिट')}</VFTableHeaderCell>
                          <VFTableHeaderCell className="text-right">{tr('Credit', 'क्रेडिट')}</VFTableHeaderCell>
                          <VFTableHeaderCell className="text-right">{tr('Running Balance', 'चालू शेष')}</VFTableHeaderCell>
                        </VFTableRow>
                      </VFTableHead>
                      <VFTableBody>
                        {ledgerQuery.data.entries.map((row) => (
                          <VFTableRow key={row.line_id}>
                            <VFTableCell className="text-xs">{row.entry_date}</VFTableCell>
                            <VFTableCell className="font-mono text-xs">{row.entry_number}</VFTableCell>
                            <VFTableCell className="text-sm">
                              {row.description}
                              {row.is_reversal && (
                                <VFBadge variant="secondary" className="ml-2">
                                  {tr('Reversal', 'प्रति-प्रविष्टि')}
                                </VFBadge>
                              )}
                            </VFTableCell>
                            <VFTableCell className="text-right font-mono text-xs">
                              {Number(row.debit_inr) > 0 ? formatInr(row.debit_inr) : '—'}
                            </VFTableCell>
                            <VFTableCell className="text-right font-mono text-xs">
                              {Number(row.credit_inr) > 0 ? formatInr(row.credit_inr) : '—'}
                            </VFTableCell>
                            <VFTableCell className="text-right font-mono text-xs font-semibold">
                              {formatInr(row.running_balance_inr)}
                            </VFTableCell>
                          </VFTableRow>
                        ))}
                      </VFTableBody>
                    </VFTable>
                  )}
                </VFCard>
              </>
            )}
          </div>
        )}

        {activeTab === 'trial-balance' && (
          <div className="space-y-4">
            <VFPageToolbar className="sm:items-end">
              <label className="grid gap-1 text-xs font-medium w-52">
                {tr('As Of Date', 'तिथि तक')}
                <input
                  type="date"
                  value={tbAsOf}
                  onChange={(e) => setTbAsOf(e.target.value)}
                  className={FILTER_INPUT_CLASS}
                />
              </label>
              <div className="flex items-center gap-3">
                {trialBalanceQuery.data && (
                  <VFBadge
                    variant={trialBalanceQuery.data.totals.is_balanced ? 'success' : 'danger'}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                    {trialBalanceQuery.data.totals.is_balanced
                      ? tr('Trial Balance Balanced', 'तलपट संतुलित है')
                      : tr('Out of Balance', 'असंतुलित')}
                  </VFBadge>
                )}
                {tbAsOf && (
                  <VFButton variant="outline" size="sm" onClick={() => setTbAsOf('')}>
                    {tr('Clear Date', 'तिथि हटाएँ')}
                  </VFButton>
                )}
              </div>
            </VFPageToolbar>

            {trialBalanceQuery.data && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <VFStatCard
                    title={tr('Total Debits', 'कुल डेबिट')}
                    value={formatInr(trialBalanceQuery.data.totals.total_debit_inr)}
                    accentColor="blue"
                  />
                  <VFStatCard
                    title={tr('Total Credits', 'कुल क्रेडिट')}
                    value={formatInr(trialBalanceQuery.data.totals.total_credit_inr)}
                    accentColor="emerald"
                  />
                  <VFStatCard
                    title={tr('Net Debit Column', 'शुद्ध डेबिट')}
                    value={formatInr(trialBalanceQuery.data.totals.net_debit_inr)}
                    accentColor="indigo"
                  />
                  <VFStatCard
                    title={tr('Net Credit Column', 'शुद्ध क्रेडिट')}
                    value={formatInr(trialBalanceQuery.data.totals.net_credit_inr)}
                    accentColor="purple"
                  />
                </div>

                <VFCard className="p-0 overflow-hidden">
                  <VFTable>
                    <VFTableHead>
                      <VFTableRow>
                        <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Account Name', 'खाता नाम')}</VFTableHeaderCell>
                        <VFTableHeaderCell>{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                        <VFTableHeaderCell className="text-right">{tr('Total Debit', 'कुल डेबिट')}</VFTableHeaderCell>
                        <VFTableHeaderCell className="text-right">{tr('Total Credit', 'कुल क्रेडिट')}</VFTableHeaderCell>
                        <VFTableHeaderCell className="text-right">{tr('Net Debit', 'शुद्ध डेबिट')}</VFTableHeaderCell>
                        <VFTableHeaderCell className="text-right">{tr('Net Credit', 'शुद्ध क्रेडिट')}</VFTableHeaderCell>
                      </VFTableRow>
                    </VFTableHead>
                    <VFTableBody>
                      {trialBalanceQuery.data.accounts.map((row) => (
                        <VFTableRow key={row.account_id}>
                          <VFTableCell className="font-mono text-xs font-semibold">
                            {row.account_code}
                          </VFTableCell>
                          <VFTableCell className="text-sm">{row.account_name}</VFTableCell>
                          <VFTableCell>
                            <VFBadge variant={accountTypeBadgeVariant(row.account_type)}>
                              {accountTypeLabel(row.account_type)}
                            </VFBadge>
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs">
                            {formatInr(row.total_debit_inr)}
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs">
                            {formatInr(row.total_credit_inr)}
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs font-semibold">
                            {Number(row.net_debit_inr) > 0 ? formatInr(row.net_debit_inr) : '—'}
                          </VFTableCell>
                          <VFTableCell className="text-right font-mono text-xs font-semibold">
                            {Number(row.net_credit_inr) > 0 ? formatInr(row.net_credit_inr) : '—'}
                          </VFTableCell>
                        </VFTableRow>
                      ))}
                      <VFTableRow className="bg-muted/40 font-bold">
                        <VFTableCell colSpan={3} className="text-sm font-bold">
                          {tr('Grand Totals', 'महायोग')}
                        </VFTableCell>
                        <VFTableCell className="text-right font-mono text-xs font-bold">
                          {formatInr(trialBalanceQuery.data.totals.total_debit_inr)}
                        </VFTableCell>
                        <VFTableCell className="text-right font-mono text-xs font-bold">
                          {formatInr(trialBalanceQuery.data.totals.total_credit_inr)}
                        </VFTableCell>
                        <VFTableCell className="text-right font-mono text-xs font-bold">
                          {formatInr(trialBalanceQuery.data.totals.net_debit_inr)}
                        </VFTableCell>
                        <VFTableCell className="text-right font-mono text-xs font-bold">
                          {formatInr(trialBalanceQuery.data.totals.net_credit_inr)}
                        </VFTableCell>
                      </VFTableRow>
                    </VFTableBody>
                  </VFTable>
                </VFCard>
              </>
            )}
          </div>
        )}

        {activeTab === 'accounts' && (
          <div className="space-y-3">
            <VFPageToolbar>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold text-foreground">
                  {tr('Chart of Accounts', 'खाता सूची')}
                </h2>
                <span className="text-xs text-muted-foreground">
                  ({accounts.length} {tr('accounts', 'खाते')})
                </span>
              </div>
              <VFButton
                type="button"
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => {
                  setFeedback(null);
                  setIsAccountDrawerOpen(true);
                }}
              >
                {tr('Add Account', 'खाता जोड़ें')}
              </VFButton>
            </VFPageToolbar>

            <VFCard className="p-0 overflow-hidden">
              {accounts.length === 0 ? (
                <div className="p-6 text-sm text-muted-foreground">
                  {tr('No accounts configured for this branch yet.', 'इस शाखा के लिए अभी कोई खाता नहीं बनाया गया है।')}
                </div>
              ) : (
                <VFTable>
                  <VFTableHead>
                    <VFTableRow>
                      <VFTableHeaderCell>{tr('Code', 'कोड')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Account Name', 'खाता नाम')}</VFTableHeaderCell>
                      <VFTableHeaderCell>{tr('Type', 'प्रकार')}</VFTableHeaderCell>
                      <VFTableHeaderCell className="text-right">{tr('Current Balance', 'वर्तमान शेष')}</VFTableHeaderCell>
                      <VFTableHeaderCell className="text-right">{tr('Ledger', 'खाता बही')}</VFTableHeaderCell>
                    </VFTableRow>
                  </VFTableHead>
                  <VFTableBody>
                    {accounts.map((acc) => (
                      <VFTableRow key={acc.id}>
                        <VFTableCell className="font-mono text-xs font-semibold">
                          {acc.account_code}
                        </VFTableCell>
                        <VFTableCell className="text-sm font-medium">{acc.account_name}</VFTableCell>
                        <VFTableCell>
                          <VFBadge variant={accountTypeBadgeVariant(acc.account_type)}>
                            {accountTypeLabel(acc.account_type)}
                          </VFBadge>
                        </VFTableCell>
                        <VFTableCell className="text-right font-mono text-sm">
                          {formatInr(acc.balance_inr)}
                        </VFTableCell>
                        <VFTableCell className="text-right">
                          <VFButton
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedLedgerAccountId(acc.id);
                              setActiveTab('ledger');
                            }}
                          >
                            {tr('View Ledger', 'बही देखें')}
                          </VFButton>
                        </VFTableCell>
                      </VFTableRow>
                    ))}
                  </VFTableBody>
                </VFTable>
              )}
            </VFCard>
          </div>
        )}

        {activeTab === 'periods' && (
          <AccountingPeriodsTab
            lang={lang}
            periods={periods}
            isLoading={periodsQuery.isLoading}
            isError={periodsQuery.isError}
            error={periodsQuery.error}
            onRefresh={invalidateAll}
            onFeedback={setFeedback}
            onOpenStatements={(periodId) => {
              setSelectedStatementPeriodId(periodId);
              setActiveTab('statements');
            }}
          />
        )}

        {activeTab === 'statements' && (
          <FinancialStatementsTab
            scopeKey={scopeKey}
            lang={lang}
            periods={periods}
            selectedPeriodId={selectedStatementPeriodId}
            onSelectPeriodId={setSelectedStatementPeriodId}
          />
        )}
      </div>

      {/* Journal Entry Composer Drawer */}
      <VFDrawer
        isOpen={isJournalDrawerOpen}
        onClose={() => {
          if (postEntryMutation.isPending) return;
          setIsJournalDrawerOpen(false);
        }}
        title={tr('Post Balanced Journal Entry', 'संतुलित जर्नल प्रविष्टि दर्ज करें')}
        description={tr(
          'Total debits must equal total credits across at least two distinct accounts.',
          'कम से कम दो अलग खातों में कुल डेबिट और कुल क्रेडिट बराबर होना चाहिए।',
        )}
        className="max-w-2xl"
        bodyClassName="p-4 space-y-4"
        headerActions={
          <VFBadge variant={draftTotals.isBalanced ? 'success' : 'warning'}>
            {draftTotals.isBalanced
              ? tr('Balanced', 'संतुलित')
              : tr(
                  `Out of balance by ${formatInr(draftTotals.difference)}`,
                  `असंतुलन: ${formatInr(draftTotals.difference)}`,
                )}
          </VFBadge>
        }
        footerActions={
          <>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-mono">
                {tr('Total Debit:', 'कुल डेबिट:')}{' '}
                <strong>{formatInr(draftTotals.debit)}</strong>
              </span>
              <span className="font-mono">
                {tr('Total Credit:', 'कुल क्रेडिट:')}{' '}
                <strong>{formatInr(draftTotals.credit)}</strong>
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <VFButton
                type="button"
                variant="outline"
                size="sm"
                disabled={postEntryMutation.isPending}
                onClick={() => setIsJournalDrawerOpen(false)}
              >
                {tr('Cancel', 'रद्द करें')}
              </VFButton>
              <VFButton
                type="submit"
                form="journal-entry-form"
                variant="primary"
                size="sm"
                disabled={!draftTotals.canSubmit}
                isLoading={postEntryMutation.isPending}
              >
                {tr('Post Journal Entry', 'जर्नल दर्ज करें')}
              </VFButton>
            </div>
          </>
        }
      >
        {accounts.length < 2 && (
          <div className="rounded-[4px] border border-amber-300 bg-amber-50/70 px-3 py-2 text-xs text-amber-800">
            {tr(
              'Create at least two accounts in Chart of Accounts before posting a journal entry.',
              'जर्नल प्रविष्टि दर्ज करने से पहले खाता सूची में कम से कम दो खाते बनाएँ।',
            )}
          </div>
        )}

        <form
          id="journal-entry-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draftTotals.canSubmit) return;
            setFeedback(null);
            postEntryMutation.mutate();
          }}
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="grid gap-1 text-xs font-medium text-foreground">
              {tr('Entry Date', 'प्रविष्टि तिथि')}
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-foreground">
              {tr('Description', 'विवरण')}
              <input
                type="text"
                required
                maxLength={255}
                placeholder={tr('e.g. Monthly fee collection', 'उदा. मासिक शुल्क संग्रह')}
                value={entryDescription}
                onChange={(e) => setEntryDescription(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-foreground">
              {tr('Reference (Optional)', 'संदर्भ (वैकल्पिक)')}
              <input
                type="text"
                maxLength={100}
                placeholder={tr('Voucher / Receipt #', 'वाउचर / रसीद संख्या')}
                value={entryReference}
                onChange={(e) => setEntryReference(e.target.value)}
                className={INPUT_CLASS}
              />
            </label>
          </div>

          <div className="border border-border rounded-[4px] overflow-x-auto">
            <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{tr('Account', 'खाता')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{tr('Line Memo', 'टिप्पणी')}</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-32">{tr('Debit (₹)', 'डेबिट (₹)')}</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-32">{tr('Credit (₹)', 'क्रेडिट (₹)')}</VFTableHeaderCell>
                  <VFTableHeaderCell className="w-10" />
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {draftLines.map((line) => (
                  <VFTableRow key={line.key}>
                    <VFTableCell>
                      <select
                        required
                        value={line.account_id}
                        onChange={(e) => updateDraftLine(line.key, 'account_id', e.target.value)}
                        className={INPUT_CLASS}
                      >
                        <option value="">{tr('Select account...', 'खाता चुनें...')}</option>
                        {accounts.map((acc) => (
                          <option key={acc.id} value={acc.id}>
                            {acc.account_code} — {acc.account_name} ({accountTypeLabel(acc.account_type)})
                          </option>
                        ))}
                      </select>
                    </VFTableCell>
                    <VFTableCell>
                      <input
                        type="text"
                        maxLength={255}
                        value={line.description}
                        onChange={(e) => updateDraftLine(line.key, 'description', e.target.value)}
                        placeholder={tr('Optional line note', 'वैकल्पिक टिप्पणी')}
                        className={INPUT_CLASS}
                      />
                    </VFTableCell>
                    <VFTableCell>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.debit_inr}
                        onChange={(e) => updateDraftLine(line.key, 'debit_inr', e.target.value)}
                        placeholder="0.00"
                        className={INPUT_CLASS + ' text-right font-mono'}
                      />
                    </VFTableCell>
                    <VFTableCell>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={line.credit_inr}
                        onChange={(e) => updateDraftLine(line.key, 'credit_inr', e.target.value)}
                        placeholder="0.00"
                        className={INPUT_CLASS + ' text-right font-mono'}
                      />
                    </VFTableCell>
                    <VFTableCell>
                      <VFButton
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={draftLines.length <= 2}
                        onClick={() => removeDraftLine(line.key)}
                        aria-label={tr('Remove line', 'पंक्ति हटाएँ')}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </VFButton>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          </div>

          <div className="flex items-center justify-between pt-1">
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={addDraftLine}
            >
              {tr('Add Line', 'पंक्ति जोड़ें')}
            </VFButton>
          </div>
        </form>
      </VFDrawer>

      {/* Add Ledger Account Drawer */}
      <VFDrawer
        isOpen={isAccountDrawerOpen}
        onClose={() => {
          if (createAccountMutation.isPending) return;
          setIsAccountDrawerOpen(false);
        }}
        title={tr('Add Ledger Account', 'नया खाता जोड़ें')}
        description={tr(
          'Create a new account in your branch chart of accounts.',
          'अपनी शाखा की खाता सूची में नया खाता बनाएँ।',
        )}
        className="max-w-lg"
        bodyClassName="p-4 space-y-4"
        footerActions={
          <>
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={createAccountMutation.isPending}
              onClick={() => setIsAccountDrawerOpen(false)}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="account-create-form"
              variant="primary"
              size="sm"
              isLoading={createAccountMutation.isPending}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
            >
              {tr('Create Account', 'खाता बनाएँ')}
            </VFButton>
          </>
        }
      >
        <form
          id="account-create-form"
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!accountCode.trim() || !accountName.trim()) return;
            setFeedback(null);
            createAccountMutation.mutate();
          }}
        >
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Account Code', 'खाता कोड')}
            <input
              type="text"
              required
              maxLength={50}
              placeholder="1001"
              value={accountCode}
              onChange={(e) => setAccountCode(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Account Name', 'खाता नाम')}
            <input
              type="text"
              required
              maxLength={150}
              placeholder={tr('Cash in Hand', 'नकद खाता')}
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              className={INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Account Type', 'खाता प्रकार')}
            <select
              value={accountType}
              onChange={(e) => setAccountType(e.target.value as AccountType)}
              className={INPUT_CLASS}
            >
              {ACCOUNT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {accountTypeLabel(type)}
                </option>
              ))}
            </select>
          </label>
        </form>
      </VFDrawer>

      {/* Journal Entry Reversal Details Dialog */}
      <VFDialog
        isOpen={Boolean(reversingEntry) && !isReversalConfirmOpen}
        onClose={() => {
          if (reverseEntryMutation.isPending) return;
          setReversingEntry(null);
          setReversalFormError(null);
        }}
        title={tr('Reverse Journal Entry', 'जर्नल प्रविष्टि उलटें')}
        description={
          reversingEntry
            ? tr(
                `Create a counter-balancing reversal for ${reversingEntry.entry_number} (${formatInr(reversingEntry.total_debit_inr)}).`,
                `${reversingEntry.entry_number} (${formatInr(reversingEntry.total_debit_inr)}) के लिए प्रति-प्रविष्टि बनाएँ।`,
              )
            : undefined
        }
        footerActions={
          <>
            <VFButton
              type="button"
              variant="outline"
              size="sm"
              disabled={reverseEntryMutation.isPending}
              onClick={() => {
                setReversingEntry(null);
                setReversalFormError(null);
              }}
            >
              {tr('Cancel', 'रद्द करें')}
            </VFButton>
            <VFButton
              type="submit"
              form="journal-reversal-form"
              variant="danger"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
            >
              {tr('Reverse Entry', 'प्रविष्टि उलटें')}
            </VFButton>
          </>
        }
      >
        <form
          id="journal-reversal-form"
          className="space-y-3"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!reversingEntry) return;
            if (!reversalReason.trim()) {
              setReversalFormError(
                tr('A reversal reason is required.', 'उलटने का कारण अनिवार्य है।'),
              );
              return;
            }
            if (reversalDate && reversalDate < reversingEntry.entry_date) {
              setReversalFormError(
                tr(
                  'Reversal date cannot be earlier than the original entry date.',
                  'उलटने की तिथि मूल प्रविष्टि तिथि से पहले नहीं हो सकती।',
                ),
              );
              return;
            }
            setReversalFormError(null);
            setIsReversalConfirmOpen(true);
          }}
        >
          {reversalFormError && (
            <div
              role="alert"
              className="rounded-[4px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {reversalFormError}
            </div>
          )}
          <div className="rounded-[4px] border border-amber-300 bg-amber-50/70 p-3 text-xs text-amber-800">
            {tr(
              'Reversing a posted journal entry permanently marks it as REVERSED and posts an equal-and-opposite entry.',
              'दर्ज जर्नल प्रविष्टि को उलटने पर यह स्थायी रूप से उलटा हुआ चिह्नित हो जाती है और समान विपरीत प्रविष्टि दर्ज होती है।',
            )}
          </div>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Reversal Reason (Required)', 'उलटने का कारण (अनिवार्य)')}
            <input
              type="text"
              required
              maxLength={255}
              value={reversalReason}
              onChange={(e) => {
                setReversalReason(e.target.value);
                if (reversalFormError) setReversalFormError(null);
              }}
              placeholder={tr(
                'Explain why this entry is being reversed',
                'प्रविष्टि उलटने का कारण लिखें',
              )}
              className={INPUT_CLASS}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-foreground">
            {tr('Reversal Date', 'उलटने की तिथि')}
            <input
              type="date"
              min={reversingEntry?.entry_date}
              value={reversalDate}
              onChange={(e) => {
                setReversalDate(e.target.value);
                if (reversalFormError) setReversalFormError(null);
              }}
              className={INPUT_CLASS}
            />
          </label>
        </form>
      </VFDialog>

      {/* Irreversible Journal Entry Reversal Confirmation Dialog */}
      <VFConfirmDialog
        isOpen={Boolean(reversingEntry) && isReversalConfirmOpen}
        onClose={() => {
          if (reverseEntryMutation.isPending) return;
          setIsReversalConfirmOpen(false);
        }}
        onConfirm={() => {
          if (!reversingEntry || !reversalReason.trim()) return;
          setFeedback(null);
          reverseEntryMutation.mutate({
            id: reversingEntry.id,
            reason: reversalReason,
            date: reversalDate,
          });
        }}
        title={tr('Confirm Journal Entry Reversal', 'जर्नल प्रविष्टि उलटने की पुष्टि करें')}
        description={
          reversingEntry
            ? tr(
                `Permanently reverse ${reversingEntry.entry_number} (${formatInr(reversingEntry.total_debit_inr)}) with reason "${reversalReason.trim()}"?`,
                `क्या आप "${reversalReason.trim()}" कारण के साथ ${reversingEntry.entry_number} (${formatInr(reversingEntry.total_debit_inr)}) को स्थायी रूप से उलटना चाहते हैं?`,
              )
            : ''
        }
        confirmLabel={tr('Confirm Reversal', 'पुष्टि करें')}
        cancelLabel={tr('Back', 'वापस')}
        variant="danger"
        isLoading={reverseEntryMutation.isPending}
      />
    </VFPageContainer>
  );
}
