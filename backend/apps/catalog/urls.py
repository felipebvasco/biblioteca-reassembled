from django.urls import path

from . import views

prefix = "libraries/<int:library_id>/"

urlpatterns = [
    path(f"{prefix}catalog/isbn/<str:value>/", views.IsbnLookup.as_view(), name="isbn-lookup"),
    path(
        f"{prefix}catalog/covers/<str:token>/", views.StashedCover.as_view(), name="stashed-cover"
    ),
    path(f"{prefix}books/", views.BookListCreate.as_view(), name="books"),
    path(f"{prefix}books/<int:book_id>/", views.BookDetail.as_view(), name="book-detail"),
    path(f"{prefix}books/<int:book_id>/cover/", views.BookCover.as_view(), name="book-cover"),
    path(
        f"{prefix}books/<int:book_id>/copies/", views.CopyListCreate.as_view(), name="book-copies"
    ),
    path(f"{prefix}copies/<int:copy_id>/", views.CopyDetail.as_view(), name="copy-detail"),
    path(f"{prefix}genres/", views.GenreListCreate.as_view(), name="genres"),
]
