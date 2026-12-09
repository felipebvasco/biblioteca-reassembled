from django.utils import timezone
from rest_framework import serializers

from apps.catalog.models import CopyCondition

from .models import Loan, LoanSettings, LoanStatus


class LoanSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = LoanSettings
        fields = ["loan_days", "renewals_allowed", "max_active", "pickup_days"]


def renewals_allowed(loan: Loan) -> int:
    rules = getattr(loan.library, "loan_settings", None)
    return (
        rules.renewals_allowed
        if rules
        else LoanSettings._meta.get_field("renewals_allowed").default
    )


def item_of(loan: Loan) -> dict:
    copy = loan.copy
    if copy.book_id:
        book = copy.book
        return {
            "kind": "book",
            "id": book.id,
            "title": book.title,
            "detail": book.authors.replace(";", ","),
            "cover_url": book.cover.url if book.cover else "",
        }
    issue = copy.issue
    return {
        "kind": "issue",
        "id": issue.magazine_id,
        "issue_id": issue.id,
        "title": issue.magazine.title,
        "detail": issue.number,
        "cover_url": issue.cover.url if issue.cover else "",
    }


class LoanSerializer(serializers.ModelSerializer):
    status = serializers.SerializerMethodField()
    status_display = serializers.SerializerMethodField()
    library = serializers.SerializerMethodField()
    item = serializers.SerializerMethodField()
    registration_number = serializers.IntegerField(source="copy.registration_number")
    renewals_left = serializers.SerializerMethodField()
    can_renew = serializers.SerializerMethodField()

    class Meta:
        model = Loan
        fields = [
            "id",
            "status",
            "status_display",
            "library",
            "item",
            "registration_number",
            "requested_at",
            "hold_until",
            "picked_up_at",
            "due_date",
            "renewals",
            "renewals_left",
            "can_renew",
            "returned_at",
            "closed_at",
        ]

    def _status(self, loan: Loan) -> str:
        # A request past its window is shown as expired before the daily command runs.
        if loan.status == LoanStatus.REQUESTED and loan.hold_until < timezone.localdate():
            return LoanStatus.EXPIRED
        return loan.status

    def get_status(self, loan: Loan) -> str:
        return self._status(loan)

    def get_status_display(self, loan: Loan) -> str:
        return LoanStatus(self._status(loan)).label

    def get_library(self, loan: Loan) -> dict:
        return {"id": loan.library_id, "name": loan.library.name}

    def get_item(self, loan: Loan) -> dict:
        return item_of(loan)

    def get_renewals_left(self, loan: Loan) -> int:
        return max(0, renewals_allowed(loan) - loan.renewals)

    def get_can_renew(self, loan: Loan) -> bool:
        return (
            loan.status == LoanStatus.ACTIVE
            and loan.due_date is not None
            and loan.due_date >= timezone.localdate()
            and loan.renewals < renewals_allowed(loan)
        )


class StaffLoanSerializer(LoanSerializer):
    member = serializers.SerializerMethodField()
    condition = serializers.CharField(source="copy.condition")

    class Meta(LoanSerializer.Meta):
        fields = [*LoanSerializer.Meta.fields, "member", "condition"]

    def get_member(self, loan: Loan) -> dict:
        return {"id": loan.member_id, "full_name": loan.member.full_name, "cpf": loan.member.cpf}


class CheckSerializer(serializers.Serializer):
    """Condition the copy was found in at pickup or return."""

    condition = serializers.ChoiceField(choices=CopyCondition.choices)
    notes = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


LOAN_RELATED = [
    "library__loan_settings",
    "member",
    "copy__book",
    "copy__issue__magazine",
]
