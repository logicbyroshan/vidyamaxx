import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer, VFSearchBar, VFTable, VFTableBody, VFTableCell, VFTableHead, VFTableRow } from '@vidyafloww/ui';
import { IdCard, Printer } from 'lucide-react';
import { useGlobalStore } from '../stores/globalStore';
import { useTranslation } from '../hooks/useTranslation';

interface CardRecord {
  id: string;
  full_name: string;
  admission_number: string;
  current_roll_number: number | null;
  class_section_label: string;
  avatar_url: string;
}

export default function IdCards() {
  const { lang } = useTranslation();
  const tr = (en: string, hi: string) => lang === 'hi' ? hi : en;
  const member = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const key = ['student-id-cards', member?.id, member?.school_id, branch, search.trim()];
  const query = useQuery({
    queryKey: key,
    enabled: Boolean(member?.school_id),
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => (await apiClient.get<{ results: CardRecord[] }>(
      '/api/v1/students/id-cards/',
      { params: { search: search.trim() || undefined, limit: 200 }, signal },
    )).data.results,
  });
  const students = query.data ?? [];
  const cards = useMemo(() => students.filter((s) => selected.includes(s.id)), [students, selected]);
  const selectAll = () => setSelected(students.map((s) => s.id));
  const toggle = (id: string) => setSelected((old) => old.includes(id) ? old.filter((x) => x !== id) : [...old, id]);
  const schoolName = useGlobalStore((s) => s.schoolProfile.name);

  return <VFPageContainer className="space-y-4">
    <style>{'@media print { body * { visibility:hidden !important } #student-id-card-print,#student-id-card-print * {visibility:visible !important} #student-id-card-print {position:absolute;inset:0;width:100%;display:grid;grid-template-columns:repeat(2,85.6mm);gap:5mm;padding:8mm} .id-card {width:85.6mm;height:54mm;break-inside:avoid;border:1px solid #64748b;padding:5mm;background:#fff;color:#0f172a} }'}</style>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3"><IdCard className="h-6 w-6 text-primary"/><div>
        <h1 className="text-xl font-bold">{tr('Student ID cards','छात्र पहचान पत्र')}</h1>
        <p className="text-sm text-muted-foreground">{tr('Select active students and print a batch of school cards.','सक्रिय छात्रों को चुनकर स्कूल पहचान पत्र प्रिंट करें।')}</p>
      </div></div>
      <div className="flex gap-2">
        <VFButton variant="outline" onClick={selectAll} disabled={!students.length}>{tr('Select visible','दिख रहे चुनें')}</VFButton>
        <VFButton onClick={() => window.print()} disabled={!cards.length}><Printer className="mr-2 h-4 w-4"/>{tr('Print cards','कार्ड प्रिंट करें')} ({cards.length})</VFButton>
      </div>
    </header>
    <VFCard className="space-y-3 p-4">
      <VFSearchBar value={search} onSearch={setSearch} showShortcut={false} placeholder={tr('Search name, admission number, or class','नाम, प्रवेश संख्या या कक्षा खोजें')}/>
      {query.isError ? <p role="alert" className="text-sm text-destructive">{tr('Could not load student records. Check your access and try again.','छात्र रिकॉर्ड नहीं लोड हुए। अनुमति जाँचकर फिर प्रयास करें।')}</p> :
        <VFTable><VFTableHead><VFTableRow><VFTableCell>{tr('Select','चुनें')}</VFTableCell><VFTableCell>{tr('Student','छात्र')}</VFTableCell><VFTableCell>{tr('Class','कक्षा')}</VFTableCell><VFTableCell>{tr('Admission no.','प्रवेश संख्या')}</VFTableCell></VFTableRow></VFTableHead><VFTableBody>
          {students.map((student) => <VFTableRow key={student.id}>
            <VFTableCell><input aria-label={tr('Select','चुनें') + ' ' + student.full_name} type="checkbox" checked={selected.includes(student.id)} onChange={() => toggle(student.id)}/></VFTableCell>
            <VFTableCell>{student.full_name}</VFTableCell><VFTableCell>{student.class_section_label}</VFTableCell><VFTableCell>{student.admission_number}</VFTableCell>
          </VFTableRow>)}
        </VFTableBody></VFTable>}
      {!query.isLoading && !students.length && <p className="text-sm text-muted-foreground">{tr('No active students found.','सक्रिय छात्र नहीं मिले।')}</p>}
    </VFCard>
    <div id="student-id-card-print" className="hidden">
      {cards.map((student) => <article className="id-card" key={student.id}>
        <div className="border-b border-slate-300 pb-2 text-center">
          <div className="text-base font-bold">{schoolName}</div>
          <div className="text-xs text-slate-600">{tr('STUDENT IDENTITY CARD','छात्र पहचान पत्र')}</div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          {student.avatar_url && <img src={student.avatar_url} alt="" className="h-16 w-14 border border-slate-300 object-cover"/>}
          <div className="min-w-0 space-y-1 text-sm">
            <div className="break-words text-base font-bold">{student.full_name}</div>
            <div>{tr('Admission','प्रवेश')}: {student.admission_number}</div>
            <div>{tr('Class','कक्षा')}: {student.class_section_label}</div>
            {student.current_roll_number !== null && <div>{tr('Roll no.','अनुक्रमांक')}: {student.current_roll_number}</div>}
          </div>
        </div>
        <footer className="mt-3 border-t border-slate-300 pt-2 text-xs text-slate-600">
          {lang === 'hi' ? 'विद्यालय द्वारा जारी' : 'Issued by the school'}
        </footer>
      </article>)}
    </div>
  </VFPageContainer>;
}
