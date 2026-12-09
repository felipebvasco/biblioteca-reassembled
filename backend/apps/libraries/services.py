"""Business rules for library staff and membership."""

from django.db import transaction
from django.utils import timezone
from django.utils.translation import gettext_lazy as _

from apps.accounts.emails import send_staff_added_email, send_staff_invitation_email
from apps.accounts.models import User

from .models import Library, LibraryMember, LibraryStaff, StaffRole

ADULT_AGE = 18


class RuleViolation(Exception):
    """A business rule was broken. Carries a stable code and a translated message."""

    def __init__(self, code: str, message: str, field: str | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.field = field


# --- Staff -----------------------------------------------------------------------


@transaction.atomic
def add_staff(
    library: Library,
    *,
    cpf: str,
    role: str,
    full_name: str = "",
    email: str = "",
) -> LibraryStaff:
    """Give a person a staff role, creating and inviting the account if needed.

    Existing accounts are notified by email; new accounts get a link to create a password.
    """
    user = User.objects.filter(cpf=cpf).first()
    is_new_account = user is None

    if is_new_account:
        if not full_name or not email:
            raise RuleViolation(
                "account_data_required",
                str(
                    _("No account uses this CPF. Enter the person's name and email to invite them.")
                ),
            )
        if User.objects.filter(email__iexact=email).exists():
            raise RuleViolation(
                "email_taken", str(_("An account with this email already exists.")), "email"
            )
        # Staff-only accounts hold only CPF, name and email (data minimization).
        user = User.objects.create_user(cpf=cpf, email=email, full_name=full_name)

    staff = LibraryStaff.objects.filter(library=library, user=user).first()
    if staff and staff.is_active:
        raise RuleViolation(
            "already_staff", str(_("This person is already on this library's staff.")), "cpf"
        )
    if staff:
        staff.role = role
        staff.is_active = True
        staff.save(update_fields=["role", "is_active", "updated_at"])
    else:
        staff = LibraryStaff.objects.create(library=library, user=user, role=role)

    if is_new_account:
        send_staff_invitation_email(user, library.name, staff.get_role_display())
    else:
        send_staff_added_email(user, library.name, staff.get_role_display())
    return staff


def _ensure_other_owner(staff: LibraryStaff) -> None:
    others = LibraryStaff.objects.filter(
        library=staff.library, role=StaffRole.OWNER, is_active=True
    ).exclude(pk=staff.pk)
    if not others.exists():
        raise RuleViolation(
            "last_owner",
            str(_("A library must always have at least one active owner.")),
        )


@transaction.atomic
def update_staff(staff: LibraryStaff, *, role: str | None = None, is_active: bool | None = None):
    loses_ownership = (
        staff.role == StaffRole.OWNER
        and staff.is_active
        and ((role is not None and role != StaffRole.OWNER) or is_active is False)
    )
    if loses_ownership:
        _ensure_other_owner(staff)
    if role is not None:
        staff.role = role
    if is_active is not None:
        staff.is_active = is_active
    staff.save(update_fields=["role", "is_active", "updated_at"])
    return staff


# --- Membership --------------------------------------------------------------------

PROFILE_FIELDS = ["birth_date", "phone", "cep", "street", "number", "neighborhood", "city", "state"]


def missing_profile_fields(user: User) -> list[str]:
    return [field for field in PROFILE_FIELDS if not getattr(user, field)]


@transaction.atomic
def join_library(user: User, library: Library) -> LibraryMember:
    """Members join immediately (no approval)."""
    if missing_profile_fields(user):
        raise RuleViolation(
            "profile_incomplete",
            str(_("Complete your personal data (birth date, phone and address) before joining.")),
        )
    if (user.age() or 0) < ADULT_AGE:
        raise RuleViolation(
            "minor_not_supported",
            str(_("Membership for people under 18 is not available yet.")),
        )
    membership = LibraryMember.objects.filter(library=library, user=user).first()
    if membership and membership.is_active:
        raise RuleViolation("already_member", str(_("You are already a member of this library.")))
    if membership:
        membership.is_active = True
        membership.left_at = None
        membership.save(update_fields=["is_active", "left_at"])
        return membership
    return LibraryMember.objects.create(library=library, user=user)


@transaction.atomic
def leave_library(user: User, library: Library) -> LibraryMember:
    membership = LibraryMember.objects.filter(library=library, user=user, is_active=True).first()
    if membership is None:
        raise RuleViolation("not_member", str(_("You are not a member of this library.")))
    # When loans and fines exist (Phase 1/2), leaving will be refused while any are open.
    membership.is_active = False
    membership.left_at = timezone.now()
    membership.save(update_fields=["is_active", "left_at"])
    return membership
