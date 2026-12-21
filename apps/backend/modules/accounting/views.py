"""
Accounting API Views — Thin HTTP Layer for Chart of Accounts, Journal, Ledger & Trial Balance
"""

from datetime import date
import uuid
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import selectors, services
from .models import JournalEntry
from .permissions import IsSchoolAdminOnly
from .serializers import (
    ChartOfAccountCreateSerializer,
    ChartOfAccountOutputSerializer,
    JournalEntryCreateSerializer,
    JournalEntryOutputSerializer,
    JournalEntryReverseSerializer,
)


def _parse_iso_date(raw: str | None, field_name: str) -> date | None:
    if not raw:
        return None
    try:
        return date.fromisoformat(raw.strip())
    except ValueError as exc:
        raise services.AccountingValidationError(
            f"Invalid ISO date for '{field_name}'. Expected YYYY-MM-DD."
        ) from exc


class AccountingBaseView(APIView):
    permission_classes = [IsSchoolAdminOnly]


class ChartOfAccountListCreateView(AccountingBaseView):
    serializer_class = ChartOfAccountCreateSerializer

    def get(self, request):
        accounts = selectors.list_accounts(request)
        payload = ChartOfAccountOutputSerializer(accounts, many=True).data
        return Response({"results": payload})

    def post(self, request):
        serializer = ChartOfAccountCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            account = services.create_account(request, serializer.validated_data)
        except services.AccountingConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        return Response(
            ChartOfAccountOutputSerializer(account).data,
            status=status.HTTP_201_CREATED,
        )


class JournalEntryListCreateView(AccountingBaseView):
    serializer_class = JournalEntryCreateSerializer

    def get(self, request):
        try:
            date_from = _parse_iso_date(request.query_params.get("date_from"), "date_from")
            date_to = _parse_iso_date(request.query_params.get("date_to"), "date_to")
            if date_from and date_to and date_from > date_to:
                raise services.AccountingValidationError(
                    "'date_from' cannot be after 'date_to'."
                )
        except services.AccountingValidationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        status_filter = request.query_params.get("status")
        if status_filter and status_filter not in JournalEntry.Status.values:
            return Response(
                {"detail": "Invalid status filter."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        entries = selectors.list_entries(
            request,
            status_filter=status_filter,
            date_from=date_from,
            date_to=date_to,
        )
        return Response({"results": JournalEntryOutputSerializer(entries, many=True).data})

    def post(self, request):
        serializer = JournalEntryCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            entry = services.post_journal_entry(request, serializer.validated_data)
        except services.AccountingValidationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except services.AccountingConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)
        return Response(
            JournalEntryOutputSerializer(entry).data,
            status=status.HTTP_201_CREATED,
        )


class JournalEntryDetailView(AccountingBaseView):
    def get(self, request, pk):
        entry = selectors.get_entry_detail(request, pk)
        return Response(JournalEntryOutputSerializer(entry).data)


class JournalEntryReverseView(AccountingBaseView):
    serializer_class = JournalEntryReverseSerializer

    def post(self, request, pk):
        serializer = JournalEntryReverseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            original, reversal = services.reverse_journal_entry(
                request,
                pk,
                reason=serializer.validated_data["reason"],
                reversal_date=serializer.validated_data.get("reversal_date"),
            )
        except services.AccountingValidationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except services.AccountingConflictError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(
            {
                "original_entry": JournalEntryOutputSerializer(original).data,
                "reversal_entry": JournalEntryOutputSerializer(reversal).data,
            },
            status=status.HTTP_201_CREATED,
        )


class AccountLedgerView(AccountingBaseView):
    def get(self, request, account_id=None):
        raw_account_id = account_id or request.query_params.get("account_id")
        if not raw_account_id:
            return Response(
                {"detail": "Query parameter 'account_id' is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            parsed_account_id = (
                raw_account_id
                if isinstance(raw_account_id, uuid.UUID)
                else uuid.UUID(str(raw_account_id).strip())
            )
            date_from = _parse_iso_date(request.query_params.get("date_from"), "date_from")
            date_to = _parse_iso_date(request.query_params.get("date_to"), "date_to")
            if date_from and date_to and date_from > date_to:
                raise services.AccountingValidationError(
                    "'date_from' cannot be after 'date_to'."
                )
        except ValueError:
            return Response(
                {"detail": "Invalid UUID for 'account_id'."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        except services.AccountingValidationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        ledger = selectors.get_account_ledger(
            request,
            account_id=parsed_account_id,
            date_from=date_from,
            date_to=date_to,
        )
        return Response(ledger)


class TrialBalanceView(AccountingBaseView):
    def get(self, request):
        try:
            as_of = _parse_iso_date(request.query_params.get("as_of"), "as_of")
            date_from = _parse_iso_date(request.query_params.get("date_from"), "date_from")
            date_to = _parse_iso_date(request.query_params.get("date_to"), "date_to")
            if date_from and date_to and date_from > date_to:
                raise services.AccountingValidationError(
                    "'date_from' cannot be after 'date_to'."
                )
        except services.AccountingValidationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        report = selectors.get_trial_balance(
            request,
            as_of=as_of,
            date_from=date_from,
            date_to=date_to,
        )
        return Response(report)
