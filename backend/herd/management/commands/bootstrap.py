import os, secrets
from pathlib import Path
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User, Group
from django.conf import settings
from django.core.management import call_command
from herd.domain import ROLES


class Command(BaseCommand):
    help = (
        "Create local pilot accounts once. Passwords are saved outside version control."
    )

    def add_arguments(self, parser):
        parser.add_argument("--sample-names", action="store_true", help="Use sample employee names for newly created review accounts only.")

    def handle(self, *args, **options):
        call_command("seed_work_roles", verbosity=0)
        lines = [
            "Стадо — локальные учётные записи. Не публиковать!",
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
                first_name={
                    "admin": "Соколов Алексей Викторович",
                    "zootech": "Нурланова Алия Маратовна",
                    "vet": "Смирнова Анна Павловна",
                    "operator": "Иванов Дмитрий Андреевич",
                    "manager": "Ермеков Тимур Арманович",
                }[username] if options["sample_names"] else "",
                is_staff=key == "admin",
                is_superuser=key == "admin",
            )
            user.groups.add(group)
            created += 1
            lines.append(f"{ROLES[key]}: {username} / {password}")
        if created:
            path = Path(os.getenv("BOVIID_ACCESS_FILE", str(settings.BASE_DIR.parent / "local-access.txt")))
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("a", encoding="utf-8") as f:
                f.write("\n".join(lines) + "\n")
            self.stdout.write(f"Создано учётных записей: {created}. Пароли: {path}")
        else:
            self.stdout.write("Учётные записи уже существуют; пароли не изменены.")
