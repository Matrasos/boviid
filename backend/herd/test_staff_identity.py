from datetime import date

from django.contrib.auth.models import Group, User
from django.test import TestCase
from rest_framework.test import APIClient

from .models import AccessProfile, AccessRole, Animal, Audit


class StaffIdentityTests(TestCase):
    def setUp(self):
        self.admin = User.objects.create_superuser("chief", password="test-password-123")
        self.worker = User.objects.create_user(
            "worker", first_name="Иван", last_name="Петров"
        )
        self.worker.groups.add(Group.objects.create(name="operator"))
        self.profile = AccessProfile.objects.create(
            user=self.worker, overrides={"animals.edit": True}
        )
        self.c = APIClient()
        self.c.force_authenticate(self.admin)

    def test_new_employee_requires_name_and_rejected_requests_leave_no_account(self):
        body = {
            "username": "newworker", "password": "initial-test-password",
            "role": "operator",
        }
        for extra in ({}, {"full_name": "  "}, {"full_name": None}, {"full_name": 123}):
            response = self.c.post("/api/staff/", {**body, **extra}, format="json")
            self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(User.objects.filter(username="newworker").exists())
        self.assertFalse(Audit.objects.filter(action="user.created").exists())
        response = self.c.post(
            "/api/staff/", {**body, "full_name": "  Петров Иван Сергеевич  "},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["full_name"], "Петров Иван Сергеевич")
        self.assertEqual(response.data["role_name"], "Оператор")

    def test_name_update_preserves_login_role_password_and_individual_rights(self):
        before_password = self.worker.password
        response = self.c.patch(
            f"/api/staff/{self.worker.pk}/",
            {"version": self.profile.version, "full_name": "Петров Иван Сергеевич"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.worker.refresh_from_db()
        self.assertEqual(self.worker.get_full_name(), "Петров Иван Сергеевич")
        self.assertEqual(self.worker.username, "worker")
        self.assertEqual(self.worker.password, before_password)
        self.assertEqual(response.data["role"], "operator")
        self.assertEqual(response.data["overrides"], {"animals.edit": True})
        self.assertIn("animals.edit", response.data["permissions"])
        rejected = self.c.patch(
            f"/api/staff/{self.worker.pk}/",
            {"version": response.data["version"], "full_name": " "}, format="json",
        )
        self.assertEqual(rejected.status_code, 400)
        self.worker.refresh_from_db()
        self.assertEqual(self.worker.get_full_name(), "Петров Иван Сергеевич")

    def test_directory_contains_employees_with_roles_and_preserves_eligibility(self):
        custom = AccessRole.objects.create(
            name="Бригадир", permissions=["animals.view", "tasks.view", "tasks.complete"]
        )
        self.profile.custom_role = custom
        self.profile.save()
        disabled = User.objects.create_user("disabled", is_active=False)
        disabled.groups.add(Group.objects.get(name="operator"))
        viewer = User.objects.create_user("viewer")
        AccessProfile.objects.create(
            user=viewer, overrides={"tasks.manage": False, "tasks.complete": False}
        )
        response = self.c.get("/api/tasks/directory/")
        self.assertEqual(response.status_code, 200)
        people = {p["id"]: p for p in response.data["people"]}
        self.assertEqual(set(people), {self.admin.pk, self.worker.pk})
        self.assertEqual(people[self.worker.pk]["name"], "Иван Петров")
        self.assertEqual(people[self.worker.pk]["username"], "worker")
        self.assertEqual(people[self.worker.pk]["role_name"], "Бригадир")
        self.assertEqual(people[self.admin.pk]["name"], "ФИО не указано · chief")
        self.assertEqual(people[self.admin.pk]["role_name"], "Главный администратор")
        self.c.force_authenticate(self.worker)
        self.assertEqual(self.c.get("/api/tasks/directory/").data["people"], [])

    def test_task_assigns_employee_id_and_displays_full_name(self):
        animal = Animal.objects.create(inventory="101", birth_date=date(2020, 1, 1))
        response = self.c.post(
            "/api/tasks/",
            {"animal_id": str(animal.pk), "title": "Проверить бирку",
             "due_date": "2026-12-01", "assignee_id": self.worker.pk},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["assignee_id"], self.worker.pk)
        self.assertEqual(response.data["assignee"], "Иван Петров")
        self.assertEqual(self.c.get("/api/tasks/?q=Петров").data["count"], 1)

    def test_audit_displays_actor_name_and_searches_separate_last_name(self):
        entry = Audit.objects.create(user=self.worker, action="session.login")
        Audit.objects.create(user=None, action="import.completed")
        response = self.c.get("/api/audit/?q=Петров&action=session.login")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        row = response.data["results"][0]
        self.assertEqual(row["id"], entry.pk)
        self.assertEqual(row["full_name"], "Иван Петров")
        self.assertEqual(row["username"], "worker")
        self.assertEqual(row["details"], {})
        system = self.c.get("/api/audit/?action=import.completed").data["results"][0]
        self.assertEqual(system["full_name"], "Система")
        self.c.force_authenticate(self.worker)
        self.assertEqual(self.c.get("/api/audit/").status_code, 403)
