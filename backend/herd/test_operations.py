from datetime import date, timedelta
from unittest.mock import patch

from django.contrib.auth.models import Group, User
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .access import permissions
from .identity import MERGE_FIELDS
from .insights import DEFAULT_RULES, build_insights
from .models import (
    AccessProfile,
    AccessRole,
    Animal,
    Audit,
    Event,
    Issue,
    MergeRecord,
    MilkHold,
    WorkTask,
)


class OperationsTests(TestCase):
    def setUp(self):
        self.c = APIClient()
        self.admin = User.objects.create_superuser(
            "chief", password="test-password-123"
        )
        self.worker = User.objects.create_user("worker")
        self.worker.groups.add(Group.objects.create(name="operator"))
        self.other = User.objects.create_user("other")
        self.other.groups.add(Group.objects.get(name="operator"))
        self.c.force_authenticate(self.admin)
        self.a = Animal.objects.create(
            inventory="A",
            inj="TEST-A",
            birth_date=date(2020, 1, 1),
            sex="female",
            status="в стаде",
            group="Дойная 1",
        )
        self.b = Animal.objects.create(
            inventory="B",
            inj="TEST-B",
            birth_date=date(2020, 1, 1),
            sex="female",
            status="в стаде",
        )
        self.on = date(2026, 11, 30)

    def event(self, kind, day, payload=None, animal=None, **extra):
        return Event.objects.create(
            animal=animal or self.a, kind=kind, date=day, payload=payload or {}, **extra
        )

    def create_task(self, **extra):
        return self.c.post(
            "/api/tasks/",
            {
                "animal_id": str(self.a.pk),
                "title": "Сверить первичные записи",
                "due_date": "2026-11-20",
                "assignee_id": self.worker.pk,
                **extra,
            },
            format="json",
        )

    def change(self, t, action, **extra):
        t.refresh_from_db()
        return self.c.patch(
            f"/api/tasks/{t.pk}/",
            {
                "version": t.version,
                "action": action,
                "reason": "Сверено по журналу хозяйства",
                **extra,
            },
            format="json",
        )

    def signals(self):
        return build_insights(self.on)["signals"]

    def test_assignment_permissions_version_and_audit(self):
        r = self.create_task()
        self.assertEqual(r.status_code, 201, r.data)
        t = WorkTask.objects.get()
        self.assertTrue(r.data["overdue"])
        self.c.force_authenticate(self.other)
        self.assertEqual(self.change(t, "complete").status_code, 403)
        self.c.force_authenticate(self.worker)
        self.assertEqual(self.create_task().status_code, 403)
        self.assertEqual(self.change(t, "edit", title="Изменение").status_code, 403)
        self.assertEqual(self.change(t, "start").status_code, 200)
        self.assertEqual(self.change(t, "complete", version=1).status_code, 400)
        self.assertEqual(self.change(t, "complete").status_code, 200)
        self.assertEqual(Event.objects.count(), 0)
        self.assertEqual(self.change(t, "complete").status_code, 400)
        self.assertEqual(self.change(t, "reopen").status_code, 403)
        self.c.force_authenticate(self.admin)
        self.assertEqual(self.change(t, "reopen").status_code, 200)
        self.assertEqual(self.change(t, "cancel").status_code, 200)
        self.assertEqual(Audit.objects.filter(action__startswith="task.").count(), 5)
        self.assertEqual(self.c.get("/api/tasks/?status=all").data["count"], 1)
        self.assertEqual(self.c.get("/api/tasks/?animal=invalid").status_code, 400)

    def test_assignment_rejects_disabled_and_revoked_staff(self):
        self.worker.is_active = False
        self.worker.save()
        self.assertEqual(self.create_task().status_code, 400)
        self.worker.is_active = True
        self.worker.save()
        AccessProfile.objects.create(user=self.worker, overrides={"tasks.view": False})
        self.assertEqual(self.create_task().status_code, 400)
        self.assertEqual(WorkTask.objects.count(), 0)
        self.c.force_authenticate(self.worker)
        self.assertEqual(self.c.get("/api/tasks/").status_code, 403)
        self.assertEqual(self.c.get("/api/operations/insights/").status_code, 403)

    def test_completion_evidence_must_match_kind_animal_and_active_event(self):
        self.assertEqual(self.create_task(category="milk").status_code, 201)
        t = WorkTask.objects.get()
        wrong_animal = self.event("milk", self.on, animal=self.b)
        wrong_kind = self.event("movement", self.on)
        voided = self.event("milk", self.on, voided_at=timezone.now())
        for invalid in (
            "invalid",
            str(wrong_animal.pk),
            str(wrong_kind.pk),
            str(voided.pk),
        ):
            self.assertEqual(
                self.change(t, "complete", completion_event_id=invalid).status_code, 400
            )
        valid = self.event("milk", self.on, {"milk_kg": 25})
        self.assertEqual(
            self.change(t, "complete", completion_event_id=str(valid.pk)).status_code,
            200,
        )
        valid.voided_at = timezone.now()
        valid.save()
        self.assertTrue(
            self.c.get("/api/tasks/?status=all").data["results"][0][
                "completion_event_voided"
            ]
        )
        self.assertEqual(self.change(t, "reopen").status_code, 200)
        t.refresh_from_db()
        self.assertIsNone(t.completion_event_id)

    def test_latest_reproductive_cycle_and_no_unconfirmed_calving(self):
        self.event(
            "insemination",
            date(2025, 10, 1),
            {"ultrasound_result": "стельная", "ultrasound_date": "2025-11-10"},
        )
        latest = self.event("insemination", date(2026, 10, 1))
        r = build_insights(self.on)
        self.assertEqual(r["reproduction"][0]["source_event_id"], str(latest.pk))
        self.assertIsNone(r["reproduction"][0]["expected_calving"])
        self.assertEqual(
            [s["kind"] for s in r["signals"] if s["section"] == "reproduction"],
            ["ultrasound"],
        )
        self.event("calving", date(2026, 11, 1))
        self.assertEqual(build_insights(self.on)["reproduction"], [])

    def test_only_explicit_positive_with_valid_date_gets_forecast(self):
        e = self.event("insemination", date(2026, 3, 1))
        for payload in (
            {"ultrasound_result": "стельная"},
            {"ultrasound_result": "возможно", "ultrasound_date": "2026-04-01"},
            {"ultrasound_result": "стельная", "ultrasound_date": "2027-01-01"},
            {"ultrasound_result": "яловая", "ultrasound_date": "2026-04-01"},
        ):
            e.payload = payload
            e.save()
            self.assertIsNone(
                build_insights(self.on)["reproduction"][0]["expected_calving"]
            )
        e.payload = {"ultrasound_result": "стельная", "ultrasound_date": "2026-04-01"}
        e.save()
        self.assertEqual(
            build_insights(self.on)["reproduction"][0]["expected_calving"], "2026-12-06"
        )
        self.assertIn("precalving", [s["kind"] for s in self.signals()])
        self.event("insemination", date(2026, 3, 1), e.payload)
        self.assertIsNone(
            build_insights(self.on)["reproduction"][0]["expected_calving"]
        )

    def test_departed_voided_future_and_merged_animals_not_forecast(self):
        self.event("insemination", date(2026, 10, 1), voided_at=timezone.now())
        self.event("insemination", date(2027, 1, 1))
        self.assertEqual(build_insights(self.on)["reproduction"], [])
        self.event("departure", date(2026, 11, 1))
        self.assertEqual([s["kind"] for s in self.signals()], ["status_conflict"])
        self.a.status = "выбыла"
        self.a.save()
        self.assertEqual(self.signals(), [])
        self.a.status = "в стаде"
        self.a.merged_into = self.b
        self.a.save()
        self.assertEqual(self.signals(), [])

    def test_milk_drop_and_scc_use_fresh_same_lactation_measurements(self):
        self.event("calving", date(2026, 1, 1))
        self.event("milk", date(2026, 10, 20), {"milk_kg": 30, "scc": 100})
        self.event("milk", date(2026, 11, 20), {"milk_kg": "21,0", "scc": 500})
        self.assertEqual({s["kind"] for s in self.signals()}, {"milk_drop", "scc"})
        self.assertEqual(build_insights(self.on)["milk"][0]["drop_percent"], 30)
        stale = build_insights(date(2027, 1, 20))
        self.assertEqual([s["kind"] for s in stale["signals"]], ["milk_gap"])
        self.event("calving", date(2026, 11, 1))
        self.assertIsNone(build_insights(self.on)["milk"][0]["drop_percent"])
        self.assertEqual({s["kind"] for s in self.signals()}, {"scc"})

    def test_missing_milk_and_zero_or_unknown_baseline_do_not_invent_drop(self):
        self.assertEqual([s["kind"] for s in self.signals()], ["missing_milk"])
        self.event("milk", date(2026, 10, 20), {"milk_kg": 30})
        self.event("milk", date(2026, 11, 20), {"milk_kg": 10})
        self.assertIsNone(build_insights(self.on)["milk"][0]["drop_percent"])
        self.event("calving", date(2026, 1, 1))
        self.event("milk", date(2026, 11, 20), {"milk_kg": 0})
        self.assertIsNone(build_insights(self.on)["milk"][0]["drop_percent"])

    def test_signal_is_explicit_idempotent_and_stale_signal_rejected(self):
        with patch("herd.insights.timezone.localdate", return_value=self.on):
            signal = self.signals()[0]
            self.assertEqual(WorkTask.objects.count(), 0)
            self.assertEqual(
                self.create_task(source_key=signal["key"]).status_code, 201
            )
            self.assertEqual(
                self.create_task(source_key=signal["key"]).status_code, 400
            )
            self.assertIsNotNone(self.signals()[0]["task"])
            self.event("milk", self.on, {"milk_kg": 25, "scc": 100})
            self.assertEqual(self.signals(), [])
            WorkTask.objects.all().delete()
            self.assertEqual(
                self.create_task(source_key=signal["key"]).status_code, 400
            )

    def test_rules_chief_only_versioned_bounded_and_audited(self):
        url = "/api/operations/rules/"
        body = {
            "values": {**DEFAULT_RULES, "milk_gap_days": 40},
            "version": 1,
            "reason": "Согласовано с хозяйством",
        }
        self.c.force_authenticate(self.worker)
        self.assertEqual(self.c.get(url).status_code, 200)
        self.assertEqual(self.c.patch(url, body, format="json").status_code, 403)
        self.c.force_authenticate(self.admin)
        self.assertEqual(
            self.c.patch(
                url,
                {**body, "values": {**DEFAULT_RULES, "scc_attention": True}},
                format="json",
            ).status_code,
            400,
        )
        self.assertEqual(self.c.patch(url, body, format="json").status_code, 200)
        self.assertEqual(self.c.patch(url, body, format="json").status_code, 400)
        self.assertEqual(self.c.get(url).data["values"]["milk_gap_days"], 40)
        self.assertTrue(
            Audit.objects.filter(action="operations.rules_updated").exists()
        )

    def merge(self):
        issue = Issue.objects.create(
            category="identity",
            title="Сверка",
            message="Сверка",
            candidates=[str(self.a.pk), str(self.b.pk)],
        )
        self.a.refresh_from_db()
        self.b.refresh_from_db()
        r = self.c.post(
            f"/api/issues/{issue.pk}/resolve/",
            {
                "action": "merge",
                "source_id": str(self.a.pk),
                "target_id": str(self.b.pk),
                "note": "Сверено по первичному журналу",
                "versions": {
                    str(self.a.pk): self.a.version,
                    str(self.b.pk): self.b.version,
                },
                "fields": {k: "source" for k in MERGE_FIELDS},
            },
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.data)
        return MergeRecord.objects.latest("pk")

    def undo(self, record):
        self.b.refresh_from_db()
        return self.c.post(
            f"/api/merges/{record.pk}/undo/",
            {"version": self.b.version, "reason": "Выбрано неверное совпадение"},
            format="json",
        )

    def test_merge_moves_tasks_undo_restores_and_edits_block_undo(self):
        self.assertEqual(self.create_task().status_code, 201)
        t = WorkTask.objects.get()
        record = self.merge()
        t.refresh_from_db()
        self.assertEqual(t.animal_id, self.b.pk)
        self.assertEqual(self.undo(record).status_code, 200)
        t.refresh_from_db()
        self.assertEqual(t.animal_id, self.a.pk)
        record = self.merge()
        self.assertEqual(self.change(t, "complete").status_code, 200)
        self.assertEqual(self.undo(record).status_code, 400)

    def test_merge_preserves_existing_suggestion_task(self):
        with patch("herd.insights.timezone.localdate", return_value=self.on):
            signal = self.signals()[0]
            self.assertEqual(
                self.create_task(source_key=signal["key"]).status_code, 201
            )
            self.merge()
            after = self.signals()[0]
            self.assertIsNotNone(after["task"])
            self.assertEqual(
                self.create_task(
                    animal_id=str(self.b.pk), source_key=after["key"]
                ).status_code,
                400,
            )

    def test_report_has_full_escaped_history_and_respects_permissions(self):
        for i in range(32):
            self.event(
                "milk",
                self.on - timedelta(days=i),
                {"milk_kg": i, "note": "<script>bad()</script>"},
            )
        self.event(
            "movement",
            self.on,
            {"to_group": "Тест"},
            voided_at=timezone.now(),
            void_reason="Ошибочная запись",
        )
        treatment = self.event("treatment", self.on, {"drug": "PRIVATE-DRUG"})
        MilkHold.objects.create(animal=self.a, event=treatment, days=3)
        url = f"/api/animals/{self.a.pk}/report/"
        r = self.c.get(url)
        self.assertEqual(r.status_code, 200)
        html = r.content.decode()
        self.assertIn("34 записей", html)
        self.assertIn("АННУЛИРОВАНО", html)
        self.assertIn("&lt;script&gt;", html)
        self.assertNotIn("<script>", html)
        self.assertIn("private, no-store", r["Cache-Control"])
        AccessProfile.objects.create(user=self.worker, overrides={"holds.view": False})
        self.c.force_authenticate(self.worker)
        self.assertContains(self.c.get(url), "Раздел недоступен по вашим правам.")
        p = (
            self.worker.accessprofile
            if hasattr(self.worker, "accessprofile")
            else AccessProfile.objects.get(user=self.worker)
        )
        p.overrides = {"events.view": False}
        p.save()
        self.assertEqual(self.c.get(url).status_code, 403)

    def test_role_templates_editable_idempotent_and_no_user_reassignment(self):
        call_command("seed_work_roles", verbosity=0)
        self.assertEqual(AccessRole.objects.count(), 5)
        template = AccessRole.objects.get(name="Техник-осеменатор")
        AccessProfile.objects.create(user=self.worker, custom_role=template)
        self.assertIn("events.insemination", permissions(self.worker))
        self.assertNotIn("events.treatment", permissions(self.worker))
        self.assertNotIn("issues.resolve", permissions(self.worker))
        template.permissions = ["animals.view"]
        template.save()
        call_command("seed_work_roles", verbosity=0)
        template.refresh_from_db()
        self.assertEqual(template.permissions, ["animals.view"])
        self.assertEqual(Audit.objects.filter(action="role.created").count(), 5)
