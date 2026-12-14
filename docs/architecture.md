# Architecture Overview

## Stack
- **Backend (`apps/api`)**: Rust service structured with layered architecture (`api`, `application`, `domain`, `infrastructure`).
- **Frontend (`apps/web`)**: Next.js (App Router, TypeScript, Tailwind CSS).
- **Database**: Pending selection. Repository traits live in `apps/api/src/domain/repositories.rs`, and the concrete database adapter will be implemented in `apps/api/src/infrastructure/db/`.

## Dependency Direction
`api` -> `application` -> `domain` <- `infrastructure`
