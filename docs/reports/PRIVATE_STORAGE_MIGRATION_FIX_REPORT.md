# Private Storage & Migration Fix Report — ShikshaElite

**Date:** 2026-12-24  
**Backend:** Django 5.1.15 + Django REST Framework (Python 3.14.7 locally)  
**Affected Apps:** `apps.agreements`, `apps.audit`, `apps.candidates`  
**Status:** **COMPLETE (local implementation, migration generation & testing complete; production deployment NOT yet executed)**

---

## 1. Original Problem

Production reported pending Django model changes for `apps.agreements`, `apps.audit`, and `apps.candidates`, even though local Windows development reported:

```text
No changes detected in apps 'candidates', 'agreements', 'audit'
```

Because production runs Linux (`/app/uploads`) and local development ran Windows (`D:\shishkaelite-latest\backend\uploads`), Django detected a mismatch between the absolute paths baked into existing migration files and the runtime storage locations.

---

## 2. Root Cause & Affected Files

Each of the three apps instantiated `django.core.files.storage.FileSystemStorage` with a runtime-evaluated absolute filesystem path:

| App | File | Previous Implementation | Serialized Path in Historical Migrations |
| --- | --- | --- | --- |
| `apps.agreements` | `backend/apps/agreements/models.py` | `get_private_agreement_storage()` returning `FileSystemStorage(location=os.path.join(str(settings.PRIVATE_MEDIA_ROOT), "agreements"), base_url=None)` | `0001_initial.py`: `D:\\shishkaelite-latest\\backend\\uploads\\agreements` (4 fields) |
| `apps.audit` | `backend/apps/audit/models.py` | `get_private_signature_storage()` returning `FileSystemStorage(location=os.path.join(str(settings.PRIVATE_MEDIA_ROOT), "signatures"), base_url=None)` | `0002_authorizedsignature.py`: `D:\\shishkaelite-latest\\backend\\uploads\\signatures` (1 field) |
| `apps.candidates` | `backend/apps/candidates/models.py` | `FileSystemStorage(location=settings.PRIVATE_MEDIA_ROOT)` | `0001_initial.py`, `0003_alter_candidatedocument_doc_type_and_more.py`: `pathlib.PureWindowsPath('D:/shishkaelite-latest/backend/uploads')` (1 field) |

Additionally, during Django 5.1.15 source inspection, a subtle `FileSystemStorage` behavior was identified:

```python
@cached_property
def base_url(self):
    if self._base_url is not None and not self._base_url.endswith("/"):
        self._base_url += "/"
    return self._value_or_setting(self._base_url, settings.MEDIA_URL)
```

Passing `base_url=None` to `super().__init__` alone does **not** disable `base_url` in Django 5.1.15 — it falls back to `settings.MEDIA_URL` (`/media/`). Overriding `base_url` as a property returning `None` ensures `storage.base_url` is strictly `None` and `storage.url(...)` raises `ValueError("This file is not accessible via a URL.")`.

---

## 3. Storage Architecture Before & After

### Before
- Each app constructed `FileSystemStorage` with a concrete OS path (`os.path.join(...)` or `settings.PRIVATE_MEDIA_ROOT`).
- Django serialized those concrete paths into migrations.
- `get_private_agreement_storage()` and `get_private_signature_storage()` also called `os.makedirs(location, exist_ok=True)` at module import time.
- Passing `base_url=None` to `FileSystemStorage` fell back to `settings.MEDIA_URL`.

