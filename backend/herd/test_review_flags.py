from datetime import date
from importlib import import_module
from types import SimpleNamespace

from django.apps import apps
from django.contrib.auth.models import User
from django.db import connection
from django.test import TestCase
from rest_framework.test import APIClient

from .identity import related_issues, refresh_review
from .importer import import_workbook
from .models import Animal, Event, Issue
from .tests import cow, workbook


class ReviewFlagTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(User.objects.create_superuser("review-chief"))

    def assert_consistent(self):
        for animal in Animal.objects.filter(merged_into=None):
            self.assertEqual(
                animal.needs_review,
                related_issues(animal).filter(status__in=["open", "deferred"]).exists(),
                animal.inventory,
            )

    def test_import_marks_parent_calf_and_candidate_issues_and_registry_export(self):
        parent = cow(1, "KZ1", "2020-01-01")
        parent["Отец"] = "UNKNOWN"
        import_workbook(workbook({
            "Реестр": [parent, cow(2, "KZ2", "2020-01-01"),
                       cow(3, "KZT3", "2020-01-01"), cow(4, "KZ4", "2020-01-01")],
            "Отёлы": [{"Дата отёла": "2026-01-01", "Инв. № коровы": 2,
                       "Инв. № телёнка": 999}],
            "Ветмероприятия": [{"Дата": "2026-01-01", "ИНЖ": "T3", "Мероприятие": "Тест"}],
        }), "review.xlsx")
        self.assert_consistent()
        self.assertEqual(set(Animal.objects.filter(needs_review=True).values_list("inventory", flat=True)), {"1", "2", "3"})
        result = self.client.get("/api/animals/?review=1").data
        self.assertEqual(result["count"], 3)
        self.assertEqual({row["inventory"] for row in result["results"]}, {"1", "2", "3"})
        export = self.client.get("/api/export/?review=1")
        self.assertEqual(export.status_code, 200)
        self.assertNotIn("KZ4", export.content.decode("utf-8-sig"))

    def test_event_only_issue_defer_resolve_reopen_updates_owner(self):
        animal = Animal.objects.create(inventory="10", inj="KZ10")
        event = Event.objects.create(animal=animal, kind="milk", date="2026-01-01")
        issue = Issue.objects.create(event=event, category="data", title="Проверить", message="Проверить данные")
        for action, flagged in [("defer", True), ("resolve", False), ("reopen", True)]:
            response = self.client.post(f"/api/issues/{issue.pk}/resolve/", {"action": action, "note": "Проверено по журналу"}, format="json")
            self.assertEqual(response.status_code, 200, response.data)
            animal.refresh_from_db()
            self.assertEqual(animal.needs_review, flagged)
            self.assert_consistent()

    def test_linking_event_refreshes_other_issues_for_new_owner(self):
        animal = Animal.objects.create(inventory="10", inj="KZ10", birth_date=date(2020, 1, 1))
        event = Event.objects.create(kind="calving", date="2026-01-01")
        link = Issue.objects.create(event=event, category="link", title="Связь", message="Связь")
        Issue.objects.create(event=event, category="calf", title="Телёнок", message="Уточнить телёнка")
        response = self.client.post(f"/api/issues/{link.pk}/resolve/", {"action": "link", "animal_id": str(animal.pk), "note": "Связь подтверждена по журналу"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        animal.refresh_from_db()
        self.assertTrue(animal.needs_review)
        self.assert_consistent()

    def test_backfill_matches_relations_without_changing_sources_or_issues(self):
        target = Animal.objects.create(inventory="10", inj="KZ10", raw={"Исходник": 10})
        source = Animal.objects.create(inventory="11", inj="KZ11", merged_into=target)
        clean = Animal.objects.create(inventory="12", inj="KZ12", needs_review=True)
        Issue.objects.create(category="parent", title="Мать", message="Уточнить", candidates=[str(source.pk)], status="deferred")
        Issue.objects.create(animal=clean, category="data", title="Закрыто", message="Закрыто", status="resolved")
        before = list(Issue.objects.order_by("pk").values())
        migration = import_module("herd.migrations.0006_sync_review_flags")
        migration.backfill(apps, SimpleNamespace(connection=connection))
        self.assert_consistent()
        target.refresh_from_db()
        self.assertTrue(target.needs_review)
        self.assertEqual(target.raw, {"Исходник": 10})
        self.assertEqual(list(Issue.objects.order_by("pk").values()), before)
        refresh_review()  # Idempotent.
        self.assert_consistent()

    def test_manual_report_marks_both_candidates_until_resolved(self):
        a = Animal.objects.create(inventory="1", inj="KZ1")
        b = Animal.objects.create(inventory="2", inj="KZ2")
        response = self.client.post("/api/issues/", {"animal_id": str(a.pk), "other_id": str(b.pk), "note": "Сравнить две карточки"}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(Animal.objects.filter(needs_review=True).count(), 2)
        response = self.client.post(f"/api/issues/{response.data['id']}/resolve/", {"action": "different", "note": "Разные животные по биркам"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assert_consistent()
        self.assertFalse(Animal.objects.filter(needs_review=True).exists())
