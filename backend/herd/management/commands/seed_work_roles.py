"""Editable role templates derived from the workbook's 'Описание' sheet."""

from django.core.management.base import BaseCommand
from django.db import transaction
from herd.models import AccessRole, Audit

BASE = {
    "overview.view",
    "animals.view",
    "events.view",
    "issues.view",
    "issues.flag",
    "tasks.view",
    "tasks.complete",
    "insights.view",
    "passport.export",
}
ROLE_TEMPLATES = {
    "Техник-осеменатор": BASE | {"events.insemination", "events.edit", "events.void"},
    "Оператор родильного отделения": BASE
    | {"events.calving", "calves.create", "events.edit", "events.void"},
    "Лаборант / контроль молока": BASE
    | {"events.milk", "events.edit", "events.void", "holds.view"},
    "Бригадир": BASE
    | {"events.movement", "events.edit", "events.void", "tasks.manage"},
    "Бухгалтер по движению стада": BASE
    | {"events.departure", "events.edit", "events.void", "export"},
}


class Command(BaseCommand):
    help = "Create five optional work-role templates once; never overwrite edited roles or assign users."

    @transaction.atomic
    def handle(self, *args, **options):
        count = 0
        for name, rights in ROLE_TEMPLATES.items():
            role, created = AccessRole.objects.get_or_create(
                name=name, defaults={"permissions": sorted(rights)}
            )
            if created:
                count += 1
                Audit.objects.create(
                    action="role.created",
                    details={
                        "role_id": role.pk,
                        "name": name,
                        "reason": "Шаблон службы из листа Описание",
                    },
                )
        self.stdout.write(
            f"Создано шаблонов ролей: {count}. Существующие роли и назначения сохранены."
        )
