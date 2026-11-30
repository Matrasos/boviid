from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from .models import AccessProfile, Animal, Audit, Event, Identifier, Issue


class IssueFilterTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_superuser("chief")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        self.a = Animal.objects.create(inventory="1852", inj="KZT1143005922", name="Галка")
        self.b = Animal.objects.create(inventory="18520", name="Другое животное")
        self.old = Animal.objects.create(inventory="OLD-42", merged_into=self.a)
        Identifier.objects.create(animal=self.a, kind="inj", value="FORMER-77", current=False)
        Identifier.objects.create(animal=self.a, kind="inventory", value="FORMER-77-2", current=False)
        Identifier.objects.create(animal=self.old, kind="inventory", value="ARCHIVE-99", current=False)
        self.direct = self.issue(animal=self.a, title="Уточнить паспорт", category="data")
        self.deferred = self.issue(animal=self.a, status="deferred", category="parent")
        self.resolved = self.issue(animal=self.a, status="resolved")
        self.other = self.issue(animal=self.b)
        event = Event.objects.create(animal=self.a, kind="milk", date="2026-10-15")
        self.event_issue = self.issue(event=event, category="link", message="Проверить жир")
        self.candidate = self.issue(candidates=[str(self.a.pk), str(self.b.pk)], category="identity")
        self.archived = self.issue(animal=self.old)
        self.archived_candidate = self.issue(candidates=[str(self.old.pk)])
        self.unlinked = self.issue(message="Неизвестная бирка в исходной записи")
        self.related = {self.direct.pk, self.deferred.pk, self.resolved.pk, self.event_issue.pk,
                        self.candidate.pk, self.archived.pk, self.archived_candidate.pk}

    def issue(self, **kwargs):
        return Issue.objects.create(**{"category": "data", "title": "Замечание", "message": "Уточнить сведения", **kwargs})

    def results(self, **filters):
        response = self.client.get("/api/issues/", filters)
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def test_exact_animal_includes_direct_event_candidate_and_archived_links(self):
        data = self.results(animal=str(self.a.pk), status="all")
        self.assertEqual({i["id"] for i in data["results"]}, self.related)
        self.assertEqual(data["count"], len(self.related))
        self.assertEqual(data["filter_animal"], {
            "id": str(self.a.pk), "inj": self.a.inj, "inventory": "1852", "name": "Галка",
        })

    def test_search_finds_tag_name_previous_and_merged_identifiers(self):
        for query in ("KZ T1 143005922", "Галка", "FORMER-77", "OLD-42", "ARCHIVE-99"):
            with self.subTest(query=query):
                data = self.results(q=query, status="all")
                self.assertEqual({i["id"] for i in data["results"]}, self.related)
                self.assertEqual(data["count"], len(self.related))

    def test_filters_intersect_and_text_search_includes_unlinked_issues(self):
        self.assertEqual([i["id"] for i in self.results(q="Проверить жир", category="link", animal=str(self.a.pk))["results"]], [self.event_issue.pk])
        self.assertEqual([i["id"] for i in self.results(q="Уточнить паспорт")["results"]], [self.direct.pk])
        self.assertEqual([i["id"] for i in self.results(q="Неизвестная бирка")["results"]], [self.unlinked.pk])
        empty = self.results(q="Неизвестная бирка", animal=str(self.a.pk))
        self.assertEqual(empty["count"], 0)
        self.assertEqual(empty["filter_animal"]["id"], str(self.a.pk))

    def test_open_default_all_and_unresolved_statuses(self):
        default = self.results(animal=str(self.a.pk))
        self.assertEqual({i["id"] for i in default["results"]}, self.related - {self.deferred.pk, self.resolved.pk})
        pending = self.results(animal=str(self.a.pk), status="unresolved")
        self.assertEqual({i["id"] for i in pending["results"]}, self.related - {self.resolved.pk})
        for status, entry in (("deferred", self.deferred), ("resolved", self.resolved)):
            self.assertEqual([i["id"] for i in self.results(animal=str(self.a.pk), status=status)["results"]], [entry.pk])

    def test_pagination_counts_filtered_records_without_duplicates_or_writes(self):
        Issue.objects.bulk_create([Issue(animal=self.a, category="data", title="Пакет", message="Пакет") for _ in range(32)])
        audit_count = Audit.objects.count()
        issue_count = Issue.objects.count()
        first = self.results(q="Пакет", animal=str(self.a.pk))
        second = self.results(q="Пакет", animal=str(self.a.pk), page=2)
        self.assertEqual((first["count"], first["pages"], len(first["results"]), len(second["results"])), (32, 2, 30, 2))
        self.assertTrue({i["id"] for i in first["results"]}.isdisjoint({i["id"] for i in second["results"]}))
        self.assertEqual(Audit.objects.count(), audit_count)
        self.assertEqual(Issue.objects.count(), issue_count)

    def test_invalid_filters_and_permissions(self):
        self.assertEqual(self.client.get("/api/issues/", {"animal": "invalid"}).status_code, 404)
        self.assertEqual(self.client.get("/api/issues/", {"status": "unknown"}).status_code, 400)
        outsider = User.objects.create_user("outsider")
        AccessProfile.objects.create(user=outsider, overrides={"issues.view": False})
        self.client.force_authenticate(outsider)
        self.assertEqual(self.client.get("/api/issues/", {"q": "Галка", "animal": str(self.a.pk)}).status_code, 403)
