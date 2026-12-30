"""
VidyaFloww Multi-School User Membership & User Types (7 Canonical Roles)
"""

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.utils import timezone

from common.models import TimestampedModel


class UserTier(models.TextChoices):
    PLATFORM = "platform", "Platform Tier"
    SCHOOL = "school", "School Tier"
    TEACHER = "teacher", "Teacher Tier"
    END_USER = "end_user", "End-User Tier"


class UserType(models.TextChoices):
    # Platform Tier (multi-school mode)
    PLATFORM_ADMIN = "PLATFORM_ADMIN", "Platform Admin"
    PLATFORM_EXECUTIVE = "PLATFORM_EXECUTIVE", "Platform Executive"
    # School Tier (single-school mode admin roles + always-enabled Principal)
    SCHOOL_ADMIN = "SCHOOL_ADMIN", "School Admin"
    SCHOOL_EXECUTIVE = "SCHOOL_EXECUTIVE", "School Executive"
    PRINCIPAL = "PRINCIPAL", "Principal"
    # Teacher Tier (authorization via StaffResponsibilityAssignment; can also hold SCHOOL_EXECUTIVE)
    TEACHER = "TEACHER", "Teacher"
    # End-User Tier
    STUDENT = "STUDENT", "Student"
    PARENT = "PARENT", "Parent"
    # Full-Access Showcase Tier
    DEMO = "DEMO", "Demo"


USER_TYPE_TIER_MAP = {
    UserType.PLATFORM_ADMIN: UserTier.PLATFORM,
    UserType.PLATFORM_EXECUTIVE: UserTier.PLATFORM,
    UserType.SCHOOL_ADMIN: UserTier.SCHOOL,
    UserType.SCHOOL_EXECUTIVE: UserTier.SCHOOL,
    UserType.PRINCIPAL: UserTier.SCHOOL,
    UserType.TEACHER: UserTier.TEACHER,
    UserType.STUDENT: UserTier.END_USER,
    UserType.PARENT: UserTier.END_USER,
    UserType.DEMO: UserTier.SCHOOL,
}


class Membership(TimestampedModel):
    """
    Links a platform User to a CustomerTenant and (for school/teacher/end-users) a specific School.
    A user may hold multiple Memberships across multiple roles (e.g. PLATFORM_ADMIN + SCHOOL_ADMIN,
    or TEACHER + SCHOOL_EXECUTIVE).
    """

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships")
    tenant = models.ForeignKey(
        "organizations.CustomerTenant", on_delete=models.CASCADE, related_name="memberships"
    )
    school = models.ForeignKey(
        "organizations.School",
        on_delete=models.CASCADE,
        related_name="memberships",
        null=True,
        blank=True,
    )
    default_branch = models.ForeignKey(
        "campuses.Branch",
        on_delete=models.SET_NULL,
        related_name="default_memberships",
        null=True,
        blank=True,
    )
    user_type = models.CharField(max_length=30, choices=UserType.choices, db_index=True)
    is_active = models.BooleanField(default=True)
    joined_at = models.DateTimeField(default=timezone.now)
    deactivated_at = models.DateTimeField(null=True, blank=True)
    preferences_json = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "core_membership"
        verbose_name = "Membership"
        verbose_name_plural = "Memberships"
        indexes = [
            models.Index(fields=["user", "is_active", "school"], name="idx_membership_user_act_sch"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "school", "user_type"],
                condition=Q(school__isnull=False),
                name="uq_membership_user_school_type",
            ),
            models.UniqueConstraint(
                fields=["user", "tenant", "user_type"],
                condition=Q(school__isnull=True),
                name="uq_membership_user_tenant_platform_type",
            ),
        ]

    def __str__(self):
        scope = self.school.short_code if self.school else f"TENANT:{self.tenant.slug}"
        return f"{self.user.full_name} [{self.user_type} @ {scope}]"
