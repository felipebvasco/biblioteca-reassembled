from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from apps.core.br import UF_CHOICES, only_digits, validate_cep, validate_cpf, validate_phone

from .models import User, age_on

MINIMUM_AGE = 15
ADULT_AGE = 18


def _run_django_validator(validator, value: str) -> None:
    try:
        validator(value)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(exc.messages) from exc


class UserSerializer(serializers.ModelSerializer):
    """The logged-in user, with every library role they can switch to."""

    email_verified = serializers.BooleanField(read_only=True)
    is_platform_admin = serializers.BooleanField(source="is_superuser", read_only=True)
    staff_roles = serializers.SerializerMethodField()
    memberships = serializers.SerializerMethodField()
    profile_complete = serializers.SerializerMethodField()
    pending_documents = serializers.SerializerMethodField()

    def get_pending_documents(self, user: User) -> list[dict]:
        from apps.legal.serializers import PendingDocumentSerializer
        from apps.legal.services import pending_documents

        return PendingDocumentSerializer(
            pending_documents(user), many=True, context={"user": user}
        ).data

    def get_staff_roles(self, user: User) -> list[dict]:
        from apps.libraries.access import active_staff_roles

        roles = active_staff_roles(user).select_related("library").order_by("library__name")
        return [
            {"library_id": s.library_id, "library_name": s.library.name, "role": s.role}
            for s in roles
        ]

    def get_memberships(self, user: User) -> list[dict]:
        from apps.libraries.access import active_memberships

        memberships = active_memberships(user).select_related("library").order_by("library__name")
        return [{"library_id": m.library_id, "library_name": m.library.name} for m in memberships]

    def get_profile_complete(self, user: User) -> bool:
        from apps.libraries.services import missing_profile_fields

        return not missing_profile_fields(user)

    class Meta:
        model = User
        fields = [
            "id",
            "cpf",
            "full_name",
            "email",
            "email_verified",
            "birth_date",
            "phone",
            "cep",
            "street",
            "number",
            "complement",
            "neighborhood",
            "city",
            "state",
            "is_platform_admin",
            "staff_roles",
            "memberships",
            "profile_complete",
            "pending_documents",
        ]
        read_only_fields = fields


class RegisterSerializer(serializers.Serializer):
    cpf = serializers.CharField()
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    birth_date = serializers.DateField()
    phone = serializers.CharField()
    cep = serializers.CharField()
    street = serializers.CharField(max_length=200)
    number = serializers.CharField(max_length=20)
    complement = serializers.CharField(max_length=100, required=False, allow_blank=True)
    neighborhood = serializers.CharField(max_length=100)
    city = serializers.CharField(max_length=100)
    state = serializers.ChoiceField(choices=UF_CHOICES)
    password = serializers.CharField(write_only=True, trim_whitespace=False)
    # Ids of the Terms and Privacy Policy versions shown on the sign-up page.
    accepted_document_ids = serializers.ListField(child=serializers.IntegerField())

    def validate_accepted_document_ids(self, value: list[int]) -> list[int]:
        from apps.legal.services import current_documents

        current = {doc.pk for doc in current_documents()}
        if set(value) != current:
            raise serializers.ValidationError(
                _("Accept the current Terms of Use and Privacy Policy to sign up.")
            )
        return value

    def validate_cpf(self, value: str) -> str:
        cpf = only_digits(value)
        _run_django_validator(validate_cpf, cpf)
        if User.objects.filter(cpf=cpf).exists():
            raise serializers.ValidationError(_("An account with this CPF already exists."))
        return cpf

    def validate_email(self, value: str) -> str:
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError(_("An account with this email already exists."))
        return email

    def validate_full_name(self, value: str) -> str:
        name = " ".join(value.split())
        if len(name.split(" ")) < 2:
            raise serializers.ValidationError(_("Enter your full name."))
        return name

    def validate_birth_date(self, value):
        today = timezone.localdate()
        if value > today:
            raise serializers.ValidationError(_("Birth date cannot be in the future."))
        age = age_on(value, today)
        if age < MINIMUM_AGE:
            raise serializers.ValidationError(
                _("You must be at least %(age)d years old to register.") % {"age": MINIMUM_AGE}
            )
        if age < ADULT_AGE:
            # Registration of minors (15-17) needs guardian data and worker approval,
            # which arrive in a later feature. Until then only adults can sign up.
            raise serializers.ValidationError(
                _("Registration for people under 18 is not available yet.")
            )
        return value

    def validate_phone(self, value: str) -> str:
        phone = only_digits(value)
        _run_django_validator(validate_phone, phone)
        return phone

    def validate_cep(self, value: str) -> str:
        cep = only_digits(value)
        _run_django_validator(validate_cep, cep)
        return cep

    def validate(self, attrs: dict) -> dict:
        candidate = User(
            **{k: v for k, v in attrs.items() if k not in ("password", "accepted_document_ids")}
        )
        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages}) from exc
        return attrs

    def create(self, validated_data: dict) -> User:
        validated_data.pop("accepted_document_ids")
        password = validated_data.pop("password")
        cpf = validated_data.pop("cpf")
        email = validated_data.pop("email")
        return User.objects.create_user(cpf=cpf, email=email, password=password, **validated_data)


class LoginSerializer(serializers.Serializer):
    cpf = serializers.CharField()
    password = serializers.CharField(trim_whitespace=False)
    remember_me = serializers.BooleanField(default=False)

    def validate_cpf(self, value: str) -> str:
        return only_digits(value)


class EmailSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value: str) -> str:
        return value.strip().lower()


class UidTokenSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()


class PasswordResetConfirmSerializer(UidTokenSerializer):
    new_password = serializers.CharField(trim_whitespace=False)
