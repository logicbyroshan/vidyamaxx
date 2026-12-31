import * as React from 'react';
import {
  VFBadge,
  VFCard,
  VFEmptyState,
  VFPieChart,
  VFStatCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import {
  CheckCircle2,
  Clock,
  IndianRupee,
  Percent,
} from 'lucide-react';
import { useTranslation } from '../../hooks/useTranslation';

export type FeeView =
  | 'overview'
  | 'structure'
  | 'allocation'
  | 'collection'
  | 'invoices'
  | 'history'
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

interface ClassStatRow {
  classLabel: string;
  invoices: number;
  assessed: number;
  collected: number;
  remaining: number;
  overdueCount: number;
  collectionPct: number;
}

export function FeesOverviewView({
  invoices,
  structuresCount,
  discountsCount,
  isLoading,
}: {
  invoices: FeeOverviewInvoice[];
  structuresCount: number;
  discountsCount: number;
  isLoading?: boolean;
  onNavigateView?: (view: FeeView) => void;
  onOpenInvoice?: (invoiceId: string) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';

  const totalToCollect = invoices.reduce(
    (sum, r) => sum + Number(r.net_assessed_fee_inr || 0) + Number(r.late_fine_inr || 0),
    0,
  );
  const totalCollected = invoices.reduce((sum, r) => sum + Number(r.paid_amount_inr || 0), 0);
  const totalRemaining = invoices.reduce((sum, r) => sum + Number(r.due_amount_inr || 0), 0);
  const clearedCount = invoices.filter((r) => r.status === 'Cleared').length;
  const pendingCount = invoices.filter((r) => r.status === 'Pending').length;
  const overdueCount = invoices.filter((r) => r.status === 'Overdue').length;

  const pctAmount = (val: number) => (totalToCollect > 0 ? Math.round((val / totalToCollect) * 100) : 0);

  const classStats = React.useMemo<ClassStatRow[]>(() => {
    const map = new Map<
      string,
      { invoices: number; assessed: number; collected: number; remaining: number; overdueCount: number }
    >();
    for (const inv of invoices) {
      const label = (inv.class_section_label || '').trim() || (hi ? 'अन्य' : 'Unassigned');
      const cur = map.get(label) ?? {
        invoices: 0,
        assessed: 0,
        collected: 0,
        remaining: 0,
        overdueCount: 0,
      };
      cur.invoices += 1;
      cur.assessed += Number(inv.net_assessed_fee_inr || 0) + Number(inv.late_fine_inr || 0);
      cur.collected += Number(inv.paid_amount_inr || 0);
      cur.remaining += Number(inv.due_amount_inr || 0);
      if (inv.status === 'Overdue') cur.overdueCount += 1;
      map.set(label, cur);
    }
    return Array.from(map.entries())
      .map(([classLabel, stats]) => ({
        classLabel,
        invoices: stats.invoices,
        assessed: stats.assessed,
        collected: stats.collected,
        remaining: stats.remaining,
        overdueCount: stats.overdueCount,
        collectionPct: stats.assessed > 0 ? Math.round((stats.collected / stats.assessed) * 100) : 0,
      }))
      .sort((a, b) => a.classLabel.localeCompare(b.classLabel, undefined, { numeric: true }));
  }, [invoices, hi]);

  const formatInr = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {/* Top Stats Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard
          title={hi ? 'कुल देय शुल्क' : 'Total to Collect'}
          value={formatInr(totalToCollect)}
          accentColor="none"
          icon={<IndianRupee className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={hi ? 'कुल एकत्रित' : 'Total Collected'}
          value={formatInr(totalCollected)}
          accentColor="none"
          icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={hi ? 'कुल शेष बकाया' : 'Total Remaining'}
          value={formatInr(totalRemaining)}
          accentColor="none"
          icon={<Clock className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={hi ? 'संग्रह प्रतिशत' : 'Collection Rate'}
          value={`${pctAmount(totalCollected)}%`}
          accentColor="none"
          icon={<Percent className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
      </div>

      {/* Stats-Only Body: Class-wise Collection Stats + Overall Breakdown */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        <VFCard
          className="lg:col-span-8 min-h-0 h-full flex flex-col"
          title={hi ? 'कक्षा-वार शुल्क आँकड़े' : 'Class-wise Fee Collection Stats'}
          actions={
            <VFBadge variant="outline" className="font-mono text-[11px] rounded-[4px]">
              {classStats.length} {hi ? 'कक्षाएँ' : 'classes'}
            </VFBadge>
          }
          bodyClassName="p-0 flex-1 min-h-0 overflow-hidden flex flex-col"
        >
          {classStats.length === 0 ? (
            <div className="p-8 flex-1 flex items-center justify-center">
              <VFEmptyState
                compact
                icon={<IndianRupee className="h-5 w-5" />}
                title={hi ? 'अभी कोई शुल्क आँकड़े उपलब्ध नहीं हैं' : 'No fee stats available yet'}
                description={
                  hi
                    ? 'शुल्क संरचना से बिल बनाने के बाद यहाँ कक्षा-वार संग्रह आँकड़े दिखेंगे।'
                    : 'Once invoices are generated under Fee Structure, class-wise collection stats will appear here.'
                }
              />
            </div>
          ) : (
            <VFTable
              className="border-0 shadow-none"
              containerClassName="border-0 rounded-none shadow-none flex-1 min-h-0"
            >
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell sticky>{hi ? 'कक्षा' : 'Class'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'बिल संख्या' : 'Invoices'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'कुल देय (₹)' : 'To Collect (₹)'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'एकत्रित (₹)' : 'Collected (₹)'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'शेष (₹)' : 'Remaining (₹)'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'अतिदेय' : 'Overdue'}</VFTableHeaderCell>
                  <VFTableHeaderCell sticky align="right">{hi ? 'संग्रह %' : 'Rate %'}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {classStats.map((row) => (
                  <VFTableRow key={row.classLabel}>
                    <VFTableCell className="text-[13px] font-bold text-slate-950">{row.classLabel}</VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs text-slate-700">
                      {row.invoices}
                    </VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs font-semibold text-slate-900">
                      {formatInr(row.assessed)}
                    </VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs font-semibold text-emerald-700">
                      {formatInr(row.collected)}
                    </VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs font-bold text-slate-950">
                      {formatInr(row.remaining)}
                    </VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs text-slate-700">
                      {row.overdueCount > 0 ? (
                        <VFBadge variant="danger" className="rounded-[3px] font-mono text-[10px]">
                          {row.overdueCount}
                        </VFBadge>
                      ) : (
                        '0'
                      )}
                    </VFTableCell>
                    <VFTableCell align="right" className="font-mono text-xs font-bold text-slate-900">
                      {row.collectionPct}%
                    </VFTableCell>
                  </VFTableRow>
                ))}
                {/* Totals Row */}
                <VFTableRow className="bg-slate-50 font-bold border-t-2 border-slate-300">
                  <VFTableCell className="text-xs font-black uppercase tracking-wider text-slate-950">
                    {hi ? 'कुल योग' : 'Total'}
                  </VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs font-black text-slate-950">
                    {invoices.length}
                  </VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs font-black text-slate-950">
                    {formatInr(totalToCollect)}
                  </VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs font-black text-emerald-800">
                    {formatInr(totalCollected)}
                  </VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs font-black text-slate-950">
                    {formatInr(totalRemaining)}
                  </VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs font-black text-slate-950">
                    {overdueCount}
                  </VFTableCell>
                  <VFTableCell align="right" className="font-mono text-xs font-black text-slate-950">
                    {pctAmount(totalCollected)}%
                  </VFTableCell>
                </VFTableRow>
              </VFTableBody>
            </VFTable>
          )}
        </VFCard>

        <div className="lg:col-span-4 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard className="shrink-0" title={hi ? 'संग्रह अनुपात' : 'Collection Mix'} bodyClassName="p-3 space-y-2">
            <div className="flex items-center gap-4">
              <div className="w-[120px] shrink-0">
                <VFPieChart
                  data={[
                    { name: hi ? 'एकत्रित' : 'Collected', value: totalCollected, color: '#059669' },
                    { name: hi ? 'शेष' : 'Remaining', value: totalRemaining, color: '#64748b' },
                  ]}
                  height={120}
                  innerRadius={36}
                  outerRadius={54}
                  centerValue={`${pctAmount(totalCollected)}%`}
                  centerLabel={hi ? 'एकत्रित' : 'Collected'}
                />
              </div>
              <div className="flex-1 min-w-0 divide-y divide-slate-200 text-xs">
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{hi ? 'एकत्रित' : 'Collected'}</span>
                  <span className="font-mono font-bold text-emerald-700">{formatInr(totalCollected)}</span>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{hi ? 'शेष' : 'Remaining'}</span>
                  <span className="font-mono font-bold text-slate-900">{formatInr(totalRemaining)}</span>
                </div>
                <div className="py-1.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-800">{hi ? 'कुल देय' : 'To Collect'}</span>
                  <span className="font-mono font-bold text-slate-950">{formatInr(totalToCollect)}</span>
                </div>
              </div>
            </div>
          </VFCard>

          <VFCard
            className="flex-1 min-h-0 flex flex-col"
            title={hi ? 'सारांश विवरण' : 'Fee Summary'}
            bodyClassName="p-3 divide-y divide-slate-200 text-xs overflow-y-auto"
          >
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600 font-medium">{hi ? 'चुकता बिल' : 'Cleared Invoices'}</span>
              <span className="font-mono font-bold text-slate-950">{clearedCount}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600 font-medium">{hi ? 'बकाया बिल' : 'Pending Invoices'}</span>
              <span className="font-mono font-bold text-slate-950">{pendingCount}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600 font-medium">{hi ? 'अतिदेय बिल' : 'Overdue Invoices'}</span>
              <span className="font-mono font-bold text-rose-700">{overdueCount}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600 font-medium">{hi ? 'सक्रिय शुल्क संरचनाएँ' : 'Fee Structures'}</span>
              <span className="font-mono font-bold text-slate-950">{structuresCount}</span>
            </div>
            <div className="py-2 flex items-center justify-between">
              <span className="text-slate-600 font-medium">{hi ? 'छूट / छात्रवृत्ति अनुदान' : 'Discounts / Grants'}</span>
              <span className="font-mono font-bold text-slate-950">{discountsCount}</span>
            </div>
          </VFCard>
        </div>
      </div>
    </div>
  );
}
