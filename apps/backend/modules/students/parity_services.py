"""
Services & Selectors for Students & Admissions parity features:
- Type Master & Reference-Value Masters (duplicate prevention + slugified code)
- Bulk Student Update (preview & commit with row-level validation)
- Canonical Roll Number Generation (reusable by Academics / Exams)
- Student Gate-Pass Issue / Exit / Return / Cancel
- Suspension Letter Preset & Disciplinary Issuance (reusing modules.certificates)
- Dedicated Reports: Sibling, Transfer, House, Gate-Pass History (+ CSV builder)
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import re
from collections import defaultdict
from datetime import date

from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import status

from common.exceptions import ConflictError, VidyaFlowError
from modules.academics.models import AcademicSession, GradeClass, House, Section
from modules.certificates.models import CertificateTemplate, IssuedCertificate
from platform_services.audit.services import record_audit_event

from .models import (
    Student,
    StudentEnrollment,
    StudentGatePass,
    StudentGuardianLink,
    StudentLifecycleEvent,
    StudentReferenceValue,
    StudentSuspensionRecord,
    StudentTypeMaster,
)


def _slug_code(raw: str, prefix: str = "VAL") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "_", (raw or "").strip()).strip("_").upper()
    if not cleaned:
        cleaned = f"{prefix}_{int(timezone.now().timestamp())}"
    return cleaned[:40]


def _actor_name(actor_membership) -> str:
    if not actor_membership:
        return "System"
    user = getattr(actor_membership, "user", None)
    return (getattr(user, "full_name", "") or getattr(user, "email", "") or "Staff").strip()[:150]


def _csv_response_rows(headers: list[str], rows: list[list]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for row in rows:
        writer.writerow(["" if v is None else str(v) for v in row])
    return buf.getvalue()


# ---------------------------------------------------------------------------
# 1. Masters: Type Master & Reference-Value Masters
# ---------------------------------------------------------------------------


@transaction.atomic
def save_student_type_master(
    *,
    school,
    branch,
    actor_membership,
    data: dict,
    instance: StudentTypeMaster | None = None,
) -> StudentTypeMaster:
    name = (data.get("name") if "name" in data else (instance.name if instance else "")).strip()
    if not name:
        raise VidyaFlowError(
            message="Student type name is required.",
            code="VALIDATION_ERROR",
            errors={"name": ["This field is required."]},
        )

    raw_code = data.get("code") if "code" in data else (instance.code if instance else "")
    code = _slug_code(raw_code or name, prefix="TYPE")

    qs_name = StudentTypeMaster.objects.for_school(school.id).filter(name__iexact=name)
    qs_code = StudentTypeMaster.objects.for_school(school.id).filter(code__iexact=code)
    if instance is not None:
        qs_name = qs_name.exclude(id=instance.id)
        qs_code = qs_code.exclude(id=instance.id)

    if qs_name.exists():
        raise ConflictError(
            message=f"Student type '{name}' already exists in this school.",
            code="DUPLICATE_STUDENT_TYPE",
            errors={"name": ["A student type with this name already exists."]},
        )
    if qs_code.exists():
        raise ConflictError(
            message=f"Student type code '{code}' already exists in this school.",
            code="DUPLICATE_STUDENT_TYPE_CODE",
            errors={"code": ["A student type with this code already exists."]},
        )

    actor_id = actor_membership.user_id if actor_membership else None
    try:
        if instance is None:
            obj = StudentTypeMaster.objects.create(
                school=school,
                branch=branch,
                created_by_id=actor_id,
                code=code,
                name=name,
                description=(data.get("description") or "").strip(),
                sort_order=int(data.get("sort_order", 0) or 0),
                is_active=bool(data.get("is_active", True)),
            )
            action = "STUDENT_TYPE_CREATED"
        else:
            instance.code = code
            instance.name = name
            if "description" in data:
                instance.description = (data.get("description") or "").strip()
            if "sort_order" in data:
                instance.sort_order = int(data.get("sort_order", 0) or 0)
            if "is_active" in data:
                instance.is_active = bool(data.get("is_active", True))
            instance.updated_by_id = actor_id
            instance.save()
            obj = instance
            action = "STUDENT_TYPE_UPDATED"
    except IntegrityError as exc:
        raise ConflictError(
            message=f"Student type code '{code}' already exists in this school.",
            code="DUPLICATE_STUDENT_TYPE_CODE",
        ) from exc

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_id,
        actor_name=_actor_name(actor_membership),
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action=action,
        target_type="StudentTypeMaster",
        target_id=str(obj.id),
        metadata={"code": obj.code, "name": obj.name, "is_active": obj.is_active},
    )
    return obj


@transaction.atomic
def save_student_reference_value(
    *,
    school,
    branch,
    actor_membership,
    data: dict,
    instance: StudentReferenceValue | None = None,
) -> StudentReferenceValue:
    category = (data.get("category") if "category" in data else (instance.category if instance else "")).strip()
    if category not in StudentReferenceValue.Category.values:
        raise VidyaFlowError(
            message="Invalid reference category.",
            code="VALIDATION_ERROR",
            errors={"category": [f"Must be one of: {', '.join(StudentReferenceValue.Category.values)}."]},
        )

    label = (data.get("label") if "label" in data else (instance.label if instance else "")).strip()
    if not label:
        raise VidyaFlowError(
            message="Reference value label is required.",
            code="VALIDATION_ERROR",
            errors={"label": ["This field is required."]},
        )

    raw_code = data.get("code") if "code" in data else (instance.code if instance else "")
    code = _slug_code(raw_code or label, prefix=category[:4].upper())

    qs_label = StudentReferenceValue.objects.for_school(school.id).filter(
        category=category, label__iexact=label
    )
    qs_code = StudentReferenceValue.objects.for_school(school.id).filter(
        category=category, code__iexact=code
    )
    if instance is not None:
        qs_label = qs_label.exclude(id=instance.id)
        qs_code = qs_code.exclude(id=instance.id)

    if qs_label.exists():
        raise ConflictError(
            message=f"'{label}' already exists in {category}.",
            code="DUPLICATE_REFERENCE_VALUE",
            errors={"label": ["Duplicate value in this category."]},
        )
    if qs_code.exists():
        raise ConflictError(
            message=f"Code '{code}' already exists in {category}.",
            code="DUPLICATE_REFERENCE_CODE",
            errors={"code": ["Duplicate code in this category."]},
        )

    actor_id = actor_membership.user_id if actor_membership else None
    try:
        if instance is None:
            obj = StudentReferenceValue.objects.create(
                school=school,
                branch=branch,
                created_by_id=actor_id,
                category=category,
                code=code,
                label=label,
                description=(data.get("description") or "").strip(),
                sort_order=int(data.get("sort_order", 0) or 0),
                is_active=bool(data.get("is_active", True)),
            )
            action = "STUDENT_REF_VALUE_CREATED"
        else:
            instance.category = category
            instance.code = code
            instance.label = label
            if "description" in data:
                instance.description = (data.get("description") or "").strip()
            if "sort_order" in data:
                instance.sort_order = int(data.get("sort_order", 0) or 0)
            if "is_active" in data:
                instance.is_active = bool(data.get("is_active", True))
            instance.updated_by_id = actor_id
            instance.save()
            obj = instance
            action = "STUDENT_REF_VALUE_UPDATED"
    except IntegrityError as exc:
        raise ConflictError(
            message=f"Code '{code}' already exists in {category}.",
            code="DUPLICATE_REFERENCE_CODE",
        ) from exc

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_id,
        actor_name=_actor_name(actor_membership),
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action=action,
        target_type="StudentReferenceValue",
        target_id=str(obj.id),
        metadata={"category": obj.category, "code": obj.code, "label": obj.label, "is_active": obj.is_active},
    )
    return obj


# ---------------------------------------------------------------------------
# 2. Bulk Student Update (preview & commit with row-level validation)
# ---------------------------------------------------------------------------

BULK_UPDATABLE_TEXT_FIELDS = (
    "house_name",
    "religion",
    "subcategory",
    "category_quota",
    "guardian_qualification",
    "guardian_occupation",
    "transport_route_label",
    "bus_stop_label",
)


@transaction.atomic
def bulk_update_students(
    *,
    school,
    scoped_students_qs,
    actor_membership,
    rows_payload: list[dict],
    dry_run: bool = True,
    reason: str = "",
) -> dict:
    """
    Validates and optionally applies bulk profile updates across scoped students.
    Returns row-level validation errors and before/after diffs.
    """
    student_ids = list(dict.fromkeys(str(r["student_id"]) for r in rows_payload))
    students_map = {
        str(s.id): s
        for s in scoped_students_qs.select_related("student_type").filter(id__in=student_ids)
    }

    requested_type_ids = {
        str(r["student_type_id"])
        for r in rows_payload
        if "student_type_id" in r and r["student_type_id"] is not None
    }
    types_map = {
        str(t.id): t
        for t in StudentTypeMaster.objects.for_school(school.id).filter(id__in=requested_type_ids)
    }

    actor_id = actor_membership.user_id if actor_membership else None
    results = []
    error_count = 0
    changed_count = 0

    for idx, row in enumerate(rows_payload):
        sid = str(row["student_id"])
        student = students_map.get(sid)
        if not student:
            error_count += 1
            results.append(
                {
                    "row_index": idx,
                    "student_id": sid,
                    "admission_number": "",
                    "full_name": "",
                    "valid": False,
                    "errors": ["Student not found or outside your school/branch/class scope."],
                    "changes": {},
                }
            )
            continue

        row_errors: list[str] = []
        changes: dict[str, dict] = {}
        pending_updates: dict = {}

        if "student_type_id" in row:
            st_id = row["student_type_id"]
            if st_id is None:
                if student.student_type_id is not None:
                    changes["student_type"] = {"before": student.student_type.name if student.student_type else "", "after": ""}
                    pending_updates["student_type"] = None
            else:
                type_obj = types_map.get(str(st_id))
                if not type_obj:
                    row_errors.append("Selected student type does not exist in this school.")
                elif not type_obj.is_active and student.student_type_id != type_obj.id:
                    row_errors.append(f"Student type '{type_obj.name}' is inactive.")
                elif student.student_type_id != type_obj.id:
                    changes["student_type"] = {
                        "before": student.student_type.name if student.student_type else "",
                        "after": type_obj.name,
                    }
                    pending_updates["student_type"] = type_obj

        if "status" in row:
            next_status = row["status"]
            if next_status == Student.Status.GRADUATED and student.status != Student.Status.GRADUATED:
                row_errors.append("Cannot bulk-set status to 'graduated'. Use the alumni graduation workflow.")
            elif next_status != student.status:
                changes["status"] = {"before": student.status, "after": next_status}
                pending_updates["status"] = next_status

        if "transport_opted" in row:
            next_opted = bool(row["transport_opted"])
            if next_opted != student.transport_opted:
                changes["transport_opted"] = {"before": student.transport_opted, "after": next_opted}
                pending_updates["transport_opted"] = next_opted

        for field_name in BULK_UPDATABLE_TEXT_FIELDS:
            if field_name in row:
                new_val = (row[field_name] or "").strip()
                old_val = getattr(student, field_name, "") or ""
                if new_val != old_val:
                    changes[field_name] = {"before": old_val, "after": new_val}
                    pending_updates[field_name] = new_val

        if row_errors:
            error_count += 1
        elif changes:
            changed_count += 1
            if not dry_run:
                update_cols = ["updated_by_id", "updated_at"]
                student.updated_by_id = actor_id
                for k, v in pending_updates.items():
                    setattr(student, k, v)
                    update_cols.append(k)
                student.save(update_fields=update_cols)

                changed_summary = ", ".join(f"{k}: {v['before']} -> {v['after']}" for k, v in changes.items())
                StudentLifecycleEvent.objects.create(
                    school=student.school,
                    branch=student.branch,
                    created_by_id=actor_id,
                    student=student,
                    event_type=StudentLifecycleEvent.EventType.REMARK,
                    from_class_label=student.class_section_label,
                    to_class_label=student.class_section_label,
                    reason=(reason.strip() + " | " if reason.strip() else "") + f"Bulk update: {changed_summary[:400]}",
                )

        results.append(
            {
                "row_index": idx,
                "student_id": sid,
                "admission_number": student.admission_number,
                "full_name": student.full_name,
                "class_section_label": student.class_section_label,
                "valid": len(row_errors) == 0,
                "errors": row_errors,
                "changes": changes,
            }
        )

    updated_count = 0 if dry_run else changed_count
    if not dry_run and updated_count > 0:
        record_audit_event(
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=actor_id,
            actor_name=_actor_name(actor_membership),
            actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
            category="Students",
            action="STUDENTS_BULK_UPDATED",
            target_type="School",
            target_id=str(school.id),
            metadata={
                "total_rows": len(rows_payload),
                "updated_count": updated_count,
                "error_count": error_count,
                "reason": reason.strip(),
            },
        )

    return {
        "dry_run": dry_run,
        "total_rows": len(rows_payload),
        "changed_count": changed_count,
        "updated_count": updated_count,
        "error_count": error_count,
        "rows": results,
    }


# ---------------------------------------------------------------------------
# 3. Canonical Roll Number Generation (/api/v1/students/roll-numbers/generate/)
# ---------------------------------------------------------------------------


def _natural_roll_sort_key(roll_str: str):
    cleaned = (roll_str or "").strip()
    if not cleaned:
        return (1, 0, "")
    match = re.search(r"(\d+)$", cleaned)
    if match:
        return (0, int(match.group(1)), cleaned.lower())
    return (0, 9999999, cleaned.lower())


@transaction.atomic
def generate_roll_numbers(
    *,
    school,
    branch,
    scoped_students_qs,
    actor_membership,
    academic_session: AcademicSession | None = None,
    grade_class: GradeClass | None = None,
    section: Section | None = None,
    sort_by: str = "name",
    prefix: str = "",
    start: int = 1,
    padding: int = 2,
    per_section: bool = True,
    dry_run: bool = False,
    include_inactive: bool = False,
    assignments: list[dict] | None = None,
) -> dict:
    """
    Canonical roll number generator usable by both Students and Academics/Exams.
    Supports alphabetical/admission_number/existing/manual modes, duplicate detection,
    dry-run preview, and atomic persisted commit across Student & StudentEnrollment.
    """
    qs = scoped_students_qs.select_related("current_grade_class", "current_section")
    if section is not None:
        qs = qs.filter(current_section=section)
    elif grade_class is not None:
        qs = qs.filter(current_grade_class=grade_class)

    if academic_session is not None:
        qs = qs.filter(
            Q(current_academic_session=academic_session)
            | Q(enrollments__academic_session=academic_session)
        ).distinct()

    if not include_inactive:
        qs = qs.filter(status=Student.Status.ACTIVE)

    students = list(qs)
    manual_map: dict[str, str] = {}
    if sort_by == "manual" and assignments:
        for row in assignments:
            manual_map[str(row["student_id"])] = str(row.get("roll_number") or "").strip()[:20]

    def _sort_key(s: Student):
        if sort_by == "admission_number":
            return (s.admission_number.lower(), s.full_name.lower())
        if sort_by in ("existing", "manual"):
            return (_natural_roll_sort_key(s.current_roll_number), s.full_name.lower(), s.admission_number.lower())
        return (s.full_name.lower(), s.admission_number.lower())

    groups: dict[str, list[Student]] = defaultdict(list)
    if per_section and section is None:
        for s in students:
            sec_key = s.current_section.name if s.current_section else (s.class_section_label or "Unassigned")
            groups[sec_key].append(s)
    else:
        groups["ALL"] = students

    actor_id = actor_membership.user_id if actor_membership else None
    prefix_clean = (prefix or "").strip()[:12]
    items: list[dict] = []
    planned_updates: list[tuple[Student, str, bool]] = []
    seen_rolls_by_group: dict[str, dict[str, list[str]]] = defaultdict(lambda: defaultdict(list))

    for group_key in sorted(groups.keys()):
        group_students = sorted(groups[group_key], key=_sort_key)
        seq = int(start)
        for student in group_students:
            prev_roll = student.current_roll_number or ""
            if sort_by == "manual":
                new_roll = manual_map.get(str(student.id), prev_roll)
            else:
                num_part = str(seq).zfill(int(padding)) if int(padding) > 0 else str(seq)
                new_roll = f"{prefix_clean}{num_part}"[:20]
                seq += 1

            changed = new_roll != prev_roll
            if new_roll:
                seen_rolls_by_group[group_key][new_roll.lower()].append(student.full_name)

            planned_updates.append((student, new_roll, changed))
            items.append(
                {
                    "student_id": str(student.id),
                    "admission_number": student.admission_number,
                    "full_name": student.full_name,
                    "class_section_label": student.class_section_label,
                    "section_group": group_key,
                    "previous_roll_number": prev_roll,
                    "new_roll_number": new_roll,
                    "changed": changed,
                    "has_duplicate": False,
                }
            )

    duplicates: list[dict] = []
    dup_keys: set[tuple[str, str]] = set()
    for group_key, roll_buckets in seen_rolls_by_group.items():
        for norm_roll, names in roll_buckets.items():
            if len(names) > 1:
                dup_keys.add((group_key, norm_roll))
                duplicates.append(
                    {
                        "section_group": group_key,
                        "roll_number": norm_roll,
                        "students": names,
                    }
                )

    for item in items:
        norm_new = (item["new_roll_number"] or "").lower()
        if norm_new and (item["section_group"], norm_new) in dup_keys:
            item["has_duplicate"] = True

    if not dry_run and duplicates:
        summary = "; ".join(
            f"{d['roll_number']} ({', '.join(d['students'])})" for d in duplicates[:5]
        )
        raise ConflictError(
            message=f"Duplicate roll numbers detected: {summary}. Please resolve duplicates before saving.",
            code="DUPLICATE_ROLL_NUMBER",
            errors={"duplicates": [d["roll_number"] for d in duplicates]},
        )

    updated_count = 0
    if not dry_run:
        for student, new_roll, changed in planned_updates:
            if changed:
                student.current_roll_number = new_roll
                student.updated_by_id = actor_id
                student.save(update_fields=["current_roll_number", "updated_by_id", "updated_at"])
                updated_count += 1

            enr_qs = StudentEnrollment.objects.filter(student=student)
            if academic_session is not None:
                enr = enr_qs.filter(academic_session=academic_session).first()
            else:
                enr = enr_qs.filter(enrollment_status=StudentEnrollment.EnrollmentStatus.ACTIVE).order_by("-created_at").first()
            if enr and enr.roll_number != new_roll:
                enr.roll_number = new_roll
                enr.updated_by_id = actor_id
                enr.save(update_fields=["roll_number", "updated_by_id", "updated_at"])

        record_audit_event(
            school_id=school.id,
            tenant_id=school.tenant_id,
            actor_user_id=actor_id,
            actor_name=_actor_name(actor_membership),
            actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
            category="Students",
            action="ROLL_NUMBERS_GENERATED",
            target_type="GradeClass" if grade_class else "Section",
            target_id=str(grade_class.id if grade_class else (section.id if section else school.id)),
            metadata={
                "total_students": len(items),
                "updated_count": updated_count,
                "sort_by": sort_by,
                "prefix": prefix_clean,
                "start": start,
                "padding": padding,
                "per_section": per_section,
            },
        )

    return {
        "dry_run": dry_run,
        "total_students": len(items),
        "updated_count": updated_count,
        "would_update_count": sum(1 for i in items if i["changed"]),
        "duplicate_count": len(duplicates),
        "duplicates": duplicates,
        "sort_by": sort_by,
        "prefix": prefix_clean,
        "start": start,
        "padding": padding,
        "per_section": per_section,
        "items": items,
    }


# ---------------------------------------------------------------------------
# 4. Student Gate Pass Issue / Exit / Return / Cancel
# ---------------------------------------------------------------------------


def _next_gate_pass_number(school) -> str:
    year = timezone.localdate().year
    prefix = f"GP-{year}-"
    existing = StudentGatePass.objects.for_school(school.id).filter(pass_number__startswith=prefix).values_list("pass_number", flat=True)
    max_seq = 0
    for pn in existing:
        tail = pn.rsplit("-", 1)[-1]
        if tail.isdigit():
            max_seq = max(max_seq, int(tail))
    return f"{prefix}{max_seq + 1:04d}"


@transaction.atomic
def issue_student_gate_pass(
    *,
    school,
    branch,
    student: Student,
    actor_membership,
    data: dict,
) -> StudentGatePass:
    if student.status in (Student.Status.WITHDRAWN, Student.Status.GRADUATED):
        raise VidyaFlowError(
            message=f"Cannot issue a gate pass for a '{student.status}' student.",
            code="INELIGIBLE_STUDENT_STATUS",
            status_code=status.HTTP_400_BAD_REQUEST,
        )

    actor_id = actor_membership.user_id if actor_membership else None
    issuer_name = _actor_name(actor_membership)
    gp = None

    for _attempt in range(3):
        pass_number = _next_gate_pass_number(school)
        try:
            with transaction.atomic():
                gp = StudentGatePass.objects.create(
                    school=school,
                    branch=student.branch or branch,
                    created_by_id=actor_id,
                    pass_number=pass_number,
                    student=student,
                    pass_type=data.get("pass_type", StudentGatePass.PassType.EARLY_EXIT),
                    reason=data["reason"].strip(),
                    pickup_person_name=data["pickup_person_name"].strip(),
                    pickup_relation=(data.get("pickup_relation") or "").strip(),
                    pickup_phone=(data.get("pickup_phone") or "").strip(),
                    issued_by_id=actor_id,
                    issued_by_name=issuer_name,
                    issue_date=data.get("issue_date") or timezone.localdate(),
                    expected_exit_at=data.get("expected_exit_at"),
                    expected_return_at=data.get("expected_return_at"),
                    remarks=(data.get("remarks") or "").strip(),
                    status=StudentGatePass.Status.ISSUED,
                )
                break
        except IntegrityError:
            continue

    if gp is None:
        raise ConflictError(message="Could not allocate a unique gate pass number. Please retry.")

    StudentLifecycleEvent.objects.create(
        school=school,
        branch=student.branch or branch,
        created_by_id=actor_id,
        student=student,
        event_type=StudentLifecycleEvent.EventType.REMARK,
        from_class_label=student.class_section_label,
        to_class_label=student.class_section_label,
        reason=f"Gate pass {gp.pass_number} issued ({gp.get_pass_type_display()}) for pickup by {gp.pickup_person_name}.",
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_id,
        actor_name=issuer_name,
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action="STUDENT_GATE_PASS_ISSUED",
        target_type="StudentGatePass",
        target_id=str(gp.id),
        metadata={"pass_number": gp.pass_number, "student_id": str(student.id), "pass_type": gp.pass_type},
    )
    return gp


@transaction.atomic
def transition_student_gate_pass(
    *,
    gate_pass: StudentGatePass,
    action: str,
    actor_membership,
    remarks: str = "",
    timestamp=None,
) -> StudentGatePass:
    ts = timestamp or timezone.now()
    actor_id = actor_membership.user_id if actor_membership else None
    cur = gate_pass.status

    if action == "exit":
        if cur != StudentGatePass.Status.ISSUED:
            raise VidyaFlowError(
                message=f"Cannot mark exit on a gate pass in '{cur}' status.",
                code="INVALID_GATE_PASS_TRANSITION",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        gate_pass.status = StudentGatePass.Status.EXITED
        gate_pass.actual_exit_at = ts
        audit_action = "STUDENT_GATE_PASS_EXITED"
    elif action == "return":
        if cur not in (StudentGatePass.Status.EXITED, StudentGatePass.Status.ISSUED):
            raise VidyaFlowError(
                message=f"Cannot mark return on a gate pass in '{cur}' status.",
                code="INVALID_GATE_PASS_TRANSITION",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        if gate_pass.actual_exit_at is None:
            gate_pass.actual_exit_at = ts
        gate_pass.status = StudentGatePass.Status.RETURNED
        gate_pass.actual_return_at = ts
        audit_action = "STUDENT_GATE_PASS_RETURNED"
    elif action == "cancel":
        if cur in (StudentGatePass.Status.RETURNED, StudentGatePass.Status.CANCELLED):
            raise VidyaFlowError(
                message=f"Cannot cancel a gate pass in '{cur}' status.",
                code="INVALID_GATE_PASS_TRANSITION",
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        gate_pass.status = StudentGatePass.Status.CANCELLED
        audit_action = "STUDENT_GATE_PASS_CANCELLED"
    else:
        raise VidyaFlowError(message="Unsupported gate pass action.", code="VALIDATION_ERROR")

    if remarks.strip():
        gate_pass.remarks = (gate_pass.remarks + "\n" + remarks.strip()).strip()[:1000]
    gate_pass.updated_by_id = actor_id
    gate_pass.save()

    record_audit_event(
        school_id=gate_pass.school_id,
        tenant_id=gate_pass.school.tenant_id,
        actor_user_id=actor_id,
        actor_name=_actor_name(actor_membership),
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action=audit_action,
        target_type="StudentGatePass",
        target_id=str(gate_pass.id),
        metadata={"pass_number": gate_pass.pass_number, "status": gate_pass.status},
    )
    return gate_pass


# ---------------------------------------------------------------------------
# 5. Suspension Letter Preset & Disciplinary Issuance
# ---------------------------------------------------------------------------

SUSPENSION_PRESET_CODE = "TMPL-SUSPENSION-01"
SUSPENSION_CERT_TYPE = "Suspension Letter"


def build_suspension_template_design() -> dict:
    return {
        "version": 2,
        "presetId": "cbse_official",
        "orientation": "portrait",
        "backgroundColor": "#ffffff",
        "primaryColor": "#0f172a",
        "accentColor": "#991b1b",
        "borderStyle": "double",
        "elements": [
            {
                "id": "el-title",
                "kind": "text",
                "label": "Heading",
                "content": "DISCIPLINARY SUSPENSION ORDER",
                "xPct": 50,
                "yPct": 16,
                "widthPct": 84,
                "fontSize": 28,
                "fontFamily": "serif",
                "fontWeight": "bold",
                "fontStyle": "normal",
                "color": "#991b1b",
                "align": "center",
                "visible": True,
            },
            {
                "id": "el-school",
                "kind": "placeholder",
                "label": "School Name",
                "content": "{{school_name}}",
                "xPct": 50,
                "yPct": 10,
                "widthPct": 84,
                "fontSize": 22,
                "fontFamily": "sans",
                "fontWeight": "bold",
                "fontStyle": "normal",
                "color": "#0f172a",
                "align": "center",
                "visible": True,
            },
            {
                "id": "el-body",
                "kind": "placeholder",
                "label": "Order Body",
                "content": "This is to notify that {{recipient_name}} (Admission No: {{recipient_code}}, Class: {{class_or_dept}}) is placed under disciplinary suspension effective {{issue_date}}. Reason: {{reason}}.",
                "xPct": 50,
                "yPct": 42,
                "widthPct": 82,
                "fontSize": 18,
                "fontFamily": "serif",
                "fontWeight": "normal",
                "fontStyle": "normal",
                "color": "#1e293b",
                "align": "left",
                "visible": True,
            },
            {
                "id": "el-serial",
                "kind": "placeholder",
                "label": "Serial No",
                "content": "Ref: {{serial_number}}  |  Verify: {{verification_hash}}",
                "xPct": 50,
                "yPct": 86,
                "widthPct": 84,
                "fontSize": 13,
                "fontFamily": "mono",
                "fontWeight": "normal",
                "fontStyle": "normal",
                "color": "#475569",
                "align": "center",
                "visible": True,
            },
        ],
    }


def ensure_suspension_letter_template(*, school, branch=None, actor_membership=None) -> CertificateTemplate:
    existing = CertificateTemplate.objects.for_school(school.id).filter(
        Q(code=SUSPENSION_PRESET_CODE) | Q(certificate_type__iexact=SUSPENSION_CERT_TYPE)
    ).first()
    if existing:
        return existing
    return CertificateTemplate.objects.create(
        school=school,
        branch=branch,
        created_by_id=actor_membership.user_id if actor_membership else None,
        code=SUSPENSION_PRESET_CODE,
        title="Official Disciplinary Suspension Letter",
        certificate_type=SUSPENSION_CERT_TYPE,
        design_lab_template_id="cbse_official",
        template_html=json.dumps(build_suspension_template_design()),
    )


def _next_suspension_serial(school, issue_year: int) -> str:
    prefix = f"SUSP-{issue_year}-"
    existing = set(
        IssuedCertificate.objects.for_school(school.id)
        .filter(serial_number__startswith=prefix)
        .values_list("serial_number", flat=True)
    )
    existing.update(
        StudentSuspensionRecord.objects.for_school(school.id)
        .filter(serial_number__startswith=prefix)
        .values_list("serial_number", flat=True)
    )
    seq = 1
    for sn in existing:
        tail = sn.rsplit("-", 1)[-1]
        if tail.isdigit():
            seq = max(seq, int(tail) + 1)
    return f"{prefix}{seq:04d}"


def _cert_hash(school_id, serial_number: str, recipient_code: str) -> str:
    digest = hashlib.sha256(f"{school_id}:{serial_number}:{recipient_code}".encode("utf-8")).hexdigest().upper()[:10]
    return f"VF-{digest}"


@transaction.atomic
def issue_suspension_letter(
    *,
    school,
    branch,
    student: Student,
    actor_membership,
    data: dict,
) -> StudentSuspensionRecord:
    ensure_suspension_letter_template(school=school, branch=branch, actor_membership=actor_membership)
    eff_from: date = data.get("effective_from") or timezone.localdate()
    eff_until: date | None = data.get("effective_until")
    incident_date: date = data.get("incident_date") or eff_from
    duration_days = int(data.get("duration_days") or 1)
    if eff_until and eff_until >= eff_from:
        duration_days = (eff_until - eff_from).days + 1

    serial = _next_suspension_serial(school, eff_from.year)
    v_hash = _cert_hash(school.id, serial, student.admission_number)
    actor_id = actor_membership.user_id if actor_membership else None
    issuer_name = _actor_name(actor_membership)

    cert = IssuedCertificate.objects.create(
        school=school,
        branch=student.branch or branch,
        created_by_id=actor_id,
        serial_number=serial,
        certificate_type=SUSPENSION_CERT_TYPE,
        recipient_code=student.admission_number,
        recipient_name=student.full_name,
        class_or_dept=student.class_section_label or "—",
        issue_date=eff_from,
        reason=data["reason"].strip()[:255],
        verification_hash=v_hash,
        status="Issued",
    )

    prev_status = student.status
    record = StudentSuspensionRecord.objects.create(
        school=school,
        branch=student.branch or branch,
        created_by_id=actor_id,
        student=student,
        certificate=cert,
        serial_number=serial,
        reason=data["reason"].strip()[:255],
        incident_summary=(data.get("incident_summary") or "").strip(),
        incident_date=incident_date,
        effective_from=eff_from,
        effective_until=eff_until,
        duration_days=max(1, duration_days),
        conditions=(data.get("conditions") or "").strip(),
        issued_by_id=actor_id,
        issued_by_name=issuer_name,
        status=StudentSuspensionRecord.Status.ACTIVE,
        previous_student_status=prev_status,
    )

    if data.get("suspend_student", True) and student.status != Student.Status.SUSPENDED:
        student.status = Student.Status.SUSPENDED
        student.updated_by_id = actor_id
        student.save(update_fields=["status", "updated_by_id", "updated_at"])

    StudentLifecycleEvent.objects.create(
        school=school,
        branch=student.branch or branch,
        created_by_id=actor_id,
        student=student,
        event_type=StudentLifecycleEvent.EventType.DISCIPLINE_NOTE,
        from_class_label=student.class_section_label,
        to_class_label="SUSPENDED" if data.get("suspend_student", True) else student.class_section_label,
        reason=f"Suspension Letter {serial} issued effective {eff_from} ({duration_days} day(s)): {record.reason}",
    )

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_id,
        actor_name=issuer_name,
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action="STUDENT_SUSPENSION_LETTER_ISSUED",
        target_type="StudentSuspensionRecord",
        target_id=str(record.id),
        metadata={"serial_number": serial, "student_id": str(student.id), "duration_days": duration_days},
    )
    return record


@transaction.atomic
def lift_suspension_letter(
    *,
    record: StudentSuspensionRecord,
    actor_membership,
    next_status: str,
    remarks: str = "",
    restore_student_status: bool = True,
) -> StudentSuspensionRecord:
    actor_id = actor_membership.user_id if actor_membership else None
    record.status = next_status
    record.lifted_at = timezone.now()
    record.lift_remarks = (remarks or "").strip()
    record.updated_by_id = actor_id
    record.save(update_fields=["status", "lifted_at", "lift_remarks", "updated_by_id", "updated_at"])

    if record.certificate:
        cert_status = "Revoked" if next_status == StudentSuspensionRecord.Status.REVOKED else "Issued"
        if record.certificate.status != cert_status:
            record.certificate.status = cert_status
            record.certificate.updated_by_id = actor_id
            record.certificate.save(update_fields=["status", "updated_by_id", "updated_at"])

    student = record.student
    if restore_student_status and student.status == Student.Status.SUSPENDED:
        restore_to = (
            record.previous_student_status
            if record.previous_student_status and record.previous_student_status != Student.Status.SUSPENDED
            else Student.Status.ACTIVE
        )
        student.status = restore_to
        student.updated_by_id = actor_id
        student.save(update_fields=["status", "updated_by_id", "updated_at"])

    StudentLifecycleEvent.objects.create(
        school=record.school,
        branch=record.branch,
        created_by_id=actor_id,
        student=student,
        event_type=StudentLifecycleEvent.EventType.DISCIPLINE_NOTE,
        from_class_label=student.class_section_label,
        to_class_label=student.class_section_label,
        reason=f"Suspension Letter {record.serial_number} marked {next_status.upper()}: {record.lift_remarks or 'Closed'}",
    )

    record_audit_event(
        school_id=record.school_id,
        tenant_id=record.school.tenant_id,
        actor_user_id=actor_id,
        actor_name=_actor_name(actor_membership),
        actor_role_label=actor_membership.user_type if actor_membership else "SYSTEM",
        category="Students",
        action="STUDENT_SUSPENSION_UPDATED",
        target_type="StudentSuspensionRecord",
        target_id=str(record.id),
        metadata={"serial_number": record.serial_number, "status": next_status},
    )
    return record


# ---------------------------------------------------------------------------
# 6. Reports: Sibling, Transfer, House, Gate-Pass History
# ---------------------------------------------------------------------------


def _apply_student_filters(qs, params):
    class_sec = (params.get("class_section") or "").strip()
    if class_sec:
        qs = qs.filter(class_section_label__iexact=class_sec)
    grade_class_id = (params.get("grade_class_id") or "").strip()
    if grade_class_id:
        qs = qs.filter(current_grade_class_id=grade_class_id)
    section_id = (params.get("section_id") or "").strip()
    if section_id:
        qs = qs.filter(current_section_id=section_id)
    house = (params.get("house") or "").strip()
    if house:
        qs = qs.filter(house_name__iexact=house)
    status_p = (params.get("status") or "").strip()
    if status_p:
        qs = qs.filter(status__iexact=status_p)
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(full_name__icontains=search)
            | Q(admission_number__icontains=search)
            | Q(primary_guardian_name__icontains=search)
            | Q(guardian_phone__icontains=search)
        )
    return qs


def build_sibling_report(scoped_students_qs, params) -> dict:
    students_qs = _apply_student_filters(scoped_students_qs, params)
    students_list = list(students_qs)
    student_ids = {s.id for s in students_list}
    student_map = {s.id: s for s in students_list}

    groups_out: list[dict] = []
    seen_member_sets: set[frozenset] = set()

    # Primary: grouped by Guardian link
    links = (
        StudentGuardianLink.objects.filter(student_id__in=student_ids)
        .select_related("guardian", "student")
        .order_by("guardian__full_name", "student__full_name")
    )
    by_guardian: dict = defaultdict(list)
    guardian_meta: dict = {}
    for link in links:
        by_guardian[link.guardian_id].append(link.student_id)
        guardian_meta[link.guardian_id] = link.guardian

    for g_id, s_ids in by_guardian.items():
        unique_ids = list(dict.fromkeys(s_ids))
        if len(unique_ids) < 2:
            continue
        key = frozenset(unique_ids)
        if key in seen_member_sets:
            continue
        seen_member_sets.add(key)
        g = guardian_meta[g_id]
        members = [student_map[sid] for sid in unique_ids if sid in student_map]
        groups_out.append(
            {
                "group_key": f"guardian:{g_id}",
                "match_basis": "guardian_link",
                "guardian_name": g.full_name,
                "guardian_phone": g.phone,
                "guardian_email": g.email,
                "sibling_count": len(members),
                "students": [
                    {
                        "id": str(m.id),
                        "admission_number": m.admission_number,
                        "full_name": m.full_name,
                        "class_section_label": m.class_section_label,
                        "house_name": m.house_name,
                        "status": m.status,
                    }
                    for m in sorted(members, key=lambda x: (x.class_section_label, x.full_name))
                ],
            }
        )

    # Secondary: grouped by normalized guardian_phone when not already matched via guardian link
    by_phone: dict[str, list[Student]] = defaultdict(list)
    for s in students_list:
        norm_phone = re.sub(r"\D", "", s.guardian_phone or "")
        if len(norm_phone) >= 7:
            by_phone[norm_phone].append(s)

    for norm_phone, members in by_phone.items():
        if len(members) < 2:
            continue
        key = frozenset(m.id for m in members)
        if key in seen_member_sets:
            continue
        seen_member_sets.add(key)
        groups_out.append(
            {
                "group_key": f"phone:{norm_phone}",
                "match_basis": "guardian_phone",
                "guardian_name": members[0].primary_guardian_name,
                "guardian_phone": members[0].guardian_phone,
                "guardian_email": members[0].guardian_email,
                "sibling_count": len(members),
                "students": [
                    {
                        "id": str(m.id),
                        "admission_number": m.admission_number,
                        "full_name": m.full_name,
                        "class_section_label": m.class_section_label,
                        "house_name": m.house_name,
                        "status": m.status,
                    }
                    for m in sorted(members, key=lambda x: (x.class_section_label, x.full_name))
                ],
            }
        )

    groups_out.sort(key=lambda g: (-g["sibling_count"], g["guardian_name"].lower()))
    total_sibling_students = len({st["id"] for g in groups_out for st in g["students"]})
    return {
        "summary": {
            "family_groups": len(groups_out),
            "total_sibling_students": total_sibling_students,
        },
        "results": groups_out,
    }


def build_transfer_report(scoped_students_qs, params) -> dict:
    students_qs = _apply_student_filters(scoped_students_qs, {k: v for k, v in params.items() if k != "status"})
    allowed_events = [
        StudentLifecycleEvent.EventType.TRANSFERRED,
        StudentLifecycleEvent.EventType.WITHDRAWN,
        StudentLifecycleEvent.EventType.READMITTED,
    ]
    events_qs = (
        StudentLifecycleEvent.objects.filter(
            student__in=students_qs,
            event_type__in=allowed_events,
        )
        .select_related("student")
        .order_by("-created_at")
    )

    event_type = (params.get("event_type") or "").strip().upper()
    if event_type in allowed_events:
        events_qs = events_qs.filter(event_type=event_type)
    date_from = (params.get("date_from") or "").strip()
    if date_from:
        events_qs = events_qs.filter(created_at__date__gte=date_from)
    date_to = (params.get("date_to") or "").strip()
    if date_to:
        events_qs = events_qs.filter(created_at__date__lte=date_to)

    event_rows = list(events_qs[:500])
    adm_nos = list({ev.student.admission_number for ev in event_rows if ev.student.admission_number})
    school_id = scoped_students_qs.values_list("school_id", flat=True).first()
    tc_by_adm: dict[str, dict] = {}
    if adm_nos and school_id:
        for cert in (
            IssuedCertificate.objects.for_school(school_id)
            .filter(certificate_type__iexact="TC", recipient_code__in=adm_nos)
            .order_by("-created_at")
        ):
            key = cert.recipient_code.strip().lower()
            if key not in tc_by_adm:
                tc_by_adm[key] = {
                    "id": str(cert.id),
                    "serial_number": cert.serial_number,
                    "certificate_type": cert.certificate_type,
                    "recipient_code": cert.recipient_code,
                    "recipient_name": cert.recipient_name,
                    "class_or_dept": cert.class_or_dept,
                    "issue_date": cert.issue_date.isoformat() if cert.issue_date else "",
                    "reason": cert.reason,
                    "verification_hash": cert.verification_hash,
                    "status": cert.status,
                }

    rows = [
        {
            "event_id": str(ev.id),
            "student_id": str(ev.student_id),
            "admission_number": ev.student.admission_number,
            "full_name": ev.student.full_name,
            "current_status": ev.student.status,
            "house_name": ev.student.house_name,
            "event_type": ev.event_type,
            "from_class_label": ev.from_class_label,
            "to_class_label": ev.to_class_label,
            "from_session_label": ev.from_session_label,
            "to_session_label": ev.to_session_label,
            "reason": ev.reason,
            "event_date": ev.created_at.date().isoformat(),
            "tc_certificate": tc_by_adm.get((ev.student.admission_number or "").strip().lower()),
        }
        for ev in event_rows
    ]

    summary = {
        "total_events": len(rows),
        "transferred_count": sum(1 for r in rows if r["event_type"] == "TRANSFERRED"),
        "withdrawn_count": sum(1 for r in rows if r["event_type"] == "WITHDRAWN"),
        "readmitted_count": sum(1 for r in rows if r["event_type"] == "READMITTED"),
    }
    return {"summary": summary, "results": rows}


def build_house_report(school_id, branch_id, scoped_students_qs, params) -> dict:
    students_qs = _apply_student_filters(scoped_students_qs, params)
    configured_houses = list(House.objects.for_school(school_id).for_branch(branch_id).order_by("name"))
    house_map: dict[str, dict] = {}
    for h in configured_houses:
        house_map[h.name.lower()] = {
            "id": str(h.id),
            "house_name": h.name,
            "code": h.code,
            "color_hex": h.color_hex,
            "motto": h.motto,
            "house_head_id": str(h.house_head_id) if h.house_head_id else None,
            "house_head_name": h.house_head_name or "",
            "captain_name": h.captain_name or "",
            "vice_captain_name": h.vice_captain_name or "",
            "total_students": 0,
            "active_students": 0,
            "male_count": 0,
            "female_count": 0,
            "other_count": 0,
            "class_breakdown": defaultdict(int),
        }

    for s in students_qs:
        h_name = (s.house_name or "Unassigned").strip() or "Unassigned"
        key = h_name.lower()
        if key not in house_map:
            house_map[key] = {
                "id": None,
                "house_name": h_name,
                "code": _slug_code(h_name, "HS"),
                "color_hex": "#64748b",
                "motto": "",
                "house_head_id": None,
                "house_head_name": "",
                "captain_name": "",
                "vice_captain_name": "",
                "total_students": 0,
                "active_students": 0,
                "male_count": 0,
                "female_count": 0,
                "other_count": 0,
                "class_breakdown": defaultdict(int),
            }
        entry = house_map[key]
        entry["total_students"] += 1
        if s.status == Student.Status.ACTIVE:
            entry["active_students"] += 1
        if s.gender == Student.Gender.MALE:
            entry["male_count"] += 1
        elif s.gender == Student.Gender.FEMALE:
            entry["female_count"] += 1
        else:
            entry["other_count"] += 1
        entry["class_breakdown"][s.class_section_label or "Unassigned"] += 1

    results = []
    for entry in sorted(house_map.values(), key=lambda x: (-x["total_students"], x["house_name"].lower())):
        results.append(
            {
                **{k: v for k, v in entry.items() if k != "class_breakdown"},
                "class_breakdown": [
                    {"class_section_label": k, "count": v}
                    for k, v in sorted(entry["class_breakdown"].items())
                ],
            }
        )

    return {
        "summary": {
            "total_houses": len(results),
            "total_students": sum(r["total_students"] for r in results),
            "active_students": sum(r["active_students"] for r in results),
        },
        "results": results,
    }


def build_gate_pass_report(school_id, branch_id, scoped_students_qs, params) -> dict:
    qs = (
        StudentGatePass.objects.for_school(school_id)
        .for_branch(branch_id)
        .filter(student__in=scoped_students_qs)
        .select_related("student")
        .order_by("-issue_date", "-created_at")
    )
    class_sec = (params.get("class_section") or "").strip()
    if class_sec:
        qs = qs.filter(student__class_section_label__iexact=class_sec)
    student_id = (params.get("student_id") or params.get("student") or "").strip()
    if student_id:
        qs = qs.filter(student_id=student_id)
    grade_class_id = (params.get("grade_class_id") or "").strip()
    if grade_class_id:
        qs = qs.filter(student__current_grade_class_id=grade_class_id)
    section_id = (params.get("section_id") or "").strip()
    if section_id:
        qs = qs.filter(student__current_section_id=section_id)
    house = (params.get("house") or "").strip()
    if house:
        qs = qs.filter(student__house_name__iexact=house)
    status_p = (params.get("status") or "").strip().lower()
    if status_p:
        qs = qs.filter(status=status_p)
    pass_type = (params.get("pass_type") or "").strip().lower()
    if pass_type:
        qs = qs.filter(pass_type=pass_type)
    date_exact = (params.get("date") or "").strip()
    if date_exact:
        qs = qs.filter(issue_date=date_exact)
    date_from = (params.get("date_from") or "").strip()
    if date_from:
        qs = qs.filter(issue_date__gte=date_from)
    date_to = (params.get("date_to") or "").strip()
    if date_to:
        qs = qs.filter(issue_date__lte=date_to)
    search = (params.get("search") or "").strip()
    if search:
        qs = qs.filter(
            Q(pass_number__icontains=search)
            | Q(student__full_name__icontains=search)
            | Q(student__admission_number__icontains=search)
            | Q(pickup_person_name__icontains=search)
            | Q(reason__icontains=search)
        )

    rows = list(qs[:500])
    summary = {
        "total": len(rows),
        "issued": sum(1 for r in rows if r.status == StudentGatePass.Status.ISSUED),
        "exited": sum(1 for r in rows if r.status == StudentGatePass.Status.EXITED),
        "returned": sum(1 for r in rows if r.status == StudentGatePass.Status.RETURNED),
        "cancelled": sum(1 for r in rows if r.status == StudentGatePass.Status.CANCELLED),
    }
    return {"summary": summary, "objects": rows}
