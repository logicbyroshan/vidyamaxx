"""
School Setup Views mounted under /api/v1/schools/:
- OpenAI Key Setup (synthetic local config backed by platform_services.settings)
- Entity Import Templates & Imports (students, employees, books)
"""

from django.http import HttpResponse
from rest_framework import serializers, status
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from common.permissions import IsAuthenticatedTenantMember, request_has_role, resolve_user_tenant_context
from core.users.models import UserType
from platform_services.settings.services import (
    SUPPORTED_CATALOG_INTEGRATIONS,
    get_integration_catalog_config,
    get_openai_config,
    get_school_contact_profile,
    test_integration_catalog_item,
    update_integration_catalog_item,
    update_openai_config,
    update_school_contact_profile,
)
from .import_services import (
    execute_entity_import,
    get_template_for_entity,
    parse_csv_upload,
    render_template_csv,
)


class IsSchoolSetupAdmin(BasePermission):
    """Restricts School Setup configuration & bulk imports to School/Platform Admins."""

    message = "Only school or platform administrators can manage setup and bulk imports."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        membership = resolve_user_tenant_context(request, require_school=True)
        if not membership or not getattr(request, "school", None):
            return False
        return request_has_role(
            request,
            UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
            UserType.PLATFORM_ADMIN,
            UserType.PLATFORM_EXECUTIVE,
        )


class OpenAISetupSerializer(serializers.Serializer):
    api_key = serializers.CharField(
        write_only=True,
        required=False,
        allow_blank=True,
        trim_whitespace=True,
    )
    clear_key = serializers.BooleanField(write_only=True, required=False, default=False)
    model_name = serializers.CharField(max_length=80, required=False)
    enabled = serializers.BooleanField(required=False)
    monthly_token_cap = serializers.IntegerField(min_value=0, max_value=100_000_000, required=False)


class OpenAIKeySetupView(APIView):
    """
    Synthetic local OpenAI integration configuration.
    Write-only `api_key` input is masked to last-4 preview immediately and NEVER persisted raw.
    """

    permission_classes = [IsSchoolSetupAdmin]
    serializer_class = OpenAISetupSerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        config = get_openai_config(request.school)
        return Response({"success": True, "config": config, "data": config})

    def _save(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = OpenAISetupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        config = update_openai_config(
            school=request.school,
            actor_membership=membership,
            api_key=d.get("api_key"),
            clear_key=bool(d.get("clear_key", False)),
            model_name=d.get("model_name"),
            enabled=d.get("enabled"),
            monthly_token_cap=d.get("monthly_token_cap"),
        )
        return Response({"success": True, "config": config, "data": config})

    def put(self, request):
        return self._save(request)

    def patch(self, request):
        return self._save(request)


class IntegrationCatalogItemSerializer(serializers.Serializer):
    integration_id = serializers.ChoiceField(choices=sorted(SUPPORTED_CATALOG_INTEGRATIONS))
    enabled = serializers.BooleanField(required=False)
    api_key = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=True)
    api_secret = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=True)
    clear_key = serializers.BooleanField(write_only=True, required=False, default=False)
    provider_mode = serializers.ChoiceField(choices=["sandbox", "live"], required=False)
    endpoint_url = serializers.CharField(max_length=500, required=False, allow_blank=True)
    identifier = serializers.CharField(max_length=200, required=False, allow_blank=True)
    extra_config = serializers.DictField(required=False)


class IntegrationCatalogSetupView(APIView):
    """
    School-scoped integration catalog configuration.
    Write-only `api_key` / `api_secret` are masked immediately and NEVER returned in GET/PUT/PATCH.
    """

    permission_classes = [IsSchoolSetupAdmin]
    serializer_class = IntegrationCatalogItemSerializer

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        items = get_integration_catalog_config(request.school)
        return Response({"success": True, "items": items, "data": items})

    def _save(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = IntegrationCatalogItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        item = update_integration_catalog_item(
            school=request.school,
            actor_membership=membership,
            integration_id=d["integration_id"],
            enabled=d.get("enabled"),
            api_key=d.get("api_key"),
            api_secret=d.get("api_secret"),
            clear_key=bool(d.get("clear_key", False)),
            provider_mode=d.get("provider_mode"),
            endpoint_url=d.get("endpoint_url"),
            identifier=d.get("identifier"),
            extra_config=d.get("extra_config"),
        )
        return Response({"success": True, "item": item, "data": item})

    def put(self, request):
        return self._save(request)

    def patch(self, request):
        return self._save(request)


class IntegrationCatalogTestSerializer(serializers.Serializer):
    integration_id = serializers.ChoiceField(choices=sorted(SUPPORTED_CATALOG_INTEGRATIONS))
    endpoint_url = serializers.CharField(max_length=500, required=False, allow_blank=True)
    identifier = serializers.CharField(max_length=200, required=False, allow_blank=True)
    api_key = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=True)


