# Biblioteca Reassembled

A multi-tenant library management system for private libraries in Brazil, built to comply with the
**LGPD** and Brazilian data standards.

> 🚧 **Status:** Phase 1 in progress. Project scaffold only, no features yet.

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

Useful commands:

```bash
docker compose exec backend pytest                         # backend tests
docker compose exec backend ruff check .                   # backend lint
docker compose exec backend python manage.py makemigrations
docker compose exec frontend npm test                      # frontend tests
docker compose exec frontend npm run lint
docker compose down                                        # stop (add -v to also wipe the database)
```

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
