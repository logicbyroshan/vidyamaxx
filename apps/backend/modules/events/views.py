from django.shortcuts import get_object_or_404
from django.db import transaction
from django.db.models.deletion import ProtectedError
from drf_spectacular.utils import extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import HasWorkDivisionAccess, resolve_user_tenant_context
from core.permissions.models import WorkDivision
from modules.certificates.models import CertificateTemplate, IssuedCertificate
from modules.documents.models import ComplianceDocumentRecord
from modules.hostel.models import HostelAllocationRecord
from modules.inventory.models import FixedAssetRecord, InventoryStockItem
from modules.library.models import LibraryBookSummary
from modules.transport.models import TransportRouteRecord
from .models import FrontOfficeVisitorPass, SchoolCalendarEvent, StudentActivityRecord


class CertificateTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = CertificateTemplate
        fields = ["id", "code", "title", "certificate_type", "template_html", "design_lab_template_id", "created_at"]
        read_only_fields = ["id", "created_at"]


class IssuedCertificateSerializer(serializers.ModelSerializer):
    class Meta:
        model = IssuedCertificate
        fields = [
            "id",
            "serial_number",
            "certificate_type",
            "recipient_code",
            "recipient_name",
            "class_or_dept",
            "issue_date",
            "reason",
            "verification_hash",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class ComplianceDocumentSerializer(serializers.ModelSerializer):
    class Meta:
        model = ComplianceDocumentRecord
        fields = [
            "id",
            "owner_code",
            "owner_name",
            "document_name",
            "document_category",
            "verification_status",
            "file_url",
            "created_at",
        ]
        read_only_fields = ["id", "created_at"]


class LibraryBookSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        total = attrs.get("total_copies", getattr(self.instance, "total_copies", 10))
        if self.instance is None:
            attrs.setdefault("available_copies", total)
        available = attrs.get("available_copies", getattr(self.instance, "available_copies", 0))
        on_loan = self.instance.loans.filter(returned_at=None).count() if self.instance else 0
        if available + on_loan > total:
            raise serializers.ValidationError("Available and borrowed copies exceed total stock.")
        return attrs

    class Meta:
        model = LibraryBookSummary
        fields = ["id", "isbn_or_code", "title", "author", "category", "total_copies", "available_copies"]
        read_only_fields = ["id"]


class TransportRouteSerializer(serializers.ModelSerializer):
    def validate(self, attrs):
        if self.instance is None:
            attrs.setdefault("assigned_students_count", 0)
        reserved = attrs.get("assigned_students_count", getattr(self.instance, "assigned_students_count", 0))
        capacity = attrs.get("capacity", getattr(self.instance, "capacity", 40))
        if reserved + (self.instance.passes.count() if self.instance else 0) > capacity:
            raise serializers.ValidationError("Reserved seats and transport passes exceed capacity.")
        return attrs

    class Meta:
        model = TransportRouteRecord
        fields = [
            "id",
            "route_code",
            "route_name",
            "vehicle_number",
            "driver_name",
            "driver_phone",
            "capacity",
            "assigned_students_count",
        ]
        read_only_fields = ["id"]


class HostelAllocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = HostelAllocationRecord
        fields = ["id", "hostel_block", "room_number", "admission_number", "student_name", "warden_name", "status"]
        read_only_fields = ["id"]


class InventoryStockSerializer(serializers.ModelSerializer):
    class Meta:
        model = InventoryStockItem
        fields = ["id", "sku_code", "item_name", "category", "quantity_on_hand", "reorder_threshold", "unit_label"]
        read_only_fields = ["id"]


class FixedAssetSerializer(serializers.ModelSerializer):
    class Meta:
        model = FixedAssetRecord
        fields = [
            "id",
            "asset_tag",
            "asset_name",
            "location_room",
            "purchase_value_inr",
            "condition_status",
            "last_service_notes",
        ]
        read_only_fields = ["id"]


class SchoolCalendarEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = SchoolCalendarEvent
        fields = ["id", "title", "category", "start_date", "end_date", "venue", "audience"]
        read_only_fields = ["id"]


class StudentActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = StudentActivityRecord
        fields = ["id", "activity_name", "club_or_house", "coordinator_name", "participant_count", "achievement_notes"]
        read_only_fields = ["id"]


class VisitorPassSerializer(serializers.ModelSerializer):
    class Meta:
        model = FrontOfficeVisitorPass
        fields = [
            "id",
            "pass_number",
            "visitor_name",
            "visitor_phone",
            "purpose",
            "person_to_meet",
            "visit_date",
            "check_in_time",
            "check_out_time",
            "status",
        ]
        read_only_fields = ["id"]


def _make_list_create_view(model_cls, serializer_cls, division):
    slug = model_cls._meta.model_name

    class GenericTenantListCreateView(APIView):
        work_division = division
        serializer_class = serializer_cls

        permission_classes = [HasWorkDivisionAccess]

        @extend_schema(operation_id=f"v1_operations_{slug}_list")
        def get(self, request):
            resolve_user_tenant_context(request, require_school=True)
            qs = model_cls.objects.for_school(request.school.id).for_branch(getattr(request.branch, 'id', None))
            payload = serializer_cls(qs, many=True).data
            return Response({"success": True, "data": payload, "results": payload})

        @extend_schema(operation_id=f"v1_operations_{slug}_create")
        def post(self, request):
            membership = resolve_user_tenant_context(request, require_school=True)
            serializer = serializer_cls(data=request.data)
            serializer.is_valid(raise_exception=True)
            obj = serializer.save(
                school=request.school,
                branch=getattr(request, "branch", None),
                created_by_id=membership.user_id,
            )
            payload = serializer_cls(obj).data
            return Response({"success": True, "data": payload}, status=status.HTTP_201_CREATED)

    return GenericTenantListCreateView


def _make_detail_view(model_cls, serializer_cls, division):
    slug = model_cls._meta.model_name

    class GenericTenantDetailView(APIView):
        work_division = division
        serializer_class = serializer_cls

        permission_classes = [HasWorkDivisionAccess]

        @extend_schema(operation_id=f"v1_operations_{slug}_retrieve")
        def get(self, request, pk):
            resolve_user_tenant_context(request, require_school=True)
            obj = get_object_or_404(
                model_cls.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None)),
                id=pk,
            )
            payload = serializer_cls(obj).data
            return Response({"success": True, "data": payload})

        @extend_schema(operation_id=f"v1_operations_{slug}_partial_update")
        @transaction.atomic
        def patch(self, request, pk):
            membership = resolve_user_tenant_context(request, require_school=True)
            obj = get_object_or_404(
                model_cls.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None)).select_for_update(),
                id=pk,
            )
            serializer = serializer_cls(obj, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            obj = serializer.save(updated_by_id=membership.user_id)
            payload = serializer_cls(obj).data
            return Response({"success": True, "data": payload})

        @extend_schema(operation_id=f"v1_operations_{slug}_destroy")
        def delete(self, request, pk):
            resolve_user_tenant_context(request, require_school=True)
            obj = get_object_or_404(
                model_cls.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None)),
                id=pk,
            )
            try:
                obj.delete()
            except ProtectedError:
                raise serializers.ValidationError("Related records prevent deletion.") from None
            return Response({"success": True, "deleted": True, "id": str(pk)}, status=status.HTTP_200_OK)

    return GenericTenantDetailView


