import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFInput,
  VFLoadingTable,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from '../../hooks/useTranslation';
import {
  LibraryReportsView,
  type LibraryBookRow,
  type LibraryFineRow,
  type LibraryLoanRow,
} from './LibrarySubViews';

const base = '/operations/library/';

type ReportTab =
  | 'summary'
  | 'book-status'
  | 'book-combination'
  | 'issue-combination'
  | 'return-combination'
  | 'members';

export function LibraryReportsHubView({
  scope,
  books,
  loans,
  fines,
}: {
  scope: string;
  books: LibraryBookRow[];
  loans: LibraryLoanRow[];
  fines: LibraryFineRow[];
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const tr = (en: string, hiText: string) => (hi ? hiText : en);
  const [tab, setTab] = useState<ReportTab>('summary');
  const [q, setQ] = useState('');
  const [availability, setAvailability] = useState('');
  const [loanStatus, setLoanStatus] = useState('');
  const [memberType, setMemberType] = useState('all');
  const [hasFine, setHasFine] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const endpointMap: Record<Exclude<ReportTab, 'summary'>, string> = {
    'book-status': 'reports/book-status/',
    'book-combination': 'reports/book-combination/',
    'issue-combination': 'reports/issue-combination/',
    'return-combination': 'reports/return-combination/',
    members: 'members/',
  };

  const params =
    tab === 'summary'
      ? {}
      : {
          ...(q.trim() ? { q: q.trim() } : {}),
          ...(tab === 'book-status' && availability ? { availability } : {}),
          ...(tab === 'issue-combination' && loanStatus ? { status: loanStatus } : {}),
          ...(tab === 'return-combination' && hasFine ? { has_fine: hasFine } : {}),
          ...(tab === 'members' && memberType !== 'all' ? { member_type: memberType } : {}),
          ...(dateFrom && (tab === 'book-combination' || tab === 'issue-combination' || tab === 'return-combination')
            ? { date_from: dateFrom }
            : {}),
          ...(dateTo && (tab === 'book-combination' || tab === 'issue-combination' || tab === 'return-combination')
            ? { date_to: dateTo }
            : {}),
        };

  const reportQuery = useQuery({
    queryKey: ['library-reports-hub', scope, tab, params],
    enabled: tab !== 'summary',
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<{
          results: Array<Record<string, unknown>>;
          summary: Record<string, unknown>;
        }>(base + endpointMap[tab as Exclude<ReportTab, 'summary'>], { signal, params })
      ).data,
  });

  const downloadCsv = async () => {
    if (tab === 'summary') return;
    try {
      const response = await apiClient.get<Blob>(base + endpointMap[tab], {
        params: { ...params, export: 'csv' },
        responseType: 'blob',
      });
      const url = URL.createObjectURL(response.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `library-${tab}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(tr('CSV exported.', 'CSV डाउनलोड हुआ।'));
    } catch {
      toast.error(tr('Could not export CSV.', 'CSV निर्यात नहीं हो सका।'));
    }
  };

  const rows = reportQuery.data?.results ?? [];
  const summary = reportQuery.data?.summary ?? {};

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
        {(
          [
            ['summary', tr('Summary', 'सारांश')],
            ['book-status', tr('Book Status Report', 'पुस्तक स्थिति रिपोर्ट')],
            ['book-combination', tr('Book Combination', 'पुस्तक संयोजन रिपोर्ट')],
            ['issue-combination', tr('Issue Combination', 'निर्गम संयोजन रिपोर्ट')],
            ['return-combination', tr('Return Combination', 'वापसी संयोजन रिपोर्ट')],
            ['members', tr('Library Members List', 'पुस्तकालय सदस्य सूची')],
          ] as Array<[ReportTab, string]>
        ).map(([id, label]) => (
          <VFButton
            key={id}
            size="sm"
            className="h-8 rounded-[4px]"
            variant={tab === id ? 'primary' : 'outline'}
            onClick={() => setTab(id)}
          >
            {label}
          </VFButton>
        ))}
      </div>

      {tab === 'summary' ? (
        <LibraryReportsView books={books} loans={loans} fines={fines} />
      ) : (
        <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
          <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
            <div className="flex items-center gap-2 flex-wrap">
              <VFSearchBar
                size="sm"
                value={q}
                onChange={setQ}
                onSearch={setQ}
                showShortcut={false}
                placeholder={tr('Search title, ISBN, member…', 'शीर्षक, ISBN या सदस्य खोजें…')}
                className="w-56"
              />
              {tab === 'book-status' && (
                <div className="w-40">
                  <VFSelect
                    size="sm"
                    options={[
                      { label: tr('All Stock', 'सभी स्टॉक'), value: '' },
                      { label: tr('Available', 'उपलब्ध'), value: 'available' },
                      { label: tr('Low Stock (≤2)', 'कम स्टॉक'), value: 'low' },
                      { label: tr('Out of Stock', 'स्टॉक समाप्त'), value: 'out' },
                      { label: tr('Reserved', 'आरक्षित'), value: 'reserved' },
                    ]}
                    value={availability}
                    onChange={(e) => setAvailability(String(e.target.value))}
                  />
                </div>
              )}
              {tab === 'issue-combination' && (
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    options={[
                      { label: tr('All Issues', 'सभी निर्गम'), value: '' },
                      { label: tr('Active', 'सक्रिय'), value: 'active' },
                      { label: tr('Overdue', 'विलंबित'), value: 'overdue' },
                      { label: tr('Returned', 'वापस'), value: 'returned' },
                    ]}
                    value={loanStatus}
                    onChange={(e) => setLoanStatus(String(e.target.value))}
                  />
                </div>
              )}
              {tab === 'return-combination' && (
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    options={[
                      { label: tr('All Returns', 'सभी वापसी'), value: '' },
                      { label: tr('With Fine', 'जुर्माने सहित'), value: 'yes' },
                      { label: tr('On Time', 'समय पर'), value: 'no' },
                    ]}
                    value={hasFine}
                    onChange={(e) => setHasFine(String(e.target.value))}
                  />
                </div>
              )}
              {tab === 'members' && (
                <div className="w-36">
                  <VFSelect
                    size="sm"
                    options={[
                      { label: tr('All Members', 'सभी सदस्य'), value: 'all' },
                      { label: tr('Students', 'विद्यार्थी'), value: 'student' },
                      { label: tr('Staff', 'स्टाफ'), value: 'staff' },
                    ]}
                    value={memberType}
                    onChange={(e) => setMemberType(String(e.target.value))}
                  />
                </div>
              )}
              {(tab === 'book-combination' || tab === 'issue-combination' || tab === 'return-combination') && (
                <>
                  <VFInput
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="w-36 h-8"
                  />
                  <VFInput
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="w-36 h-8"
                  />
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <VFBadge variant="outline" className="h-8 inline-flex items-center px-2.5 font-mono text-[11px]">
                {rows.length} {tr('rows', 'पंक्तियाँ')}
              </VFBadge>
              <VFButton
                size="sm"
                className="h-8 rounded-[4px]"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={downloadCsv}
              >
                {tr('Export CSV', 'CSV डाउनलोड')}
              </VFButton>
            </div>
          </div>

          {Object.keys(summary).length > 0 && (
            <div className="px-3 py-1.5 border-b border-border bg-slate-50/70 flex items-center gap-2 flex-wrap shrink-0">
              {Object.entries(summary).map(([k, v]) => (
                <VFBadge key={k} variant="outline" className="font-mono text-[11px]">
                  {k.replace(/_/g, ' ')}: {String(v)}
                </VFBadge>
              ))}
            </div>
          )}

          {reportQuery.isPending ? (
            <VFLoadingTable className="border-0 rounded-none" rows={5} cols={6} />
          ) : rows.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                title={tr('No report rows match these filters.', 'इन फ़िल्टर से कोई डेटा नहीं मिला।')}
                description={tr('Adjust your search or date range filters to view records.', 'रिकॉर्ड देखने के लिए खोज या तिथि फ़िल्टर बदलें।')}
              />
            </div>
          ) : (
            <ReportTable tab={tab} rows={rows} tr={tr} />
          )}
        </VFCard>
      )}
    </div>
  );
}

function ReportTable({
  tab,
  rows,
  tr,
}: {
  tab: Exclude<ReportTab, 'summary'>;
  rows: Array<Record<string, unknown>>;
  tr: (en: string, hi: string) => string;
}) {
  if (tab === 'members') {
    return (
      <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
        <VFTableHead>
          <VFTableRow>
            <VFTableHeaderCell sticky>{tr('Member', 'सदस्य')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>{tr('Type', 'प्रकार')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>{tr('Class / Dept', 'कक्षा / विभाग')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{tr('Active Loans', 'सक्रिय उधार')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{tr('Overdue', 'विलंबित')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="right">{tr('Unpaid Fines', 'बकाया जुर्माना')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky align="center">{tr('Policy Limit', 'नीति सीमा')}</VFTableHeaderCell>
          </VFTableRow>
        </VFTableHead>
        <VFTableBody>
          {rows.map((r) => (
            <VFTableRow key={String(r.member_id)}>
              <VFTableCell>
                <span className="font-bold text-slate-950 block">{String(r.full_name)}</span>
                <span className="font-mono text-[11px] text-slate-600">{String(r.code)}</span>
              </VFTableCell>
              <VFTableCell>
                <VFBadge variant="outline">{String(r.member_type)}</VFBadge>
              </VFTableCell>
              <VFTableCell className="text-xs">{String(r.group_label)}</VFTableCell>
              <VFTableCell align="center" className="font-mono font-bold">{String(r.active_loans_count)}</VFTableCell>
              <VFTableCell align="center" className="font-mono font-bold text-rose-700">{String(r.overdue_count)}</VFTableCell>
              <VFTableCell align="right" className="font-mono">₹{String(r.unpaid_fines_inr)}</VFTableCell>
              <VFTableCell align="center" className="font-mono text-xs">
                {String(r.policy_max_books)} / {String(r.policy_loan_days)}d
              </VFTableCell>
            </VFTableRow>
          ))}
        </VFTableBody>
      </VFTable>
    );
  }

  if (tab === 'issue-combination' || tab === 'return-combination') {
    return (
      <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
        <VFTableHead>
          <VFTableRow>
            <VFTableHeaderCell sticky>{tr('Book', 'पुस्तक')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>{tr('Borrower', 'उधारकर्ता')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>
              {tab === 'return-combination' ? tr('Issued / Returned', 'निर्गम / वापसी') : tr('Issued / Due', 'निर्गम / देय')}
            </VFTableHeaderCell>
            <VFTableHeaderCell sticky>{tr('Rack / Language', 'रैक / भाषा')}</VFTableHeaderCell>
            <VFTableHeaderCell sticky>{tr('Status / Fine', 'स्थिति / जुर्माना')}</VFTableHeaderCell>
          </VFTableRow>
        </VFTableHead>
        <VFTableBody>
          {rows.map((r) => (
            <VFTableRow key={String(r.id)}>
              <VFTableCell>
                <span className="font-bold text-slate-950 block">{String(r.title)}</span>
                <span className="font-mono text-[11px] text-slate-600">{String(r.isbn_or_code)}</span>
              </VFTableCell>
              <VFTableCell>
                <span className="font-medium block">{String(r.student_name)}</span>
                <span className="font-mono text-[11px] text-slate-600">{String(r.admission_number)}</span>
              </VFTableCell>
              <VFTableCell className="font-mono text-xs">
                {tab === 'return-combination' && r.returned_at
                  ? `${String(r.issued_on)} → ${String(r.returned_at).slice(0, 10)}`
                  : `${String(r.issued_on)} → ${String(r.due_date)}`}
              </VFTableCell>
              <VFTableCell className="text-xs">
                {String(r.rack_shelf || '—')} · {String(r.language || '—')}
              </VFTableCell>
              <VFTableCell>
                <VFBadge variant={r.status === 'returned' ? 'success' : r.status === 'overdue' ? 'danger' : 'warning'}>
                  {String(r.status)}
                </VFBadge>
                {Number(r.fine_amount_inr || 0) > 0 && (
                  <span className="ml-2 font-mono text-xs font-bold">₹{String(r.fine_amount_inr)}</span>
                )}
              </VFTableCell>
            </VFTableRow>
          ))}
        </VFTableBody>
      </VFTable>
    );
  }

  return (
    <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
      <VFTableHead>
        <VFTableRow>
          <VFTableHeaderCell sticky>{tr('Book', 'पुस्तक')}</VFTableHeaderCell>
          <VFTableHeaderCell sticky>{tr('Author / Publisher', 'लेखक / प्रकाशक')}</VFTableHeaderCell>
          <VFTableHeaderCell sticky>{tr('Classification / Rack', 'वर्गीकरण / रैक')}</VFTableHeaderCell>
          <VFTableHeaderCell sticky align="center">{tr('Available / Total', 'उपलब्ध / कुल')}</VFTableHeaderCell>
          <VFTableHeaderCell sticky align="center">{tr('On Loan', 'उधार पर')}</VFTableHeaderCell>
          <VFTableHeaderCell sticky>{tr('Status', 'स्थिति')}</VFTableHeaderCell>
        </VFTableRow>
      </VFTableHead>
      <VFTableBody>
        {rows.map((r) => (
          <VFTableRow key={String(r.id)}>
            <VFTableCell>
              <span className="font-bold text-slate-950 block">{String(r.title)}</span>
              <span className="font-mono text-[11px] text-slate-600">{String(r.isbn_or_code)}</span>
            </VFTableCell>
            <VFTableCell className="text-xs">
              <span className="block">{String(r.author || '—')}</span>
              <span className="text-slate-500">{String(r.publisher || '—')}</span>
            </VFTableCell>
            <VFTableCell className="text-xs">
              <span className="block">{String(r.classification || r.category || '—')}</span>
              <span className="font-mono text-slate-500">{String(r.rack_shelf || '—')}</span>
            </VFTableCell>
            <VFTableCell align="center" className="font-mono font-bold">
              {String(r.available_copies)} / {String(r.total_copies)}
            </VFTableCell>
            <VFTableCell align="center" className="font-mono">{String(r.on_loan_count)}</VFTableCell>
            <VFTableCell>
              <VFBadge
                variant={
                  r.stock_status === 'out_of_stock'
                    ? 'danger'
                    : r.stock_status === 'low_stock'
                      ? 'warning'
                      : 'success'
                }
              >
                {String(r.stock_status)}
              </VFBadge>
            </VFTableCell>
          </VFTableRow>
        ))}
      </VFTableBody>
    </VFTable>
  );
}
