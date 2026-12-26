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
import {
  Award,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  IndianRupee,
  Layers,
  Receipt as ReceiptIcon,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export type FeeView =
  | 'overview'
  | 'structure'
  | 'allocation'
  | 'collection'
  | 'refunds'
  | 'reports';

export interface FeeOverviewInvoice {
  id: string;
  invoice_number: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
  period_label: string;
  due_date: string | null;
  net_assessed_fee_inr: string;
  late_fine_inr: string;
  paid_amount_inr: string;
  due_amount_inr: string;
  status: string;
}

export function FeesOverviewView({
  invoices,
  structuresCount,
  discountsCount,
  isLoading,
  onNavigateView,
  onOpenInvoice,
}: {
  invoices: FeeOverviewInvoice[];
  structuresCount: number;
  discountsCount: number;
  isLoading?: boolean;
  onNavigateView: (view: FeeView) => void;
  onOpenInvoice: (invoiceId: string) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'Pending' | 'Overdue' | 'Cleared'>('ALL');

  const totalAssessed = invoices.reduce(
    (sum, r) => sum + Number(r.net_assessed_fee_inr || 0) + Number(r.late_fine_inr || 0),
    0
  );
  const totalCollected = invoices.reduce((sum, r) => sum + Number(r.paid_amount_inr || 0), 0);
  const totalDue = invoices.reduce((sum, r) => sum + Number(r.due_amount_inr || 0), 0);
  const clearedCount = invoices.filter((r) => r.status === 'Cleared').length;
  const pendingCount = invoices.filter((r) => r.status === 'Pending').length;
  const overdueCount = invoices.filter((r) => r.status === 'Overdue').length;

  const pctAmount = (val: number) => (totalAssessed > 0 ? Math.round((val / totalAssessed) * 100) : 0);
  const pctCount = (val: number) => (invoices.length > 0 ? Math.round((val / invoices.length) * 100) : 0);

  const classDues = React.useMemo(() => {
    const map = new Map<string, { assessed: number; collected: number; due: number; count: number }>();
    for (const inv of invoices) {
      const label = inv.class_section_label || (hi ? 'अन्य' : 'General');
      const cur = map.get(label) ?? { assessed: 0, collected: 0, due: 0, count: 0 };
      cur.assessed += Number(inv.net_assessed_fee_inr || 0) + Number(inv.late_fine_inr || 0);
      cur.collected += Number(inv.paid_amount_inr || 0);
      cur.due += Number(inv.due_amount_inr || 0);
      cur.count += 1;
      map.set(label, cur);
    }
    return Array.from(map.entries()).sort((a, b) => b[1].assessed - a[1].assessed);
  }, [invoices, hi]);

  const maxClassAssessed = Math.max(1, ...classDues.map(([, v]) => v.assessed));

  const visibleInvoices = React.useMemo(() => {
    if (statusFilter === 'ALL') return invoices;
    return invoices.filter((r) => r.status === statusFilter);
  }, [invoices, statusFilter]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard
          title={hi ? 'कुल देय शुल्क' : 'Total Assessed'}
          value={`₹${totalAssessed.toLocaleString('en-IN')}`}
          accentColor="blue"
          icon={<IndianRupee className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={hi ? 'एकत्रित शुल्क' : 'Collected'}
          value={`₹${totalCollected.toLocaleString('en-IN')}`}
          accentColor="emerald"
          icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={
            overdueCount > 0
              ? hi
                ? `बकाया (${overdueCount} अतिदेय)`
                : `Outstanding (${overdueCount} overdue)`
              : hi
              ? 'बकाया राशि'
              : 'Outstanding Due'
          }
          value={`₹${totalDue.toLocaleString('en-IN')}`}
          accentColor="amber"
          icon={<Clock className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={hi ? 'चुकता बिल' : 'Cleared Invoices'}
          value={`${clearedCount} / ${invoices.length}`}
          accentColor="purple"
          icon={<ReceiptIcon className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        {/* Left: Live Invoices & Collection Snapshot */}
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'शुल्क बिल एवं संग्रह झलक' : 'Fee Invoices & Collection Snapshot'}
          actions={
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="inline-flex h-7 items-stretch rounded-[4px] border border-border overflow-hidden bg-white">
                {(
                  [
                    { id: 'ALL', label: `${hi ? 'सभी' : 'All'} (${invoices.length})` },
                    { id: 'Pending', label: `${hi ? 'बकाया' : 'Pending'} (${pendingCount})` },
                    { id: 'Overdue', label: `${hi ? 'अतिदेय' : 'Overdue'} (${overdueCount})` },
                    { id: 'Cleared', label: `${hi ? 'चुकता' : 'Cleared'} (${clearedCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={cn(
                      'h-full px-2.5 inline-flex items-center text-[11px] font-bold transition-colors border-r last:border-r-0 border-border whitespace-nowrap',
                      statusFilter === tab.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-white text-slate-800 hover:bg-muted'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <VFButton size="sm" onClick={() => onNavigateView('collection')}>
                {hi ? 'संग्रह खोलें' : 'Collect Fees'}
              </VFButton>
            </div>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {visibleInvoices.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<ReceiptIcon className="h-5 w-5" />}
                title={hi ? 'कोई बिल नहीं मिला' : 'No invoices in this view'}
                description={
                  hi
                    ? 'शुल्क संरचना से बिल आवंटित करें या नया बिल बनाएँ।'
                    : 'Generate invoices from Fee Structure or create one in Fee Collection.'
                }
                primaryAction={{
                  label: hi ? 'शुल्क संरचना खोलें' : 'Open Fee Structure',
                  onClick: () => onNavigateView('structure'),
                }}
              />
            </div>
          ) : (
            <VFTable className="border-0 shadow-none" containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0">
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'बिल क्र.' : 'Invoice'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky>{hi ? 'विद्यार्थी' : 'Student'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'भुगतान (₹)' : 'Paid (₹)'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'बकाया (₹)' : 'Due (₹)'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {visibleInvoices.slice(0, 14).map((inv) => (
                  <VFTableRow
                    key={inv.id}
                    className="cursor-pointer"
                    onClick={() => onOpenInvoice(inv.id)}
                  >
                    <VFTableCell className="font-mono text-xs font-bold text-slate-900">{inv.invoice_number}</VFTableCell>
                    <VFTableCell>
                      <p className="text-[13px] font-bold text-slate-950 truncate">{inv.student_name}</p>
                      <p className="text-[11px] font-mono text-slate-600 truncate">
                        {inv.admission_number}{inv.period_label ? ` · ${inv.period_label}` : ''}
                      </p>
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge variant="outline" className="font-mono">{inv.class_section_label || '—'}</VFBadge>
                    </VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs text-emerald-800 font-semibold">
                      ₹{Number(inv.paid_amount_inr || 0).toLocaleString('en-IN')}
                    </VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs font-bold text-slate-950">
                      ₹{Number(inv.due_amount_inr || 0).toLocaleString('en-IN')}
                    </VFTableCell>
                    <VFTableCell align="center">
                      <VFBadge
                        variant={
                          inv.status === 'Cleared'
                            ? 'success'
                            : inv.status === 'Overdue'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {inv.status}
                      </VFBadge>
                    </VFTableCell>
                  </VFTableRow>
                ))}
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        {/* Right: Class Dues + Collection Mix + 2x2 Quick Actions */}
        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard
            className="flex-1 min-h-0 flex flex-col"
            title={hi ? 'कक्षा-वार शुल्क स्थिति' : 'Class-wise Collection'}
            actions={
              <VFBadge variant="outline" className="font-mono text-[11px]">
                {structuresCount} {hi ? 'संरचना' : 'structures'}
              </VFBadge>
            }
            bodyClassName="p-3 space-y-2.5 overflow-y-auto no-scrollbar"
          >
            {classDues.length === 0 ? (
              <p className="text-xs text-slate-500">
                {hi ? 'अभी कोई कक्षा शुल्क डेटा नहीं है।' : 'No class billing data available yet.'}
              </p>
            ) : (
              classDues.map(([cls, info]) => {
                const collectedPct = info.assessed > 0 ? Math.round((info.collected / info.assessed) * 100) : 0;
                return (
                  <div key={cls} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-950">{cls}</span>
                      <span className="font-mono font-bold text-slate-800">
                        ₹{info.collected.toLocaleString('en-IN')}
                        <span className="text-slate-500 font-medium"> / ₹{info.assessed.toLocaleString('en-IN')}</span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-[3px] bg-slate-100 border border-border overflow-hidden flex">
                      <div
                        className="h-full bg-emerald-600"
                        style={{
                          width: `${Math.max(
                            info.collected > 0 ? 6 : 0,
                            Math.round((info.collected / maxClassAssessed) * 100)
                          )}%`,
                        }}
                      />
                      <div
                        className="h-full bg-amber-400"
                        style={{
                          width: `${Math.max(
                            info.due > 0 ? 4 : 0,
                            Math.round((info.due / maxClassAssessed) * 100)
                          )}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-600">
                      <span>{collectedPct}% {hi ? 'एकत्रित' : 'collected'}</span>
                      <span>{hi ? 'बकाया' : 'Due'}: ₹{info.due.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                );
              })
            )}
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'संग्रह अनुपात' : 'Collection Mix'} bodyClassName="p-3 space-y-2">
            <div className="h-3 w-full rounded-[3px] overflow-hidden bg-slate-100 border border-border flex">
              {totalAssessed > 0 && (
                <>
                  <div className="h-full bg-emerald-600" style={{ width: `${pctAmount(totalCollected)}%` }} />
                  <div className="h-full bg-amber-500" style={{ width: `${pctAmount(totalDue)}%` }} />
                </>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-[11px]">
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-emerald-800">{hi ? 'एकत्रित' : 'Paid'}</span>
                <span className="font-mono font-bold">{pctAmount(totalCollected)}%</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-amber-800">{hi ? 'बकाया' : 'Due'}</span>
                <span className="font-mono font-bold">{pctAmount(totalDue)}%</span>
              </div>
              <div className="px-2 py-1 rounded-[3px] border border-border bg-white flex items-center justify-between">
                <span className="font-semibold text-indigo-800">{hi ? 'छूट' : 'Waivers'}</span>
                <span className="font-mono font-bold">{discountsCount}</span>
              </div>
            </div>
            <p className="text-[10px] font-mono text-slate-600">
              {hi
                ? `${pctCount(clearedCount)}% बिल चुकता · ${overdueCount} अतिदेय`
                : `${pctCount(clearedCount)}% invoices cleared · ${overdueCount} overdue`}
            </p>
          </VFCard>

          <VFCard className="shrink-0" title={hi ? 'त्वरित कार्य' : 'Quick Actions'} bodyClassName="p-2.5 grid grid-cols-2 gap-1.5">
            <VFButton size="sm" className="w-full justify-between" onClick={() => onNavigateView('collection')}>
              <span>{hi ? 'शुल्क संग्रह' : 'Collect Fees'}</span>
              <ReceiptIcon className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('structure')}>
              <span>{hi ? 'संरचना' : 'Structure'}</span>
              <Layers className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('allocation')}>
              <span>{hi ? 'आवंटन' : 'Allocation'}</span>
              <Award className="h-3.5 w-3.5" />
            </VFButton>
            <VFButton size="sm" variant="outline" className="w-full justify-between" onClick={() => onNavigateView('reports')}>
              <span>{hi ? 'रिपोर्ट' : 'Reports'}</span>
              <FileSpreadsheet className="h-3.5 w-3.5" />
            </VFButton>
          </VFCard>
        </div>
      </div>
    </div>
  );
}
