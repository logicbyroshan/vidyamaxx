"""
Shared teacher scoping helpers for Examinations (marks entry, date-sheet, analytics).
"""

from django.db.models import Q

from common.permissions import effective_roles, request_has_role
from core.users.models import UserType
from modules.academics.models import ClassSubjectMapping
from modules.hr.models import StaffProfile
from modules.timetable.models import TimetableEntry


def normalize_class_label(raw: str | None) -> str:
    cleaned = (raw or "").strip()
    if not cleaned:
        return ""
    if cleaned.lower().startswith("class "):
        cleaned = cleaned[6:].strip()
    return cleaned


def is_teacher_only(request) -> bool:
    return UserType.TEACHER in effective_roles(request) and not request_has_role(
        request,
        UserType.SCHOOL_ADMIN,
        UserType.SCHOOL_EXECUTIVE,
        UserType.PRINCIPAL,
        UserType.PLATFORM_ADMIN,
        UserType.PLATFORM_EXECUTIVE,
    )


def get_teacher_staff_profile(school, membership, user):
    qs = StaffProfile.objects.for_school(school.id)
    profile = None
    if membership is not None:
        profile = qs.filter(membership=membership).first()
    if profile is None and user is not None:
        profile = qs.filter(user=user).first()
    if profile is None and user is not None and getattr(user, "email", ""):
        profile = qs.filter(email__iexact=user.email.strip()).first()
    return profile


def _make_subject_code(name: str) -> str:
    clean = "".join(ch for ch in (name or "") if ch.isalnum())[:6].upper()
    return f"SUB-{clean or 'GEN'}"


def get_teacher_subject_scope(school, branch_id, membership, user) -> dict:
    """
    Returns the classes and subjects assigned to this Teacher via TimetableEntry and
    ClassSubjectMapping, plus any sections where they are the class teacher.
    """
    profile = get_teacher_staff_profile(school, membership, user)
    subjects_by_class: dict[str, list[dict]] = {}
    seen_pairs: set[tuple[str, str]] = set()
    allowed_code_pairs: set[tuple[str, str]] = set()
    display_class_map: dict[str, str] = {}
    class_teacher_classes: set[str] = set()

    def register(raw_cls: str, raw_subj: str, raw_code: str = ""):
        cls = normalize_class_label(raw_cls)
        subj = (raw_subj or "").strip()
        if not cls or not subj:
            return
        cls_key = cls.casefold()
        subj_key = subj.casefold()
        code = (raw_code or "").strip() or _make_subject_code(subj)
        display_class_map.setdefault(cls_key, cls)
        if (cls_key, subj_key) not in seen_pairs:
            seen_pairs.add((cls_key, subj_key))
            subjects_by_class.setdefault(cls_key, []).append(
                {"subject_name": subj, "subject_code": code}
            )
        allowed_code_pairs.add((cls_key, code.casefold()))

    if profile is not None:
        tt_qs = TimetableEntry.objects.for_school(school.id).for_branch(branch_id).filter(staff=profile)
        for cls_lbl, subj_name, subj_code in tt_qs.values_list(
            "class_section_label", "subject_name", "subject_code"
        ):
            register(cls_lbl, subj_name, subj_code)

        if (profile.full_name or "").strip():
            csm_qs = (
                ClassSubjectMapping.objects.for_school(school.id)
                .filter(teacher_in_charge__iexact=profile.full_name.strip())
                .select_related("grade_class", "subject")
            )
            for row in csm_qs:
                if row.grade_class is None or row.subject is None:
                    continue
                register(
                    row.grade_class.name,
                    row.subject.name,
                    getattr(row.subject, "code", "") or "",
                )

        from modules.academics.models import Section

        for sec in (
            Section.objects.for_school(school.id)
            .filter(class_teacher_id=profile.id)
            .select_related("grade_class")
        ):
            if sec.grade_class_id and sec.grade_class:
                c_norm = normalize_class_label(f"{sec.grade_class.name}-{sec.name}")
                if c_norm:
                    class_teacher_classes.add(c_norm.casefold())

    # Fallback by teacher_name on TimetableEntry if staff FK wasn't populated
    if not seen_pairs and user is not None:
        full_name = (getattr(user, "full_name", "") or "").strip()
        if full_name:
            tt_qs = (
                TimetableEntry.objects.for_school(school.id)
                .for_branch(branch_id)
                .filter(teacher_name__iexact=full_name)
            )
            for cls_lbl, subj_name, subj_code in tt_qs.values_list(
                "class_section_label", "subject_name", "subject_code"
            ):
                register(cls_lbl, subj_name, subj_code)

    sorted_cls_keys = sorted(display_class_map.keys())
    classes = [display_class_map[k] for k in sorted_cls_keys]
    out_subjects_by_class = {
        display_class_map[k]: sorted(v, key=lambda x: x["subject_name"].casefold())
        for k, v in subjects_by_class.items()
    }
    return {
        "profile": profile,
        "classes": classes,
        "display_class_map": display_class_map,
        "subjects_by_class": out_subjects_by_class,
        "allowed_pairs": seen_pairs,
        "allowed_code_pairs": allowed_code_pairs,
        "class_teacher_classes": class_teacher_classes,
    }


def teacher_can_edit_mark(scope: dict, class_label: str, subject_name: str, subject_code: str = "") -> bool:
    cls_key = normalize_class_label(class_label).casefold()
    subj_key = (subject_name or "").strip().casefold()
    code_key = (subject_code or "").strip().casefold()
    if cls_key and subj_key and (cls_key, subj_key) in scope["allowed_pairs"]:
        return True
    if cls_key and code_key and (cls_key, code_key) in scope["allowed_code_pairs"]:
        return True
    return False


def _class_variants_q(field_name: str, cls_label: str) -> Q:
    norm = normalize_class_label(cls_label)
    if not norm:
        return Q(pk__in=[])
    return Q(**{f"{field_name}__iexact": norm}) | Q(**{f"{field_name}__iexact": f"Class {norm}"})


def filter_marks_for_teacher(qs, scope: dict, include_class_teacher: bool = False):
    q = Q()
    for cls_key, subj_key in scope["allowed_pairs"]:
        q |= _class_variants_q("class_section_label", cls_key) & Q(subject_name__iexact=subj_key)
    for cls_key, code_key in scope["allowed_code_pairs"]:
        q |= _class_variants_q("class_section_label", cls_key) & Q(subject_code__iexact=code_key)
    if include_class_teacher:
        for cls_key in scope["class_teacher_classes"]:
            q |= _class_variants_q("class_section_label", cls_key)
    if not q:
        return qs.none()
    return qs.filter(q)


def filter_date_sheet_for_teacher(qs, scope: dict):
    q = Q()
    for cls_key, subj_key in scope["allowed_pairs"]:
        # Match either exact class-section or whole-class grade label (e.g. "10" matching "10-A")
        cls_base = cls_key.split("-", 1)[0].strip()
        cls_q = _class_variants_q("class_section_label", cls_key)
        if cls_base and cls_base != cls_key:
            cls_q |= _class_variants_q("class_section_label", cls_base)
        cls_q |= Q(class_section_label__iexact="All")
        q |= cls_q & Q(subject_name__iexact=subj_key)
    if not q:
        return qs.none()
    return qs.filter(q)
