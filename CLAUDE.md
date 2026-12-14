# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SGE (Sistema de Gestión de Evaluaciones) — a platform for reviewing, filtering, and evaluating
job applicants for Chilean public-sector hiring processes ("Servicio Civil"). FastAPI backend +
Next.js frontend, Postgres, Docker Compose.

## Commands

### Running the stack

```bash
# Full stack (Postgres, backend, frontend, migrate + seed jobs)
docker compose up --build

# Reset DB volume (fresh DB + reseed on next start)
docker compose down -v
```

- Frontend: http://localhost:3000
- Backend API / docs: http://localhost:8000/docs

### Backend (from `backend/`)

```bash
uv sync                                            # install deps
uv run uvicorn app.main:app --reload --port 8000   # run dev server
uv run pytest                                      # run all tests
uv run pytest tests/test_health.py                 # run a single test file
uv run alembic revision --autogenerate -m "..."     # create a migration
uv run alembic upgrade head                        # apply migrations
uv run python -m app.seed                          # seed admin/evaluator users (idempotent)
uv run black app && uv run isort app && uv run flake8 app --config=.flake8
```

Migrations are applied automatically at backend startup via `run_migrations()` in
`app/db.py` (called from the FastAPI `lifespan`), and also by the dedicated `migrate`
service in `docker-compose.yml` before `seed`/`backend` start.

### Frontend (from `frontend/`)

```bash
corepack enable       # first time only, enables pnpm
pnpm install
pnpm dev               # dev server
pnpm build && pnpm start
pnpm lint
pnpm format            # prettier --write
pnpm format:check
```

### Deploy to GCP dev (repo root)

```bash
cp deploy/config.env.example deploy/config.env   # first time only
./deploy/setup.sh      # one-time infra: APIs, SAs, IAM, Cloud SQL, secrets (re-runnable)
./deploy/deploy.sh     # build, migrate and deploy backend + frontend to Cloud Run
./deploy/seed.sh       # seed users (idempotent)
./deploy/env-down.sh   # stop Cloud SQL + Neo4j VM outside QA hours (env-up.sh to start)
```

See `deploy/README.md`. In deployed environments the frontend proxies `/api/v1/*` to
the backend (`frontend/next.config.ts`, target `BACKEND_INTERNAL_URL` baked at build time)
so the auth cookie stays first-party across the two Cloud Run URLs.

### Pre-commit (repo root)

```bash
pip install pre-commit
pre-commit install
pre-commit run --all-files
```

Runs isort/black/flake8 on `backend/app/**.py` and prettier/eslint on
`frontend/(app|components|lib|hooks)/**.{ts,tsx}`.

## Architecture

### Backend (`backend/app/`)

