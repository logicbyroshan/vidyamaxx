"""
School Setup Entity Import Services (Students, Employees, Books).

Supports:
- Format template schemas & downloadable sample CSV
- Dry-run validation preview (no DB writes)
- Duplicate checks (within batch and against existing school records)
- Atomic or per-row commit modes
- Strict school & branch scoping
- CRITICAL: Book Import delegates persistence to `modules.library.services.save_catalogue_book`
  so existing Library loan/hold stock rules are always enforced.
"""

import csv
from decimal import Decimal
import io
import re
from datetime import date

from django.db import transaction
from rest_framework.exceptions import ValidationError as DRFValidationError

from modules.academics.models import GradeClass, Section
from modules.hr.models import StaffProfile
from modules.library.models import LibraryBookSummary
from modules.library.services import save_catalogue_book
from modules.students.models import Student
from platform_services.audit.services import record_audit_event


_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def csv_safe(value) -> str:
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return f"'{text}"
    return text


ENTITY_TEMPLATES = {
    "students": {
        "entity": "students",
        "label": "Student Import",
        "unique_key": "admission_number",
        "columns": [
            {"name": "admission_number", "required": True, "type": "string", "description": "Unique admission number within the school."},
            {"name": "full_name", "required": True, "type": "string", "description": "Full student name."},
            {"name": "gender", "required": False, "type": "enum(male|female|other)", "description": "Defaults to male."},
            {"name": "date_of_birth", "required": False, "type": "date(YYYY-MM-DD)", "description": "Optional date of birth."},
            {"name": "class_section_label", "required": False, "type": "string", "description": "e.g. 10-A (linked to GradeClass/Section if matched)."},
            {"name": "current_roll_number", "required": False, "type": "string", "description": "Optional roll number."},
            {"name": "house_name", "required": False, "type": "string", "description": "Optional house name."},
            {"name": "primary_guardian_name", "required": False, "type": "string", "description": "Primary guardian full name."},
            {"name": "guardian_phone", "required": False, "type": "string", "description": "Guardian contact phone."},
            {"name": "guardian_email", "required": False, "type": "email", "description": "Optional guardian email."},
            {"name": "city", "required": False, "type": "string", "description": "City / location."},
        ],
        "sample_rows": [
            {
                "admission_number": "ADM-2026-1001",
                "full_name": "Aarav Sharma",
                "gender": "male",
                "date_of_birth": "2012-04-15",
                "class_section_label": "8-A",
                "current_roll_number": "1",
                "house_name": "Ashoka",
                "primary_guardian_name": "Rajesh Sharma",
                "guardian_phone": "9876500001",
                "guardian_email": "rajesh.sharma@example.edu.in",
                "city": "Bhopal",
            },
            {
                "admission_number": "ADM-2026-1002",
                "full_name": "Ananya Verma",
                "gender": "female",
                "date_of_birth": "2012-08-22",
                "class_section_label": "8-A",
                "current_roll_number": "2",
                "house_name": "Tagore",
                "primary_guardian_name": "Meera Verma",
                "guardian_phone": "9876500002",
                "guardian_email": "meera.verma@example.edu.in",
                "city": "Bhopal",
            },
        ],
    },
    "employees": {
        "entity": "employees",
        "label": "Employee Import",
        "unique_key": "employee_code",
        "columns": [
            {"name": "employee_code", "required": True, "type": "string", "description": "Unique employee code within the school."},
            {"name": "full_name", "required": True, "type": "string", "description": "Full employee name."},
            {"name": "designation_title", "required": False, "type": "string", "description": "Defaults to Faculty."},
            {"name": "department_name", "required": False, "type": "string", "description": "Defaults to Academics."},
            {"name": "primary_subject", "required": False, "type": "string", "description": "Optional primary subject."},
            {"name": "qualification", "required": False, "type": "string", "description": "Highest qualification."},
            {"name": "phone", "required": False, "type": "string", "description": "Contact phone number."},
            {"name": "email", "required": False, "type": "email", "description": "Official email address."},
            {"name": "joining_date", "required": False, "type": "date(YYYY-MM-DD)", "description": "Optional joining date."},
            {"name": "base_salary_inr", "required": False, "type": "decimal", "description": "Optional monthly base salary (INR)."},
        ],
        "sample_rows": [
            {
                "employee_code": "EMP-2026-001",
                "full_name": "Dr. Kavita Joshi",
                "designation_title": "Senior PGT",
                "department_name": "Science",
                "primary_subject": "Physics",
                "qualification": "Ph.D. Physics",
                "phone": "9876511101",
                "email": "kavita.joshi@example.edu.in",
                "joining_date": "2026-04-01",
                "base_salary_inr": "72000.00",
            },
            {
                "employee_code": "EMP-2026-002",
                "full_name": "Rohan Kulkarni",
                "designation_title": "TGT",
                "department_name": "Mathematics",
                "primary_subject": "Mathematics",
                "qualification": "M.Sc., B.Ed.",
                "phone": "9876511102",
                "email": "rohan.kulkarni@example.edu.in",
                "joining_date": "2026-04-01",
                "base_salary_inr": "54000.00",
            },
        ],
    },
    "books": {
        "entity": "books",
        "label": "Book Import",
        "unique_key": "isbn_or_code",
        "columns": [
            {"name": "isbn_or_code", "required": True, "type": "string", "description": "ISBN or accession/barcode identifier."},
            {"name": "title", "required": True, "type": "string", "description": "Book title."},
            {"name": "author", "required": False, "type": "string", "description": "Author name (defaults to NCERT)."},
            {"name": "category", "required": False, "type": "string", "description": "Category (defaults to Academic Textbook)."},
            {"name": "total_copies", "required": True, "type": "integer(>=0)", "description": "Total physical copies."},
            {"name": "available_copies", "required": False, "type": "integer(>=0)", "description": "Defaults to total_copies; validated against active loans & ready holds."},
        ],
        "sample_rows": [
            {
                "isbn_or_code": "978-81-7450-634-4",
                "title": "Mathematics Textbook for Class 10",
                "author": "NCERT",
                "category": "Academic Textbook",
                "total_copies": "20",
                "available_copies": "20",
            },
            {
                "isbn_or_code": "LIB-REF-0042",
                "title": "Indian Polity Reference",
                "author": "M. Laxmikanth",
                "category": "Reference",
                "total_copies": "8",
                "available_copies": "8",
            },
        ],
    },
}


