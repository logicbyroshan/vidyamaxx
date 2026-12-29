"""
Domain services for Examinations parity workflows:
- Copy Prior Exam Setup (atomic + dry-run)
- Formula Validation & Consolidated Result Calculation
- Dynamic Consolidation
"""

from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from django.db import transaction
from rest_framework.exceptions import ValidationError

from modules.students.models import Student
from .models import (
    ConsolidatedResultRun,
    ExamDateSheetEntry,
    ExamGradingScale,
    ExaminationCycle,
    ExamPaperScheme,
    ResultDivision,
    ResultFormula,
    StudentExamMark,
)


def _to_decimal(val, default="0") -> Decimal:
    try:
        return Decimal(str(val if val not in (None, "") else default))
    except (InvalidOperation, ValueError):
        return Decimal(default)


def _round_value(val: Decimal, mode: str) -> Decimal:
    if mode == ResultFormula.RoundingMode.NEAREST_INT:
        return val.quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    if mode == ResultFormula.RoundingMode.ONE_DECIMAL:
        return val.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)
    if mode == ResultFormula.RoundingMode.TWO_DECIMAL:
        return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return val


def validate_formula_components(
    *, school, components, aggregation_mode: str, best_of_count: int = 1
) -> list[dict]:
    if not isinstance(components, list) or len(components) == 0:
        raise ValidationError({"components_json": "Provide at least one exam cycle component."})

    normalized: list[dict] = []
    seen_ids: set[str] = set()
    total_weight = Decimal("0")

    for idx, comp in enumerate(components):
        if not isinstance(comp, dict):
            raise ValidationError({"components_json": f"Component #{idx + 1} must be an object."})
        exam_id = str(comp.get("examination_id") or "").strip()
        if not exam_id:
            raise ValidationError({"components_json": f"Component #{idx + 1} is missing examination_id."})
        if exam_id in seen_ids:
            raise ValidationError({"components_json": f"Duplicate examination cycle in component #{idx + 1}."})
        seen_ids.add(exam_id)
        try:
            weight = Decimal(str(comp.get("weight_pct", 0)))
        except (InvalidOperation, ValueError):
            raise ValidationError({"components_json": f"Invalid weight_pct in component #{idx + 1}."})
        if weight < 0 or weight > 100:
            raise ValidationError({"components_json": f"Weight in component #{idx + 1} must be between 0 and 100."})
        total_weight += weight
        normalized.append(
            {
                "examination_id": exam_id,
                "label": str(comp.get("label") or "").strip()[:80],
                "weight_pct": float(weight),
            }
        )

    existing_cycles = {
        str(c.id): c.name
        for c in ExaminationCycle.objects.for_school(school.id).filter(id__in=list(seen_ids))
    }
    missing = [cid for cid in seen_ids if cid not in existing_cycles]
    if missing:
        raise ValidationError(
            {"components_json": "One or more referenced exam cycles do not belong to this school."}
        )
    for item in normalized:
        if not item["label"]:
            item["label"] = existing_cycles[item["examination_id"]]

    if aggregation_mode == ResultFormula.AggregationMode.WEIGHTED_AVG:
        if abs(total_weight - Decimal("100")) > Decimal("0.01"):
            raise ValidationError(
                {
                    "components_json": f"Component weights must sum to 100 for weighted_avg mode (got {total_weight})."
                }
            )
    elif aggregation_mode == ResultFormula.AggregationMode.BEST_OF:
        if best_of_count < 1 or best_of_count > len(normalized):
            raise ValidationError(
                {"best_of_count": f"best_of_count must be between 1 and {len(normalized)}."}
            )
    return normalized


def compute_grade(pct: Decimal, bands: list[dict]) -> str:
    sorted_bands = sorted(bands, key=lambda b: float(b.get("minPct", b.get("min_pct", 0))), reverse=True)
    pct_f = float(pct)
    for band in sorted_bands:
        if pct_f >= float(band.get("minPct", band.get("min_pct", 0))):
            return str(band.get("grade") or "")
    return str(sorted_bands[-1].get("grade") if sorted_bands else ("A1" if pct_f >= 90 else "E"))


def compute_division(pct: Decimal, divisions: list[ResultDivision]) -> str:
    for div in divisions:
        if div.min_pct <= pct <= div.max_pct:
            return div.name
    return ""