CertificateTemplateListCreateView = _make_list_create_view(
    CertificateTemplate, CertificateTemplateSerializer, WorkDivision.DOCUMENTS_CERTIFICATES
)
CertificateTemplateDetailView = _make_detail_view(
    CertificateTemplate, CertificateTemplateSerializer, WorkDivision.DOCUMENTS_CERTIFICATES
)
IssuedCertificateListCreateView = _make_list_create_view(
    IssuedCertificate, IssuedCertificateSerializer, WorkDivision.DOCUMENTS_CERTIFICATES
)
IssuedCertificateDetailView = _make_detail_view(
    IssuedCertificate, IssuedCertificateSerializer, WorkDivision.DOCUMENTS_CERTIFICATES
)
ComplianceDocumentListCreateView = _make_list_create_view(
    ComplianceDocumentRecord, ComplianceDocumentSerializer, WorkDivision.DOCUMENTS_CERTIFICATES
)
ComplianceDocumentDetailView = _make_detail_view(
    ComplianceDocumentRecord, ComplianceDocumentSerializer, WorkDivision.DOCUMENTS_CERTIFICATES
)
LibraryBookListCreateView = _make_list_create_view(
    LibraryBookSummary, LibraryBookSerializer, WorkDivision.LIBRARY
)
LibraryBookDetailView = _make_detail_view(
    LibraryBookSummary, LibraryBookSerializer, WorkDivision.LIBRARY
)
TransportRouteListCreateView = _make_list_create_view(
    TransportRouteRecord, TransportRouteSerializer, WorkDivision.TRANSPORT
)
TransportRouteDetailView = _make_detail_view(
    TransportRouteRecord, TransportRouteSerializer, WorkDivision.TRANSPORT
)
HostelAllocationListCreateView = _make_list_create_view(
    HostelAllocationRecord, HostelAllocationSerializer, WorkDivision.HOSTEL
)
HostelAllocationDetailView = _make_detail_view(
    HostelAllocationRecord, HostelAllocationSerializer, WorkDivision.HOSTEL
)
InventoryItemListCreateView = _make_list_create_view(
    InventoryStockItem, InventoryStockSerializer, WorkDivision.INVENTORY
)
InventoryItemDetailView = _make_detail_view(
    InventoryStockItem, InventoryStockSerializer, WorkDivision.INVENTORY
)
FixedAssetListCreateView = _make_list_create_view(
    FixedAssetRecord, FixedAssetSerializer, WorkDivision.ASSETS_MAINTENANCE
)
FixedAssetDetailView = _make_detail_view(
    FixedAssetRecord, FixedAssetSerializer, WorkDivision.ASSETS_MAINTENANCE
)
SchoolEventListCreateView = _make_list_create_view(
    SchoolCalendarEvent, SchoolCalendarEventSerializer, WorkDivision.EVENTS_CALENDAR
)
SchoolEventDetailView = _make_detail_view(
    SchoolCalendarEvent, SchoolCalendarEventSerializer, WorkDivision.EVENTS_CALENDAR
)
StudentActivityListCreateView = _make_list_create_view(
    StudentActivityRecord, StudentActivitySerializer, WorkDivision.STUDENT_ACTIVITIES
)
StudentActivityDetailView = _make_detail_view(
    StudentActivityRecord, StudentActivitySerializer, WorkDivision.STUDENT_ACTIVITIES
)
VisitorPassListCreateView = _make_list_create_view(
    FrontOfficeVisitorPass, VisitorPassSerializer, WorkDivision.FRONT_OFFICE
)
VisitorPassDetailView = _make_detail_view(
    FrontOfficeVisitorPass, VisitorPassSerializer, WorkDivision.FRONT_OFFICE
)