def get_template_for_entity(entity: str) -> dict | None:
    return ENTITY_TEMPLATES.get((entity or "").strip().lower())


def render_template_csv(entity: str) -> str:
    tpl = get_template_for_entity(entity)
    if not tpl:
        raise ValueError(f"Unsupported import entity: {entity}")
    buf = io.StringIO()
    writer = csv.writer(buf)
    headers = [col["name"] for col in tpl["columns"]]
    writer.writerow(headers)
    for sample in tpl["sample_rows"]:
        writer.writerow([csv_safe(sample.get(h, "")) for h in headers])
    return buf.getvalue()


def parse_csv_upload(uploaded_file) -> list[dict]:
    raw_bytes = uploaded_file.read()
    try:
        text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = raw_bytes.decode("latin-1")
    reader = csv.DictReader(io.StringIO(text))
    rows = []
    for raw_row in reader:
        cleaned = {}
        for k, v in raw_row.items():
            if k is None:
                continue
            cleaned[k.strip()] = (v or "").strip() if isinstance(v, str) else v
        if any(str(val).strip() for val in cleaned.values()):
            rows.append(cleaned)
    return rows


def _parse_optional_date(raw_value: str) -> tuple[date | None, str | None]:
    clean = (raw_value or "").strip()
    if not clean:
        return None, None
    try:
        return date.fromisoformat(clean), None
    except ValueError:
        return None, f"Invalid date '{clean}'. Expected YYYY-MM-DD."


