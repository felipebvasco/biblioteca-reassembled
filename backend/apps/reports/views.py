from django.http import HttpResponse
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.log import record
from apps.audit.models import Action
from apps.libraries.access import MANAGEMENT_ROLES, HasLibraryRole
from apps.libraries.views import LibraryScopedMixin

from . import exports, periods
from .services import build_report

CONTENT_TYPES = {
    "pdf": "application/pdf",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
}


class ManagementMixin(LibraryScopedMixin):
    """Owners and managers only: workers do not see the dashboard or reports."""

    permission_classes = [IsAuthenticated, HasLibraryRole]
    allowed_roles = MANAGEMENT_ROLES

    def get_period(self, request: Request) -> periods.Period:
        params = request.query_params
        return periods.resolve(params.get("period"), params.get("start"), params.get("end"))


def _member_ids(report: dict) -> list[int]:
    return sorted({row["member_id"] for row in report["overdue"]})


class Dashboard(ManagementMixin, APIView):
    def get(self, request: Request, library_id: int) -> Response:
        library = self.get_library()
        try:
            period = self.get_period(request)
        except periods.PeriodError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        report = build_report(library, period)
        if report["overdue"]:
            # The "Overdue now" table shows member names.
            record(
                Action.PERSONAL_DATA_VIEWED,
                request=request._request,
                library=library,
                view="dashboard",
                user_ids=_member_ids(report),
            )
        return Response(report)


class DashboardExport(ManagementMixin, APIView):
    """?kind=pdf|xlsx (DRF reserves ?format=), plus the same period parameters."""

    def get(self, request: Request, library_id: int) -> HttpResponse | Response:
        library = self.get_library()
        kind = request.query_params.get("kind", "pdf")
        if kind not in CONTENT_TYPES:
            return Response({"detail": "kind"}, status=status.HTTP_400_BAD_REQUEST)
        try:
            period = self.get_period(request)
        except periods.PeriodError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        report = build_report(library, period)
        language = request.user.language
        render = exports.report_pdf if kind == "pdf" else exports.report_xlsx
        content = render(report, library.name, language)
        record(
            Action.REPORT_EXPORTED,
            request=request._request,
            library=library,
            report="dashboard",
            format=kind,
            start=report["period"]["start"],
            end=report["period"]["end"],
            user_ids=_member_ids(report),
        )
        response = HttpResponse(content, content_type=CONTENT_TYPES[kind])
        response["Content-Disposition"] = f'attachment; filename="{exports.filename(report, kind)}"'
        return response