### After
Created `backend/common/storage.py` with `@deconstructible class PrivateFileSystemStorage(FileSystemStorage)`:
- Accepts `location_setting: str = "PRIVATE_MEDIA_ROOT"` and `subdirectory: str = ""` (plus `**kwargs`).
- Passes `location=None, base_url=None` to `super().__init__`.
- Resolves `base_location` and `location` dynamically via `@property` from `getattr(settings, self.location_setting)` (and `self.subdirectory` if set), so:
  - No absolute Windows or Linux path is ever serialized into migrations.
  - `@override_settings(PRIVATE_MEDIA_ROOT=...)` works seamlessly in tests.
  - No filesystem directory creation happens at module import time (Django's `FileSystemStorage._save` creates directories on write).
- Overrides `@property def base_url(self) -> None: return None` so public `/media/` URLs can never be generated.

Model storage instances:
- `apps/agreements/models.py`: `private_agreement_storage = PrivateFileSystemStorage(subdirectory="agreements")`
- `apps/audit/models.py`: `private_signature_storage = PrivateFileSystemStorage(subdirectory="signatures")`
- `apps/candidates/models.py`: `private_storage = PrivateFileSystemStorage()`

---

## 4. Files Changed

### Created
- `backend/common/storage.py`
- `backend/apps/agreements/migrations/0002_alter_agreement_pdf_file_and_more.py`
- `backend/apps/audit/migrations/0003_alter_authorizedsignature_signature_image.py`
- `backend/apps/candidates/migrations/0005_alter_candidatedocument_file.py`
- `backend/tests/test_private_storage.py`
- `docs/reports/PRIVATE_STORAGE_MIGRATION_FIX_REPORT.md`

### Modified
- `backend/apps/agreements/models.py`
- `backend/apps/audit/models.py`
- `backend/apps/candidates/models.py`

### Unchanged (Preserved)
- Historical applied migrations (`agreements/0001_initial.py`, `audit/0002_authorizedsignature.py`, `candidates/0001_initial.py`, `candidates/0003_alter_candidatedocument_doc_type_and_more.py`) were **not** edited.
- `config/settings/base.py`, `development.py`, `production.py`, `docker-compose.yml`, `docker-compose.prod.yml`, `infrastructure/docker/backend.Dockerfile`, and `infrastructure/nginx/conf.d/default.conf` required no changes.

---

## 5. Migrations Generated & Operations Reviewed

1. **`agreements.0002_alter_agreement_pdf_file_and_more`** (depends on `agreements.0001_initial`)
   - `AlterField` on `Agreement.pdf_file` → `storage=common.storage.PrivateFileSystemStorage(subdirectory='agreements')`
   - `AlterField` on `AgreementSignature.seal_image` → `storage=common.storage.PrivateFileSystemStorage(subdirectory='agreements')`
   - `AlterField` on `AgreementSignature.signature_image` → `storage=common.storage.PrivateFileSystemStorage(subdirectory='agreements')`
   - `AlterField` on `AgreementVersion.pdf_file` → `storage=common.storage.PrivateFileSystemStorage(subdirectory='agreements')`
2. **`audit.0003_alter_authorizedsignature_signature_image`** (depends on `audit.0002_authorizedsignature`)
   - `AlterField` on `AuthorizedSignature.signature_image` → `storage=common.storage.PrivateFileSystemStorage(subdirectory='signatures')`
3. **`candidates.0005_alter_candidatedocument_file`** (depends on `candidates.0004_area_candidatesequence_city_and_more`)
   - `AlterField` on `CandidateDocument.file` → `storage=common.storage.PrivateFileSystemStorage()`

`python manage.py migrate --plan` confirmed **only** these 6 `AlterField` metadata operations — no table creations, deletions, renames, or column type changes.

---

## 6. Verification of No Absolute Paths in New Migrations

`Select-String` scan for `D:\\|D:/|/app/uploads|/opt/shikshaelite` across `apps/{agreements,audit,candidates}/migrations/*.py`:
- **New migrations (`agreements/0002`, `audit/0003`, `candidates/0005`):** **0 matches.**
- **Historical applied migrations (intentionally untouched):**
  - `agreements/migrations/0001_initial.py` (lines 55, 173, 220, 221)
  - `audit/migrations/0002_authorizedsignature.py` (line 23)
  - `candidates/migrations/0001_initial.py` (line 99)
  - `candidates/migrations/0003_alter_candidatedocument_doc_type_and_more.py` (line 23)

---

## 7. Preservation of Existing Upload Paths

| Field | Upload Path (`upload_to`) | Resolved Relative Subdir |
| --- | --- | --- |
| `Agreement.pdf_file` | `agreement_pdf_upload_path` (`pdfs/{fy}/{id}/{filename}`) | `agreements/pdfs/...` |
| `AgreementVersion.pdf_file` | `agreement_version_pdf_upload_path` (`versions/{agreement_id}/{version_number}/{filename}`) | `agreements/versions/...` |
| `AgreementSignature.signature_image` | `agreement_signature_upload_path` (`signatures/{agreement_id}/{uuid}.{ext}`) | `agreements/signatures/...` |
| `AgreementSignature.seal_image` | `agreement_signature_upload_path` (`signatures/{agreement_id}/{uuid}.{ext}`) | `agreements/signatures/...` |
| `AuthorizedSignature.signature_image` | `authorized_signature_upload_path` (`official/{uuid}.{ext}`) | `signatures/official/...` |
| `CandidateDocument.file` | `"candidate_docs/%Y/%m/"` | `candidate_docs/YYYY/MM/...` |

All validation functions, permissions, download views, and filename generation behaviors are unchanged.

---

## 8. Commands & Automated Test Results

### Django Checks & Migration Validation
- `python manage.py check`: exited `0` (pre-existing warning `urls.W005`: URL namespace `'admin'` isn't unique; DRF `min_value` Decimal UserWarning).
- `python manage.py makemigrations agreements audit candidates`: exited `0`, generated the 3 migrations listed above.
- `python manage.py makemigrations --check --dry-run`: exited `0`, output **`No changes detected`**.
- `python manage.py showmigrations agreements audit candidates`: all historical migrations `[X]`, only the 3 new migrations `[ ]` locally.
- `python manage.py migrate --plan`: exited `0`, listed only the 6 `AlterField` operations.

### Pytest Suite
Command:
```bash
python -m pytest tests/test_private_storage.py tests/test_agreements.py tests/test_authorized_signature.py tests/test_auth_and_candidate.py tests/test_admin_candidate_profile.py tests/test_teacher_registration.py -v
```
Result: **`23 passed, 36 warnings in 24.20s` (exit code `0`)**

Tests executed:
- `test_private_storage.py` (6/6 passed):
  - `test_deconstruct_and_serialize_no_absolute_paths`
  - `test_base_url_strictly_none_and_url_raises`
  - `test_dynamic_resolution_across_environments`
  - `test_save_and_read_roundtrip_creates_directories`
  - `test_model_fields_use_private_storage_and_preserve_upload_to`
  - `test_upload_path_helpers_unchanged`
- `test_agreements.py` (4/4 passed)
- `test_authorized_signature.py` (4/4 passed)
- `test_auth_and_candidate.py` (2/2 passed)
- `test_admin_candidate_profile.py` (3/3 passed)
- `test_teacher_registration.py` (4/4 passed)

---

## 9. Production Volume Persistence & Nginx Verification

Inspected `docker-compose.yml`, `docker-compose.prod.yml`, `infrastructure/docker/backend.Dockerfile`, and `infrastructure/nginx/conf.d/default.conf`:
- `uploads_volume` → `/app/uploads` is mounted in `backend` and `celery_worker`.
- `static_volume` → `/app/staticfiles` is mounted in `backend` and read-only in `nginx`.
- `media_volume` → `/app/media` is mounted in `backend` and read-only in `nginx`.
- `nginx` does **not** mount `uploads_volume` and has **no** `location /uploads/` block.
- `infrastructure/docker/backend.Dockerfile` creates `/app/staticfiles`, `/app/media`, and `/app/uploads` owned by `appuser:appgroup`.
- `PRIVATE_MEDIA_ROOT = BASE_DIR / "uploads"` resolves to `/app/uploads` inside the container (`WORKDIR /app`).

---

## 10. Security & Credential Rotation Checklist

Previous production terminal output exposed sensitive credentials. **Do not log or commit any secret values.** Complete the following rotation sequence during maintenance:

- [ ] Rotate PostgreSQL password (`ALTER USER <user> WITH PASSWORD '<new-strong-password>';`) and update `POSTGRES_PASSWORD` in production `.env`.
- [ ] Generate a new `DJANGO_SECRET_KEY` and update production `.env` (note: invalidates active sessions/JWTs signed with the old key).
- [ ] Revoke the exposed Resend API key in the Resend dashboard, create a new key, and update `RESEND_API_KEY` in production `.env`.
- [ ] Verify `.env` permissions on the VPS (`chmod 600 /opt/shikshaelite/.env`) and confirm `.env` is not tracked by Git.
- [ ] Recreate `backend`, `celery_worker`, and `celery_beat` containers safely (`docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d backend celery_worker celery_beat`).
- [ ] Verify database connectivity, authentication/login, and Resend email delivery after rotation.

---

## 11. Production Deployment Sequence

> **Important note:** `docker-compose.prod.yml` configures `backend` to run `python manage.py migrate --noinput` automatically on container start. Therefore, take the PostgreSQL backup and inspect the migration plan **before** running `up -d backend`.

On the VPS (`/opt/shikshaelite`):

```bash
# 1. Record current commit and check working tree
git rev-parse HEAD
git status --short

# 2. Backup PostgreSQL and verify non-empty
mkdir -p backups
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T db \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" > "backups/pre_storage_fix_$(date +%Y%m%d_%H%M%S).sql"
ls -lh backups/

# 3. Verify existing uploads volume contents (read-only listing)
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backend \
  ls -la /app/uploads

# 4. Pull latest committed changes & rebuild images (does NOT start or migrate yet)
git pull origin main
docker compose -f docker-compose.yml -f docker-compose.prod.yml build backend celery_worker celery_beat

# 5. Inspect migration status and plan BEFORE starting backend (since backend auto-migrates)
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm backend \
  python manage.py showmigrations agreements audit candidates
docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm backend \
  python manage.py migrate --plan

# 6. Only after confirming the plan shows only the 6 AlterField operations, apply and start services
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backend python manage.py migrate
# OR start services (backend command runs migrate --noinput, seed_taxonomy, collectstatic, gunicorn):
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d backend celery_worker celery_beat

# 7. Post-deployment verification
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backend \
  python manage.py makemigrations --check --dry-run
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs --tail=100 backend
```

Never run `docker compose down -v`, `--fake`, or `--fake-initial`.

---

## 12. Remaining Risks & Unresolved Issues

- **Not yet deployed to production:** These changes are local to this workspace; they must be committed, pushed, and deployed on the Hostinger VPS using Section 11.
- **Historical migrations still contain Windows paths:** By design (never rewrite applied historical migrations). The new `0002` / `0003` / `0005` migrations supersede the field storage definitions going forward.
- **Pre-existing non-storage warnings:** `urls.W005` (duplicate `admin` namespace) and DRF `min_value` Decimal UserWarning exist in the repo and were not modified (out of scope).
- **Credential rotation pending:** Exposed DB password, Django secret key, and Resend API key must be rotated on production.

---

## 13. Final Status

**COMPLETE (Local Fix & Verification)** — Ready to commit and deploy to production following Sections 10 and 11. Production deployment and production migration have **not** been executed here.
