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
  ChevronRight,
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
  assessed: number;
  collected: number;
  remaining: number;
  overdueCount: number;
  collectionPct: number;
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
  const formatInr = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;

  // Build cards covering EVERY class in the school (all sections + any invoice class labels),
  // even when a class currently has ₹0 billed!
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
          assessed: 0,
          collected: 0,
          remaining: 0,
          overdueCount: 0,
          collectionPct: 0,
          rows: [],
        };
        map.set(key, entry);
      }
      return entry;
    };

    // Seed cards from all school classes & sections first so all classes show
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

    // Aggregate invoices into matching card (match exact label or strip "Class " prefix)
    const studentsByClass = new Map<string, Set<string>>();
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

      const stuSet = studentsByClass.get(matchedEntry.key) ?? new Set<string>();
      stuSet.add(inv.admission_number || inv.student_name);
      studentsByClass.set(matchedEntry.key, stuSet);
    }

    return Array.from(map.values())
      .map((card) => ({
        ...card,
        studentCount: studentsByClass.get(card.key)?.size ?? 0,
        collectionPct: card.assessed > 0 ? Math.round((card.collected / card.assessed) * 100) : 0,
      }))
      .sort((a, b) => a.classLabel.localeCompare(b.classLabel, undefined, { numeric: true }));
  }, [classes, invoices, hi]);

  const activeClassCard = selectedClassKey
    ? classCards.find((c) => c.key === selectedClassKey) ?? null
    : null;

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

      {/* Main Stats Area: Clickable All-Class Cards Grid + Compact Mix & Summary */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 overflow-hidden">
        <VFCard
          className="lg:col-span-9 min-h-0 h-full flex flex-col"
          title={hi ? 'कक्षा-वार शुल्क आँकड़े (विवरण के लिए क्लिक करें)' : 'Class-wise Collection Stats'}
          actions={
            <VFBadge variant="outline" className="font-mono text-[11px] rounded-[4px]">
              {classCards.length} {hi ? 'कक्षाएँ' : 'classes'}
            </VFBadge>
          }
          bodyClassName="p-2.5 flex-1 min-h-0 overflow-y-auto"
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
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2">
              {classCards.map((card) => (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setSelectedClassKey(card.key)}
                  className="text-left rounded-[4px] border border-slate-200 bg-white hover:border-slate-400 hover:bg-slate-50/70 transition-colors p-2.5 flex flex-col gap-2 cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-950 truncate">
                      {card.classLabel}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {card.overdueCount > 0 && (
                        <VFBadge variant="danger" className="rounded-[3px] text-[9px] font-mono px-1.5 py-0">
                          {card.overdueCount} {hi ? 'अतिदेय' : 'OD'}
                        </VFBadge>
                      )}
                      <ChevronRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-slate-700" />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px] border-t border-slate-100 pt-2">
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold uppercase text-slate-500 truncate">
                        {hi ? 'देय' : 'To Collect'}
                      </p>
                      <p className="font-mono font-bold text-slate-900 truncate">{formatInr(card.assessed)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold uppercase text-slate-500 truncate">
                        {hi ? 'एकत्रित' : 'Collected'}
                      </p>
                      <p className="font-mono font-bold text-emerald-700 truncate">{formatInr(card.collected)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold uppercase text-slate-500 truncate">
                        {hi ? 'शेष' : 'Remaining'}
                      </p>
                      <p className="font-mono font-bold text-slate-950 truncate">{formatInr(card.remaining)}</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-600 pt-0.5">
                    <span>
                      {card.studentCount} {hi ? 'छात्र' : 'stu'} · {card.invoices} {hi ? 'बिल' : 'inv'}
                    </span>
                    <span className="font-bold text-slate-900">{card.collectionPct}%</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </VFCard>

        <div className="lg:col-span-3 min-h-0 h-full flex flex-col gap-2.5 overflow-hidden">
          <VFCard className="shrink-0" title={hi ? 'संग्रह अनुपात' : 'Collection Mix'} bodyClassName="p-3 space-y-2">
            <div className="flex flex-col items-center gap-2">
              <VFPieChart
                data={[
                  { name: hi ? 'एकत्रित' : 'Collected', value: totalCollected, color: '#059669' },
                  { name: hi ? 'शेष' : 'Remaining', value: totalRemaining, color: '#64748b' },
                ]}
                height={116}
                innerRadius={34}
                outerRadius={52}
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
              <span className="font-mono font-bold text-slate-950">{clearedCount}</span>
            </div>
            <div className="py-1.5 flex items-center justify-between">
              <span className="text-slate-600 font-medium">{hi ? 'बकाया बिल' : 'Pending'}</span>
              <span className="font-mono font-bold text-slate-950">{pendingCount}</span>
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
            ? `${activeClassCard.studentCount} ${hi ? 'छात्र' : 'students'} · ${activeClassCard.invoices} ${hi ? 'बिल' : 'invoices'} · ${activeClassCard.collectionPct}% ${hi ? 'एकत्रित' : 'collected'}`
            : undefined
        }
        className="max-w-3xl"
        bodyClassName="p-3 space-y-3"
      >
        {activeClassCard && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-[4px] border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-slate-500">{hi ? 'कुल देय' : 'To Collect'}</p>
                <p className="text-sm font-black font-mono text-slate-950">{formatInr(activeClassCard.assessed)}</p>
              </div>
              <div className="rounded-[4px] border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-slate-500">{hi ? 'एकत्रित' : 'Collected'}</p>
                <p className="text-sm font-black font-mono text-emerald-700">{formatInr(activeClassCard.collected)}</p>
              </div>
              <div className="rounded-[4px] border border-slate-200 bg-slate-50 px-3 py-2">
                <p className="text-[10px] font-bold uppercase text-slate-500">{hi ? 'शेष बकाया' : 'Remaining'}</p>
                <p className="text-sm font-black font-mono text-slate-950">{formatInr(activeClassCard.remaining)}</p>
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
