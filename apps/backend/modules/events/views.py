import hashlib
import math
import re
from django.db import transaction
from django.db.models import Q
from django.db.models.deletion import ProtectedError
from django.shortcuts import get_object_or_404
from django.utils import timezone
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
from modules.library.services import save_catalogue_book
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
    publisher_name = serializers.CharField(source="publisher_ref.name", read_only=True, default="")
    distributor_name = serializers.CharField(source="distributor_ref.name", read_only=True, default="")
    classification_label = serializers.SerializerMethodField()
    language_name = serializers.CharField(source="language_ref.name", read_only=True, default="")
    rack_shelf_label = serializers.SerializerMethodField()

    def get_classification_label(self, obj):
        if obj.classification_ref_id:
            return f"{obj.classification_ref.code} - {obj.classification_ref.name}"
        return ""

    def get_rack_shelf_label(self, obj):
        if obj.rack_shelf_ref_id:
            return f"{obj.rack_shelf_ref.rack_code}/{obj.rack_shelf_ref.shelf_code}"
        return ""

    def create(self, validated_data):
        return save_catalogue_book(
            school=validated_data.pop("school"),
            branch=validated_data.pop("branch"),
            actor=validated_data.pop("created_by_id"),
            data=validated_data,
        )

    def update(self, instance, validated_data):
        return save_catalogue_book(
            school=instance.school,
            branch=instance.branch,
            actor=validated_data.pop("updated_by_id"),
            data=validated_data,
            book_id=instance.pk,
        )

    class Meta:
        model = LibraryBookSummary
        fields = [
            "id",
            "isbn_or_code",
            "title",
            "author",
            "category",
            "total_copies",
            "available_copies",
            "author_ref",
            "publisher_ref",
            "publisher_name",
            "distributor_ref",
            "distributor_name",
            "classification_ref",
            "classification_label",
            "language_ref",
            "language_name",
            "rack_shelf_ref",
            "rack_shelf_label",
            "accession_number",
            "edition",
            "publication_year",
            "pages",
            "price_inr",
        ]
        read_only_fields = [
            "id",
            "publisher_name",
            "distributor_name",
            "classification_label",
            "language_name",
            "rack_shelf_label",
        ]


class TransportStopSerializer(serializers.Serializer):
    id = serializers.CharField(max_length=100)
    name = serializers.CharField(max_length=120)
    morningTime = serializers.RegexField(r"^(?:[01]\d|2[0-3]):[0-5]\d$", allow_blank=True)
    afternoonTime = serializers.RegexField(r"^(?:[01]\d|2[0-3]):[0-5]\d$", allow_blank=True)
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lng = serializers.FloatField(min_value=-180, max_value=180)

    def validate(self, attrs):
        if not all(math.isfinite(attrs[field]) for field in ("lat", "lng")):
            raise serializers.ValidationError("Stop coordinates must be finite.")
        return attrs


class TransportRouteDetailsSerializer(serializers.Serializer):
    morningDeparture = serializers.RegexField(r"^(?:[01]\d|2[0-3]):[0-5]\d$", allow_blank=True)
    afternoonDeparture = serializers.RegexField(r"^(?:[01]\d|2[0-3]):[0-5]\d$", allow_blank=True)
    status = serializers.ChoiceField(choices=("Active", "Delayed", "Maintenance"))
    notes = serializers.CharField(max_length=5000, allow_blank=True)
    stops = TransportStopSerializer(many=True, max_length=100)
    replacementVehicle = serializers.CharField(max_length=40, required=False, allow_blank=True)
    replacementDriver = serializers.CharField(max_length=120, required=False, allow_blank=True)
    replacementPhone = serializers.CharField(max_length=25, required=False, allow_blank=True)
    delayReason = serializers.CharField(max_length=250, required=False, allow_blank=True)
    delayEtaMinutes = serializers.IntegerField(min_value=0, max_value=360, required=False, allow_null=True)
    incidentReportedAt = serializers.CharField(max_length=60, required=False, allow_blank=True)


class TransportRouteSerializer(serializers.ModelSerializer):
    route_details = serializers.DictField(required=False)

    def validate_route_details(self, value):
        details = TransportRouteDetailsSerializer(data=value)
        details.is_valid(raise_exception=True)
        if self.partial and self.instance is not None:
            return {**self.instance.route_details, **details.validated_data}
        return details.validated_data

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
            "route_details",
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
    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        end = attrs.get("end_date", getattr(self.instance, "end_date", None))
        if start and end and end < start:
            raise serializers.ValidationError({"end_date": "End date cannot be earlier than start date."})
        category = attrs.get("category", getattr(self.instance, "category", "")) or ""
        if "is_holiday" not in attrs and self.instance is None and category.strip().lower() in {"holiday", "vacation", "break"}:
            attrs["is_holiday"] = True
        return attrs

    class Meta:
        model = SchoolCalendarEvent
        fields = ["id", "title", "category", "start_date", "end_date", "venue", "audience", "is_holiday", "description"]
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


