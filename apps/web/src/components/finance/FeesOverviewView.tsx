import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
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
  Users,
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
  | 'receipt-design'
  | 'reports';

export interface FeeOverviewInvoice {
  id: string;
  invoice_number: string;
  student_name: string;
  admission_number: string;
  roll_number?: string;
  class_section_label: string;
  period_label: string;
  due_date: string | null;
  net_assessed_fee_inr: string;
  late_fine_inr: string;
  paid_amount_inr: string;
  due_amount_inr: string;
  status: string;
}

export interface FeeOverviewClassItem {
  id: string;
  name: string;
  code?: string;
  sections?: Array<{ id: string; name: string }>;
}

interface ClassCardStat {
  key: string;
  classLabel: string;
  invoices: number;
  studentCount: number;
  pendingStudentCount: number;
  assessed: number;
  collected: number;
  remaining: number;
  overdueCount: number;
  rows: FeeOverviewInvoice[];
}

export function FeesOverviewView({
  invoices,
  classes = [],
  structuresCount,
  discountsCount,
  isLoading,
  onCollectForStudent,
}: {
  invoices: FeeOverviewInvoice[];
  classes?: FeeOverviewClassItem[];
  structuresCount: number;
  discountsCount: number;
  isLoading?: boolean;
  onNavigateView?: (view: FeeView) => void;
  onOpenInvoice?: (invoiceId: string) => void;
  onCollectForStudent?: (admissionNumber: string) => void;
}) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [selectedClassKey, setSelectedClassKey] = React.useState<string | null>(null);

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
  const pendingStudentsTotal = React.useMemo(() => {
    const set = new Set<string>();
    for (const inv of invoices) {
      if (Number(inv.due_amount_inr || 0) > 0) {
        set.add(inv.admission_number || inv.student_name);
      }
    }
    return set.size;
  }, [invoices]);

  const formatInr = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;

  // Build cards covering EVERY class in the school (all sections + any invoice class labels),
  // even when a class currently has ₹0 billed.
  const classCards = React.useMemo<ClassCardStat[]>(() => {
    const map = new Map<string, ClassCardStat>();

    const ensureCard = (rawLabel: string) => {
      const label = (rawLabel || '').trim() || (hi ? 'अन्य' : 'Unassigned');
      const key = label.toLowerCase();
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          classLabel: label,
          invoices: 0,
          studentCount: 0,
          pendingStudentCount: 0,
          assessed: 0,
          collected: 0,
          remaining: 0,
          overdueCount: 0,
          rows: [],
        };
        map.set(key, entry);
      }
      return entry;
    };

    for (const cls of classes) {
      const baseName = (cls.name || cls.code || '').trim();
      if (!baseName) continue;
      if (Array.isArray(cls.sections) && cls.sections.length > 0) {
        for (const sec of cls.sections) {
          const secName = (sec.name || '').trim();
          const label = secName ? `${baseName.replace(/^Class\s+/i, '')}-${secName}` : baseName;
          ensureCard(label);
        }
      } else {
        ensureCard(baseName);
      }
    }

    const studentsByClass = new Map<string, Set<string>>();
    const pendingStudentsByClass = new Map<string, Set<string>>();

    for (const inv of invoices) {
      const raw = (inv.class_section_label || '').trim() || (hi ? 'अन्य' : 'Unassigned');
      const normalizedKey = raw.replace(/^Class\s+/i, '').trim().toLowerCase();
      const matchedEntry =
        map.get(raw.toLowerCase()) ??
        map.get(normalizedKey) ??
        ensureCard(raw);

      matchedEntry.invoices += 1;
      matchedEntry.assessed += Number(inv.net_assessed_fee_inr || 0) + Number(inv.late_fine_inr || 0);
      matchedEntry.collected += Number(inv.paid_amount_inr || 0);
      matchedEntry.remaining += Number(inv.due_amount_inr || 0);
      if (inv.status === 'Overdue') matchedEntry.overdueCount += 1;
      matchedEntry.rows.push(inv);

      const studentKey = inv.admission_number || inv.student_name;
      const stuSet = studentsByClass.get(matchedEntry.key) ?? new Set<string>();
      stuSet.add(studentKey);
      studentsByClass.set(matchedEntry.key, stuSet);

      if (Number(inv.due_amount_inr || 0) > 0) {
        const pSet = pendingStudentsByClass.get(matchedEntry.key) ?? new Set<string>();
        pSet.add(studentKey);
        pendingStudentsByClass.set(matchedEntry.key, pSet);
      }
    }

    return Array.from(map.values())
      .map((card) => ({
        ...card,
        studentCount: studentsByClass.get(card.key)?.size ?? 0,
        pendingStudentCount: pendingStudentsByClass.get(card.key)?.size ?? 0,
      }))
      .sort((a, b) => a.classLabel.localeCompare(b.classLabel, undefined, { numeric: true }));
  }, [classes, invoices, hi]);

  const activeClassCard = selectedClassKey
    ? classCards.find((c) => c.key === selectedClassKey) ?? null
    : null;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
      {/* Top 4 KPI Summary Cards (No %) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
        <VFStatCard
          title={hi ? 'कुल देय शुल्क' : 'Total to Collect'}
          value={formatInr(totalToCollect)}
          accentColor="blue"
          icon={<IndianRupee className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={hi ? 'कुल एकत्रित' : 'Total Collected'}
          value={formatInr(totalCollected)}
          accentColor="emerald"
          icon={<CheckCircle2 className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={hi ? 'कुल शेष बकाया' : 'Total Remaining'}
          value={formatInr(totalRemaining)}
          accentColor="amber"
          icon={<Clock className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
        <VFStatCard
          title={hi ? 'बकाया वाले छात्र' : 'Pending Fee Students'}
          value={String(pendingStudentsTotal)}
          accentColor="rose"
          icon={<Users className="h-[18px] w-[18px]" />}
          isLoading={isLoading}
        />
      </div>

      {/* Main Area: Left Colorful Class Cards (9 cols) + Right Collection Mix & Fee Summary (3 cols) */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
      <VFCard
        className="lg:col-span-9 min-h-0 h-full flex flex-col"
        title={hi ? 'कक्षा-वार शुल्क आँकड़े' : 'Class-wise Fee Stats'}
        actions={
          <VFBadge variant="outline" className="font-mono text-[11px] rounded-[4px]">
            {classCards.length} {hi ? 'कक्षाएँ' : 'classes'}
          </VFBadge>
        }
        bodyClassName="p-3 flex-1 min-h-0 overflow-y-auto"
      >
        {classCards.length === 0 ? (
          <div className="p-8 flex items-center justify-center">
            <VFEmptyState
              compact
              icon={<IndianRupee className="h-5 w-5" />}
              title={hi ? 'अभी कोई कक्षा उपलब्ध नहीं है' : 'No classes found yet'}
              description={
                hi
                  ? 'अकादमिक अनुभाग में कक्षाएँ जोड़ें या शुल्क संरचना से बिल बनाएँ।'
                  : 'Add classes in Academics or generate invoices under Fee Structure.'
              }
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {classCards.map((card) => {
              const hasOverdue = card.overdueCount > 0;
              const hasPending = card.pendingStudentCount > 0;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setSelectedClassKey(card.key)}
                  className="text-left rounded-[4px] border border-slate-200 bg-white hover:border-slate-400 transition-colors p-3 flex flex-col gap-2.5 cursor-pointer group"
                >
                  {/* Top: Class Name (left) + Total & Pending Students Badges (right) — no arrow */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-black text-slate-950 truncate min-w-0">
                      {card.classLabel}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="inline-flex items-center rounded-[3px] border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold font-mono text-slate-700 whitespace-nowrap">
                        {hi ? 'कुल' : 'Total'}: {card.studentCount}
                      </span>
                      <span
                        className={
                          hasOverdue
                            ? 'inline-flex items-center rounded-[3px] border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold font-mono text-rose-700 whitespace-nowrap'
                            : hasPending
                              ? 'inline-flex items-center rounded-[3px] border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold font-mono text-amber-800 whitespace-nowrap'
                              : 'inline-flex items-center rounded-[3px] border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold font-mono text-emerald-700 whitespace-nowrap'
                        }
                      >
                        {hi ? 'बकाया' : 'Pending'}: {card.pendingStudentCount}
                      </span>
                    </div>
                  </div>

                  {/* Below: 3 Distinct Colored Sub-Cards (To Collect / Collected / Remaining) */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="rounded-[3px] border border-blue-200 bg-blue-50 px-2 py-2 min-w-0">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-blue-700 truncate">
                        {hi ? 'देय' : 'To Collect'}
                      </p>
                      <p className="mt-0.5 text-xs font-black font-mono tabular-nums text-blue-950 truncate">
                        {formatInr(card.assessed)}
                      </p>
                    </div>
                    <div className="rounded-[3px] border border-emerald-200 bg-emerald-50 px-2 py-2 min-w-0">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-emerald-700 truncate">
                        {hi ? 'एकत्रित' : 'Collected'}
                      </p>
                      <p className="mt-0.5 text-xs font-black font-mono tabular-nums text-emerald-950 truncate">
                        {formatInr(card.collected)}
                      </p>
                    </div>
                    <div
                      className={
                        hasOverdue
                          ? 'rounded-[3px] border border-rose-200 bg-rose-50 px-2 py-2 min-w-0'
                          : card.remaining > 0
                            ? 'rounded-[3px] border border-amber-200 bg-amber-50 px-2 py-2 min-w-0'
                            : 'rounded-[3px] border border-slate-200 bg-slate-50 px-2 py-2 min-w-0'
                      }
                    >
                      <p
                        className={
                          hasOverdue
                            ? 'text-[9px] font-bold uppercase tracking-wide text-rose-700 truncate'
                            : card.remaining > 0
                              ? 'text-[9px] font-bold uppercase tracking-wide text-amber-700 truncate'
                              : 'text-[9px] font-bold uppercase tracking-wide text-slate-600 truncate'
                        }
                      >
                        {hi ? 'शेष' : 'Remaining'}
                      </p>
                      <p
                        className={
                          hasOverdue
                            ? 'mt-0.5 text-xs font-black font-mono tabular-nums text-rose-950 truncate'
                            : card.remaining > 0
                              ? 'mt-0.5 text-xs font-black font-mono tabular-nums text-amber-950 truncate'
                              : 'mt-0.5 text-xs font-black font-mono tabular-nums text-slate-900 truncate'
                        }
                      >
                        {formatInr(card.remaining)}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </VFCard>

      {/* Right Column: Collection Mix Donut + Fee Summary */}
      <div className="lg:col-span-3 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
        <VFCard className="shrink-0" title={hi ? 'संग्रह अनुपात' : 'Collection Mix'} bodyClassName="p-3 space-y-2">
          <div className="flex flex-col items-center gap-2">
            <VFPieChart
              data={[
                { name: hi ? 'एकत्रित' : 'Collected', value: totalCollected, color: '#059669' },
                { name: hi ? 'शेष' : 'Remaining', value: totalRemaining, color: '#64748b' },
              ]}
              height={120}
              innerRadius={36}
              outerRadius={54}
              centerValue={`${pctAmount(totalCollected)}%`}
              centerLabel={hi ? 'एकत्रित' : 'Paid'}
            />
            <div className="w-full divide-y divide-slate-200 text-xs">
              <div className="py-1 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">{hi ? 'एकत्रित' : 'Collected'}</span>
                <span className="font-mono font-bold text-emerald-700">{formatInr(totalCollected)}</span>
              </div>
              <div className="py-1 flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">{hi ? 'शेष' : 'Remaining'}</span>
                <span className="font-mono font-bold text-slate-900">{formatInr(totalRemaining)}</span>
              </div>
            </div>
          </div>
        </VFCard>

        <VFCard
          className="flex-1 min-h-0 flex flex-col"
          title={hi ? 'सारांश विवरण' : 'Fee Summary'}
          bodyClassName="p-3 divide-y divide-slate-200 text-xs overflow-y-auto"
        >
          <div className="py-1.5 flex items-center justify-between">
            <span className="text-slate-600 font-medium">{hi ? 'चुकता बिल' : 'Cleared'}</span>
            <span className="font-mono font-bold text-emerald-700">{clearedCount}</span>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <span className="text-slate-600 font-medium">{hi ? 'बकाया बिल' : 'Pending'}</span>
            <span className="font-mono font-bold text-amber-700">{pendingCount}</span>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <span className="text-slate-600 font-medium">{hi ? 'अतिदेय बिल' : 'Overdue'}</span>
            <span className="font-mono font-bold text-rose-700">{overdueCount}</span>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <span className="text-slate-600 font-medium">{hi ? 'शुल्क संरचनाएँ' : 'Fee Structures'}</span>
            <span className="font-mono font-bold text-slate-950">{structuresCount}</span>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <span className="text-slate-600 font-medium">{hi ? 'छूट / अनुदान' : 'Discounts'}</span>
            <span className="font-mono font-bold text-slate-950">{discountsCount}</span>
          </div>
        </VFCard>
      </div>
      </div>

      {/* Clickable Class Card Drill-Down Drawer */}
      <VFDrawer
        isOpen={Boolean(activeClassCard)}
        onClose={() => setSelectedClassKey(null)}
        title={activeClassCard ? `${activeClassCard.classLabel} — ${hi ? 'शुल्क विवरण' : 'Class Fee Breakdown'}` : ''}
        description={
          activeClassCard
            ? `${hi ? 'कुल' : 'Total'}: ${activeClassCard.studentCount} ${hi ? 'छात्र' : 'students'} · ${hi ? 'बकाया' : 'Pending'}: ${activeClassCard.pendingStudentCount}`
            : undefined
        }
        className="max-w-3xl"
        bodyClassName="p-3 space-y-3"
      >
        {activeClassCard && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-[4px] border border-blue-200 bg-blue-50 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-blue-700">{hi ? 'कुल देय' : 'To Collect'}</p>
                <p className="text-sm font-black font-mono text-blue-950">{formatInr(activeClassCard.assessed)}</p>
              </div>
              <div className="rounded-[4px] border border-emerald-200 bg-emerald-50 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-emerald-700">{hi ? 'एकत्रित' : 'Collected'}</p>
                <p className="text-sm font-black font-mono text-emerald-950">{formatInr(activeClassCard.collected)}</p>
              </div>
              <div
                className={
                  activeClassCard.overdueCount > 0
                    ? 'rounded-[4px] border border-rose-200 bg-rose-50 px-3 py-2'
                    : 'rounded-[4px] border border-amber-200 bg-amber-50 px-3 py-2'
                }
              >
                <p
                  className={
                    activeClassCard.overdueCount > 0
                      ? 'text-[10px] font-bold uppercase text-rose-700'
                      : 'text-[10px] font-bold uppercase text-amber-700'
                  }
                >
                  {hi ? 'शेष बकाया' : 'Remaining'}
                </p>
                <p
                  className={
                    activeClassCard.overdueCount > 0
                      ? 'text-sm font-black font-mono text-rose-950'
                      : 'text-sm font-black font-mono text-amber-950'
                  }
                >
                  {formatInr(activeClassCard.remaining)}
                </p>
              </div>
            </div>

            {activeClassCard.rows.length === 0 ? (
              <VFEmptyState
                compact
                icon={<IndianRupee className="h-5 w-5" />}
                title={hi ? 'इस कक्षा के लिए कोई बिल नहीं' : 'No invoices billed for this class yet'}
                description={
                  hi
                    ? 'शुल्क संरचना से इस कक्षा के बिल बनाएँ।'
                    : 'Generate invoices for this class from Fee Structure.'
                }
              />
            ) : (
              <VFTable containerClassName="min-h-0">
                <VFTableHead>
                  <VFTableRow>
                    <VFTableHeaderCell>{hi ? 'विद्यार्थी' : 'Student'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{hi ? 'प्रवेश क्र.' : 'Adm No.'}</VFTableHeaderCell>
                    <VFTableHeaderCell>{hi ? 'बिल क्र.' : 'Invoice #'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{hi ? 'देय (₹)' : 'To Collect'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{hi ? 'एकत्रित (₹)' : 'Collected'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="right">{hi ? 'शेष (₹)' : 'Remaining'}</VFTableHeaderCell>
                    <VFTableHeaderCell align="center">{hi ? 'स्थिति' : 'Status'}</VFTableHeaderCell>
                    {onCollectForStudent && (
                      <VFTableHeaderCell align="right">{hi ? 'कार्य' : 'Action'}</VFTableHeaderCell>
                    )}
                  </VFTableRow>
                </VFTableHead>
                <VFTableBody>
                  {activeClassCard.rows.map((inv) => {
                    const assessed = Number(inv.net_assessed_fee_inr || 0) + Number(inv.late_fine_inr || 0);
                    return (
                      <VFTableRow key={inv.id}>
                        <VFTableCell className="font-bold text-slate-950">{inv.student_name}</VFTableCell>
                        <VFTableCell className="font-mono text-xs text-slate-700">{inv.admission_number}</VFTableCell>
                        <VFTableCell className="font-mono text-xs text-slate-700">{inv.invoice_number}</VFTableCell>
                        <VFTableCell align="right" className="font-mono text-xs">{formatInr(assessed)}</VFTableCell>
                        <VFTableCell align="right" className="font-mono text-xs text-emerald-700 font-semibold">
                          {formatInr(Number(inv.paid_amount_inr || 0))}
                        </VFTableCell>
                        <VFTableCell align="right" className="font-mono text-xs font-bold text-slate-950">
                          {formatInr(Number(inv.due_amount_inr || 0))}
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
                            className="rounded-[3px]"
                          >
                            {inv.status}
                          </VFBadge>
                        </VFTableCell>
                        {onCollectForStudent && (
                          <VFTableCell align="right">
                            <VFButton
                              size="sm"
                              variant={Number(inv.due_amount_inr || 0) > 0 ? 'primary' : 'outline'}
                              className="h-7 px-2.5 rounded-[4px]"
                              onClick={() => {
                                setSelectedClassKey(null);
                                onCollectForStudent(inv.admission_number);
                              }}
                            >
                              {Number(inv.due_amount_inr || 0) > 0
                                ? hi ? 'संग्रह' : 'Collect'
                                : hi ? 'देखें' : 'View'}
                            </VFButton>
                          </VFTableCell>
                        )}
                      </VFTableRow>
                    );
                  })}
                </VFTableBody>
              </VFTable>
            )}
          </>
        )}
      </VFDrawer>
    </div>
  );
}
