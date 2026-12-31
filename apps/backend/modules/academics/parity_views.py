"""
Parity API views for Academics: Streams, Subjects, Subject Groups, and Per-Student Optional Subjects.
"""

from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import (
    HasWorkDivisionAccess,
    IsAuthenticatedTenantMember,
    resolve_user_tenant_context,
)
from core.permissions.models import WorkDivision
from modules.students.models import Student
from .models import (
    AcademicSession,
    Department,
    GradeClass,
    Section,
    Stream,
    StudentOptionalSubject,
    Subject,
    SubjectGroup,
)
from .serializers import DepartmentSerializer


class StreamSerializer(serializers.ModelSerializer):
    class Meta:
        model = Stream
        fields = ["id", "code", "name", "created_at"]
        read_only_fields = ["id", "created_at"]


class SubjectMasterSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="department.name", read_only=True, default="")

    class Meta:
        model = Subject
        fields = [
            "id",
            "code",
            "name",
            "department",
            "department_name",
            "curriculum_tier",
            "is_elective",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class SubjectGroupSerializer(serializers.ModelSerializer):
    stream_name = serializers.CharField(source="stream.name", read_only=True, default="")

    class Meta:
        model = SubjectGroup
        fields = [
            "id",
            "code",
            "name",
            "stream",
            "stream_name",
            "description",
            "sort_order",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class StudentOptionalSubjectSerializer(serializers.ModelSerializer):
    student_name = serializers.CharField(source="student.full_name", read_only=True)
    admission_number = serializers.CharField(source="student.admission_number", read_only=True)
    class_section_label = serializers.CharField(source="student.class_section_label", read_only=True)
    subject_code = serializers.CharField(source="subject.code", read_only=True)
    subject_name = serializers.CharField(source="subject.name", read_only=True)
    subject_group_name = serializers.CharField(source="subject_group.name", read_only=True, default="")
    grade_class_name = serializers.CharField(source="grade_class.name", read_only=True, default="")
    section_name = serializers.CharField(source="section.name", read_only=True, default="")
    session_name = serializers.CharField(source="academic_session.name", read_only=True, default="")

    class Meta:
        model = StudentOptionalSubject
        fields = [
            "id",
            "student",
            "student_name",
            "admission_number",
            "class_section_label",
            "subject",
            "subject_code",
            "subject_name",
            "grade_class",
            "grade_class_name",
            "section",
            "section_name",
            "academic_session",
            "session_name",
            "subject_group",
            "subject_group_name",
            "notes",
            "is_active",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]
        validators = []


def _scope_optional_subject_refs(serializer, school_id, branch_id):
    serializer.fields["student"].queryset = Student.objects.for_school(school_id).for_branch(branch_id)
    serializer.fields["subject"].queryset = Subject.objects.for_school(school_id)
    serializer.fields["grade_class"].queryset = GradeClass.objects.for_school(school_id).for_branch(branch_id)
    serializer.fields["section"].queryset = Section.objects.for_school(school_id).for_branch(branch_id)
    serializer.fields["academic_session"].queryset = AcademicSession.objects.for_school(school_id)
    serializer.fields["subject_group"].queryset = SubjectGroup.objects.for_school(school_id)


class StreamListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = Stream.objects.for_school(request.school.id).order_by("name")
        data = StreamSerializer(qs, many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = StreamSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        code = ser.validated_data["code"].strip().upper()
        if Stream.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(message=f"Stream code '{code}' already exists.", code="DUPLICATE_STREAM")
        obj = ser.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            code=code,
            created_by_id=membership.user_id,
        )
        data = StreamSerializer(obj).data
        return Response({"success": True, "data": data}, status=status.HTTP_201_CREATED)


class StreamDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(Stream.objects.for_school(request.school.id), id=pk)
        ser = StreamSerializer(obj, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        if "code" in ser.validated_data:
            code = ser.validated_data["code"].strip().upper()
            if Stream.objects.filter(school=request.school, code=code).exclude(id=obj.id).exists():
                raise ConflictError(message=f"Stream code '{code}' already exists.", code="DUPLICATE_STREAM")
            ser.validated_data["code"] = code
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": StreamSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(Stream.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class SubjectMasterListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = Subject.objects.for_school(request.school.id).select_related("department").order_by("code")
        elective = request.query_params.get("is_elective")
        if elective in ("true", "1", "True"):
            qs = qs.filter(is_elective=True)
        elif elective in ("false", "0", "False"):
            qs = qs.filter(is_elective=False)
        data = SubjectMasterSerializer(qs, many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = SubjectMasterSerializer(data=request.data)
        ser.fields["department"].queryset = ser.fields["department"].queryset.filter(school=request.school)
        ser.is_valid(raise_exception=True)
        code = ser.validated_data["code"].strip().upper()
        if Subject.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(message=f"Subject code '{code}' already exists.", code="DUPLICATE_SUBJECT")
        obj = ser.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            code=code,
            created_by_id=membership.user_id,
        )
        return Response({"success": True, "data": SubjectMasterSerializer(obj).data}, status=status.HTTP_201_CREATED)


class SubjectMasterDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(Subject.objects.for_school(request.school.id), id=pk)
        ser = SubjectMasterSerializer(obj, data=request.data, partial=True)
        ser.fields["department"].queryset = ser.fields["department"].queryset.filter(school=request.school)
        ser.is_valid(raise_exception=True)
        if "code" in ser.validated_data:
            code = ser.validated_data["code"].strip().upper()
            if Subject.objects.filter(school=request.school, code=code).exclude(id=obj.id).exists():
                raise ConflictError(message=f"Subject code '{code}' already exists.", code="DUPLICATE_SUBJECT")
            ser.validated_data["code"] = code
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": SubjectMasterSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(Subject.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class SubjectGroupListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = SubjectGroup.objects.for_school(request.school.id).select_related("stream")
        if request.query_params.get("active_only") in ("true", "1"):
            qs = qs.filter(is_active=True)
        data = SubjectGroupSerializer(qs, many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = SubjectGroupSerializer(data=request.data)
        ser.fields["stream"].queryset = Stream.objects.for_school(request.school.id)
        ser.is_valid(raise_exception=True)
        code = ser.validated_data["code"].strip().upper()
        if SubjectGroup.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(message=f"Subject group code '{code}' already exists.", code="DUPLICATE_SUBJECT_GROUP")
        obj = ser.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            code=code,
            created_by_id=membership.user_id,
        )
        return Response({"success": True, "data": SubjectGroupSerializer(obj).data}, status=status.HTTP_201_CREATED)


class SubjectGroupDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(SubjectGroup.objects.for_school(request.school.id), id=pk)
        ser = SubjectGroupSerializer(obj, data=request.data, partial=True)
        ser.fields["stream"].queryset = Stream.objects.for_school(request.school.id)
        ser.is_valid(raise_exception=True)
        if "code" in ser.validated_data:
            code = ser.validated_data["code"].strip().upper()
            if SubjectGroup.objects.filter(school=request.school, code=code).exclude(id=obj.id).exists():
                raise ConflictError(message=f"Subject group code '{code}' already exists.", code="DUPLICATE_SUBJECT_GROUP")
            ser.validated_data["code"] = code
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": SubjectGroupSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        obj = get_object_or_404(SubjectGroup.objects.for_school(request.school.id), id=pk)
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class StudentOptionalSubjectListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            StudentOptionalSubject.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .select_related("student", "subject", "grade_class", "section", "academic_session", "subject_group")
        )
        for param, field in (
            ("student", "student_id"),
            ("subject", "subject_id"),
            ("grade_class", "grade_class_id"),
            ("section", "section_id"),
            ("academic_session", "academic_session_id"),
        ):
            val = request.query_params.get(param)
            if val:
                qs = qs.filter(**{field: val})
        if request.query_params.get("active_only") in ("true", "1"):
            qs = qs.filter(is_active=True)
        data = StudentOptionalSubjectSerializer(qs, many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        ser = StudentOptionalSubjectSerializer(data=request.data)
        _scope_optional_subject_refs(ser, request.school.id, branch_id)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        student = d["student"]
        subject = d["subject"]
        session = d.get("academic_session")
        grade_class = d.get("grade_class") or student.current_grade_class
        section = d.get("section") or student.current_section
        if section and grade_class and section.grade_class_id != grade_class.id:
            raise ValidationError({"section": "Selected section does not belong to the selected class."})

        obj, created = StudentOptionalSubject.objects.update_or_create(
            school=request.school,
            student=student,
            subject=subject,
            academic_session=session,
            defaults={
                "branch": student.branch or branch,
                "grade_class": grade_class,
                "section": section,
                "subject_group": d.get("subject_group"),
                "notes": d.get("notes", ""),
                "is_active": d.get("is_active", True),
                "updated_by_id": membership.user_id,
                "created_by_id": membership.user_id,
            },
        )
        return Response(
            {"success": True, "data": StudentOptionalSubjectSerializer(obj).data},
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class StudentOptionalSubjectDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    permission_classes = [HasWorkDivisionAccess]

    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        obj = get_object_or_404(
            StudentOptionalSubject.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        ser = StudentOptionalSubjectSerializer(obj, data=request.data, partial=True)
        _scope_optional_subject_refs(ser, request.school.id, branch_id)
        ser.is_valid(raise_exception=True)
        grade_class = ser.validated_data.get("grade_class", obj.grade_class)
        section = ser.validated_data.get("section", obj.section)
        if section and grade_class and section.grade_class_id != grade_class.id:
            raise ValidationError({"section": "Selected section does not belong to the selected class."})
        obj = ser.save(updated_by_id=membership.user_id)
        return Response({"success": True, "data": StudentOptionalSubjectSerializer(obj).data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        obj = get_object_or_404(
            StudentOptionalSubject.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        obj.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})


class StudentOptionalSubjectBulkView(APIView):
    """Bulk assign or remove optional subjects for multiple students in one atomic transaction."""

    work_division = WorkDivision.ACADEMICS
    permission_classes = [HasWorkDivisionAccess]

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        action = str(request.data.get("action") or "assign").strip().lower()
        student_ids = request.data.get("student_ids")
        subject_ids = request.data.get("subject_ids")
        session_id = request.data.get("academic_session") or None
        group_id = request.data.get("subject_group") or None

        if action not in ("assign", "remove"):
            raise ValidationError({"action": "Must be 'assign' or 'remove'."})
        if not isinstance(student_ids, list) or not student_ids:
            raise ValidationError({"student_ids": "Provide a non-empty list of student IDs."})
        if not isinstance(subject_ids, list) or not subject_ids:
            raise ValidationError({"subject_ids": "Provide a non-empty list of subject IDs."})

        students = list(
            Student.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(id__in=student_ids)
        )
        subjects = list(Subject.objects.for_school(request.school.id).filter(id__in=subject_ids))
        if len(students) != len(set(str(x) for x in student_ids)):
            raise ValidationError({"student_ids": "One or more students were not found in this school/branch."})
        if len(subjects) != len(set(str(x) for x in subject_ids)):
            raise ValidationError({"subject_ids": "One or more subjects were not found in this school."})

        session = None
        if session_id:
            session = get_object_or_404(AcademicSession.objects.for_school(request.school.id), id=session_id)
        group = None
        if group_id:
            group = get_object_or_404(SubjectGroup.objects.for_school(request.school.id), id=group_id)

        if action == "remove":
            deleted_count, _ = StudentOptionalSubject.objects.for_school(request.school.id).filter(
                student__in=students,
                subject__in=subjects,
                academic_session=session,
            ).delete()
            return Response({"success": True, "action": "remove", "removed_count": deleted_count})

        notes = str(request.data.get("notes") or "")[:255]
        assigned_count = 0
        for stu in students:
            for subj in subjects:
                StudentOptionalSubject.objects.update_or_create(
                    school=request.school,
                    student=stu,
                    subject=subj,
                    academic_session=session,
                    defaults={
                        "branch": stu.branch or branch,
                        "grade_class": stu.current_grade_class,
                        "section": stu.current_section,
                        "subject_group": group,
                        "notes": notes,
                        "is_active": True,
                        "created_by_id": membership.user_id,
                        "updated_by_id": membership.user_id,
                    },
                )
                assigned_count += 1
        return Response({"success": True, "action": "assign", "assigned_count": assigned_count})


class OptionalSubjectReportView(APIView):
    """Summary & student-wise Optional Subject List Report."""

    work_division = WorkDivision.ACADEMICS
    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = (
            StudentOptionalSubject.objects.for_school(request.school.id)
            .for_branch(branch_id)
            .filter(is_active=True)
            .select_related("student", "subject", "grade_class", "section", "academic_session", "subject_group")
        )
        for param, field in (
            ("grade_class", "grade_class_id"),
            ("section", "section_id"),
            ("academic_session", "academic_session_id"),
            ("subject", "subject_id"),
        ):
            val = request.query_params.get(param)
            if val:
                qs = qs.filter(**{field: val})
        cls_label = request.query_params.get("class_section")
        if cls_label:
            qs = qs.filter(student__class_section_label__iexact=cls_label)

        summary = list(
            qs.values("subject_id", "subject__code", "subject__name")
            .annotate(student_count=Count("student_id", distinct=True))
            .order_by("subject__code")
        )
        rows = StudentOptionalSubjectSerializer(qs, many=True).data
        return Response(
            {
                "success": True,
                "total_allotments": len(rows),
                "summary": summary,
                "results": rows,
            }
        )


def _normalize_department_payload(request_data):
    data = dict(request_data)
    if "head_staff_name" not in data and "head_name" in data:
        data["head_staff_name"] = data["head_name"]
    return data


def _annotate_department_counts(departments, school_id):
    from modules.hr.models import StaffProfile

    dept_list = list(departments)
    if not dept_list:
        return dept_list

    staff_counts: dict[str, int] = {}
    for row in (
        StaffProfile.objects.for_school(school_id)
        .values("department_name")
        .annotate(total=Count("id"))
    ):
        key = (row["department_name"] or "").strip().lower()
        if key:
            staff_counts[key] = staff_counts.get(key, 0) + row["total"]

    subject_counts = {
        row["department_id"]: row["total"]
        for row in (
            Subject.objects.for_school(school_id)
            .filter(department__isnull=False)
            .values("department_id")
            .annotate(total=Count("id"))
        )
    }

    for dept in dept_list:
        dept.staff_count = staff_counts.get(dept.name.strip().lower(), 0)
        dept.subject_count = subject_counts.get(dept.id, 0)
    return dept_list


class DepartmentListCreateView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = DepartmentSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        qs = Department.objects.for_school(request.school.id).order_by("name")
        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(code__icontains=search)
                | Q(head_staff_name__icontains=search)
            )
        depts = _annotate_department_counts(qs, request.school.id)
        data = DepartmentSerializer(depts, many=True).data
        return Response({"success": True, "data": data, "results": data})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        ser = DepartmentSerializer(data=_normalize_department_payload(request.data))
        ser.is_valid(raise_exception=True)
        code = ser.validated_data["code"].strip().upper()
        name = ser.validated_data["name"].strip()
        head_staff_name = (ser.validated_data.get("head_staff_name") or "").strip()
        if not name:
            raise ValidationError({"name": "Department name is required."})
        if Department.objects.filter(school=request.school, code=code).exists():
            raise ConflictError(
                message=f"Department code '{code}' already exists.",
                code="DUPLICATE_DEPARTMENT",
            )
        if Department.objects.filter(school=request.school, name__iexact=name).exists():
            raise ConflictError(
                message=f"Department '{name}' already exists.",
                code="DUPLICATE_DEPARTMENT_NAME",
            )
        dept = ser.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            code=code,
            name=name,
            head_staff_name=head_staff_name,
            created_by_id=membership.user_id,
        )
        _annotate_department_counts([dept], request.school.id)
        data = DepartmentSerializer(dept).data
        return Response({"success": True, "data": data, "department": data}, status=status.HTTP_201_CREATED)


class DepartmentDetailView(APIView):
    work_division = WorkDivision.ACADEMICS
    serializer_class = DepartmentSerializer

    def get_permissions(self):
        return [IsAuthenticatedTenantMember()] if self.request.method == "GET" else [HasWorkDivisionAccess()]

    def get(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        dept = get_object_or_404(Department.objects.for_school(request.school.id), id=pk)
        _annotate_department_counts([dept], request.school.id)
        data = DepartmentSerializer(dept).data
        return Response({"success": True, "data": data, "department": data})

    def patch(self, request, pk):
        from modules.hr.models import StaffProfile

        membership = resolve_user_tenant_context(request, require_school=True)
        dept = get_object_or_404(Department.objects.for_school(request.school.id), id=pk)
        old_name = dept.name
        ser = DepartmentSerializer(dept, data=_normalize_department_payload(request.data), partial=True)
        ser.is_valid(raise_exception=True)
        if "code" in ser.validated_data:
            code = ser.validated_data["code"].strip().upper()
            if Department.objects.filter(school=request.school, code=code).exclude(id=dept.id).exists():
                raise ConflictError(
                    message=f"Department code '{code}' already exists.",
                    code="DUPLICATE_DEPARTMENT",
                )
            ser.validated_data["code"] = code
        if "name" in ser.validated_data:
            name = ser.validated_data["name"].strip()
            if not name:
                raise ValidationError({"name": "Department name cannot be blank."})
            if Department.objects.filter(school=request.school, name__iexact=name).exclude(id=dept.id).exists():
                raise ConflictError(
                    message=f"Department '{name}' already exists.",
                    code="DUPLICATE_DEPARTMENT_NAME",
                )
            ser.validated_data["name"] = name
        if "head_staff_name" in ser.validated_data:
            ser.validated_data["head_staff_name"] = (ser.validated_data["head_staff_name"] or "").strip()

        dept = ser.save(updated_by_id=membership.user_id)
        if dept.name != old_name:
            StaffProfile.objects.for_school(request.school.id).filter(
                department_name__iexact=old_name
            ).update(department_name=dept.name)
        _annotate_department_counts([dept], request.school.id)
        data = DepartmentSerializer(dept).data
        return Response({"success": True, "data": data, "department": data})

    def delete(self, request, pk):
        resolve_user_tenant_context(request, require_school=True)
        dept = get_object_or_404(Department.objects.for_school(request.school.id), id=pk)
        dept.delete()
        return Response({"success": True, "data": {"id": str(pk), "deleted": True}})
