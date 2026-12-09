from django.contrib import admin

from .models import Book, Copy, Genre


@admin.register(Genre)
class GenreAdmin(admin.ModelAdmin):
    list_display = ["name_pt", "name_en", "library", "is_active"]
    list_filter = ["is_active"]


class CopyInline(admin.TabularInline):
    model = Copy
    extra = 0
    fields = ["registration_number", "condition", "acquisition", "acquired_on", "is_active"]
    readonly_fields = ["registration_number"]
    can_delete = False


@admin.register(Book)
class BookAdmin(admin.ModelAdmin):
    list_display = ["title", "authors", "library", "isbn", "age_rating", "is_active"]
    list_filter = ["library", "age_rating", "is_active"]
    search_fields = ["title", "authors", "isbn"]
    inlines = [CopyInline]
    filter_horizontal = ["genres"]
