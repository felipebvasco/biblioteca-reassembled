from django.db.models import Q
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from .isbn import InvalidIsbn, normalize_isbn
from .models import Acquisition, AgeRating, Book, Copy, CopyCondition, Genre


def is_age_restricted(user, book: Book) -> bool:
    """Members younger than the book's rating can see it but not borrow or reserve it."""
    age = user.age() if user and user.is_authenticated else None
    return age is not None and age < AgeRating.minimum_age(book.age_rating)


class GenreSerializer(serializers.ModelSerializer):
    name = serializers.CharField(read_only=True)
    is_standard = serializers.SerializerMethodField()

    class Meta:
        model = Genre
        fields = ["id", "name", "name_pt", "name_en", "is_standard", "is_active"]
        extra_kwargs = {"name_pt": {"write_only": True}, "name_en": {"write_only": True}}

    def get_is_standard(self, genre: Genre) -> bool:
        return genre.library_id is None


class BookListSerializer(serializers.ModelSerializer):
    genres = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()
    age_rating_display = serializers.CharField(source="get_age_rating_display", read_only=True)
    copies_total = serializers.IntegerField(read_only=True, default=0)
    copies_available = serializers.IntegerField(read_only=True, default=0)
    age_restricted = serializers.SerializerMethodField()

    class Meta:
        model = Book
        fields = [
            "id",
            "title",
            "subtitle",
            "authors",
            "year",
            "cover_url",
            "age_rating",
            "age_rating_display",
            "genres",
            "copies_total",
            "copies_available",
            "age_restricted",
            "is_active",
        ]

    def get_genres(self, book: Book) -> list[dict]:
        return [{"id": g.id, "name": g.name} for g in book.genres.all()]

    def get_cover_url(self, book: Book) -> str:
        return book.cover.url if book.cover else ""

    def get_age_restricted(self, book: Book) -> bool:
        request = self.context.get("request")
        return is_age_restricted(request.user if request else None, book)


class BookDetailSerializer(BookListSerializer):
    class Meta(BookListSerializer.Meta):
        fields = [
            *BookListSerializer.Meta.fields,
            "isbn",
            "publisher",
            "edition",
            "pages",
            "language",
            "synopsis",
            "shelf_location",
            "classification",
        ]


class BookWriteSerializer(serializers.ModelSerializer):
    """Staff create or edit a book. On create, copies can be registered at the same time."""

    isbn = serializers.CharField(required=False, allow_blank=True)
    genres = serializers.PrimaryKeyRelatedField(
        many=True, queryset=Genre.objects.filter(is_active=True), required=False
    )
    age_rating = serializers.ChoiceField(choices=AgeRating.choices)
    cover_token = serializers.CharField(required=False, allow_blank=True, write_only=True)
    copies = serializers.IntegerField(
        required=False, min_value=0, max_value=50, default=0, write_only=True
    )
    acquisition = serializers.ChoiceField(
        choices=Acquisition.choices, required=False, default=Acquisition.PURCHASE, write_only=True
    )
    acquired_on = serializers.DateField(required=False, allow_null=True, write_only=True)

    class Meta:
        model = Book
        fields = [
            "isbn",
            "title",
            "subtitle",
            "authors",
            "publisher",
            "year",
            "edition",
            "pages",
            "language",
            "synopsis",
            "age_rating",
            "genres",
            "shelf_location",
            "classification",
            "is_active",
            "cover_token",
            "copies",
            "acquisition",
            "acquired_on",
        ]

    def validate_isbn(self, value: str) -> str:
        if not value.strip():
            return ""
        try:
            isbn = normalize_isbn(value)
        except InvalidIsbn as exc:
            raise serializers.ValidationError(_("Enter a valid ISBN (10 or 13 digits).")) from exc
        library = self.context["library"]
        others = Book.objects.filter(library=library, isbn=isbn)
        if self.instance:
            others = others.exclude(pk=self.instance.pk)
        if others.exists():
            raise serializers.ValidationError(_("This library already has a book with this ISBN."))
        return isbn

    def validate_genres(self, genres: list[Genre]) -> list[Genre]:
        library = self.context["library"]
        if any(g.library_id not in (None, library.pk) for g in genres):
            raise serializers.ValidationError(_("Choose genres from this library's list."))
        return genres


class CopySerializer(serializers.ModelSerializer):
    condition_display = serializers.CharField(source="get_condition_display", read_only=True)
    acquisition_display = serializers.CharField(source="get_acquisition_display", read_only=True)

    class Meta:
        model = Copy
        fields = [
            "id",
            "registration_number",
            "condition",
            "condition_display",
            "acquisition",
            "acquisition_display",
            "acquired_on",
            "notes",
            "is_active",
        ]
        read_only_fields = ["id", "registration_number", "acquisition", "acquired_on"]


class CopyCreateSerializer(serializers.Serializer):
    count = serializers.IntegerField(min_value=1, max_value=50, default=1)
    acquisition = serializers.ChoiceField(choices=Acquisition.choices, default=Acquisition.PURCHASE)
    acquired_on = serializers.DateField(required=False, allow_null=True)
    notes = serializers.CharField(max_length=300, required=False, allow_blank=True, default="")


class CopyUpdateSerializer(serializers.ModelSerializer):
    condition = serializers.ChoiceField(choices=CopyCondition.choices, required=False)

    class Meta:
        model = Copy
        fields = ["condition", "notes", "is_active"]


def genres_for(library) -> Q:
    """Standard genres plus the library's own."""
    return Q(library__isnull=True) | Q(library=library)
