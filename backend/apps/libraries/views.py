from django.db import transaction
from django.db.models import Exists, OuterRef, Q
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.emails import send_password_reset_email, send_staff_invitation_email

from . import services
from .access import HasLibraryRole, IsPlatformAdmin, active_memberships, staff_role_in
from .models import Library, LibraryMember, LibraryStaff, StaffRole
from .serializers import (
    LibraryDetailSerializer,
    LibraryListSerializer,
    PlatformLibrarySerializer,
    StaffCreateSerializer,
    StaffSerializer,
    StaffUpdateSerializer,
)


def rule_error(exc: services.RuleViolation) -> Response:
    body: dict = {"code": exc.code, "detail": exc.message}
    if exc.field:
        body[exc.field] = [exc.message]
    return Response(body, status=status.HTTP_400_BAD_REQUEST)


def _search(queryset, request: Request):
    query = request.query_params.get("q", "").strip()
    if query:
        queryset = queryset.filter(Q(name__icontains=query) | Q(city__icontains=query))
    return queryset


# --- Platform admin -----------------------------------------------------------------


class PlatformLibraryListCreate(generics.ListCreateAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = PlatformLibrarySerializer

    def get_queryset(self):
        return _search(Library.objects.all(), self.request)

    def create(self, request: Request, *args, **kwargs) -> Response:
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        owner = serializer.validated_data.pop("owner")
        try:
            with transaction.atomic():
                library = serializer.save()
                services.add_staff(library, role=StaffRole.OWNER, **owner)
        except services.RuleViolation as exc:
            if exc.field:
                exc.field = f"owner.{exc.field}"
            return rule_error(exc)
        return Response(self.get_serializer(library).data, status=status.HTTP_201_CREATED)


class PlatformLibraryDetail(generics.RetrieveUpdateAPIView):
    """Edit a library or suspend/reactivate it (is_active). Libraries are never deleted."""

    permission_classes = [IsPlatformAdmin]
    serializer_class = PlatformLibrarySerializer
    queryset = Library.objects.all()
    http_method_names = ["get", "patch", "options"]


# --- Visitors ------------------------------------------------------------------------


class LibraryList(generics.ListAPIView):
    """Active libraries a visitor can browse and join."""

    permission_classes = [IsAuthenticated]
    serializer_class = LibraryListSerializer

    def get_queryset(self):
        is_member = Exists(
            LibraryMember.objects.filter(
                library=OuterRef("pk"), user=self.request.user, is_active=True
            )
        )
        queryset = Library.objects.filter(is_active=True).annotate(is_member=is_member)
        if self.request.query_params.get("mine") == "1":
            queryset = queryset.filter(is_member=True)
        return _search(queryset, self.request)


class LibraryScopedMixin:
    def get_library(self) -> Library:
        if not hasattr(self, "_library"):
            self._library = get_object_or_404(Library, pk=self.kwargs["library_id"], is_active=True)
        return self._library


class LibraryDetail(LibraryScopedMixin, APIView):
    """Library contact details, for its members and staff."""

    permission_classes = [IsAuthenticated]

    def get(self, request: Request, library_id: int) -> Response:
        library = self.get_library()
        is_member = active_memberships(request.user).filter(library=library).exists()
        if not is_member and staff_role_in(request.user, library) is None:
            raise NotFound()
        return Response(LibraryDetailSerializer(library).data)


class JoinLibrary(LibraryScopedMixin, APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, library_id: int) -> Response:
        try:
            services.join_library(request.user, self.get_library())
        except services.RuleViolation as exc:
            return rule_error(exc)
        return Response(status=status.HTTP_204_NO_CONTENT)


class LeaveLibrary(LibraryScopedMixin, APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request: Request, library_id: int) -> Response:
        try:
            services.leave_library(request.user, self.get_library())
        except services.RuleViolation as exc:
            return rule_error(exc)
        return Response(status=status.HTTP_204_NO_CONTENT)


# --- Staff management (owner only) --------------------------------------------------------


class OwnerOnlyMixin(LibraryScopedMixin):
    permission_classes = [IsAuthenticated, HasLibraryRole]
    allowed_roles = {StaffRole.OWNER}


class StaffListCreate(OwnerOnlyMixin, APIView):
    def get(self, request: Request, library_id: int) -> Response:
        staff = (
            LibraryStaff.objects.filter(library=self.get_library())
            .select_related("user")
            .order_by("-is_active", "user__full_name")
        )
        return Response(StaffSerializer(staff, many=True).data)

    def post(self, request: Request, library_id: int) -> Response:
        serializer = StaffCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            staff = services.add_staff(self.get_library(), **serializer.validated_data)
        except services.RuleViolation as exc:
            return rule_error(exc)
        return Response(StaffSerializer(staff).data, status=status.HTTP_201_CREATED)


class StaffDetail(OwnerOnlyMixin, APIView):
    def get_staff(self) -> LibraryStaff:
        return get_object_or_404(
            LibraryStaff.objects.select_related("user"),
            pk=self.kwargs["staff_id"],
            library=self.get_library(),
        )

    def patch(self, request: Request, library_id: int, staff_id: int) -> Response:
        serializer = StaffUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            staff = services.update_staff(self.get_staff(), **serializer.validated_data)
        except services.RuleViolation as exc:
            return rule_error(exc)
        return Response(StaffSerializer(staff).data)


class StaffSendPasswordLink(OwnerOnlyMixin, APIView):
    """Owner "resets" a staff password by emailing a link: owners never see passwords."""

    def post(self, request: Request, library_id: int, staff_id: int) -> Response:
        staff = get_object_or_404(
            LibraryStaff.objects.select_related("user"),
            pk=staff_id,
            library=self.get_library(),
            is_active=True,
        )
        if staff.user == request.user:
            raise PermissionDenied()
        if staff.user.has_usable_password():
            send_password_reset_email(staff.user)
        else:
            send_staff_invitation_email(staff.user, staff.library.name, staff.get_role_display())
        return Response(status=status.HTTP_204_NO_CONTENT)
