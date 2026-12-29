from collections import defaultdict
import re

from django.db.models import Q
from django.utils import timezone

from modules.examinations.models import ExamGradingScale
from modules.hostel.models import HostelStay
from modules.library.models import BookLoan, LibraryBookSummary
from modules.lms.models import LearningResource
from modules.students.models import Student
from modules.transport.models import TransportPass


def _class_grade_key(label: str | None) -> str:
    raw = (label or "").strip().lower()
    raw = re.sub(r"^class\s+", "", raw)
    # Collapse "10-a" / "10 a" / "10" -> "10" for matching class-level study resources.
    m = re.match(r"^(\d+|[a-z]+)", raw)
    return m.group(1) if m else raw


def _days_until_birthday(dob, today) -> int:
    try:
        candidate = dob.replace(year=today.year)
    except ValueError:
        # Handle Feb 29 on non-leap years.
        candidate = dob.replace(year=today.year, month=2, day=28)
    if candidate < today:
        try:
            candidate = dob.replace(year=today.year + 1)
        except ValueError:
            candidate = dob.replace(year=today.year + 1, month=2, day=28)
    return (candidate - today).days


def family_campus_records(school, students):
    """Use the already authorized students, without exposing other riders or residents."""
    scope = {"school": school, "student_id__in": [s.pk for s in students]}
    loans = defaultdict(list)
    for loan in BookLoan.objects.filter(
        **scope, returned_at=None, book__school=school
    ).select_related("book").order_by("due_date"):
        loans[loan.student_id].append({"title": loan.book.title, "due_date": loan.due_date})
    routes = {
        item.student_id: {"route": item.route.route_name, "stop": item.stop}
        for item in TransportPass.objects.filter(**scope, route__school=school).select_related("route")
    }
    stays = {
        item.student_id: {"block": item.bed.block, "room": item.bed.room}
        for item in HostelStay.objects.filter(**scope, bed__school=school, released_at=None).select_related("bed")
    }
    return {
        s.pk: {"library_loans": loans[s.pk], "transport": routes.get(s.pk), "hostel": stays.get(s.pk)}
        for s in students
    }


def family_portal_extras(school, branch_id, students, modules):
    """
    Privacy-safe school extras for students/parents:
    - library_catalog: searchable school catalog summary
    - e_content: class-matched LearningResource items (no binary bytes)
    - class_birthdays: classmates with birthdays today or within 30 days (no birth year or contact data)
    """
    catalog = []
    if "library" in modules:
        books_qs = LibraryBookSummary.objects.for_school(school.id).for_branch(branch_id).order_by("title")[:100]
        catalog = [
            {
                "id": str(b.id),
                "isbn_or_code": b.isbn_or_code,
                "title": b.title,
                "author": b.author,
                "category": b.category,
                "total_copies": b.total_copies,
                "available_copies": b.available_copies,
            }
            for b in books_qs
        ]

    e_content = []
    class_keys = {_class_grade_key(s.class_section_label) for s in students if s.class_section_label}
    if ("teaching" in modules or "academics" in modules) and class_keys:
        res_qs = LearningResource.objects.for_school(school.id).for_branch(branch_id).order_by("-created_at")[:120]
        for r in res_qs:
            if _class_grade_key(r.class_label) in class_keys:
                e_content.append(
                    {
                        "id": str(r.id),
                        "title": r.title,
                        "subject": r.subject_name,
                        "class_label": r.class_label,
                        "resource_type": r.resource_type,
                        "file_url": r.file_url,
                        "uploaded_by": r.uploaded_by_name,
                        "note_body": r.note_body,
                        "pdf_name": r.pdf_name,
                        "has_pdf": bool(r.pdf_name),
                        "created_at": r.created_at.isoformat(),
                    }
                )
            if len(e_content) >= 50:
                break

    class_birthdays = []
    class_labels = [s.class_section_label for s in students if s.class_section_label]
    if class_labels:
        cls_q = Q()
        for lbl in set(class_labels):
            cls_q |= Q(class_section_label__iexact=lbl.strip())
        today = timezone.localdate()
        peers = (
            Student.objects.for_school(school.id)
            .for_branch(branch_id)
            .filter(cls_q, date_of_birth__isnull=False)
            .only("id", "full_name", "class_section_label", "date_of_birth", "avatar_url")[:200]
        )
        items = []
        for peer in peers:
            days = _days_until_birthday(peer.date_of_birth, today)
            if 0 <= days <= 30:
                items.append(
                    {
                        "full_name": peer.full_name,
                        "class_section": peer.class_section_label,
                        "month_day": peer.date_of_birth.strftime("%d %b"),
                        "days_away": days,
                        "is_today": days == 0,
                        "avatar_url": peer.avatar_url or "",
                    }
                )
        items.sort(key=lambda x: (x["days_away"], x["full_name"]))
        class_birthdays = items[:25]

    grading_row = ExamGradingScale.objects.filter(school=school).first() if "examinations" in modules else None
    grading_scale = grading_row.bands_json if (grading_row and isinstance(grading_row.bands_json, list)) else []

    return {
        "library_catalog": catalog,
        "e_content": e_content,
        "class_birthdays": class_birthdays,
        "grading_scale": grading_scale,
    }
