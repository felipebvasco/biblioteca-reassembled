# Biblioteca Reassembled

A multi-tenant library management system for private libraries in Brazil, built to comply with the
**LGPD** and Brazilian data standards.

> 🚧 **Status:** planning. No application code yet.

## Features (planned)

- Independent libraries sharing one platform, each with its own staff, collection and members
- Roles: platform admin, library owner, manager, worker, visitor
- Catalog of books and magazines, with automatic ISBN lookup
- Loans, renewals, reservations and fines
- Interface in Português (pt-BR) and English

See [docs/requirements.md](docs/requirements.md) for the full requirements and roadmap.

## Tech stack

Django + Django REST Framework · React + TypeScript (Vite) · Mantine · PostgreSQL · Docker Compose

## Contributing

- `main` is protected: open a pull request from a branch such as `feat/...` or `fix/...`.
- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).