def calculate_consolidation(
    *,
    school,
    branch_id,
    components: list[dict],
    aggregation_mode: str = ResultFormula.AggregationMode.WEIGHTED_AVG,
    best_of_count: int = 1,
    passing_pct: Decimal = Decimal("33.00"),
    rounding_mode: str = ResultFormula.RoundingMode.TWO_DECIMAL,
    class_section_label: str = "",
    subject_codes: list[str] | None = None,
) -> dict:
    exam_ids = [c["examination_id"] for c in components]
    weight_map = {c["examination_id"]: Decimal(str(c["weight_pct"])) for c in components}

    marks_qs = (
        StudentExamMark.objects.for_school(school.id)
        .for_branch(branch_id)
        .filter(examination_id__in=exam_ids)
    )
    if class_section_label:
        marks_qs = marks_qs.filter(class_section_label__iexact=class_section_label)
    if subject_codes:
        marks_qs = marks_qs.filter(subject_code__in=subject_codes)

    scale_row = ExamGradingScale.objects.filter(school=school).first()
    bands = (scale_row.bands_json if scale_row and scale_row.bands_json else [
        {"grade": "A1", "minPct": 91},
        {"grade": "A2", "minPct": 81},
        {"grade": "B1", "minPct": 71},
        {"grade": "B2", "minPct": 61},
        {"grade": "C1", "minPct": 51},
        {"grade": "C2", "minPct": 41},
        {"grade": "D", "minPct": 33},
        {"grade": "E", "minPct": 0},
    ])
    divisions = list(ResultDivision.objects.for_school(school.id).filter(is_active=True).order_by("-min_pct"))

    # Group by student (admission_number) -> subject_code -> exam_id -> mark
    students_meta: dict[str, dict] = {}
    subjects_meta: dict[str, str] = {}
    grid: dict[str, dict[str, dict[str, StudentExamMark]]] = {}

    for m in marks_qs:
        adm = m.admission_number
        students_meta.setdefault(
            adm,
            {
                "student_id": str(m.student_id) if m.student_id else None,
                "admission_number": adm,
                "student_name": m.student_name,
                "class_section_label": m.class_section_label,
            },
        )
        subjects_meta[m.subject_code] = m.subject_name
        grid.setdefault(adm, {}).setdefault(m.subject_code, {})[str(m.examination_id)] = m

    rows: list[dict] = []
    pass_count = 0
    pct_sum = Decimal("0")

    for adm, meta in students_meta.items():
        subject_scores: dict[str, dict] = {}
        overall_obtained = Decimal("0")
        overall_max = Decimal("0")
        all_subjects_passed = True

        for scode in sorted(subjects_meta.keys()):
            by_exam = grid[adm].get(scode, {})
            if not by_exam:
                continue

            if aggregation_mode == ResultFormula.AggregationMode.SUM:
                obt = sum((Decimal("0") if m.is_absent else m.total_marks for m in by_exam.values()), Decimal("0"))
                mx = sum((m.max_total_marks for m in by_exam.values()), Decimal("0"))
                pct = (obt / mx * Decimal("100")) if mx > 0 else Decimal("0")
            elif aggregation_mode == ResultFormula.AggregationMode.BEST_OF:
                scored_pcts = []
                for m in by_exam.values():
                    p = (Decimal("0") if m.is_absent else (m.total_marks / m.max_total_marks * Decimal("100"))) if m.max_total_marks > 0 else Decimal("0")
                    scored_pcts.append((p, Decimal("0") if m.is_absent else m.total_marks, m.max_total_marks))
                scored_pcts.sort(key=lambda x: x[0], reverse=True)
                chosen = scored_pcts[:best_of_count]
                pct = sum((x[0] for x in chosen), Decimal("0")) / Decimal(len(chosen))
                obt = pct
                mx = Decimal("100")
            else:
                # weighted_avg
                total_w = Decimal("0")
                weighted_pct = Decimal("0")
                for eid in exam_ids:
                    w = weight_map[eid]
                    m = by_exam.get(eid)
                    if m is None:
                        continue
                    total_w += w
                    if m.max_total_marks > 0 and not m.is_absent:
                        weighted_pct += (m.total_marks / m.max_total_marks) * Decimal("100") * (w / Decimal("100"))
                if total_w > 0 and total_w < Decimal("100"):
                    # Normalize only across available exams if student missing one cycle
                    pct = weighted_pct * (Decimal("100") / total_w)
                else:
                    pct = weighted_pct
                obt = pct
                mx = Decimal("100")

            pct_r = _round_value(pct, rounding_mode)
            obt_r = _round_value(obt, rounding_mode)
            mx_r = _round_value(mx, rounding_mode)
            subj_pass = pct_r >= passing_pct
            if not subj_pass:
                all_subjects_passed = False
            cycle_breakdown = {
                eid: (
                    "AB"
                    if by_exam[eid].is_absent
                    else float(by_exam[eid].total_marks)
                )
                if eid in by_exam
                else None
                for eid in exam_ids
            }
            subject_scores[scode] = {
                "subject_code": scode,
                "subject_name": subjects_meta[scode],
                "obtained": float(obt_r),
                "max": float(mx_r),
                "pct": float(pct_r),
                "grade": compute_grade(pct_r, bands),
                "passed": subj_pass,
                "cycles": cycle_breakdown,
            }
            overall_obtained += obt_r
            overall_max += mx_r

        overall_pct = (
            _round_value((overall_obtained / overall_max) * Decimal("100"), rounding_mode)
            if overall_max > 0
            else Decimal("0")
        )
        passed = bool(subject_scores) and overall_pct >= passing_pct and all_subjects_passed
        if passed:
            pass_count += 1
        pct_sum += overall_pct

        rows.append(
            {
                **meta,
                "subjects": subject_scores,
                "overall_obtained": float(overall_obtained),
                "overall_max": float(overall_max),
                "overall_pct": float(overall_pct),
                "grade": compute_grade(overall_pct, bands),
                "division": compute_division(overall_pct, divisions),
                "status": "Pass" if passed else "Fail",
                "rank": 0,
            }
        )

    rows.sort(key=lambda r: r["overall_pct"], reverse=True)
    for idx, row in enumerate(rows):
        if idx > 0 and row["overall_pct"] == rows[idx - 1]["overall_pct"]:
            row["rank"] = rows[idx - 1]["rank"]
        else:
            row["rank"] = idx + 1

    total_students = len(rows)
    summary = {
        "total_students": total_students,
        "pass_count": pass_count,
        "fail_count": total_students - pass_count,
        "pass_pct": float(_round_value((Decimal(pass_count) / Decimal(total_students)) * 100, "two_decimal"))
        if total_students
        else 0.0,
        "average_pct": float(_round_value(pct_sum / Decimal(total_students), "two_decimal"))
        if total_students
        else 0.0,
        "highest_pct": rows[0]["overall_pct"] if rows else 0.0,
        "subjects": [{"code": k, "name": v} for k, v in sorted(subjects_meta.items())],
        "cycles": components,
        "aggregation_mode": aggregation_mode,
    }
    return {"results": rows, "summary": summary}


