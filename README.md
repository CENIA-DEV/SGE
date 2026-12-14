# MVP-ServicioCivil

> **Note:** Project description pending

## Prerequisites

- Python 3.12+
- Node.js 22+

## Developer Setup

This project uses **pre-commit** to automatically format and validate code before each commit.

Install it once on your machine:

```bash
pip install pre-commit
```

Then, from the repository root, install the Git hooks:

```bash
pre-commit install
```

To verify that everything is configured correctly, run:

```bash
pre-commit run --all-files
```

> **Note:** The first execution may take a little longer because `pre-commit` downloads the required tooling (Black, isort, Flake8, etc.) into isolated environments.


## Running with Docker Compose

From the repository root you can start the full stack (Postgres, backend, frontend, and the seed job):

```bash
# Copy env files once (if you do not have them yet)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# Build images and start all services
docker compose up --build
```

- Frontend: http://localhost:3000
- Backend API / docs: http://localhost:8000/docs

To stop and remove the containers:

```bash
docker compose down
```

To also wipe the Postgres volume (fresh database + seed on next start):

```bash
docker compose down -v
```

## Running Locally

### 1. Backend (FastAPI)

```bash
cd backend

# Copy and fill in environment variables
cp .env.example .env
```

Edit `backend/.env`:

```env
FRONTEND_URL="http://localhost:3000"
```

Then install dependencies and start the server:

```bash
# Install dependencies
uv sync

# Start the API server
uv run uvicorn app.main:app --reload --port 8000
```

API docs available at http://localhost:8000/docs

### 2. Frontend (Next.js)

In a separate terminal:

```bash
cd frontend
pnpm install
pnpm dev
```

> **Note:** This project uses **pnpm** as the package manager. Make sure you have it enabled via Corepack:

```bash
corepack enable
```

Open http://localhost:3000

## Deploying to GCP (dev)

The web app (frontend, backend, Cloud SQL) is deployed to Cloud Run with the
`gcloud` scripts in [`deploy/`](deploy/README.md); the evaluation pipeline is
deployed from [`backend/data/gcp_workflow`](backend/data/gcp_workflow/README.md).

## License

[MIT](LICENSE)
