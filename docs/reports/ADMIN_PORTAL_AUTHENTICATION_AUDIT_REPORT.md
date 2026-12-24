# Admin Portal Authentication Audit & Production Login Fix Report

## 1. Executive Summary
An end-to-end audit of ShikshaElite's Admin Portal authentication (`https://shikshaelite.com/admin/login`) uncovered **two concrete defects** that produce the exact generic error:

> `"Unable to sign in to this portal. Please check your credentials or use the correct login portal."`

Plus a lack of structured internal diagnostic logging to distinguish failure causes without leaking account state to public callers.

## 2. Architecture & Actual Login Request Flow

- **Frontend login page**: `frontend/src/features/admin/AdminLoginPage.tsx`
- **API client**: `frontend/src/lib/api/client.ts` (`baseURL: "/api/v1"`, `withCredentials: true`)
- **Actual login endpoint**: `POST /api/v1/admin/auth/login/` (aliased from `config/urls.py` → `AdminLoginView.as_view()`)
- **Nginx proxy**: `infrastructure/nginx/conf.d/default.conf` proxies `/api/` → `http://backend_upstream` (`backend:8000`) with `X-Forwarded-Proto: https`
- **Backend view**: `backend/apps/accounts/views.py` → `AdminLoginView`
- **Backend auth service**: `backend/apps/accounts/services/portal_authentication.py` → `authenticate_for_portal(request, email, password, portal="admin")`
- **Custom User model**: `backend/apps/accounts/models.py` → `User` (`USERNAME_FIELD = "email"`, no `username` field)
- **Token & cookies**: SimpleJWT access + rotating refresh tokens issued in JSON body (`access`) and HttpOnly cookies (`se_access`, `se_refresh`, `SameSite=Lax`, `Path=/`). Backed by `UserSession` table for active device revocation.
- **Session hydration**: `AuthProvider.tsx` calls `GET /api/v1/auth/me/` (`CookieJWTAuthentication` reads `Authorization: Bearer` header or `se_access` cookie).
- **Route guard**: `frontend/src/app/router/ProtectedRoute.tsx` → `AdminProtectedRoute`.

## 3. Root Causes Found (Evidence-Based)

### Root Cause A — Case-Sensitive Email Lookup on PostgreSQL
**File**: `backend/apps/accounts/services/portal_authentication.py` (previously lines 55–57)

```python
normalized_email = (email or "").strip().lower()
user = authenticate(request, email=normalized_email, password=password)
```

Django's default `ModelBackend` runs an exact `=` query on `email`. On PostgreSQL, `=` is **case-sensitive**, and `BaseUserManager.normalize_email()` only lowercases the **domain** part, not the local part. Any account whose stored email contains uppercase letters fails `authenticate()` even with the correct password.

### Root Cause B — Backend/Frontend Superuser Policy Mismatch
- **Backend** (`portal_authentication.py` & `common/permissions/__init__.py`) explicitly grants Admin Portal access when `user.is_superuser or user.role in {"SUPER_ADMIN", "ADMIN", "MODERATOR"}`.
- **Serializer** (`backend/apps/accounts/serializers.py` `UserSerializer`) did **not** expose `is_superuser` or `is_staff`.
- **Frontend login** (`AdminLoginPage.tsx`) checked only `ADMIN_PORTAL_ROLES.has(role)` and rejected HTTP `200` responses if `user.is_superuser=True` but `user.role` was not one of those three roles — clearing the token and displaying the exact generic error string.
- **Frontend guard** (`ProtectedRoute.tsx`) similarly checked only `allowedRoles.includes(user.role)` without considering `is_superuser` for `AdminProtectedRoute`.

### Root Cause C — Missing Internal Diagnostic Logging
`authenticate_for_portal()` wrote generic `PORTAL_LOGIN_FAILED_ADMIN` audit logs without distinguishing `user_not_found`, `invalid_password`, `account_inactive`, or `portal_role_denied`, and emitted no structured logger output with correlation IDs.

