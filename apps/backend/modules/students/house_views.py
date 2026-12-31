"""
House Management CRUD API (create/edit/delete houses with House Head, Captain, Vice-Captain, motto & color).
"""

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from common.exceptions import VidyaFlowError
from common.permissions import IsAuthenticatedTenantMember, request_has_role
from core.users.models import UserType
from modules.academics.models import House
from modules.hr.models import StaffProfile
from modules.students.models import Student


class HouseWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    code = serializers.CharField(max_length=30, required=False, allow_blank=True)
    color_hex = serializers.CharField(max_length=15, required=False, default="#2563eb")
    motto = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    house_head_id = serializers.UUIDField(required=False, allow_null=True)
    house_head_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    captain_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")
    vice_captain_name = serializers.CharField(max_length=150, required=False, allow_blank=True, default="")


def _slug_code(name: str) -> str:
    clean = "".join(ch for ch in (name or "").upper() if ch.isalnum())[:8]
    return clean or "HOUSE"


def _serialize_house(h: House) -> dict:
    return {
        "id": str(h.id),
        "code": h.code,
        "name": h.name,
        "color_hex": h.color_hex or "#2563eb",
        "motto": h.motto or "",
        "house_head_id": str(h.house_head_id) if h.house_head_id else None,
        "house_head_name": h.house_head_name or "",
        "captain_name": h.captain_name or "",
        "vice_captain_name": h.vice_captain_name or "",
    }


def _resolve_head(school_id, head_id, head_name: str) -> tuple[object, str]:
    if head_id:
        staff = StaffProfile.objects.for_school(school_id).filter(id=head_id).first()
        if not staff:
            raise ValidationError({"house_head_id": "Selected house head does not belong to this school."})
        return staff.id, staff.full_name
    return None, (head_name or "").strip()


def _sanitize_color(raw: str | None) -> str:
    val = (raw or "#64748b").strip()
    if len(val) in (4, 7) and val.startswith("#") and all(ch in "0123456789abcdefABCDEF" for ch in val[1:]):
        return val
    return "#64748b"


def _require_write_permission(request):
    if not request_has_role(
        request,
        UserType.PRINCIPAL,
        UserType.SCHOOL_EXECUTIVE,
        UserType.SCHOOL_ADMIN,
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
    ):
        raise PermissionDenied("Only Principal or School Executive can manage houses.")


class StudentHouseListCreateView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]

    def get(self, request):
        branch_id = getattr(request.branch, "id", None)
        qs = House.objects.for_school(request.school.id).for_branch(branch_id).order_by("name")
        return Response({"success": True, "results": [_serialize_house(h) for h in qs]})

    @transaction.atomic
    def post(self, request):
        _require_write_permission(request)
        ser = HouseWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        branch = getattr(request, "branch", None)
        branch_id = getattr(branch, "id", None)
        name = d["name"].strip()
        if not name:
            raise ValidationError({"name": "House name is required."})
        code = (d.get("code") or "").strip().upper() or _slug_code(name)
        house_qs = House.objects.for_school(request.school.id).for_branch(branch_id)
        if house_qs.filter(code__iexact=code).exists():
            raise VidyaFlowError(
                message=f"A house with code '{code}' already exists.",
                code="DUPLICATE_HOUSE_CODE",
            )
        if house_qs.filter(name__iexact=name).exists():
            raise VidyaFlowError(
                message=f"A house named '{name}' already exists.",
                code="DUPLICATE_HOUSE_NAME",
            )
        head_id, head_name = _resolve_head(
            request.school.id,
            d.get("house_head_id"),
            d.get("house_head_name", ""),
        )
        house = House.objects.create(
            school=request.school,
            branch=branch,
            name=name,
            code=code,
            color_hex=_sanitize_color(d.get("color_hex")),
            motto=(d.get("motto") or "").strip(),
            house_head_id=head_id,
            house_head_name=head_name,
            captain_name=(d.get("captain_name") or "").strip(),
            vice_captain_name=(d.get("vice_captain_name") or "").strip(),
            created_by_id=request.user.id,
        )
        return Response({"success": True, "house": _serialize_house(house)}, status=status.HTTP_201_CREATED)


class StudentHouseDetailView(APIView):
    permission_classes = [IsAuthenticatedTenantMember]

    @transaction.atomic
    def patch(self, request, pk):
        _require_write_permission(request)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        house_qs = House.objects.for_school(request.school.id).for_branch(branch_id)
        house = get_object_or_404(house_qs, pk=pk)
        ser = HouseWriteSerializer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        d = ser.validated_data
        old_name = house.name

        if "name" in d:
            next_name = d["name"].strip()
            if not next_name:
                raise ValidationError({"name": "House name cannot be blank."})
            if house_qs.exclude(pk=house.pk).filter(name__iexact=next_name).exists():
                raise VidyaFlowError(
                    message=f"A house named '{next_name}' already exists.",
                    code="DUPLICATE_HOUSE_NAME",
                )
            house.name = next_name
        if "code" in d and (d["code"] or "").strip():
            next_code = d["code"].strip().upper()
            if house_qs.exclude(pk=house.pk).filter(code__iexact=next_code).exists():
                raise VidyaFlowError(
                    message=f"A house with code '{next_code}' already exists.",
                    code="DUPLICATE_HOUSE_CODE",
                )
            house.code = next_code
        if "color_hex" in d:
            house.color_hex = _sanitize_color(d["color_hex"])
        if "motto" in d:
            house.motto = (d["motto"] or "").strip()
        if "house_head_id" in d or "house_head_name" in d:
            head_id, head_name = _resolve_head(
                request.school.id,
                d.get("house_head_id", house.house_head_id if "house_head_id" not in d else None),
                d.get("house_head_name", house.house_head_name),
            )
            house.house_head_id = head_id
            house.house_head_name = head_name
        if "captain_name" in d:
            house.captain_name = (d["captain_name"] or "").strip()
        if "vice_captain_name" in d:
            house.vice_captain_name = (d["vice_captain_name"] or "").strip()

        house.updated_by_id = request.user.id
        house.save()

        if old_name.lower() != house.name.lower():
            Student.objects.for_school(request.school.id).for_branch(branch_id).filter(
                house_name__iexact=old_name
            ).update(house_name=house.name)

        return Response({"success": True, "house": _serialize_house(house)})

    @transaction.atomic
    def delete(self, request, pk):
        _require_write_permission(request)
        branch_id = getattr(getattr(request, "branch", None), "id", None)
        house = get_object_or_404(House.objects.for_school(request.school.id).for_branch(branch_id), pk=pk)
        Student.objects.for_school(request.school.id).for_branch(branch_id).filter(
            house_name__iexact=house.name
        ).update(house_name="")
        house.delete()
        return Response({"success": True})
