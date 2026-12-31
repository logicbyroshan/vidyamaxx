"""Attendance data scope for daily and historical registers."""

from django.db.models import Q
from django.utils import timezone

from common.permissions import effective_roles, request_has_role
from core.permissions.models import StaffResponsibilityAssignment, WorkDivision
from core.permissions.services import get_active_class_scope
from core.users.models import Membership, UserType
from modules.students.models import Student


ATTENDANCE_SCOPES = {
    "branch_ids": "branch_id",
    "grade_class_ids": "current_grade_class_id",
    "section_ids": "current_section_id",
    "student_ids": "id",
}


def attendance_students(request, action):
    membership = request.membership
    students = Student.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))
    if request_has_role(
        request,
        UserType.SCHOOL_ADMIN, UserType.PRINCIPAL,
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
    ):
        return students

    roles = effective_roles(request)
    if UserType.SCHOOL_EXECUTIVE in roles:
        exec_membership = membership
        if exec_membership.user_type != UserType.SCHOOL_EXECUTIVE:
            exec_membership = (
                Membership.objects.filter(
                    user_id=membership.user_id,
                    school_id=request.school.id,
                    user_type=UserType.SCHOOL_EXECUTIVE,
                    is_active=True,
                ).first()
                or membership
            )
        delegated = get_active_class_scope(request.school.id, exec_membership)
        if delegated is not None:
            grades = Q(current_grade_class_id__in=delegated["grade_class_ids"])
            sections = Q(current_section_id__in=delegated["section_ids"])
            students = students.filter(grades | sections)
        return students

    if UserType.TEACHER not in roles:
        if UserType.PARENT in roles or UserType.STUDENT in roles:
            return students.none()
        return students

    delegated = get_active_class_scope(request.school.id, membership)
    if delegated is not None:
        grades = Q(current_grade_class_id__in=delegated["grade_class_ids"])
        sections = Q(current_section_id__in=delegated["section_ids"])
        students = students.filter(grades | sections)

    now = timezone.now()
    grants = StaffResponsibilityAssignment.objects.filter(
        school=request.school, membership=membership, work_division=WorkDivision.ATTENDANCE,
        submodule_code="*", revoked_at__isnull=True, valid_from__lte=now,
    ).filter(Q(valid_until__isnull=True) | Q(valid_until__gt=now))
    scope = Q(pk__in=[])
    for grant in grants:
        # A subject-only assignment cannot authorize a whole-day attendance register.
        if grant.subject_ids or not ({action, "manage"} & set(grant.actions or [])):
            continue
        conditions = {}
        for attribute, field in ATTENDANCE_SCOPES.items():
            values = getattr(grant, attribute)
            if values:
                conditions[f"{field}__in"] = values
        if not conditions:
            return students
        scope |= Q(**conditions)
    return students.filter(scope)


def records_for_students(records, students):
    """Use student identity, including legacy rows that predate the student FK."""
    return records.filter(
        Q(student_id__in=students.values("id"))
        | Q(student__isnull=True, admission_number__in=students.values("admission_number"))
    )


