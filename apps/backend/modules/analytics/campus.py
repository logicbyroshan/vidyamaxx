from collections import defaultdict

from modules.hostel.models import HostelStay
from modules.library.models import BookLoan
from modules.transport.models import TransportPass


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