@transaction.atomic
def copy_prior_exam_setup(
    *,
    school,
    branch,
    actor_user_id,
    source_cycle: ExaminationCycle,
    target_cycle: ExaminationCycle,
    copy_date_sheet: bool = True,
    copy_paper_scheme: bool = True,
    overwrite_existing: bool = False,
    dry_run: bool = False,
) -> dict:
    if source_cycle.id == target_cycle.id:
        raise ValidationError({"target_cycle_id": "Source and target exam cycles must be different."})
    if source_cycle.school_id != school.id or target_cycle.school_id != school.id:
        raise ValidationError({"source_cycle_id": "Both exam cycles must belong to the active school."})
    if target_cycle.is_marks_locked and not dry_run:
        raise ValidationError({"target_cycle_id": "Target exam cycle is locked."})

    summary = {
        "dry_run": dry_run,
        "source_cycle": {"id": str(source_cycle.id), "code": source_cycle.code, "name": source_cycle.name},
        "target_cycle": {"id": str(target_cycle.id), "code": target_cycle.code, "name": target_cycle.name},
        "date_sheet_to_copy": 0,
        "date_sheet_copied": 0,
        "date_sheet_skipped": 0,
        "paper_schemes_to_copy": 0,
        "paper_schemes_copied": 0,
        "paper_schemes_skipped": 0,
        "diff_items": [],
    }

    if copy_date_sheet:
        src_ds = list(ExamDateSheetEntry.objects.for_school(school.id).filter(examination=source_cycle))
        summary["date_sheet_to_copy"] = len(src_ds)
        if not dry_run and overwrite_existing:
            ExamDateSheetEntry.objects.for_school(school.id).filter(examination=target_cycle).delete()
        existing_keys = set(
            ExamDateSheetEntry.objects.for_school(school.id)
            .filter(examination=target_cycle)
            .values_list("class_section_label", "subject_name")
        )
        for entry in src_ds:
            key = (entry.class_section_label, entry.subject_name)
            exists_in_target = key in existing_keys
            if not overwrite_existing and exists_in_target:
                summary["date_sheet_skipped"] += 1
                summary["diff_items"].append({
                    "type": "date_sheet",
                    "class_section_label": entry.class_section_label,
                    "subject": entry.subject_name,
                    "details": f"{entry.start_time}-{entry.end_time}" + (f" · {entry.room}" if entry.room else ""),
                    "action": "skip",
                })
                continue
            summary["diff_items"].append({
                "type": "date_sheet",
                "class_section_label": entry.class_section_label,
                "subject": entry.subject_name,
                "details": f"{entry.start_time}-{entry.end_time}" + (f" · {entry.room}" if entry.room else ""),
                "action": "overwrite" if exists_in_target else "create",
            })
            if not dry_run:
                ExamDateSheetEntry.objects.create(
                    school=school,
                    branch=target_cycle.branch or branch,
                    examination=target_cycle,
                    class_section_label=entry.class_section_label,
                    subject_name=entry.subject_name,
                    exam_date=target_cycle.start_date,
                    start_time=entry.start_time,
                    end_time=entry.end_time,
                    room=entry.room,
                    created_by_id=actor_user_id,
                )
            summary["date_sheet_copied"] += 1

    if copy_paper_scheme:
        src_ps = list(ExamPaperScheme.objects.for_school(school.id).filter(examination=source_cycle))
        # Fallback: derive scheme entries from source cycle marks if no explicit paper scheme exists
        derived_from_marks: list[dict] = []
        if not src_ps:
            seen_pairs: set[tuple[str, str]] = set()
            for m in StudentExamMark.objects.for_school(school.id).filter(examination=source_cycle):
                pair = (m.class_section_label, m.subject_code)
                if pair in seen_pairs:
                    continue
                seen_pairs.add(pair)
                derived_from_marks.append(
                    {
                        "class_section_label": m.class_section_label,
                        "subject_code": m.subject_code,
                        "subject_name": m.subject_name,
                        "max_theory_marks": m.max_theory_marks,
                        "max_practical_marks": m.max_practical_marks,
                        "pass_marks": Decimal("33.00"),
                        "sort_order": len(derived_from_marks) + 1,
                    }
                )
        items = src_ps if src_ps else derived_from_marks
        summary["paper_schemes_to_copy"] = len(items)
        if not dry_run and overwrite_existing:
            ExamPaperScheme.objects.for_school(school.id).filter(examination=target_cycle).delete()
        existing_ps = set(
            ExamPaperScheme.objects.for_school(school.id)
            .filter(examination=target_cycle)
            .values_list("class_section_label", "subject_code")
        )
        for item in items:
            if isinstance(item, ExamPaperScheme):
                vals = {
                    "class_section_label": item.class_section_label,
                    "subject_code": item.subject_code,
                    "subject_name": item.subject_name,
                    "max_theory_marks": item.max_theory_marks,
                    "max_practical_marks": item.max_practical_marks,
                    "pass_marks": item.pass_marks,
                    "sort_order": item.sort_order,
                }
            else:
                vals = item
            key = (vals["class_section_label"], vals["subject_code"])
            exists_in_target = key in existing_ps
            ps_details = f"T:{vals['max_theory_marks']} + P:{vals['max_practical_marks']} (Pass:{vals['pass_marks']})"
            if not overwrite_existing and exists_in_target:
                summary["paper_schemes_skipped"] += 1
                summary["diff_items"].append({
                    "type": "paper_scheme",
                    "class_section_label": vals["class_section_label"],
                    "subject": f"{vals['subject_code']} — {vals['subject_name']}",
                    "details": ps_details,
                    "action": "skip",
                })
                continue
            summary["diff_items"].append({
                "type": "paper_scheme",
                "class_section_label": vals["class_section_label"],
                "subject": f"{vals['subject_code']} — {vals['subject_name']}",
                "details": ps_details,
                "action": "overwrite" if exists_in_target else "create",
            })
            if not dry_run:
                ExamPaperScheme.objects.update_or_create(
                    examination=target_cycle,
                    class_section_label=vals["class_section_label"],
                    subject_code=vals["subject_code"],
                    defaults={
                        "school": school,
                        "branch": target_cycle.branch or branch,
                        "subject_name": vals["subject_name"],
                        "max_theory_marks": vals["max_theory_marks"],
                        "max_practical_marks": vals["max_practical_marks"],
                        "pass_marks": vals["pass_marks"],
                        "sort_order": vals["sort_order"],
                        "created_by_id": actor_user_id,
                        "updated_by_id": actor_user_id,
                    },
                )
            summary["paper_schemes_copied"] += 1

    return summary
