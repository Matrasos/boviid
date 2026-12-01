import io
from django.contrib.auth.models import User
from django.core.management import call_command
from django.test import TestCase, override_settings
from .models import Animal, Audit


@override_settings(BOVIID_REVIEW_MODE=True)
class InitializeReviewTests(TestCase):
    def run_command(self):
        call_command("initialize_review", stdout=io.StringIO())

    def test_empty_installation_is_marked_once_and_remains_empty(self):
        self.run_command()
        self.run_command()
        self.assertEqual(Audit.objects.filter(action="system.seed_loaded").count(), 1)
        self.assertFalse(Animal.objects.exists())
        self.assertFalse(User.objects.exists())

    def test_existing_users_prevent_enabling_password_free_access(self):
        User.objects.create_superuser("owner")
        self.run_command()
        self.assertFalse(Audit.objects.filter(action="system.seed_loaded").exists())

    def test_existing_farm_prevents_enabling_password_free_access(self):
        Animal.objects.create(inventory="EXISTING")
        self.run_command()
        self.assertFalse(Audit.objects.filter(action="system.seed_loaded").exists())

    @override_settings(BOVIID_REVIEW_MODE=False)
    def test_normal_mode_is_never_marked(self):
        self.run_command()
        self.assertFalse(Audit.objects.exists())
