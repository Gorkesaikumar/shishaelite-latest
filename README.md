# ShikshaElite Education Careers Platform

A specialist Indian education-sector recruitment marketplace built with **Django 5 + Django REST Framework + PostgreSQL + Redis + Celery + Celery Beat + React + Vite + TypeScript + shadcn/ui + Tailwind CSS + Docker + Nginx + Gunicorn**.

## Architecture

- `backend/` — Modular monolith Django REST API (`/api/v1/`) with 15 domain apps (`accounts`, `taxonomy`, `candidates`, `employers`, `institutions`, `jobs`, `applications`, `interviews`, `documents`, `notifications`, `talent_passport`, `billing`, `content`, `analytics`, `audit`).
- `frontend/` — React + TypeScript + Vite SPA using Tailwind CSS, Radix/shadcn/ui, TanStack Query, React Hook Form + Zod, Axios, and Recharts.
- `infrastructure/` — Production Dockerfiles and Nginx reverse proxy configuration.

## Docker Commands (Windows PowerShell & Linux/macOS)

1. Copy environment template:
   ```powershell
   Copy-Item .env.example .env
   ```

2. Start full development stack (PostgreSQL, Redis, Django, Celery Worker, Celery Beat, Vite):
   ```powershell
   docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
   ```

3. Run migrations & seed taxonomy:
   ```powershell
   docker compose exec backend python manage.py migrate
   docker compose exec backend python manage.py seed_taxonomy
   docker compose exec backend python manage.py createsuperuser
   ```

4. Run backend tests:
   ```powershell
   docker compose exec backend pytest
   ```

5. Build & start production stack (Gunicorn + Nginx):
   ```powershell
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up --build -d
   ```

6. Inspect services & logs:
   ```powershell
   docker compose ps
   docker compose logs -f backend
   docker compose logs -f celery_worker
   ```

## Local Verification (Without Docker)

- **Backend**:
  ```powershell
  cd backend
  python manage.py migrate
  python manage.py seed_taxonomy
  python -m pytest -v
  python manage.py runserver
  ```
- **Frontend**:
  ```powershell
  cd frontend
  npm install
  npm run test
  npm run build
  npm run dev
  ```

## Frontend Layout Architecture

- **`PublicLayout` (`frontend/src/components/layouts/PublicLayout.tsx`)**: Wraps all public marketing, informational, authentication, and job-discovery routes (`/`, `/about`, `/institutions`, `/for-schools`, `/career-resources`, `/contact`, `/jobs`, `/jobs/:slug`, `/login`, `/candidate/register`, `/employer/register`). Renders `Navbar`, `<Outlet />`, and the public `Footer`.
- **`AuthenticatedLayout` (`frontend/src/components/layouts/AuthenticatedLayout.tsx`)**: Shared footer-free shell for all authenticated role workspaces (`/candidate/*`, `/employer/dashboard`, `/admin/dashboard`, and future `/institution/*`, `/recruiter/*`, `/support/*`, `/reviewer/*`, `/content-editor/*` portals). Renders `Navbar` and full-height `<Outlet />` (`min-height: calc(100vh - var(--se-navbar-height, 84px))`) without importing or rendering the public `Footer`.