class IntegrationCatalogTestView(APIView):
    """Runs a deterministic local connection readiness check for a catalog integration."""

    permission_classes = [IsSchoolSetupAdmin]
    serializer_class = IntegrationCatalogTestSerializer

    def post(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = IntegrationCatalogTestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        result = test_integration_catalog_item(
            school=request.school,
            actor_membership=membership,
            integration_id=d["integration_id"],
            endpoint_url=d.get("endpoint_url"),
            identifier=d.get("identifier"),
            api_key=d.get("api_key"),
        )
        return Response({"success": True, "result": result, "data": result})


class SchoolContactProfileSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False, allow_blank=True)
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True)
    website = serializers.CharField(max_length=255, required=False, allow_blank=True)
    address = serializers.CharField(max_length=500, required=False, allow_blank=True)


class SchoolContactProfileView(APIView):
    """GET/PATCH school contact & digital presence metadata (email, phone, website, street address)."""

    serializer_class = SchoolContactProfileSerializer

    def get_permissions(self):
        if self.request.method == "GET":
            return [IsAuthenticatedTenantMember()]
        return [IsSchoolSetupAdmin()]

    def get(self, request):
        resolve_user_tenant_context(request, require_school=True)
        profile = get_school_contact_profile(request.school)
        return Response({"success": True, "contact": profile, "data": profile})

    def patch(self, request):
        membership = resolve_user_tenant_context(request, require_school=True)
        serializer = SchoolContactProfileSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        profile = update_school_contact_profile(
            school=request.school,
            actor_membership=membership,
            email=d.get("email"),
            phone=d.get("phone"),
            website=d.get("website"),
            address=d.get("address"),
        )
        return Response({"success": True, "contact": profile, "data": profile})


class EntityImportTemplateView(APIView):
    """Returns import column specification or downloadable sample CSV for students/employees/books."""

    permission_classes = [IsSchoolSetupAdmin]

    def get(self, request, entity: str):
        resolve_user_tenant_context(request, require_school=True)
        tpl = get_template_for_entity(entity)
        if not tpl:
            return Response(
                {
                    "success": False,
                    "code": "UNSUPPORTED_IMPORT_ENTITY",
                    "message": f"Unsupported entity '{entity}'. Use students, employees, or books.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )
        if str(request.query_params.get("export") or request.query_params.get("format") or "").lower() == "csv":
            csv_body = render_template_csv(entity)
            response = HttpResponse(csv_body, content_type="text/csv; charset=utf-8")
            response["Content-Disposition"] = f'attachment; filename="{tpl["entity"]}-import-template.csv"'
            return response
        return Response({"success": True, "template": tpl, "data": tpl})


class EntityImportView(APIView):
    """Accepts JSON rows or CSV upload with dry-run validation preview and atomic/per-row commit."""

    permission_classes = [IsSchoolSetupAdmin]
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def post(self, request, entity: str):
        membership = resolve_user_tenant_context(request, require_school=True)
        if not get_template_for_entity(entity):
            return Response(
                {
                    "success": False,
                    "code": "UNSUPPORTED_IMPORT_ENTITY",
                    "message": f"Unsupported entity '{entity}'. Use students, employees, or books.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        raw_dry_run = request.data.get("dry_run", True)
        if isinstance(raw_dry_run, str):
            dry_run = raw_dry_run.strip().lower() not in ("0", "false", "no")
        else:
            dry_run = bool(raw_dry_run)

        raw_update = request.data.get("update_existing", False)
        if isinstance(raw_update, str):
            update_existing = raw_update.strip().lower() in ("1", "true", "yes")
        else:
            update_existing = bool(raw_update)

        mode = str(request.data.get("mode", "atomic")).strip().lower()
        if mode not in ("atomic", "per_row"):
            mode = "atomic"

        uploaded_file = request.FILES.get("file")
        if uploaded_file is not None:
            rows = parse_csv_upload(uploaded_file)
        else:
            raw_rows = request.data.get("rows")
            if not isinstance(raw_rows, list):
                return Response(
                    {
                        "success": False,
                        "code": "ROWS_REQUIRED",
                        "message": "Provide either a CSV file upload ('file') or a JSON array ('rows').",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            rows = raw_rows

        if len(rows) > 500:
            return Response(
                {
                    "success": False,
                    "code": "IMPORT_BATCH_TOO_LARGE",
                    "message": "Maximum 500 rows allowed per import batch.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        payload, http_status = execute_entity_import(
            entity=entity,
            school=request.school,
            branch=getattr(request, "branch", None),
            actor_membership=membership,
            rows=rows,
            dry_run=dry_run,
            mode=mode,
            update_existing=update_existing,
        )
        return Response(payload, status=http_status)
