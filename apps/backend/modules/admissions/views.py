from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import ConflictError
from common.permissions import HasWorkDivisionAccess, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from modules.academics.models import Section
from platform_services.audit.services import record_audit_event
from .models import AdmissionApplication, AdmissionEnquiry
from .services import approve_admission_application, enroll_applicant_to_student


class AdmissionEnquirySerializer(serializers.ModelSerializer):
    class Meta:
        model = AdmissionEnquiry
        fields = [
            "id",
            "enquiry_number",
            "candidate_name",
            "applied_grade_label",
            "guardian_name",
            "phone",
            "email",
            "source",
            "status",
            "follow_up_notes",
            "next_follow_up_date",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class AdmissionApplicationSerializer(serializers.ModelSerializer):
    class Meta:
        model = AdmissionApplication
        fields = [
            "id",
            "application_number",
            "academic_session",
            "applied_class",
            "applied_grade_label",
            "candidate_name",
            "date_of_birth",
            "gender",
            "blood_group",
            "category_quota",
            "previous_school_name",
            "previous_score_pct",
            "primary_guardian_name",
            "primary_guardian_relation",
            "guardian_phone",
            "guardian_email",
            "guardian_occupation",
            "address",
            "city",
            "merit_score",
            "documents_verified",
            "stage",
            "enrolled_student",
            "decision_remarks",
            "decided_at",
            "created_at",
        ]
        read_only_fields = ["id", "stage", "enrolled_student", "decided_at", "created_at"]


class ApproveApplicationSerializer(serializers.Serializer):
    remarks = serializers.CharField(required=False, allow_blank=True, default="")


class EnrollApplicationSerializer(serializers.Serializer):
    admission_number = serializers.CharField(max_length=50)
    section_id = serializers.UUIDField(required=False, allow_null=True)
    roll_number = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    house_name = serializers.CharField(max_length=60, required=False, default="Ashoka")


class AdmissionEnquiryListCreateView(APIView):
    work_division = WorkDivision.ADMISSIONS
    serializer_class = AdmissionEnquirySerializer

    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = AdmissionEnquiry.objects.for_school(request.school.id).for_branch(branch_id)
        payload = AdmissionEnquirySerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = AdmissionEnquirySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        enquiry_no = serializer.validated_data["enquiry_number"].strip()
        if AdmissionEnquiry.objects.filter(school=request.school, enquiry_number=enquiry_no).exists():
            raise ConflictError(
                message=f"Enquiry '{enquiry_no}' already exists in this school.",
                code="DUPLICATE_ENQUIRY_NUMBER",
                errors={"enquiry_number": ["This enquiry number already exists."]},
            )
        enquiry = serializer.save(
            school=request.school,
            branch=getattr(request, "branch", None),
            created_by_id=membership.user_id,
        )
        payload = AdmissionEnquirySerializer(enquiry).data
        return Response(
            {"success": True, "data": payload, "enquiry": payload},
            status=status.HTTP_201_CREATED,
        )


class AdmissionEnquiryDetailView(APIView):
    work_division = WorkDivision.ADMISSIONS
    serializer_class = AdmissionEnquirySerializer
    permission_classes = [HasWorkDivisionAccess]

    @transaction.atomic
    def patch(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        enquiry = get_object_or_404(
            AdmissionEnquiry.objects.for_school(request.school.id).for_branch(branch_id).select_for_update(),
            id=pk,
        )
        serializer = AdmissionEnquirySerializer(enquiry, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(updated_by_id=membership.user_id)
        record_audit_event(
            school_id=updated.school_id,
            tenant_id=membership.tenant_id,
            actor_user_id=membership.user_id,
            actor_name=membership.user.full_name,
            actor_role_label=membership.user_type,
            category="Students",
            action="ENQUIRY_FUNNEL_UPDATED",
            target_type="AdmissionEnquiry",
            target_id=str(updated.id),
            metadata={"enquiry_number": updated.enquiry_number, "status": updated.status},
        )
        payload = AdmissionEnquirySerializer(updated).data
        return Response({"success": True, "data": payload, "enquiry": payload})


class AdmissionApplicationListCreateView(APIView):
    work_division = WorkDivision.ADMISSIONS
    serializer_class = AdmissionApplicationSerializer

    permission_classes = [HasWorkDivisionAccess]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        qs = AdmissionApplication.objects.for_school(request.school.id).for_branch(branch_id)
        stage = request.query_params.get("stage")
        if stage:
            qs = qs.filter(stage=stage)
        search = request.query_params.get("search")
        if search:
            qs = qs.filter(
                Q(candidate_name__icontains=search)
                | Q(application_number__icontains=search)
                | Q(guardian_phone__icontains=search)
            )
        payload = AdmissionApplicationSerializer(qs, many=True).data
        return Response({"success": True, "data": payload, "results": payload})

    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        data = dict(request.data)
        source_enquiry_id = data.pop("source_enquiry_id", None)
        if "applied_class_id" in data and "applied_class" not in data:
            data["applied_class"] = data["applied_class_id"]
        serializer = AdmissionApplicationSerializer(data=data)
        for field in ("academic_session", "applied_class"):
            relation = serializer.fields[field]
            relation.queryset = relation.queryset.for_school(request.school.id).for_branch(branch_id)
        serializer.is_valid(raise_exception=True)
        app_no = serializer.validated_data["application_number"].strip()
        if AdmissionApplication.objects.filter(school=request.school, application_number=app_no).exists():
            raise ConflictError(
                message=f"Application '{app_no}' already exists in this school.",
                code="DUPLICATE_APPLICATION_NUMBER",
                errors={"application_number": ["This application number already exists."]},
            )
        app_obj = serializer.save(
            school=request.school,
            branch=branch,
            created_by_id=membership.user_id,
        )
        if source_enquiry_id:
            enquiry = AdmissionEnquiry.objects.for_school(request.school.id).for_branch(branch_id).filter(
                id=source_enquiry_id
            ).first()
            if enquiry and enquiry.status != AdmissionEnquiry.Status.CONVERTED:
                enquiry.status = AdmissionEnquiry.Status.CONVERTED
                enquiry.updated_by_id = membership.user_id
                enquiry.save(update_fields=["status", "updated_by_id", "updated_at"])
        payload = AdmissionApplicationSerializer(app_obj).data
        return Response(
            {"success": True, "data": payload, "application": payload},
            status=status.HTTP_201_CREATED,
        )


class AdmissionApproveView(APIView):
    work_division = WorkDivision.ADMISSIONS
    required_action = "approve"
    serializer_class = ApproveApplicationSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        app_obj = get_object_or_404(
            AdmissionApplication.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        serializer = ApproveApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        approved = approve_admission_application(
            application=app_obj,
            actor_membership=membership,
            remarks=serializer.validated_data.get("remarks", ""),
        )
        payload = AdmissionApplicationSerializer(approved).data
        return Response({"success": True, "data": payload, "application": payload})


class AdmissionEnrollView(APIView):
    work_division = WorkDivision.ADMISSIONS
    required_action = "approve"
    serializer_class = EnrollApplicationSerializer
    permission_classes = [HasWorkDivisionAccess]

    def post(self, request, pk):
        membership = resolve_user_tenant_context(request, require_school=True)
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        app_obj = get_object_or_404(
            AdmissionApplication.objects.for_school(request.school.id).for_branch(branch_id),
            id=pk,
        )
        serializer = EnrollApplicationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        sec = (
            get_object_or_404(
                Section.objects.for_school(request.school.id).for_branch(branch_id),
                id=d["section_id"],
            )
            if d.get("section_id")
            else None
        )
        enrolled = enroll_applicant_to_student(
            application=app_obj,
            actor_membership=membership,
            admission_number=d["admission_number"],
            section=sec,
            roll_number=d.get("roll_number", ""),
            house_name=d.get("house_name", "Ashoka"),
            branch=branch,
        )
        app_payload = {
            **AdmissionApplicationSerializer(enrolled).data,
            "admission_number": d["admission_number"],
            "student_id": str(enrolled.enrolled_student_id),
        }
        return Response(
            {
                "success": True,
                "data": app_payload,
                "application": app_payload,
                "student_id": str(enrolled.enrolled_student_id),
            },
            status=status.HTTP_201_CREATED,
        )
