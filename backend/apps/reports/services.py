"""The numbers behind the dashboard and its exports, for one library and one period.

Every figure comes from data the app already keeps; nothing here writes to the database.
"""

from collections import Counter
from datetime import date, timedelta
from decimal import Decimal

from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone

from apps.accounts.models import age_on
from apps.fines.models import Fine, FineStatus, PaymentMethod
from apps.fines.services import late_fee, money
from apps.libraries.models import Library, LibraryCard, LibraryMember
from apps.loans.models import Loan, LoanStatus
from apps.loans.serializers import LOAN_RELATED

from .periods import Period

TOP_LIMIT = 10
COUNTER_METHODS = (PaymentMethod.CASH, PaymentMethod.PIX, PaymentMethod.CARD)


# --- Buckets for the charts ------------------------------------------------------------------


def bucket_starts(start: date, end: date, bucket: str) -> list[date]:
    """First day of each chart bucket: every day, every 7 days from the start, or each month."""
    starts = []
    day = start
    while day <= end:
        starts.append(day)
        if bucket == "day":
            day += timedelta(days=1)
        elif bucket == "week":
            day += timedelta(days=7)
        else:
            day = (day.replace(day=1) + timedelta(days=32)).replace(day=1)
    return starts


def _index(starts: list[date], day: date) -> int:
    """Position of the bucket holding `day` (starts are sorted)."""
    position = 0
    for i, first in enumerate(starts):
        if first <= day:
            position = i
        else:
            break
    return position


def _series(counts: dict[date, int | Decimal], starts: list[date], zero) -> list:
    values = [zero for _ in starts]
    for day, value in counts.items():
        values[_index(starts, day)] += value
    return values


# --- Queries ----------------------------------------------------------------------------------


def _pickups_per_day(library: Library, start: date, end: date) -> dict[date, int]:
    rows = (
        Loan.objects.filter(library=library, picked_up_at__date__range=(start, end))
        .annotate(day=TruncDate("picked_up_at"))
        .values("day")
        .annotate(n=Count("id"))
    )
    return {row["day"]: row["n"] for row in rows}


def _paid_fines(library: Library, start: date, end: date):
    # Revenue counts when the money is confirmed: at the counter, or when staff confirm
    # a (simulated) online payment. Both set closed_at.
    return Fine.objects.filter(
        library=library, status=FineStatus.PAID, closed_at__date__range=(start, end)
    )


def _revenue_per_day(library: Library, start: date, end: date, methods) -> dict[date, Decimal]:
    rows = (
        _paid_fines(library, start, end)
        .filter(payment_method__in=methods)
        .annotate(day=TruncDate("closed_at"))
        .values("day")
        .annotate(total=Sum("amount"))
    )
    return {row["day"]: row["total"] for row in rows}


def _total(queryset) -> Decimal:
    return money(queryset.aggregate(total=Sum("amount"))["total"] or 0)


def _joins(library: Library, start: date, end: date) -> list[tuple[date, bool]]:
    """(local join day, was a minor that day) for each membership started in the period."""
    rows = LibraryMember.objects.filter(
        library=library, joined_at__date__range=(start, end)
    ).values_list("joined_at", "user__birth_date")
    joins = []
    for joined_at, birth_date in rows:
        day = timezone.localdate(joined_at)
        minor = birth_date is not None and age_on(birth_date, day) < 18
        joins.append((day, minor))
    return joins


def _top_items(library: Library, start: date, end: date) -> dict[str, list[dict]]:
    picked = Loan.objects.filter(library=library, picked_up_at__date__range=(start, end))
    books = [
        {
            "kind": "book",
            "id": row["copy__book_id"],
            "title": row["copy__book__title"],
            "loans": row["n"],
        }
        for row in picked.filter(copy__book__isnull=False)
        .values("copy__book_id", "copy__book__title")
        .annotate(n=Count("id"))
        .order_by("-n", "copy__book__title")[:TOP_LIMIT]
    ]
    issues = [
        {
            "kind": "issue",
            "id": row["copy__issue_id"],
            "title": row["copy__issue__magazine__title"],
            "issue": row["copy__issue__number"],
            "loans": row["n"],
        }
        for row in picked.filter(copy__issue__isnull=False)
        .values("copy__issue_id", "copy__issue__magazine__title", "copy__issue__number")
        .annotate(n=Count("id"))
        .order_by("-n", "copy__issue__magazine__title")[:TOP_LIMIT]
    ]
    combined = sorted(books + issues, key=lambda item: (-item["loans"], item["title"]))
    return {"all": combined[:TOP_LIMIT], "books": books, "magazines": issues}


