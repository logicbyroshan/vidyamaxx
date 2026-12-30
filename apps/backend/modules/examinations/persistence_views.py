from decimal import Decimal
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess, IsInstitutionalStaffOrAdmin, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from modules.academics.models import ClassSubjectMapping
from modules.students.models import Student
from .models import (
    ExamDateSheetEntry,
    ExaminationCycle,
    ExamGradingScale,
    GeneratedReportCard,
    ReportCardTemplate,
    StudentExamMark,
)
from .teacher_scope import (
    filter_date_sheet_for_teacher,
    get_teacher_subject_scope,
    is_teacher_only,
    normalize_class_label,
    teacher_can_edit_mark,
)


class ExamGradingScaleView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        row = ExamGradingScale.objects.filter(school=request.school).first()
        return Response(
            {
                "bands": row.bands_json if row else [],
                "updated_at": row.updated_at.isoformat() if row else None,
            }
        )

    def put(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        bands = request.data.get("bands")
        if not isinstance(bands, list):
            raise serializers.ValidationError({"bands": "Must be a list of grading bands."})
        row, _ = ExamGradingScale.objects.update_or_create(
            school=request.school,
            defaults={"bands_json": bands, "updated_by_id": membership.user_id},
        )
        return Response({"success": True, "bands": row.bands_json, "updated_at": row.updated_at.isoformat()})


class ExamDateSheetSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExamDateSheetEntry
        fields = [
            "id",
            "examination",
            "class_section_label",
            "subject_name",
            "exam_date",
            "start_time",
            "end_time",
            "room",
            "created_at",
        ]
        read_only_fields = ["id", "examination", "created_at"]


class ExamDateSheetListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS

    def get_permissions(self):
        return [IsInstitutionalStaffOrAdmin()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        qs = ExamDateSheetEntry.objects.for_school(request.school.id).filter(examination=cycle)
        if is_teacher_only(request):
            scope = get_teacher_subject_scope(request.school, branch_id, membership, request.user)
            qs = filter_date_sheet_for_teacher(qs, scope)
        return Response({
            "results": ExamDateSheetSerializer(qs.order_by("exam_date", "start_time", "subject_name"), many=True).data,
            "is_read_only": is_teacher_only(request),
        })

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        if is_teacher_only(request):
            raise PermissionDenied("Only school administrators can set or modify the exam timetable.")
        branch = getattr(request, "branch", None)
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(getattr(branch, "id", None)),
            id=pk,
        )
        serializer = ExamDateSheetSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        entry = serializer.save(
            school=request.school,
            branch=cycle.branch or branch,
            examination=cycle,
            created_by_id=membership.user_id,
        )
        return Response({"success": True, "entry": ExamDateSheetSerializer(entry).data}, status=status.HTTP_201_CREATED)


class ExamDateSheetDeleteView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        if is_teacher_only(request):
            raise PermissionDenied("Only school administrators can remove exam timetable entries.")
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        entry = get_object_or_404(
            ExamDateSheetEntry.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        entry.delete()
        return Response({"success": True, "deleted": True}, status=status.HTTP_200_OK)


class ReportCardTemplateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        row = ReportCardTemplate.objects.filter(school=request.school).first()
        return Response(
            {
                "name": row.name if row else "",
                "config": row.config_json if row else {},
                "updated_at": row.updated_at.isoformat() if row else None,
            }
        )

    def put(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        config = request.data.get("config")
        if not isinstance(config, dict):
            raise serializers.ValidationError({"config": "Must be a JSON object."})
        name = str(request.data.get("name") or "Standard Template").strip()[:120]
        row, _ = ReportCardTemplate.objects.update_or_create(
            school=request.school,
            defaults={"name": name, "config_json": config, "updated_by_id": membership.user_id},
        )
        return Response(
            {"success": True, "name": row.name, "config": row.config_json, "updated_at": row.updated_at.isoformat()}
        )


class GeneratedReportCardListCreateView(APIView):
    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = GeneratedReportCard.objects.for_school(request.school.id).for_branch(branch_id).select_related(
            "examination", "student"
        )
        exam_id = request.query_params.get("examination")
        if exam_id:
            qs = qs.filter(examination_id=exam_id)
        data = [
            {
                "id": str(c.id),
                "examination_id": str(c.examination_id),
                "examination_name": c.examination.name,
                "student_id": str(c.student_id),
                "student_name": c.student.full_name,
                "admission_number": c.student.admission_number,
                "class_section_label": c.student.class_section_label,
                "total_pct": str(c.total_pct),
                "grade": c.grade,
                "remarks": c.remarks,
                "marks_snapshot": c.marks_snapshot_json,
                "template_snapshot": c.template_snapshot_json,
                "published_at": c.published_at.isoformat() if c.published_at else None,
                "created_at": c.created_at.isoformat(),
            }
            for c in qs[:200]
        ]
        return Response({"results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        exam_id = request.data.get("examination")
        student_id = request.data.get("student")
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id),
            id=exam_id,
        )
        student = get_object_or_404(
            Student.objects.for_school(request.school.id).for_branch(branch_id),
            id=student_id,
        )
        card, _ = GeneratedReportCard.objects.update_or_create(
            examination=cycle,
            student=student,
            defaults={
                "school": request.school,
                "branch": student.branch or branch,
                "template_snapshot_json": request.data.get("template_snapshot") or {},
                "marks_snapshot_json": request.data.get("marks_snapshot") or [],
                "total_pct": Decimal(str(request.data.get("total_pct") or "0.00")),
                "grade": str(request.data.get("grade") or "")[:10],
                "remarks": str(request.data.get("remarks") or ""),
                "published_at": timezone.now() if request.data.get("publish") else None,
                "updated_by_id": membership.user_id,
            },
        )
        return Response({"success": True, "id": str(card.id)}, status=status.HTTP_201_CREATED)


class ExamMarksRosterView(APIView):
    """
    Returns ALL active students in the selected class-section along with existing saved
    marks for the selected exam cycle & subject. Strictly scoped to assigned class+subject
    pairs for Teacher-only accounts (works even when the Teacher is not the class teacher).
    """

    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [IsInstitutionalStaffOrAdmin]

    def get(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        teacher_mode = is_teacher_only(request)
        exam_id = request.query_params.get("examination")
        requested_class = normalize_class_label(request.query_params.get("class_section"))
        requested_subject = (request.query_params.get("subject_name") or "").strip()

        if teacher_mode:
            scope = get_teacher_subject_scope(request.school, branch_id, membership, request.user)
            classes = scope["classes"]
            subjects_by_class = scope["subjects_by_class"]
        else:
            all_students_qs = Student.objects.for_school(request.school.id).for_branch(branch_id).filter(
                status=Student.Status.ACTIVE
            )
            class_set = {
                normalize_class_label(lbl)
                for lbl in all_students_qs.exclude(class_section_label="").values_list("class_section_label", flat=True).distinct()
                if normalize_class_label(lbl)
            }
            subj_map: dict[str, dict[str, dict]] = {}
            csm_qs = ClassSubjectMapping.objects.for_school(request.school.id).select_related(
                "grade_class", "section", "subject"
            )
            for row in csm_qs:
                if row.grade_class is None or row.subject is None:
                    continue
                cls_lbl = normalize_class_label(
                    f"{row.grade_class.name}-{row.section.name}" if row.section_id and row.section else row.grade_class.name
                )
                if not cls_lbl:
                    continue
                class_set.add(cls_lbl)
                s_name = row.subject.name.strip()
                s_code = (getattr(row.subject, "code", "") or "").strip()
                subj_map.setdefault(cls_lbl, {})[s_name.casefold()] = {
                    "subject_name": s_name,
                    "subject_code": s_code or f"SUB-{''.join(c for c in s_name if c.isalnum())[:6].upper() or 'GEN'}",
                }
            if exam_id:
                for m_cls, m_subj, m_code in (
                    StudentExamMark.objects.for_school(request.school.id)
                    .for_branch(branch_id)
                    .filter(examination_id=exam_id)
                    .values_list("class_section_label", "subject_name", "subject_code")
                    .distinct()
                ):
                    cls_lbl = normalize_class_label(m_cls)
                    s_name = (m_subj or "").strip()
                    if cls_lbl:
                        class_set.add(cls_lbl)
                    if cls_lbl and s_name:
                        subj_map.setdefault(cls_lbl, {})[s_name.casefold()] = {
                            "subject_name": s_name,
                            "subject_code": (m_code or "").strip() or f"SUB-{''.join(c for c in s_name if c.isalnum())[:6].upper() or 'GEN'}",
                        }
            classes = sorted(class_set)
            subjects_by_class = {
                k: sorted(v.values(), key=lambda x: x["subject_name"].casefold())
                for k, v in subj_map.items()
            }

        selected_class = ""
        if requested_class:
            for c in classes:
                if c.casefold() == requested_class.casefold():
                    selected_class = c
                    break
        if not selected_class and classes:
            selected_class = classes[0]

        allowed_subjects = subjects_by_class.get(selected_class, [])
        selected_subject_obj = None
        if requested_subject:
            for s_obj in allowed_subjects:
                if s_obj["subject_name"].casefold() == requested_subject.casefold():
                    selected_subject_obj = s_obj
                    break
        if selected_subject_obj is None and allowed_subjects:
            selected_subject_obj = allowed_subjects[0]

        students_data = []
        if selected_class:
            stu_qs = (
                Student.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(status=Student.Status.ACTIVE)
                .filter(
                    Q(class_section_label__iexact=selected_class)
                    | Q(class_section_label__iexact=f"Class {selected_class}")
                )
                .order_by("current_roll_number", "full_name", "id")
            )
            students_data = [
                {
                    "id": str(s.id),
                    "admission_number": s.admission_number,
                    "roll_number": s.current_roll_number or "",
                    "full_name": s.full_name,
                    "class_section_label": normalize_class_label(s.class_section_label) or selected_class,
                }
                for s in stu_qs
            ]

        marks_data = []
        if exam_id and selected_class and selected_subject_obj:
            sel_name = selected_subject_obj["subject_name"]
            sel_code = selected_subject_obj["subject_code"]
            m_qs = (
                StudentExamMark.objects.for_school(request.school.id)
                .for_branch(branch_id)
                .filter(examination_id=exam_id)
                .filter(
                    Q(class_section_label__iexact=selected_class)
                    | Q(class_section_label__iexact=f"Class {selected_class}")
                )
                .filter(Q(subject_name__iexact=sel_name) | Q(subject_code__iexact=sel_code))
            )
            marks_data = [
                {
                    "id": str(m.id),
                    "admission_number": m.admission_number,
                    "student_name": m.student_name,
                    "class_section_label": normalize_class_label(m.class_section_label) or selected_class,
                    "subject_code": m.subject_code,
                    "subject_name": m.subject_name,
                    "theory_marks": str(m.theory_marks),
                    "max_theory_marks": str(m.max_theory_marks),
                    "practical_marks": str(m.practical_marks),
                    "max_practical_marks": str(m.max_practical_marks),
                    "total_marks": str(m.total_marks),
                    "max_total_marks": str(m.max_total_marks),
                    "grade": m.grade,
                    "is_absent": m.is_absent,
                    "is_locked": m.is_locked,
                    "remarks": m.remarks or "",
                }
                for m in m_qs
            ]

        return Response({
            "success": True,
            "is_teacher_scoped": teacher_mode,
            "classes": classes,
            "subjects_by_class": subjects_by_class,
            "selected_class": selected_class,
            "selected_subject": selected_subject_obj["subject_name"] if selected_subject_obj else "",
            "selected_subject_code": selected_subject_obj["subject_code"] if selected_subject_obj else "",
            "students": students_data,
            "marks": marks_data,
        })


class StudentExamMarkBulkUpsertView(APIView):
    """Atomic bulk upsert for examination marks entry (replaces sequential client POST loop)."""

    work_division = WorkDivision.EXAMINATIONS
    permission_classes = [IsInstitutionalStaffOrAdmin]

    @transaction.atomic
    def post(self, request):
        from decimal import InvalidOperation

        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        cycle_id = request.data.get("examination")
        entries = request.data.get("entries")
        if not cycle_id or not isinstance(entries, list) or len(entries) == 0:
            raise serializers.ValidationError("Provide `examination` and non-empty `entries` list.")
        if len(entries) > 500:
            raise serializers.ValidationError("A maximum of 500 mark entries can be submitted per batch.")
        cycle = get_object_or_404(
            ExaminationCycle.objects.for_school(request.school.id).for_branch(branch_id),
            id=cycle_id,
        )
        if cycle.is_marks_locked:
            raise serializers.ValidationError("Marks entry is locked for this examination cycle.")

        if is_teacher_only(request):
            scope = get_teacher_subject_scope(request.school, branch_id, membership, request.user)
            for item in entries:
                if not isinstance(item, dict):
                    continue
                if not teacher_can_edit_mark(
                    scope,
                    str(item.get("class_section_label") or ""),
                    str(item.get("subject_name") or ""),
                    str(item.get("subject_code") or ""),
                ):
                    raise PermissionDenied(
                        "Teachers can only enter marks for their assigned classes and subjects."
                    )

        adm_numbers = {
            str(item.get("admission_number") or "").strip()
            for item in entries
            if isinstance(item, dict) and str(item.get("admission_number") or "").strip()
        }
        students_by_adm = {
            s.admission_number: s
            for s in Student.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("branch")
            .filter(admission_number__in=adm_numbers)
        }

        saved_count = 0
        for item in entries:
            if not isinstance(item, dict):
                continue
            adm_no = str(item.get("admission_number") or "").strip()
            subj_code = str(item.get("subject_code") or "").strip()
            if not adm_no or not subj_code:
                continue
            try:
                theory = Decimal(str(item.get("theory_marks") if item.get("theory_marks") not in (None, "") else "0"))
                practical = Decimal(str(item.get("practical_marks") if item.get("practical_marks") not in (None, "") else "0"))
                max_theory = Decimal(str(item.get("max_theory_marks") if item.get("max_theory_marks") not in (None, "") else "80"))
                max_practical = Decimal(str(item.get("max_practical_marks") if item.get("max_practical_marks") not in (None, "") else "20"))
            except InvalidOperation:
                raise serializers.ValidationError(f"Invalid numeric marks for {adm_no} / {subj_code}.")
            if theory < 0 or practical < 0 or max_theory < 0 or max_practical < 0:
                raise serializers.ValidationError(f"Marks cannot be negative for {adm_no} / {subj_code}.")
            if theory > max_theory or practical > max_practical:
                raise serializers.ValidationError(f"Obtained marks exceed maximum marks for {adm_no} / {subj_code}.")
            total = theory + practical
            max_total = max_theory + max_practical
            student = students_by_adm.get(adm_no)
            StudentExamMark.objects.update_or_create(
                examination=cycle,
                admission_number=adm_no,
                subject_code=subj_code,
                defaults={
                    "school": request.school,
                    "branch": (student.branch if student else None) or cycle.branch or branch,
                    "student": student,
                    "student_name": str(item.get("student_name") or (student.full_name if student else adm_no))[:150],
                    "class_section_label": str(item.get("class_section_label") or "")[:40],
                    "subject_name": str(item.get("subject_name") or subj_code)[:120],
                    "theory_marks": theory,
                    "max_theory_marks": max_theory,
                    "practical_marks": practical,
                    "max_practical_marks": max_practical,
                    "total_marks": total,
                    "max_total_marks": max_total,
                    "grade": str(item.get("grade") or "")[:10],
                    "is_absent": bool(item.get("is_absent", False)),
                    "remarks": str(item.get("remarks") or "")[:255],
                    "updated_by_id": membership.user_id,
                },
            )
            saved_count += 1
        return Response({"success": True, "saved_count": saved_count})
