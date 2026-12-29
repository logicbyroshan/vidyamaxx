import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFEmptyState,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  cn,
} from '@vidyafloww/ui';
import { escapeHtml } from '@vidyafloww/utils';
import {
  AlertTriangle,
  BookMarked,
  BookOpen,
  BookmarkCheck,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Library as LibraryIcon,
  Printer,
  Wallet,
} from 'lucide-react';
import { printHtmlViaIframe } from '../profile/types';
import { useTranslation } from '../../hooks/useTranslation';
import { showCompletionModal } from '../../lib/actionModal';

export type LibraryView =
  | 'overview'
  | 'catalog'
  | 'loans'
  | 'holds'
  | 'fines'
  | 'verification'
  | 'masters'
  | 'reports';

export interface LibraryBookRow {
  id: string;
  title?: string;
  isbn_or_code: string;
  author?: string;
  category?: string;
  total_copies?: number;
  available_copies?: number;
}

export interface LibraryLoanRow {
  id: string;
  due_date?: string;
  returned_at?: string | null;
}

export interface LibraryHoldRow {
  id: string;
  status?: string;
}

export interface LibraryFineRow {
  id: string;
  status?: string;
  amount_inr?: string;
}

const localDate = new Intl.DateTimeFormat('sv-SE');

// 1. Library Overview
export function LibraryOverviewView({
  books,
  loans,
  holds,
  fines,
  isLoading,
  onNavigateView,
  onAddBook,
  onIssueBook,
}: {
  books: LibraryBookRow[];
  loans: LibraryLoanRow[];
  holds: LibraryHoldRow[];
  fines: LibraryFineRow[];
  isLoading?: boolean;
  onNavigateView: (view: LibraryView) => void;
  onAddBook?: () => void;
  onIssueBook?: (book: LibraryBookRow) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [filter, setFilter] = React.useState<'all' | 'available' | 'out'>('all');

  const totalTitles = books.length;
  const totalCopies = books.reduce((s, b) => s + (b.total_copies ?? 0), 0);
  const availableCopies = books.reduce((s, b) => s + (b.available_copies ?? 0), 0);
  const issuedCopies = Math.max(0, totalCopies - availableCopies);
  const today = localDate.format(new Date());
  const activeLoans = loans.filter((l) => !l.returned_at);
  const overdueCount = activeLoans.filter((l) => l.due_date && l.due_date < today).length;
  const activeHolds = holds.filter((h) => ['waiting', 'ready'].includes(h.status ?? '')).length;
  const unpaidFinesTotal = fines
    .filter((f) => f.status === 'unpaid')
    .reduce((s, f) => s + Number(f.amount_inr || 0), 0);

  const categoryMap = React.useMemo(() => {
    const map = new Map<string, { titles: number; total: number; available: number }>();
    for (const b of books) {
      const cat = b.category || (hi ? 'सामान्य' : 'General');
      const cur = map.get(cat) ?? { titles: 0, total: 0, available: 0 };
      cur.titles += 1;
      cur.total += b.total_copies ?? 0;
      cur.available += b.available_copies ?? 0;
      map.set(cat, cur);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].total - a[1].total);
  }, [books, hi]);

  const maxCatCopies = Math.max(1, ...categoryMap.map(([, v]) => v.total));
  const pct = (val: number) => (totalCopies > 0 ? Math.round((val / totalCopies) * 100) : 0);

  const visibleBooks = React.useMemo(() => {
    if (filter === 'available') return books.filter((b) => (b.available_copies ?? 0) > 0);
    if (filter === 'out') return books.filter((b) => (b.available_copies ?? 0) < (b.total_copies ?? 0));
    return books;
  }, [books, filter]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल पुस्तक शीर्षक' : 'Total Titles'} value={String(totalTitles)} accentColor="blue" icon={<LibraryIcon className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'कुल प्रतियाँ' : 'Total Copies'} value={String(totalCopies)} accentColor="indigo" icon={<BookOpen className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard title={hi ? 'उपलब्ध प्रतियाँ' : 'Available'} value={`${availableCopies} (${pct(availableCopies)}%)`} accentColor="emerald" icon={<CheckCircle2 className="h-[18px] w-[18px]" />} isLoading={isLoading} />
        <VFStatCard
          title={
            overdueCount > 0
              ? hi
                ? `सक्रिय उधार (${overdueCount} लंबित)`
                : `On Loan (${overdueCount} overdue)`
              : hi
              ? 'सक्रिय उधार'
              : 'Active Loans'
          }
          value={String(activeLoans.length || issuedCopies)}
          accentColor={overdueCount > 0 ? 'rose' : 'amber'}
          icon={overdueCount > 0 ? <AlertTriangle className="h-[18px] w-[18px]" /> : <BookMarked className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'पुस्तक उपलब्धता झलक' : 'Catalog Availability Snapshot'}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                {(['all', 'available', 'out'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={cn(
                      'h-full px-2.5 inline-flex items-center text-[11px] font-bold transition-colors border-r last:border-r-0 border-border whitespace-nowrap',
                      filter === tab ? 'bg-primary text-white' : 'bg-white text-slate-800 hover:bg-muted'
                    )}
                  >
                    {tab === 'all'
                      ? `${hi ? 'सभी' : 'All'} (${totalTitles})`
                      : tab === 'available'
                      ? hi
                        ? 'उपलब्ध'
                        : 'In Stock'
                      : hi
                      ? 'जारी'
                      : 'Issued'}
                  </button>
                ))}
              </div>
              <VFButton size="sm" onClick={() => onNavigateView('catalog')}>
                {hi ? 'सूची देखें' : 'View Catalog'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {visibleBooks.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<LibraryIcon className="h-5 w-5" />}
                title={hi ? 'कोई पुस्तक नहीं मिली' : 'No catalog books found'}
                description={hi ? 'पुस्तकालय सूची में पुस्तकें जोड़ें।' : 'Add books to track stock availability, loans, and reservations.'}
                primaryAction={onAddBook ? { label: hi ? 'पुस्तक जोड़ें' : 'Add Book', onClick: onAddBook } : undefined}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'पुस्तक' : 'Book'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'लेखक' : 'Author'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'श्रेणी' : 'Category'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'उपलब्धता' : 'Stock'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleBooks.slice(0, 14).map((b) => {
                  const total = Math.max(1, b.total_copies ?? 0);
                  const avail = b.available_copies ?? 0;
                  const ratio = Math.round((avail / total) * 100);
                  return (
                    <VFTableRow
                      key={b.id}
                      className={onIssueBook && avail > 0 ? 'cursor-pointer' : undefined}
                      onClick={() => onIssueBook && avail > 0 && onIssueBook(b)}
                    >
                      <VFTableCell>
                        <p className="font-bold text-slate-950 truncate">{b.title}</p>
                        <p className="font-mono text-[11px] text-slate-600">{b.isbn_or_code}</p>
                      </VFTableCell>
                      <VFTableCell className="text-xs text-slate-800">{b.author || '—'}</VFTableCell>
                      <VFTableCell align="center">
                        <VFBadge variant="outline">{b.category || 'General'}</VFBadge>
                      </VFTableCell>
                      <VFTableCell>
                        <div className="w-32 space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                            <span className={avail === 0 ? 'text-rose-700' : avail <= 2 ? 'text-amber-800' : 'text-emerald-800'}>
                              {avail} / {b.total_copies ?? 0}
                            </span>
                            <span className="text-slate-500">{ratio}%</span>
                          </div>
                          <div className="h-2 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                            <div
                              className={cn(
                                'h-full',
                                avail === 0 ? 'bg-rose-600' : avail <= 2 ? 'bg-amber-500' : 'bg-emerald-600'
                              )}
                              style={{ width: `${Math.max(avail > 0 ? 8 : 0, ratio)}%` }}
                            />
                          </div>
                        </div>
                      </VFTableCell>
                    </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard className="flex-1 min-h-0 flex flex-col" title={hi ? 'श्रेणी-वार संग्रह' : 'Category Breakdown'} bodyClassName="p-3 space-y-2.5 overflow-y-auto no-scrollbar">
            {categoryMap.length === 0 ? (
              <p className="text-xs text-slate-500">{hi ? 'कोई श्रेणी डेटा नहीं।' : 'No categories recorded yet.'}</p>
            ) : (
              categoryMap.map(([cat, info]) => {
                const availPct = info.total > 0 ? Math.round((info.available / info.total) * 100) : 0;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-950 truncate">{cat}</span>
                      <span className="font-mono font-bold text-slate-800">
                        {info.available}/{info.total} <span className="text-slate-500 font-medium">({availPct}%)</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${Math.max(8, Math.round((info.total / maxCatCopies) * 100))}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'प्रचलन स्थिति' : 'Circulation Mix'} bodyClassName="p-3 space-y-2">
            <div className="h-3 w-full rounded-[3px] overflow-hidden bg-slate-100 border border-border flex">
              {totalCopies > 0 && (
                <>
                  <div className="h-full bg-emerald-600" style={{ width: `${pct(availableCopies)}%` }} />
                  <div className="h-full bg-amber-500" style={{ width: `${pct(issuedCopies)}%` }} />
                </>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-amber-800">{hi ? 'आरक्षण' : 'Holds'}</span>
                <span className="font-mono font-bold">{activeHolds}</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-rose-800">{hi ? 'जुर्माना' : 'Unpaid'}</span>
                <span className="font-mono font-bold">₹{unpaidFinesTotal.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 grid grid-cols-2 gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={() => onNavigateView('catalog')}>
              <span>{hi ? 'सूची' : 'Catalog'}</span>
              <BookOpen className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('loans')}>
              <span>{hi ? 'उधार' : 'Loans'}</span>
              <BookMarked className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('holds')}>
              <span>{hi ? 'आरक्षण' : 'Holds'}</span>
              <BookmarkCheck className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('fines')}>
              <span>{hi ? 'जुर्माने' : 'Fines'}</span>
              <Wallet className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}

// 2. Library Reports
export function LibraryReportsView({
  books,
  loans,
  fines,
}: {
  books: LibraryBookRow[];
  loans: LibraryLoanRow[];
  fines: LibraryFineRow[];
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const summary = React.useMemo(() => {
    const map = new Map<string, { titles: number; total: number; available: number }>();
    for (const b of books) {
      const cat = b.category || 'General';
      const cur = map.get(cat) ?? { titles: 0, total: 0, available: 0 };
      cur.titles += 1;
      cur.total += b.total_copies ?? 0;
      cur.available += b.available_copies ?? 0;
      map.set(cat, cur);
    }
    return Array.from(map.entries())
      .map(([category, v]) => ({ category, ...v, issued: Math.max(0, v.total - v.available) }))
      .sort((a, b) => a.category.localeCompare(b.category));
  }, [books]);

  const today = localDate.format(new Date());
  const overdueLoans = loans.filter((l) => !l.returned_at && l.due_date && l.due_date < today).length;
  const unpaidFines = fines
    .filter((f) => f.status === 'unpaid')
    .reduce((s, f) => s + Number(f.amount_inr || 0), 0);

  const exportCsv = () => {
    const header = ['ISBN / Code', 'Title', 'Author', 'Category', 'Total Copies', 'Available', 'Issued'];
    const rows = books.map((b) => [
      b.isbn_or_code,
      b.title || '',
      b.author || '',
      b.category || 'General',
      b.total_copies ?? 0,
      b.available_copies ?? 0,
      Math.max(0, (b.total_copies ?? 0) - (b.available_copies ?? 0)),
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'library-catalog-report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showCompletionModal({
      title: hi ? 'रिपोर्ट डाउनलोड पूर्ण' : 'CSV Exported',
      description: hi ? `${books.length} पुस्तक रिकॉर्ड निर्यात हुए।` : `Exported ${books.length} catalog book record(s).`,
    });
  };

  const printReport = () => {
    const rowsHtml = summary
      .map(
        (r) =>
          `<tr><td style="padding:6px;border:1px solid #cbd5e1;font-weight:bold">${escapeHtml(r.category)}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.titles}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.total}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.issued}</td><td style="padding:6px;border:1px solid #cbd5e1;text-align:center">${r.available}</td></tr>`
      )
      .join('');
    printHtmlViaIframe(
      `<div style="font-family:sans-serif;padding:24px"><h2>Library Stock & Circulation Report</h2><p style="font-size:12px;color:#475569">Overdue Loans: ${overdueLoans} · Unpaid Fines: ₹${unpaidFines.toLocaleString('en-IN')}</p><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:12px"><thead><tr><th style="padding:6px;border:1px solid #cbd5e1;text-align:left">Category</th><th style="padding:6px;border:1px solid #cbd5e1">Titles</th><th style="padding:6px;border:1px solid #cbd5e1">Total Copies</th><th style="padding:6px;border:1px solid #cbd5e1">Issued</th><th style="padding:6px;border:1px solid #cbd5e1">Available</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`,
      'Library Report'
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 shrink-0">
        <VFStatCard title={hi ? 'कुल श्रेणियाँ' : 'Categories'} value={String(summary.length)} accentColor="blue" icon={<FileSpreadsheet className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'विलंबित उधार' : 'Overdue Loans'} value={String(overdueLoans)} accentColor="rose" icon={<AlertTriangle className="h-[18px] w-[18px]" />} />
        <VFStatCard title={hi ? 'बकाया जुर्माना' : 'Unpaid Fines'} value={`₹${unpaidFines.toLocaleString('en-IN')}`} accentColor="amber" icon={<Wallet className="h-[18px] w-[18px]" />} />
      </div>
      <VFCard className="flex-1 min-h-0 flex flex-col" bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="p-2.5 border-b border-border bg-muted/20 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <span className="text-xs font-bold text-slate-900">
            {hi ? 'श्रेणी-वार पुस्तक रिपोर्ट' : 'Category-wise Stock Summary'}
          </span>
          <div className="flex items-center gap-2">
            <VFButton size="sm" variant="outline" className="h-8" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={printReport}>
              {hi ? 'प्रिंट' : 'Print'}
            </VFButton>
            <VFButton size="sm" className="h-8" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={exportCsv}>
              {hi ? 'CSV डाउनलोड' : 'Export CSV'}
            </VFButton>
          </div>
        </div>
        <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
          <VFTableHead>
            <VFTableRow>
              <VFTableHeaderCell sticky>{hi ? 'श्रेणी' : 'Category'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'शीर्षक' : 'Titles'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'कुल प्रतियाँ' : 'Total Copies'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'जारी' : 'Issued'}</VFTableHeaderCell>
              <VFTableHeaderCell sticky align="center">{hi ? 'उपलब्ध' : 'Available'}</VFTableHeaderCell>
            </VFTableRow>
          </VFTableHead>
          <VFTableBody>
            {summary.map((row) => (
              <VFTableRow key={row.category}>
                <VFTableCell className="font-bold text-slate-950">{row.category}</VFTableCell>
                <VFTableCell align="center" className="font-mono">{row.titles}</VFTableCell>
                <VFTableCell align="center" className="font-mono font-bold">{row.total}</VFTableCell>
                <VFTableCell align="center" className="font-mono font-bold text-amber-800">{row.issued}</VFTableCell>
                <VFTableCell align="center" className="font-mono font-bold text-emerald-800">{row.available}</VFTableCell>
              </VFTableRow>
            ))}
          </VFTableBody>
        </VFTable>
      </VFCard>
    </div>
  );
}