def _parse_int(raw_value, *, field_name: str, default: int | None = None) -> tuple[int | None, str | None]:
    if raw_value is None or str(raw_value).strip() == "":
        return default, None
    try:
        val = int(str(raw_value).strip())
        if val < 0:
            return None, f"{field_name} cannot be negative."
        return val, None
    except ValueError:
        return None, f"{field_name} must be a whole number."


def _flatten_drf_error(exc: DRFValidationError) -> list[str]:
    detail = exc.detail
    if isinstance(detail, dict):
        msgs = []
        for field, val in detail.items():
            if isinstance(val, list):
                msgs.extend(f"{field}: {v}" for v in val)
            else:
                msgs.append(f"{field}: {val}")
        return msgs
    if isinstance(detail, list):
        return [str(v) for v in detail]
    return [str(detail)]


def _resolve_class_and_section(school, label: str):
    clean = (label or "").strip()
    if not clean:
        return None, None
    parts = [p.strip() for p in clean.split("-", 1)]
    gc_name = parts[0]
    sec_name = parts[1] if len(parts) > 1 else ""
    gc = GradeClass.objects.filter(school=school, name__iexact=gc_name).first()
    if not gc:
        gc = GradeClass.objects.filter(school=school, code__iexact=gc_name).first()
    sec = None
    if gc and sec_name:
        sec = Section.objects.filter(school=school, grade_class=gc, name__iexact=sec_name).first()
    return gc, sec


def _validate_student_row(row: dict, *, school, seen_keys: set[str], existing_keys: set[str]):
    errors = []
    adm_no = str(row.get("admission_number") or "").strip()
    full_name = str(row.get("full_name") or "").strip()
    if not adm_no:
        errors.append("admission_number is required.")
    if not full_name:
        errors.append("full_name is required.")

    gender = str(row.get("gender") or "male").strip().lower()
    if gender not in ("male", "female", "other"):
        errors.append(f"Invalid gender '{gender}'. Use male, female, or other.")

    dob, dob_err = _parse_optional_date(str(row.get("date_of_birth") or ""))
    if dob_err:
        errors.append(dob_err)

    guardian_email = str(row.get("guardian_email") or "").strip()
    if guardian_email and not _EMAIL_RE.match(guardian_email):
        errors.append(f"Invalid guardian_email '{guardian_email}'.")

    is_duplicate = False
    norm_key = adm_no.upper()
    if adm_no:
        if norm_key in seen_keys:
            is_duplicate = True
            errors.append(f"Duplicate admission_number '{adm_no}' within import batch.")
        elif norm_key in existing_keys:
            is_duplicate = True
            errors.append(f"Student with admission_number '{adm_no}' already exists in this school.")
        else:
            seen_keys.add(norm_key)

    normalized = {
        "admission_number": adm_no,
        "full_name": full_name,
        "gender": gender,
        "date_of_birth": dob,
        "class_section_label": str(row.get("class_section_label") or "").strip() or "Unassigned",
        "current_roll_number": str(row.get("current_roll_number") or "").strip(),
        "house_name": str(row.get("house_name") or "").strip() or "Ashoka",
        "primary_guardian_name": str(row.get("primary_guardian_name") or "").strip(),
        "guardian_phone": str(row.get("guardian_phone") or "").strip(),
        "guardian_email": guardian_email,
        "city": str(row.get("city") or "").strip(),
    }
    return normalized, errors, is_duplicate


