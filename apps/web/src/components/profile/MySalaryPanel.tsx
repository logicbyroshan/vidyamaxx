import * as React from 'react';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFDrawer,
  VFEmptyState,
} from '@vidyafloww/ui';
import {
  CheckCircle2,
  Eye,
  FileText,
  Landmark,
  Lock,
  Printer,
  Wallet,
} from 'lucide-react';
import {
  escapeHtml,
  formatDisplayDate,
  formatInr,
  printHtmlViaIframe,
  type MyPayslip,
  type MyStaffProfile,
} from './types';

interface MySalaryPanelProps {
  profile: MyStaffProfile | null;
  payslips: MyPayslip[];
  isLoading: boolean;
  lang: 'en' | 'hi';
}

export function MySalaryPanel({ profile, payslips, isLoading, lang }: MySalaryPanelProps) {
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);
  const [selectedSlip, setSelectedSlip] = React.useState<MyPayslip | null>(null);

  const latestSlip = payslips[0] ?? null;
  const monthlyBasic = latestSlip?.base_salary_inr ?? profile?.base_salary_inr ?? 0;
  const latestGross = latestSlip?.total_earnings_inr ?? profile?.base_salary_inr ?? 0;
  const latestDeductions = latestSlip?.total_deductions_inr ?? 0;
  const latestNet = latestSlip?.net_pay_inr ?? profile?.base_salary_inr ?? 0;

  const printPayslip = (slip: MyPayslip) => {
    const earnings = slip.line_items.filter((li) => li.item_type === 'EARNING');
    const deductions = slip.line_items.filter((li) => li.item_type === 'DEDUCTION');
    const maxRows = Math.max(earnings.length + 1, deductions.length, 1);

    const rowsHtml = Array.from({ length: maxRows })
      .map((_, idx) => {
        const earnRow =
          idx === 0
            ? { label: 'Basic Salary', amount: slip.base_salary_inr }
            : earnings[idx - 1]
            ? { label: earnings[idx - 1].label, amount: earnings[idx - 1].amount_inr }
            : null;
        const dedRow = deductions[idx]
          ? { label: deductions[idx].label, amount: deductions[idx].amount_inr }
          : null;
        return `
          <tr>
            <td>${earnRow ? escapeHtml(earnRow.label) : ''}</td>
            <td class="num">${earnRow ? escapeHtml(formatInr(earnRow.amount)) : ''}</td>
            <td>${dedRow ? escapeHtml(dedRow.label) : ''}</td>
            <td class="num">${dedRow ? escapeHtml(formatInr(dedRow.amount)) : ''}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <style>
        @page { size: A4 portrait; margin: 16mm; }
        body { font-family: "Anek Devanagari", Arial, sans-serif; color: #0f172a; margin: 0; padding: 8px; }
        .sheet { border: 1.5px solid #cbd5e1; border-radius: 4px; padding: 24px; }
        .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
        .school { font-size: 18px; font-weight: 800; }
        .sub { font-size: 11px; color: #475569; margin-top: 2px; }
        .badge { border: 1px solid #10b981; background: #ecfdf5; color: #047857; padding: 3px 10px; font-size: 10px; font-weight: 800; border-radius: 3px; text-transform: uppercase; }
        .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px 20px; font-size: 11px; margin-bottom: 18px; padding: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 4px; }
        .k { color: #64748b; font-size: 9.5px; text-transform: uppercase; font-weight: 700; }
        .v { font-weight: 700; color: #0f172a; margin-top: 1px; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 16px; }
        th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
        th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; letter-spacing: 0.04em; }
        .num { text-align: right; font-family: monospace; white-space: nowrap; }
        .totals td { font-weight: 800; background: #f8fafc; }
        .net { border: 1.5px solid #0f172a; border-radius: 4px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; background: #fff7ed; }
        .net-label { font-size: 11px; text-transform: uppercase; font-weight: 800; color: #9a3412; }
        .net-val { font-size: 20px; font-weight: 900; font-family: monospace; color: #0f172a; }
        .ftr { margin-top: 22px; font-size: 10px; color: #64748b; display: flex; justify-content: space-between; }
      </style>
      <div class="sheet">
        <div class="hdr">
          <div>
            <div class="school">${escapeHtml(slip.school_name)}</div>
            <div class="sub">${escapeHtml(slip.branch_name || 'Main Campus')} · Salary Payslip — ${escapeHtml(slip.period_label)}</div>
          </div>
          <div class="badge">${escapeHtml(slip.status)}</div>
        </div>

        <div class="grid">
          <div><div class="k">Employee Name</div><div class="v">${escapeHtml(slip.staff_name)}</div></div>
          <div><div class="k">Payslip Number</div><div class="v" style="font-family:monospace;">${escapeHtml(slip.payslip_number)}</div></div>
          <div><div class="k">Employee Code</div><div class="v" style="font-family:monospace;">${escapeHtml(slip.employee_code)}</div></div>
          <div><div class="k">Pay Period</div><div class="v">${escapeHtml(slip.period_label)}</div></div>
          <div><div class="k">Designation</div><div class="v">${escapeHtml(slip.designation_title || '—')}</div></div>
          <div><div class="k">Department</div><div class="v">${escapeHtml(slip.department_name || '—')}</div></div>
          <div><div class="k">Bank Account</div><div class="v" style="font-family:monospace;">${escapeHtml(slip.bank_account_masked || 'On Record')}</div></div>
          <div><div class="k">Released On</div><div class="v">${escapeHtml(formatDisplayDate(slip.finalized_at, lang))}</div></div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Earnings</th>
              <th class="num">Amount (INR)</th>
              <th>Deductions</th>
              <th class="num">Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr class="totals">
              <td>Total Gross Earnings</td>
              <td class="num">${escapeHtml(formatInr(slip.total_earnings_inr))}</td>
              <td>Total Deductions</td>
              <td class="num">${escapeHtml(formatInr(slip.total_deductions_inr))}</td>
            </tr>
          </tbody>
        </table>

        <div class="net">
          <div class="net-label">Net Pay (${escapeHtml(slip.period_label)})</div>
          <div class="net-val">${escapeHtml(formatInr(slip.net_pay_inr))}</div>
        </div>

        ${slip.remarks ? `<p style="font-size:10.5px;color:#475569;margin-top:12px;"><strong>Remarks:</strong> ${escapeHtml(slip.remarks)}</p>` : ''}

        <div class="ftr">
          <span>System-generated salary statement from AdarshFlow HR Payroll Ledger.</span>
          <span>Confidential · For Employee Use Only</span>
        </div>
      </div>
    `;
    printHtmlViaIframe(html, `Payslip ${slip.payslip_number}`);
  };

  if (isLoading) {
    return (
      <div className="p-8 rounded-[4px] border border-border bg-card text-center text-xs text-muted-foreground">
        {tr('Loading your salary details...', 'आपका वेतन विवरण लोड हो रहा है...')}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-black text-foreground flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" />
            {tr('My Salary & Payslips', 'मेरा वेतन एवं वेतन पर्ची')}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1.5">
            <Lock className="h-3 w-3 shrink-0" />
            {tr(
              'Private read-only view showing only your own released salary statements.',
              'निजी केवल-पठन दृश्य — केवल आपकी अपनी जारी की गई वेतन पर्चियाँ यहाँ दिखती हैं।'
            )}
          </p>
        </div>
        {profile?.bank_account_masked && (
          <div className="px-3 py-1.5 rounded-[4px] border border-border bg-slate-50 flex items-center gap-2 text-xs">
            <Landmark className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="text-muted-foreground">{tr('Bank A/C:', 'बैंक खाता:')}</span>
            <span className="font-mono font-bold text-foreground">{profile.bank_account_masked}</span>
          </div>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-[4px] border border-border bg-card space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {tr('Monthly Basic', 'मासिक मूल वेतन')}
          </p>
          <p className="text-lg font-black font-mono text-foreground">{formatInr(monthlyBasic)}</p>
        </div>
        <div className="p-3.5 rounded-[4px] border border-border bg-card space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {latestSlip
              ? tr(`Gross (${latestSlip.period_label})`, `सकल (${latestSlip.period_label})`)
              : tr('Estimated Gross', 'अनुमानित सकल')}
          </p>
          <p className="text-lg font-black font-mono text-foreground">{formatInr(latestGross)}</p>
        </div>
        <div className="p-3.5 rounded-[4px] border border-border bg-card space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {tr('Deductions', 'कटौती')}
          </p>
          <p className="text-lg font-black font-mono text-rose-700">{formatInr(latestDeductions)}</p>
        </div>
        <div className="p-3.5 rounded-[4px] border border-border bg-card space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {tr('Net Pay', 'शुद्ध वेतन')}
          </p>
          <p className="text-lg font-black font-mono text-emerald-700">{formatInr(latestNet)}</p>
        </div>
      </div>

      {/* Payslip History */}
      <VFCard
        title={
          <span className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            {tr('Released Monthly Payslips', 'जारी मासिक वेतन पर्चियाँ')}
            <VFBadge variant="outline" className="rounded-[3px] text-[10px] font-mono">
              {payslips.length}
            </VFBadge>
          </span>
        }
        className="rounded-[4px] border-border/80 bg-card shadow-xs"
        bodyClassName="p-0"
      >
        {payslips.length === 0 ? (
          <div className="p-3">
            <VFEmptyState
              compact
              icon={<Wallet className="h-4 w-4" />}
              title={tr('No released payslips yet', 'अभी कोई वेतन पर्ची जारी नहीं हुई है')}
              description={tr(
                'Monthly payslips appear here automatically once finalized by the School Administrator.',
                'स्कूल एडमिन द्वारा वेतन रन अंतिम रूप देने पर आपकी मासिक पर्ची यहाँ स्वतः दिखाई देगी।'
              )}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-border text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5">{tr('Pay Period', 'वेतन माह')}</th>
                  <th className="px-4 py-2.5">{tr('Payslip No.', 'पर्ची संख्या')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('Gross', 'सकल')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('Deductions', 'कटौती')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('Net Pay', 'शुद्ध वेतन')}</th>
                  <th className="px-4 py-2.5">{tr('Status', 'स्थिति')}</th>
                  <th className="px-4 py-2.5 text-right">{tr('Actions', 'कार्य')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payslips.map((slip) => (
                  <tr key={slip.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-bold text-foreground whitespace-nowrap">
                      {slip.period_label}
                    </td>
                    <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                      {slip.payslip_number}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-foreground whitespace-nowrap">
                      {formatInr(slip.total_earnings_inr)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-rose-700 whitespace-nowrap">
                      {formatInr(slip.total_deductions_inr)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-black text-emerald-700 whitespace-nowrap">
                      {formatInr(slip.net_pay_inr)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <VFBadge variant="success" className="rounded-[3px] text-[10px] font-bold">
                        <CheckCircle2 className="h-3 w-3 mr-1" />
                        {tr('Finalized', 'अंतिम')}
                      </VFBadge>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <VFButton
                          variant="outline"
                          size="sm"
                          className="h-7 rounded-[4px] text-[11px] font-bold"
                          leftIcon={<Eye className="h-3 w-3" />}
                          onClick={() => setSelectedSlip(slip)}
                        >
                          {tr('View Slip', 'देखें')}
                        </VFButton>
                        <VFButton
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 rounded-[4px]"
                          aria-label={tr('Print Payslip', 'पर्ची प्रिंट करें')}
                          onClick={() => printPayslip(slip)}
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </VFButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </VFCard>

      {/* Payslip Detail Drawer */}
      <VFDrawer
        isOpen={Boolean(selectedSlip)}
        onClose={() => setSelectedSlip(null)}
        title={selectedSlip ? `${tr('Salary Payslip', 'वेतन पर्ची')} — ${selectedSlip.period_label}` : ''}
        description={selectedSlip?.payslip_number || ''}
        className="max-w-2xl"
        footerActions={
          selectedSlip ? (
            <div className="flex items-center justify-end gap-2 w-full">
              <VFButton
                variant="outline"
                size="sm"
                className="rounded-[4px]"
                onClick={() => setSelectedSlip(null)}
              >
                {tr('Close', 'बंद करें')}
              </VFButton>
              <VFButton
                size="sm"
                className="rounded-[4px] font-bold"
                leftIcon={<Printer className="h-3.5 w-3.5" />}
                onClick={() => printPayslip(selectedSlip)}
              >
                {tr('Print / Save PDF', 'प्रिंट / PDF सहेजें')}
              </VFButton>
            </div>
          ) : undefined
        }
      >
        {selectedSlip && (
          <div className="space-y-2.5">
            <div className="p-4 rounded-[4px] border border-border bg-slate-50/70 grid grid-cols-2 gap-3 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Employee', 'कर्मचारी')}
                </p>
                <p className="font-bold text-foreground mt-0.5">{selectedSlip.staff_name}</p>
                <p className="text-[11px] text-muted-foreground font-mono">{selectedSlip.employee_code}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Designation & Dept', 'पद एवं विभाग')}
                </p>
                <p className="font-semibold text-foreground mt-0.5">
                  {selectedSlip.designation_title || '—'}
                </p>
                <p className="text-[11px] text-muted-foreground">{selectedSlip.department_name || '—'}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Bank Account', 'बैंक खाता')}
                </p>
                <p className="font-mono font-semibold text-foreground mt-0.5">
                  {selectedSlip.bank_account_masked || tr('On Record', 'दर्ज')}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {tr('Finalized Date', 'अंतिम तिथि')}
                </p>
                <p className="font-semibold text-foreground mt-0.5">
                  {formatDisplayDate(selectedSlip.finalized_at, lang)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Earnings */}
              <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-border text-[11px] font-black uppercase tracking-wider text-foreground">
                  {tr('Earnings', 'आय')}
                </div>
                <div className="divide-y divide-border text-xs">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <span className="text-foreground font-medium">{tr('Basic Salary', 'मूल वेतन')}</span>
                    <span className="font-mono font-semibold text-foreground">
                      {formatInr(selectedSlip.base_salary_inr)}
                    </span>
                  </div>
                  {selectedSlip.line_items
                    .filter((li) => li.item_type === 'EARNING')
                    .map((li) => (
                      <div key={li.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-foreground font-medium truncate">{li.label}</p>
                          {li.notes && <p className="text-[11px] text-muted-foreground truncate">{li.notes}</p>}
                        </div>
                        <span className="font-mono font-semibold text-foreground shrink-0">
                          {formatInr(li.amount_inr)}
                        </span>
                      </div>
                    ))}
                </div>
                <div className="px-3.5 py-2.5 bg-slate-50 border-t border-border flex items-center justify-between text-xs font-black">
                  <span>{tr('Total Gross', 'कुल सकल')}</span>
                  <span className="font-mono text-foreground">{formatInr(selectedSlip.total_earnings_inr)}</span>
                </div>
              </div>

              {/* Deductions */}
              <div className="rounded-[4px] border border-border bg-white overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-border text-[11px] font-black uppercase tracking-wider text-foreground">
                  {tr('Deductions', 'कटौती')}
                </div>
                <div className="divide-y divide-border text-xs">
                  {selectedSlip.line_items.filter((li) => li.item_type === 'DEDUCTION').length === 0 ? (
                    <div className="px-3.5 py-4 text-muted-foreground">
                      {tr('No deductions applied.', 'कोई कटौती लागू नहीं।')}
                    </div>
                  ) : (
                    selectedSlip.line_items
                      .filter((li) => li.item_type === 'DEDUCTION')
                      .map((li) => (
                        <div key={li.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-foreground font-medium truncate">{li.label}</p>
                            {li.notes && <p className="text-[11px] text-muted-foreground truncate">{li.notes}</p>}
                          </div>
                          <span className="font-mono font-semibold text-rose-700 shrink-0">
                            {formatInr(li.amount_inr)}
                          </span>
                        </div>
                      ))
                  )}
                </div>
                <div className="px-3.5 py-2.5 bg-slate-50 border-t border-border flex items-center justify-between text-xs font-black">
                  <span>{tr('Total Deductions', 'कुल कटौती')}</span>
                  <span className="font-mono text-rose-700">
                    {formatInr(selectedSlip.total_deductions_inr)}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-[4px] border border-orange-200 bg-orange-50/70 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-orange-800">
                  {tr('Net Pay Disbursed', 'शुद्ध देय वेतन')}
                </p>
                <p className="text-[11px] text-orange-700 mt-0.5">{selectedSlip.period_label}</p>
              </div>
              <p className="text-2xl font-black font-mono text-foreground">
                {formatInr(selectedSlip.net_pay_inr)}
              </p>
            </div>

            {selectedSlip.remarks && (
              <div className="p-3 rounded-[4px] border border-border bg-slate-50 text-xs text-muted-foreground">
                <strong className="text-foreground">{tr('Remarks:', 'टिप्पणी:')}</strong>{' '}
                {selectedSlip.remarks}
              </div>
            )}
          </div>
        )}
      </VFDrawer>
    </div>
  );
}
