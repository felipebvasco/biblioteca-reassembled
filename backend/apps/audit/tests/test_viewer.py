from datetime import date, datetime, time, timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.audit.log import record
from apps.audit.models import Action, AuditEvent
from apps.audit.viewer import browser
from apps.catalog import services as catalog
from apps.catalog.models import Book
from apps.fines.models import Fine, FineReason, FineStatus
from apps.legal.models import LegalDocument
from apps.libraries.models import StaffRole
from apps.libraries.tests.factories import give_role, make_library, make_member, make_person
from apps.loans.models import Loan, LoanStatus, Reservation

pytestmark = pytest.mark.django_db


def client_for(user, language: str = "pt-BR") -> APIClient:
    client = APIClient(HTTP_ACCEPT_LANGUAGE=language)
    client.force_authenticate(user)
    return client


def event(action, *, actor=None, library=None, target=None, when=None, **metadata):
    created = record(action, actor=actor, library=library, target=target, **metadata)
    if when is not None:  # audit events refuse save(): move the date with an update
        AuditEvent.objects.filter(pk=created.pk).update(created_at=when)
    return created


def local(day: date, hour: int = 12, minute: int = 0) -> datetime:
    return timezone.make_aware(datetime.combine(day, time(hour, minute)))


@pytest.fixture
def library():
    return make_library()


@pytest.fixture
def owner(library):
    person = make_person(0, full_name="Ana Dona")
    give_role(person, library, StaffRole.OWNER)
    return person


@pytest.fixture
def manager(library):
    person = make_person(1, full_name="Diego Gerente")
    give_role(person, library, StaffRole.MANAGER)
    return person


@pytest.fixture
def worker(library):
    person = make_person(2, full_name="Maria Funcionária")
    give_role(person, library, StaffRole.WORKER)
    return person


@pytest.fixture
def member(library):
    person = make_person(3, full_name="Carla Membro")
    make_member(person, library)
    return person


@pytest.fixture
def admin():
    return make_person(4, full_name="Admin Plataforma", is_superuser=True, is_staff=True)


@pytest.fixture
def loan(library, member):
    book = Book.objects.create(library=library, title="O Cortiço", age_rating="L")
    copy = catalog.add_copies(book, 1)[0]
    return Loan.objects.create(
        library=library,
        member=member,
        copy=copy,
        status=LoanStatus.ACTIVE,
        hold_until=timezone.localdate(),
        due_date=timezone.localdate() + timedelta(days=3),
    )


def results(response) -> list[dict]:
    assert response.status_code == 200, response.content
    return response.json()["results"]


# --- Access -----------------------------------------------------------------------------------


def test_only_owners_and_managers_of_the_library_open_it(library, owner, manager, worker, member):
    url = reverse("library-audit", args=[library.pk])
    assert client_for(owner).get(url).status_code == 200
    assert client_for(manager).get(url).status_code == 200
    assert client_for(worker).get(url).status_code == 403
    assert client_for(member).get(url).status_code == 403
    assert APIClient().get(url).status_code == 403
    other = make_library("Outra", cnpj="11444777000161")
    outsider = make_person(5)
    give_role(outsider, other, StaffRole.OWNER)
    assert client_for(outsider).get(url).status_code == 403
    assert (
        client_for(worker).get(reverse("library-audit-options", args=[library.pk])).status_code
        == 403
    )


def test_platform_view_is_for_the_platform_admin_only(owner, admin):
    assert client_for(owner).get(reverse("platform-audit")).status_code == 403
    assert client_for(admin).get(reverse("platform-audit")).status_code == 200


# --- What the library sees --------------------------------------------------------------------


