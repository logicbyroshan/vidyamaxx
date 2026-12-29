"""
DRF Serializers for HR Masters, Geofence, Payroll Setup, Attendance Tracking & Reports.
"""

from decimal import Decimal
from rest_framework import serializers

from .models import (
    EmployeeLoanAdvance,
    GeofenceSetting,
    IncomeTaxSlab,
    LeaveAllotment,
    LeaveTypeMaster,
    MonthlyAmountSetting,
    ProfessionalTaxSlab,
    SalaryHeadMaster,
    SalaryStructureLine,
    SalaryStructureMaster,
    SalaryTypeMaster,
    ShiftAllotment,
    ShiftMaster,
    StaffAttendanceRegister,
    StaffProfile,
    StaffPunchLog,
    StatutoryPfEsicSetting,
)


class LeaveTypeMasterSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveTypeMaster
        fields = [
            "id",
            "code",
            "name",
            "is_paid",
            "annual_quota",
            "carry_forward",
            "max_carry_forward_days",
            "requires_approval",
            "description",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value):
        cleaned = (value or "").strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Leave type code is required.")
        return cleaned

    def validate_annual_quota(self, value):
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Annual quota cannot be negative.")
        return value


class ShiftMasterSerializer(serializers.ModelSerializer):
    class Meta:
        model = ShiftMaster
        fields = [
            "id",
            "code",
            "name",
            "start_time",
            "end_time",
            "grace_minutes",
            "half_day_minutes",
            "weekly_off_days",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value):
        cleaned = (value or "").strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Shift code is required.")
        return cleaned

    def validate_weekly_off_days(self, value):
        if value is None:
            return []
        if not isinstance(value, list):
            raise serializers.ValidationError("Weekly off days must be a list of weekday names.")
        return [str(d).strip() for d in value if str(d).strip()]


class SalaryTypeMasterSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalaryTypeMaster
        fields = [
            "id",
            "code",
            "name",
            "frequency",
            "basis",
            "description",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value):
        cleaned = (value or "").strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Salary type code is required.")
        return cleaned


class StaffBulkUpdateRowSerializer(serializers.Serializer):
    staff_id = serializers.UUIDField()
    department_name = serializers.CharField(max_length=120, required=False, allow_blank=False)
    designation_title = serializers.CharField(max_length=120, required=False, allow_blank=False)
    shift_id = serializers.UUIDField(required=False, allow_null=True)
    salary_type_id = serializers.UUIDField(required=False, allow_null=True)
    employment_status = serializers.ChoiceField(
        choices=StaffProfile.EmploymentStatus.choices, required=False
    )
    branch_id = serializers.UUIDField(required=False, allow_null=True)


class StaffBulkUpdateRequestSerializer(serializers.Serializer):
    mode = serializers.ChoiceField(choices=["preview", "apply"], default="preview")
    updates = StaffBulkUpdateRowSerializer(many=True, min_length=1)


class GeofenceSettingSerializer(serializers.ModelSerializer):
    branch_id = serializers.UUIDField(source="branch.id", read_only=True, allow_null=True)
    branch_name = serializers.SerializerMethodField()

    class Meta:
        model = GeofenceSetting
        fields = [
            "id",
            "branch_id",
            "branch_name",
            "office_name",
            "latitude",
            "longitude",
            "radius_meters",
            "enforce_geofence",
            "allow_field_tracking",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "branch_id", "branch_name", "created_at", "updated_at"]

    def get_branch_name(self, obj):
        return obj.branch.name if obj.branch else "All Branches / HQ"

    def validate_latitude(self, value):
        if value < Decimal("-90") or value > Decimal("90"):
            raise serializers.ValidationError("Latitude must be between -90 and 90.")
        return value

    def validate_longitude(self, value):
        if value < Decimal("-180") or value > Decimal("180"):
            raise serializers.ValidationError("Longitude must be between -180 and 180.")
        return value

    def validate_radius_meters(self, value):
        if value < 10 or value > 50000:
            raise serializers.ValidationError("Radius must be between 10 and 50,000 meters.")
        return value


