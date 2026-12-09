from django.conf import settings
from django.db import models
from django.utils.translation import get_language
from django.utils.translation import gettext_lazy as _


class AgeRating(models.TextChoices):
    """Brazilian age rating scale (classificação indicativa)."""

    FREE = "L", _("All ages")
    AGE_10 = "10", _("10+")
    AGE_12 = "12", _("12+")
    AGE_14 = "14", _("14+")
    AGE_16 = "16", _("16+")
    AGE_18 = "18", _("18+")

    @classmethod
    def minimum_age(cls, value: str) -> int:
        return 0 if value == cls.FREE else int(value)


class Genre(models.Model):
    """A standard genre (library is empty) or one a library added for itself."""

    library = models.ForeignKey(
        "libraries.Library",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="genres",
    )
    name_pt = models.CharField(_("name (Portuguese)"), max_length=60)
    name_en = models.CharField(_("name (English)"), max_length=60)
    is_active = models.BooleanField(_("active"), default=True)

    class Meta:
        verbose_name = _("genre")
        verbose_name_plural = _("genres")
        ordering = ["name_pt"]

    def __str__(self) -> str:
        return self.name_pt

    @property
    def name(self) -> str:
        return self.name_en if (get_language() or "").startswith("en") else self.name_pt


class Book(models.Model):
    """A title in one library's catalog. Each library keeps and edits its own records."""

    library = models.ForeignKey("libraries.Library", on_delete=models.PROTECT, related_name="books")
    isbn = models.CharField(_("ISBN"), max_length=13, blank=True)
    title = models.CharField(_("title"), max_length=300)
    subtitle = models.CharField(_("subtitle"), max_length=300, blank=True)
    authors = models.CharField(_("authors"), max_length=500, blank=True)
    publisher = models.CharField(_("publisher"), max_length=200, blank=True)
    year = models.PositiveSmallIntegerField(_("year"), null=True, blank=True)
    edition = models.CharField(_("edition"), max_length=50, blank=True)
    pages = models.PositiveIntegerField(_("pages"), null=True, blank=True)
    language = models.CharField(_("language"), max_length=40, blank=True)
    synopsis = models.TextField(_("synopsis"), blank=True)
    cover = models.ImageField(_("cover"), upload_to="covers/", blank=True)
    age_rating = models.CharField(_("age rating"), max_length=2, choices=AgeRating.choices)
    genres = models.ManyToManyField(Genre, blank=True, related_name="books")
    shelf_location = models.CharField(_("shelf location"), max_length=100, blank=True)
    classification = models.CharField(_("classification (CDD/CDU)"), max_length=50, blank=True)
    is_active = models.BooleanField(_("active"), default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+"
    )

    class Meta:
        verbose_name = _("book")
        verbose_name_plural = _("books")
        ordering = ["title"]
        constraints = [
            models.UniqueConstraint(
                fields=["library", "isbn"],
                condition=~models.Q(isbn=""),
                name="catalog_book_isbn_per_library",
            ),
        ]

    def __str__(self) -> str:
        return self.title


class CopyCondition(models.TextChoices):
    GOOD = "good", _("Good")
    DAMAGED = "damaged", _("Damaged")
    UNDER_REPAIR = "repair", _("Under repair")
    LOST = "lost", _("Lost")


class Acquisition(models.TextChoices):
    PURCHASE = "purchase", _("Purchase")
    DONATION = "donation", _("Donation")
    OTHER = "other", _("Other")


class Copy(models.Model):
    """One physical copy (exemplar). Its registration number (tombo) is sequential per library."""

    library = models.ForeignKey(
        "libraries.Library", on_delete=models.PROTECT, related_name="copies"
    )
    book = models.ForeignKey(Book, on_delete=models.PROTECT, related_name="copies")
    registration_number = models.PositiveIntegerField(_("registration number"))
    condition = models.CharField(
        _("condition"), max_length=10, choices=CopyCondition.choices, default=CopyCondition.GOOD
    )
    acquisition = models.CharField(
        _("acquisition"), max_length=10, choices=Acquisition.choices, default=Acquisition.PURCHASE
    )
    acquired_on = models.DateField(_("acquired on"), null=True, blank=True)
    notes = models.CharField(_("notes"), max_length=300, blank=True)
    is_active = models.BooleanField(_("active"), default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = _("copy")
        verbose_name_plural = _("copies")
        ordering = ["registration_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["library", "registration_number"], name="catalog_copy_number_per_library"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.registration_number:06d} - {self.book}"
