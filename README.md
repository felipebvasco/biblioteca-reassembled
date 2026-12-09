# Hub dos Livros

_Repository: `biblioteca-reassembled`._

A multi-tenant library management system for private libraries in Brazil, built to comply with the
**LGPD** and Brazilian data standards.

> 🚧 **Status:** Phase 1 in progress. Done so far: accounts and login, libraries and staff roles,
> joining libraries (with guardian and staff approval for ages 15–17), Terms of Use / Privacy
> Policy consent and the audit log.

## Features (planned)

- Independent libraries sharing one platform, each with its own staff, collection and members
- Roles: platform admin, library owner, manager, worker, visitor
- Catalog of books and magazines, with automatic ISBN lookup
- Loans, renewals, reservations and fines
- Interface in Português (pt-BR) and English

See [docs/requirements.md](docs/requirements.md) for the full requirements and roadmap.

## Tech stack

Django + Django REST Framework · React + TypeScript (Vite) · Mantine · PostgreSQL · Docker Compose

## Running locally

Requirements: Docker with the Compose plugin.

```bash
cp .env.example .env        # first time only; adjust values if you like
docker compose up --build
```

| Service | URL |
|---|---|
| Frontend (React) | http://localhost:5173 |
| API (Django) | http://localhost:8000/api/ |
| Health check | http://localhost:8000/api/health/ |
| Mailpit (emails sent by the app) | http://localhost:8025 |
| Django admin | http://localhost:8000/admin/ |

During development no email really leaves your machine: confirmation and password-reset emails
appear in Mailpit, so any made-up address works.

Create a platform admin (manages libraries at http://localhost:5173/platform/libraries and has
Django admin access):

```bash
docker compose exec backend python manage.py createsuperuser
```

CPFs are validated with their check digits. For testing, use generated numbers such as
`529.982.247-25` or `111.444.777-35`, or any online CPF generator.

Useful commands:

```bash
docker compose exec backend pytest                         # backend tests
docker compose exec backend ruff check .                   # backend lint
docker compose exec backend python manage.py makemigrations
docker compose exec frontend npm test                      # frontend tests
docker compose exec frontend npm run lint
docker compose exec backend python manage.py axes_reset   # clear login lockouts
docker compose exec backend python manage.py prune_audit_log  # delete audit events older than 1 year (run daily in production)
docker compose exec backend python manage.py end_guardianships  # delete guardian data of members who turned 18 (run daily in production)
docker compose down                                        # stop (add -v to also wipe the database)
```

After frontend dependencies change (`package.json`), rebuild with fresh `node_modules`:

```bash
docker compose up -d --build --renew-anon-volumes frontend
```

Translations: backend texts are in English in the code and translated in
`backend/locale/pt_BR/LC_MESSAGES/django.po`; after adding texts run
`docker compose exec backend python manage.py makemessages -l pt_BR --no-obsolete --ignore=conftest.py`,
translate the new entries, and restart the backend (it compiles them on start).
Frontend texts live in `frontend/src/locales/*.json`.

## Project structure

```
backend/    Django + Django REST Framework API
  config/   settings and root URLs
  apps/     Django apps (core, accounts, ...)
frontend/   React + TypeScript (Vite) app with Mantine and i18n (pt-BR / en)
docs/       requirements and design documents
```

## Contributing

- `main` is protected: open a pull request from a branch such as `feat/...` or `fix/...`.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).
