"""
VidyaFloww Canonical User Identity Model
"""

import secrets
from string import ascii_uppercase, digits

from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import IntegrityError, models, router, transaction
from django.utils import timezone

from common.models import TimestampedModel
from common.validators import normalize_indian_phone


class UserManager(BaseUserManager):
    """Custom manager supporting email or Indian mobile authentication."""

    def _normalize_inputs(self, email=None, phone=None):
        clean_email = self.normalize_email(email).lower() if email else None
        clean_phone = normalize_indian_phone(phone) if phone else None
        return clean_email, clean_phone

    def create_user(self, email=None, phone=None, password=None, full_name="", **extra_fields):
        clean_email, clean_phone = self._normalize_inputs(email=email, phone=phone)
        user = self.model(
            email=clean_email,
            phone=clean_phone,
            full_name=full_name.strip(),
            **extra_fields,
        )
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save(using=self._db)
        return user

    def create_superuser(self, email, password=None, full_name="Platform Root", **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("is_active", True)
        extra_fields.setdefault("is_verified", True)
        if not extra_fields.get("is_staff") or not extra_fields.get("is_superuser"):
            raise ValueError("Superuser must have is_staff=True and is_superuser=True.")
        return self.create_user(email=email, password=password, full_name=full_name, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin, TimestampedModel):
    """
    Platform-wide single identity record.
    A user may hold multiple school memberships across tenants via `core_users.Membership`.
    """

    email = models.EmailField(unique=True, null=True, blank=True, db_index=True)
    phone = models.CharField(max_length=20, unique=True, null=True, blank=True, db_index=True)
    erp_id = models.CharField(max_length=11, unique=True, editable=False)
    username = models.CharField(max_length=11, unique=True, editable=False)
    full_name = models.CharField(max_length=150)
    hindi_name = models.CharField(max_length=150, blank=True, default="")
    date_of_birth = models.DateField(null=True, blank=True)
    avatar_url = models.URLField(blank=True, default="")

    is_verified = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)  # Django admin site access only
    date_joined = models.DateTimeField(default=timezone.now)
    password_changed_at = models.DateTimeField(null=True, blank=True)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        db_table = "core_accounts_user"
        verbose_name = "User"
        verbose_name_plural = "Users"

    def save(self, *args, **kwargs):
        if not self._state.adding or (self.erp_id and self.username):
            return super().save(*args, **kwargs)

        database = kwargs.get("using") or router.db_for_write(type(self), instance=self)
        for _ in range(32):
            suffix = "".join(secrets.choice(ascii_uppercase + digits) for _ in range(4))
            self.erp_id = f"ERP2026{suffix}"
            self.username = f"erpuser{suffix.lower()}"
            try:
                with transaction.atomic(using=database):
                    return super().save(*args, **kwargs)
            except IntegrityError:
                if not type(self).objects.using(database).filter(erp_id=self.erp_id).exists():
                    raise
        raise RuntimeError("Unable to allocate a unique ERP login identifier.")

    def __str__(self):
        return f"{self.full_name} ({self.email or self.phone or self.erp_id})"