## 4. Fixes Implemented

1. **Case-insensitive PostgreSQL-safe authentication** (`backend/apps/accounts/services/portal_authentication.py`):
   - Added `_authenticate_email_ci()` which locates the user via `email__iexact`, then delegates to Django `authenticate()` with the stored exact email.
   - Emits safe structured `apps.accounts.auth` log entries with a `correlation_id` and records `reason` (`user_not_found`, `invalid_password`, `account_inactive`, `portal_role_denied`) in `AuditLog.metadata`.
   - Never logs passwords, tokens, or secrets; public `401` response remains identical for anti-enumeration.
2. **Backend/frontend superuser alignment**:
   - Exposed read-only `is_staff` and `is_superuser` in `UserSerializer` (`backend/apps/accounts/serializers.py`) and `User` interface (`frontend/src/types/index.ts`).
   - Updated `AdminLoginPage.tsx` and `AdminProtectedRoute` (`ProtectedRoute.tsx`) to allow `user.is_superuser === true` strictly on the Admin Portal (Candidate and Employer portals continue to block superusers).
   - Added safe client-side console warning on login failure with `endpoint`, `status`, `errorCode`, and `correlationId` (never credentials).
3. **Read-only account diagnostic command**:
   - Added `backend/apps/accounts/management/commands/diagnose_admin_account.py` (`python manage.py diagnose_admin_account <email>`) which inspects account flags without modifying records or printing passwords.

## 5. Files Modified / Added
- `backend/apps/accounts/services/portal_authentication.py`
- `backend/apps/accounts/serializers.py`
- `backend/apps/accounts/management/commands/diagnose_admin_account.py` (new)
- `backend/tests/test_admin_auth_regression.py` (new)
- `frontend/src/types/index.ts`
- `frontend/src/features/admin/AdminLoginPage.tsx`
- `frontend/src/app/router/ProtectedRoute.tsx`

## 6. Verification & Tests
- **Backend pytest**: `tests/test_admin_auth_regression.py`, `tests/test_portal_isolation.py`, `tests/test_admin_rbac.py`, `tests/test_auth_and_candidate.py` — **9 passed** (0 failed, 37.34s).
  - Verified case-insensitive email login with uppercase stored emails & whitespace/uppercase input.
  - Verified Django superuser (`is_superuser=True`) with non-admin `role` can log into Admin Portal, receives `is_superuser: true`, and remains blocked (`401`) from Candidate & Employer portals.
  - Verified anti-enumeration `401` parity and structured `AuditLog` metadata (`reason`, `correlation_id`).
  - Verified `diagnose_admin_account` command outputs flags without exposing passwords.
- **Frontend Vitest**: `npm test` — **4/4 test files passed, 16/16 tests passed** (9.80s).
- **Frontend production build**: `tsc -b && vite build` — **Succeeded cleanly** (11.34s; zero TypeScript errors).

## 7. Production Deployment & Diagnosis Steps

```bash
cd /opt/shikshaelite
git pull origin main

# 1. Read-only check of the admin account (never prints password)
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backend \
  python manage.py diagnose_admin_account <admin-email>

# 2. Rebuild BOTH backend AND frontend_build + nginx (do NOT skip frontend_build!)
docker compose -f docker-compose.yml -f docker-compose.prod.yml build backend frontend_build nginx
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d backend celery_worker celery_beat frontend_build nginx

# 3. Inspect auth logs if login still fails
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail=50 backend
```

## 8. Remaining Notes & Security Reminders
- **Rotate the admin password** if it was exposed in any screenshot or unencrypted channel.
- In production `.env`, confirm `JWT_COOKIE_SECURE=True`, `CORS_ALLOWED_ORIGINS=https://shikshaelite.com`, and `CSRF_TRUSTED_ORIGINS=https://shikshaelite.com`.
- Production server SSH verification was not run from this local workspace; execute the commands in Section 7 on `/opt/shikshaelite`.
