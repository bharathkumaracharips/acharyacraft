# Acharya Craft (`acharyacraft`)

Industrial monorepo structure with a modular Rust backend (`apps/api`) and a Next.js App Router frontend (`apps/web`).
The database layer in `apps/api/src/infrastructure/db` is intentionally kept engine-agnostic until the database technology is finalized.

## Directory Structure

- `apps/api/` — Rust backend following layered/clean architecture (`api`, `application`, `domain`, `infrastructure`, `config`, `error`)
- `apps/web/` — Latest Next.js frontend (TypeScript, App Router, Tailwind CSS)
- `packages/contracts/` — Shared API contracts and schemas
- `infra/` — Dockerfiles and Compose configuration
- `docs/` — Architecture notes and ADRs
- `scripts/` — Automation and developer tooling scripts

## Getting Started

1. Copy `.env.example` to `.env` and adjust values as needed.
2. Run backend: `make dev-api`
3. Run frontend: `make dev-web`
