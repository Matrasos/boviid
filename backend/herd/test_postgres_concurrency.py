"""Real competing transactions. Run on PostgreSQL; explicitly skipped on SQLite."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from threading import Barrier
from unittest import skipUnless

from django.contrib.auth.models import User
from django.db import connection, connections
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .identity import MERGE_FIELDS
from .models import Animal, Audit, Event, EventRevision, Issue, MergeRecord, MilkHold


@skipUnless(connection.vendor == "postgresql", "Requires PostgreSQL row/advisory locks")
class ConcurrentWriteTests(TransactionTestCase):
    def setUp(self):
        self.users = [User.objects.create_superuser(f"chief-{i}") for i in range(2)]
        self.animal = Animal.objects.create(inventory="101", inj="DEMO101", birth_date=date(2020, 1, 1))

    def race(self, method, url, bodies):
        barrier = Barrier(2, timeout=10)

        def request(index):
            try:
                with connection.cursor() as cursor:
                    cursor.execute("SET lock_timeout = '10s'")
                    cursor.execute("SET statement_timeout = '20s'")
                client = APIClient()
                client.force_authenticate(self.users[index])
                barrier.wait()
                response = getattr(client, method)(url, bodies[index], format="json")
                return response.status_code, response.data
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(request, range(2)))
        self.assertEqual(sorted(status for status, _ in results), [200, 400], results)

    def test_simultaneous_passport_edits_preserve_one_winner(self):
        self.race("patch", f"/api/animals/{self.animal.pk}/", [
            {"version": 1, "name": name, "reason": "Уточнение по журналу"}
            for name in ("Альфа", "Бета")
        ])
        self.animal.refresh_from_db()
        self.assertEqual(self.animal.version, 2)
        self.assertEqual(Audit.objects.filter(action="animal.updated").count(), 1)

    def test_simultaneous_event_edit_and_void_do_not_overwrite(self):
        event = Event.objects.create(animal=self.animal, kind="milk", date="2026-01-01", payload={"milk_kg": 20}, raw={"Milk": 20})
        self.race("patch", f"/api/events/{event.pk}/", [
            {"version": 1, "action": "edit", "date": "2026-01-01", "payload": {"milk_kg": 25}, "reason": "Уточнить по журналу"},
            {"version": 1, "action": "void", "reason": "Ошибочная запись в журнале"},
        ])
        event.refresh_from_db()
        self.assertEqual(event.version, 2)
        self.assertEqual(event.raw, {"Milk": 20})
        self.assertEqual(EventRevision.objects.filter(event=event).count(), 1)

    def test_simultaneous_hold_release_is_audited_once(self):
        event = Event.objects.create(animal=self.animal, kind="treatment", date="2026-01-01")
        hold = MilkHold.objects.create(animal=self.animal, event=event, days=2, last_dose=timezone.now() - timedelta(days=4))
        self.race("post", f"/api/holds/{hold.pk}/", [{"action": "release", "note": "Допуск после проверки журнала"}] * 2)
        self.assertEqual(Audit.objects.filter(action="hold.released").count(), 1)
        self.assertEqual(EventRevision.objects.filter(event=event).count(), 1)

    def test_simultaneous_merge_and_undo_are_applied_once_each(self):
        source = Animal.objects.create(inventory="102", inj="DEMO102", birth_date=date(2020, 1, 1))
        issue = Issue.objects.create(category="identity", title="Сравнение", message="Сверить карточки", candidates=[str(source.pk), str(self.animal.pk)])
        event = Event.objects.create(animal=source, kind="vet", date="2026-01-01", raw={"Source": True})
        body = {"action": "merge", "source_id": str(source.pk), "target_id": str(self.animal.pk),
                "note": "Сверено по журналам хозяйства", "versions": {str(source.pk): 1, str(self.animal.pk): 1},
                "fields": {key: "target" for key in MERGE_FIELDS}}
        self.race("post", f"/api/issues/{issue.pk}/resolve/", [body] * 2)
        record = MergeRecord.objects.get()
        self.animal.refresh_from_db()
        self.race("post", f"/api/merges/{record.pk}/undo/", [{"version": self.animal.version, "reason": "Исправляем ошибочное объединение"}] * 2)
        event.refresh_from_db()
        source.refresh_from_db()
        self.assertIsNone(source.merged_into_id)
        self.assertEqual(event.animal_id, source.pk)
        self.assertEqual(event.raw, {"Source": True})
        self.assertEqual(Audit.objects.filter(action="animal.merge_reverted").count(), 1)
        self.assertEqual(Animal.objects.filter(needs_review=True).count(), 2)