def _validate_employee_row(row: dict, *, seen_keys: set[str], existing_keys: set[str]):
    errors = []
    emp_code = str(row.get("employee_code") or "").strip()
    full_name = str(row.get("full_name") or "").strip()
    if not emp_code:
        errors.append("employee_code is required.")
    if not full_name:
        errors.append("full_name is required.")

    email = str(row.get("email") or "").strip()
    if email and not _EMAIL_RE.match(email):
        errors.append(f"Invalid email '{email}'.")

    joining_date, jd_err = _parse_optional_date(str(row.get("joining_date") or ""))
    if jd_err:
        errors.append(jd_err)

    raw_salary = str(row.get("base_salary_inr") or "").strip()
    base_salary = Decimal("65000.00")
    if raw_salary:
        try:
            base_salary = Decimal(raw_salary).quantize(Decimal("0.01"))
            if base_salary < Decimal("0.00"):
                errors.append("base_salary_inr cannot be negative.")
        except Exception:
            errors.append(f"Invalid base_salary_inr '{raw_salary}'.")

    is_duplicate = False
    norm_key = emp_code.upper()
    if emp_code:
        if norm_key in seen_keys:
            is_duplicate = True
            errors.append(f"Duplicate employee_code '{emp_code}' within import batch.")
        elif norm_key in existing_keys:
            is_duplicate = True
            errors.append(f"Employee with employee_code '{emp_code}' already exists in this school.")
        else:
            seen_keys.add(norm_key)

    normalized = {
        "employee_code": emp_code,
        "full_name": full_name,
        "designation_title": str(row.get("designation_title") or "").strip() or "Faculty",
        "department_name": str(row.get("department_name") or "").strip() or "Academics",
        "primary_subject": str(row.get("primary_subject") or "").strip(),
        "qualification": str(row.get("qualification") or "").strip(),
        "phone": str(row.get("phone") or "").strip(),
        "email": email,
        "joining_date": joining_date,
        "base_salary_inr": base_salary,
    }
    return normalized, errors, is_duplicate


def _validate_book_row(
    row: dict,
    *,
    seen_keys: set[str],
    existing_map: dict[str, LibraryBookSummary],
    update_existing: bool,
):
    errors = []
    isbn = str(row.get("isbn_or_code") or "").strip()
    title = str(row.get("title") or "").strip()
    if not isbn:
        errors.append("isbn_or_code is required.")
    if not title:
        errors.append("title is required.")

    total, total_err = _parse_int(row.get("total_copies"), field_name="total_copies", default=None)
    if total_err:
        errors.append(total_err)
    elif total is None:
        errors.append("total_copies is required.")

    avail, avail_err = _parse_int(row.get("available_copies"), field_name="available_copies", default=total)
    if avail_err:
        errors.append(avail_err)

    if total is not None and avail is not None and avail > total:
        errors.append("available_copies cannot exceed total_copies.")

    is_duplicate = False
    existing_book = None
    norm_key = isbn.upper()
    if isbn:
        if norm_key in seen_keys:
            is_duplicate = True
            errors.append(f"Duplicate isbn_or_code '{isbn}' within import batch.")
        else:
            seen_keys.add(norm_key)
            existing_book = existing_map.get(norm_key)
            if existing_book and not update_existing:
                is_duplicate = True
                errors.append(f"Book with isbn_or_code '{isbn}' already exists (enable update_existing to update stock).")

    normalized = {
        "isbn_or_code": isbn,
        "title": title,
        "author": str(row.get("author") or "").strip() or "NCERT",
        "category": str(row.get("category") or "").strip() or "Academic Textbook",
        "total_copies": total if total is not None else 0,
        "available_copies": avail if avail is not None else (total if total is not None else 0),
        "_existing_book_id": existing_book.id if existing_book else None,
    }
    return normalized, errors, is_duplicate


def _serialize_preview_data(normalized: dict) -> dict:
    out = {}
    for k, v in normalized.items():
        if k.startswith("_"):
            continue
        if isinstance(v, (date, Decimal)):
            out[k] = str(v)
        else:
            out[k] = v
    return out


