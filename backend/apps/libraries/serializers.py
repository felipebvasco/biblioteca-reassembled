from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from apps.core.br import (
    normalize_cnpj,
    only_digits,
    validate_cep,
    validate_cnpj,
    validate_cpf,
    validate_phone,
)

from .models import Library, LibraryStaff, StaffRole


def _check(validator, value: str) -> None:
    try:
        validator(value)
    except DjangoValidationError as exc:
        raise serializers.ValidationError(exc.messages) from exc


class LibraryDataMixin(serializers.ModelSerializer):
    """Accepts formatted Brazilian values and stores the normalized form.

    Declared explicitly so the model's max_length checks run on the normalized value,
    not on "11.222.333/0001-81".
    """

    cnpj = serializers.CharField()
    phone = serializers.CharField()
    cep = serializers.CharField()

    def validate_cnpj(self, value: str) -> str:
        cnpj = normalize_cnpj(value)
        _check(validate_cnpj, cnpj)
        duplicates = Library.objects.filter(cnpj=cnpj)
        if self.instance is not None:
            duplicates = duplicates.exclude(pk=self.instance.pk)
        if duplicates.exists():
            raise serializers.ValidationError(_("A library with this CNPJ already exists."))
        return cnpj

    def validate_phone(self, value: str) -> str:
        phone = only_digits(value)
        _check(validate_phone, phone)
        return phone

    def validate_cep(self, value: str) -> str:
        cep = only_digits(value)
        _check(validate_cep, cep)
        return cep


LIBRARY_FIELDS = [
    "id",
    "name",
    "cnpj",
    "phone",
    "email",
    "cep",
    "street",
    "number",
    "complement",
    "neighborhood",
    "city",
    "state",
]


class OwnerInviteSerializer(serializers.Serializer):
    cpf = serializers.CharField()
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    email = serializers.EmailField(required=False, allow_blank=True)

    def validate_cpf(self, value: str) -> str:
        cpf = only_digits(value)
        _check(validate_cpf, cpf)
        return cpf

    def validate_email(self, value: str) -> str:
        return value.strip().lower()


class PlatformLibrarySerializer(LibraryDataMixin):
    """Platform admin view: library data and owners' names (no member data)."""

    owners = serializers.SerializerMethodField()
    owner = OwnerInviteSerializer(write_only=True, required=False)

    class Meta:
        model = Library
        fields = [*LIBRARY_FIELDS, "is_active", "created_at", "owners", "owner"]
        read_only_fields = ["id", "created_at", "owners"]

    def get_owners(self, library: Library) -> list[dict]:
        staff = library.staff.filter(role=StaffRole.OWNER, is_active=True).select_related("user")
        return [{"full_name": s.user.full_name, "email": s.user.email} for s in staff]

    def validate(self, attrs: dict) -> dict:
        if self.instance is None and "owner" not in attrs:
            raise serializers.ValidationError({"owner": _("A new library needs an owner.")})
        return attrs


class LibraryListSerializer(serializers.ModelSerializer):
    """What a visitor sees when choosing a library to join."""

    is_member = serializers.BooleanField(read_only=True)

    class Meta:
        model = Library
        fields = ["id", "name", "city", "state", "is_member"]


class LibraryDetailSerializer(serializers.ModelSerializer):
    class Meta:
        model = Library
        fields = [f for f in LIBRARY_FIELDS if f != "cnpj"]


class StaffUserSerializer(serializers.Serializer):
    full_name = serializers.CharField()
    cpf = serializers.CharField()
    email = serializers.EmailField()


class StaffSerializer(serializers.ModelSerializer):
    user = StaffUserSerializer(read_only=True)
    invitation_pending = serializers.SerializerMethodField()

    class Meta:
        model = LibraryStaff
        fields = ["id", "user", "role", "is_active", "invitation_pending", "created_at"]

    def get_invitation_pending(self, staff: LibraryStaff) -> bool:
        return not staff.user.has_usable_password()


class StaffCreateSerializer(OwnerInviteSerializer):
    role = serializers.ChoiceField(choices=StaffRole.choices)


class StaffUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=StaffRole.choices, required=False)
    is_active = serializers.BooleanField(required=False)
