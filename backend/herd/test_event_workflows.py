from datetime import date, datetime, timedelta
from django.contrib.auth.models import User, Group
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from .models import (
    Animal,
    Event,
    MilkHold,
    Issue,
    MergeRecord,
    Identifier,
    EventRevision,
    Audit,
)
from .identity import MERGE_FIELDS
from .tests import workbook, cow
from .importer import import_workbook
import hashlib
import json
import tempfile
from pathlib import Path
from django.core.management import call_command, CommandError
from .models import ImportBatch


class EventWorkflowTests(TestCase):
    def setUp(self):
        self.c = APIClient()
        self.admin = User.objects.create_superuser(
            "chief", password="test-password-123"
        )
        self.c.force_authenticate(self.admin)
        self.a = Animal.objects.create(
            inventory="A",
            inj="DEMO-A",
            birth_date=date(2020, 1, 1),
            group="Исходная",
            status="в стаде",
        )

    def create(self, kind, payload, day="2026-01-01", **extra):
        return self.c.post(
            "/api/events/",
            {
                "animal_id": str(self.a.pk),
                "kind": kind,
                "date": day,
                "payload": payload,
                **extra,
            },
            format="json",
        )

    def change(self, event, action="edit", **extra):
        event.refresh_from_db()
        return self.c.patch(
            f"/api/events/{event.pk}/",
            {
                "version": event.version,
                "action": action,
                "reason": "Исправлено по первичному журналу",
                **extra,
            },
            format="json",
        )

    def test_edit_void_restore_preserves_source_and_totals(self):
        e = Event.objects.create(
            animal=self.a,
            kind="milk",
            date="2026-01-01",
            payload={"milk_kg": 20},
            raw={"Milk (kg)": "20"},
        )
        r = self.change(e, date="2026-01-01", payload={"milk_kg": 25})
        self.assertEqual(r.status_code, 200, r.data)
        e.refresh_from_db()
        self.assertEqual(e.raw, {"Milk (kg)": "20"})
        stale = self.c.patch(
            f"/api/events/{e.pk}/",
            {"version": 1, "action": "void", "reason": "Повторная попытка"},
            format="json",
        )
        self.assertEqual(stale.status_code, 400)
        self.assertEqual(self.change(e, "void").status_code, 200)
        self.assertEqual(self.c.get("/api/events/").data["count"], 0)
        self.assertEqual(self.c.get("/api/events/?include_voided=1").data["count"], 1)
        self.assertEqual(self.c.get(f"/api/animals/{self.a.pk}/").data["milk"], [])
        self.assertEqual(self.change(e, "restore").status_code, 200)
        self.assertEqual(EventRevision.objects.filter(event=e).count(), 3)
        self.assertEqual(Audit.objects.filter(action__startswith="event.").count(), 3)

    def test_move_departure_and_restore_obey_history(self):
        self.assertEqual(
            self.create("movement", {"to_group": "Группа 2"}).status_code, 201
        )
        movement = Event.objects.get(kind="movement")
        self.assertEqual(
            self.create(
                "departure",
                {"departure_type": "продан", "reason": "Продажа"},
                "2026-02-01",
            ).status_code,
            201,
        )
        departure = Event.objects.get(kind="departure")
        self.a.refresh_from_db()
        self.assertEqual(self.a.status, "продан")
        self.assertEqual(self.change(departure, "void").status_code, 200)
        self.a.refresh_from_db()
        self.assertEqual((self.a.status, self.a.group), ("в стаде", "Группа 2"))
        self.assertEqual(self.change(movement, "void").status_code, 200)
        self.a.refresh_from_db()
        self.assertEqual(self.a.group, "Исходная")
        self.assertEqual(
            self.create("milk", {"milk_kg": 12}, "2026-03-01").status_code, 201
        )
        self.assertEqual(self.change(departure, "restore").status_code, 400)
        departure.refresh_from_db()
        self.assertIsNotNone(departure.voided_at)

    def test_hold_correction_revokes_previous_release_and_void_hides_hold(self):
        payload = {
            "diagnosis": "Тест",
            "drug": "Тест",
            "dose": "1 мл",
            "course_days": 1,
            "withdrawal_days": 2,
            "last_dose": (timezone.now() - timedelta(days=5)).isoformat(),
        }
        self.assertEqual(self.create("treatment", payload).status_code, 201)
        e = Event.objects.get()
        h = MilkHold.objects.get()
        self.assertEqual(
            self.c.post(
                f"/api/holds/{h.pk}/",
                {"action": "release", "note": "Проверено врачом"},
                format="json",
            ).status_code,
            200,
        )
        self.assertEqual(
            self.change(
                e, date="2026-01-01", payload={**payload, "withdrawal_days": 7}
            ).status_code,
            200,
        )
        h.refresh_from_db()
        self.assertIsNone(h.released_at)
        self.assertEqual(h.days, 7)
        self.assertEqual(self.change(e, "void").status_code, 200)
        r = self.c.post(
            f"/api/holds/{h.pk}/",
            {"action": "dose", "last_dose": timezone.now().isoformat()},
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.change(e, "restore").status_code, 200)
        h.refresh_from_db()
        self.assertIsNone(h.released_at)

    def test_permissions_require_kind_and_action(self):
        user = User.objects.create_user("operator")
        user.groups.add(Group.objects.create(name="operator"))
        e = Event.objects.create(
            animal=self.a,
            kind="vet",
            date="2026-01-01",
            payload={"procedure": "Проверка"},
        )
        self.c.force_authenticate(user)
        self.assertEqual(self.change(e, "void").status_code, 403)
        self.assertEqual(
            self.change(
                e, date="2026-01-01", payload={"procedure": "Изменено"}
            ).status_code,
            403,
        )

    def test_dose_confirmation_preserves_actual_time_and_blocks_stale_event_edit(self):
        payload = {
            "diagnosis": "Тест",
            "drug": "Тест",
            "dose": "1 мл",
            "course_days": 1,
            "withdrawal_days": 2,
        }
        self.assertEqual(self.create("treatment", payload).status_code, 201)
        e = Event.objects.get()
        h = MilkHold.objects.get()
        when = (timezone.now() - timedelta(days=3)).isoformat()
        r = self.c.post(
            f"/api/holds/{h.pk}/", {"action": "dose", "last_dose": when}, format="json"
        )
        self.assertEqual(r.status_code, 200, r.data)
        e.refresh_from_db()
        self.assertEqual(e.version, 2)
        self.assertEqual(datetime.fromisoformat(e.payload["last_dose"]), datetime.fromisoformat(when))
        stale = self.c.patch(
            f"/api/events/{e.pk}/",
            {
                "version": 1,
                "reason": "Уточнение старого курса",
                "date": "2026-01-01",
                "payload": payload,
            },
            format="json",
        )
        self.assertEqual(stale.status_code, 400)
        self.assertEqual(EventRevision.objects.get().action, "hold_dose")

    def test_twin_registration_is_atomic_and_linked_birth_is_protected(self):
        calf = {"inventory": "CALF-1", "inj": "DEMO-CALF-1", "sex": "female"}
        body = {"lactation": 1, "calf_sex": "Разнополые"}
        bad = self.create("calving", body, calves=[calf, calf])
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(Animal.objects.count(), 1)
        self.assertFalse(Event.objects.exists())
        good = self.create(
            "calving",
            body,
            calves=[calf, {"inventory": "CALF-2", "inj": "DEMO-CALF-2", "sex": "male"}],
        )
        self.assertEqual(good.status_code, 201, good.data)
        e = Event.objects.get()
        calves = Animal.objects.filter(birth_event=e)
        self.assertEqual(calves.count(), 2)
        self.assertTrue(
            all(c.mother_id == self.a.pk and c.birth_date == e.date for c in calves)
        )
        self.assertEqual(self.change(e, "void").status_code, 400)
        self.assertEqual(
            self.change(e, date="2026-01-02", payload=body).status_code, 400
        )
        self.assertEqual(
            self.c.post(
                f"/api/events/{e.pk}/calves/",
                {"version": 1, "calves": [calf]},
                format="json",
            ).status_code,
            400,
        )

    def test_register_existing_calving_rejects_invalid_mother(self):
        e = Event.objects.create(
            animal=self.a,
            kind="calving",
            date="2026-01-01",
            payload={"calf_sex": "Самка", "lactation": 1},
        )
        self.a.sex = "male"
        self.a.save()
        r = self.c.post(
            f"/api/events/{e.pk}/calves/",
            {
                "version": 1,
                "calves": [{"inventory": "C", "inj": "DEMO-C", "sex": "female"}],
            },
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        self.assertEqual(Animal.objects.count(), 1)

    def test_unknown_departure_tag_must_not_bound_reused_inventory(self):
        Animal.objects.all().delete()
        stream = workbook(
            {
                "Реестр": [
                    cow(1, "DEMO-SAME", "2022-01-01"),
                    cow(2, "DEMO-SAME", "2022-01-01"),
                ],
                "Выбытие": [{"Дата": "2020-01-01", "ИНЖ": "DEMO-UNKNOWN", "Инв. №": 2}],
                "Ветмероприятия": [
                    {
                        "Дата": "2023-01-01",
                        "ИНЖ": "DEMO-SAME",
                        "Мероприятие": "Вакцинация",
                    }
                ],
            }
        )
        import_workbook(stream, "synthetic.xlsx")
        event = Event.objects.get(kind="vet")
        self.assertIsNone(event.animal_id)
        self.assertEqual(
            len(Issue.objects.get(event=event, category="link").candidates), 2
        )


class UndoMergeTests(TestCase):
    def setUp(self):
        self.c = APIClient()
        self.admin = User.objects.create_superuser(
            "chief", password="test-password-123"
        )
        self.c.force_authenticate(self.admin)
        self.a = Animal.objects.create(
            inventory="A", inj="DEMO-A", birth_date=date(2020, 1, 1)
        )
        self.b = Animal.objects.create(
            inventory="B", inj="DEMO-B", birth_date=date(2020, 1, 1)
        )
        self.child = Animal.objects.create(
            inventory="C", inj="DEMO-C", mother=self.b, birth_date=date(2025, 1, 1)
        )
        self.e = Event.objects.create(
            animal=self.b,
            kind="treatment",
            date="2026-01-01",
            payload={"drug": "Тест"},
            raw={"original": True},
        )
        self.h = MilkHold.objects.create(animal=self.b, event=self.e, days=3)
        Identifier.objects.create(animal=self.a, kind="inventory", value="A")
        self.i = Issue.objects.create(
            category="identity",
            title="Совпадение",
            message="Проверка",
            candidates=[str(self.a.pk), str(self.b.pk)],
        )

    def merge(self):
        self.a.refresh_from_db()
        self.b.refresh_from_db()
        r = self.c.post(
            f"/api/issues/{self.i.pk}/resolve/",
            {
                "action": "merge",
                "source_id": str(self.b.pk),
                "target_id": str(self.a.pk),
                "note": "Сверено по первичному журналу",
                "versions": {
                    str(self.a.pk): self.a.version,
                    str(self.b.pk): self.b.version,
                },
                "fields": {k: "target" for k in MERGE_FIELDS},
            },
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.data)
        return MergeRecord.objects.filter(reverted_at=None).get()

    def undo(self, record):
        self.a.refresh_from_db()
        return self.c.post(
            f"/api/merges/{record.pk}/undo/",
            {"version": self.a.version, "reason": "Ошибочно выбрана карточка"},
            format="json",
        )

    def test_undo_restores_dependencies_and_allows_new_review(self):
        original_ids = list(self.a.identifiers.values_list("pk", flat=True))
        record = self.merge()
        r = self.undo(record)
        self.assertEqual(r.status_code, 200, r.data)
        self.e.refresh_from_db()
        self.h.refresh_from_db()
        self.child.refresh_from_db()
        self.b.refresh_from_db()
        self.i.refresh_from_db()
        self.assertEqual(self.e.animal_id, self.b.pk)
        self.assertIsNone(self.e.recorded_animal_id)
        self.assertEqual(self.e.raw, {"original": True})
        self.assertEqual(self.h.animal_id, self.b.pk)
        self.assertEqual(self.child.mother_id, self.b.pk)
        self.assertIsNone(self.b.merged_into_id)
        self.assertEqual(self.i.status, "open")
        self.assertEqual(
            list(self.a.identifiers.values_list("pk", flat=True)), original_ids
        )
        self.assertEqual(self.undo(record).status_code, 400)
        self.merge()
        self.assertEqual(MergeRecord.objects.count(), 2)

    def test_followup_changes_and_nonchief_block_undo(self):
        record = self.merge()
        staff = User.objects.create_user("manager")
        staff.groups.add(Group.objects.create(name="manager"))
        self.c.force_authenticate(staff)
        self.assertEqual(self.undo(record).status_code, 403)
        self.c.force_authenticate(self.admin)
        self.h.last_dose = timezone.now()
        self.h.save()
        self.assertEqual(self.undo(record).status_code, 400)
        self.b.refresh_from_db()
        self.assertEqual(self.b.merged_into_id, self.a.pk)


class ImportRepairTests(TestCase):
    def test_dry_run_and_apply_preserve_raw_and_reject_repeat(self):
        a = Animal.objects.create(inventory="A", inj="DEMO-A")
        b = Animal.objects.create(inventory="B", inj="DEMO-B")
        batch = ImportBatch.objects.create(filename="synthetic.xlsx", sha256="a" * 64)
        e = Event.objects.create(
            animal=a,
            batch=batch,
            kind="vet",
            date="2026-01-01",
            source_sheet="Ветмероприятия",
            source_row=2,
            raw={"Test": "value"},
            payload={"procedure": "Тест"},
        )
        row = {
            "event_id": str(e.pk),
            "expected_animal_id": str(a.pk),
            "batch_id": str(batch.pk),
            "sheet": e.source_sheet,
            "row": 2,
            "date": "2026-01-01",
            "raw_sha256": hashlib.sha256(
                json.dumps(e.raw, ensure_ascii=False, sort_keys=True).encode()
            ).hexdigest(),
            "candidates": [{"id": str(a.pk)}, {"id": str(b.pk)}],
            "reason": "Подтверждённая ошибка автоматической привязки",
        }
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "manifest.json"
            path.write_text(
                json.dumps({"source_sha256": batch.sha256, "records": [row]}),
                encoding="utf-8",
            )
            call_command("reopen_import_links", str(path), verbosity=0)
            e.refresh_from_db()
            self.assertEqual(e.animal_id, a.pk)
            call_command("reopen_import_links", str(path), apply=True, verbosity=0)
            e.refresh_from_db()
            self.assertIsNone(e.animal_id)
            self.assertEqual(e.raw, {"Test": "value"})
            self.assertEqual(e.payload, {"procedure": "Тест"})
            self.assertEqual(Issue.objects.get().candidates, [str(a.pk), str(b.pk)])
            self.assertEqual(EventRevision.objects.get().version, 2)
            with self.assertRaises(CommandError):
                call_command("reopen_import_links", str(path), apply=True, verbosity=0)
            self.assertEqual(Issue.objects.count(), 1)
