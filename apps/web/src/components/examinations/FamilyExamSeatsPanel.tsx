import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@vidyafloww/api';
import {
  VFBadge,
  VFButton,
  VFCard,
  VFTable,
  VFTableBody,
  VFTableCell,
  VFTableHead,
  VFTableHeaderCell,
  VFTableRow,
} from '@vidyafloww/ui';
import { ROLES, getEffectiveRoles } from '@vidyafloww/constants';
import { useTranslation } from '../../hooks/useTranslation';
import { useGlobalStore } from '../../stores/globalStore';

const mySeatsEndpoint = '/api/v1/examinations/seating-plans/my-seats/';

export interface FamilyExamSeat {
  id: string;
  plan_id: string;
  examination_id: string;
  exam_name: string;
  exam_code: string;
  exam_date: string;
  sitting: 'morning' | 'afternoon';
  room: string;
  seat_number: number;
  published_at: string | null;
  student_id: string;
  student_name: string;
  admission_number: string;
  class_section_label: string;
}

export interface FamilyExamSeatsPanelProps {
  /** Optional filter to show seats for a single selected child (e.g. from FamilyDashboard selector). */
  studentId?: string;
}

export function FamilyExamSeatsPanel({ studentId }: FamilyExamSeatsPanelProps) {
  const { lang } = useTranslation();
  const hi = lang === 'hi';
  const t = (en: string, hiText: string) => (hi ? hiText : en);
  const membership = useGlobalStore((state) => state.activeMembership);
  const memberships = useGlobalStore((state) => state.memberships);
  const branchId = useGlobalStore((state) => state.activeBranchId);
  const isParent = getEffectiveRoles(membership, memberships).includes(ROLES.PARENT);

  const seatsQuery = useQuery({
    queryKey: ['family-exam-seats', membership?.id, membership?.school_id, branchId],
    enabled: Boolean(membership?.school_id),
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await apiClient.get<{ results: FamilyExamSeat[] }>(mySeatsEndpoint, {
        signal,
      });
      return response.data.results;
    },
  });

  const allSeats = seatsQuery.data ?? [];
  const seats = studentId ? allSeats.filter((seat) => seat.student_id === studentId) : allSeats;

  const formatDate = (value: string) =>
    new Date(`${value}T00:00:00`).toLocaleDateString(hi ? 'hi-IN' : 'en-IN', {
      dateStyle: 'medium',
    });

  const sittingLabel = (sitting: FamilyExamSeat['sitting']) =>
    sitting === 'morning' ? t('Morning', 'पूर्वाह्न') : t('Afternoon', 'अपराह्न');

  return (
    <VFCard className="rounded-[4px] border border-border p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">
            {t('Published Exam Seating', 'प्रकाशित परीक्षा बैठक व्यवस्था')}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t(
              'Only published room and seat assignments are displayed.',
              'केवल प्रकाशित कक्ष और सीट आवंटन यहाँ दिखाए जाते हैं।',
            )}
          </p>
        </div>
        {seatsQuery.data && seats.length > 0 && (
          <VFBadge variant="info" className="rounded-[4px]">
            {t(`${seats.length} seat(s)`, `${seats.length} सीट`)}
          </VFBadge>
        )}
      </div>

      {seatsQuery.isPending ? (
        <p className="py-4 text-sm text-muted-foreground">
          {t('Loading exam seating…', 'परीक्षा बैठक व्यवस्था लोड हो रही है…')}
        </p>
      ) : seatsQuery.isError ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 py-3 text-sm">
          <span className="text-destructive">
            {t(
              'Could not load exam seating assignments.',
              'परीक्षा बैठक आवंटन लोड नहीं हो सके।',
            )}
          </span>
          <VFButton size="sm" variant="outline" onClick={() => seatsQuery.refetch()}>
            {t('Retry', 'फिर प्रयास करें')}
          </VFButton>
        </div>
      ) : seats.length === 0 ? (
        <p className="rounded-[4px] border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
          {t(
            'No exam seating plans have been published yet.',
            'अभी तक कोई परीक्षा बैठक योजना प्रकाशित नहीं की गई है।',
          )}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-[4px] border border-border">
          <VFTable>
            <VFTableHead>
              <VFTableRow>
                {isParent && (
                  <>
                    <VFTableHeaderCell>{t('Student', 'विद्यार्थी')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{t('Admission No.', 'प्रवेश क्र.')}</VFTableHeaderCell>
                    <VFTableHeaderCell>{t('Class', 'कक्षा')}</VFTableHeaderCell>
                  </>
                )}
                <VFTableHeaderCell>{t('Examination', 'परीक्षा')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Code', 'कोड')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Date', 'तिथि')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Sitting', 'पाली')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Room', 'कक्ष')}</VFTableHeaderCell>
                <VFTableHeaderCell>{t('Seat', 'सीट क्रमांक')}</VFTableHeaderCell>
              </VFTableRow>
            </VFTableHead>
            <VFTableBody>
              {seats.map((seat) => (
                <VFTableRow key={seat.id}>
                  {isParent && (
                    <>
                      <VFTableCell className="font-medium">{seat.student_name}</VFTableCell>
                      <VFTableCell className="font-mono text-xs text-muted-foreground">
                        {seat.admission_number}
                      </VFTableCell>
                      <VFTableCell className="text-xs">{seat.class_section_label}</VFTableCell>
                    </>
                  )}
                  <VFTableCell className="font-medium">{seat.exam_name}</VFTableCell>
                  <VFTableCell className="font-mono text-xs text-muted-foreground">
                    {seat.exam_code}
                  </VFTableCell>
                  <VFTableCell className="whitespace-nowrap">{formatDate(seat.exam_date)}</VFTableCell>
                  <VFTableCell>
                    <VFBadge
                      variant={seat.sitting === 'morning' ? 'primary' : 'secondary'}
                      className="rounded-[4px]"
                    >
                      {sittingLabel(seat.sitting)}
                    </VFBadge>
                  </VFTableCell>
                  <VFTableCell className="font-medium">{seat.room}</VFTableCell>
                  <VFTableCell>
                    <VFBadge variant="outline" className="rounded-[4px] font-mono">
                      #{seat.seat_number}
                    </VFBadge>
                  </VFTableCell>
                </VFTableRow>
              ))}
            </VFTableBody>
          </VFTable>
        </div>
      )}
    </VFCard>
  );
}