class BulkRecipientSerializer(serializers.Serializer):
    recipient_name = serializers.CharField(max_length=150)
    recipient_code = serializers.CharField(max_length=50)
    class_or_dept = serializers.CharField(max_length=60, required=False, allow_blank=True, default="—")


class BulkIssueCertificateSerializer(serializers.Serializer):
    certificate_type = serializers.CharField(max_length=50, default="Bonafide")
    issue_date = serializers.DateField(required=False, default=timezone.localdate)
    reason = serializers.CharField(max_length=255, required=False, allow_blank=True, default="Official Request")
    serial_prefix = serializers.CharField(max_length=20, required=False, allow_blank=True, default="")
    recipients = BulkRecipientSerializer(many=True, allow_empty=False, max_length=250)


def _compute_verification_hash(school_id, serial_number: str, recipient_code: str) -> str:
    raw = f"{school_id}:{serial_number}:{recipient_code}".encode("utf-8")
    digest = hashlib.sha256(raw).hexdigest().upper()[:10]
    return f"VF-{digest}"


class CertificateBulkIssueView(APIView):
    """Bulk-issue serial-numbered, SHA-256 hashed certificates atomically (Class / CSV)."""

    work_division = WorkDivision.DOCUMENTS_CERTIFICATES
    permission_classes = [HasWorkDivisionAccess]

    @extend_schema(operation_id="v1_operations_certificate_bulk_issue", request=BulkIssueCertificateSerializer)
    @transaction.atomic
    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = BulkIssueCertificateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        cert_type = data["certificate_type"].strip() or "Bonafide"
        issue_date = data["issue_date"] or timezone.localdate()
        reason = (data.get("reason") or "Official Request").strip() or "Official Request"
        prefix_raw = data.get("serial_prefix") or cert_type
        prefix = re.sub(r"[^A-Za-z0-9]+", "", prefix_raw).upper()[:6] or "CERT"
        year = issue_date.year

        branch = getattr(request, "branch", None)
        existing_serials = set(
            IssuedCertificate.objects.for_school(request.school.id)
            .filter(serial_number__startswith=f"{prefix}-{year}-")
            .values_list("serial_number", flat=True)
        )
        next_seq = 1
        for sn in existing_serials:
            tail = sn.rsplit("-", 1)[-1]
            if tail.isdigit():
                next_seq = max(next_seq, int(tail) + 1)

        created = []
        for rec in data["recipients"]:
            rec_name = rec["recipient_name"].strip()
            rec_code = rec["recipient_code"].strip()
            cls_dept = (rec.get("class_or_dept") or "—").strip() or "—"
            if not rec_name or not rec_code:
                continue

            serial = f"{prefix}-{year}-{next_seq:04d}"
            while serial in existing_serials:
                next_seq += 1
                serial = f"{prefix}-{year}-{next_seq:04d}"
            existing_serials.add(serial)
            next_seq += 1

            v_hash = _compute_verification_hash(request.school.id, serial, rec_code)
            created.append(
                IssuedCertificate.objects.create(
                    school=request.school,
                    branch=branch,
                    created_by_id=membership.user_id,
                    serial_number=serial,
                    certificate_type=cert_type,
                    recipient_code=rec_code,
                    recipient_name=rec_name,
                    class_or_dept=cls_dept,
                    issue_date=issue_date,
                    reason=reason,
                    verification_hash=v_hash,
                    status="Issued",
                )
            )

        payload = IssuedCertificateSerializer(created, many=True).data
        return Response(
            {"success": True, "created_count": len(created), "data": payload},
            status=status.HTTP_201_CREATED,
        )


class CertificateVerifyView(APIView):
    """Verify an issued certificate by serial number or verification hash within active school scope."""

    work_division = WorkDivision.DOCUMENTS_CERTIFICATES
    permission_classes = [HasWorkDivisionAccess]

    @extend_schema(operation_id="v1_operations_certificate_verify")
    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        code = (request.query_params.get("code") or "").strip()
        if not code:
            return Response(
                {"success": False, "verified": False, "is_revoked": False, "data": None, "message": "Verification code is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cert = (
            IssuedCertificate.objects.for_school(request.school.id)
            .for_branch(getattr(request.branch, "id", None))
            .filter(Q(serial_number__iexact=code) | Q(verification_hash__iexact=code))
            .first()
        )
        if not cert:
            return Response({"success": True, "verified": False, "is_revoked": False, "data": None})

        is_revoked = cert.status.lower() == "revoked"
        return Response(
            {
                "success": True,
                "verified": not is_revoked,
                "is_revoked": is_revoked,
                "data": IssuedCertificateSerializer(cert).data,
            }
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