def test_library_sees_its_own_events_only(library, manager, member, loan):
    other = make_library("Outra", cnpj="11444777000161")
    event(Action.LOAN_RETURNED, actor=manager, library=library, target=loan, condition="damaged")
    event(Action.LOAN_REQUESTED, actor=member, library=other)
    event(Action.LOGIN, actor=member)  # the member's own account: not the library's business
    event(Action.DATA_EXPORTED, actor=member, target=member, format="json")

    rows = results(client_for(manager).get(reverse("library-audit", args=[library.pk])))
    assert [row["action"] for row in rows] == [Action.LOAN_RETURNED]
    row = rows[0]
    assert row["action_label"] == "Empréstimo devolvido"
    assert row["actor"] == {"id": manager.pk, "name": "Diego Gerente", "role": "manager"}
    assert row["target"] == "O Cortiço · tombo 000001 · Carla Membro"
    assert row["summary"] == "Danificado"
    assert row["category"] == "loans"


def test_readable_details(library, owner, manager, member, loan):
    fine = Fine.objects.create(
        library=library,
        member=member,
        loan=loan,
        reason=FineReason.LOST,
        amount="50.00",
        status=FineStatus.OPEN,
    )
    event(
        Action.FINE_CHARGED,
        actor=manager,
        library=library,
        target=fine,
        amount="50.00",
        reason="lost",
    )
    event(
        Action.PERSONAL_DATA_VIEWED,
        actor=manager,
        library=library,
        view="dashboard.overdue",
        user_ids=[member.pk],
    )
    event(
        Action.CARD_REGENERATED,
        actor=manager,
        library=library,
        target=member,
        old_number="45108679",
        new_number="69836514",
    )
    event(
        Action.STAFF_UPDATED,
        actor=owner,
        library=library,
        changes={"is_active": [True, False]},
    )
    event(
        Action.SPECIAL_DAY_ADDED,
        actor=owner,
        library=library,
        date="2026-12-25",
        end_date=None,
        opens="08:00",
        closes="18:00",
        reason="",
        for_holiday=True,
        deadlines_moved=1,
    )
    rows = {
        row["action"]: row
        for row in results(client_for(owner).get(reverse("library-audit", args=[library.pk])))
    }

    charged = rows[Action.FINE_CHARGED]
    assert charged["target"] == "Carla Membro · R$ 50,00"
    assert charged["summary"] == "R$ 50,00 · Item perdido"

    viewed = rows[Action.PERSONAL_DATA_VIEWED]
    assert viewed["summary"] == "Painel: atrasados agora · 1 pessoa"
    assert {"label": "Membros", "value": "Carla Membro"} in viewed["details"]

    card = rows[Action.CARD_REGENERATED]
    assert {"label": "Número da carteirinha", "value": "4510 8679 → 6983 6514"} in card["details"]

    assert rows[Action.STAFF_UPDATED]["summary"] == "ativo: sim → não"
    assert rows[Action.SPECIAL_DAY_ADDED]["summary"] == (
        "25/12/2026 · feriado, fechada · Prazos movidos: 1"
    )
    assert rows[Action.FINE_CHARGED]["actor"]["role"] == "manager"
    assert rows[Action.STAFF_UPDATED]["actor"]["role"] == "owner"


def test_labels_follow_the_language(library, manager, loan):
    event(Action.LOAN_RETURNED, actor=manager, library=library, target=loan, condition="good")
    rows = results(client_for(manager, "en").get(reverse("library-audit", args=[library.pk])))
    assert rows[0]["action_label"] == "Loan returned"
    assert rows[0]["summary"] == "Good"
    assert rows[0]["target"] == "O Cortiço · reg. no. 000001 · Carla Membro"


def test_filters(library, owner, manager, member, loan):
    today = timezone.localdate()
    event(Action.LOAN_REQUESTED, actor=member, library=library, target=loan, when=local(today))
    event(Action.FINE_WAIVED, actor=manager, library=library, when=local(today), amount="5.00")
    event(Action.BOOK_UPDATED, actor=owner, library=library, when=local(today - timedelta(days=10)))
    url = reverse("library-audit", args=[library.pk])
    client = client_for(owner)

    def actions(**params) -> list[str]:
        rows = results(client.get(url, params))
        return [row["action"] for row in rows if row["action"] != Action.AUDIT_VIEWED]

    assert actions(category="fines") == [Action.FINE_WAIVED]
    assert actions(action=Action.LOAN_REQUESTED) == [Action.LOAN_REQUESTED]
    assert actions(person="diego") == [Action.FINE_WAIVED]
    # Same time: newest id first.
    assert actions(start=str(today - timedelta(days=3))) == [
        Action.FINE_WAIVED,
        Action.LOAN_REQUESTED,
    ]
    assert actions(end=str(today - timedelta(days=5))) == [Action.BOOK_UPDATED]

    bad = client.get(url, {"start": str(today), "end": str(today - timedelta(days=1))})
    assert bad.status_code == 400
    assert bad.json()["detail"] == "A data de início deve ser igual ou anterior à data de fim."
    assert client.get(url, {"start": "15/12/2026"}).status_code == 400


