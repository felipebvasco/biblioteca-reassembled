"""Emails about membership requests of members aged 15-17.

Sent in the language of the staff member who decided (no language is stored per person yet).
"""

from django.conf import settings
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.utils.translation import gettext as _

from apps.accounts.models import Guardian

from .models import MembershipRequest


def _login_link() -> str:
    return settings.FRONTEND_URL.rstrip("/") + "/login"


def send_membership_approved(request: MembershipRequest) -> None:
    library = request.library.name
    subject = _("Membership approved at %(library)s - Biblioteca Reassembled") % {
        "library": library
    }
    context = {"member": request.user, "library": library, "link": _login_link()}
    send_mail(
        subject,
        render_to_string("libraries/emails/membership_approved.txt", context),
        settings.DEFAULT_FROM_EMAIL,
        [request.user.email],
    )
    # The guardian is billed for fines, so they are told about the membership too.
    guardian = Guardian.objects.filter(minor=request.user).first()
    if guardian:
        send_mail(
            subject,
            render_to_string(
                "libraries/emails/membership_approved_guardian.txt",
                {**context, "guardian": guardian},
            ),
            settings.DEFAULT_FROM_EMAIL,
            [guardian.email],
        )


def send_membership_rejected(request: MembershipRequest) -> None:
    library = request.library.name
    send_mail(
        _("Membership request at %(library)s - Biblioteca Reassembled") % {"library": library},
        render_to_string(
            "libraries/emails/membership_rejected.txt",
            {
                "member": request.user,
                "library": library,
                "reason": request.rejection_reason,
                "link": _login_link(),
            },
        ),
        settings.DEFAULT_FROM_EMAIL,
        [request.user.email],
    )