class SalaryHeadMasterSerializer(serializers.ModelSerializer):
    class Meta:
        model = SalaryHeadMaster
        fields = [
            "id",
            "code",
            "name",
            "head_type",
            "calculation_type",
            "formula_base",
            "default_value",
            "taxable",
            "is_statutory",
            "sort_order",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_code(self, value):
        cleaned = (value or "").strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Salary head code is required.")
        return cleaned

    def validate_default_value(self, value):
        if value < Decimal("0.00"):
            raise serializers.ValidationError("Default value cannot be negative.")
        return value


class SalaryStructureLineInputSerializer(serializers.Serializer):
    salary_head_id = serializers.UUIDField()
    calculation_type = serializers.ChoiceField(choices=SalaryHeadMaster.CalculationType.choices)
    default_amount = serializers.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    percent = serializers.DecimalField(max_digits=6, decimal_places=2, default=Decimal("0.00"))
    sort_order = serializers.IntegerField(min_value=0, max_value=999, default=10)


class SalaryStructureLineSerializer(serializers.ModelSerializer):
    salary_head_id = serializers.UUIDField(source="salary_head.id", read_only=True)
    head_code = serializers.CharField(source="salary_head.code", read_only=True)
    head_name = serializers.CharField(source="salary_head.name", read_only=True)
    head_type = serializers.CharField(source="salary_head.head_type", read_only=True)

    class Meta:
        model = SalaryStructureLine
        fields = [
            "id",
            "salary_head_id",
            "head_code",
            "head_name",
            "head_type",
            "calculation_type",
            "default_amount",
            "percent",
            "sort_order",
        ]


class SalaryStructureMasterSerializer(serializers.ModelSerializer):
    salary_type_id = serializers.UUIDField(required=False, allow_null=True)
    salary_type_name = serializers.SerializerMethodField()
    lines = SalaryStructureLineSerializer(many=True, read_only=True)
    line_inputs = SalaryStructureLineInputSerializer(many=True, write_only=True, required=False)

    class Meta:
        model = SalaryStructureMaster
        fields = [
            "id",
            "code",
            "name",
            "salary_type_id",
            "salary_type_name",
            "description",
            "active",
            "lines",
            "line_inputs",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "salary_type_name", "lines", "created_at", "updated_at"]

    def get_salary_type_name(self, obj):
        return obj.salary_type.name if obj.salary_type else ""

    def validate_code(self, value):
        cleaned = (value or "").strip().upper()
        if not cleaned:
            raise serializers.ValidationError("Structure code is required.")
        return cleaned


class StatutoryPfEsicSettingSerializer(serializers.ModelSerializer):
    class Meta:
        model = StatutoryPfEsicSetting
        fields = [
            "id",
            "effective_from",
            "pf_enabled",
            "pf_employee_rate",
            "pf_employer_rate",
            "pf_wage_ceiling",
            "esic_enabled",
            "esic_employee_rate",
            "esic_employer_rate",
            "esic_wage_ceiling",
            "notes",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        for rate_field in ("pf_employee_rate", "pf_employer_rate", "esic_employee_rate", "esic_employer_rate"):
            val = attrs.get(rate_field)
            if val is not None and (val < Decimal("0") or val > Decimal("100")):
                raise serializers.ValidationError({rate_field: "Rate must be between 0 and 100."})
        return attrs


class IncomeTaxSlabSerializer(serializers.ModelSerializer):
    class Meta:
        model = IncomeTaxSlab
        fields = [
            "id",
            "financial_year",
            "regime",
            "effective_from",
            "min_income",
            "max_income",
            "rate_percent",
            "cess_percent",
            "standard_deduction",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        min_inc = attrs.get("min_income", getattr(self.instance, "min_income", Decimal("0")))
        max_inc = attrs.get("max_income", getattr(self.instance, "max_income", None))
        if min_inc < Decimal("0"):
            raise serializers.ValidationError({"min_income": "Minimum income cannot be negative."})
        if max_inc is not None and max_inc <= min_inc:
            raise serializers.ValidationError({"max_income": "Maximum income must exceed minimum income."})
        rate = attrs.get("rate_percent", getattr(self.instance, "rate_percent", Decimal("0")))
        if rate < Decimal("0") or rate > Decimal("100"):
            raise serializers.ValidationError({"rate_percent": "Rate must be between 0 and 100."})
        return attrs


class ProfessionalTaxSlabSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProfessionalTaxSlab
        fields = [
            "id",
            "state_name",
            "effective_from",
            "min_monthly_gross",
            "max_monthly_gross",
            "tax_amount",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        min_g = attrs.get("min_monthly_gross", getattr(self.instance, "min_monthly_gross", Decimal("0")))
        max_g = attrs.get("max_monthly_gross", getattr(self.instance, "max_monthly_gross", None))
        if min_g < Decimal("0"):
            raise serializers.ValidationError({"min_monthly_gross": "Minimum gross cannot be negative."})
        if max_g is not None and max_g <= min_g:
            raise serializers.ValidationError({"max_monthly_gross": "Maximum gross must exceed minimum gross."})
        tax = attrs.get("tax_amount", getattr(self.instance, "tax_amount", Decimal("0")))
        if tax < Decimal("0"):
            raise serializers.ValidationError({"tax_amount": "Tax amount cannot be negative."})
        return attrs


class StatutoryPreviewSerializer(serializers.Serializer):
    monthly_basic = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0"))
    monthly_gross = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0"))
    financial_year = serializers.CharField(max_length=20, required=False, default="2026-27")
    regime = serializers.ChoiceField(choices=IncomeTaxSlab.Regime.choices, default=IncomeTaxSlab.Regime.NEW)
    state_name = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")


class EmployeeLoanAdvanceSerializer(serializers.ModelSerializer):
    staff_id = serializers.UUIDField(required=True)
    employee_code = serializers.CharField(source="staff.employee_code", read_only=True)
    staff_name = serializers.CharField(source="staff.full_name", read_only=True)
    department_name = serializers.CharField(source="staff.department_name", read_only=True)
    monthly_installment = serializers.DecimalField(max_digits=12, decimal_places=2, required=False)

    class Meta:
        model = EmployeeLoanAdvance
        fields = [
            "id",
            "staff_id",
            "employee_code",
            "staff_name",
            "department_name",
            "loan_type",
            "reference_code",
            "principal_amount",
            "tenure_months",
            "monthly_installment",
            "recovered_amount",
            "balance_amount",
            "disbursed_date",
            "status",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "employee_code",
            "staff_name",
            "department_name",
            "recovered_amount",
            "balance_amount",
            "created_at",
            "updated_at",
        ]

    def validate_principal_amount(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Principal amount must be greater than zero.")
        return value

    def validate_tenure_months(self, value):
        if value < 1 or value > 240:
            raise serializers.ValidationError("Tenure must be between 1 and 240 months.")
        return value


class LoanRepaymentSerializer(serializers.Serializer):
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal("0.01"))
    notes = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")


class MonthlyAmountSettingSerializer(serializers.ModelSerializer):
    staff_id = serializers.UUIDField(required=True)
    salary_head_id = serializers.UUIDField(required=False, allow_null=True)
    employee_code = serializers.CharField(source="staff.employee_code", read_only=True)
    staff_name = serializers.CharField(source="staff.full_name", read_only=True)
    head_name = serializers.SerializerMethodField()

    class Meta:
        model = MonthlyAmountSetting
        fields = [
            "id",
            "staff_id",
            "employee_code",
            "staff_name",
            "salary_head_id",
            "head_name",
            "period_year",
            "period_month",
            "item_type",
            "label",
            "amount_inr",
            "notes",
            "active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "employee_code", "staff_name", "head_name", "created_at", "updated_at"]

    def get_head_name(self, obj):
        return obj.salary_head.name if obj.salary_head else ""

    def validate_period_year(self, value):
        if not (2000 <= value <= 2100):
            raise serializers.ValidationError("Period year must be between 2000 and 2100.")
        return value

    def validate_period_month(self, value):
        if not (1 <= value <= 12):
            raise serializers.ValidationError("Period month must be between 1 and 12.")
        return value

    def validate_amount_inr(self, value):
        if value <= Decimal("0.00"):
            raise serializers.ValidationError("Amount must be greater than zero.")
        return value


class LeaveAllotmentSerializer(serializers.ModelSerializer):
    staff_id = serializers.UUIDField(required=True)
    leave_type_id = serializers.UUIDField(required=True)
    employee_code = serializers.CharField(source="staff.employee_code", read_only=True)
    staff_name = serializers.CharField(source="staff.full_name", read_only=True)
    leave_type_code = serializers.CharField(source="leave_type.code", read_only=True)
    leave_type_name = serializers.CharField(source="leave_type.name", read_only=True)
    remaining_days = serializers.DecimalField(max_digits=6, decimal_places=2, read_only=True)

    class Meta:
        model = LeaveAllotment
        fields = [
            "id",
            "staff_id",
            "employee_code",
            "staff_name",
            "leave_type_id",
            "leave_type_code",
            "leave_type_name",
            "session_label",
            "allocated_days",
            "carried_forward_days",
            "used_days",
            "remaining_days",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "employee_code",
            "staff_name",
            "leave_type_code",
            "leave_type_name",
            "remaining_days",
            "created_at",
            "updated_at",
        ]


class ShiftAllotmentSerializer(serializers.ModelSerializer):
    staff_id = serializers.UUIDField(required=True)
    shift_id = serializers.UUIDField(required=True)
    employee_code = serializers.CharField(source="staff.employee_code", read_only=True)
    staff_name = serializers.CharField(source="staff.full_name", read_only=True)
    shift_code = serializers.CharField(source="shift.code", read_only=True)
    shift_name = serializers.CharField(source="shift.name", read_only=True)
    shift_start = serializers.TimeField(source="shift.start_time", read_only=True)
    shift_end = serializers.TimeField(source="shift.end_time", read_only=True)

    class Meta:
        model = ShiftAllotment
        fields = [
            "id",
            "staff_id",
            "employee_code",
            "staff_name",
            "shift_id",
            "shift_code",
            "shift_name",
            "shift_start",
            "shift_end",
            "effective_from",
            "effective_to",
            "active",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "employee_code",
            "staff_name",
            "shift_code",
            "shift_name",
            "shift_start",
            "shift_end",
            "created_at",
            "updated_at",
        ]

    def validate(self, attrs):
        eff_from = attrs.get("effective_from", getattr(self.instance, "effective_from", None))
        eff_to = attrs.get("effective_to", getattr(self.instance, "effective_to", None))
        if eff_from and eff_to and eff_to < eff_from:
            raise serializers.ValidationError({"effective_to": "End date cannot be earlier than start date."})
        return attrs


class StaffPunchLogSerializer(serializers.ModelSerializer):
    staff_id = serializers.UUIDField(required=False)
    employee_code = serializers.CharField(source="staff.employee_code", read_only=True)
    staff_name = serializers.CharField(source="staff.full_name", read_only=True)
    department_name = serializers.CharField(source="staff.department_name", read_only=True)

    class Meta:
        model = StaffPunchLog
        fields = [
            "id",
            "staff_id",
            "employee_code",
            "staff_name",
            "department_name",
            "attendance_date",
            "punch_type",
            "punched_at",
            "source",
            "latitude",
            "longitude",
            "distance_meters",
            "geofence_status",
            "field_visit_notes",
            "is_verified",
            "verified_by_id",
            "verified_by_name",
            "verified_at",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "employee_code",
            "staff_name",
            "department_name",
            "distance_meters",
            "geofence_status",
            "is_verified",
            "verified_by_id",
            "verified_by_name",
            "verified_at",
            "created_at",
        ]


class StaffAttendanceRegisterSerializer(serializers.ModelSerializer):
    staff_id = serializers.UUIDField(required=True)
    shift_id = serializers.UUIDField(required=False, allow_null=True)
    employee_code = serializers.CharField(source="staff.employee_code", read_only=True)
    staff_name = serializers.CharField(source="staff.full_name", read_only=True)
    department_name = serializers.CharField(source="staff.department_name", read_only=True)
    shift_name = serializers.SerializerMethodField()

    class Meta:
        model = StaffAttendanceRegister
        fields = [
            "id",
            "staff_id",
            "employee_code",
            "staff_name",
            "department_name",
            "attendance_date",
            "status",
            "shift_id",
            "shift_name",
            "check_in_time",
            "check_out_time",
            "source",
            "is_verified",
            "verified_by_id",
            "verified_by_name",
            "verified_at",
            "remarks",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "employee_code",
            "staff_name",
            "department_name",
            "shift_name",
            "is_verified",
            "verified_by_id",
            "verified_by_name",
            "verified_at",
            "created_at",
            "updated_at",
        ]

    def get_shift_name(self, obj):
        return obj.shift.name if obj.shift else ""
