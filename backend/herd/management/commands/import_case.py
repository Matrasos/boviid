from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.contrib.auth.models import User
from herd.importer import import_workbook
from rest_framework.exceptions import ValidationError


class Command(BaseCommand):
    help = "Import the agreed XLSX template atomically and idempotently."

    def add_arguments(self, parser):
        parser.add_argument("file")

    def handle(self, *args, **options):
        path = Path(options["file"])
        try:
            with path.open("rb") as f:
                batch, repeated = import_workbook(
                    f, path.name, User.objects.filter(is_superuser=True).first()
                )
        except ValidationError as e:
            raise CommandError(str(e.detail))
        self.stdout.write(str({"repeated": repeated, **batch.report}))
