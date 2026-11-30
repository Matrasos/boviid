from django.contrib.auth.models import Group, User
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Audit, Animal


class AuditReportTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("chief", first_name="Иван Петров")
        self.worker = User.objects.create_user("worker")
        self.worker.groups.add(Group.objects.create(name="operator"))
        self.manager = User.objects.create_user("manager")
        self.manager.groups.add(Group.objects.create(name="manager"))
        self.animal = Animal.objects.create(inventory="1852")
        self.details = {
            "before": {"version": 1, "payload": {"milk_kg": 28, "note": "Удалённая запись"}},
            "after": {"version": 2, "payload": {"milk_kg": 0, "verified": False}},
            "reason": "Полное основание\nс несколькими строками",
        }
        self.entry = Audit.objects.create(user=self.admin, animal=self.animal,
                                          action="event.updated", details=self.details)
        self.c = APIClient()
        self.c.force_authenticate(self.admin)

    def test_direct_report_returns_full_record_beyond_first_page_without_writing(self):
        Audit.objects.bulk_create([Audit(action="session.login") for _ in range(40)])
        self.assertNotIn(self.entry.pk, [x["id"] for x in self.c.get("/api/audit/").data["results"]])
        count = Audit.objects.count()
        response = self.c.get(f"/api/audit/{self.entry.pk}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["details"], self.details)
        self.assertEqual(response.data["full_name"], "Иван Петров")
        self.assertEqual(response.data["animal_id"], str(self.animal.pk))
        self.assertEqual(response.data["animal_label"], "1852")
        self.assertEqual(response.data["id"], self.entry.pk)
        self.assertEqual(Audit.objects.count(), count)

    def test_report_requires_the_same_access_as_audit_list(self):
        self.c.force_authenticate(self.worker)
        self.assertEqual(self.c.get(f"/api/audit/{self.entry.pk}/").status_code, 403)
        self.assertEqual(self.c.get("/api/audit/0/").status_code, 403)
        self.c.force_authenticate(self.manager)
        self.assertEqual(self.c.get(f"/api/audit/{self.entry.pk}/").status_code, 200)
        self.assertEqual(self.c.get("/api/audit/0/").status_code, 404)

    def test_reports_are_read_only_and_support_system_entries(self):
        system = Audit.objects.create(action="import.completed", details={})
        response = self.c.get(f"/api/audit/{system.pk}/")
        self.assertEqual(response.data["full_name"], "Система")
        self.assertIsNone(response.data["animal_id"])
        self.assertEqual(response.data["details"], {})
        for method in (self.c.post, self.c.patch, self.c.delete):
            self.assertEqual(method(f"/api/audit/{self.entry.pk}/", {}, format="json").status_code, 405)
        self.entry.refresh_from_db()
        self.assertEqual(self.entry.details, self.details)