def execute_entity_import(
    *,
    entity: str,
    school,
    branch,
    actor_membership,
    rows: list[dict],
    dry_run: bool = True,
    mode: str = "atomic",
    update_existing: bool = False,
) -> tuple[dict, int]:
    norm_entity = (entity or "").strip().lower()
    if norm_entity not in ENTITY_TEMPLATES:
        raise ValueError(f"Unsupported import entity '{entity}'.")
    if mode not in ("atomic", "per_row"):
        mode = "atomic"

    seen_keys: set[str] = set()
    existing_keys: set[str] = set()
    existing_books: dict[str, LibraryBookSummary] = {}

    if norm_entity == "students":
        existing_keys = {
            k.upper()
            for k in Student.all_objects.filter(school=school).values_list("admission_number", flat=True)
        }
    elif norm_entity == "employees":
        existing_keys = {
            k.upper()
            for k in StaffProfile.all_objects.filter(school=school).values_list("employee_code", flat=True)
        }
    elif norm_entity == "books":
        for book in LibraryBookSummary.objects.filter(school=school, branch=branch):
            existing_books[book.isbn_or_code.upper()] = book

    results = []
    valid_items = []
    duplicate_count = 0
    error_count = 0

    for idx, raw_row in enumerate(rows, start=1):
        if norm_entity == "students":
            norm, errs, is_dup = _validate_student_row(
                raw_row, school=school, seen_keys=seen_keys, existing_keys=existing_keys
            )
        elif norm_entity == "employees":
            norm, errs, is_dup = _validate_employee_row(
                raw_row, seen_keys=seen_keys, existing_keys=existing_keys
            )
        else:
            norm, errs, is_dup = _validate_book_row(
                raw_row,
                seen_keys=seen_keys,
                existing_map=existing_books,
                update_existing=update_existing,
            )

        if is_dup:
            duplicate_count += 1
        if errs:
            error_count += 1
            results.append(
                {
                    "row_number": idx,
                    "status": "duplicate" if is_dup else "error",
                    "data": _serialize_preview_data(norm),
                    "errors": errs,
                }
            )
        else:
            valid_items.append((idx, norm))
            results.append(
                {
                    "row_number": idx,
                    "status": "update" if norm.get("_existing_book_id") else "valid",
                    "data": _serialize_preview_data(norm),
                    "errors": [],
                }
            )

    if dry_run:
        return {
            "success": True,
            "entity": norm_entity,
            "dry_run": True,
            "mode": mode,
            "total_rows": len(rows),
            "valid_count": len(valid_items),
            "created_count": 0,
            "updated_count": 0,
            "duplicate_count": duplicate_count,
            "error_count": error_count,
            "rows": results,
        }, 200

    if mode == "atomic" and error_count > 0:
        return {
            "success": False,
            "entity": norm_entity,
            "dry_run": False,
            "mode": mode,
            "message": "Atomic import aborted because one or more rows failed validation.",
            "total_rows": len(rows),
            "valid_count": len(valid_items),
            "created_count": 0,
            "updated_count": 0,
            "duplicate_count": duplicate_count,
            "error_count": error_count,
            "rows": results,
        }, 400

    created_count = 0
    updated_count = 0

    def _persist_row(row_idx: int, norm: dict):
        nonlocal created_count, updated_count
        if norm_entity == "students":
            gc, sec = _resolve_class_and_section(school, norm["class_section_label"])
            Student.objects.create(
                school=school,
                branch=branch,
                created_by_id=actor_membership.user_id,
                updated_by_id=actor_membership.user_id,
                admission_number=norm["admission_number"],
                full_name=norm["full_name"],
                gender=norm["gender"],
                date_of_birth=norm["date_of_birth"],
                current_grade_class=gc,
                current_section=sec,
                class_section_label=norm["class_section_label"],
                current_roll_number=norm["current_roll_number"],
                house_name=norm["house_name"],
                primary_guardian_name=norm["primary_guardian_name"],
                guardian_phone=norm["guardian_phone"],
                guardian_email=norm["guardian_email"],
                city=norm["city"],
            )
            created_count += 1
            return "created"

        if norm_entity == "employees":
            create_kwargs = {
                "school": school,
                "branch": branch,
                "created_by_id": actor_membership.user_id,
                "updated_by_id": actor_membership.user_id,
                "employee_code": norm["employee_code"],
                "full_name": norm["full_name"],
                "designation_title": norm["designation_title"],
                "department_name": norm["department_name"],
                "primary_subject": norm["primary_subject"],
                "qualification": norm["qualification"],
                "phone": norm["phone"],
                "email": norm["email"],
                "base_salary_inr": norm["base_salary_inr"],
            }
            if norm["joining_date"] is not None:
                create_kwargs["joining_date"] = norm["joining_date"]
            StaffProfile.objects.create(**create_kwargs)
            created_count += 1
            return "created"

        # Books MUST flow through modules.library.services.save_catalogue_book
        book_id = norm.get("_existing_book_id")
        book_payload = {
            "isbn_or_code": norm["isbn_or_code"],
            "title": norm["title"],
            "author": norm["author"],
            "category": norm["category"],
            "total_copies": norm["total_copies"],
            "available_copies": norm["available_copies"],
        }
        save_catalogue_book(
            school=school,
            branch=branch,
            actor=actor_membership.user_id,
            data=book_payload,
            book_id=book_id,
        )
        if book_id:
            updated_count += 1
            return "updated"
        created_count += 1
        return "created"

    results_by_num = {r["row_number"]: r for r in results}

    if mode == "atomic":
        try:
            with transaction.atomic():
                for row_idx, norm in valid_items:
                    outcome = _persist_row(row_idx, norm)
                    results_by_num[row_idx]["status"] = outcome
        except DRFValidationError as exc:
            error_msgs = _flatten_drf_error(exc)
            if valid_items:
                failed_idx = valid_items[0][0]
                results_by_num[failed_idx]["status"] = "error"
                results_by_num[failed_idx]["errors"] = error_msgs
            return {
                "success": False,
                "entity": norm_entity,
                "dry_run": False,
                "mode": mode,
                "message": "Atomic import rolled back due to domain validation failure.",
                "total_rows": len(rows),
                "valid_count": 0,
                "created_count": 0,
                "updated_count": 0,
                "duplicate_count": duplicate_count,
                "error_count": max(1, error_count + 1),
                "rows": results,
            }, 400
    else:
        for row_idx, norm in valid_items:
            try:
                with transaction.atomic():
                    outcome = _persist_row(row_idx, norm)
                    results_by_num[row_idx]["status"] = outcome
            except DRFValidationError as exc:
                error_count += 1
                results_by_num[row_idx]["status"] = "error"
                results_by_num[row_idx]["errors"] = _flatten_drf_error(exc)
            except Exception as exc:
                error_count += 1
                results_by_num[row_idx]["status"] = "error"
                results_by_num[row_idx]["errors"] = [str(exc)]

    record_audit_event(
        school_id=school.id,
        tenant_id=school.tenant_id,
        actor_user_id=actor_membership.user_id,
        actor_name=actor_membership.user.full_name,
        actor_role_label=actor_membership.user_type,
        category="Settings",
        action=f"BULK_IMPORT_{norm_entity.upper()}",
        target_type=norm_entity,
        target_id=str(school.id),
        metadata={
            "mode": mode,
            "total_rows": len(rows),
            "created_count": created_count,
            "updated_count": updated_count,
            "duplicate_count": duplicate_count,
            "error_count": error_count,
        },
    )

    return {
        "success": True,
        "entity": norm_entity,
        "dry_run": False,
        "mode": mode,
        "total_rows": len(rows),
        "valid_count": len(valid_items),
        "created_count": created_count,
        "updated_count": updated_count,
        "duplicate_count": duplicate_count,
        "error_count": error_count,
        "rows": results,
    }, 201 if (created_count > 0 or updated_count > 0) else 200
