"""
VidyaFloww Common Pagination

Standardized pagination classes and helpers for consistent, low-load API responses.
"""

import math
from rest_framework.pagination import PageNumberPagination, CursorPagination
from rest_framework.response import Response


class StandardResultsSetPagination(PageNumberPagination):
    """Default pagination for list endpoints."""
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100
    page_query_param = "page"


class LargeResultsSetPagination(PageNumberPagination):
    """Pagination for endpoints returning larger data sets (e.g., reports)."""
    page_size = 100
    page_size_query_param = "page_size"
    max_page_size = 500


class CursorResultsSetPagination(CursorPagination):
    """Cursor-based pagination for real-time feed endpoints (e.g., activity log)."""
    page_size = 20
    ordering = "-created_at"


def paginate_api_queryset(
    request,
    queryset,
    serializer_class,
    *,
    default_page_size: int = 20,
    max_page_size: int = 100,
    fallback_limit: int | None = 200,
    serializer_context: dict | None = None,
    post_process=None,
):
    """
    Applies real SQL LIMIT/OFFSET pagination when `page` or `page_size` is requested.
    Keeps existing list callers compatible by returning both `data` and `results` keys
    and capping unpaginated fallback fetches via `fallback_limit`.
    """
    params = request.query_params
    wants_pagination = "page" in params or "page_size" in params

    if wants_pagination:
        try:
            page = max(1, int(params.get("page", 1)))
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = int(params.get("page_size", default_page_size))
        except (TypeError, ValueError):
            page_size = default_page_size
        page_size = max(1, min(page_size, max_page_size))

        total_count = queryset.count()
        total_pages = max(1, math.ceil(total_count / page_size)) if total_count > 0 else 1
        if page > total_pages:
            page = total_pages
        offset = (page - 1) * page_size
        sliced = queryset[offset : offset + page_size]
        payload = serializer_class(sliced, many=True, context=serializer_context or {}).data
        if post_process is not None:
            payload = post_process(payload)

        return Response(
            {
                "success": True,
                "count": total_count,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
                "next": page + 1 if page < total_pages else None,
                "previous": page - 1 if page > 1 else None,
                "data": payload,
                "results": payload,
            }
        )

    sliced = queryset[:fallback_limit] if fallback_limit is not None else queryset
    payload = serializer_class(sliced, many=True, context=serializer_context or {}).data
    if post_process is not None:
        payload = post_process(payload)
    total_count = queryset.count() if fallback_limit is not None else len(payload)
    return Response(
        {
            "success": True,
            "count": total_count,
            "data": payload,
            "results": payload,
        }
    )
