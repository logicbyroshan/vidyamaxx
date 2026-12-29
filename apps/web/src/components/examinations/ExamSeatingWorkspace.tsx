import { useState, type FormEvent, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCheckbox,
  VFConfirmDialog,
  VFDataTable,
  VFDrawer,
  VFInput,
  VFPageToolbar,
  VFSearchBar,
  VFSelect,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
  type ColumnDef,
} from '@vidyafloww/ui';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';
import { splitClassSection } from '@vidyafloww/utils';

const endpoint = '/api/v1/examinations/seating/';
const publishEndpoint = '/api/v1/examinations/seating-plans/';
const pageSize = 25;

type Sitting = 'morning' | 'afternoon';
type Translate = (en: string, hi: string) => string;
type Page<Row> = { results: Row[]; count: number };
type Student = {
  id: string;
  full_name: string;
  admission_number: string;
  class_section_label: string;
};
type Exam = { id: string; code: string; name: string; start_date: string; end_date: string };
type Plan = {
  id: string;
  examination: string;
  exam_name: string;
  exam_date: string;
  sitting: Sitting;
  room: string;
  capacity: number;
  assigned_count: number;
  is_published: boolean;
  published_at: string | null;
  updated_at: string;
};
type Detail = Plan & { seats: { number: number; student: Student }[] };

export function useSeatingAccess(action = 'view') {
  return useGlobalStore((state) => {
    const roles = getEffectiveRoles(state.activeMembership, state.memberships);
    const privilegedRoles: readonly string[] = [
      ROLES.PLATFORM_ADMIN,
      ROLES.PLATFORM_EXECUTIVE,
      ROLES.SCHOOL_ADMIN,
      ROLES.SCHOOL_EXECUTIVE,
    ];
    if (roles.some((r) => privilegedRoles.includes(r))) {
      return true;
    }
    if (!roles.includes(ROLES.TEACHER)) return false;
    return state.responsibilities.some(
      (grant) =>
        grant.work_division === 'examinations' &&
        ['*', 'seating'].includes(grant.submodule_code || '*') &&
        grant.actions.some((allowed) => allowed === action || allowed === 'manage') &&
        (!grant.branch_ids?.length || grant.branch_ids.includes(state.activeBranchId ?? '')) &&
        !grant.grade_class_ids?.length &&
        !grant.section_ids?.length &&
        !grant.subject_ids?.length,
    );
  });
}

function sittingLabel(sitting: Sitting, t: Translate) {
  return sitting === 'morning' ? t('Morning', 'पूर्वाह्न') : t('Afternoon', 'अपराह्न');
}

function failureMessage(error: unknown, t: Translate) {
  const code = error instanceof ApiError ? error.code : undefined;
  switch (code) {
    case 'SEATING_ROOM_BOOKED':
      return t(
        'This room is already booked for this sitting.',
        'यह कमरा इस पाली के लिए पहले से आरक्षित है।',
      );
    case 'STUDENT_ALREADY_SEATED':
      return t(
        'A selected student already has a seat for this sitting.',
        'किसी चयनित विद्यार्थी की इस पाली में सीट पहले से है।',
      );
    case 'SEATING_PLAN_CHANGED':
      return t(
        'This plan changed. Reopen it before editing.',
        'योजना बदल गई है। संपादन से पहले इसे फिर खोलें।',
      );
    default:
      return t(
        'Could not save the seating plan. Check the branch, dates and selected students.',
        'बैठक योजना सहेजी नहीं गई। शाखा, तिथि और विद्यार्थी जाँचें।',
      );
  }
}

