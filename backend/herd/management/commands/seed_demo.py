"""Synthetic sample for evaluating the public source without farm data."""

from datetime import date
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from herd.models import Animal, Event, Identifier, Issue, Bull


class Command(BaseCommand):
    help = (
        "Add a small synthetic herd to an EMPTY database; never imports real farm data."
    )

    @transaction.atomic
    def handle(self, *args, **options):
        if Animal.objects.exists() or Event.objects.exists():
            raise CommandError(
                "Данные уже есть. Демонстрационный набор добавляется только в пустую базу."
            )
        bull = Bull.objects.create(code="DEMO-BULL", name="Пример")
        for inv, inj, name, born in [
            ("DEMO-01", "DEMO-TAG-01", "Зорька", date(2020, 1, 1)),
            ("DEMO-02", "DEMO-TAG-02", "Майка", date(2021, 2, 1)),
            ("DEMO-03", "DEMO-TAG-03", "Искра", date(2023, 3, 1)),
        ]:
            a = Animal.objects.create(
                inventory=inv,
                inj=inj,
                name=name,
                birth_date=born,
                breed="Голштинская",
                group="Дойная 1",
                father=bull,
            )
            for kind, value in [("inventory", inv), ("inj", inj)]:
                Identifier.objects.create(animal=a, kind=kind, value=value)
            Event.objects.create(
                animal=a,
                kind="milk",
                date=date(2026, 10, 1),
                payload={"milk_kg": 24.5, "fat": 3.7, "protein": 3.2},
            )
            Event.objects.create(
                animal=a,
                kind="vet",
                date=date(2026, 9, 1),
                payload={
                    "procedure": "Учебная запись вакцинации",
                    "result": "Запись для примера",
                },
            )
        a = Animal.objects.get(inventory="DEMO-01")
        b = Animal.objects.create(
            inventory="DEMO-OLD-01",
            inj="DEMO-TAG-01",
            name="Зоря",
            birth_date=a.birth_date,
            breed=a.breed,
            group=a.group,
            father=bull,
            needs_review=True,
            raw={"Примечание": "Вымышленная вторая запись о том же животном"},
        )
        Event.objects.create(
            animal=b,
            kind="movement",
            date=date(2026, 8, 1),
            payload={"from_group": "Тёлки", "to_group": "Дойная 1"},
        )
        a.needs_review = True
        a.save()
        Issue.objects.create(
            category="identity",
            title="Две записи с одной биркой",
            message="Вымышленный пример для проверки ручного объединения.",
            animal=a,
            candidates=[str(a.pk), str(b.pk)],
        )
        self.stdout.write(
            "Созданы 4 вымышленные карточки, 7 событий и одно совпадение для проверки. Учётные записи создайте командой bootstrap."
        )
