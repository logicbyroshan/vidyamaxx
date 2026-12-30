import * as React from 'react';
import { VFAvatar, VFBadge, VFButton, VFCard } from '@vidyafloww/ui';
import { Building2, IdCard, Mail, Phone, Printer, ShieldCheck } from 'lucide-react';
import { escapeHtml, formatDisplayDate, printHtmlViaIframe, type MyStaffProfile } from './types';

interface StaffIdCardPanelProps {
  profile: MyStaffProfile | null;
  fallbackName: string;
  fallbackRole: string;
  fallbackEmail: string;
  fallbackPhone: string;
  schoolName: string;
  branchName: string;
  branchCode: string;
  branchCity: string;
  activeSession: string;
  classTeacherLabel?: string;
  lang: 'en' | 'hi';
}

function buildBarcodeBars(code: string): number[] {
  const seed = code || 'VF-STAFF-001';
  const bars: number[] = [];
  for (let i = 0; i < seed.length; i += 1) {
    const ch = seed.charCodeAt(i);
    bars.push(1 + (ch % 3));
    bars.push(1 + ((ch >> 2) % 2));
    bars.push(1 + ((ch >> 4) % 3));
  }
  while (bars.length < 36) {
    bars.push(bars.length % 2 === 0 ? 2 : 1);
  }
  return bars.slice(0, 42);
}

function buildMatrixCells(code: string): boolean[][] {
  const seed = code || 'VF-STAFF-001';
  const size = 9;
  const grid: boolean[][] = [];
  for (let r = 0; r < size; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c += 1) {
      const isCorner =
        (r < 2 && c < 2) ||
        (r < 2 && c >= size - 2) ||
        (r >= size - 2 && c < 2);
      if (isCorner) {
        row.push(true);
      } else {
        const idx = (r * size + c) % seed.length;
        row.push((seed.charCodeAt(idx) + r * 7 + c * 13) % 2 === 0);
      }
    }
    grid.push(row);
  }
  return grid;
}

