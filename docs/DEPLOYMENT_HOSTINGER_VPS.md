# ShikshaElite — Hostinger KVM VPS Deployment Guide (Ubuntu 24.04)

This guide covers deploying ShikshaElite using Docker, Docker Compose, Gunicorn, Celery, PostgreSQL 16, Redis 7, and Nginx on Ubuntu 24.04.

## 1. Initial VPS Setup

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y ca-certificates curl gnupg git ufw fail2ban
```

Create a non-root deploy user (if not already created):

```bash
sudo adduser deploy
sudo usermod -aG sudo deploy
```

## 2. Install Docker & Docker Compose Plugin

```bash
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker deploy
newgrp docker
```

Verify:

```bash
docker --version
docker compose version
```

## 3. Firewall & SSH Hardening

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

PostgreSQL (`5432`) and Redis (`6379`) remain strictly inside the private Docker network and are **never** exposed publicly.

## 4. Domain DNS Configuration

Point your domain A records to the VPS public IP:
- `@` → `<VPS_IP>`
- `www` → `<VPS_IP>`

## 5. Clone Repository

```bash
sudo mkdir -p /opt/shikshaelite
sudo chown deploy:deploy /opt/shikshaelite
cd /opt/shikshaelite
git clone https://github.com/Gorkesaikumar/shishaelite-latest.git .
```

## 6. Configure Production Environment

```bash
cp .env.example .env
chmod 600 .env
nano .env
```

Generate a strong `DJANGO_SECRET_KEY`:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(64))"
```

Update at minimum:
- `DJANGO_SECRET_KEY=<generated>`
- `DJANGO_DEBUG=False`
- `DJANGO_SETTINGS_MODULE=config.settings.production`
- `DJANGO_ALLOWED_HOSTS=shikshaelite.com,www.shikshaelite.com,backend`
- `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DATABASE_URL`
- `CORS_ALLOWED_ORIGINS=https://shikshaelite.com,https://www.shikshaelite.com`
- `CSRF_TRUSTED_ORIGINS=https://shikshaelite.com,https://www.shikshaelite.com`
- `FRONTEND_URL=https://shikshaelite.com`
- `BACKEND_URL=https://shikshaelite.com`
- Email provider keys (`RESEND_API_KEY`, etc.)

## 7. Build & Start Production Stack

```bash
cd /opt/shikshaelite
docker compose -f docker-compose.yml -f docker-compose.prod.yml build
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Note: The `backend` production entrypoint automatically runs `migrate --noinput`, `seed_taxonomy`, and `collectstatic --noinput` before launching Gunicorn.

Create a Django superuser (first deploy only):

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec backend python manage.py createsuperuser
```

## 8. SSL Certificate Setup (Let's Encrypt / Certbot)

```bash
sudo apt install -y certbot
sudo mkdir -p /var/www/certbot
sudo certbot certonly --webroot -w /var/www/certbot -d shikshaelite.com -d www.shikshaelite.com
```

After certificates exist in `/etc/letsencrypt/live/shikshaelite.com/`, add the HTTPS server block in `infrastructure/nginx/conf.d/default.conf`, reload Nginx, and set in `.env`:

```env
SESSION_COOKIE_SECURE=True
CSRF_COOKIE_SECURE=True
JWT_COOKIE_SECURE=True
SECURE_SSL_REDIRECT=True
SECURE_HSTS_SECONDS=31536000
```

Then recreate `backend`, `celery_worker`, `celery_beat`, and `nginx`:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --force-recreate backend celery_worker celery_beat nginx
```

## 9. Routine Updates

```bash
cd /opt/shikshaelite
git pull origin main
docker compose -f docker-compose.yml -f docker-compose.prod.yml build
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T backend python manage.py migrate --noinput
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T backend python manage.py collectstatic --noinput
```

Never run `docker compose down -v` in production — that deletes PostgreSQL and media volumes.

## 10. Verification & Troubleshooting

```bash
bash deployment/scripts/healthcheck.sh
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f --tail=100 backend
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f --tail=100 nginx
docker compose -f docker-compose.yml -f docker-compose.prod.yml logs -f --tail=100 celery_worker
```

## 11. Backup & Restoration

Docker volumes are **not** backups. Run `deployment/scripts/backup.sh` on a daily cron:

```bash
0 2 * * * /opt/shikshaelite/deployment/scripts/backup.sh >> /var/log/shikshaelite-backup.log 2>&1
```

Manual PostgreSQL backup:

```bash
docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T db \
  pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > backup_$(date +%Y%m%d).sql.gz
```

Restore PostgreSQL backup (destructive to current DB contents — verify first!):

```bash
gunzip -c backup_YYYYMMDD.sql.gz | docker compose -f docker-compose.yml -f docker-compose.prod.yml exec -T db \
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

Backup private uploads (`uploads_volume`) and public media (`media_volume`):

```bash
docker run --rm -v shishkaelite-latest_uploads_volume:/data -v /opt/shikshaelite/backups:/backup alpine \
  tar czf /backup/uploads_$(date +%Y%m%d).tar.gz -C /data .
```