def test_days_follow_sao_paulo_time(library, owner, member):
    day = date(2026, 12, 10)
    # 23:30 in São Paulo is already the next day in UTC: it still belongs to the 10th.
    event(Action.MEMBER_JOINED, actor=member, library=library, when=local(day, 23, 30))
    url = reverse("library-audit", args=[library.pk])
    on_the_day = results(client_for(owner).get(url, {"start": "2026-12-10", "end": "2026-12-10"}))
    assert len(on_the_day) == 1
    assert on_the_day[0]["created_at"].startswith("2026-12-10T23:30")
    next_day = results(client_for(owner).get(url, {"start": "2026-12-11", "end": "2026-12-11"}))
    assert next_day == []


def test_filter_options_list_categories_with_their_actions(library, owner):
    response = client_for(owner).get(reverse("library-audit-options", args=[library.pk]))
    categories = {c["value"]: c for c in response.json()["categories"]}
    assert categories["fines"]["label"] == "Multas"
    assert {"value": "fines.waived", "label": "Multa perdoada"} in categories["fines"]["actions"]
    every = [a["value"] for c in categories.values() for a in c["actions"]]
    assert "auth.login" not in every  # never a library event


def test_opening_the_log_is_recorded_once_per_window(library, owner):
    url = reverse("library-audit", args=[library.pk])
    client = client_for(owner)
    client.get(url, {"category": "fines", "person": "Maria"})
    client.get(url, {"page": 1})
    views = AuditEvent.objects.filter(action=Action.AUDIT_VIEWED)
    assert views.count() == 1
    view = views.get()
    assert view.actor == owner and view.library == library
    assert view.metadata == {"filters": {"category": "fines", "person": "Maria"}}

    views.update(created_at=timezone.now() - timedelta(minutes=11))
    client.get(url)
    assert AuditEvent.objects.filter(action=Action.AUDIT_VIEWED).count() == 2
    # ...and it shows up in the log itself, readable.
    rows = results(client.get(url, {"category": "management"}))
    assert rows[-1]["summary"] == "Filtros: Categoria: Multas, Pessoa: Maria"


def test_query_count_does_not_grow_with_rows(library, owner, manager, member, loan):
    url = reverse("library-audit", args=[library.pk])

    def add_batch() -> None:
        event(Action.LOAN_RETURNED, actor=manager, library=library, target=loan, condition="good")
        event(Action.PERSONAL_DATA_VIEWED, actor=manager, library=library, user_ids=[member.pk])
        event(Action.MEMBER_JOINED, actor=member, library=library)
        event(Action.FINE_WAIVED, actor=owner, library=library, amount="1.00")

    add_batch()
    client = client_for(owner)
    client.get(url)  # the view record is written on the first call
    with CaptureQueriesContext(connection) as few:
        client.get(url)
    for _ in range(10):
        add_batch()
    with CaptureQueriesContext(connection) as many:
        client.get(url)
    assert len(many) == len(few)


def test_missing_records_have_no_label(library, owner):
    event(Action.BOOK_UPDATED, actor=owner, library=library, fields=["title"])
    AuditEvent.objects.filter(action=Action.BOOK_UPDATED).update(
        target_type="catalog.book", target_id="999999"
    )
    row = results(client_for(owner).get(reverse("library-audit", args=[library.pk])))[0]
    assert row["target"] == ""
    assert row["summary"] == "Campos: título"


