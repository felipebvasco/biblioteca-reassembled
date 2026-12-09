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
    email_verified = serializers.BooleanField(read_only=True)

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
        candidate = User(**{k: v for k, v in attrs.items() if k != "password"})
        try:
            validate_password(attrs["password"], user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": exc.messages}) from exc
        return attrs

    def create(self, validated_data: dict) -> User:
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
