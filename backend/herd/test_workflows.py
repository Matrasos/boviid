from datetime import date
from django.contrib.auth.models import User, Group
from django.test import TestCase
from rest_framework.test import APIClient
from .models import (
    AccessProfile,
    Animal,
    Audit,
    Event,
    Identifier,
    Issue,
    MergeRecord,
    MilkHold,
)
from .identity import MERGE_FIELDS


class WorkflowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser("chief", password="test-password-123")
        cls.staff = User.objects.create_user("worker", password="test-password-123")
        cls.staff.groups.add(Group.objects.create(name="operator"))
        cls.a = Animal.objects.create(
            inventory="101", inj="DEMO101", birth_date=date(2020, 1, 1)
        )
        cls.b = Animal.objects.create(
            inventory="102",
            inj="DEMO102",
            birth_date=date(2020, 1, 1),
            raw={"source": "original"},
        )

    def setUp(self):
        self.c = APIClient()
        self.c.force_authenticate(self.admin)

    def patch_user(self, user, **data):
        version = (
            AccessProfile.objects.filter(user=user)
            .values_list("version", flat=True)
            .first()
            or 1
        )
        return self.c.patch(
            f"/api/staff/{user.pk}/", {"version": version, **data}, format="json"
        )

    def issue(self):
        return Issue.objects.create(
            category="identity",
            title="Совпадение",
            message="Сверить первичные записи",
            candidates=[str(self.a.pk), str(self.b.pk)],
            animal=self.a,
        )

    def merge(self, issue, **extra):
        data = {
            "action": "merge",
            "source_id": str(self.b.pk),
            "target_id": str(self.a.pk),
            "note": "Сверено с биркой и журналом",
            "versions": {str(self.a.pk): 1, str(self.b.pk): 1},
            "fields": {key: "target" for key in MERGE_FIELDS},
        }
        return self.c.post(
            f"/api/issues/{issue.pk}/resolve/", {**data, **extra}, format="json"
        )

    def test_permissions_grant_and_revoke_without_new_login(self):
        other = APIClient()
        other.force_authenticate(self.staff)
        url = f"/api/animals/{self.a.pk}/"
        body = {"version": 1, "name": "Новая кличка", "reason": "Уточнение паспорта"}
        self.assertEqual(other.patch(url, body, format="json").status_code, 403)
        r = self.patch_user(
            self.staff, role="operator", overrides={"animals.edit": True}
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(other.patch(url, body, format="json").status_code, 200)
        self.assertEqual(
            self.patch_user(
                self.staff, role="operator", overrides={"animals.edit": False}
            ).status_code,
            200,
        )
        body["version"] = 2
        self.assertEqual(other.patch(url, body, format="json").status_code, 403)
        self.assertEqual(Audit.objects.filter(action="user.updated").count(), 2)

    def test_custom_role_section_changes_apply_to_assigned_users(self):
        r = self.c.post(
            "/api/roles/",
            {"name": "Паспортист", "permissions": ["animals.view", "animals.edit"]},
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        role_id = r.data["id"]
        self.assertEqual(
            self.patch_user(
                self.staff, role=f"custom:{role_id}", overrides={}
            ).status_code,
            200,
        )
        other = APIClient()
        other.force_authenticate(self.staff)
        self.assertEqual(other.get("/api/animals/").status_code, 200)
        self.assertEqual(other.get("/api/events/").status_code, 403)
        passport = other.get(f"/api/animals/{self.a.pk}/").data
        self.assertEqual(passport["milk"], [])
        self.assertEqual(passport["counts"], [])
        r = self.c.patch(
            f"/api/roles/{role_id}/",
            {"version": 1, "name": "Паспортист", "permissions": []},
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(other.get("/api/animals/").status_code, 403)

    def test_nonchief_cannot_escalate_or_resolve_identity(self):
        i = self.issue()
        self.c.force_authenticate(self.staff)
        self.assertEqual(self.c.get("/api/staff/").status_code, 403)
        self.assertEqual(
            self.c.post(
                "/api/roles/", {"name": "Роль", "permissions": []}, format="json"
            ).status_code,
            403,
        )
        self.assertEqual(self.merge(i).status_code, 403)
        self.assertEqual(
            self.c.post(
                f"/api/issues/{i.pk}/resolve/",
                {"action": "different", "note": "Два разных животных"},
                format="json",
            ).status_code,
            403,
        )
        self.c.force_authenticate(self.admin)
        self.assertEqual(
            self.patch_user(self.staff, overrides={"issues.resolve": True}).status_code,
            400,
        )

    def test_self_lockout_and_stale_access_are_rejected(self):
        self.assertEqual(self.patch_user(self.admin, role="operator").status_code, 400)
        self.assertEqual(
            self.patch_user(self.admin, role="admin", is_active=False).status_code, 400
        )
        self.assertEqual(
            self.patch_user(self.staff, role="operator", overrides={}).status_code, 200
        )
        self.assertEqual(
            self.c.patch(
                f"/api/staff/{self.staff.pk}/",
                {"version": 1, "role": "manager", "overrides": {}},
                format="json",
            ).status_code,
            400,
        )

    def test_staff_creation_password_never_in_audit_and_disabled_sessions_fail(self):
        r = self.c.post(
            "/api/staff/",
            {
                "username": "newworker",
                "full_name": "Сотрудник",
                "role": "operator",
                "password": "initial-test-password",
                "overrides": {},
            },
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        u = User.objects.get(pk=r.data["id"])
        other = APIClient()
        self.assertTrue(
            other.login(username=u.username, password="initial-test-password")
        )
        self.assertEqual(other.get("/api/me/").status_code, 200)
        self.assertEqual(
            self.patch_user(
                u, role="operator", is_active=False, overrides={}
            ).status_code,
            200,
        )
        self.assertEqual(other.get("/api/me/").status_code, 403)
        self.assertNotIn(
            "initial-test-password",
            str(list(Audit.objects.values_list("details", flat=True))),
        )

    def test_merge_preserves_sources_events_holds_family_and_old_search(self):
        i = self.issue()
        e = Event.objects.create(
            animal=self.b, kind="treatment", date="2025-01-01", raw={"row": "original"}
        )
        hold = MilkHold.objects.create(animal=self.b, event=e, days=3)
        child = Animal.objects.create(
            inventory="103", inj="DEMO103", birth_date=date(2024, 1, 1), mother=self.b
        )
        Identifier.objects.create(animal=self.b, kind="inj", value="DEMO-OLD")
        r = self.merge(i)
        self.assertEqual(r.status_code, 200, r.data)
        self.b.refresh_from_db()
        e.refresh_from_db()
        hold.refresh_from_db()
        child.refresh_from_db()
        i.refresh_from_db()
        self.assertEqual(self.b.merged_into_id, self.a.pk)
        self.assertEqual(self.b.raw, {"source": "original"})
        self.assertEqual(e.animal_id, self.a.pk)
        self.assertEqual(e.recorded_animal_id, self.b.pk)
        self.assertEqual(e.raw, {"row": "original"})
        self.assertEqual(hold.animal_id, self.a.pk)
        self.assertEqual(child.mother_id, self.a.pk)
        self.assertEqual(i.status, "resolved")
        self.assertEqual(MergeRecord.objects.count(), 1)
        self.assertEqual(
            self.c.get("/api/animals/?q=DEMO-OLD").data["results"][0]["id"],
            str(self.a.pk),
        )
        self.assertEqual(
            self.c.get(f"/api/animals/{self.b.pk}/").data["merged_into_id"],
            str(self.a.pk),
        )
        self.assertEqual(self.c.get("/api/dashboard/").data["animals"], 2)
        self.assertEqual(self.merge(i).status_code, 400)
        self.assertEqual(Event.objects.count(), 1)

    def test_merge_rejects_stale_versions_and_unselected_conflicts_atomically(self):
        i = self.issue()
        self.assertEqual(self.merge(i, versions={}).status_code, 400)
        self.assertEqual(self.merge(i, fields={}).status_code, 400)
        self.b.refresh_from_db()
        self.assertIsNone(self.b.merged_into_id)
        self.assertFalse(MergeRecord.objects.exists())

    def test_merge_rejects_impossible_chronology_and_ancestry(self):
        i = self.issue()
        Event.objects.create(animal=self.b, kind="vet", date="2019-01-01")
        self.assertEqual(self.merge(i).status_code, 400)
        Event.objects.all().delete()
        self.b.mother = self.a
        self.b.save()
        self.assertEqual(self.merge(i).status_code, 400)
        self.assertFalse(MergeRecord.objects.exists())

    def test_different_animals_remain_separate_and_comments_do_not_resolve(self):
        i = self.issue()
        self.c.force_authenticate(self.staff)
        r = self.c.post(
            f"/api/issues/{i.pk}/resolve/",
            {"action": "comment", "note": "Проверил обе бирки в загоне"},
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.data)
        i.refresh_from_db()
        self.assertEqual(i.status, "open")
        self.c.force_authenticate(self.admin)
        r = self.c.post(
            f"/api/issues/{i.pk}/resolve/",
            {"action": "different", "note": "Разные животные, подтверждено бирками"},
            format="json",
        )
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(Animal.objects.filter(merged_into=None).count(), 2)
        self.assertEqual(Audit.objects.filter(action="issue.different").count(), 1)
        self.assertEqual(
            self.c.get(f"/api/animals/{self.a.pk}/").data["needs_review"], False
        )

    def test_new_tags_are_required_normalized_and_unique(self):
        body = {
            "inventory": "104",
            "inj": " demo 101 ",
            "sex": "female",
            "birth_date": "2020-01-01",
        }
        self.assertEqual(
            self.c.post("/api/animals/", body, format="json").status_code, 400
        )
        body["inj"] = ""
        self.assertEqual(
            self.c.post("/api/animals/", body, format="json").status_code, 400
        )
        body["inj"] = "demo 104"
        r = self.c.post("/api/animals/", body, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data["inj"], "DEMO104")

    def test_merge_marks_both_cards_and_manual_flag_is_in_passport(self):
        self.c.force_authenticate(self.staff)
        r = self.c.post(
            "/api/issues/",
            {
                "animal_id": str(self.a.pk),
                "other_id": str(self.b.pk),
                "note": "Похоже на одну корову в двух журналах",
            },
            format="json",
        )
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(Animal.objects.filter(needs_review=True).count(), 2)
        self.assertEqual(
            len(self.c.get(f"/api/animals/{self.b.pk}/").data["issues"]), 1
        )
