import logging
from datetime import timedelta

from axes.utils import reset as axes_reset
from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone, translation
from django.utils.decorators import method_decorator
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django.utils.translation import gettext as _
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.log import record
from apps.audit.models import Action
from apps.legal import services as legal
from apps.libraries.access import has_any_staff_access

from .emails import send_password_reset_email, send_verification_email
from .models import User
from .serializers import (
    EmailSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PreferencesSerializer,
    RegisterSerializer,
    UidTokenSerializer,
    UserSerializer,
)
from .tokens import email_verification_token

logger = logging.getLogger(__name__)

REMEMBER_ME_SECONDS = int(timedelta(days=14).total_seconds())


def _user_from_uid(uid: str) -> User | None:
    try:
        pk = force_str(urlsafe_base64_decode(uid))
        return User.objects.get(pk=pk, is_active=True)
    except (ValueError, TypeError, OverflowError, User.DoesNotExist):
        return None


def _error(code: str, detail: str, http_status: int) -> Response:
    return Response({"code": code, "detail": detail}, status=http_status)


# DRF exempts views from CSRF and only re-checks it for logged-in users.
# Authentication endpoints are used *before* login, so CSRF is enforced explicitly.
@method_decorator(csrf_protect, name="dispatch")
class PublicAuthView(APIView):
    authentication_classes: list = []
    permission_classes = [AllowAny]


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(PublicAuthView):
    """Sets the csrftoken cookie so the frontend can send it back in X-CSRFToken."""

    def get(self, request: Request) -> Response:
        return Response({"detail": "ok"})


class RegisterView(PublicAuthView):
    throttle_scope = "auth_email"

    def post(self, request: Request) -> Response:
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            user = serializer.save()
            # The language the person signed up in is their email language.
            user.language = "en" if translation.get_language() == "en" else "pt-br"
            user.save(update_fields=["language"])
            legal.accept(user, legal.current_documents(), request._request)
        record(Action.REGISTERED, request=request._request, actor=user, target=user)
        send_verification_email(user)
        return Response(
            {"detail": _("Account created. Check your email to confirm your address.")},
            status=status.HTTP_201_CREATED,
        )


class VerifyEmailView(PublicAuthView):
    def post(self, request: Request) -> Response:
        serializer = UidTokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = _user_from_uid(serializer.validated_data["uid"])
        if user is None or not email_verification_token.check_token(
            user, serializer.validated_data["token"]
        ):
            return _error(
                "invalid_token",
                _("This confirmation link is invalid or has expired."),
                status.HTTP_400_BAD_REQUEST,
            )
        user.email_verified_at = timezone.now()
        user.save(update_fields=["email_verified_at"])
        record(Action.EMAIL_VERIFIED, request=request._request, actor=user, target=user)
        return Response({"detail": _("Email confirmed. You can now log in.")})


class ResendVerificationView(PublicAuthView):
    throttle_scope = "auth_email"

    def post(self, request: Request) -> Response:
        serializer = EmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(
            email__iexact=serializer.validated_data["email"],
            is_active=True,
            email_verified_at__isnull=True,
        ).first()
        if user:
            send_verification_email(user)
        # Same answer whether or not the account exists (no account enumeration).
        return Response(
            {"detail": _("If this email needs confirmation, a new link has been sent.")}
        )


class LoginView(PublicAuthView):
    throttle_scope = "auth_login"

    def post(self, request: Request) -> Response:
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # django-axes counts failures per CPF and blocks after the configured limit.
        user = authenticate(request._request, username=data["cpf"], password=data["password"])
        if getattr(request._request, "axes_locked_out", False):
            return _error(
                "locked_out",
                _("Too many failed attempts. Try again in 15 minutes."),
                status.HTTP_429_TOO_MANY_REQUESTS,
            )
        if user is None:
            return _error(
                "invalid_credentials", _("Invalid CPF or password."), status.HTTP_400_BAD_REQUEST
            )
        if not user.email_verified:
            return _error(
                "email_not_verified",
                _("Confirm your email before logging in."),
                status.HTTP_403_FORBIDDEN,
            )

        login(request._request, user)
        if has_any_staff_access(user):
            # Staff: 30 idle minutes, regardless of "remember me".
            request.session.set_expiry(settings.STAFF_SESSION_IDLE_SECONDS)
        else:
            # Without "remember me" the session ends when the browser closes.
            request.session.set_expiry(REMEMBER_ME_SECONDS if data["remember_me"] else 0)
        return Response(UserSerializer(user).data)


class LogoutView(PublicAuthView):
    # Reads the session so the logout (and its audit event) knows who is leaving.
    authentication_classes = [SessionAuthentication]

    def post(self, request: Request) -> Response:
        logout(request._request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request: Request) -> Response:
        return Response(UserSerializer(request.user).data)


class PreferencesView(APIView):
    """The language emails are sent in, and whether reminders are wanted."""

    permission_classes = [IsAuthenticated]

    def patch(self, request: Request) -> Response:
        serializer = PreferencesSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(UserSerializer(request.user).data)


class PasswordResetRequestView(PublicAuthView):
    throttle_scope = "auth_email"

    def post(self, request: Request) -> Response:
        serializer = EmailSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = User.objects.filter(
            email__iexact=serializer.validated_data["email"], is_active=True
        ).first()
        if user:
            send_password_reset_email(user)
            record(Action.PASSWORD_RESET_REQUESTED, request=request._request, target=user)
        # Same answer whether or not the account exists (no account enumeration).
        return Response({"detail": _("If an account uses this email, a reset link has been sent.")})


class PasswordResetConfirmView(PublicAuthView):
    def post(self, request: Request) -> Response:
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        user = _user_from_uid(data["uid"])
        if user is None or not default_token_generator.check_token(user, data["token"]):
            return _error(
                "invalid_token",
                _("This reset link is invalid or has expired."),
                status.HTTP_400_BAD_REQUEST,
            )
        try:
            validate_password(data["new_password"], user=user)
        except DjangoValidationError as exc:
            return Response({"new_password": exc.messages}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(data["new_password"])
        # Following the emailed link proves the person controls the address.
        if not user.email_verified:
            user.email_verified_at = timezone.now()
        user.save()
        axes_reset(username=user.cpf)
        record(Action.PASSWORD_CHANGED, request=request._request, actor=user, target=user)
        return Response({"detail": _("Password changed. You can now log in.")})
