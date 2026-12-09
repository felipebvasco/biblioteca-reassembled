from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone
from django.utils.translation import gettext_lazy as _


class LoanSettings(models.Model):
    """A library's loan rules. Owners and managers change them on the settings page."""

    library = models.OneToOneField(
        "libraries.Library", on_delete=models.CASCADE, related_name="loan_settings"
    )
    loan_days = models.PositiveSmallIntegerField(
        _("loan length (days)"), default=7, validators=[MinValueValidator(1), MaxValueValidator(90)]
    )
    renewals_allowed = models.PositiveSmallIntegerField(
        _("renewals allowed"), default=1, validators=[MaxValueValidator(10)]
    )
    max_active = models.PositiveSmallIntegerField(
        _("items per member"), default=5, validators=[MinValueValidator(1), MaxValueValidator(50)]
    )
    pickup_days = models.PositiveSmallIntegerField(
        _("days to pick up a request"),
        default=1,
        validators=[MinValueValidator(1), MaxValueValidator(7)],
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = _("loan settings")
        verbose_name_plural = _("loan settings")

    def __str__(self) -> str:
        return str(self.library)


class LoanStatus(models.TextChoices):
    REQUESTED = "requested", _("Waiting for pickup")
    ACTIVE = "active", _("On loan")
    RETURNED = "returned", _("Returned")
    CANCELLED = "cancelled", _("Cancelled")
    EXPIRED = "expired", _("Not picked up")


def open_loan_q(prefix: str = "") -> models.Q:
    """Loans that hold a copy: on loan, or requested and still within the pickup window.

    A request past its window frees the copy at once, even before the daily command
    marks it as expired.
    """
    today = timezone.localdate()
    return models.Q(**{f"{prefix}status": LoanStatus.ACTIVE}) | models.Q(
        **{f"{prefix}status": LoanStatus.REQUESTED, f"{prefix}hold_until__gte": today}
    )


class Loan(models.Model):
    """A copy lent to a member: requested in the app, picked up at the counter, returned."""

    library = models.ForeignKey("libraries.Library", on_delete=models.PROTECT, related_name="loans")
    member = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="loans"
    )
    copy = models.ForeignKey("catalog.Copy", on_delete=models.PROTECT, related_name="loans")
    status = models.CharField(
        _("status"), max_length=10, choices=LoanStatus.choices, default=LoanStatus.REQUESTED
    )
    requested_at = models.DateTimeField(_("requested at"), auto_now_add=True)
    hold_until = models.DateField(_("pick up by"))
    picked_up_at = models.DateTimeField(_("picked up at"), null=True, blank=True)
    picked_up_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    due_date = models.DateField(_("due date"), null=True, blank=True)
    renewals = models.PositiveSmallIntegerField(_("renewals"), default=0)
    returned_at = models.DateTimeField(_("returned at"), null=True, blank=True)
    returned_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )
    closed_at = models.DateTimeField(_("cancelled or expired at"), null=True, blank=True)

    class Meta:
        verbose_name = _("loan")
        verbose_name_plural = _("loans")
        ordering = ["-requested_at"]
        indexes = [models.Index(fields=["library", "status"])]

    def __str__(self) -> str:
        return f"{self.copy} - {self.member}"

    @property
    def is_overdue(self) -> bool:
        return (
            self.status == LoanStatus.ACTIVE
            and self.due_date is not None
            and self.due_date < timezone.localdate()
        )
