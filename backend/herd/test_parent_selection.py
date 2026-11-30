from datetime import date
from uuid import uuid4

from django.contrib.auth.models import Group, User
from django.test import TestCase
from rest_framework.test import APIClient

from .models import Animal, Audit, Bull, Event


class ParentSelectionTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = User.objects.create_user("parents-test")
        self.user.groups.add(Group.objects.create(name="zootechnician"))
        self.client.force_authenticate(self.user)
        self.mother = Animal.objects.create(
            inventory="10", inj="KZMOTHER", name="Малина", birth_date=date(2018, 1, 1)
        )
        self.other = Animal.objects.create(
            inventory="10", inj="KZOTHER", birth_date=date(2017, 1, 1)
        )
        self.father = Bull.objects.create(code="B100", name="Болеро")
        self.child = Animal.objects.create(
            inventory="20", inj="KZCHILD", birth_date=date(2024, 1, 1)
        )

    def patch(self, **data):
        return self.client.patch(
            f"/api/animals/{self.child.pk}/",
            {
                "version": self.child.version,
                "reason": "Уточнение происхождения",
                **data,
            },
            format="json",
        )

    def test_create_selects_exact_parents_despite_duplicate_inventory(self):
        response = self.client.post(
            "/api/animals/",
            {
                "inventory": "30",
                "inj": "KZNEW",
                "birth_date": "2025-01-01",
                "sex": "female",
                "mother_id": str(self.mother.pk),
                "father_id": str(self.father.pk),
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        created = Animal.objects.get(pk=response.data["id"])
        self.assertEqual(created.mother, self.mother)
        self.assertEqual(created.father, self.father)
        self.assertEqual(
            Audit.objects.get().details["after"]["mother_id"], str(self.mother.pk)
        )

    def test_unchanged_links_are_preserved_and_explicit_null_clears_them(self):
        self.child.mother, self.child.father = self.mother, self.father
        self.child.save()
        response = self.patch(name="Зорька")
        self.assertEqual(response.status_code, 200, response.data)
        self.child.refresh_from_db()
        self.assertEqual(self.child.mother, self.mother)
        self.assertEqual(self.child.father, self.father)
        response = self.patch(mother_id=None, father_id=None)
        self.assertEqual(response.status_code, 200, response.data)
        self.child.refresh_from_db()
        self.assertIsNone(self.child.mother)
        self.assertIsNone(self.child.father)
        audit = Audit.objects.order_by("-pk").first()
        self.assertEqual(audit.details["before"]["mother_id"], str(self.mother.pk))
        self.assertIsNone(audit.details["after"]["mother_id"])

    def test_invalid_mothers_are_rejected_without_partial_writes(self):
        male = Animal.objects.create(
            inventory="M", sex="male", birth_date=date(2010, 1, 1)
        )
        young = Animal.objects.create(inventory="Y", birth_date=date(2025, 1, 1))
        merged = Animal.objects.create(
            inventory="X", birth_date=date(2010, 1, 1), merged_into=self.mother
        )
        departed = Animal.objects.create(inventory="D", birth_date=date(2010, 1, 1))
        Event.objects.create(animal=departed, kind="departure", date=date(2020, 1, 1))
        for mother_id in [
            self.child.pk,
            male.pk,
            young.pk,
            merged.pk,
            departed.pk,
            uuid4(),
            "invalid",
        ]:
            with self.subTest(mother_id=mother_id):
                response = self.patch(mother_id=str(mother_id), name="Must not save")
                self.assertEqual(response.status_code, 400, response.data)
                self.child.refresh_from_db()
                self.assertEqual(self.child.name, "")
                self.assertIsNone(self.child.mother)
        self.assertFalse(Audit.objects.exists())

    def test_cycles_and_invalid_fathers_are_rejected(self):
        self.mother.mother = self.child
        self.mother.save()
        self.assertEqual(self.patch(mother_id=str(self.mother.pk)).status_code, 400)
        for father_id in [99999, "invalid"]:
            self.assertEqual(self.patch(father_id=father_id).status_code, 400)
        self.assertFalse(Audit.objects.exists())

    def test_registered_calving_mother_cannot_be_cleared_or_replaced(self):
        event = Event.objects.create(
            animal=self.mother, kind="calving", date=self.child.birth_date
        )
        self.child.mother, self.child.birth_event = self.mother, event
        self.child.save()
        for parent in [None, str(self.other.pk)]:
            response = self.patch(mother_id=parent)
            self.assertEqual(response.status_code, 400, response.data)
        self.child.refresh_from_db()
        self.assertEqual(self.child.mother, self.mother)

    def test_candidates_filter_sex_dates_departure_and_search(self):
        Animal.objects.create(inventory="Male", sex="male", birth_date=date(2010, 1, 1))
        Animal.objects.create(inventory="Young", birth_date=date(2025, 1, 1))
        Animal.objects.create(
            inventory="Merged", birth_date=date(2010, 1, 1), merged_into=self.mother
        )
        Event.objects.create(animal=self.other, kind="departure", date=date(2020, 1, 1))
        # An unlinked departure must not make the SQL NOT IN filter exclude everyone.
        Event.objects.create(kind="departure", date=date(2020, 1, 1))
        params = {
            "parent": "mother",
            "exclude": str(self.child.pk),
            "born_before": "2024-01-01",
        }
        response = self.client.get("/api/animals/", params)
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(
            [a["id"] for a in response.data["results"]], [str(self.mother.pk)]
        )
        response = self.client.get("/api/animals/", {**params, "q": "Малина"})
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(
            self.client.get(
                "/api/animals/", {**params, "born_before": "bad"}
            ).status_code,
            400,
        )
        bulls = self.client.get("/api/references/").data["bulls"]
        self.assertIn({"id": self.father.pk, "code": "B100", "name": "Болеро"}, bulls)

    def test_legacy_codes_and_role_permissions_remain_supported(self):
        self.assertEqual(self.patch(mother_inventory="10").status_code, 400)
        self.other.delete()
        response = self.patch(mother_inventory="10", father_code="B100")
        self.assertEqual(response.status_code, 200, response.data)
        self.child.refresh_from_db()
        manager = User.objects.create_user("parent-reader")
        manager.groups.add(Group.objects.create(name="manager"))
        self.client.force_authenticate(manager)
        self.assertEqual(self.patch(mother_id=None).status_code, 403)
        self.child.refresh_from_db()
        self.assertEqual(self.child.mother, self.mother)
