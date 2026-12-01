from django.contrib.auth.models import Group, User
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import Audit


class ReviewModeTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        for username, group in [
            ("admin", "admin"), ("zootech", "zootechnician"),
            ("vet", "veterinarian"), ("operator", "operator"), ("manager", "manager"),
        ]:
            user = User.objects.create_user(username, password="test-password-123", is_superuser=username == "admin")
            user.groups.add(Group.objects.create(name=group))
        User.objects.create_superuser("private-account", password="test-password-123")

    def setUp(self):
        cache.clear()
        self.client = APIClient(enforce_csrf_checks=True)

    def choose(self, role):
        self.client.get("/api/csrf/")
        return self.client.post("/api/review/", {"role": role}, format="json", HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value)

    @override_settings(BOVIID_REVIEW_MODE=False)
    def test_disabled_flag_blocks_seeded_database(self):
        Audit.objects.create(action="system.seed_loaded")
        self.assertEqual(self.client.get("/api/review/").data, {"enabled": False, "roles": [], "current_role": None})
        self.assertEqual(self.choose("admin").status_code, 404)
        self.assertEqual(self.client.get("/api/me/").status_code, 403)

    @override_settings(BOVIID_REVIEW_MODE=True)
    def test_flag_alone_cannot_open_existing_farm_database(self):
        self.assertFalse(self.client.get("/api/review/").data["enabled"])
        self.assertEqual(self.choose("admin").status_code, 404)
        self.assertFalse(Audit.objects.filter(action="session.review_role").exists())

    @override_settings(BOVIID_REVIEW_MODE=True)
    def test_seeded_review_uses_real_session_and_permissions(self):
        Audit.objects.create(action="system.seed_loaded")
        status = self.client.get("/api/review/")
        self.assertIn("csrftoken", status.cookies)
        self.assertEqual([r["key"] for r in status.data["roles"]], ["admin", "zootech", "vet", "operator", "manager"])
        response = self.choose("vet")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.client.get("/api/me/").data["username"], "vet")
        self.assertEqual(self.client.get("/api/staff/").status_code, 403)
        old_session = self.client.cookies["sessionid"].value
        response = self.choose("admin")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertNotEqual(self.client.cookies["sessionid"].value, old_session)
        self.assertEqual(self.client.get("/api/staff/").status_code, 200)
        self.assertEqual(Audit.objects.filter(action="session.review_role").count(), 2)
        self.assertEqual(self.client.get("/api/review/").data["current_role"], "admin")

    @override_settings(BOVIID_REVIEW_MODE=True)
    def test_anonymous_role_switch_requires_csrf(self):
        Audit.objects.create(action="system.seed_loaded")
        response = self.client.post("/api/review/", {"role": "admin"}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertFalse(Audit.objects.filter(action="session.review_role").exists())
        self.assertEqual(self.choose("admin").status_code, 200)

    @override_settings(BOVIID_REVIEW_MODE=True)
    def test_arbitrary_and_disabled_accounts_are_not_selectable(self):
        Audit.objects.create(action="system.seed_loaded")
        self.assertEqual(self.choose("private-account").status_code, 400)
        for malformed_role in (None, [], {}, "admin "):
            with self.subTest(role=malformed_role):
                self.assertEqual(self.choose(malformed_role).status_code, 400)
        User.objects.filter(username="vet").update(is_active=False)
        self.assertNotIn("vet", [r["key"] for r in self.client.get("/api/review/").data["roles"]])
        self.assertEqual(self.choose("vet").status_code, 400)

    @override_settings(BOVIID_REVIEW_MODE=True)
    def test_authenticated_switch_still_requires_csrf(self):
        Audit.objects.create(action="system.seed_loaded")
        self.assertEqual(self.choose("vet").status_code, 200)
        response = self.client.post("/api/review/", {"role": "admin"}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.client.get("/api/me/").data["username"], "vet")
        self.assertEqual(Audit.objects.filter(action="session.review_role").count(), 1)

    @override_settings(BOVIID_REVIEW_MODE=True)
    def test_gate_is_rechecked_on_every_switch(self):
        marker = Audit.objects.create(action="system.seed_loaded")
        self.assertEqual(self.choose("vet").status_code, 200)
        with override_settings(BOVIID_REVIEW_MODE=False):
            self.assertEqual(self.choose("admin").status_code, 404)
            self.assertFalse(self.client.get("/api/review/").data["enabled"])
        marker.delete()
        self.assertEqual(self.choose("admin").status_code, 404)
        self.assertEqual(self.client.get("/api/me/").data["username"], "vet")
        self.assertEqual(Audit.objects.filter(action="session.review_role").count(), 1)

    @override_settings(BOVIID_REVIEW_MODE=False)
    def test_regular_password_login_still_works(self):
        self.client.get("/api/csrf/")
        response = self.client.post("/api/login/", {"username": "admin", "password": "test-password-123"}, format="json", HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.client.get("/api/me/").data["username"], "admin")

    @override_settings(BOVIID_REVIEW_MODE=True)
    def test_custom_employee_can_use_password_login_in_review_mode(self):
        Audit.objects.create(action="system.seed_loaded")
        user = User.objects.create_user("custom-employee", password="custom-password-123")
        user.groups.add(Group.objects.get(name="operator"))
        self.assertEqual(self.choose("custom-employee").status_code, 400)
        response = self.client.post(
            "/api/login/",
            {"username": "custom-employee", "password": "custom-password-123"},
            format="json",
            HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value,
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.client.get("/api/me/").data["username"], "custom-employee")
        self.assertEqual(self.client.get("/api/staff/").status_code, 403)
