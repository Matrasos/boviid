import io
from datetime import date, timedelta
from openpyxl import Workbook
from django.test import TestCase, Client
from django.contrib.auth.models import User, Group
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework.exceptions import ValidationError
from .models import Animal, Event, ImportBatch, Issue, Audit, MilkHold
from .importer import import_workbook, SCHEMAS


def workbook(rows=None):
    w = Workbook()
    w.remove(w.active)
    for sheet, headers in SCHEMAS.items():
        ws = w.create_sheet(sheet)
        ws.append(headers)
        for row in (rows or {}).get(sheet, []):
            ws.append([row.get(h) for h in headers])
    stream = io.BytesIO()
    w.save(stream)
    stream.seek(0)
    return stream


def cow(inv, inj, born, name=""):
    return {
        "Инв. №": inv,
        "ИНЖ": inj,
        "Дата рождения": born,
        "Кличка": name,
        "Статус": "в стаде",
        "Пол": "Ж",
        "Порода": "Голштинская",
    }


class ImportTests(TestCase):
    def test_decimal_comma_is_numeric_but_source_is_preserved(self):
        s = workbook(
            {
                "Реестр": [cow(1, "KZ1", "2020-01-01")],
                "Контрольные дойки": [
                    {"Animal ID": 1, "Test date": "2026-01-01", "Milk (kg)": "24,8"}
                ],
            }
        )
        import_workbook(s, "comma.xlsx")
        e = Event.objects.get()
        self.assertEqual(e.payload["milk_kg"], 24.8)
        self.assertEqual(e.raw["Milk (kg)"], "24,8")

    def test_spacing_and_sire_formats_are_normalized_without_losing_source(self):
        r = cow(1, "KZT123", "2020-01-01")
        r["Отец"] = "Bolero (011HO15017)"
        s = workbook(
            {
                "Реестр": [r],
                "Быки": [{"Код": "011HO15017", "Кличка": "Bolero"}],
                "Ветмероприятия": [
                    {"Дата": "01.01.2024", "ИНЖ": "KZ T1 23", "Мероприятие": "Тест"}
                ],
            }
        )
        import_workbook(s, "sample.xlsx")
        self.assertEqual(Animal.objects.get().father.code, "011HO15017")
        self.assertIsNotNone(Event.objects.get().animal_id)
        self.assertEqual(Event.objects.get().raw["ИНЖ"], "KZ T1 23")

    def test_missing_sheet_is_rejected_without_writes(self):
        w = Workbook()
        s = io.BytesIO()
        w.save(s)
        with self.assertRaises(ValidationError):
            import_workbook(s, "bad.xlsx")
        self.assertFalse(ImportBatch.objects.exists())

    def test_reused_inventory_uses_birth_and_departure_dates(self):
        stream = workbook(
            {
                "Реестр": [
                    cow(1042, "KZOLD", "2020-04-29"),
                    cow(1042, "KZNEW", "2026-06-26"),
                ],
                "Выбытие": [{"Дата": "01.01.2025", "ИНЖ": "KZOLD", "Инв. №": 1042}],
                "Контрольные дойки": [
                    {"Animal ID": 1042, "Test date": "01.07.2024", "Milk (kg)": 20},
                    {"Animal ID": 1042, "Test date": "01.07.2026", "Milk (kg)": 22},
                ],
            }
        )
        batch, _ = import_workbook(stream, "sample.xlsx")
        self.assertEqual(batch.report["rows"], 5)
        self.assertEqual(
            Event.objects.get(kind="milk", date="2024-07-01").animal.inj, "KZOLD"
        )
        self.assertEqual(
            Event.objects.get(kind="milk", date="2026-07-01").animal.inj, "KZNEW"
        )
        self.assertEqual(Issue.objects.filter(category="identity").count(), 1)

    def test_ambiguity_is_retained_and_repeat_is_idempotent(self):
        stream = workbook(
            {
                "Реестр": [cow(1, "KZA", "2020-01-01"), cow(1, "KZB", "2020-01-01")],
                "Ветжурнал": [{"Дата": "01.01.2024", "Животное": 1, "Диагноз": "Тест"}],
            }
        )
        first, _ = import_workbook(stream, "sample.xlsx")
        second, repeated = import_workbook(stream, "renamed.xlsx")
        self.assertTrue(repeated)
        self.assertEqual(first.id, second.id)
        self.assertEqual(Animal.objects.count(), 2)
        self.assertEqual(Event.objects.count(), 1)
        self.assertIsNone(Event.objects.get().animal_id)
        self.assertEqual(len(Issue.objects.get(category="link").candidates), 2)

    def test_short_inj_requires_confirmation(self):
        s = workbook(
            {
                "Реестр": [cow(1, "KZT123", "2020-01-01")],
                "Ветмероприятия": [
                    {"Дата": "01.01.2024", "ИНЖ": "T123", "Мероприятие": "Вакцинация"}
                ],
            }
        )
        import_workbook(s, "sample.xlsx")
        self.assertIsNone(Event.objects.get().animal_id)
        self.assertEqual(len(Issue.objects.get(category="link").candidates), 1)

    def test_missing_optional_trailing_cells_and_dead_calf(self):
        s = workbook(
            {
                "Реестр": [cow(1, "KZ1", "2020-01-01")],
                "Отёлы": [
                    {
                        "Дата отёла": "01.01.2024",
                        "Инв. № коровы": 1,
                        "№ лактации": 1,
                        "Примечание": "телёнок не выжил",
                    }
                ],
            }
        )
        import_workbook(s, "sample.xlsx")
        self.assertEqual(Event.objects.count(), 1)
        self.assertFalse(Issue.objects.filter(category="calf").exists())

    def test_invalid_date_rolls_back_everything(self):
        s = workbook(
            {
                "Реестр": [cow(1, "KZ1", "2020-01-01")],
                "Осеменения": [{"Дата": "not a date", "Инв. №": 1}],
            }
        )
        with self.assertRaises(ValidationError):
            import_workbook(s, "sample.xlsx")
        self.assertEqual(Animal.objects.count(), 0)
        self.assertEqual(ImportBatch.objects.count(), 0)

    def test_changed_workbook_is_rejected_after_migration(self):
        import_workbook(workbook({"Реестр": [cow(1, "KZ1", "2020-01-01")]}), "a.xlsx")
        with self.assertRaises(ValidationError):
            import_workbook(
                workbook({"Реестр": [cow(2, "KZ2", "2020-01-01")]}), "b.xlsx"
            )
        self.assertEqual(Animal.objects.count(), 1)


