from django.urls import path

from . import views

urlpatterns = [
    # Platform admin
    path(
        "platform/libraries/",
        views.PlatformLibraryListCreate.as_view(),
        name="platform-libraries",
    ),
    path(
        "platform/libraries/<int:pk>/",
        views.PlatformLibraryDetail.as_view(),
        name="platform-library-detail",
    ),
    # Visitors
    path("libraries/", views.LibraryList.as_view(), name="libraries"),
    path("libraries/<int:library_id>/", views.LibraryDetail.as_view(), name="library-detail"),
    path("libraries/<int:library_id>/join/", views.JoinLibrary.as_view(), name="library-join"),
    path("libraries/<int:library_id>/leave/", views.LeaveLibrary.as_view(), name="library-leave"),
    # Staff management (owner)
    path(
        "libraries/<int:library_id>/staff/",
        views.StaffListCreate.as_view(),
        name="library-staff",
    ),
    path(
        "libraries/<int:library_id>/staff/<int:staff_id>/",
        views.StaffDetail.as_view(),
        name="library-staff-detail",
    ),
    path(
        "libraries/<int:library_id>/staff/<int:staff_id>/send-password-link/",
        views.StaffSendPasswordLink.as_view(),
        name="library-staff-password-link",
    ),
]