- **Auth**: [fastapi-users](https://fastapi-users.github.io/) with a cookie transport +
  server-side (DB-backed, revocable) session strategy — see `app/users.py`. The single `User`
  table (`app/db.py`) doubles as the fastapi-users table and the app's profile/permissions model
  (role, `rut`, `position`, institution, per-user admin permission flags, etc.). There is no
  separate profile table.
- **Roles**: `user.role` is `"admin"` or `"evaluador"`. Admin capability is further split into
  granular boolean flags on `User` (`can_create_admins`, `can_manage_work_groups`,
  `can_view_all_processes`, ...) — see `ADMIN_PERMISSION_FIELDS` in `app/schemas/common.py` for
  the canonical field list. `current_admin_user` (in `app/users.py`) only checks `role == "admin"`;
  individual routers must additionally check the specific permission flag they need.
- **Router composition**: `app/api/router.py` assembles all routers under `settings.api_v1_prefix`
  (`/api/v1`). Feature routers live in `app/api/routers/`; the larger ones are packages
  (`admin/`, `evaluation_processes/`, `guidelines/`, `work_groups/`) whose `__init__.py` re-exports
  the routers and helpers under the old module path. Several resources (e.g. work groups,
  evaluation processes) expose parallel `admin_router` and `me_router` — the same resource viewed
  through an admin lens (broader access, permission-gated) vs. the current user's own scope. The
  frontend picks between them based on `my_access` returned on the resource (see
  `processApiBase()` in `frontend/lib/api/client.ts` and `updateEvaluationProcess()` in
  `frontend/lib/api/evaluation-processes.ts` for the pattern).
- **DB access**: SQLAlchemy 2.0 async ORM, all models declared directly in `app/db.py` (not split
  per-file) on a single `Base`. Sessions come from `get_async_session` and are injected via
  FastAPI `Depends`.
- **Schemas** (`app/schemas/`): Pydantic request/response models, organized by feature
  (`account.py`, `admin.py`, `evaluation_process.py`, `guideline.py`, `user.py`, `work_group.py`),
  with shared building blocks (permission flags, profile fields, `ManagedWorkGroupBrief`) factored
  into `common.py`.
- **Core domain objects**: `User`, `WorkGroup`/`WorkGroupMember`/`WorkGroupManager` (evaluators
  grouped under work groups, each group has one or more managing admins), `Guideline` ("pauta" —
  an evaluation rubric/document), `EvaluationProcess` (a hiring process: applicants spreadsheet +
  guideline + results, with lifecycle status `draft → eval_ready → in_evaluation → completed` and
  a separate `archived`/`is_active` state).
- **File storage**: applicant spreadsheets are stored in Google Cloud Storage
  (`app/services/gcs/`); only the `.xls` (HTML-table) export downloaded from the applications
  portal is accepted, up to 50MB.
- **Guideline generation**: `app/services/gemini_service.py` calls Vertex AI (Gemini) with a
  structured `response_schema` to draft a pauta from a job description; the blocking SDK call is
  always run via `asyncio.to_thread` from the `/guidelines/generate-draft` endpoint. Disabled with
  a 503 (not a startup failure) when `GOOGLE_CLOUD_PROJECT` is unset.
- **Email**: `app/services/email.py` + `app/services/email_templates.py`; if `SMTP_HOST` is unset,
  emails are logged to the console instead of sent (dev mode).
- Backend-only formatting/linting (isort/black/flake8) applies to `backend/app/`, not `backend/tests/`.

### Frontend (`frontend/`)

- Next.js App Router with two role-scoped route groups: `app/(admin)/` and `app/(evaluador)/`.
  Each has its own `layout.tsx` that calls `getCurrentUser()` (`lib/session-server.ts`, a server-
  only fetch to `/api/v1/users/me` forwarding cookies) and redirects: to `/login` if unauthenticated,
  `/onboarding` if `must_complete_profile`, or across groups if the role doesn't match
  (`(admin)` requires `role === "admin"`, redirects evaluators to `/panel`).
- `lib/api/` is the single client for the FastAPI backend — every backend call goes through a
  typed function here (not ad hoc `fetch` in components). It talks to
  `NEXT_PUBLIC_BACKEND_URL` (browser-facing) while `lib/session-server.ts` uses
  `BACKEND_INTERNAL_URL` (server-to-server, e.g. the docker-compose service name) — keep this
  browser-vs-server URL split when adding new server-side data fetching.
  cookie-based sessions: mutating calls pass `credentials: "include"`.
- Session/role helpers (`initialsFromName`, `roleLabel`, `toRole`) live in `lib/session.ts`
  (client-safe) as opposed to `lib/session-server.ts` (server-only, uses `next/headers`).
- Design system: gob.cl government UI kit, applied to `frontend/**/*.{tsx,ts,css}`. Read before
  touching styling/layout.

  ### SGE Design System ← gob.cl UI Kit

  #### Colors

  - Tokens in `styles/gob-cl-tokens.css`; shadcn semantic mapping in `app/globals.css` (`:root`).
  - Use semantic classes: `bg-primary`, `text-foreground`, `border-border`, `bg-surface`, `bg-institutional-red`.
  - Light primary: **darken-4** `#00135A` (footer blue). Dark: **lighten-1** `#4282E0` (contrast on dark UI). Text on primary: white.
  - Light/dark theme: toggle switch in the navbar (`ThemeToggle`); `.dark` class on `<html>`.
  - Dark: surface `#373737`, focus `#D8D7FA`, error `#F37874`.
  - States: `success` / `warning` / `caution` / `info` / `error-muted` (don't hardcode arbitrary amber/sky/emerald). `warning` is the kit's deep-orange «advertencia»; `caution` is the yellow for non-blocking notices.
  - Institutional stripe: `gov-stripe` (kit blue + red).
  - Focus: `--gob-focus` (`#FFBE5C`); don't substitute `primary` in focus rings.

  #### Typography

  - Global family: **Roboto** (`--font-sans` in `app/layout.tsx`).
  - Body default ~16px, `line-height: 1.5`.
  - Scale defined as CSS custom properties (`--gob-body-s`, etc.) in `styles/gob-cl-tokens.css`
    and consumed in `app/globals.css` — not a TS module.

  #### Grid

  - Authenticated pages: the `AppShell` already wraps them with `gob-container`.
  - Don't add extra `max-w-7xl px-6` in pages; for narrow forms use only an internal `max-w-3xl` / `max-w-4xl`.
  - Layout grids: the `gob-grid` CSS utility class (4 → 8 → 12).

  #### Components

  ```tsx
  // ✅
  <main>…</main> // inside the shell there's already a gob-container

  // ❌
  <div className="mx-auto max-w-7xl px-6 pt-8 pb-24">
  ```

  ### gob.cl Grid (UI Kit v3)

  Use the grid from the Figma «Grilla» frame in product layouts.

  ##### Breakpoints

  | Viewport | min-width | Columns | Gutter | Margin | Content max-width |
  | --- | --- | --- | --- | --- | --- |
  | Mobile | 0 | 4 | 8px | 16px | fluid |
  | Tablet | 768px | 8 | 16px | 32px | fluid |
  | LG Tablet | 1024px | 12 | 24px | auto | 1024px |
  | Desktop | 1280px | 12 | 24px | auto | **1280px** |
  | 4K | 2560px | 12 | 24px | auto | **1440px** |

  ##### Rules

  - Page containers: the `gob-container` CSS utility class.
  - Layout grids: the `gob-grid` CSS utility class (4 → 8 → 12).
  - Don't invent max-widths other than 1280 (desktop) / 1440 (4K) without reason.
  - On mobile/tablet the content is fluid with fixed margins; at ≥1024 it centers.
  - Prefer column spans coherent with the breakpoint (e.g. don't assume 12 cols on mobile).

  ##### Example

  ```tsx
  <div className="gob-container">
    <div className="gob-grid">
      <div className="col-span-4 md:col-span-4 lg:col-span-8">Main</div>
      <div className="col-span-4 md:col-span-4 lg:col-span-4">Sidebar</div>
    </div>
  </div>
  ```

  Tokens/utilities defined in `styles/gob-cl-tokens.css` and `app/globals.css` (`@utility
  gob-container`, `@utility gob-grid`) — there is no `GobContainer`/`GobGrid` component or
  `lib/gob-cl-grid.ts` file.
- UI primitives in `components/ui/` (shadcn-style); feature components live flat in
  `components/`, with a few grouped subfolders (`components/directory/`, `components/process-detail/`).
- User-facing strings and copy are in Spanish (`es` locale, `lang="es"` in root layout).

## Language conventions

- **User-facing copy is in Spanish**: UI labels, toasts, error messages, emails.
- **Everything else is in English**: code comments, docstrings, identifiers (variables,
  functions, components, types), commit messages, test names, and log messages.

## Environment

Both `backend/.env` and `frontend/.env` are gitignored; copy from `.env.example` in each directory.
Required backend vars include `AUTH_SECRET` and `SEED_*` (admin/evaluator seed credentials) — the
app fails to start without these (`app/core/config.py` has no defaults for them). `DATABASE_URL`
is optional and defaults to `postgresql+asyncpg://sge:sge@db:5432/sge` (the docker-compose `db`
service) if unset. Every Google Cloud feature — GCS, Vertex AI / Gemini, Workflows and the data
pipeline — shares a single `GOOGLE_CLOUD_PROJECT` and `GOOGLE_CLOUD_LOCATION`; there are no
per-service project or location vars. What is left is feature-specific: `GCS_BUCKET` (required for
applicant file uploads), `GEMINI_MODEL` / `GEMINI_TIMEOUT_SECONDS`, `WORKFLOWS_NAME`. All are
optional — leaving `GOOGLE_CLOUD_PROJECT` unset disables guideline generation (503) without
affecting the rest of the app.