export function ExamSeatingWorkspace({ tabs }: { tabs: ReactNode }) {
  const { lang } = useTranslation();
  const t: Translate = (en, hi) => (lang === 'hi' ? hi : en);
  const membership = useGlobalStore((state) => state.activeMembership);
  const branch = useGlobalStore((state) => state.activeBranchId);
  const canCreate = useSeatingAccess('create');
  const canEdit = useSeatingAccess('edit');
  const canDelete = useSeatingAccess('delete');
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [drawer, setDrawer] = useState<
    { mode: 'create' } | { mode: 'view' | 'edit'; plan: Plan } | null
  >(null);
  const [remove, setRemove] = useState<Plan | null>(null);
  const [publishTarget, setPublishTarget] = useState<{ plan: Plan; publish: boolean } | null>(null);
  const queryKey = [endpoint, membership?.id, branch];
  const activePlan = drawer && drawer.mode !== 'create' ? drawer.plan : null;
  const register = useQuery({
    queryKey: [...queryKey, 'list', page, search],
    gcTime: 0,
    enabled: Boolean(branch),
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<Page<Plan>>(endpoint, {
          signal,
          params: { q: search, offset: (page - 1) * pageSize, limit: pageSize },
        })
      ).data,
  });
  const detail = useQuery({
    queryKey: [...queryKey, 'detail', activePlan?.id],
    gcTime: 0,
    enabled: Boolean(activePlan),
    queryFn: async ({ signal }) =>
      (await apiClient.get<Detail>(endpoint + activePlan?.id + '/', { signal })).data,
  });
  const deletion = useMutation({
    mutationFn: (plan: Plan) => apiClient.delete(endpoint + plan.id + '/'),
    onSuccess: async () => {
      setRemove(null);
      setDrawer(null);
      setPage(1);
      await queryClient.invalidateQueries({ queryKey });
      toast.success(t('Seating plan deleted.', 'बैठक योजना हटाई गई।'));
    },
    onError: () =>
      toast.error(t('Could not delete the seating plan.', 'बैठक योजना हटाई नहीं जा सकी।')),
  });
  const publication = useMutation({
    mutationFn: ({ plan, publish }: { plan: Plan; publish: boolean }) =>
      apiClient.post<Detail>(
        `${publishEndpoint}${plan.id}/${publish ? 'publish' : 'unpublish'}/`,
      ),
    onSuccess: async (response, variables) => {
      setPublishTarget(null);
      setDrawer((current) =>
        current && current.mode === 'view' && current.plan.id === variables.plan.id
          ? { mode: 'view', plan: response.data }
          : current,
      );
      await queryClient.invalidateQueries({ queryKey });
      toast.success(
        variables.publish
          ? t('Seating plan published to families.', 'बैठक योजना परिवारों के लिए प्रकाशित की गई।')
          : t('Seating plan moved back to draft.', 'बैठक योजना वापस ड्राफ्ट में रखी गई।'),
      );
    },
    onError: (error, variables) => {
      const msg =
        error instanceof ApiError && error.message
          ? error.message
          : variables.publish
            ? t(
                'Could not publish the seating plan. Ensure at least one seat is assigned.',
                'बैठक योजना प्रकाशित नहीं की जा सकी। सुनिश्चित करें कि कम से कम एक सीट आवंटित है।',
              )
            : t(
                'Could not unpublish the seating plan.',
                'बैठक योजना का प्रकाशन रद्द नहीं किया जा सका।',
              );
      toast.error(msg);
    },
  });

  if (!branch)
    return (
      <>
        <VFPageToolbar>{tabs}</VFPageToolbar>
        <p className="p-3 text-sm text-muted-foreground">
          {t('Select a branch to plan seating.', 'बैठक योजना के लिए शाखा चुनें।')}
        </p>
      </>
    );

  const columns: ColumnDef<Plan>[] = [
    { accessorKey: 'exam_name', header: t('Examination', 'परीक्षा') },
    { accessorKey: 'exam_date', header: t('Date', 'तिथि') },
    {
      accessorKey: 'sitting',
      header: t('Sitting', 'पाली'),
      cell: (row) => sittingLabel(row.sitting, t),
    },
    { accessorKey: 'room', header: t('Room', 'कक्ष') },
    {
      accessorKey: 'capacity',
      header: t('Assigned / capacity', 'आवंटित / क्षमता'),
      cell: (row) => `${row.assigned_count} / ${row.capacity}`,
    },
    {
      accessorKey: 'is_published',
      header: t('Status', 'स्थिति'),
      cell: (row) => (
        <VFBadge variant={row.is_published ? 'success' : 'default'}>
          {row.is_published ? t('Published', 'प्रकाशित') : t('Draft', 'ड्राफ्ट')}
        </VFBadge>
      ),
    },
    {
      accessorKey: 'id',
      header: t('Actions', 'कार्रवाई'),
      cell: (plan) => (
        <div className="flex items-center gap-1.5">
          <VFButton size="sm" variant="outline" onClick={() => setDrawer({ mode: 'view', plan })}>
            {t('View seats', 'सीटें देखें')}
          </VFButton>
          {canEdit && (
            <VFButton
              size="sm"
              variant={plan.is_published ? 'outline' : 'primary'}
              disabled={!plan.is_published && plan.assigned_count === 0}
              onClick={() => setPublishTarget({ plan, publish: !plan.is_published })}
            >
              {plan.is_published ? t('Unpublish', 'प्रकाशन रद्द करें') : t('Publish', 'प्रकाशित करें')}
            </VFButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <section className="min-h-0 flex flex-1 flex-col overflow-hidden">
      <VFPageToolbar>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {tabs}
          <VFSearchBar
            size="sm"
            className="w-52"
            showShortcut={false}
            value={search}
            placeholder={t('Search examination or room…', 'परीक्षा या कक्ष खोजें…')}
            onSearch={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
        </div>
        {canCreate && (
          <VFButton
            size="sm"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setDrawer({ mode: 'create' })}
          >
            {t('Add seating plan', 'बैठक योजना जोड़ें')}
          </VFButton>
        )}
      </VFPageToolbar>
      <div className="flex min-h-0 flex-1 p-3">
        {register.isError ? (
          <div role="alert" className="flex items-center gap-2 text-sm">
            <span>{t('Seating plans could not be loaded.', 'बैठक योजनाएँ लोड नहीं हो सकीं।')}</span>
            <VFButton size="sm" variant="outline" onClick={() => register.refetch()}>
              {t('Retry', 'फिर प्रयास करें')}
            </VFButton>
          </div>
        ) : (
          <VFDataTable
            columns={columns}
            data={register.data?.results ?? []}
            showSearch={false}
            showColumnToggle={false}
            isLoading={register.isPending}
            emptyTitle={t('No seating plans', 'कोई बैठक योजना नहीं')}
            emptyDescription={t(
              'Room assignments for this branch appear here.',
              'इस शाखा के कक्ष आवंटन यहाँ दिखेंगे।',
            )}
            pagination={{
              currentPage: page,
              totalPages: Math.max(1, Math.ceil((register.data?.count ?? 0) / pageSize)),
              onPageChange: setPage,
              totalItems: register.data?.count ?? 0,
              pageSize,
            }}
          />
        )}
      </div>
      {drawer?.mode === 'view' && (
        <VFDrawer
          isOpen
          onClose={() => setDrawer(null)}
          title={drawer.plan.room}
          bodyClassName="p-4"
          description={`${drawer.plan.exam_name} · ${drawer.plan.exam_date} · ${sittingLabel(drawer.plan.sitting, t)}`}
          footerActions={
            <>
              {canDelete && (
                <VFButton
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setRemove(drawer.plan);
                    setDrawer(null);
                  }}
                >
                  {t('Delete plan', 'योजना हटाएँ')}
                </VFButton>
              )}
              {canEdit && detail.data && (
                <>
                  <VFButton
                    size="sm"
                    variant="outline"
                    disabled={!detail.data.is_published && detail.data.assigned_count === 0}
                    onClick={() =>
                      setPublishTarget({ plan: detail.data, publish: !detail.data.is_published })
                    }
                  >
                    {detail.data.is_published
                      ? t('Unpublish', 'प्रकाशन रद्द करें')
                      : t('Publish', 'प्रकाशित करें')}
                  </VFButton>
                  <VFButton size="sm" onClick={() => setDrawer({ mode: 'edit', plan: drawer.plan })}>
                    {t('Edit plan', 'योजना संपादित करें')}
                  </VFButton>
                </>
              )}
            </>
          }
        >
          {detail.isPending && <p>{t('Loading seats…', 'सीटें लोड हो रही हैं…')}</p>}
          {detail.isError && (
            <p role="alert">{t('Seats could not be loaded.', 'सीटें लोड नहीं हो सकीं।')}</p>
          )}
          {detail.data && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 rounded-[4px] border border-border bg-muted/40 px-3 py-2">
                <div className="flex items-center gap-2">
                  <VFBadge variant={detail.data.is_published ? 'success' : 'default'}>
                    {detail.data.is_published ? t('Published', 'प्रकाशित') : t('Draft', 'ड्राफ्ट')}
                  </VFBadge>
                  <span className="text-xs text-muted-foreground">
                    {detail.data.is_published
                      ? t(
                          'Visible to linked students and parents.',
                          'संबंधित विद्यार्थियों और अभिभावकों को दृश्यमान।',
                        )
                      : t(
                          'Hidden from families until published.',
                          'प्रकाशित होने तक परिवारों से छिपा हुआ।',
                        )}
                  </span>
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  {`${detail.data.assigned_count} / ${detail.data.capacity}`}
                </span>
              </div>
              <VFTable>
              <VFTableHead>
                <VFTableRow>
                  <VFTableHeaderCell>{t('Seat', 'सीट')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Student', 'विद्यार्थी')}</VFTableHeaderCell>
                  <VFTableHeaderCell>{t('Admission no.', 'प्रवेश क्रमांक')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{t('Class', 'कक्षा')}</VFTableHeaderCell>
                  <VFTableHeaderCell align="center">{t('Section', 'सेक्शन')}</VFTableHeaderCell>
                </VFTableRow>
              </VFTableHead>
              <VFTableBody>
                {detail.data.seats.map(({ number, student }) => {
                  const parsed = splitClassSection(student.class_section_label);
                  return (
                  <VFTableRow key={number}>
                    <VFTableCell>{number}</VFTableCell>
                    <VFTableCell>{student.full_name}</VFTableCell>
                    <VFTableCell className="font-mono text-xs">{student.admission_number}</VFTableCell>
                    <VFTableCell align="center">{parsed.className}</VFTableCell>
                    <VFTableCell align="center" className="font-mono text-xs">{parsed.section}</VFTableCell>
                  </VFTableRow>
                  );
                })}
              </VFTableBody>
            </VFTable>
            </div>
          )}
        </VFDrawer>
      )}
      {(drawer?.mode === 'create' || (drawer?.mode === 'edit' && detail.data)) && (
        <SeatingForm
          t={t}
          queryKey={queryKey}
          plan={drawer.mode === 'edit' ? detail.data : undefined}
          onClose={() => setDrawer(null)}
          onSaved={async () => {
            setDrawer(null);
            setPage(1);
            await queryClient.invalidateQueries({ queryKey });
          }}
        />
      )}
      <VFConfirmDialog
        isOpen={Boolean(remove)}
        variant="danger"
        title={t('Delete seating plan?', 'बैठक योजना हटाएँ?')}
        description={t(
          'All assigned seats in this room plan will be released.',
          'इस कक्ष योजना की सभी आवंटित सीटें खाली हो जाएँगी।',
        )}
        confirmLabel={t('Delete plan', 'योजना हटाएँ')}
        cancelLabel={t('Cancel', 'रद्द करें')}
        isLoading={deletion.isPending}
        onClose={() => {
          if (!deletion.isPending) setRemove(null);
        }}
        onConfirm={() => {
          if (remove && !deletion.isPending) deletion.mutate(remove);
        }}
      />
      <VFConfirmDialog
        isOpen={Boolean(publishTarget)}
        variant={publishTarget?.publish ? 'primary' : 'warning'}
        title={
          publishTarget?.publish
            ? t('Publish seating plan?', 'बैठक योजना प्रकाशित करें?')
            : t('Unpublish seating plan?', 'बैठक योजना का प्रकाशन रद्द करें?')
        }
        description={
          publishTarget?.publish
            ? t(
                'Linked students and parents will be able to see their own room and seat number.',
                'संबंधित विद्यार्थी और अभिभावक अपना कक्ष और सीट क्रमांक देख सकेंगे।',
              )
            : t(
                'This room plan will be hidden immediately from students and parents.',
                'यह कक्ष योजना विद्यार्थियों और अभिभावकों से तुरंत छिपा दी जाएगी।',
              )
        }
        confirmLabel={
          publishTarget?.publish
            ? t('Publish plan', 'योजना प्रकाशित करें')
            : t('Unpublish plan', 'प्रकाशन रद्द करें')
        }
        cancelLabel={t('Cancel', 'रद्द करें')}
        isLoading={publication.isPending}
        onClose={() => {
          if (!publication.isPending) setPublishTarget(null);
        }}
        onConfirm={() => {
          if (publishTarget && !publication.isPending) publication.mutate(publishTarget);
        }}
      />
    </section>
  );
}

interface SeatingFormProps {
  t: Translate;
  queryKey: readonly unknown[];
  plan?: Detail;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

function SeatingForm({ t, queryKey, plan, onClose, onSaved }: SeatingFormProps) {
  const [cycleId, setCycleId] = useState(plan?.examination ?? '');
  const [chosenExam, setChosenExam] = useState<Exam>();
  const [examSearch, setExamSearch] = useState('');
  const [date, setDate] = useState(plan?.exam_date ?? '');
  const [sitting, setSitting] = useState<Sitting>(plan?.sitting ?? 'morning');
  const [room, setRoom] = useState(plan?.room ?? '');
  const [capacity, setCapacity] = useState(plan?.capacity.toString() ?? '30');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentPage, setStudentPage] = useState(1);
  const [selected, setSelected] = useState(() => plan?.seats.map((seat) => seat.student) ?? []);
  const [reviewSelected, setReviewSelected] = useState(false);
  const exams = useQuery({
    queryKey: [...queryKey, 'cycles', examSearch],
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<Page<Exam>>(endpoint + 'cycles/', {
          signal,
          params: { q: examSearch },
        })
      ).data.results,
  });
  const roster = useQuery({
    queryKey: [...queryKey, 'roster', cycleId, studentSearch, studentPage],
    gcTime: 0,
    enabled: Boolean(cycleId) && !reviewSelected,
    queryFn: async ({ signal }) =>
      (
        await apiClient.get<Page<Student>>(endpoint + 'roster/', {
          signal,
          params: { examination: cycleId, q: studentSearch, offset: (studentPage - 1) * pageSize },
        })
      ).data,
  });
  const save = useMutation({
    mutationFn: () => {
      const payload = {
        examination: cycleId,
        exam_date: date,
        room: room.trim(),
        sitting,
        capacity: Number(capacity),
        students: selected.map((student) => student.id),
      };
      return plan
        ? apiClient.put(endpoint + plan.id + '/', { ...payload, updated_at: plan.updated_at })
        : apiClient.post(endpoint, payload);
    },
    onSuccess: async () => {
      await onSaved();
      toast.success(t('Seating plan saved.', 'बैठक योजना सहेजी गई।'));
    },
  });
  const exam = chosenExam ?? exams.data?.find((entry) => entry.id === cycleId);
  const options = (exams.data ?? []).map((entry) => ({
    value: entry.id,
    label: `${entry.code} · ${entry.name}`,
  }));
  if (chosenExam && !options.some((option) => option.value === chosenExam.id)) {
    options.unshift({ value: chosenExam.id, label: `${chosenExam.code} · ${chosenExam.name}` });
  } else if (plan && !options.some((option) => option.value === plan.examination)) {
    options.unshift({ value: plan.examination, label: plan.exam_name });
  }
  const canSave = Boolean(
    cycleId &&
    date &&
    room.trim() &&
    selected.length &&
    selected.length <= Number(capacity) &&
    Number(capacity) <= 250,
  );
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (canSave && !save.isPending) save.mutate();
  };

  return (
    <VFDrawer
      isOpen
      className="max-w-xl"
      bodyClassName="p-4"
      onClose={() => {
        if (!save.isPending) onClose();
      }}
      title={
        plan
          ? t('Edit seating plan', 'बैठक योजना संपादित करें')
          : t('Add seating plan', 'बैठक योजना जोड़ें')
      }
      footerActions={
        <>
          <VFButton size="sm" variant="outline" disabled={save.isPending} onClick={onClose}>
            {t('Cancel', 'रद्द करें')}
          </VFButton>
          <VFButton
            size="sm"
            type="submit"
            form="exam-seating-form"
            disabled={!canSave}
            isLoading={save.isPending}
          >
            {t('Save plan', 'योजना सहेजें')}
          </VFButton>
        </>
      }
    >
      <form id="exam-seating-form" className="space-y-3" onSubmit={submit}>
        <VFSearchBar
          size="sm"
          showShortcut={false}
          value={examSearch}
          placeholder={t('Find examination by code or name…', 'कोड या नाम से परीक्षा खोजें…')}
          onSearch={setExamSearch}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
        />
        <VFSelect
          required
          label={t('Examination', 'परीक्षा')}
          value={cycleId}
          options={options}
          placeholder={t('Select examination', 'परीक्षा चुनें')}
          onChange={({ target }) => {
            const id = String(target.value);
            if (id === cycleId) return;
            const selectedExam = exams.data?.find((entry) => entry.id === id);
            setCycleId(id);
            setChosenExam(selectedExam);
            setSelected([]);
            setReviewSelected(false);
            setStudentPage(1);
            setDate(selectedExam?.start_date ?? '');
          }}
        />
        {exams.isError && (
          <p role="alert" className="text-sm">
            {t('Could not load examinations.', 'परीक्षाएँ लोड नहीं हो सकीं।')}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <VFInput
            required
            type="date"
            label={t('Date', 'तिथि')}
            value={date}
            min={exam?.start_date}
            max={exam?.end_date}
            onChange={({ target }) => setDate(target.value)}
          />
          <VFSelect
            label={t('Sitting', 'पाली')}
            value={sitting}
            options={(['morning', 'afternoon'] as const).map((value) => ({
              value,
              label: sittingLabel(value, t),
            }))}
            onChange={({ target }) =>
              setSitting(target.value === 'afternoon' ? 'afternoon' : 'morning')
            }
          />
          <VFInput
            required
            label={t('Room', 'कक्ष')}
            value={room}
            maxLength={80}
            onChange={({ target }) => setRoom(target.value)}
          />
          <VFInput
            required
            label={t('Capacity', 'क्षमता')}
            type="number"
            min={1}
            max={250}
            value={capacity}
            onChange={({ target }) => setCapacity(target.value)}
          />
        </div>
        {cycleId && (
          <fieldset className="space-y-2 rounded-[4px] border border-border p-3">
            <legend className="px-1 text-xs font-semibold">
              {t(`Students · ${selected.length} selected`, `विद्यार्थी · ${selected.length} चयनित`)}
            </legend>
            <VFCheckbox
              label={t('Show selected students', 'चयनित विद्यार्थी दिखाएँ')}
              checked={reviewSelected}
              onChange={({ target }) => setReviewSelected(target.checked)}
            />
            {!reviewSelected && (
              <VFSearchBar
                size="sm"
                showShortcut={false}
                value={studentSearch}
                placeholder={t(
                  'Search name, admission number or class…',
                  'नाम, प्रवेश क्रमांक या कक्षा खोजें…',
                )}
                onSearch={(value) => {
                  setStudentSearch(value);
                  setStudentPage(1);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.preventDefault();
                }}
              />
            )}
            {!reviewSelected && roster.isPending && (
              <p className="text-xs">{t('Loading students…', 'विद्यार्थी लोड हो रहे हैं…')}</p>
            )}
            {!reviewSelected && roster.isError && (
              <p role="alert" className="text-xs">
                {t('Could not load the roster.', 'विद्यार्थी सूची लोड नहीं हो सकी।')}
              </p>
            )}
            {(reviewSelected ? selected : (roster.data?.results ?? [])).map((student, index) => {
              const checked = selected.some((entry) => entry.id === student.id);
              const seat = reviewSelected ? `${index + 1}. ` : '';
              return (
                <VFCheckbox
                  key={student.id}
                  checked={checked}
                  disabled={!checked && selected.length >= Number(capacity)}
                  label={`${seat}${student.full_name} · ${student.admission_number} · ${student.class_section_label}`}
                  onChange={({ target }) =>
                    setSelected((previous) =>
                      target.checked
                        ? [...previous, student]
                        : previous.filter((entry) => entry.id !== student.id),
                    )
                  }
                />
              );
            })}
            {((reviewSelected && selected.length === 0) ||
              (!reviewSelected && roster.data?.count === 0)) && (
              <p className="text-xs text-muted-foreground">
                {t('No students to show.', 'दिखाने के लिए कोई विद्यार्थी नहीं।')}
              </p>
            )}
            {!reviewSelected &&
              (studentPage > 1 || (roster.data?.count ?? 0) > studentPage * pageSize) && (
                <div className="flex justify-end gap-2">
                  <VFButton
                    size="sm"
                    variant="outline"
                    disabled={studentPage === 1}
                    onClick={() => setStudentPage((page) => page - 1)}
                  >
                    {t('Previous', 'पिछला')}
                  </VFButton>
                  <VFButton
                    size="sm"
                    variant="outline"
                    disabled={(roster.data?.count ?? 0) <= studentPage * pageSize}
                    onClick={() => setStudentPage((page) => page + 1)}
                  >
                    {t('Next', 'अगला')}
                  </VFButton>
                </div>
              )}
          </fieldset>
        )}
        {save.isError && (
          <p role="alert" className="text-sm text-destructive">
            {failureMessage(save.error, t)}
          </p>
        )}
      </form>
    </VFDrawer>
  );
}
