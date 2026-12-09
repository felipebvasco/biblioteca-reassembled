from django.conf import settings
from django.db import models
from django.utils.translation import gettext_lazy as _

from apps.core.br import UF_CHOICES, validate_cep, validate_cnpj, validate_phone


class Library(models.Model):
    """An independent library (tenant). Its staff, members and data are isolated from others."""

    name = models.CharField(_("name"), max_length=150)
    cnpj = models.CharField(_("CNPJ"), max_length=14, unique=True, validators=[validate_cnpj])
    phone = models.CharField(_("phone"), max_length=11, validators=[validate_phone])
    email = models.EmailField(_("contact email"))

    cep = models.CharField(_("CEP"), max_length=8, validators=[validate_cep])
    street = models.CharField(_("street"), max_length=200)
    number = models.CharField(_("number"), max_length=20)
    complement = models.CharField(_("complement"), max_length=100, blank=True)
    neighborhood = models.CharField(_("neighborhood"), max_length=100)
    city = models.CharField(_("city"), max_length=100)
    state = models.CharField(_("state"), max_length=2, choices=UF_CHOICES)

    # Soft delete: an inactive (suspended) library is hidden and its staff lose access.
    is_active = models.BooleanField(_("active"), default=True)
    created_at = models.DateTimeField(_("created at"), auto_now_add=True)
    updated_at = models.DateTimeField(_("updated at"), auto_now=True)

    class Meta:
        verbose_name = _("library")
        verbose_name_plural = _("libraries")
        ordering = ["name"]

    def __str__(self) -> str:
        return self.name


class StaffRole(models.TextChoices):
    OWNER = "owner", _("Owner")
    MANAGER = "manager", _("Manager")
    WORKER = "worker", _("Worker")


class LibraryStaff(models.Model):
    """A person's staff role in one library. At most one staff role per person per library."""

    library = models.ForeignKey(Library, on_delete=models.PROTECT, related_name="staff")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="staff_roles"
    )
    role = models.CharField(_("role"), max_length=10, choices=StaffRole.choices)
    is_active = models.BooleanField(_("active"), default=True)
    created_at = models.DateTimeField(_("created at"), auto_now_add=True)
    updated_at = models.DateTimeField(_("updated at"), auto_now=True)

    class Meta:
        verbose_name = _("staff member")
        verbose_name_plural = _("staff members")
        constraints = [
            models.UniqueConstraint(fields=["library", "user"], name="libraries_staff_unique"),
        ]

    def __str__(self) -> str:
        return f"{self.user} - {self.get_role_display()} @ {self.library}"


class LibraryMember(models.Model):
    """A visitor's membership in one library (a person can join several libraries)."""

    library = models.ForeignKey(Library, on_delete=models.PROTECT, related_name="members")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="memberships"
    )
    is_active = models.BooleanField(_("active"), default=True)
    joined_at = models.DateTimeField(_("joined at"), auto_now_add=True)
    left_at = models.DateTimeField(_("left at"), null=True, blank=True)

    class Meta:
        verbose_name = _("member")
        verbose_name_plural = _("members")
        constraints = [
            models.UniqueConstraint(fields=["library", "user"], name="libraries_member_unique"),
        ]

    def __str__(self) -> str:
        return f"{self.user} @ {self.library}"
