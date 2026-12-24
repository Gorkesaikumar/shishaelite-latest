# ShikshaElite Production Security Checklist

## Application & Django
- [x] `DEBUG = False` enforced in `backend/config/settings/production.py`.
- [x] Startup fails fast if `DJANGO_SECRET_KEY`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `REDIS_URL`, or `CELERY_BROKER_URL` is missing.
- [x] Default dev secret key rejected in production.
- [x] JWT tokens stored in `HttpOnly`, `SameSite=Lax` cookies (`COOKIE_SECURE` controlled by `JWT_COOKIE_SECURE`).
- [x] Private candidate uploads (`PRIVATE_MEDIA_ROOT = /app/uploads`) are **never** served directly by Nginx.
- [ ] Set `SESSION_COOKIE_SECURE=True`, `CSRF_COOKIE_SECURE=True`, `JWT_COOKIE_SECURE=True`, `SECURE_SSL_REDIRECT=True`, and `SECURE_HSTS_SECONDS=31536000` **after** Let's Encrypt HTTPS is live.

## Containers & Networking
- [x] Backend container runs as non-root user (`appuser`).
- [x] Backend Dockerfile includes container `HEALTHCHECK`.
- [x] PostgreSQL and Redis do **not** publish host ports (`5432`/`6379` internal only).
- [x] Only Nginx binds public ports `80`/`443`.
- [x] Restart policy `unless-stopped` set on all persistent services.
- [x] Log rotation (`max-size: 10m`, `max-file: 3`) enabled in `docker-compose.prod.yml`.

## Nginx
- [x] `server_tokens off;` enabled.
- [x] Security headers: `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`.
- [x] `client_max_body_size 10M` and `proxy_read_timeout 120s` configured.
- [x] Django Admin isolated on `/django-admin/` so React `/admin/*` routes stay cleanly separated.

## Repository & Secrets
- [x] `.env`, `.env.*` (except `.env.example`), `*.sqlite3`, `backend/uploads/`, `backend/media/`, `backend/staticfiles/`, `node_modules/`, `dist/`, `*.pem`, `*.key`, `backups/` excluded via `.gitignore`.
- [x] GitHub Actions deploy workflow uses repository secrets only (no hardcoded SSH keys or passwords).
- [ ] Rotate all development passwords before production launch.
- [ ] Configure GitHub branch protection on `main` requiring CI checks to pass.
