import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import { VFButton, VFCard, VFPageContainer, VFTable } from '@vidyafloww/ui';
import { useTranslation } from '../hooks/useTranslation';
import { useGlobalStore } from '../stores/globalStore';

const url = '/timetable/generate/';
const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hindi = ['सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
const empty = { subject_name: '', teacher_name: '', room_label: '', count: 1 };
type Slot = Omit<typeof empty, 'count'> & { day_of_week: string; period_number: number; time_label: string };
const field = 'h-9 rounded-[4px] border bg-background px-2 text-sm min-w-0';

export default function Scheduler() {
  const membership = useGlobalStore((s) => s.activeMembership);
  const branch = useGlobalStore((s) => s.activeBranchId);
  const scope = [membership?.id, membership?.school_id, branch].join('/');
  return membership?.user_type === 'SCHOOL_ADMIN' ? <Planner key={scope} scope={scope} /> : null;
}

function Planner({ scope }: { scope: string }) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const [section, setSection] = useState('');
  const [days, setDays] = useState(weekdays.slice(0, 5));
  const [lessons, setLessons] = useState([empty]);
  const staff = useQuery({
    queryKey: ['scheduler-staff', scope],
    queryFn: async ({ signal }) => (await apiClient.get<{ teachers: string[] }>(url, { signal })).data.teachers,
  });
  const plan = useMutation({
    mutationFn: async (expected?: Slot[]) => (await apiClient.post<{ results: Slot[]; applied: boolean }>(
      url, { class_section_label: section, days, lessons, expected },
    )).data,
  });
  const change = (index: number, patch: Partial<typeof empty>) => {
    plan.reset();
    setLessons(lessons.map((item, i) => i === index ? { ...item, ...patch } : item));
  };
  const columns = hi ? ['दिन', 'पीरियड', 'समय', 'विषय', 'शिक्षक', 'कक्ष'] :
    ['Day', 'Period', 'Time', 'Subject', 'Teacher', 'Room'];
  return (
    <VFPageContainer className="space-y-4">
      <h1 className="text-xl font-bold">{hi ? 'स्वचालित समय सारणी' : 'Timetable generator'}</h1>
      <VFCard className="p-4">
        <form onSubmit={(e) => { e.preventDefault(); plan.mutate(undefined); }}>
          <fieldset disabled={plan.isPending} className="space-y-4">
            <p className="text-sm text-muted-foreground">{hi ? 'प्रति सप्ताह आवश्यक पीरियड जोड़ें। मौजूदा समय सारणी नहीं बदलेगी।' :
              'Enter weekly periods per subject. Existing lessons are preserved.'}</p>
            <div className="flex items-center gap-4 flex-wrap">
              <label>{hi ? 'कक्षा और अनुभाग' : 'Class and section'} <input className={field} required
                placeholder="6-A" maxLength={40} value={section}
                onChange={(e) => { setSection(e.target.value); plan.reset(); }} /></label>
              {weekdays.map((day, i) => <label key={day}>
                <input type="checkbox" checked={days.includes(day)} onChange={(e) => {
                  setDays(e.target.checked ? [...days, day] : days.filter((d) => d !== day));
                  plan.reset();
                }} /> {hi ? hindi[i] : day}
              </label>)}
            </div>
            {lessons.map((item, i) => (
              <div key={i} className="grid grid-cols-[2fr_2fr_1fr_1fr_auto] gap-2 items-end">
                <label className="grid">{columns[3]}<input required className={field} maxLength={120}
                  value={item.subject_name} onChange={(e) => change(i, { subject_name: e.target.value })} /></label>
                <label className="grid">{columns[4]}<select required className={field} value={item.teacher_name}
                  onChange={(e) => change(i, { teacher_name: e.target.value })}>
                  <option value="">{hi ? 'चुनें' : 'Select'}</option>
                  {staff.data?.map((name) => <option key={name}>{name}</option>)}
                </select></label>
                <label className="grid">{columns[5]}<input required className={field} maxLength={60}
                  value={item.room_label} onChange={(e) => change(i, { room_label: e.target.value })} /></label>
                <label className="grid">{hi ? 'प्रति सप्ताह' : 'Per week'}<input type="number" min={1} max={42} required
                  className={field} value={item.count || ''} onChange={(e) => change(i, { count: Number(e.target.value) })} /></label>
                <VFButton type="button" variant="outline" disabled={lessons.length === 1}
                  onClick={() => { setLessons(lessons.filter((_, j) => i !== j)); plan.reset(); }}>
                  {hi ? 'हटाएँ' : 'Remove'}
                </VFButton>
              </div>
            ))}
            <div className="flex gap-2">
              <VFButton type="button" variant="outline" disabled={lessons.length >= 42}
                onClick={() => { setLessons([...lessons, empty]); plan.reset(); }}>
                {hi ? 'विषय जोड़ें' : 'Add subject'}
              </VFButton>
              <VFButton type="submit" disabled={!days.length || !staff.data?.length}>{hi ? 'पूर्वावलोकन' : 'Preview'}</VFButton>
            </div>
          </fieldset>
        </form>
        {staff.isError && <VFButton onClick={() => staff.refetch()}>{hi ? 'पुनः प्रयास करें' : 'Retry loading teachers'}</VFButton>}
        {staff.data?.length === 0 && <p>{hi ? 'पहले सक्रिय शिक्षक जोड़ें।' : 'Add active teachers to this branch first.'}</p>}
        {plan.isError && <p role="alert">{hi ? 'दिन या पीरियड जाँचकर पुनः पूर्वावलोकन करें।' :
          'Unable to schedule. Check availability, days and lesson counts, then preview again.'}</p>}
      </VFCard>
      {plan.data && <VFCard className="p-4 space-y-3">
        <VFTable>
          <thead><tr>{columns.map((name) => <th className="text-left p-2" key={name}>{name}</th>)}</tr></thead>
          <tbody>{plan.data.results.map((row) => <tr className="border-t" key={row.day_of_week + row.period_number}>
            {[hi ? hindi[weekdays.indexOf(row.day_of_week)] : row.day_of_week, row.period_number, row.time_label,
              row.subject_name, row.teacher_name, row.room_label].map((value, i) => <td key={i} className="p-2">{value}</td>)}
          </tr>)}</tbody>
        </VFTable>
        {plan.data.applied ? <p role="status">{hi ? 'समय सारणी सहेजी गई।' : 'Timetable saved.'}</p> :
          <VFButton disabled={plan.isPending} onClick={() => plan.mutate(plan.data.results)}>
            {hi ? 'सभी पीरियड सहेजें' : 'Save all periods'}
          </VFButton>}
      </VFCard>}
    </VFPageContainer>
  );
}