export function StaffIdCardPanel({
  profile,
  fallbackName,
  fallbackRole,
  fallbackEmail,
  fallbackPhone,
  schoolName,
  branchName,
  branchCode,
  branchCity,
  activeSession,
  classTeacherLabel,
  lang,
}: StaffIdCardPanelProps) {
  const isHindi = lang === 'hi';
  const tr = (en: string, hi: string) => (isHindi ? hi : en);

  const name = profile?.full_name || fallbackName;
  const empCode = profile?.employee_code || 'VF-FAC-001';
  const designation = profile?.designation_title || fallbackRole;
  const department = profile?.department_name || 'Academics';
  const email = profile?.email || fallbackEmail || '—';
  const phone = profile?.phone || fallbackPhone || '—';
  const school = profile?.school_name || schoolName || 'AdarshFlow School';
  const campus = profile?.branch_name || branchName || branchCode || 'Main Campus';
  const city = profile?.branch_city || branchCity || '';
  const joining = formatDisplayDate(profile?.joining_date, lang);
  const subjectLine = [profile?.primary_subject, profile?.secondary_subject].filter(Boolean).join(' · ');
  const mentorLabel = classTeacherLabel || profile?.class_mentor_label || '';

  const validThroughYear = React.useMemo(() => {
    const match = activeSession.match(/(\d{4})\D+(\d{2,4})/);
    if (!match) return new Date().getFullYear() + 1;
    const end = match[2];
    return end.length === 2 ? Number(`20${end}`) : Number(end);
  }, [activeSession]);

  const barcodeBars = React.useMemo(() => buildBarcodeBars(empCode), [empCode]);
  const matrixCells = React.useMemo(() => buildMatrixCells(`${empCode}|${school}`), [empCode, school]);

  const barcodeLayout = React.useMemo(() => {
    let cursor = 0;
    const rects: Array<{ x: number; width: number; draw: boolean; key: string }> = [];
    for (let idx = 0; idx < barcodeBars.length; idx += 1) {
      const width = barcodeBars[idx] * 2.2;
      rects.push({ x: cursor, width, draw: idx % 2 === 0, key: `${idx}-${cursor}` });
      cursor += width + 1.5;
    }
    return { rects, totalWidth: Math.max(cursor, 1) };
  }, [barcodeBars]);

  const handlePrint = () => {
    const barcodeRects = barcodeLayout.rects
      .filter((r) => r.draw)
      .map(
        (r) =>
          `<rect x="${r.x.toFixed(1)}" y="0" width="${r.width.toFixed(1)}" height="28" fill="#0f172a" />`
      )
      .join('');
    const bx = barcodeLayout.totalWidth;

    const qrRects = matrixCells
      .flatMap((row, r) =>
        row.map((on, c) =>
          on
            ? `<rect x="${c * 6}" y="${r * 6}" width="5.2" height="5.2" fill="#0f172a" />`
            : ''
        )
      )
      .join('');

    const initials = name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');

    const html = `
      <style>
        @page { size: A4 landscape; margin: 16mm; }
        body { font-family: "Anek Devanagari", Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
        .sheet-title { font-size: 13px; font-weight: 700; color: #475569; margin: 0 0 18px; letter-spacing: 0.04em; text-transform: uppercase; }
        .pair { display: flex; gap: 28px; align-items: flex-start; flex-wrap: wrap; }
        .card { width: 340px; min-height: 222px; border: 1.5px solid #cbd5e1; border-radius: 4px; overflow: hidden; box-sizing: border-box; background: #ffffff; display: flex; flex-direction: column; justify-content: space-between; }
        .hdr { background: #0f172a; color: #fff; padding: 12px 14px; display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #ea580c; }
        .school { font-size: 13px; font-weight: 800; letter-spacing: 0.01em; line-height: 1.2; }
        .sub { font-size: 9px; color: #cbd5e1; text-transform: uppercase; letter-spacing: 0.08em; margin-top: 2px; }
        .tag { font-size: 9px; font-weight: 800; background: #ea580c; color: #fff; padding: 3px 7px; border-radius: 3px; text-transform: uppercase; letter-spacing: 0.06em; }
        .body { padding: 14px; display: flex; gap: 12px; align-items: flex-start; flex: 1; }
        .avatar { width: 64px; height: 74px; border: 1px solid #fdba74; border-radius: 4px; background: #fff7ed; color: #c2410c; font-size: 22px; font-weight: 900; display: flex; align-items: center; justify-content: center; flex-shrink: 0; overflow: hidden; }
        .avatar img { width: 100%; height: 100%; object-fit: cover; }
        .name { font-size: 15px; font-weight: 800; color: #0f172a; line-height: 1.2; }
        .role { font-size: 11px; font-weight: 700; color: #c2410c; margin-top: 2px; }
        .meta { margin-top: 8px; display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; font-size: 9.5px; }
        .meta .k { color: #64748b; text-transform: uppercase; font-weight: 700; font-size: 8px; letter-spacing: 0.05em; }
        .meta .v { color: #0f172a; font-weight: 700; }
        .ftr { border-top: 1px solid #e2e8f0; padding: 8px 14px; background: #f8fafc; display: flex; justify-content: space-between; align-items: center; }
        .code { font-family: monospace; font-size: 10px; font-weight: 800; color: #0f172a; }
        .back-body { padding: 14px; font-size: 10px; color: #334155; display: flex; gap: 14px; flex: 1; }
        .back-row { margin-bottom: 7px; }
        .back-k { font-size: 8px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; font-weight: 700; }
        .back-v { font-size: 10px; font-weight: 600; color: #0f172a; margin-top: 1px; }
        .sig { border-top: 1px solid #94a3b8; padding-top: 3px; font-size: 8.5px; color: #475569; text-align: center; width: 115px; }
      </style>
      <p class="sheet-title">${escapeHtml(school)} — Staff Identity Card (${escapeHtml(empCode)})</p>
      <div class="pair">
        <div class="card">
          <div class="hdr">
            <div>
              <div class="school">${escapeHtml(school)}</div>
              <div class="sub">${escapeHtml(campus)}${city ? ` · ${escapeHtml(city)}` : ''}</div>
            </div>
            <div class="tag">STAFF ID</div>
          </div>
          <div class="body">
            <div class="avatar">${profile?.avatar_url ? `<img src="${escapeHtml(profile.avatar_url)}" alt="${escapeHtml(name)}" />` : escapeHtml(initials || 'ST')}</div>
            <div style="flex:1; min-width:0;">
              <div class="name">${escapeHtml(name)}</div>
              <div class="role">${escapeHtml(designation)}</div>
              <div class="meta">
                <div><div class="k">Employee ID</div><div class="v">${escapeHtml(empCode)}</div></div>
                <div><div class="k">Department</div><div class="v">${escapeHtml(department)}</div></div>
                <div><div class="k">Joined</div><div class="v">${escapeHtml(joining)}</div></div>
                <div><div class="k">Valid Thru</div><div class="v">Mar ${validThroughYear}</div></div>
              </div>
            </div>
          </div>
          <div class="ftr">
            <span class="code">${escapeHtml(empCode)}</span>
            <svg width="${bx.toFixed(1)}" height="28" viewBox="0 0 ${bx.toFixed(1)} 28">${barcodeRects}</svg>
          </div>
        </div>

        <div class="card">
          <div class="hdr">
            <div>
              <div class="school">Institutional Verification</div>
              <div class="sub">Session ${escapeHtml(activeSession)}</div>
            </div>
            <div class="tag">BACK</div>
          </div>
          <div class="back-body">
            <div style="flex:1;">
              <div class="back-row"><div class="back-k">Contact Phone</div><div class="back-v">${escapeHtml(phone)}</div></div>
              <div class="back-row"><div class="back-k">Institutional Email</div><div class="back-v" style="word-break:break-all;">${escapeHtml(email)}</div></div>
              ${subjectLine ? `<div class="back-row"><div class="back-k">Subjects</div><div class="back-v">${escapeHtml(subjectLine)}</div></div>` : ''}
              <div class="back-row"><div class="back-k">Return Notice</div><div class="back-v" style="font-weight:500;font-size:9px;color:#475569;">If found, please return to the Administrative Office, ${escapeHtml(school)}.</div></div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:space-between;">
              <svg width="54" height="54" viewBox="0 0 54 54" style="border:1px solid #cbd5e1;padding:3px;border-radius:3px;">${qrRects}</svg>
              <div style="font-size:8px;color:#64748b;font-family:monospace;">${escapeHtml(empCode)}</div>
            </div>
          </div>
          <div class="ftr">
            <span style="font-size:9px;color:#64748b;">Campus: ${escapeHtml(branchCode || campus)}</span>
            <div class="sig">Authorised Signatory</div>
          </div>
        </div>
      </div>
    `;
    printHtmlViaIframe(html, `Staff ID Card - ${empCode}`);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-foreground flex items-center gap-2">
            <IdCard className="h-4 w-4 text-primary" />
            {tr('Digital Staff Identity Card', 'डिजिटल स्टाफ़ पहचान पत्र')}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {tr(
              'Official front and back institutional ID card ready to print or save as PDF.',
              'प्रिंट करने या PDF सहेजने के लिए आधिकारिक आगे व पीछे का पहचान पत्र।'
            )}
          </p>
        </div>
        <VFButton
          size="sm"
          className="rounded-[4px] font-bold"
          leftIcon={<Printer className="h-3.5 w-3.5" />}
          onClick={handlePrint}
        >
          {tr('Print / Save PDF', 'प्रिंट / PDF सहेजें')}
        </VFButton>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* FRONT CARD */}
        <div className="rounded-[4px] border border-border bg-white overflow-hidden shadow-xs flex flex-col justify-between">
          <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b-2 border-orange-500">
            <div className="min-w-0">
              <p className="text-sm font-black tracking-tight truncate">{school}</p>
              <p className="text-[10px] uppercase tracking-wider text-slate-300 truncate mt-0.5">
                {campus}
                {city ? ` · ${city}` : ''}
              </p>
            </div>
            <VFBadge className="rounded-[3px] bg-orange-600 text-white border-0 text-[10px] font-black uppercase tracking-wider shrink-0">
              {tr('Staff ID', 'स्टाफ़ आईडी')}
            </VFBadge>
          </div>

          <div className="p-4 flex gap-4 items-start flex-1">
            <VFAvatar
              src={profile?.avatar_url || undefined}
              fallback={name}
              className="h-24 w-20 rounded-[4px] text-2xl font-black bg-orange-50 text-orange-700 border border-orange-200 shrink-0"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <h4 className="text-base font-black text-foreground leading-tight truncate">{name}</h4>
                <p className="text-xs font-bold text-orange-700 mt-0.5">{designation}</p>
                {mentorLabel && (
                  <VFBadge variant="outline" className="rounded-[3px] text-[10px] font-bold mt-1.5">
                    {tr('Class Teacher', 'कक्षा अध्यापक')}: {mentorLabel}
                  </VFBadge>
                )}
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 pt-2 border-t border-border/70">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Employee ID', 'कर्मचारी आईडी')}
                  </p>
                  <p className="text-xs font-bold font-mono text-foreground">{empCode}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Department', 'विभाग')}
                  </p>
                  <p className="text-xs font-semibold text-foreground truncate">{department}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Joining Date', 'नियुक्ति तिथि')}
                  </p>
                  <p className="text-xs font-semibold text-foreground">{joining}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Valid Through', 'वैधता')}
                  </p>
                  <p className="text-xs font-bold text-emerald-700">Mar {validThroughYear}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-t border-border flex items-center justify-between gap-3">
            <span className="text-[11px] font-mono font-bold text-foreground">{empCode}</span>
            <svg
              viewBox={`0 0 ${barcodeLayout.totalWidth} 28`}
              className="h-7 w-44"
              aria-label={`Barcode ${empCode}`}
            >
              {barcodeLayout.rects
                .filter((r) => r.draw)
                .map((r) => (
                  <rect
                    key={r.key}
                    x={r.x}
                    y={0}
                    width={r.width}
                    height={28}
                    fill="#0f172a"
                  />
                ))}
            </svg>
          </div>
        </div>

        {/* BACK CARD */}
        <div className="rounded-[4px] border border-border bg-white overflow-hidden shadow-xs flex flex-col justify-between">
          <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between border-b-2 border-orange-500">
            <div className="min-w-0">
              <p className="text-sm font-black tracking-tight flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-orange-400 shrink-0" />
                {tr('Institutional Verification', 'संस्थानिक सत्यापन')}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-slate-300 mt-0.5">
                {tr('Academic Session', 'शैक्षणिक सत्र')} {activeSession}
              </p>
            </div>
            <VFBadge className="rounded-[3px] bg-slate-700 text-slate-100 border-0 text-[10px] font-bold uppercase tracking-wider shrink-0">
              {tr('Back', 'पीछे')}
            </VFBadge>
          </div>

          <div className="p-4 flex gap-4 flex-1">
            <div className="flex-1 min-w-0 space-y-2.5 text-xs">
              <div className="flex items-start gap-2">
                <Phone className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Contact Number', 'संपर्क नंबर')}
                  </p>
                  <p className="font-mono font-semibold text-foreground">{phone}</p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Mail className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Institutional Email', 'संस्थानिक ईमेल')}
                  </p>
                  <p className="font-semibold text-foreground break-all">{email}</p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <Building2 className="h-3.5 w-3.5 text-muted-foreground mt-0.5 shrink-0" />
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Campus & Office', 'परिसर एवं कक्ष')}
                  </p>
                  <p className="font-semibold text-foreground">
                    {campus}
                    {profile?.room_number ? ` · ${profile.room_number}` : ''}
                  </p>
                </div>
              </div>

              {subjectLine && (
                <div className="pt-1.5 border-t border-border/70">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    {tr('Assigned Subjects', 'निर्धारित विषय')}
                  </p>
                  <p className="font-semibold text-foreground mt-0.5">{subjectLine}</p>
                </div>
              )}

              <p className="text-[11px] leading-relaxed text-muted-foreground pt-1">
                {tr(
                  `This card is the property of ${school}. If found, please return it to the School Administrative Office.`,
                  `यह कार्ड ${school} की संपत्ति है। यदि यह मिले, तो कृपया इसे विद्यालय के प्रशासनिक कार्यालय में जमा करें।`
                )}
              </p>
            </div>

            <div className="flex flex-col items-center justify-between shrink-0 gap-2">
              <div className="p-2 rounded-[4px] border border-border bg-white">
                <svg width="72" height="72" viewBox="0 0 54 54" aria-label={`QR ${empCode}`}>
                  {matrixCells.map((row, r) =>
                    row.map((on, c) =>
                      on ? (
                        <rect key={`${r}-${c}`} x={c * 6} y={r * 6} width={5.2} height={5.2} fill="#0f172a" />
                      ) : null
                    )
                  )}
                </svg>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground">{empCode}</span>
            </div>
          </div>

          <div className="px-4 py-2.5 bg-slate-50 border-t border-border flex items-end justify-between gap-3">
            <span className="text-[11px] font-semibold text-muted-foreground">
              {tr('Status', 'स्थिति')}:{' '}
              <strong className="text-emerald-700">{profile?.employment_status || 'Active'}</strong>
            </span>
            <div className="w-32 border-t border-slate-400 pt-1 text-center text-[10px] font-semibold text-muted-foreground">
              {tr('Principal / Admin', 'प्रधानाचार्य / एडमिन')}
            </div>
          </div>
        </div>
      </div>

      {/* Institutional Details Reference */}
      <VFCard
        title={tr('ID Card & Service Details', 'आईडी कार्ड एवं सेवा विवरण')}
        className="rounded-[4px] border-border/80 bg-card shadow-xs"
        bodyClassName="p-2.5"
      >
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-[4px] border border-border bg-slate-50/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Qualification', 'योग्यता')}
            </p>
            <p className="text-xs font-semibold text-foreground mt-1">{profile?.qualification || '—'}</p>
          </div>
          <div className="p-3 rounded-[4px] border border-border bg-slate-50/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Experience', 'अनुभव')}
            </p>
            <p className="text-xs font-semibold text-foreground mt-1">
              {profile?.experience_years ? `${profile.experience_years} ${tr('Years', 'वर्ष')}` : '—'}
            </p>
          </div>
          <div className="p-3 rounded-[4px] border border-border bg-slate-50/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Weekly Periods', 'साप्ताहिक पीरियड')}
            </p>
            <p className="text-xs font-semibold text-foreground mt-1 font-mono">
              {profile ? `${profile.weekly_periods_load ?? 0} / ${profile.max_weekly_periods ?? 30}` : '—'}
            </p>
          </div>
          <div className="p-3 rounded-[4px] border border-border bg-slate-50/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr('Campus Code', 'परिसर कोड')}
            </p>
            <p className="text-xs font-bold font-mono text-foreground mt-1">
              {profile?.branch_code || branchCode || '—'}
            </p>
          </div>
        </div>
      </VFCard>
    </div>
  );
}
