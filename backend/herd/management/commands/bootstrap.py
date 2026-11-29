import os, secrets
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User, Group
from django.conf import settings
from django.core.management import call_command
from herd.domain import ROLES


class Command(BaseCommand):
    help = (
        "Create local pilot accounts once. Passwords are saved outside version control."
    )

    def handle(self, *args, **options):
        call_command("seed_work_roles", verbosity=0)
        lines = [
            "BoviID — локальные учётные записи. Не публиковать!",
            "http://localhost:8000",
            "",
        ]
        created = 0
        for username, key in [
            ("admin", "admin"),
            ("zootech", "zootechnician"),
            ("vet", "veterinarian"),
            ("operator", "operator"),
            ("manager", "manager"),
        ]:
            group, _ = Group.objects.get_or_create(name=key)
            if User.objects.filter(username=username).exists():
                continue
            password = os.getenv(
                f"BOVIID_{username.upper()}_PASSWORD"
            ) or secrets.token_urlsafe(15)
            user = User.objects.create_user(
                username=username,
                password=password,
                is_staff=key == "admin",
                is_superuser=key == "admin",
            )
            user.groups.add(group)
            created += 1
            lines.append(f"{ROLES[key]}: {username} / {password}")
        if created:
            path = settings.BASE_DIR.parent / "local-access.txt"
            with path.open("a", encoding="utf-8") as f:
                f.write("\n".join(lines) + "\n")
            self.stdout.write(f"Создано учётных записей: {created}. Пароли: {path}")
        else:
            self.stdout.write("Учётные записи уже существуют; пароли не изменены.")
