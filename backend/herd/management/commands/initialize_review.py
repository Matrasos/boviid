"""Enable local review only on an empty, newly created installation."""
from django.conf import settings
from django.contrib.auth.models import User
from django.core.management.base import BaseCommand
from django.db import transaction
from herd.identity import identity_lock
from herd.models import Animal, Audit, Bull, Event, ImportBatch, Issue


class Command(BaseCommand):
    help = "Mark a fresh local installation for jury role selection; never enable it on an existing farm."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.BOVIID_REVIEW_MODE:
            return
        identity_lock()
        if Audit.objects.filter(action="system.seed_loaded").exists():
            return
        if User.objects.exists() or any(model.objects.exists() for model in (Animal, Bull, Event, ImportBatch, Issue)):
            self.stdout.write("Существующая база: режим выбора роли автоматически не включён.")
            return
        Audit.objects.create(action="system.seed_loaded", details={
            "name": "Начальная локальная установка",
            "reason": "Подготовлен режим жюри. Bootstrap создаёт только сотрудников и роли; данные животных загружает администратор из Excel.",
        })
        self.stdout.write("Новая локальная установка: доступен выбор роли, реестр пуст до загрузки Excel.")
