from django.contrib.auth.models import Group, User
from django.test import TestCase
from rest_framework.test import APIClient

from .access import CATALOG, PRESETS, PROTECTED, employee_identity, permissions
from .domain import ROLES
from .models import AccessProfile, AccessRole, Audit, BaseRoleSettings


class BaseRoleTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("chief", password="test-password-123")
        self.worker = User.objects.create_user("worker", first_name="Иван Петров")
        self.peer = User.objects.create_user("peer")
        group = Group.objects.create(name="operator")
        self.worker.groups.add(group)
        self.peer.groups.add(group)
        self.profile = AccessProfile.objects.create(
            user=self.worker, overrides={"animals.edit": True, "events.view": False},
        )
        self.c = APIClient()
        self.c.force_authenticate(self.admin)

    def update(self, code="operator", **kwargs):
        return self.c.patch(
            f"/api/roles/base/{code}/",
            {"name": "Оператор фермы", "permissions": ["animals.view"], "version": 0, **kwargs},
            format="json",
        )

    def test_initial_roles_preserve_existing_assignments_and_access(self):
        data = self.c.get("/api/staff/").data
        self.assertEqual(len(data["base_roles"]), 4)
        for entry in data["base_roles"]:
            self.assertEqual(entry["version"], 0)
            self.assertEqual(entry["permissions"], sorted(PRESETS[entry["code"]]))
            self.assertEqual(entry["name"], ROLES[entry["code"]])
        operator = next(r for r in data["base_roles"] if r["code"] == "operator")
        self.assertEqual(operator["members"], 2)
        self.assertEqual(permissions(self.peer), PRESETS["operator"])
        self.assertFalse(BaseRoleSettings.objects.exists())

    def test_changes_apply_to_all_members_without_relogin_and_keep_exceptions(self):
        peer_client = APIClient()
        peer_client.force_authenticate(self.peer)
        self.assertEqual(peer_client.get("/api/events/").status_code, 200)
        self.assertEqual(self.update().status_code, 200)
        self.assertEqual(peer_client.get("/api/events/").status_code, 403)
        self.assertEqual(peer_client.get("/api/animals/").status_code, 200)
        self.assertEqual(permissions(self.worker), {"animals.view", "animals.edit"})
        self.profile.refresh_from_db()
        self.assertEqual(self.profile.overrides, {"animals.edit": True, "events.view": False})
        self.assertEqual(self.profile.version, 1)
        self.assertEqual(set(self.peer.groups.values_list("name", flat=True)), {"operator"})
        self.assertEqual(employee_identity(self.worker)["role"], "operator")
        self.assertEqual(employee_identity(self.worker)["role_name"], "Оператор фермы")
        data = self.c.get("/api/staff/").data
        self.assertEqual(data["roles"]["operator"], "Оператор фермы")
        self.assertEqual(data["presets"]["operator"], ["animals.view"])
        audit = Audit.objects.get(action="role.updated")
        self.assertEqual(audit.details["before"]["permissions"], sorted(PRESETS["operator"]))
        self.assertEqual(audit.details["after"]["name"], "Оператор фермы")
        # Grant back a section to the same already-authenticated session.
        self.assertEqual(self.update(version=1, permissions=["animals.view", "events.view"]).status_code, 200)
        self.assertEqual(peer_client.get("/api/events/").status_code, 200)
        self.assertNotIn("events.view", permissions(self.worker))
        self.assertEqual(permissions(self.admin), set(CATALOG) | PROTECTED)

    def test_stale_edit_cannot_overwrite_role_or_add_audit(self):
        self.assertEqual(self.update().status_code, 200)
        self.assertEqual(self.update(name="Устаревшее название").status_code, 400)
        self.assertEqual(BaseRoleSettings.objects.get(pk="operator").name, "Оператор фермы")
        self.assertEqual(Audit.objects.filter(action="role.updated").count(), 1)
        self.assertEqual(self.update("veterinarian", version=9).status_code, 400)
        self.assertFalse(BaseRoleSettings.objects.filter(pk="veterinarian").exists())

    def test_nonchief_protected_rights_and_chief_role_cannot_be_modified(self):
        self.c.force_authenticate(self.worker)
        self.assertEqual(self.update().status_code, 403)
        self.c.force_authenticate(self.admin)
        for code in PROTECTED:
            self.assertEqual(self.update(permissions=[code]).status_code, 400)
        self.assertEqual(self.update("admin").status_code, 400)
        self.assertEqual(self.update("unknown").status_code, 404)
        self.assertFalse(BaseRoleSettings.objects.exists())
        self.assertFalse(Audit.objects.filter(action="role.updated").exists())
        self.assertEqual(permissions(self.admin), set(CATALOG) | PROTECTED)

    def test_name_conflicts_and_custom_members_stay_separate(self):
        custom = AccessRole.objects.create(name="Бригадир", permissions=["animals.view", "events.view"])
        self.profile.custom_role = custom
        self.profile.overrides = {}
        self.profile.save()
        for name in ("Ветврач", "Бригадир", "Главный администратор"):
            self.assertEqual(self.update(name=name).status_code, 400)
        self.assertEqual(self.update().status_code, 200)
        self.assertEqual(permissions(self.worker), {"animals.view", "events.view"})
        data = self.c.get("/api/staff/").data
        self.assertEqual(next(r for r in data["base_roles"] if r["code"] == "operator")["members"], 1)
        self.assertEqual(data["custom_roles"][0]["members"], 1)
        conflict = self.c.post("/api/roles/", {"name": "Оператор фермы", "permissions": []}, format="json")
        self.assertEqual(conflict.status_code, 400)

    def test_new_employee_uses_current_base_role_settings(self):
        self.assertEqual(self.update(permissions=["animals.view", "events.view"]).status_code, 200)
        response = self.c.post("/api/staff/", {
            "username": "newworker", "full_name": "Новый Сотрудник",
            "password": "new-worker-password-123", "role": "operator",
        }, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["role_name"], "Оператор фермы")
        self.assertEqual(response.data["permissions"], ["animals.view", "events.view"])

    def test_legacy_admin_group_still_cannot_grant_protected_access(self):
        self.peer.groups.set([Group.objects.create(name="admin")])
        self.assertEqual(employee_identity(self.peer)["role"], "manager")
        self.assertFalse(permissions(self.peer) & PROTECTED)
