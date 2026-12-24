from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.accounts.services import is_user_authorized_for_portal
from common.permissions import ADMIN_ROLES


class Command(BaseCommand):
    help = (
        "Read-only diagnostic for an Admin Portal account. "
        "Never modifies user records and never prints passwords or secrets."
    )

    def add_arguments(self, parser):
        parser.add_argument("email", type=str, help="Email address to diagnose.")

    def handle(self, *args, **options):
        email = (options["email"] or "").strip()
        User = get_user_model()
        matches = list(User.objects.filter(email__iexact=email))

        if not matches:
            self.stdout.write(self.style.ERROR(f"No user found matching '{email}' (case-insensitive)."))
            return

        if len(matches) > 1:
            self.stdout.write(
                self.style.WARNING(
                    f"WARNING: Found {len(matches)} users matching '{email}' case-insensitively!"
                )
            )

        for user in matches:
            admin_allowed = is_user_authorized_for_portal(user, "admin")
            self.stdout.write(f"User ID:             {user.id}")
            self.stdout.write(f"Stored email:        {user.email}")
            self.stdout.write(f"Email has uppercase: {user.email != user.email.lower()}")
            self.stdout.write(f"Full name:           {user.full_name}")
            self.stdout.write(f"Role:                {user.role} (in ADMIN_ROLES: {user.role in ADMIN_ROLES})")
            self.stdout.write(f"is_active:           {user.is_active}")
            self.stdout.write(f"is_staff:            {user.is_staff}")
            self.stdout.write(f"is_superuser:        {user.is_superuser}")
            self.stdout.write(f"is_email_verified:   {user.is_email_verified}")
            self.stdout.write(f"is_mobile_verified:  {user.is_mobile_verified}")
            self.stdout.write(f"has_usable_password: {user.has_usable_password()}")
            self.stdout.write(f"last_login:          {user.last_login}")
            self.stdout.write(f"Admin portal access: {admin_allowed}")
            self.stdout.write("---")
