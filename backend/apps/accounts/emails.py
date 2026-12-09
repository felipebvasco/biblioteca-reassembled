"""Transactional emails. Sent in the language of the current request."""

from urllib.parse import urlencode

from django.conf import settings
from django.contrib.auth.tokens import default_token_generator
from django.core.mail import send_mail
from django.template.loader import render_to_string
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from django.utils.translation import gettext as _

from .models import User
from .tokens import email_verification_token


def _frontend_link(path: str, user: User, token: str) -> str:
    query = urlencode({"uid": urlsafe_base64_encode(force_bytes(user.pk)), "token": token})
    return f"{settings.FRONTEND_URL.rstrip('/')}{path}?{query}"


def _send(user: User, subject: str, template: str, link: str) -> None:
    body = render_to_string(template, {"user": user, "link": link})
    send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [user.email])


def send_verification_email(user: User) -> None:
    link = _frontend_link("/verify-email", user, email_verification_token.make_token(user))
    _send(
        user,
        _("Confirm your email - Biblioteca Reassembled"),
        "accounts/emails/verify_email.txt",
        link,
    )


def send_password_reset_email(user: User) -> None:
    link = _frontend_link("/reset-password", user, default_token_generator.make_token(user))
    _send(
        user,
        _("Reset your password - Biblioteca Reassembled"),
        "accounts/emails/password_reset.txt",
        link,
    )