def overdue_loans(library: Library) -> list[dict]:
    """Items late right now: member name and card number only, never CPF or contact."""
    today = timezone.localdate()
    loans = list(
        Loan.objects.select_related(*LOAN_RELATED)
        .filter(library=library, status=LoanStatus.ACTIVE, due_date__lt=today)
        .order_by("due_date", "member__full_name", "id")
    )
    cards = dict(
        LibraryCard.objects.filter(
            library=library,
            revoked_at__isnull=True,
            user_id__in={loan.member_id for loan in loans},
        ).values_list("user_id", "number")
    )
    rows = []
    for loan in loans:
        days, fee = late_fee(loan, today)
        copy = loan.copy
        if copy.book_id:
            title, issue = copy.book.title, ""
        else:
            title, issue = copy.issue.magazine.title, copy.issue.number
        number = cards.get(loan.member_id, "")
        rows.append(
            {
                "loan_id": loan.pk,
                "member_id": loan.member_id,
                "member_name": loan.member.full_name,
                "card_number": f"{number[:4]} {number[4:]}" if number else "",
                "title": title,
                "issue": issue,
                "registration_number": copy.registration_number,
                "due_date": loan.due_date.isoformat(),
                "days_late": days,
                "fine_so_far": str(fee),
            }
        )
    return rows


# --- The report -------------------------------------------------------------------------------


def _change(current, previous) -> float | None:
    """Relative change in percent, or None when there is nothing to compare with."""
    if not previous:
        return None
    return round((float(current) - float(previous)) / float(previous) * 100, 1)


def build_report(library: Library, period: Period) -> dict:
    today = timezone.localdate()
    starts = bucket_starts(period.start, period.end, period.bucket)
    prev_starts = bucket_starts(period.prev_start, period.prev_end, period.bucket)

    pickups_now = _pickups_per_day(library, period.start, period.end)
    pickups_prev = _pickups_per_day(library, period.prev_start, period.prev_end)
    pickups = sum(pickups_now.values())
    pickups_before = sum(pickups_prev.values())

    revenue = _total(_paid_fines(library, period.start, period.end))
    revenue_before = _total(_paid_fines(library, period.prev_start, period.prev_end))
    by_method = {
        row["payment_method"]: str(money(row["total"]))
        for row in _paid_fines(library, period.start, period.end)
        .values("payment_method")
        .annotate(total=Sum("amount"))
    }
    outstanding = _total(
        Fine.objects.filter(library=library, status__in=(FineStatus.OPEN, FineStatus.PENDING))
    )
    waived = _total(
        Fine.objects.filter(
            library=library,
            status=FineStatus.WAIVED,
            closed_at__date__range=(period.start, period.end),
        )
    )

    joins = _joins(library, period.start, period.end)
    joins_before = LibraryMember.objects.filter(
        library=library, joined_at__date__range=(period.prev_start, period.prev_end)
    ).count()
    adults = Counter(day for day, minor in joins if not minor)
    minors = Counter(day for day, minor in joins if minor)

    open_loans = Loan.objects.filter(library=library, status=LoanStatus.ACTIVE)
    loan_counts = open_loans.aggregate(
        active=Count("id"), overdue=Count("id", filter=Q(due_date__lt=today))
    )

    zero = Decimal("0.00")
    return {
        "period": {
            "key": period.key,
            "start": period.start.isoformat(),
            "end": period.end.isoformat(),
            "previous_start": period.prev_start.isoformat(),
            "previous_end": period.prev_end.isoformat(),
            "bucket": period.bucket,
        },
        "generated_at": timezone.now().isoformat(),
        "summary": {
            "active_loans": loan_counts["active"],
            "overdue_loans": loan_counts["overdue"],
            "pickups": pickups,
            "pickups_previous": pickups_before,
            "pickups_change": _change(pickups, pickups_before),
            "fine_revenue": str(revenue),
            "fine_revenue_previous": str(revenue_before),
            "fine_revenue_change": _change(revenue, revenue_before),
            "fines_outstanding": str(outstanding),
            "fines_waived": str(waived),
            "new_members": len(joins),
            "new_members_previous": joins_before,
            "new_members_change": _change(len(joins), joins_before),
        },
        "fine_revenue_by_method": by_method,
        "series": {
            "labels": [day.isoformat() for day in starts],
            "pickups": _series(pickups_now, starts, 0),
            # The previous period, bucket by bucket (it may be a little shorter or longer).
            "pickups_previous": _series(pickups_prev, prev_starts, 0)[: len(starts)],
            "fines_counter": [
                str(v)
                for v in _series(
                    _revenue_per_day(library, period.start, period.end, COUNTER_METHODS),
                    starts,
                    zero,
                )
            ],
            "fines_online": [
                str(v)
                for v in _series(
                    _revenue_per_day(library, period.start, period.end, (PaymentMethod.ONLINE,)),
                    starts,
                    zero,
                )
            ],
            "new_adults": _series(adults, starts, 0),
            "new_minors": _series(minors, starts, 0),
        },
        "top_items": _top_items(library, period.start, period.end),
        "overdue": overdue_loans(library),
    }