def build_staff_absence_report(
    *,
    school,
    branch_id=None,
    start_date=None,
    end_date=None,
    department: str = "",
    status_filter: str = "",
    self_only_user=None,
    self_only_membership=None,
):
    """
    Aggregates per-staff absence totals and detailed leave records across
    `welfare.StaffLeave`, `attendance.LeaveApplication(applicant_type=STAFF)`,
    and `hr.StaffProfile`, strictly scoped by school, branch, and optional role scope.
    """
    from modules.hr.models import StaffProfile
    from modules.welfare.models import StaffLeave
    from .models import LeaveApplication

    today = timezone.localdate()
    dept_clean = department.strip()
    status_clean = status_filter.strip().lower()

    profiles_qs = StaffProfile.objects.for_school(school.id).for_branch(branch_id).only(
        "id",
        "user_id",
        "membership_id",
        "employee_code",
        "full_name",
        "department_name",
        "designation_title",
        "employment_status",
    )
    if self_only_user is not None:
        self_q = Q(user=self_only_user)
        if self_only_membership is not None:
            self_q |= Q(membership=self_only_membership)
        profiles_qs = profiles_qs.filter(self_q)

    all_profiles = list(profiles_qs)
    departments = sorted(
        {p.department_name for p in all_profiles if p.department_name}
    )

    if dept_clean:
        filtered_profiles = [
            p for p in all_profiles if p.department_name.casefold() == dept_clean.casefold()
        ]
    else:
        filtered_profiles = all_profiles

    by_user_id = {p.user_id: p for p in all_profiles if p.user_id}
    by_membership_id = {p.membership_id: p for p in all_profiles if p.membership_id}
    by_emp_code = {p.employee_code.casefold(): p for p in all_profiles if p.employee_code}
    own_emp_codes = [p.employee_code for p in all_profiles if p.employee_code]

    staff_leaves_qs = (
        StaffLeave.objects.for_school(school.id)
        .for_branch(branch_id)
        .select_related("employee__user")
    )
    if self_only_user is not None:
        emp_q = Q(employee__user=self_only_user)
        if self_only_membership is not None:
            emp_q |= Q(employee=self_only_membership)
        staff_leaves_qs = staff_leaves_qs.filter(emp_q)
    if start_date is not None:
        staff_leaves_qs = staff_leaves_qs.filter(end__gte=start_date)
    if end_date is not None:
        staff_leaves_qs = staff_leaves_qs.filter(start__lte=end_date)
    if status_clean:
        staff_leaves_qs = staff_leaves_qs.filter(status__iexact=status_clean)

    leave_apps_qs = (
        LeaveApplication.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(applicant_type=LeaveApplication.ApplicantType.STAFF)
    )
    if self_only_user is not None:
        if own_emp_codes:
            leave_apps_qs = leave_apps_qs.filter(applicant_code__in=own_emp_codes)
        else:
            leave_apps_qs = leave_apps_qs.none()
    if start_date is not None:
        leave_apps_qs = leave_apps_qs.filter(to_date__gte=start_date)
    if end_date is not None:
        leave_apps_qs = leave_apps_qs.filter(from_date__lte=end_date)
    if status_clean:
        leave_apps_qs = leave_apps_qs.filter(status__iexact=status_clean)

    def _effective_days(f_date, t_date) -> int:
        eff_start = max(f_date, start_date) if start_date else f_date
        eff_end = min(t_date, end_date) if end_date else t_date
        return max(0, (eff_end - eff_start).days + 1)

    buckets: dict[str, dict] = {}
    for p in filtered_profiles:
        buckets[f"staff:{p.id}"] = {
            "staff_id": str(p.id),
            "employee_code": p.employee_code,
            "staff_name": p.full_name,
            "department_name": p.department_name,
            "designation_title": p.designation_title,
            "employment_status": p.employment_status,
            "total_leave_days": 0,
            "approved_count": 0,
            "pending_count": 0,
            "rejected_count": 0,
            "leaves": [],
        }

    records: list[dict] = []

    def _ensure_bucket(key: str, *, profile=None, employee_code="", staff_name="", dept="", designation="", emp_status="Active"):
        if key not in buckets:
            buckets[key] = {
                "staff_id": str(profile.id) if profile else None,
                "employee_code": profile.employee_code if profile else employee_code,
                "staff_name": profile.full_name if profile else staff_name,
                "department_name": profile.department_name if profile else dept,
                "designation_title": profile.designation_title if profile else designation,
                "employment_status": profile.employment_status if profile else emp_status,
                "total_leave_days": 0,
                "approved_count": 0,
                "pending_count": 0,
                "rejected_count": 0,
                "leaves": [],
            }
        return buckets[key]

    for sl in staff_leaves_qs:
        profile = by_membership_id.get(sl.employee_id) or by_user_id.get(sl.employee.user_id)
        dept_val = profile.department_name if profile else "Staff"
        if dept_clean and dept_val.casefold() != dept_clean.casefold():
            continue
        days = _effective_days(sl.start, sl.end)
        norm_status = sl.status.lower()
        key = f"staff:{profile.id}" if profile else f"membership:{sl.employee_id}"
        bucket = _ensure_bucket(
            key,
            profile=profile,
            employee_code=profile.employee_code if profile else str(sl.employee_id)[:8].upper(),
            staff_name=profile.full_name if profile else sl.employee.user.full_name,
            dept=dept_val,
            designation=profile.designation_title if profile else sl.employee.user_type,
        )
        item = {
            "id": str(sl.id),
            "source": "staff_leave",
            "staff_id": bucket["staff_id"],
            "employee_code": bucket["employee_code"],
            "staff_name": bucket["staff_name"],
            "department_name": bucket["department_name"],
            "leave_type": "Staff Leave",
            "from_date": str(sl.start),
            "to_date": str(sl.end),
            "days_count": days,
            "status": norm_status,
            "reason": sl.reason,
            "remarks": sl.remarks,
        }
        records.append(item)
        bucket["leaves"].append(item)
        if norm_status == "approved":
            bucket["approved_count"] += 1
            bucket["total_leave_days"] += days
        elif norm_status == "pending":
            bucket["pending_count"] += 1
        elif norm_status == "rejected":
            bucket["rejected_count"] += 1

    for la in leave_apps_qs:
        profile = by_emp_code.get((la.applicant_code or "").casefold())
        dept_val = profile.department_name if profile else (la.class_or_dept or "Staff")
        if dept_clean and dept_val.casefold() != dept_clean.casefold():
            continue
        days = _effective_days(la.from_date, la.to_date)
        norm_status = la.status.lower()
        key = f"staff:{profile.id}" if profile else f"code:{la.applicant_code}"
        bucket = _ensure_bucket(
            key,
            profile=profile,
            employee_code=profile.employee_code if profile else la.applicant_code,
            staff_name=profile.full_name if profile else la.applicant_name,
            dept=dept_val,
            designation=profile.designation_title if profile else "Staff",
        )
        item = {
            "id": str(la.id),
            "source": "leave_application",
            "staff_id": bucket["staff_id"],
            "employee_code": bucket["employee_code"],
            "staff_name": bucket["staff_name"],
            "department_name": bucket["department_name"],
            "leave_type": la.leave_type,
            "from_date": str(la.from_date),
            "to_date": str(la.to_date),
            "days_count": days,
            "status": norm_status,
            "reason": la.reason,
            "remarks": la.decision_remarks,
        }
        records.append(item)
        bucket["leaves"].append(item)
        if norm_status == "approved":
            bucket["approved_count"] += 1
            bucket["total_leave_days"] += days
        elif norm_status == "pending":
            bucket["pending_count"] += 1
        elif norm_status == "rejected":
            bucket["rejected_count"] += 1

    staff_summary = list(buckets.values())
    if status_clean:
        staff_summary = [row for row in staff_summary if row["leaves"]]
    staff_summary.sort(key=lambda r: (-r["total_leave_days"], r["staff_name"].casefold()))
    records.sort(key=lambda r: r["from_date"], reverse=True)

    summary = {
        "total_staff": len(staff_summary),
        "staff_with_absences": sum(1 for s in staff_summary if s["approved_count"] > 0),
        "total_leave_days": sum(s["total_leave_days"] for s in staff_summary),
        "approved_count": sum(s["approved_count"] for s in staff_summary),
        "pending_count": sum(s["pending_count"] for s in staff_summary),
        "rejected_count": sum(s["rejected_count"] for s in staff_summary),
        "on_leave_today": sum(
            1
            for r in records
            if r["status"] == "approved" and r["from_date"] <= str(today) <= r["to_date"]
        ),
    }

    return {
        "summary": summary,
        "departments": departments,
        "staff_summary": staff_summary,
        "records": records,
    }