# --- Platform view ----------------------------------------------------------------------------


def test_platform_view_shows_platform_events_without_member_data(library, admin, owner, member):
    doc = LegalDocument.objects.create(
        kind="terms", version=7, title_pt="T", title_en="T", content_pt="x", content_en="x"
    )
    event(Action.LIBRARY_CREATED, actor=admin, library=library, target=library)
    event(Action.LEGAL_DOCUMENT_PUBLISHED, actor=admin, target=doc, kind="terms", version=7)
    event(Action.LOGIN, actor=admin)
    # Not for the platform view:
    event(Action.LOGIN, actor=member)
    event(Action.LOGIN_FAILED, attempted_cpf="39172584637")
    event(Action.LIBRARY_UPDATED, actor=owner, library=library, target=library)
    event(Action.LOAN_REQUESTED, actor=member, library=library)
    event(Action.PERSONAL_DATA_VIEWED, actor=owner, library=library, user_ids=[member.pk])

    response = client_for(admin).get(reverse("platform-audit"))
    rows = results(response)
    assert {row["action"] for row in rows} == {
        Action.LIBRARY_CREATED,
        Action.LEGAL_DOCUMENT_PUBLISHED,
        Action.LOGIN,
    }
    created = next(row for row in rows if row["action"] == Action.LIBRARY_CREATED)
    assert created["library"] == "Biblioteca Central"
    assert created["target"] == "Biblioteca Central"
    assert created["actor"]["role"] == "platform_admin"
    published = next(row for row in rows if row["action"] == Action.LEGAL_DOCUMENT_PUBLISHED)
    assert published["target"] == "Termos de Uso · versão 7"
    assert "39172584637" not in response.content.decode()
    assert "Carla Membro" not in response.content.decode()

    only_legal = results(client_for(admin).get(reverse("platform-audit"), {"category": "legal"}))
    assert [row["action"] for row in only_legal] == [Action.LEGAL_DOCUMENT_PUBLISHED]
    options = client_for(admin).get(reverse("platform-audit-options")).json()["categories"]
    assert [c["value"] for c in options] == ["libraries", "legal", "access"]


# --- Personal-data reads now logged on Empréstimos, Multas and Filas ---------------------------


def viewed(view: str) -> AuditEvent:
    return AuditEvent.objects.get(action=Action.PERSONAL_DATA_VIEWED, metadata__view=view)


def test_loans_page_records_who_was_listed(library, worker, member, loan):
    client_for(worker).get(reverse("library-loans", args=[library.pk]))
    assert viewed("loans").metadata["user_ids"] == [member.pk]


def test_empty_loans_page_records_nothing(library, worker):
    client_for(worker).get(reverse("library-loans", args=[library.pk]))
    assert not AuditEvent.objects.filter(action=Action.PERSONAL_DATA_VIEWED).exists()


def test_every_fines_list_records_who_was_listed(library, worker, member, loan):
    fine = Fine.objects.create(
        library=library,
        member=member,
        loan=loan,
        reason=FineReason.LATE,
        amount="3.00",
        status=FineStatus.OPEN,
    )
    client_for(worker).get(reverse("library-fines", args=[library.pk]), {"status": "open"})
    logged = viewed("fines.open")
    assert logged.metadata["user_ids"] == [member.pk]
    assert logged.metadata["fines"] == [fine.pk]


def test_waiting_line_of_an_item_records_who_was_listed(library, worker, member, loan):
    Reservation.objects.create(member=member, library=library, book=loan.copy.book)
    client_for(worker).get(reverse("book-queue", args=[library.pk, loan.copy.book.pk]))
    assert viewed("queue").metadata["user_ids"] == [member.pk]


def test_browser_names():
    firefox = "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0"
    edge = (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0 Safari/537.36 Edg/131.0"
    )
    iphone = (
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 "
        "(KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
    )
    assert browser(firefox) == "Firefox · Linux"
    assert browser(edge) == "Edge · Windows"
    assert browser(iphone) == "Safari · iOS"
    assert browser("") == ""
