"""Loan rules: request in the app, pick up at the counter, renew online, return."""

from django.db import transaction
from django.utils import timezone
from django.utils.formats import date_format
from django.utils.translation import gettext as _

from apps.catalog.models import Book, ConditionSource, Copy, CopyCondition, Issue
from apps.catalog.serializers import is_age_restricted
from apps.catalog.services import record_condition
from apps.libraries.models import Library, LibraryMember
from apps.libraries.services import RuleViolation

from .dates import add_days
from .models import Loan, LoanSettings, LoanStatus, open_loan_q


def settings_for(library: Library) -> LoanSettings:
    rules, _created = LoanSettings.objects.get_or_create(library=library)
    return rules


def open_loans(member, library: Library):
    return Loan.objects.filter(member=member, library=library).filter(open_loan_q())


def overdue_loans(member, library: Library):
    return Loan.objects.filter(
        member=member,
        library=library,
        status=LoanStatus.ACTIVE,
        due_date__lt=timezone.localdate(),
    )


def _check_member_can_borrow(member, library: Library, rules: LoanSettings) -> None:
    if not LibraryMember.objects.filter(library=library, user=member, is_active=True).exists():
        raise RuleViolation("not_member", _("Join this library to borrow from it."))
    if overdue_loans(member, library).exists():
        raise RuleViolation(
            "overdue",
            _("Return your overdue items first. Then you can borrow and renew again."),
        )
    if open_loans(member, library).count() >= rules.max_active:
        raise RuleViolation(
            "limit_reached",
            _(
                "You already have %(count)d items borrowed or waiting for pickup, "
                "this library's limit."
            )
            % {"count": rules.max_active},
        )


@transaction.atomic
def request_loan(member, item: Book | Issue) -> Loan:
    """Hold an available copy for the member until the end of the pickup window."""
    if isinstance(item, Issue):
        library, rated, active = (
            item.magazine.library,
            item.magazine,
            (item.is_active and item.magazine.is_active),
        )
        copies = Copy.objects.filter(issue=item)
    else:
        library, rated, active = item.library, item, item.is_active
        copies = Copy.objects.filter(book=item)
    # Lock the library: concurrent requests for its last copy are served one at a time.
    Library.objects.select_for_update().get(pk=library.pk)
    rules = settings_for(library)
    if not active:
        raise RuleViolation("unavailable", _("This item is no longer in the catalog."))
    if is_age_restricted(member, rated):
        raise RuleViolation("age_restricted", _("This item is not available for your age."))
    _check_member_can_borrow(member, library, rules)
    if open_loans(member, library).filter(copy__in=copies).exists():
        raise RuleViolation(
            "already_borrowed", _("You already have this item borrowed or waiting for pickup.")
        )
    copy = (
        copies.filter(is_active=True, condition=CopyCondition.GOOD)
        .exclude(pk__in=Loan.objects.filter(open_loan_q()).values("copy_id"))
        .order_by("registration_number")
        .first()
    )
    if copy is None:
        raise RuleViolation("no_copy", _("No copy is available right now."))
    today = timezone.localdate()
    return Loan.objects.create(
        library=library,
        member=member,
        copy=copy,
        hold_until=add_days(today, rules.pickup_days),
    )


def _get_open(loan_id: int, library: Library, status: str) -> Loan:
    loan = (
        Loan.objects.select_for_update()
        .select_related("copy")
        .filter(pk=loan_id, library=library)
        .first()
    )
    if loan is None:
        raise Loan.DoesNotExist
    # A request past its window no longer holds the copy (open_loan_q); the daily command
    # marks it expired. Not saved here: the error would roll the change back anyway.
    if loan.status == LoanStatus.REQUESTED and loan.hold_until < timezone.localdate():
        raise RuleViolation("expired", _("This request was not picked up in time and has expired."))
    if loan.status != status:
        raise RuleViolation("wrong_status", _("This loan can no longer be changed this way."))
    return loan


@transaction.atomic
def confirm_pickup(loan_id: int, library: Library, *, by, condition: str, notes: str = "") -> Loan:
    loan = _get_open(loan_id, library, LoanStatus.REQUESTED)
    rules = settings_for(library)
    today = timezone.localdate()
    loan.status = LoanStatus.ACTIVE
    loan.picked_up_at = timezone.now()
    loan.picked_up_by = by
    loan.due_date = add_days(today, rules.loan_days)
    loan.save(update_fields=["status", "picked_up_at", "picked_up_by", "due_date"])
    record_condition(
        loan.copy, condition, source=ConditionSource.PICKUP, by=by, loan=loan, notes=notes
    )
    return loan


@transaction.atomic
def renew(loan_id: int, member) -> Loan:
    """Members renew online, before the due date (on the due date itself is fine)."""
    loan = Loan.objects.select_for_update().filter(pk=loan_id, member=member).first()
    if loan is None:
        raise Loan.DoesNotExist
    if loan.status != LoanStatus.ACTIVE:
        raise RuleViolation("wrong_status", _("Only items on loan can be renewed."))
    rules = settings_for(loan.library)
    if loan.is_overdue:
        raise RuleViolation(
            "past_due",
            _("The due date has passed: return the item to the library. It can be borrowed again."),
        )
    if overdue_loans(member, loan.library).exists():
        raise RuleViolation(
            "overdue",
            _("Return your overdue items first. Then you can borrow and renew again."),
        )
    if loan.renewals >= rules.renewals_allowed:
        raise RuleViolation(
            "no_renewals_left",
            _("This loan cannot be renewed again. Return it by %(date)s.")
            % {"date": date_format(loan.due_date, "SHORT_DATE_FORMAT")},
        )
    loan.renewals += 1
    loan.due_date = add_days(loan.due_date, rules.loan_days)
    loan.save(update_fields=["renewals", "due_date"])
    return loan


@transaction.atomic
def register_return(loan_id: int, library: Library, *, by, condition: str, notes: str = "") -> Loan:
    loan = _get_open(loan_id, library, LoanStatus.ACTIVE)
    loan.status = LoanStatus.RETURNED
    loan.returned_at = timezone.now()
    loan.returned_by = by
    loan.save(update_fields=["status", "returned_at", "returned_by"])
    record_condition(
        loan.copy, condition, source=ConditionSource.RETURN, by=by, loan=loan, notes=notes
    )
    return loan


@transaction.atomic
def cancel_request(loan: Loan) -> Loan:
    loan = Loan.objects.select_for_update().get(pk=loan.pk)
    if loan.status != LoanStatus.REQUESTED:
        raise RuleViolation("wrong_status", _("Only requests waiting for pickup can be cancelled."))
    loan.status = LoanStatus.CANCELLED
    loan.closed_at = timezone.now()
    loan.save(update_fields=["status", "closed_at"])
    return loan


def expire_requests() -> int:
    """Mark requests past their pickup window as not picked up (daily command)."""
    return Loan.objects.filter(
        status=LoanStatus.REQUESTED, hold_until__lt=timezone.localdate()
    ).update(status=LoanStatus.EXPIRED, closed_at=timezone.now())