class ApiTests(TestCase):
    def setUp(self):
        self.c = APIClient()
        self.users = {}
        for role in ["manager", "operator", "veterinarian", "zootechnician"]:
            u = User.objects.create_user(role, password="test-password-123")
            g = Group.objects.create(name=role)
            u.groups.add(g)
            self.users[role] = u
        self.a = Animal.objects.create(
            inventory="100", inj="KZ100", birth_date=date(2020, 1, 1), status="в стаде"
        )

    def as_role(self, role):
        self.c.force_authenticate(self.users[role])

    def event(self, kind, payload, day="2026-01-01"):
        return self.c.post(
            "/api/events/",
            {
                "animal_id": str(self.a.id),
                "kind": kind,
                "date": day,
                "payload": payload,
            },
            format="json",
        )

    def test_role_matrix_is_enforced_server_side(self):
        self.as_role("manager")
        self.assertEqual(self.event("milk", {"milk_kg": 20}).status_code, 403)
        self.as_role("operator")
        self.assertEqual(self.event("treatment", {}).status_code, 403)
        self.assertEqual(self.event("milk", {"milk_kg": 20}).status_code, 201)
        self.assertEqual(Audit.objects.get().user, self.users["operator"])

    def test_dates_numbers_and_departure_are_validated(self):
        self.as_role("operator")
        self.assertEqual(self.event("milk", {"milk_kg": -1}).status_code, 400)
        self.assertEqual(
            self.event("milk", {"milk_kg": 1}, "2010-01-01").status_code, 400
        )
        self.assertEqual(
            self.event(
                "milk",
                {"milk_kg": 1},
                (timezone.localdate() + timedelta(days=1)).isoformat(),
            ).status_code,
            400,
        )
        Event.objects.create(animal=self.a, kind="departure", date="2025-01-01")
        self.assertEqual(self.event("milk", {"milk_kg": 1}).status_code, 400)
        self.assertEqual(Event.objects.count(), 1)

    def test_male_reproductive_event_and_retroactive_departure_rejected(self):
        self.a.sex = "male"
        self.a.save()
        self.as_role("zootechnician")
        self.assertEqual(
            self.event("calving", {"lactation": 1, "calf_sex": "Самка"}).status_code,
            400,
        )
        Event.objects.create(animal=self.a, kind="vet", date="2026-02-01")
        self.assertEqual(
            self.event(
                "departure", {"departure_type": "продан", "reason": "Тест"}
            ).status_code,
            400,
        )

    def test_animal_edit_is_audited_and_keeps_identifier_history(self):
        self.as_role("zootechnician")
        r = self.c.patch(
            f"/api/animals/{self.a.id}/",
            {"inventory": "101", "version": 1, "reason": "Замена бирки"},
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(Audit.objects.get().details["before"]["inventory"], "100")
        self.assertEqual(self.a.identifiers.get(current=True).value, "101")
        r = self.c.patch(
            f"/api/animals/{self.a.id}/",
            {"inventory": "102", "version": 1, "reason": "Замена бирки"},
            format="json",
        )
        self.assertEqual(r.status_code, 400)

    def test_hold_release_requires_actual_dose_elapsed_time_and_vet(self):
        self.as_role("veterinarian")
        r = self.event(
            "treatment",
            {
                "diagnosis": "Тест",
                "drug": "Тест",
                "dose": "1 мл",
                "course_days": 3,
                "withdrawal_days": 2,
            },
        )
        self.assertEqual(r.status_code, 201, r.data)
        h = MilkHold.objects.get()
        url = f"/api/holds/{h.id}/"
        self.assertEqual(
            self.c.post(
                url, {"action": "release", "note": "Проверено врачом"}, format="json"
            ).status_code,
            400,
        )
        self.assertEqual(
            self.c.post(
                url,
                {"action": "dose", "last_dose": timezone.now().isoformat()},
                format="json",
            ).status_code,
            200,
        )
        self.assertEqual(
            self.c.post(
                url, {"action": "release", "note": "Проверено врачом"}, format="json"
            ).status_code,
            400,
        )
        self.assertEqual(
            self.c.post(
                url,
                {
                    "action": "dose",
                    "last_dose": (timezone.now() - timedelta(days=3)).isoformat(),
                },
                format="json",
            ).status_code,
            200,
        )
        self.as_role("operator")
        self.assertEqual(
            self.c.post(
                url, {"action": "release", "note": "Проверено врачом"}, format="json"
            ).status_code,
            403,
        )
        self.as_role("veterinarian")
        self.assertEqual(
            self.c.post(
                url, {"action": "release", "note": "Проверено врачом"}, format="json"
            ).status_code,
            200,
        )
        h.refresh_from_db()
        self.assertIsNotNone(h.released_at)

    def test_link_requires_reason_and_chronology(self):
        e = Event.objects.create(kind="milk", date="2019-01-01")
        i = Issue.objects.create(category="link", title="Тест", message="Тест", event=e)
        self.c.force_authenticate(
            User.objects.create_superuser("chief", password="test-password-123")
        )
        r = self.c.post(
            f"/api/issues/{i.id}/resolve/",
            {
                "action": "link",
                "animal_id": str(self.a.id),
                "note": "Сверено с документом",
            },
            format="json",
        )
        self.assertEqual(r.status_code, 400)
        e.refresh_from_db()
        self.assertIsNone(e.animal_id)

    def test_login_requires_csrf_and_anonymous_cannot_read(self):
        c = Client(enforce_csrf_checks=True)
        self.assertEqual(
            c.post(
                "/api/login/",
                {"username": "manager", "password": "test-password-123"},
                content_type="application/json",
            ).status_code,
            403,
        )
        self.assertEqual(c.get("/api/animals/").status_code, 403)
        c.get("/api/csrf/")
        token = c.cookies["csrftoken"].value
        self.assertEqual(
            c.post(
                "/api/login/",
                {"username": "manager", "password": "test-password-123"},
                content_type="application/json",
                HTTP_X_CSRFTOKEN=token,
            ).status_code,
            200,
        )
        self.assertEqual(c.get("/api/animals/").status_code, 200)

    def test_csv_neutralizes_spreadsheet_formulas(self):
        self.a.name = "=1+1"
        self.a.save()
        self.as_role("manager")
        self.assertIn("'=1+1", self.c.get("/api/export/").content.decode("utf-8"))
